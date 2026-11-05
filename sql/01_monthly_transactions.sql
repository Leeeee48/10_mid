-- Run one statement at a time in Athena, us-east-1.
-- Input: the processed Parquet dataset, not raw CSV.
SELECT
    date_format(transaction_time, '%Y-%m') AS month,
    COUNT(*) AS transaction_count,
    SUM(amount) AS total_amount
FROM fincloud_mvp.processed_transactions
GROUP BY 1
ORDER BY 1;
