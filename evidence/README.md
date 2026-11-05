# AWS 證據索引

整理日期：2026-11-05。CSV 與摘要採用使用者實際下載的檔案，未以 A 的 expected 檔案冒充 AWS 結果。

|檔案|原始檔名／來源|用途|
|---|---|---|
|monthly_transactions.csv|Downloads/d732f7d4-7364-4d9f-981a-d8b47aabae73.csv|Athena 每月統計下載結果|
|channel_summary.csv|Downloads/a7f82544-0de4-4119-8cca-10337b943592.csv|Athena 通路統計下載結果|
|risk_summary.csv|Downloads/cb2bdfc8-b3b3-4b77-9100-a0498d9f0822.csv|Athena 模擬風險分類下載結果|
|summary.json|Downloads/summary.json，使用者由 S3 quality 下載|Job 執行摘要，run_id 為 20261104T181409Z_f0de5e0c|
|csv_parquet_comparison.csv|使用者回報的兩次 Athena 掃描量，對話截圖亦顯示相同數值|掃描量比較紀錄，尚未附兩次原始執行資訊匯出|
|screenshots/channel_query_completed.png|使用者提供的 Athena 截圖|顯示 Completed 與四通路結果，SQL 上半部未完整顯示，配合 sql/02_channel_summary.sql 閱讀|

## 待補截圖或執行資訊

- [x] S3 Block Public Access 與預設加密設定截圖已附。
- [x] Glue Job Runs 的 Succeeded 畫面已附，可見2 DPUs、G.1X、Glue 6.0與0重試。
- [ ] 完整Job details及成功Run實際Script匯出核對。
- [x] S3 processed/customers 的Snappy Parquet檔案截圖已附。
- [x] 交易year=2026下month=1至10共10個目錄截圖已附。
- [ ] 各月份目錄內Parquet物件仍未逐一附圖。
- [x] processed Crawler的Completed、3 table changes、10 partition changes截圖已附。
- [x] Data Catalog的raw／processed六張表及格式分類截圖已附。
- [ ] 各表完整Location，現有畫面欄位截斷。
- [x] Parquet 133筆、1183360.00的Athena核對畫面已附。
- [x] 風險分類Completed與三組結果截圖已附。
- [x] 每月分析Completed、完整SQL與10個月份結果截圖已附。此次查詢包含月份、筆數與總額，未顯示Query ID。
- [x] CSV／Parquet相同CAST彙總SQL、Completed與Data scanned兩張截圖已附，結果重用皆關閉。
- [x] CSV 628ms／Parquet 970ms的Query ID與開始時間已由Recent Queries原檔核對，見[相關查詢CSV](qa/athena_query_executions.csv)與[來源說明](qa/source.md)。
- [ ] 這兩次彙總查詢的原始結果列CSV與精確位元組統計仍待取得；不以查詢歷史替代結果列。
- [ ] C 的獨立重現結果、逐組核對與簽核。

本次依使用者提供的桌面原檔加入11張截圖，直接複製並改檔名，未修改圖片內容，桌面原檔保留。核對原檔與Repo副本SHA-256一致。勾選只表示對應畫面已附，不代表完整安全、逐列一致性或獨立重跑驗收。summary.json的內容已與對話中的執行摘要核對一致，無法僅靠下載檔證明下載後未被修改。

## 掃描量的解讀

本次回報 CSV 6.46 KB、Parquet 1.13 KB，依畫面四捨五入值計算減少約 82.5%。此為 133 筆合成資料的相同彙總查詢，不等於實際帳單降低 82.5%，也未單獨測試分區篩選效果。小資料量不足以外推大型系統的速度與成本。

## 本次新增截圖

加入日期：2026-11-05。來源為使用者提供的桌面原檔，日期僅表示整理加入時間。

|圖片|原始檔名|可證明的事項與限制|
|---|---|---|
|[athena_raw_join_validation.png](screenshots/athena_raw_join_validation.png)|截圖 2026-11-05 02.04.49_0.png|raw三表JOIN成功，133筆、28位有交易客戶、總額1183360.00|
|[glue_job_succeeded.jpg](screenshots/glue_job_succeeded.jpg)|messageImage_1793816411355_0.jpg|Job成功，畫面顯示2 DPUs、G.1X、Glue 6.0、0重試|
|[s3_customers_parquet.jpg](screenshots/s3_customers_parquet.jpg)|messageImage_1793816517845_0.jpg|同run_id下customers的Snappy Parquet檔，未顯示交易年月分區目錄|
|[processed_crawler_completed.jpg](screenshots/processed_crawler_completed.jpg)|messageImage_1793817723468_0.jpg|Crawler Completed，3 table changes、10 partition changes|
|[glue_catalog_six_tables.jpg](screenshots/glue_catalog_six_tables.jpg)|messageImage_1793817781577_0.jpg|raw／processed共六表與CSV／Parquet分類，Location欄位截斷|
|[athena_parquet_validation.jpg](screenshots/athena_parquet_validation.jpg)|messageImage_1793818081815_0.jpg|processed交易查詢Completed，133筆、總額1183360.00，掃描1.13 KB|
|[athena_risk_summary_completed.jpg](screenshots/athena_risk_summary_completed.jpg)|messageImage_1793819228028_0.jpg|模擬風險分群Completed與三組結果，SQL上半部未顯示，配合sql/03閱讀|
|[athena_csv_scan_comparison.jpg](screenshots/athena_csv_scan_comparison.jpg)|messageImage_1793819532562_0.jpg|CSV相同CAST彙總SQL與Completed，6.46 KB、628 ms，未顯示結果列／Query ID|
|[athena_parquet_scan_comparison.jpg](screenshots/athena_parquet_scan_comparison.jpg)|messageImage_1793819541644_0.jpg|Parquet相同CAST彙總SQL與Completed，1.13 KB、970 ms，未顯示結果列／Query ID|
|[s3_block_public_access.jpg](screenshots/s3_block_public_access.jpg)|messageImage_1793822429660_0.jpg|10-midterm的Block all public access為On，不等於完整IAM最小權限驗收|
|[s3_default_encryption.jpg](screenshots/s3_default_encryption.jpg)|messageImage_1793822464517_0.jpg|10-midterm預設加密類型SSE-S3，不宣稱使用SSE-KMS或已逐物件驗證|

SSE-S3為畫面所示的預設加密類型。Crawler角色選擇畫面不替代S3安全設定。較早的三張raw表畫面不替代後來的六表畫面，已有通路成功圖也不重複加入。

格式比較截圖可直接確認628 ms與970 ms，因此此組觀測未顯示Parquet加速。只將6.46 KB與1.13 KB用於約82.5%的掃描量減幅，不推估同比帳單節省。


## 後續補入的兩張證據

2026-11-05使用者另提供兩張完整畫面，保留原內容並核對SHA-256一致。

|圖片|原始檔名|內容與範圍|
|---|---|---|
|[每月查詢成功](screenshots/athena_monthly_transactions_completed.png)|codex-clipboard-d52da0bc-263a-45bd-be00-2b3ada1a5134.png|完整SQL、Completed、2026年1至10月共10組結果，筆數合計133、總額1183360.00，掃描2.93KB，未顯示Query ID|
|[交易年月分區目錄](screenshots/s3_transactions_year_month_partitions.png)|codex-clipboard-ca6746ae-bfa4-49f4-8158-1bf9e2c05d20.png|同run_id下transactions/year=2026內共10個month目錄，未開啟每個目錄內物件，未測量分區裁剪|

month=10排在month=2前為名稱排序，並非月份缺漏。新增月份查詢的欄名transaction_month與既有CSV的month不同，但分組值、筆數與總額可按月份核對。


## C 本輪本機核對與重現

見[QA總覽](../docs/qa/README.md)與[驗收MD](../athena_channel_risk_reconciliation.md)。固定版本本機6個測試通過；通路／風險21項與另列月份20項皆一致；完整AWS重跑與逐列核對仍待完成。
