# 金融交易資料上雲與自助查詢平台

11501 金融上雲實務，第 10 組，國泰主題 2 資料上雲湖倉。

## Product Goal

建立具資料分層與品質檢查的金融交易雲端分析平台，讓金融機構資料分析人員能整合客戶、帳戶與交易資料，透過 SQL 自助查詢，減少重複整理工作並確保分析結果可追溯、可重現。

主要使用者為負責例行交易報表的資料分析師。先確認資料品質與對帳結果，再比較月份、通路與模擬客戶分群，決定哪些資料需要進一步檢查。本案為教學情境，未使用國泰內部資料，不提供授信、洗錢判定或真實客戶風險評分。

## 角色名單

| 姓名／分支 | 角色 | 分工 |
|---|---|---|
| 李芷琪／lee | Product Owner（PO），兼 AWS 技術實作 | 確認需求與驗收口徑、管理 Backlog 優先順序、統整繳交。負責 S3、Glue、Athena、ETL、SQL、結果對帳及 MVP 證據，簡報開場與收尾 |
| 陳宥憲／chen | Developer，資料準備與分析 | 資料來源及授權、欄位字典、產生程式、品質規則、本機基準及分析洞察，協助提案與簡報 |
| 許育偉／hsu | Scrum Master（SM），兼 QA 與視覺化 | 進度與 Scrum 紀錄、彙總核對、獨立重現驗收、圖表、法遵風險與成本。既有提交分支亦使用 c/wesker |

## 成果與文件入口

| 項目 | 入口與狀態 |
|---|---|
| AWS 重現 | [設定、執行順序與限制](docs/aws_reproduce.md) |
| Glue 程式 | [fincloud_raw_to_parquet.py](etl/fincloud_raw_to_parquet.py) |
| Athena SQL | [schema 與筆數核對](sql/00_validation_and_raw_schema.sql)、[月別](sql/01_monthly_transactions.sql)、[通路](sql/02_channel_summary.sql)、[模擬風險分群](sql/03_risk_summary.sql)、[格式比較](sql/04_csv_parquet_comparison.sql) |
| 執行證據 | [證據索引及待補附件](evidence/README.md)、[執行摘要](evidence/summary.json)、[通路 Completed 截圖](evidence/screenshots/channel_query_completed.png) |
| 資料與基準 | [資料交付說明](fincloud_data/README.md)、[完整資料輸入](fincloud_data/02_full/raw/)、[預期分析結果](fincloud_data/02_full/expected/) |
| 驗收 | [C 的通路與分群核對](athena_channel_risk_reconciliation.md)、[下載 CSV 與 A 基準的本機比對](evidence/local_comparison.md) |
| 簡報 | [Canva 簡報](https://canva.link/pf18waslvx68dhv)。正式匯出檔與團隊確認版本待放入 [docs/slides](docs/slides/README.md) |
| 提案書 | [提案交付目錄](docs/proposal/README.md)。文件已有草稿，正式確認版 PDF 尚未加入本分支 |
| Scrum | [Product Backlog（Google Sheets）](https://docs.google.com/spreadsheets/d/1nF0QacgfN-rp1ENfK-QaVrsW7-L-UvilPvCLgt00lBA/edit?usp=sharing)、[本分支證據清單](docs/scrum/README.md)。完整歷史證據與匯出檔仍待補 |
| 成本 | [用量假設、Calculator 核對與三年成本](docs/cost_estimate.md)：畫面月費 US$11.05，按此乘 36 為 US$397.80。[本案 Pricing Calculator 分享連結](https://calculator.aws/#/estimate?id=e670b0da1149493b27e4beb7b9541b8083c1e513) |

本 README 整理於 2026-11-05（Asia/Taipei），以 lee 分支內容為範圍。[AWS 交付 PR #6](https://github.com/Leeeee48/10_mid/pull/6) 的即時合併狀態以 GitHub 為準。分支上已有檔案不代表 main 已交付，完整 clone 至 AWS 的獨立重跑仍未驗收。

## 規劃與架構文件

- [期中回饋修正提案](docs/proposal/revision.md)：2026-11-26 規劃草稿。
- [Sprint 3 Backlog 試算表](docs/scrum/sprint3_backlog.xlsx)與[線上連結](docs/scrum/sprint3_backlog連結)。
- [架構圖 v2](docs/architecture/架構圖v2.png)。
- [交易監控工作台與 main 啟動說明](monitoring/README.md#從-main-啟動)及[監控資料說明](fincloud_data/04_monitoring/README.md)。

## 已執行的 MVP 與驗收範圍

```text
人工上傳三份 CSV 至 S3 raw
  → 手動執行 Glue Job，驗證與型別轉換
  → S3 processed/<run_id>/，Parquet Snappy
  → Glue Crawler／Data Catalog
  → Athena 月別、通路與模擬風險分群查詢
  → 下載 CSV，與本機基準核對

Glue 同時寫入 quality/<run_id>/summary.json
```

教學 Region 為 `us-east-1`，使用現有 `LabRole`。成功批次為 `20261104T181409Z_f0de5e0c`。實際輸入前綴雖為 `raw/sample`，內容是 **02_full**，不能依路徑名稱誤判為 20 筆小樣本。

| 核對項目 | 結果 | 證據 |
|---|---:|---|
| 客戶／帳戶／交易 | 30／30／133 | [ETL 摘要](evidence/summary.json) |
| 有交易的不同客戶 | 28 | [C 核對紀錄](athena_channel_risk_reconciliation.md)，不是客戶主檔總數 |
| 交易總額 | 模擬新臺幣 1,183,360.00 元 | [摘要](evidence/summary.json)與[格式比較紀錄](evidence/csv_parquet_comparison.csv) |
| 月別／通路／分群 | 10／4／3 組與 A 基準一致 | [已下載結果比對](evidence/local_comparison.md) |
| C 彙總核對 | 通路 12 項、分群 9 項，共 21／21 PASS | [驗收範圍與限制](athena_channel_risk_reconciliation.md) |
| CSV／Parquet 掃描量 | 6.46 KB／1.13 KB，約減少 82.5% | [比較紀錄](evidence/csv_parquet_comparison.csv)，依畫面顯示值計算 |

21／21 PASS 只表示列出的分組數值一致，不代表逐列內容、完整品質規則、全新 clone 重跑或 PR 合併已驗收。掃描量下降不能直接解讀為查詢加速或帳單同比下降，小型合成資料也不足以外推正式規模效能。

### 目前限制

- AWS Job 採遇錯停止，全部輸入驗證通過後才寫出。未實作 A 本機流程的自動去重與錯誤隔離，`03_quality_fixture` 應觸發失敗，不能宣稱雲端已完成同樣清理。
- 寫入各表不是原子操作，寫入失敗可能殘留部分檔案。下游只能使用 Job 成功、有摘要且對帳通過的同一 run_id。
- 尚未建立 curated 發布層、自動排程與自動部署。driver 記憶體驗證與 `coalesce(1)` 僅適用目前教學規模。
- S3 加密與 Block Public Access、raw 唯讀政策、生命週期及 CloudTrail 尚缺完整可核驗設定證據。使用 LabRole 不代表正式最小權限已完成。
- 當次 Glue 版本、worker 等實際設定與成功 Job Script 的逐位元核對仍待補。重現文件中的建議設定不冒充原始執行設定。

## 資料來源與資料契約

資料改製自 IBM AMLSim 官方合成範例，固定來源 commit 為 `7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca`。保留 [LICENSE](fincloud_data/LICENSE)、[NOTICE](fincloud_data/NOTICE.txt)、[來源與欄位轉換](fincloud_data/來源授權與欄位轉換.md)、[lineage](fincloud_data/lineage/) 及 [SHA-256 清單](fincloud_data/SHA256SUMS.csv)。

| 資料組 | 用途 | 正常分析基準 |
|---|---|---|
| 01_sample | 小批正常測試 | 16 客戶、16 帳戶、20 交易，模擬總額 319,812.00 元 |
| 02_full | 本次 AWS 核對使用的完整範例 | 30 客戶、30 帳戶、133 交易，模擬總額 1,183,360.00 元 |
| 03_quality_fixture | 人工注入錯誤，用於品質規則測試 | 依[品質報告](fincloud_data/資料品質報告.md)核對排除原因，不能當成上游原有問題 |

- [欄位字典](fincloud_data/資料字典.csv)、[品質報告](fincloud_data/資料品質報告.md)、[資料交付檢核](docs/資料交付檢核.md)。
- 主外鍵：交易 `account_id` 參照帳戶，帳戶 `customer_id` 參照客戶。不同客戶數以 `customer_id` 去重計算。
- 金額使用 `DECIMAL(18,2)`／Decimal，組內總額除以交易筆數後才將均額四捨五入到兩位小數。
- 時間代表 `Asia/Taipei` 當地時間，不能再加八小時。
- 資料為合成資料，不是從真實客戶資料去識別化而成。地區、帳戶類型、風險、通路、模擬臺幣與日期均包含明示模擬規則。
- `risk_level` 不是異常交易或真實信用風險標籤。三張表來自同一底層來源，尚未證明三個獨立系統整合，課程三來源要求需向老師確認。

## 重現方式

### 本機資料產生

Python 3.10 以上，產生資料不需額外套件或網路。在 Repo 根目錄執行：

```bash
python fincloud_data/generate_data.py
```

固定亂數種子為 `20261104`。產生器規則與核對方式見 [fincloud_data/README.md](fincloud_data/README.md)。此步驟只重現本機資料，不會建立 AWS 資源。

### AWS 執行

1. 取得本分支固定 commit 與 `02_full/raw` 三份 CSV。確認 30／30／133、授權及來源版本。
2. 在 `us-east-1` 準備自有 S3 bucket，確認禁止公開與加密。新 bucket 名稱不同時，修改 ETL 內的 `bucket` 變數、Crawler 來源及 Athena 輸出位置。
3. 上傳三份 CSV 到各自資料夾。建立 raw Crawler、資料庫 `fincloud_mvp` 及 `raw_` 表，檢查欄名與 CSV 標頭是否被計入。
4. 建立 Glue Spark Python Job，使用現有 LabRole 與 [ETL 程式](etl/fincloud_raw_to_parquet.py)，保存實際設定後執行。
5. 讀取新產生的 `quality/<run_id>/summary.json`。processed Crawler 的三個來源只指向同一成功 run_id 的子資料夾，避免掃入多批重複資料。
6. Athena 設定結果位置，依 [00 驗證檔](sql/00_validation_and_raw_schema.sql)選擇需要的 statement，每次只執行一段。再分別執行 01 至 03 查詢，下載 CSV 與 `02_full/expected` 逐組核對。
7. 依 04 檔比較相同邏輯的 CSV／Parquet，關閉結果重用並保存 Query ID、查詢日期、結果及掃描量。驗收後確認沒有持續執行資源並 End Lab。

完整路徑、設定、schema 修復條件與重跑限制見 [AWS 重現文件](docs/aws_reproduce.md)。遇錯須先查明原因，不略過驗證。新執行會產生新 run_id，核對資料值而非要求批次編號或 Spark 檔名相同。

## 決策紀錄

下表整理目前實作採用的選擇與理由，不冒充過去會議逐字紀錄。

| 決策 | 理由與影響 |
|---|---|
| 先做批次 S3 → Glue → Athena | 對應資料上雲首段與分析師 SQL 核對需求，期中不建即時交易或風險模型 |
| 原始與處理資料以 run_id 分開 | 保留來源及同批摘要，重跑不覆蓋舊輸出，下游須選定成功批次 |
| AWS 第一版遇錯停止 | 先確保合法輸入能轉換且可對帳，去重與隔離列為後續功能，與本機清理流程分開驗收 |
| Parquet Snappy，交易按年月分區 | 明確金額與時間型別，後續可測選欄與分區查詢，目前只證明小資料彙總掃描量變化 |
| 使用既有 LabRole | 避免 Lab 不允許的 CreateRole，正式角色分離與權限驗收另行設計 |
| 共用版本化 SQL 與 Decimal 口徑 | 減少各自計算造成差異，來源、查詢與結果均需能回查 |

## Scrum 與交付狀態

- **Product Backlog：**[Google Sheets 任務清單](https://docs.google.com/spreadsheets/d/1nF0QacgfN-rp1ENfK-QaVrsW7-L-UvilPvCLgt00lBA/edit?usp=sharing)。故事內容、驗收條件、估點、優先級、討論與負責人由 PO 與 SM 維護。此連結不代表各欄位已完成驗收，繳交時另保存 CSV 或截圖，並確認老師與 TA 可存取。
- [本分支 Scrum 清單](docs/scrum/README.md)尚不等於實際證據。Sprint 1–2 原始目標、逐日剩餘點數、Burndown、Retro 日期與決議仍須依實際紀錄補齊。
- C 另整理了[固定版本的 Scrum 補充入口](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/README.md)、[Retro 待補紀錄](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/retrospective.md)、[業師回饋待補紀錄](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/mentor_feedback.md)及 [PR 審查紀錄](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/pr_review_log.md)。這些連結是其他 commit 的內容，不能視為本分支已整合或缺失歷史證據已補齊。
- 10/29 業師回饋原文、`mentor` Issue 與 Backlog 排序調整待補，不以組員 code review 代替。期中發表後由 SM 記錄實際回饋，建立 `review` Issue，再決定 Sprint 3 優先順序。
- 每位組員至少 2 個已合併 PR 與 2 則審查留言須逐人核對。[PR 清單](https://github.com/Leeeee48/10_mid/pulls?q=is%3Apr)為即時來源，空白 Approve 或單字回應不保證符合具體審查要求。
- Definition of Done：程式與設定完成審查合併、資料與授權齊備、正負案例符合預期、結果與基準一致、非原操作人員可按文件重跑、證據能連到固定版本，並由 QA／PO 接受。個別截圖或彙總通過不能代替全部條件。

| 後續 Sprint | 規劃目標，須依實際 Review 調整 |
|---|---|
| Sprint 3 | 整合 main，完成獨立重跑、安全證據及資料來源範圍確認 |
| Sprint 4 | 錯誤隔離與重送、curated 發布、自動化設定及負向驗收 |
| Sprint 5 | 擴大樣本，重複量測掃描量、時間與成本，完成交接 |

## AI 使用聲明

本組使用 OpenAI Codex 協助整理需求、資料欄位轉換與產生程式、品質檢查、ETL 與 SQL、CSV 比對。AWS Console 由組員操作，執行成果依實際截圖與下載檔核對，AI 的本機檢查不等於重新連線 AWS 執行。

來源、授權與模擬規則保留於資料包。組員須審查程式、數字、引用與最後交付，對內容負責。未把 AI 建議當成真實會議、業師回饋、燃盡紀錄、正式法遵結論或未執行過的驗收證據。