"""Regression checks for platform-independent JSON and repeatable delivery bytes."""
import csv
import hashlib
import importlib.util
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'fincloud_data'


def generator():
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('data_generator', DATA / 'generate_data.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class DataReproducibilityTests(unittest.TestCase):
    def test_unrelated_files_and_nested_output_do_not_change_checksums(self):
        module = generator()
        with tempfile.TemporaryDirectory() as directory:
            copied = Path(directory) / 'fincloud_data'
            shutil.copytree(DATA, copied, ignore=shutil.ignore_patterns('__pycache__', 'clean'))
            baseline = (copied / 'SHA256SUMS.csv').read_bytes()
            notes = copied / 'draft.txt'
            notes.write_bytes(b'private draft: not a delivery file\n')
            nested = copied / 'another_run'
            nested.mkdir()
            nested_note = nested / 'local_notes.txt'
            nested_note.write_bytes(b'keep this file\n')
            env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
            subprocess.run([sys.executable, str(copied / 'generate_data.py'), '--output', str(nested)], check=True, stdout=subprocess.DEVNULL, env=env)
            self.assertEqual((nested / 'SHA256SUMS.csv').read_bytes(), baseline)
            subprocess.run([sys.executable, str(copied / 'generate_data.py')], check=True, stdout=subprocess.DEVNULL, env=env)
            self.assertEqual((copied / 'SHA256SUMS.csv').read_bytes(), baseline)
            self.assertEqual(notes.read_bytes(), b'private draft: not a delivery file\n')
            self.assertEqual(nested_note.read_bytes(), b'keep this file\n')
            with (copied / 'SHA256SUMS.csv').open(encoding='utf-8', newline='') as handle:
                names = [r['path'] for r in csv.DictReader(handle)]
            self.assertEqual(names, list(module.DELIVERY_FILES))

    def test_missing_contract_file_is_reported(self):
        module = generator()
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileNotFoundError):
                module.write_checksums(Path(directory))

    def test_decimal_precision_boundaries(self):
        module = generator()
        base = dict(transaction_id='T', account_id='A', transaction_time='2026-01-01 09:00:00', amount='1.00', channel='ATM')
        cases = {
            '0.01': True,
            '9999999999999999.99': True,
            '9999999999999999': True,
            '10000000000000000.00': False,
            '12345678901234567.00': False,
            '9999999999999999.999': False,
            '0.00': False,
            '-1.00': False,
            'NaN': False,
            'Infinity': False,
            '1e3': False,
        }
        for amount, valid in cases.items():
            with self.subTest(amount=amount):
                good, excluded, stats = module.clean_table('transactions', [dict(base, amount=amount)], {'A'})
                self.assertEqual(len(good), int(valid))
                if not valid:
                    self.assertEqual(excluded[0]['action'], 'quarantine')
                    self.assertIn('INVALID_AMOUNT', excluded[0]['reasons'])

    def test_overflow_fixture_is_quarantined_and_sample_is_preserved(self):
        module = generator()
        sample = {table: module.read(DATA / '01_sample' / 'raw' / f'{table}.csv') for table in module.SCHEMA}
        raw = module.fixture(sample)
        parents = {r['account_id'] for r in sample['accounts']}
        good, excluded, stats = module.clean_table('transactions', raw['transactions'], parents)
        overflow = [r for r in excluded if 'TX_AMOUNT_OVERFLOW' in r['original_row']]
        self.assertEqual(len(overflow), 1)
        self.assertEqual(overflow[0]['reasons'], 'INVALID_AMOUNT')
        self.assertEqual(stats['quarantined_rows'], 12)
        self.assertEqual(good, sample['transactions'])

    def test_json_dump_has_exact_utf8_lf_bytes(self):
        sys.dont_write_bytecode = True
        spec = importlib.util.spec_from_file_location('data_generator', DATA / 'generate_data.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'nested' / 'value.json'
            module.dump(target, {'分類': '低', 'count': 1})
            expected = '{\n  "分類": "低",\n  "count": 1\n}\n'.encode('utf-8')
            self.assertEqual(target.read_bytes(), expected)

    def test_delivered_files_and_checksums_survive_two_runs(self):
        with (DATA / 'SHA256SUMS.csv').open(encoding='utf-8', newline='') as handle:
            rows = list(csv.DictReader(handle))
        for row in rows:
            self.assertEqual(hashlib.sha256((DATA / row['path']).read_bytes()).hexdigest(), row['sha256'], row['path'])
        with tempfile.TemporaryDirectory() as directory:
            copied = Path(directory) / 'fincloud_data'
            shutil.copytree(DATA, copied, ignore=shutil.ignore_patterns('__pycache__', 'clean'))
            expected = {r['path']: (DATA / r['path']).read_bytes() for r in rows}
            expected['SHA256SUMS.csv'] = (DATA / 'SHA256SUMS.csv').read_bytes()
            env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
            for run in range(2):
                subprocess.run([sys.executable, str(copied / 'generate_data.py')], check=True, stdout=subprocess.DEVNULL, env=env)
                for name, original in expected.items():
                    self.assertEqual((copied / name).read_bytes(), original, f'run={run + 1}, file={name}')
                for name in ['01_sample/quality/summary.json', '02_full/quality/summary.json', '03_quality_fixture/quality/summary.json', 'manifest.json']:
                    self.assertNotIn(b'\r', (copied / name).read_bytes(), name)


if __name__ == '__main__':
    unittest.main()
