"""Recompute FinCloud cases from source with Decimal, independent of browser code."""
import argparse
import csv
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from decimal import Decimal, localcontext
from hashlib import sha256
import io
import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "fincloud_data" / "04_monitoring"
RULE_ID = "TXN_COUNT_10M"
TIME_FORMAT = "%Y-%m-%d %H:%M:%S"
VERSION = "1.0.0"
TEN_MINUTES = timedelta(minutes=10)
COLUMNS = ("transaction_id", "account_id", "transaction_time", "amount", "channel")
csv.field_size_limit(32 * 1024 * 1024)


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def read_transactions(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f, strict=True)
        header = [name.strip() for name in reader.fieldnames or []]
        if not set(COLUMNS).issubset(header) or "" in header or len(header) != len(set(header)):
            raise SystemExit("Invalid transaction header.")
        reader.fieldnames = header
        transactions = []
        for row in reader:
            if None in row or None in row.values():
                raise SystemExit(f"Wrong field count at line {reader.line_num}.")
            if not row["account_id"].strip() or not row["channel"].strip() or not row.get("recipient_id", "-").strip():
                raise SystemExit(f"Missing account or channel at line {reader.line_num}.")
            if not re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", row["amount"]) or Decimal(row["amount"]) <= 0:
                raise SystemExit(f"Invalid amount at line {reader.line_num}.")
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}", row["transaction_time"]):
                raise SystemExit(f"Invalid timestamp at line {reader.line_num}.")
            transactions.append(row)
    return transactions


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def add_recipients(path, transactions):
    """Recreate the bundled six-column input, checking the two source digests."""
    source = DATA / "source/amlsim_output/tx_log.csv"
    manifest = {entry["path"]: entry["sha256"] for entry in read_csv(DATA / "SHA256SUMS.csv")}
    if digest(path) != manifest["raw/transactions.csv"] or digest(source) != manifest["source/amlsim_output/tx_log.csv"]:
        raise SystemExit("Source hash mismatch. --with-recipients requires the original bundled formal batch.")
    source_by_id = {}
    with source.open(newline="", encoding="utf-8-sig") as f:
        for n, row in enumerate(csv.DictReader(f), 1):
            if row["type"] == "TRANSFER":
                source_by_id[f"MT{n:06d}"] = (
                    f'MA{int(row["nameOrig"]):04d}', f'MA{int(row["nameDest"]):04d}',
                    Decimal(row["amount"]) * 100,
                )
    buf = io.StringIO(newline="")
    writer = csv.DictWriter(buf, fieldnames=[*COLUMNS, "recipient_id"], lineterminator="\n")
    writer.writeheader()
    for txn in transactions:
        payer, recipient, amount = source_by_id.pop(txn["transaction_id"])
        if payer != txn["account_id"] or amount != Decimal(txn["amount"]):
            raise SystemExit("Source mapping mismatch: " + txn["transaction_id"])
        txn["recipient_id"] = recipient
        writer.writerow(txn)
    if source_by_id:
        raise SystemExit("Some transfers could not be matched to the source.")
    return sha256(buf.getvalue().encode("utf-8")).hexdigest()


def window(timestamp):
    return timestamp.replace(minute=timestamp.minute // 10 * 10, second=0)


def transfer(txn):
    return {**{k: txn.get(k) for k in ("transaction_id", "account_id", "recipient_id", "transaction_time")},
            "amount": format(txn["value"], ".2f")}


def rule(name, **fields):
    return {"rule_id": name, "rule_version": VERSION, **fields}


def find_pairs(incoming, outgoing):
    # For each payer independently, search eligible unspent deposits backwards
    # from the payment time, including the prior fixed window.
    used = set()
    result = []
    for out in outgoing:
        if out["recipient_id"] == out["account_id"]:
            continue
        for inc in reversed(incoming):
            delta = out["time"] - inc["time"]
            if delta > TEN_MINUTES:
                break
            if delta.total_seconds() <= 0 or inc["transaction_id"] in used:
                continue
            if inc["value"] >= 80000 and inc["value"] * Decimal("0.90") <= out["value"] <= inc["value"]:
                used.add(inc["transaction_id"])
                result.append((inc, out))
                break
    return result


def history_evidence(outgoing):
    if not outgoing:
        return {}
    dates = {ts.date() for _, ts in outgoing}
    if len(dates) < 8:
        return {}
    past = defaultdict(dict)
    known = defaultdict(set)
    flags = {}
    for account, start in sorted(outgoing):
        date = start.date()
        by_day = past[account]
        for old in list(by_day):
            if (date - old).days > 30:
                del by_day[old]
        days = [d for d in by_day if d < date]
        previous = [amount for d in days for amount in by_day[d]]
        count, total = len(previous), sum(previous, Decimal(0))
        threshold = ((total * 500 / count).to_integral_value(rounding="ROUND_CEILING") / 100
                     if count else Decimal(0))
        deviations, first = [], []
        for row in outgoing[account, start]:
            dest = row.get("recipient_id")
            if len(days) >= 7 and count >= 20:
                if row["value"] * count >= total * 5:
                    deviations.append(transfer(row))
                if dest and account != dest and row["value"] >= 80000 and dest not in known[account]:
                    first.append(transfer(row))
            known[account].add(dest)
            by_day.setdefault(date, []).append(row["value"])
        if not deviations and not first:
            continue
        common = dict(lookback_days=30, history_count=count, active_days=len(days), history_total=f"{total:.2f}")
        hits = []
        if deviations:
            hits.append(rule("AMOUNT_DEVIATION_TEST", **common, minimum_amount=f"{threshold:.2f}",
                             factor=5, transactions=deviations))
        if first:
            hits.append(rule("NEW_PAYEE_TEST", **common, minimum_amount="80000.00",
                             first_in_file=True, transactions=first))
        flags[account, start] = hits
    return flags


def calculate(transactions, multi=False):
    outgoing, incoming = defaultdict(list), defaultdict(list)
    pairs = defaultdict(list)
    flow = multi and bool(transactions) and "recipient_id" in transactions[0]
    seen = set()
    for row in transactions:
        txn_id = row["transaction_id"]
        if not txn_id.strip() or txn_id in seen:
            raise SystemExit("Invalid or duplicate transaction ID: " + txn_id)
        seen.add(txn_id)
        row["time"] = datetime.strptime(row["transaction_time"], TIME_FORMAT)
        row["value"] = Decimal(row["amount"])
        payer, start = row["account_id"], window(row["time"])
        outgoing[payer, start].append(row)
        if flow and payer != row["recipient_id"]:
            incoming[row["recipient_id"], start].append(row)

    for group in [*outgoing.values(), *incoming.values()]:
        group.sort(key=lambda t: (t["time"], t["transaction_id"].encode("utf-16-be")))
    if flow:
        # Match within each outgoing window in chronological order. A deposit
        # spent in an earlier window must not explain a later payment.
        paid_by = defaultdict(list)
        received_by = defaultdict(list)
        for key in sorted(outgoing):
            paid_by[key[0]].extend(outgoing[key])
        for key in sorted(incoming):
            received_by[key[0]].extend(incoming[key])
        for payer, payments in paid_by.items():
            for inc, out in find_pairs(received_by[payer], payments):
                pairs[payer, window(out["time"])].append((inc, out))

    history = history_evidence(outgoing) if multi else {}
    matched = {}
    for account, start in outgoing.keys() | incoming.keys():
        key = (account, start)
        sent = outgoing.get(key, [])
        received = incoming.get(key, [])
        hits = []
        related = {t["transaction_id"]: t for t in sent}
        if len(sent) >= 5:
            hits.append(rule(RULE_ID, count=len(sent), minimum_count=5))
        if multi:
            high = [{"transaction_id": t["transaction_id"], "amount": format(t["value"], ".2f")}
                    for t in sent if t["value"] >= 99000]
            if high:
                hits.append(rule("TXN_AMOUNT_TEST", minimum_amount="99000.00", transactions=high))
            if flow:
                listed = []
                for row in sent:
                    fields = [name for name in ("account_id", "recipient_id") if row[name] == "DEMO-WATCH-01"]
                    if fields:
                        listed.append({**transfer(row), "matched_fields": fields})
                if listed:
                    hits.append(rule("ACCOUNT_WATCHLIST_TEST", list_source="FinCloud 合成帳戶測試名單",
                                     list_version="demo-1", transactions=listed))
            elif account == "DEMO-WATCH-01" and sent:
                hits.append(rule("PAYER_WATCHLIST_TEST", list_source="FinCloud 合成付款帳戶測試名單",
                                 list_version="demo-1", matched_field="account_id", matched_value=account,
                                 transaction_ids=[t["transaction_id"] for t in sent]))
            if key in pairs:
                evidence = []
                for inc, out in pairs[key]:
                    evidence.append({"incoming": transfer(inc), "outgoing": transfer(out),
                                     "elapsed_seconds": int((out["time"] - inc["time"]).total_seconds())})
                    if inc["time"] >= start:
                        related[inc["transaction_id"]] = inc
                hits.append(rule("RAPID_OUT_TEST", minimum_incoming="80000.00", within_seconds=600,
                                 minimum_percent=90, maximum_percent=100, pairs=evidence))
            payer_count = len({t["account_id"] for t in received})
            if payer_count >= 3:
                hits.append(rule("FAN_IN_10M_TEST", minimum_payers=3, distinct_payers=payer_count,
                                 transactions=[transfer(t) for t in received]))
                related.update({t["transaction_id"]: t for t in received})
            hits.extend(history.get(key, []))
        if not hits:
            continue
        matched[account, start.strftime(TIME_FORMAT)] = {
            "window_end": (start + TEN_MINUTES).strftime(TIME_FORMAT),
            "rule_id": "|".join(hit["rule_id"] for hit in hits),
            "transaction_count": len(related),
            "total_amount": sum(txn["value"] for txn in related.values()),
            "rule_version": "|".join(hit["rule_version"] for hit in hits),
            "trigger_details": hits,
            "ids": set(related),
        }
    return matched, sum((t["value"] for t in transactions), Decimal(0))


def fixture_check(matched):
    expected = {
        (r["account_id"], r["window_start"]): (r["window_end"], r["rule_id"], int(r["transaction_count"]))
        for r in read_csv(DATA / "expected/fixture_alerts.csv")
    }
    observed = {k: (v["window_end"], v["rule_id"], v["transaction_count"]) for k, v in matched.items()}
    if observed != expected:
        raise SystemExit("Fixture case list does not match fixture_alerts.csv.")
    ids = set().union(*(v["ids"] for v in matched.values()))
    for row in read_csv(DATA / "fixtures/cases.csv"):
        triggered = bool(set(row["transaction_ids"].split("|")) & ids)
        if triggered != (row["expected_trigger"] == "true"):
            raise SystemExit(f'{row["case_id"]} does not match cases.csv.')
        print(f'{row["case_id"]}: OK ({row["expected_trigger"]})')


def compare_export(matched, rows, digest_value, subset, multi):
    seen = set()
    different, duplicates = set(), 0
    field_errors = Counter()
    for row in rows:
        account = row["account_id"]
        key = (account, row["window_start"])
        if key not in matched and account.startswith("'") and re.match(r"^[\t\r\n]|^\s*[=+@-]", account[1:]):
            key = (account[1:], key[1])
        if key in seen:
            duplicates += 1
        seen.add(key)
        if key not in matched:
            continue
        expected = matched[key]
        fields = {
            "window_end": row["window_end"], "rule_id": row["rule_id"],
            "transaction_count": int(row["transaction_count"]), "total_amount": Decimal(row["total_amount"]),
            "rule_version": row["rule_version"],
        }
        if multi:
            fields["trigger_details"] = json.loads(row["trigger_details"])
        errors = [name for name, value in fields.items() if expected[name] != value]
        if row["run_id"] != "local-" + digest_value:
            errors.append("run_id")
        if errors:
            different.add(key)
            field_errors.update(errors)
    missing = set() if subset else matched.keys() - seen
    extra = seen - matched.keys()
    print(f"Missing {len(missing)}, extra {len(extra)}, duplicate rows {duplicates}, different {len(different)}.")
    if missing or extra or duplicates or different:
        for title, items in (("missing", missing), ("extra", extra), ("different", different)):
            if items:
                print(title, sorted(items)[:5])
        raise SystemExit(f"Export mismatch. Differing fields: {dict(field_errors)}")
    print(f"Browser export: {len(seen):,} cases matched.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("transactions", type=Path)
    parser.add_argument("--fixture", action="store_true", help="compare F01–F06 and the fixture answers")
    parser.add_argument("--browser-export", type=Path)
    parser.add_argument("--subset", action="store_true", help="allow filtered browser exports")
    parser.add_argument("--mode", choices=["auto", "density", "multi"], default="auto",
                        help="auto detects trigger_details, otherwise defaults to the original density rule")
    parser.add_argument("--with-recipients", action="store_true", help="join the formal batch to AMLSim for the built-in flow sample")
    opts = parser.parse_args()
    if opts.subset and not opts.browser_export:
        parser.error("--subset requires --browser-export")
    if opts.with_recipients and (opts.fixture or opts.mode == "density"):
        parser.error("--with-recipients is a multi-rule formal batch")
    multi = opts.mode == "multi" or opts.with_recipients
    if opts.browser_export:
        with opts.browser_export.open(encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f, strict=True)
            header = reader.fieldnames or []
            if (len(set(header)) != len(header) or not {"account_id", "window_start", "window_end", "rule_id",
                    "transaction_count", "total_amount", "run_id", "rule_version", "review_status",
                    "review_note", "review_saved_at_taipei"}.issubset(header)):
                parser.error("Expected an unmodified browser export with review columns.")
            if opts.mode == "auto" and not opts.with_recipients:
                multi = "trigger_details" in header
            if multi != ("trigger_details" in header):
                parser.error("Mode does not match CSV header.")
            rows = list(reader)
            if any(None in row or None in row.values() for row in rows):
                parser.error("Export field count differs from the header.")
    transactions = read_transactions(opts.transactions)
    if opts.fixture:
        manifest = {r["path"]: r["sha256"] for r in read_csv(DATA / "SHA256SUMS.csv")}
        if digest(opts.transactions) != manifest["fixtures/transactions.csv"]:
            parser.error("--fixture requires the original 34-transaction file.")
    batch = add_recipients(opts.transactions, transactions) if opts.with_recipients else digest(opts.transactions)
    with localcontext() as ctx:
        ctx.prec = max((len(row["amount"]) for row in transactions), default=1) + 12
        matched, total = calculate(transactions, multi)
    scope = ("filtered subset" if opts.subset else "full") if opts.browser_export else "no browser export"
    print("Mode:", "multi" if multi else "density", "| Comparison:", scope)
    print(f"SHA-256: {batch}")
    print(f"Transactions: {len(transactions):,} | Cases: {len(matched):,} | "
          f"Accounts: {len({account for account, _ in matched}):,} | Simulated TWD: {total:,.2f}")
    print("Rules:", dict(sorted(Counter(hit["rule_id"] for c in matched.values() for hit in c["trigger_details"]).items())))
    if opts.fixture:
        fixture_check(matched)
    if opts.browser_export:
        compare_export(matched, rows, batch, opts.subset, multi)


if __name__ == "__main__":
    try:
        main()
    except (OSError, csv.Error, ValueError, ArithmeticError, KeyError) as exc:
        raise SystemExit(f"Cannot verify the input files. {exc}") from exc
