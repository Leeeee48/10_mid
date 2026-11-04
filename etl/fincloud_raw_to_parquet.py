"""Glue Spark MVP: validate the current small dataset, then write Parquet.

This first version rejects invalid input instead of quarantining it.
Each run writes a separate output prefix and does not modify raw data.
"""
import csv
import io
import json
import re
import sys
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

import boto3
from awsglue.context import GlueContext
from awsglue.job import Job
from awsglue.utils import getResolvedOptions
from pyspark.context import SparkContext
from pyspark.sql import functions as F
from pyspark.sql.types import StructType, StructField, StringType

FIELDS = {
    "customers": ["customer_id", "region", "risk_level"],
    "accounts": ["account_id", "customer_id", "account_type"],
    "transactions": ["transaction_id", "account_id", "transaction_time", "amount", "channel"],
}


def validate_csv(text, table, parent_ids=None):
    reader = csv.DictReader(io.StringIO(text, newline=""))
    fields = FIELDS[table]
    if reader.fieldnames != fields:
        raise ValueError(f"{table}: header must be {fields}, got {reader.fieldnames}")
    rows = []
    seen = set()
    for number, row in enumerate(reader, 2):
        def require(ok, reason):
            if not ok:
                raise ValueError(f"{table}: record near line {number}: {reason}")
        require(None not in row, "extra CSV values")
        require(all(row.get(c) is not None and row[c].strip() for c in fields), "missing value")
        for c in fields:
            if c.endswith("_id"):
                require(row[c] == row[c].strip(), "ID whitespace")
        key = row[fields[0]]
        require(key not in seen, "duplicate or conflicting primary key")
        seen.add(key)
        if table == "customers":
            require(row["risk_level"] in {"低", "中", "高"}, "invalid risk level")
        elif table == "accounts":
            require(row["customer_id"] in parent_ids, "unknown customer")
        else:
            require(row["account_id"] in parent_ids, "unknown account")
            require(row["channel"] in {"ATM", "網銀", "行動銀行", "臨櫃"}, "invalid channel")
            value = row["amount"]
            require(re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", value) is not None, "invalid amount format")
            require(Decimal(value) > 0 and Decimal(value) < Decimal("10000000000000000"), "amount out of DECIMAL(18,2) range")
            value = row["transaction_time"]
            require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}", value) is not None, "invalid timestamp format")
            datetime.strptime(value, "%Y-%m-%d %H:%M:%S")
        rows.append(row)
    if not rows:
        raise ValueError(f"{table}: no data records")
    return rows


def main():
    args = getResolvedOptions(sys.argv, ["JOB_NAME"])
    glue = GlueContext(SparkContext.getOrCreate())
    spark = glue.spark_session
    spark.conf.set("spark.sql.session.timeZone", "Asia/Taipei")
    job = Job(glue)
    job.init(args["JOB_NAME"], args)
    bucket = "10-midterm"
    source = "raw/sample"  # Currently contains the 133-transaction full dataset.
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "_" + uuid4().hex[:8]
    output = f"processed/{run_id}"
    s3 = boto3.client("s3")
    data = {}
    sources = {}
    for table in FIELDS:
        key = f"{source}/{table}/{table}.csv"
        obj = s3.get_object(Bucket=bucket, Key=key)
        sources[table] = {"key": key, "etag": obj["ETag"], "version_id": obj.get("VersionId")}
        text = obj["Body"].read().decode("utf-8-sig")
        parent = None
        if table == "accounts":
            parent = {r["customer_id"] for r in data["customers"]}
        elif table == "transactions":
            parent = {r["account_id"] for r in data["accounts"]}
        data[table] = validate_csv(text, table, parent)
    # Validate every input before writing any output.
    for table, rows in data.items():
        schema = StructType([StructField(c, StringType(), False) for c in FIELDS[table]])
        df = spark.createDataFrame([tuple(r[c] for c in FIELDS[table]) for r in rows], schema)
        if table == "transactions":
            df = df.withColumn("amount", F.col("amount").cast("decimal(18,2)"))
            df = df.withColumn("transaction_time", F.to_timestamp("transaction_time", "yyyy-MM-dd HH:mm:ss"))
            df = df.withColumn("year", F.year("transaction_time")).withColumn("month", F.month("transaction_time"))
            df.coalesce(1).write.mode("errorifexists").option("compression", "snappy").partitionBy("year", "month").parquet(f"s3://{bucket}/{output}/{table}/")
        else:
            df.coalesce(1).write.mode("errorifexists").option("compression", "snappy").parquet(f"s3://{bucket}/{output}/{table}/")
    summary = {
        "job_name": args["JOB_NAME"], "run_id": run_id,
        "synthetic_data": True, "timezone": "Asia/Taipei", "sources": sources,
        "row_counts": {t: len(rows) for t, rows in data.items()},
        "transaction_total_amount": str(sum((Decimal(r["amount"]) for r in data["transactions"]), Decimal("0.00"))),
        "output": f"s3://{bucket}/{output}/",
        "validation_policy": "fail fast; no deduplication or quarantine in this version",
        "scope": "small teaching dataset; driver-memory validation is not a large-scale ETL design",
    }
    s3.put_object(Bucket=bucket, Key=f"quality/{run_id}/summary.json", Body=json.dumps(summary, ensure_ascii=False, indent=2).encode("utf-8"), ContentType="application/json")
    print(json.dumps(summary, ensure_ascii=False))
    job.commit()


if __name__ == "__main__":
    main()
