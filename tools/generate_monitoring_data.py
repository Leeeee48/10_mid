"""Run the pinned IBM AMLSim pipeline or rebuild the tables from its bundled output."""

import argparse
import csv
import hashlib
import os
import shutil
import subprocess
import sys
from collections import Counter
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from tempfile import TemporaryDirectory

from validate_monitoring_data import (
    CHECKSUM_FIELDS, DELIVERY_FILES, PACKAGE, REFERENCE_FILES, REPRO_FILES,
    SCHEMAS, SOURCE_CONFIG, SOURCE_DIR, SOURCE_SCHEMAS, TIME_FORMAT,
    checksum_rows, file_hash, inspect_package, inspect_tables, read_csv, read_json, require,
    timestamp, write_csv, write_json,
)


# Compatibility for the pinned graph generator on Python 3.11 and Windows.
# The graph generator, simulator and upstream parameter files stay intact.
GRAPH_RUNNER = """
import builtins
import fractions
import math
import random
import runpy
import sys
from collections.abc import Set
from importlib.metadata import version
from pathlib import Path

assert ".".join(map(str, sys.version_info[:3])) == sys.argv[3]
for package in sys.argv[4:]:
    name, expected = package.split("==")
    assert version(name) == expected, package

fractions.gcd = math.gcd
sample = random.sample
def sample_sequence(population, k):
    return sample(sorted(population) if isinstance(population, Set) else population, k)
random.sample = sample_sequence

def open_text(path, mode="r"):
    return builtins.open(path, mode, encoding="utf-8", newline="" if mode == "w" else None)

script, config = sys.argv[1:3]
sys.argv = [script, config]
sys.path.insert(0, str(Path(script).parent))
runpy.run_path(script, init_globals={"open": open_text}, run_name="__main__")
"""


def command(args, *, cwd=None, env=None):
    result = subprocess.run(args, cwd=cwd, env=env, capture_output=True)
    log = (result.stdout + result.stderr).decode("utf-8", errors="replace")
    require(result.returncode == 0, f"{Path(args[0]).name} exited {result.returncode}\n{log}")
    return result.stdout, log


def copy_file(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, destination)


def stable_number(seed, field, key, modulus):
    digest = hashlib.sha256(f"{seed}:{field}:{key}".encode("utf-8")).digest()
    return int.from_bytes(digest, "big") % modulus


def category(conversion, field, key):
    values = conversion[field]
    return values[stable_number(conversion["seed"], field, key, len(values))]


def convert(root, config, steps):
    source = root / SOURCE_DIR
    conversion = config["conversion"]
    start = timestamp(conversion["start_local"])
    step_seconds = conversion["seconds_per_step"]
    require(step_seconds > 0, "seconds_per_step must be positive")
    multiplier = Decimal(conversion["amount_multiplier"])
    accounts = {}
    for row in read_csv(source / "accounts.csv", SOURCE_SCHEMAS["accounts.csv"]):
        source_id = row["ACCOUNT_ID"]
        customer = row["CUSTOMER_ID"]
        require(source_id.isascii() and source_id.isdigit() and customer.startswith("C_")
                and customer[2:].isascii() and customer[2:].isdigit(),
                f"unexpected AMLSim account or customer ID: {source_id}, {customer}")
        require(source_id not in accounts, f"duplicate AMLSim account: {source_id}")
        accounts[source_id] = customer

    customers = sorted(set(accounts.values()), key=lambda value: int(value[2:]))
    customer_ids = {value: f"MC{int(value[2:]):04d}" for value in customers}
    account_ids = {value: f"MA{int(value):04d}" for value in accounts}
    write_csv(root / "raw/customers.csv", SCHEMAS["customers"], (
        (customer_ids[value], category(conversion, "region", value), category(conversion, "risk_level", value))
        for value in customers
    ))
    write_csv(root / "raw/accounts.csv", SCHEMAS["accounts"], (
        (account_ids[value], customer_ids[accounts[value]], category(conversion, "account_type", value))
        for value in sorted(accounts, key=int)
    ))

    types = Counter()
    labels = Counter()
    step_counts = Counter()
    excluded = Counter()

    def transaction_rows():
        for number, row in enumerate(read_csv(source / "tx_log.csv", SOURCE_SCHEMAS["tx_log.csv"]), 1):
            source_step = int(row["step"])
            kind = row["type"]
            label = row["isSAR"]
            require(0 <= source_step < steps, f"source record {number}: invalid step {source_step}")
            require(label in ("0", "1"), f"source record {number}: invalid isSAR {label}")
            types[kind] += 1
            labels[label] += 1
            step_counts[source_step] += 1
            if kind in conversion["excluded_transaction_types"]:
                excluded[kind] += 1
                continue
            payer = row["nameOrig"]
            require(payer in accounts and row["nameDest"] in accounts,
                    f"source record {number}: transfer endpoint missing from source accounts")
            amount = Decimal(row["amount"]) * multiplier
            require(amount.is_finite() and 0 < amount < Decimal("10000000000000000")
                    and amount == amount.quantize(Decimal("0.01")),
                    f"source record {number}: amount outside positive DECIMAL(18,2)")
            seconds = stable_number(conversion["seed"], "time", number, step_seconds)
            tx_time = start + timedelta(seconds=source_step * step_seconds + seconds)
            yield (f"MT{number:06d}", account_ids[payer], tx_time.strftime(TIME_FORMAT),
                   format(amount, ".2f"), category(conversion, "channel", number))

    write_csv(root / "raw/transactions.csv", SCHEMAS["transactions"], transaction_rows())
    require(step_counts, "AMLSim logged no transactions")
    return {
        "account_rows": len(accounts),
        "customer_ids": len(customers),
        "transaction_log_rows": sum(types.values()),
        "source_transaction_types": dict(sorted(types.items())),
        "source_transaction_isSAR_counts": dict(sorted(labels.items())),
        "logged_step_min": min(step_counts),
        "logged_step_max": max(step_counts),
        "excluded_transaction_rows_by_type": dict(sorted(excluded.items())),
        "retained_transactions": sum(types.values()) - sum(excluded.values()),
    }


class Simulator:
    def __init__(self, checkout, java_home, config, build):
        self.checkout = checkout.resolve()
        self.config = config
        revision, _ = command(["git", "rev-parse", "HEAD"], cwd=self.checkout)
        require(revision.decode().strip() == config["commit"], f"AMLSim checkout must be at {config['commit']}")
        changes, _ = command(["git", "status", "--porcelain", "--untracked-files=no"], cwd=self.checkout)
        require(not changes, "The AMLSim checkout has changes to tracked files")
        license_blob, _ = command(["git", "show", "HEAD:LICENSE"], cwd=self.checkout)
        require(license_blob == (PACKAGE / "LICENSE").read_bytes(), "bundled license differs from upstream")
        self.env = {key: value for key, value in os.environ.items()
                    if key not in {"RANDOM_SEED", "DEGREE", "PYTHONPATH", "PYTHONHOME",
                                   "_JAVA_OPTIONS", "JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS"}}
        self.env["PYTHONHASHSEED"] = str(config["python_hash_seed"])
        java_bin = java_home / "bin" if java_home else None
        self.java = str(java_bin / "java") if java_bin else "java"
        javac = str(java_bin / "javac") if java_bin else "javac"
        _, version = command([self.java, "-version"], env=self.env)
        require(config["runtime"]["java"] in version, f"unexpected Java runtime:\n{version}")
        jars = []
        for url, sha256 in config["jars"].items():
            jar = self.checkout / "jars" / url.rsplit("/", 1)[1]
            require(jar.is_file() and file_hash(jar) == sha256, f"missing or incorrect jar: {jar}\n{url}")
            jars.append(str(jar))
        classes = build / "classes"
        classes.mkdir()
        classpath = os.pathsep.join(jars)
        self.classpath = os.pathsep.join((str(classes), classpath))
        sources = sorted((self.checkout / "src/main/java/amlsim").rglob("*.java"))
        command([javac, "-encoding", "UTF-8", "-cp", classpath, "-d", str(classes),
                 *(str(path) for path in sources)], cwd=self.checkout, env=self.env)

    def run(self, work, target, *, smoke=False):
        config = self.config
        steps = config["smoke_steps" if smoke else "total_steps"]
        name = "fincloud_smoke" if smoke else config["simulation_name"]
        effective = read_json(self.checkout / config["base_config"])
        effective["general"].update(random_seed=config["random_seed"], simulation_name=name, total_steps=steps)
        effective["input"]["directory"] = config["input_directory"]
        input_dir = Path(config["input_directory"])
        shutil.copytree(self.checkout / input_dir, work / input_dir)
        (work / effective["output"]["directory"]).mkdir(parents=True)
        run_config = work / "config.json"
        write_json(run_config, effective)
        graph = self.checkout / "scripts/transaction_graph_generator.py"
        runtime = config["runtime"]
        packages = [f"{name}=={version}" for name, version in runtime["packages"].items()]
        command([sys.executable, "-c", GRAPH_RUNNER, str(graph), run_config.name, runtime["python"], *packages],
                cwd=work, env=self.env)
        command([self.java, f"-Xmx{runtime['java_heap']}", "-Duser.language=en", "-Duser.country=US",
                 "-Dfile.encoding=UTF-8", "-cp", self.classpath, "amlsim.AMLSim", run_config.name],
                cwd=work, env=self.env)
        copy_file(work / effective["temporal"]["directory"] / name / "accounts.csv",
                  target / SOURCE_DIR / "accounts.csv")
        copy_file(work / effective["output"]["directory"] / name / "tx_log.csv",
                  target / SOURCE_DIR / "tx_log.csv")
        copy_file(run_config, target / SOURCE_CONFIG)


def bundled_source(target, config):
    pinned = {row["path"]: row["sha256"] for row in read_csv(PACKAGE / "SHA256SUMS.csv", CHECKSUM_FIELDS)}
    paths = (SOURCE_CONFIG, *(SOURCE_DIR / name for name in SOURCE_SCHEMAS))
    for path in paths:
        require(file_hash(PACKAGE / path) == pinned[path.as_posix()], f"bundled source checksum failed: {path}")
        copy_file(PACKAGE / path, target / path)
    original = read_json(PACKAGE / "manifest.json")["generator"]
    require(original == config["amlsim"], "AMLSim settings changed. Use the full simulator to regenerate the source.")


def prepare_package(target, config):
    for path in REFERENCE_FILES:
        copy_file(PACKAGE / path, target / path)
    source = convert(target, config, config["amlsim"]["total_steps"])
    checks, summary = inspect_package(target)
    require(source["retained_transactions"] == summary["raw"]["rows"]["transactions"],
            "retained transaction count differs from source")
    paths = (SOURCE_CONFIG, *(SOURCE_DIR / name for name in SOURCE_SCHEMAS))
    manifest = {
        "dataset": "FinCloud monitoring / locally generated synthetic IBM AMLSim output",
        "license": {"upstream": "Apache-2.0", "license_file": "LICENSE", "modification_notice": "NOTICE.txt"},
        "generator": config["amlsim"],
        "configuration": {"path": "config.json", "sha256": file_hash(target / "config.json")},
        "effective_amlsim_config": SOURCE_CONFIG.as_posix(),
        "source": {**source, "sha256_by_path": dict(checksum_rows(target, paths))},
        "table_rows": summary["raw"]["rows"],
        "conversion": {
            "settings": config["conversion"],
            "customer_id": "MC plus numeric suffix of CUSTOMER_ID, minimum width 4",
            "account_id": "MA plus ACCOUNT_ID, minimum width 4; transactions use paying account nameOrig",
            "transaction_id": "MT plus the 1-based tx_log.csv data-record number, minimum width 6",
            "timestamp": "start_local + step × seconds_per_step + SHA-256 offset within the step",
            "amount": "exact Decimal of printed tx_log.csv amount × amount_multiplier, two decimal places",
            "category_and_offset_hash": "unsigned big-endian SHA-256 of UTF-8 seed:field:key modulo value count",
            "category_keys": {"region": "CUSTOMER_ID", "risk_level": "CUSTOMER_ID",
                              "account_type": "ACCOUNT_ID", "channel": "tx_log.csv data-record number"},
            "time_offset_key": "field=time, key=tx_log.csv data-record number",
            "excluded_from_monitoring_tables": ["nameDest", "isSAR", "alertID", "IS_SAR", "balances", "source type"],
        },
        "fixture_origin": "Hand-authored from fixed-window specifications before SQL evaluation",
    }
    write_json(target / "manifest.json", manifest)
    write_json(target / "quality/summary.json", summary)
    return checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="new directory for the delivery")
    parser.add_argument("--amlsim", type=Path, help="pinned IBM AMLSim checkout with its jars")
    java_home = os.environ.get("JAVA_HOME")
    parser.add_argument("--java-home", type=Path, default=Path(java_home) if java_home else None)
    parser.add_argument("--smoke", action="store_true", help="run the short simulation and print source checks")
    args = parser.parse_args()
    if args.smoke and (not args.amlsim or args.output):
        parser.error("--smoke requires --amlsim and prints results without --output")
    if not args.smoke and not args.output:
        parser.error("--output is required")

    try:
        config = read_json(PACKAGE / "config.json")
        with TemporaryDirectory(prefix="fincloud-amlsim-") as temporary:
            build = Path(temporary)
            simulator = Simulator(args.amlsim, args.java_home, config["amlsim"], build) if args.amlsim else None
            if args.smoke:
                target = build / "smoke"
                simulator.run(build / "run-smoke", target, smoke=True)
                source = convert(target, config, config["amlsim"]["smoke_steps"])
                _, _, summary = inspect_tables(target / "raw", config, 1)
                print(f"PASS: {source}; converted: {summary}")
                return

            output = args.output.resolve()
            require(not output.exists(), f"output already exists: {output}")
            output.parent.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(prefix=".fincloud-staging-", dir=output.parent) as staged:
                first, repeat = (Path(staged) / name for name in ("first", "repeat"))
                for target in (first, repeat):
                    if simulator:
                        simulator.run(build / target.name, target)
                    else:
                        bundled_source(target, config)
                    checks = prepare_package(target, config)
                require(checksum_rows(first, REPRO_FILES) == checksum_rows(repeat, REPRO_FILES),
                        "source or converted files differed across two runs")
                write_json(first / "quality/validation.json", {
                    "passed": True,
                    "checks": checks,
                    "reproducibility": {
                        "passed": True,
                        "mode": "two_fresh_amlsim_runs" if simulator else "two_conversions_from_bundled_output",
                        "files_compared": len(REPRO_FILES),
                        "comparison": "SHA-256 byte equality",
                    },
                })
                write_csv(first / "SHA256SUMS.csv", CHECKSUM_FIELDS, checksum_rows(first, DELIVERY_FILES))
                first.rename(output)
                print(f"PASS: {checks['minimum_transactions']['actual']:,} transactions written to {output}")
    except (OSError, ValueError, InvalidOperation, csv.Error, KeyError) as error:
        parser.exit(1, f"Generation failed: {error}\n")


if __name__ == "__main__":
    main()
