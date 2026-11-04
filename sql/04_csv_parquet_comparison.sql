-- Execute these two statements SEPARATELY. Disable Reuse query results.
-- Record Data scanned and the execution ID for each run.
SELECT COUNT(*) AS transaction_count,
       SUM(CAST(amount AS DECIMAL(18,2))) AS total_amount
FROM fincloud_mvp.raw_transactions;

SELECT COUNT(*) AS transaction_count,
       SUM(CAST(amount AS DECIMAL(18,2))) AS total_amount
FROM fincloud_mvp.processed_transactions;
