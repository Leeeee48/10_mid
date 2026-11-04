# AWS 實作交接

本目錄預留給 AWS 負責組員。目前未加入 Glue 程式、部署設定或 AWS 成功執行證據。

## 已可使用的資料

- 先測試：`../fincloud_data/01_sample/raw/`（16 客戶、16 帳戶、20 交易）。
- 完整範例：`../fincloud_data/02_full/raw/`（30 客戶、30 帳戶、133 交易）。
- 錯誤處理測試：`../fincloud_data/03_quality_fixture/raw/`。
- 三份 SQL：`../fincloud_data/athena_queries.sql`。
- 正式核對結果：`../fincloud_data/02_full/expected/`。

## 待交付內容

- [ ] Glue ETL 程式與執行參數。
- [ ] S3 raw、processed、curated 位置與資料表名稱。
- [ ] 依品質規則隔離錯誤資料，保存原因與筆數。
- [ ] 金額使用 DECIMAL(18,2)，時間視為 Asia/Taipei 當地時間。
- [ ] Parquet 與日期分區。
- [ ] Athena 三個查詢與本機基準對帳。
- [ ] 所需權限、執行順序與 README 重現步驟。
- [ ] 區分已實作與規劃中的架構元件。

不同資料集及不同資料表須使用各自 S3 前綴，勿把樣本與完整版本混在同一張表，也勿上傳整個資料包讓 Crawler 一起掃描。不得將 AWS 金鑰寫入程式或 Git。
