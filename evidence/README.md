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

- [ ] S3 Block Public Access 與預設加密設定。
- [ ] Glue Job Runs 的 Succeeded 畫面與實際 Job details 設定。
- [ ] S3 processed 的 Parquet 與交易年月分區。
- [ ] processed Crawler 的 Completed、3 table changes、10 partition changes。
- [ ] Data Catalog 的 raw／processed 六張表及其 Location。
- [ ] Parquet 133 筆、1183360.00 的 Athena 核對畫面。
- [ ] 每月分析與風險分類的 Completed 結果畫面。
- [ ] CSV／Parquet 相同彙總查詢的兩張截圖或原始執行資訊，含 Query ID 與 Data scanned。
- [ ] C 的獨立重現結果、逐組核對與簽核。

上列畫面部分已在對話中出現，但尚未取得本機影像檔放入本目錄，不因此將它們標記成已附檔。summary.json 的內容已與對話中的執行摘要核對一致，無法僅靠下載檔證明下載後未被修改。

## 掃描量的解讀

本次回報 CSV 6.46 KB、Parquet 1.13 KB，依畫面四捨五入值計算減少約 82.5%。此為 133 筆合成資料的相同彙總查詢，不等於實際帳單降低 82.5%，也未單獨測試分區篩選效果。小資料量不足以外推大型系統的速度與成本。
