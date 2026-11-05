SELECT
    channel,
    COUNT(*) AS transaction_count,
    SUM(amount) AS total_amount,
    CAST(ROUND(CAST(SUM(amount) AS DECIMAL(28,6)) / COUNT(*), 2)
         AS DECIMAL(28,2)) AS average_amount
FROM fincloud_mvp.processed_transactions
GROUP BY channel
ORDER BY CASE channel
    WHEN 'ATM' THEN 1
    WHEN '網銀' THEN 2
    WHEN '行動銀行' THEN 3
    WHEN '臨櫃' THEN 4
END;
