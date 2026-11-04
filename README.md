## Product Goal

建立具資料分層與品質檢查的金融交易雲端分析平台，讓金融機構資料分析人員能整合客戶、帳戶與交易資料，透過 SQL 自助查詢，減少重複整理工作並確保分析結果可追溯、可重現。

## 角色名單

| 姓名／分支 | 角色 | 分工 |
|---|---|---|
| 李芷琪/lee | Product Owner（PO），兼 AWS 技術實作 | 定義與確認需求、管理 Product Backlog 優先順序、確認成果符合目標、統整並繳交成果，負責簡報開場與收尾。同時負責 S3、Glue、Athena 資料管線、ETL 與 SQL、架構圖、結果對帳及 MVP 證據 |
| 陳宥憲/chen | Developer，資料準備與分析 | 準備資料、來源與授權說明、資料字典、清理規則及本機基準結果，整理分析洞察，協助製作提案書與簡報 |
| 許育偉/hsu | Scrum Master（SM），兼 QA 與視覺化 | 追蹤進度、整理 Scrum 紀錄、製作儀表板、重現驗收，以及整理法遵、風險與成本 |


## 資料與重現方式

資料位於 `fincloud_data/`，改製自 IBM AMLSim 官方合成範例。
來源、授權與新增模擬欄位詳見該資料夾內的說明文件。

- 小批測試輸入：`fincloud_data/01_sample/raw/`
- 完整範例輸入：`fincloud_data/02_full/raw/`
- 分析核對結果：`fincloud_data/02_full/expected/`
- 資料字典：`fincloud_data/資料字典.csv`
- 品質報告：`fincloud_data/資料品質報告.md`

重新產生資料：

python fincloud_data/generate_data.py

## 專案目錄

|目錄|內容|狀態|
|---|---|---|
|`fincloud_data/`|來源、授權、三表資料、產生程式、品質檢查與分析基準|已加入；本機驗證通過|
|`aws/`|Glue／S3／Athena 設定與執行說明|待 AWS 負責組員補實作|
|`evidence/aws/`|AWS 成功執行截圖與操作證據|待補；現有本機驗證不能替代|
|`docs/slides/`|正式簡報|待補|
|`docs/proposal/`|正式提案書|待補|
|`docs/scrum/`|Backlog、PR、Burndown、Retro 與回饋紀錄|待補實際證據|

資料保留與排除原因見 [資料交付檢核](docs/資料交付檢核.md)。

## 本機資料重現

Python 3.10 以上，無需額外套件或網路。請在專案根目錄執行：

```bash
python fincloud_data/generate_data.py
```

固定亂數種子為 `20261104`。首次接 AWS 請使用 `01_sample/raw`，確認後再改用 `02_full/raw`。不同資料組請放不同 S3 路徑，避免重複計算。

完整範例共 30 位合成客戶、30 個帳戶及 133 筆交易，總額為模擬新臺幣 1,183,360.00 元。基準分析與本機驗證不表示已在 Learner Lab 跑通。

## 資料來源與使用限制

來源為 IBM/AMLSim 固定版本的合成範例，保留 Apache-2.0 授權與修改說明。沒有真實個資；地區、帳戶類型、風險分類、通路、臺幣與時間為明示模擬設定。詳見 [來源授權與欄位轉換](fincloud_data/來源授權與欄位轉換.md)。

三張表來自同一個底層公開合成來源；若作為三個模擬業務系統匯出，須如實標示，並確認符合老師對「三個來源」的要求。

## AI 使用聲明

本次資料包的欄位轉換、產生程式、品質檢查、分析基準及文件草稿使用 OpenAI Codex 協助製作。已執行本機重現與對帳；組員仍需檢視內容、完成 AWS 驗證，並依各自實際使用情況補充工具用途、查核方式與修正紀錄。
