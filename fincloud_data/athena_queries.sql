-- Run against CLEAN Parquet tables, not the raw error fixture.
-- Expected columns: amount DECIMAL(18,2), transaction_time TIMESTAMP
-- timestamp represents Asia/Taipei local wall time. Do not add eight hours.
-- Replace table names if your Glue catalog uses different names.

-- 1. Monthly transaction counts and TWD amount.
SELECT date_format(transaction_time, '%Y-%m') AS month,
       count(*) AS transaction_count,
       sum(amount) AS total_amount
FROM transactions
GROUP BY 1
ORDER BY 1;

-- 2. Channel statistics. Calculate from the exact total, round only at the end.
SELECT channel, count(*) AS transaction_count, sum(amount) AS total_amount,
       CAST(round(CAST(sum(amount) AS DECIMAL(28,6)) / count(*), 2)
            AS DECIMAL(28,2)) AS average_amount
FROM transactions
GROUP BY channel
ORDER BY CASE channel WHEN 'ATM' THEN 1 WHEN '網銀' THEN 2
                      WHEN '行動銀行' THEN 3 WHEN '臨櫃' THEN 4 END;

-- 3. Simulated risk groups: only customers who actually have transactions.
SELECT c.risk_level, count(DISTINCT c.customer_id) AS active_customer_count,
       count(*) AS transaction_count,
       CAST(round(CAST(sum(t.amount) AS DECIMAL(28,6)) / count(*), 2)
            AS DECIMAL(28,2)) AS average_amount
FROM transactions t
JOIN accounts a ON t.account_id = a.account_id
JOIN customers c ON a.customer_id = c.customer_id
GROUP BY c.risk_level
ORDER BY CASE c.risk_level WHEN '低' THEN 1 WHEN '中' THEN 2 WHEN '高' THEN 3 END;
