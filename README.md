## Product Goal

建立具資料分層與品質檢查的金融交易雲端分析平台，讓金融機構資料分析人員能整合客戶、帳戶與交易資料，透過 SQL 自助查詢，減少重複整理工作並確保分析結果可追溯、可重現。

## 角色名單

| 姓名／分支 | 角色 | 分工 |
|---|---|---|
| 李芷琪/lee | Product Owner（PO），兼 AWS 技術實作 | 定義與確認需求、管理 Product Backlog 優先順序、確認成果符合目標、統整並繳交成果，負責簡報開場與收尾。同時負責 S3、Glue、Athena 資料管線、ETL 與 SQL、架構圖、結果對帳及 MVP 證據 |
| 陳宥憲/chen | Developer，資料準備與分析 | 準備資料、來源與授權說明、資料字典、清理規則及本機基準結果，整理分析洞察，協助製作提案書與簡報 |
| 許育偉/hsu | Scrum Master（SM），兼 QA 與視覺化 | 追蹤進度、整理 Scrum 紀錄、製作儀表板、重現驗收，以及整理法遵、風險與成本 |

## AWS MVP 實作與驗收入口

- [AWS 重現與交接步驟](docs/aws_reproduce.md)
- [Glue ETL 程式](etl/fincloud_raw_to_parquet.py)
- [Athena SQL](sql/)
- [下載結果、執行摘要與證據待補清單](evidence/README.md)

本次使用 A 的完整來源資料：客戶 30、帳戶 30、交易 133，模擬交易總額 1,183,360.00，28 位客戶有交易。實際 S3 前綴雖為 raw/sample，內容為新版 02_full。

已由使用者操作畫面及下載檔確認的流程為 S3 raw CSV → Glue 驗證與 Parquet 轉換 → Data Catalog → Athena。C 的獨立重現驗收尚待進行。目前程式為遇錯停止版本，未實作重複資料清理與隔離、curated 層。不得將規劃功能描述成已完成。
