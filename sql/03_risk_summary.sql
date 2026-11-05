-- risk_level is a simulated classification, not a risk prediction.
SELECT
    c.risk_level,
    COUNT(DISTINCT c.customer_id) AS active_customer_count,
    COUNT(*) AS transaction_count,
    CAST(ROUND(CAST(SUM(t.amount) AS DECIMAL(28,6)) / COUNT(*), 2)
         AS DECIMAL(28,2)) AS average_amount
FROM fincloud_mvp.processed_transactions t
JOIN fincloud_mvp.processed_accounts a ON t.account_id = a.account_id
JOIN fincloud_mvp.processed_customers c ON a.customer_id = c.customer_id
GROUP BY c.risk_level
ORDER BY CASE c.risk_level
    WHEN '低' THEN 1
    WHEN '中' THEN 2
    WHEN '高' THEN 3
END;
