# AWS MVP 重現與交接步驟

整理日期：2026-11-05（Asia/Taipei）。本文件依本機程式、下載結果與使用者操作畫面整理，供 C 獨立重現，不代表 C 已驗收。

## 1. 環境與資料

|項目|設定|
|---|---|
|教學環境|AWS Academy Learner Lab，服務與權限以當次 Lab README 為準|
|Region|us-east-1|
|Bucket|10-midterm，這是本次既有名稱。新帳號若無法取得此名稱，需建立自己的 Bucket 並同步修改程式、SQL 建表位置及 Crawler 路徑|
|IAM role|使用現有 LabRole。建立 Crawler 時選 Use another role，不選 Create default role|
|Database|fincloud_mvp，標準 Glue Database|
|原始資料|A 的 fincloud_data/02_full/raw 三份 CSV，客戶 30、帳戶 30、交易 133|
|資料字典與基準|A 的 fincloud_data/資料字典.csv、README.md、02_full/expected/|
|注意|實際來源前綴雖叫 raw/sample，這次裝的是 02_full，不能按資料夾名稱推定是 20 筆 sample|

A 的完整資料包應由 A 的資料交付 PR 合併取得。本交付沒有再複製一份 raw 或 expected，以免產生兩個資料來源。請依 A 在 Repo 實際採用的目錄找到上述檔案。保留來源、LICENSE、NOTICE 與欄位轉換說明，不能將三張表宣稱為三個獨立底層來源。

## 2. S3 原始資料

確認 Bucket 為私有、Block Public Access 全開，並檢查預設加密設定，保存設定證據。以下既有路徑每個只放該表的 CSV：

```text
s3://10-midterm/raw/sample/customers/customers.csv
s3://10-midterm/raw/sample/accounts/accounts.csv
s3://10-midterm/raw/sample/transactions/transactions.csv
```

三表使用同一版本。不要放入 sample／full 副本、expected、品質報告或 .DS_Store。

## 3. raw Catalog 與 Athena

建立 fincloud_mvp 資料庫。建立 fincloud_sample_raw Crawler，分別加入上述三個資料夾來源，Recrawl all、現有 LabRole、輸出 fincloud_mvp、表名前綴 raw_、On demand，執行一次。

預期 raw_customers、raw_accounts、raw_transactions。核對各表 Location、欄位順序、名稱、型態與 CSV 表頭設定。這次客戶／帳戶表被辨識為 col0／col1／col2，且表頭多算一筆，已在 Athena 修正欄名並設定 skip.header.line.count=1。條件式修復與檢查 SQL 放在 sql/00_validation_and_raw_schema.sql，每次只執行需要的一段，已修正就不再改名。若重跑 raw Crawler，須再檢查是否覆蓋手動設定。

Athena 選 AwsDataCatalog、fincloud_mvp、primary workgroup，查詢結果位置設定為 s3://10-midterm/athena-results/。原始表核對筆數 30／30／133，交易總額 1183360.00，三表 JOIN 後仍為 133 筆與 28 位有交易客戶。

## 4. Glue ETL

建立 fincloud_raw_to_parquet，類型 Spark／Python Script editor，貼入 etl/fincloud_raw_to_parquet.py。讀取 S3 CSV，與 Crawler 的欄名推斷無關。

已確認 Job 成功執行。使用者提供的 Runs 畫面可見 Glue 6.0、G.1X、2 DPU、0 次重試；[PR #7 的原始成功截圖](https://github.com/Leeeee48/10_mid/blob/0cca4ead3be8edf54ce489d29da1fa6b9250ebc6/evidence/screenshots/glue_job_succeeded.jpg)可追溯此觀測。完整 Job details、bookmark、timeout 與 Script 雜湊仍待 B 補錄。重現時先確認當次 Lab 可使用該版本與 Worker；若更改版本，另記實際設定，不能把建議值當成原成功值。可討論的重現設定為 G.1X、2 workers、Job bookmark Disable、Maximum retries 0、Job timeout 10 分鐘；除截圖已顯示的項目外均屬建議，未冒充原始設定。角色用現有 LabRole，需具備 S3 讀寫、Glue 與日誌的必要權限。若 Lab 不支援該版本或 Worker，先對照 Lab README。不要為解決錯誤任意擴權。

Script filename 建議 fincloud_raw_to_parquet.py，Script path 設 s3://10-midterm/scripts/，Temporary path 設 s3://10-midterm/temp/。程式只需要系統提供的 JOB_NAME，不需額外 Python 套件。先 Save 再 Run。

第一版功能：檢查表頭、必填值、ID 空白與唯一性、風險與通路列舉、父表外鍵、日期及正值金額。合法資料轉為 Parquet Snappy，amount 為 DECIMAL(18,2)，時間使用 Asia/Taipei，交易按 year／month 分區。所有資料驗證完成後才開始寫出。

限制：這版遇到錯誤即停止，不執行 A 規格中的重複列保留與問題資料隔離，也未建立 curated 層。用 03_quality_fixture 會預期失敗，不能宣稱它已成功隔離。驗證由 driver 記憶體處理，只適用目前小型資料。分表寫入非原子操作，失敗可能留下部分 Parquet，只讓成功且有摘要的批次進入下游。

## 5. 本次輸出與重跑注意

已成功的 run_id：20261104T181409Z_f0de5e0c。

```text
s3://10-midterm/processed/20261104T181409Z_f0de5e0c/customers/
s3://10-midterm/processed/20261104T181409Z_f0de5e0c/accounts/
s3://10-midterm/processed/20261104T181409Z_f0de5e0c/transactions/year=2026/month=.../
s3://10-midterm/quality/20261104T181409Z_f0de5e0c/summary.json
```

evidence/summary.json 已保留本次摘要。重跑會自動產生新的 UTC 時間加亂數 run_id，舊輸出不被覆蓋。務必讀新摘要的 output，將下游 Crawler 的三個來源全部改為同一次成功執行的子路徑。不得掃整個 processed，避免多批重複計算。

## 6. processed Crawler 與核對

建立 fincloud_processed_parquet Crawler，分別加入同一成功 run_id 的 customers／accounts／transactions 三個資料夾。選現有 LabRole、輸出 fincloud_mvp、前綴 processed_、On demand、Recrawl all，執行後預期三張表，其中交易表為分區表。

本次畫面顯示 Completed、3 table changes、10 partition changes。Tables 應包含 processed_customers、processed_accounts、processed_transactions，若名稱不同需同步修改 SQL。交易 timestamp 的本地時間與 amount decimal 型態需再次核對。

Athena 每次只執行一個 SQL statement。執行 sql/00_validation_and_raw_schema.sql 的 processed 筆數與 JOIN 檢查，預期 30／30／133、JOIN 133、活躍客戶 28、總額 1183360.00。表已建立不等於資料已驗證。

## 7. 三項分析與掃描量

分別執行 sql/01_monthly_transactions.sql、02_channel_summary.sql、03_risk_summary.sql。下載結果分別存 monthly_transactions.csv、channel_summary.csv、risk_summary.csv。月份依臺灣本地時間，平均以組內總額除交易筆數，最後四捨五入至兩位小數。risk_level 只是模擬分組。

執行 sql/04_csv_parquet_comparison.sql 的兩段查詢，每次一段，Reuse query results 關閉。相同 133 筆輸入的彙總須得到相同總額。本次使用者記錄為 CSV 6.46 KB、Parquet 1.13 KB，約減少 82.5%。保存 Query ID、掃描量與截圖。這不是實際帳單降低比例或大型效能保證，也未單獨量測分區篩選。

## 8. C 驗收與後續

- 獨立 clone 組別 Repo，依步驟重跑，保存新的 run_id 及實際設定。
- 逐組對照 A 的 02_full/expected/ 與 AWS 下載結果，不只比較總和。
- 確認三份資料同版、processed Location 同批、JOIN 不增加或遺失交易。
- 檢查輸出筆數與金額、月份分組、中文通路與平均精度。
- 保存三張圖與三則洞察，標示合成資料與模擬分類。
- 補齊 evidence/README.md 的附件及驗收紀錄，不偽造已完成狀態。
- 執行完確認無持續 Job／Crawler，手動結束 Lab。另保留 Repo 程式、設定與證據，供下次重現。


## 本輪C的部分驗收（2026-11-05）

本輪完成固定main版本的本機資料包測試（6個PASS）與下載彙總對帳（通路12、風險9、月份20項皆一致），並補齊628／970ms量測的查詢日期與ID，見[QA紀錄](qa/README.md)。這些是部分驗收；沒有全新clone並重新執行AWS，不變更本文件對完整重跑與逐列核對尚缺的說明。
