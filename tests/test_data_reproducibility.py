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


class DataReproducibilityTests(unittest.TestCase):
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
