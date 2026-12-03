"""Validate the monitoring delivery and independently evaluate the hand-written fixtures."""

import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path


PACKAGE = Path(__file__).resolve().parents[1] / "fincloud_data" / "04_monitoring"
SCHEMAS = {
    "customers": ("customer_id", "region", "risk_level"),
    "accounts": ("account_id", "customer_id", "account_type"),
    "transactions": ("transaction_id", "account_id", "transaction_time", "amount", "channel"),
}
SOURCE_SCHEMAS = {
    "accounts.csv": ("ACCOUNT_ID", "CUSTOMER_ID", "INIT_BALANCE", "COUNTRY", "ACCOUNT_TYPE", "IS_SAR", "BANK_ID"),
    "tx_log.csv": (
        "step", "type", "amount", "nameOrig", "oldbalanceOrig", "newbalanceOrig",
        "nameDest", "oldbalanceDest", "newbalanceDest", "isSAR", "alertID",
    ),
}
SOURCE_DIR = Path("source/amlsim_output")
SOURCE_CONFIG = Path("source/amlsim_config.json")
CASE_FIELDS = ("case_id", "transaction_ids", "expected_trigger", "reason")
ALERT_FIELDS = ("case_id", "rule_id", "account_id", "window_start", "window_end", "transaction_count")
REFERENCE_FILES = (
    Path("README.md"), Path("NOTICE.txt"), Path("LICENSE"), Path("config.json"),
    *(Path("fixtures") / f"{table}.csv" for table in SCHEMAS),
    Path("fixtures/cases.csv"), Path("expected/fixture_alerts.csv"),
)
REPRO_FILES = (
    *REFERENCE_FILES,
    SOURCE_CONFIG,
    *(SOURCE_DIR / filename for filename in SOURCE_SCHEMAS),
    *(Path("raw") / f"{table}.csv" for table in SCHEMAS),
    Path("manifest.json"), Path("quality/summary.json"),
)
DELIVERY_FILES = (*REPRO_FILES, Path("quality/validation.json"))
CHECKSUM_FIELDS = ("path", "sha256")
TIME_FORMAT = "%Y-%m-%d %H:%M:%S"
TIME_PATTERN = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}")
AMOUNT_PATTERN = re.compile(r"[0-9]{1,16}\.[0-9]{2}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_csv(path, fields):
    with path.open(encoding="utf-8", newline="") as file:
        reader = csv.reader(file, strict=True)
        require(tuple(next(reader, [])) == fields, f"{path}: unexpected CSV header")
        for row in reader:
            require(len(row) == len(fields), f"{path}:{reader.line_num}: wrong field count")
            yield dict(zip(fields, row))


def write_csv(path, fields, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(fields)
        writer.writerows(rows)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def file_hash(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def checksum_rows(root, paths):
    return sorted((path.as_posix(), file_hash(root / path)) for path in paths)


def timestamp(value):
    require(TIME_PATTERN.fullmatch(value), f"invalid transaction_time: {value!r}")
    return datetime.strptime(value, TIME_FORMAT)


def inspect_tables(directory, config, minimum_transactions):
    data = {}
    for table, fields in SCHEMAS.items():
        path = directory / f"{table}.csv"
        primary_key = fields[0]
        rows = data[table] = {}
        for number, row in enumerate(read_csv(path, fields), 2):
            for field, value in row.items():
                require(value and value == value.strip(), f"{path}:{number}: blank or padded {field}")
                if field in ("region", "risk_level", "account_type", "channel"):
                    require(value in config["conversion"][field], f"{path}:{number}: invalid {field}: {value}")
            key = row[primary_key]
            require(key not in rows, f"{path}:{number}: duplicate {primary_key} {key}")
            rows[key] = row
        require(rows, f"{path}: no data")

    for account_id, row in data["accounts"].items():
        require(row["customer_id"] in data["customers"], f"{directory}: orphan account {account_id}")
    transactions = data["transactions"]
    require(len(transactions) >= minimum_transactions,
            f"{directory}: {len(transactions)} transactions, need at least {minimum_transactions}")

    times = {}
    amounts = []
    for transaction_id, row in transactions.items():
        require(row["account_id"] in data["accounts"], f"{directory}: orphan transaction {transaction_id}")
        times[transaction_id] = timestamp(row["transaction_time"])
        value = row["amount"]
        require(AMOUNT_PATTERN.fullmatch(value) and Decimal(value) > 0,
                f"{directory}: {transaction_id} amount is outside positive DECIMAL(18,2): {value!r}")
        amounts.append(Decimal(value))

    summary = {
        "rows": {table: len(rows) for table, rows in data.items()},
        "transactions": {
            "amount_currency": config["conversion"]["amount_currency"],
            "amount_min": format(min(amounts), ".2f"),
            "amount_max": format(max(amounts), ".2f"),
            "amount_total": format(sum(amounts, Decimal("0.00")), ".2f"),
            "timezone": config["conversion"]["timezone"],
            "time_min": min(times.values()).strftime(TIME_FORMAT),
            "time_max": max(times.values()).strftime(TIME_FORMAT),
            "distinct_paying_accounts": len({row["account_id"] for row in transactions.values()}),
        },
    }
    return transactions, times, summary


def verify_fixtures(root, transactions, times, rule):
    cases = list(read_csv(root / "fixtures/cases.csv", CASE_FIELDS))
    require([case["case_id"] for case in cases] == [f"F{i:02d}" for i in range(1, 7)], "expected cases F01–F06")
    minutes = rule["window_minutes"]
    require(0 < minutes <= 60 and 60 % minutes == 0, "windows must divide an hour")
    buckets = Counter()
    account_cases = {}
    covered = set()
    for case in cases:
        case_id = case["case_id"]
        require(case["expected_trigger"] in ("true", "false") and case["reason"].strip(), f"{case_id}: invalid case")
        for transaction_id in case["transaction_ids"].split("|"):
            require(transaction_id in transactions and transaction_id not in covered,
                    f"{case_id}: missing or reused transaction {transaction_id}")
            covered.add(transaction_id)
            account = transactions[transaction_id]["account_id"]
            require(account_cases.setdefault(account, case_id) == case_id, f"{account} used in multiple cases")
            tx_time = times[transaction_id]
            start = tx_time.replace(minute=(tx_time.minute // minutes) * minutes, second=0)
            buckets[account, start] += 1
    require(covered == transactions.keys(), "cases.csv must cover every fixture transaction")

    actual = sorted(
        (account_cases[account], rule["id"], account, start.strftime(TIME_FORMAT),
         (start + timedelta(minutes=minutes)).strftime(TIME_FORMAT), str(count))
        for (account, start), count in buckets.items() if count >= rule["minimum_count"]
    )
    expected = sorted(tuple(row.values()) for row in read_csv(root / "expected/fixture_alerts.csv", ALERT_FIELDS))
    require(actual == expected, f"fixture alerts differ: expected {expected}, calculated {actual}")
    triggered = {row[0] for row in actual}
    for case in cases:
        require((case["case_id"] in triggered) == (case["expected_trigger"] == "true"),
                f"{case['case_id']}: case expectation differs from calculated alerts")
    return len(actual)


def inspect_package(root):
    config = read_json(root / "config.json")
    minimum = max(50_000, config["minimum_transactions"])
    _, _, raw = inspect_tables(root / "raw", config, minimum)
    fixtures, times, fixture_summary = inspect_tables(root / "fixtures", config, 1)
    alert_count = verify_fixtures(root, fixtures, times, config["rule"])
    checks = {
        "minimum_transactions": {"minimum": minimum, "actual": raw["rows"]["transactions"], "passed": True},
        "exact_headers_and_required_fields": True,
        "unique_primary_keys": {table: True for table in SCHEMAS},
        "account_customer_foreign_keys": True,
        "transaction_account_foreign_keys": True,
        "valid_local_timestamps": True,
        "positive_decimal_18_2_with_two_decimal_places": True,
        "valid_category_values": True,
        "fixture_data_integrity": True,
        "fixture_alerts": {"cases": 6, "expected_alerts": alert_count, "passed": True},
    }
    return checks, {"raw": raw, "fixtures": fixture_summary}


def verify_delivery(root):
    actual = checksum_rows(root, DELIVERY_FILES)
    recorded = [tuple(row.values()) for row in read_csv(root / "SHA256SUMS.csv", CHECKSUM_FIELDS)]
    require(actual == recorded, "SHA256SUMS.csv does not match the delivery. Changed or missing paths: "
            + ", ".join(sorted({path for path, _ in set(actual) ^ set(recorded)})))
    checks, summary = inspect_package(root)
    require(summary == read_json(root / "quality/summary.json"), "summary.json differs from the CSV data")
    report = read_json(root / "quality/validation.json")
    require(report["passed"] is True and report["checks"] == checks, "validation.json differs from current checks")
    proof = report["reproducibility"]
    require(proof["passed"] is True and proof["files_compared"] == len(REPRO_FILES)
            and proof["mode"] in ("two_fresh_amlsim_runs", "two_conversions_from_bundled_output"),
            "validation.json lacks a reproducibility result")
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=PACKAGE)
    parser.add_argument("--compare", type=Path, help="also validate and compare the data with another delivery")
    args = parser.parse_args()
    try:
        summary = verify_delivery(args.directory)
        if args.compare:
            verify_delivery(args.compare)
            different = sorted({path for path, _ in set(checksum_rows(args.directory, REPRO_FILES))
                                ^ set(checksum_rows(args.compare, REPRO_FILES))})
            require(not different, "Rebuild differs: " + ", ".join(different))
            print(f"Identical SHA-256 for {len(REPRO_FILES)} source and delivery files")
        print(f"PASS: {summary['raw']['rows']['transactions']:,} transactions and fixtures F01-F06")
    except (OSError, ValueError, csv.Error, KeyError) as error:
        parser.exit(1, f"Validation failed: {error}\n")


if __name__ == "__main__":
    main()
