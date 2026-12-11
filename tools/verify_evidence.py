"""Compare downloaded aggregate CSVs with the fixed 02_full reference using Decimal."""
import csv
import json
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CASES = (
    ('channel_summary.csv', 'channel', ('transaction_count', 'total_amount', 'average_amount')),
    ('risk_summary.csv', 'risk_level', ('active_customer_count', 'transaction_count', 'average_amount')),
    ('monthly_transactions.csv', 'month', ('transaction_count', 'total_amount')),
)


def keyed(path, key):
    with path.open(encoding='utf-8-sig', newline='') as handle:
        rows = list(csv.DictReader(handle))
    result = {row[key]: row for row in rows}
    if len(result) != len(rows):
        raise ValueError(f'Duplicate group key in {path}')
    return result


def main():
    reports = []
    for name, key, fields in CASES:
        actual = keyed(ROOT / 'evidence' / name, key)
        expected = keyed(ROOT / 'fincloud_data' / '02_full' / 'expected' / name, key)
        if actual.keys() != expected.keys():
            raise ValueError(f'Missing or extra groups in {name}')
        for group in actual:
            for field in fields:
                if Decimal(actual[group][field]) != Decimal(expected[group][field]):
                    raise ValueError(f'Mismatch: {name}, {group}, {field}')
        reports.append(dict(file=name, groups=len(actual), numeric_checks=len(actual)*len(fields), status='PASS'))
    print(json.dumps({'scope': 'local exported aggregates; no AWS rerun', 'checks': reports}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
