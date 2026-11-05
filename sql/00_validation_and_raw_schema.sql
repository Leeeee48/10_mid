-- Reference/repair commands: execute only the relevant statement, one at a time.
-- Inspect the schema before modifying it. Do not rerun CHANGE COLUMN after repair.
DESCRIBE fincloud_mvp.raw_customers;
DESCRIBE fincloud_mvp.raw_accounts;

-- Use only if the source CSV has the documented three-column order
-- and the catalog still calls these columns col0, col1, col2.
ALTER TABLE fincloud_mvp.raw_customers CHANGE COLUMN col0 customer_id string;
ALTER TABLE fincloud_mvp.raw_customers CHANGE COLUMN col1 region string;
ALTER TABLE fincloud_mvp.raw_customers CHANGE COLUMN col2 risk_level string;
ALTER TABLE fincloud_mvp.raw_customers SET TBLPROPERTIES ('skip.header.line.count'='1');
ALTER TABLE fincloud_mvp.raw_accounts CHANGE COLUMN col0 account_id string;
ALTER TABLE fincloud_mvp.raw_accounts CHANGE COLUMN col1 customer_id string;
ALTER TABLE fincloud_mvp.raw_accounts CHANGE COLUMN col2 account_type string;
ALTER TABLE fincloud_mvp.raw_accounts SET TBLPROPERTIES ('skip.header.line.count'='1');

-- After conversion: expected counts 30, 30, 133.
SELECT 'customers' AS table_name, COUNT(*) AS row_count
FROM fincloud_mvp.processed_customers
UNION ALL
SELECT 'accounts', COUNT(*) FROM fincloud_mvp.processed_accounts
UNION ALL
SELECT 'transactions', COUNT(*) FROM fincloud_mvp.processed_transactions;

-- After conversion: expected 133 joined transactions, 28 active customers,
-- and 1183360.00 total amount. Run separately from the preceding statement.
SELECT COUNT(*) AS joined_transaction_count,
       COUNT(DISTINCT c.customer_id) AS active_customer_count,
       SUM(t.amount) AS total_amount
FROM fincloud_mvp.processed_transactions t
JOIN fincloud_mvp.processed_accounts a ON t.account_id = a.account_id
JOIN fincloud_mvp.processed_customers c ON a.customer_id = c.customer_id;
