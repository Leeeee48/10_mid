"""Recalculate the rule from the transaction CSV with Python's csv and Decimal."""
import argparse
import csv
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal, localcontext
from hashlib import sha256
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "fincloud_data" / "04_monitoring"
RULE_ID = "TXN_COUNT_10M"
TIME_FORMAT = "%Y-%m-%d %H:%M:%S"


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def calculate(transactions):
    groups = defaultdict(list)
    for row in transactions:
        timestamp = datetime.strptime(row["transaction_time"], TIME_FORMAT)
        window = timestamp.replace(minute=(timestamp.minute // 10) * 10, second=0)
        groups[row["account_id"], window].append(row)
    with localcontext() as ctx:
        # Accommodate even unusually large valid inputs without rounding.
        ctx.prec = max((len(row["amount"]) for row in transactions), default=1) + 12
        matched = {
            (account, start.strftime(TIME_FORMAT)): (
                (start + timedelta(minutes=10)).strftime(TIME_FORMAT),
                RULE_ID,
                len(rows),
                sum(Decimal(row["amount"]) for row in rows),
                {row["transaction_id"] for row in rows},
            )
            for (account, start), rows in groups.items()
            if len(rows) >= 5
        }
        total = sum((Decimal(row["amount"]) for row in transactions), Decimal(0))
    return matched, total


def fixture_check(matched):
    expected = {
        (row["account_id"], row["window_start"]): (
            row["window_end"], row["rule_id"], int(row["transaction_count"])
        )
        for row in read_csv(DATA / "expected/fixture_alerts.csv")
    }
    if {key: values[:3] for key, values in matched.items()} != expected:
        raise SystemExit("Fixture case list does not match fixture_alerts.csv.")
    ids = {transaction_id for *_, linked_ids in matched.values() for transaction_id in linked_ids}
    for row in read_csv(DATA / "fixtures/cases.csv"):
        triggered = bool(set(row["transaction_ids"].split("|")) & ids)
        if triggered != (row["expected_trigger"] == "true"):
            raise SystemExit(f'{row["case_id"]} does not match cases.csv.')
        print(f'{row["case_id"]}: OK ({row["expected_trigger"]})')


def compare_export(matched, exported, digest, subset):
    observed = {}
    for row in read_csv(exported):
        # The app prefixes potential spreadsheet formulas with an apostrophe.
        account = row["account_id"]
        key = (account, row["window_start"])
        if key not in matched and account.startswith("'"):
            key = (account[1:], key[1])
        if key in observed:
            raise SystemExit(f"Duplicate case in export: {key}")
        if row["run_id"] != f"local-{digest}" or row["rule_version"] != "1.0.0":
            raise SystemExit(f"Batch or rule version mismatch: {key}")
        observed[key] = (
            row["window_end"], row["rule_id"], int(row["transaction_count"]),
            Decimal(row["total_amount"]),
        )
    expected = {key: values[:4] for key, values in matched.items()}
    if subset:
        expected = {key: val for key, val in expected.items() if key in observed}
    if observed != expected:
        missing = expected.keys() - observed.keys()
        extra = observed.keys() - expected.keys()
        diff = {key for key in observed.keys() & expected.keys() if observed[key] != expected[key]}
        raise SystemExit(f"Export mismatch. Missing {len(missing)}, extra {len(extra)}, different {len(diff)}.")
    print(f"Browser export: {len(observed):,} cases matched.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("transactions", type=Path)
    parser.add_argument("--fixture", action="store_true", help="compare F01–F06 and the fixture answers")
    parser.add_argument("--browser-export", type=Path)
    parser.add_argument("--subset", action="store_true", help="allow filtered browser exports")
    options = parser.parse_args()
    digest = sha256(options.transactions.read_bytes()).hexdigest()
    transactions = read_csv(options.transactions)
    matched, total = calculate(transactions)
    print(f"SHA-256: {digest}")
    print(f"Transactions: {len(transactions):,} | Cases: {len(matched):,} | "
          f"Accounts: {len({account for account, _ in matched}):,} | Simulated TWD: {total:,.2f}")
    if options.fixture:
        fixture_check(matched)
    if options.browser_export:
        compare_export(matched, options.browser_export, digest, options.subset)


if __name__ == "__main__":
    main()
