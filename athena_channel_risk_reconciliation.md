# C 驗收紀錄：Athena 彙總核對與 CSV／Parquet 比較

## 驗收結論

**四個通路的 12 項數值全部一致。**

**低、中、高三個模擬風險分群的 9 項數值全部一致。**

本次兩項彙總核對合計 **21／21 項 PASS**；通路及風險分群皆合計 133 筆交易，風險分群涵蓋 28 位有交易的不同客戶。通路交易總額為 **新臺幣 1,183,360.00 元（合成資料）**。

「PASS」表示本紀錄列出的彙總數值相符，不代表 GitHub PR 已核准或已合併，也不代表所有資料列與完整 ETL 重現流程皆已驗收。

本次未做逐列核對，也未完成從全新 clone 到 AWS 的完整重跑；**21／21 PASS** 僅指通路與模擬風險分群的彙總值核對。

## 資料與證據版本

- 專案：`Leeeee48/10_mid`。
- 基準資料集：A 交付的 `fincloud_data/02_full`，不混用 `01_sample` 或 `03_quality_fixture`。
- 本次讀取分支：`chen`；固定 commit：`088076b752b7ff28b0787f4c6e4b8c01f8089c62`。以下連結均固定於此版本，不宣稱已合併至 `main`。
- 通路基準：[02_full/expected/channel_summary.csv](https://github.com/Leeeee48/10_mid/blob/088076b752b7ff28b0787f4c6e4b8c01f8089c62/fincloud_data/02_full/expected/channel_summary.csv)。
- 風險分群基準：[02_full/expected/risk_summary.csv](https://github.com/Leeeee48/10_mid/blob/088076b752b7ff28b0787f4c6e4b8c01f8089c62/fincloud_data/02_full/expected/risk_summary.csv)。
- 整體核對基準：[02_full/quality/summary.json](https://github.com/Leeeee48/10_mid/blob/088076b752b7ff28b0787f4c6e4b8c01f8089c62/fincloud_data/02_full/quality/summary.json)。
- 指標定義：[A 的資料交付說明](https://github.com/Leeeee48/10_mid/blob/088076b752b7ff28b0787f4c6e4b8c01f8089c62/fincloud_data/README.md)。
- Athena 證據：使用者提供的通路查詢截圖（前一輪）與風險分群查詢截圖（本輪），兩張均顯示 `Completed`。初次由截圖擷取可見結果，再以程式核對；本輪另讀取 main 固定版本 `a53c254bf84af444d09b3266b3a2922f9ff24f3d` 中 B 整理的 `evidence/channel_summary.csv`、`risk_summary.csv`，與同版本 A 基準以 Decimal 重新核對 12＋9 項，全部一致。並由 Recent Queries 原檔補齊查詢 ID。全程未直接連線 AWS 重跑，匯出檔不構成下載後未被修改的證明。
- 金額單位：模擬新臺幣（TWD）；平均金額保留兩位小數。

前一輪通路核對使用 `a5c007ab354311bdebba96de6c4e3559e2e83158`；本輪重新讀取上述新版 `chen` commit，確認通路基準 CSV 內容與前次相同。

## 核對方式

1. 先按 `channel` 或 `risk_level` 對齊分組，檢查沒有缺少、多出或重複的分組。
2. 計數欄位逐項比對；金額使用 `Decimal` 精確比較，避免二進位浮點誤差。基準與截圖均已呈現兩位小數，這 21 項比較不採用額外的 0.01 元容許差。
3. 通路平均金額另以「組內總額 ÷ 組內筆數」，最後使用 `ROUND_HALF_UP` 四捨五入至兩位小數驗算，四組皆相符。
4. 將各組計數／通路總額加總，與 A 的 `quality/summary.json` 核對。

## 通路核對：12／12 PASS

使用者提供的通路 SQL 截圖顯示資料來自 `fincloud_mvp.processed_transactions`，按 `channel` 分組。

| 通路 | 核對欄位 | A 基準 | Athena 截圖 | 結果 |
|---|---|---:|---:|---|
| ATM | 交易筆數 | 33 | 33 | PASS |
| ATM | 交易總金額（元） | 278,628.00 | 278,628.00 | PASS |
| ATM | 平均交易金額（元） | 8,443.27 | 8,443.27 | PASS |
| 網銀 | 交易筆數 | 36 | 36 | PASS |
| 網銀 | 交易總金額（元） | 322,460.00 | 322,460.00 | PASS |
| 網銀 | 平均交易金額（元） | 8,957.22 | 8,957.22 | PASS |
| 行動銀行 | 交易筆數 | 39 | 39 | PASS |
| 行動銀行 | 交易總金額（元） | 356,811.00 | 356,811.00 | PASS |
| 行動銀行 | 平均交易金額（元） | 9,149.00 | 9,149.00 | PASS |
| 臨櫃 | 交易筆數 | 25 | 25 | PASS |
| 臨櫃 | 交易總金額（元） | 225,461.00 | 225,461.00 | PASS |
| 臨櫃 | 平均交易金額（元） | 9,018.44 | 9,018.44 | PASS |

通路筆數：33 + 36 + 39 + 25 = **133 筆**。

通路總額：278,628.00 + 322,460.00 + 356,811.00 + 225,461.00 = **1,183,360.00 元**。

## 模擬風險分群核對：9／9 PASS

使用者提供的風險 SQL 截圖顯示以 `processed_transactions` 連結 `processed_accounts` 與 `processed_customers`，再按 `c.risk_level` 分組。

| 模擬風險等級 | 核對欄位 | A 基準 | Athena 截圖 | 結果 |
|---|---|---:|---:|---|
| 低 | 有交易的不同客戶數 | 6 | 6 | PASS |
| 低 | 交易筆數 | 14 | 14 | PASS |
| 低 | 平均交易金額（元） | 12,346.86 | 12,346.86 | PASS |
| 中 | 有交易的不同客戶數 | 11 | 11 | PASS |
| 中 | 交易筆數 | 99 | 99 | PASS |
| 中 | 平均交易金額（元） | 7,124.88 | 7,124.88 | PASS |
| 高 | 有交易的不同客戶數 | 11 | 11 | PASS |
| 高 | 交易筆數 | 20 | 20 | PASS |
| 高 | 平均交易金額（元） | 15,257.05 | 15,257.05 | PASS |

有交易客戶數：6 + 11 + 11 = **28 人**；交易筆數：14 + 99 + 20 = **133 筆**。兩者均與 A 的 `quality/summary.json` 相符。

`active_customer_count` 指該組有交易的不同 `customer_id` 數，應使用去重計數；它不是客戶主檔全部筆數。A 的客戶主檔有 30 人，本資料集中 28 人有交易。

`average_amount` 指組內交易總額除以組內交易筆數，不是先算每位客戶平均再取平均。風險分群 CSV 沒有提供組內總額，本次不使用「已四捨五入的平均值 × 筆數」回推精確總額。

## 整體交叉核對

| 項目 | Athena 結果加總 | A 的 quality/summary.json | 結果 |
|---|---:|---:|---|
| 通路交易筆數 | 133 | 133 | PASS |
| 風險分群交易筆數 | 133 | 133 | PASS |
| 風險分群有交易客戶數 | 28 | 28 | PASS |
| 通路交易總額（TWD） | 1,183,360.00 | 1,183,360.00 | PASS |

這四項加總核對為額外檢查，不重複計入前述 21 個分組數值。

## 可用於簡報的發現與限制

- 通路：行動銀行交易最多，39 筆，占 133 筆的 29.3%；臨櫃為 25 筆，占 18.8%。
- 模擬風險分群：中等級有 99 筆交易；高等級平均每筆 15,257.05 元，高於低等級 12,346.86 元及中等級 7,124.88 元。比較平均值時應同時呈現交易樣本數 14／99／20 與有交易客戶數 6／11／11。
- A 的 `risk_level` 與通路均包含模擬設定。風險等級不等於異常交易、洗錢標籤或真實信用風險；上述差異不能推論為真實金融市場現象或因果關係。
- 本紀錄驗收範圍是「通路及風險分群彙總一致」，未包含逐列內容、資料來源檔身分、完整品質規則、重跑流程或效能改善的驗收。

## CSV／Parquet 相同彙總查詢比較

### 比較結果

| 格式 | 資料表 | 交易筆數 | 總額（TWD） | Data scanned | Run time |
|---|---|---:|---:|---:|---:|
| CSV | `fincloud_mvp.raw_transactions` | 133 | 1,183,360.00 | 6.46 KB | 628 ms |
| Parquet | `fincloud_mvp.processed_transactions` | 133 | 1,183,360.00 | 1.13 KB | 970 ms |

本次 133 筆合成交易資料使用相同彙總邏輯，只替換資料表名稱。兩個 SQL 都計算 `COUNT(*)` 與 `SUM(CAST(amount AS DECIMAL(18,2)))`，這次不拿先前的三表 JOIN 查詢當作格式比較基準。

證據來源：交易筆數與總額依使用者提供的比較表；SQL、`Completed` 狀態、掃描量及執行時間可由本輪兩張 Athena 截圖核對。本輪裁切截圖未包含實際結果列，因此筆數與總額在此標示為使用者提供值，尚未獨立讀取這兩次彙總查詢的原始結果 CSV；本輪已從 Recent Queries 原檔補齊 Query ID 與開始時間，不能用查詢歷史代替查詢結果列。兩張截圖的 `Reuse query results` 開關皆顯示關閉。

### 查詢日期與 Query ID：分次量測紀錄

下列兩列各代表一次獨立的 Athena 查詢執行。量測標籤是本文件的識別名稱，**不是 AWS Query ID**；日期、完整 ID、SQL、狀態及顯示統計已於本輪依使用者提供的 Recent Queries Numbers 原檔與畫面交叉核對。時間取自各列 Start time，保留毫秒與 +08:00（Asia/Taipei）。

| 量測標籤（本文件） | 格式 | 查詢日期與時間（含時區） | Athena Query ID／QueryExecutionId | Run time | Data scanned | 對應 SQL |
|---|---|---|---|---:|---:|---|
| CSV-628 | CSV | 2026-11-05 03:09:52.447 +08:00 | `f8dd40c0-0233-42c7-965a-5642f2d76095` | 628 ms | 6.46 KB | 下方 CSV SQL |
| PARQUET-970 | Parquet | 2026-11-05 03:11:57.382 +08:00 | `b81c4e37-fa6a-4f14-be40-d12b2ebad25a` | 970 ms | 1.13 KB | 下方 Parquet SQL |

證據索引：

- CSV-628：使用者提供的 `image(20261104-191617).png`，畫面顯示 `raw_transactions`、`Completed`、628 ms、6.46 KB。
- PARQUET-970：使用者提供的 `image(20261104-191640).png`，畫面顯示 `processed_transactions`、`Completed`、970 ms、1.13 KB。
- 比例計算圖：`image(20261104-191722).png`，為依顯示值計算的說明圖，不是第三次 Athena 查詢量測。

查詢歷史來源：[Recent Queries Numbers 原檔](https://chatgpt.com/library?file_id=libfile_97f13594c57c819186132b9360f58f38&account_id=personal)，原名 `Recent Queries 2026-11-05T11_56_43.556+08_00.numbers`。檔名時間只表示匯出／命名時間；表中查詢時間取自各列，未使用檔名推定。兩筆狀態皆為 `SUCCEEDED`、Athena engine version 3，SQL 以空白／結尾分號正規化後與下方程式碼區塊相符。

另核對同一原檔的分析查詢：

| 分析 | 開始時間（Asia/Taipei） | Query ID | Run time | Data scanned |
|---|---|---|---:|---:|
| 通路 | 2026-11-05 02:56:14.380 +08:00 | `a7f82544-0de4-4119-8cca-10337b943592` | 1.008 sec | 2.04 KB |
| 模擬風險分群 | 2026-11-05 03:06:01.815 +08:00 | `cb2bdfc8-b3b3-4b77-9100-a0498d9f0822` | 1.64 sec | 3.10 KB |
| 每月（既有結果 CSV 對應） | 2026-11-05 02:51:10.778 +08:00 | `d732f7d4-7364-4d9f-981a-d8b47aabae73` | 1.062 sec | 2.93 KB |
| 每月（較後一次查詢，另列） | 2026-11-05 11:30:08.949 +08:00 | `34616faa-e913-4c48-b508-503d1be6ab34` | 1.033 sec | 2.93 KB |

前三筆 ID 分別與 Repo `evidence/README.md` 記錄的原始下載 CSV 檔名一致。較後一次月份查詢改用 `SUBSTR(CAST(transaction_time AS VARCHAR),1,7)` 並命名 `transaction_month`；既有結果檔對應較早的 `date_format(...,'%Y-%m') AS month`。兩筆分開記錄，不以較後時間覆蓋較早結果來源。

先前 Parquet 截圖的 **786 ms** 為另一筆查詢：2026-11-05 02:47:25.738 +08:00，ID `af63381b-cb95-4234-bd02-1a91d2984b8e`，掃描 1.13 KB，SQL 使用 `SUM(amount)`。它與本次 `SUM(CAST(amount AS DECIMAL(18,2)))` 的 **970 ms** 分開保存；未將不同 SQL、不同執行混成重複效能實驗。

本輪亦將 Repo 的每月結果 CSV 與 A 的 `02_full/expected/monthly_transactions.csv` 按月份逐組核對：10 個月 × 筆數／總額兩欄，共 **20／20 項一致**。這是另項本機匯出檔核對，不併入原有通路與風險的 **21／21 PASS**，也不代表逐列交易或完整 AWS 重跑驗收。

### 掃描量計算

```text
減少量 = 6.46 − 1.13 = 5.33 KB
減少比例 = (6.46 − 1.13) ÷ 6.46 × 100%
         ≈ 82.5077%
         ≈ 82.5%
```

比例依 Athena 畫面顯示的 KB 值計算，屬近似值，未取得原始掃描位元組統計。

### SQL 對照

CSV：

```sql
SELECT
    COUNT(*) AS transaction_count,
    SUM(CAST(amount AS DECIMAL(18,2))) AS total_amount
FROM fincloud_mvp.raw_transactions;
```

Parquet：

```sql
SELECT
    COUNT(*) AS transaction_count,
    SUM(CAST(amount AS DECIMAL(18,2))) AS total_amount
FROM fincloud_mvp.processed_transactions;
```

### 可用於簡報的結論

在本次 133 筆合成交易資料的相同彙總查詢中，依提供的結果表，CSV 與 Parquet 均得到 133 筆、總額 NT$1,183,360.00。Parquet 的掃描量由 6.46 KB 降至 1.13 KB，約減少 82.5%，轉換前後的交易筆數與總額一致。

本次 Parquet 執行時間為 970 ms，CSV 為 628 ms，因此僅能說掃描量下降，不能宣稱本次查詢加速。這是小型合成資料的一組觀測，未重複測量，也未隔離格式、壓縮、分區等設定的各別影響；不據此推估大型資料的速度或實際帳單節省。相同筆數與總額也不足以證明每一筆資料內容完全一致。

## 成本情境估算與核對（2026-11-05）

本次沿用組員建立的估算，由 C 核對 PDF 可見的服務金額、用量描述及成本算式；未另建重複估算，也未將情境預算當作 AWS 實際帳單。

- [本專案 Pricing Calculator 專屬估算](https://calculator.aws/#/estimate?id=65c415eb8c7ea55f32ce65b507677dbcc8ef1756)
- [估算來源 PDF](https://chatgpt.com/library?file_id=libfile_540e86a4e9988191bd1864b754bcfe11&account_id=personal)：`11501 FinCloud Group10 - S3 Glue Athena - monthly scenario 2026-11-05 – AWS 定價計算器.pdf`。
- 估算日期：2026-11-05；PDF 顯示匯出時間為 2026/11/5 上午 11:15:44，未標示時區。
- 區域：美國東部（維吉尼亞北部，`us-east-1`）；幣別：美元（USD）。

### 服務金額與加總

| 服務／項目 | 預付成本（USD） | 每月費用（USD） | 證據 |
|---|---:|---:|---|
| AWS Glue | 0.00 | 11.00 | PDF 服務明細 |
| Amazon Athena | 0.00 | 0.01 | PDF 服務明細 |
| Amazon S3 | 0.00 | 0.04 | PDF 服務明細 |
| 合計 | 0.00 | **11.05** | 明細加總與 PDF 摘要一致 |

| 期間 | 金額（USD） | 核對方式 |
|---|---:|---|
| 每月 | **11.05** | 11.00 + 0.01 + 0.04 |
| 12 個月 | **132.60** | 11.05 × 12，與 PDF 顯示值一致 |
| 36 個月（三年） | **397.80** | 0.00 + 11.05 × 36，由本文件推算 |

三年金額依 PDF 顯示、已四捨五入至美分的月費計算，**不是 Calculator 直接輸出的三年報價**。假設 36 個月的用量與單價固定，無資料成長；預付成本為 0，未含稅、匯率換算及未列入的服務。此處僅涵蓋 S3、Glue、Athena 三項服務的情境預算。

### 用量假設與證據範圍

| 服務 | PDF 可見的情境假設 | 來源欄位 |
|---|---|---|
| S3 | 平均總儲存量 1 GB；每月 2,000 次 PUT／LIST、10,000 次 GET；無成長 | 服務描述（PDF 未列完整 Config 摘要） |
| Glue ETL | 2 DPU × 每月 150 分鐘，折合 5 DPU-hours／月 | 服務描述 |
| Glue Crawler | 合計 20 DPU-hours／月；描述為 2 × 600 DPU-minutes | 服務描述 |
| Athena | 每月 300 次 SQL，每次以最低計費掃描量 10 MB 估算 | 服務描述與 Config 摘要 |

Glue 依上述描述合計 25 DPU-hours／月；以 [AWS Glue 定價頁](https://aws.amazon.com/glue/pricing/)所列相關 Spark／Crawler 每 DPU-hour US$0.44 驗算，25 × 0.44 = US$11.00，與 PDF 明細一致。這只是月總用量假設，不代表已核對每次工作的實際執行歷史。

PDF 未展開所有服務設定。本次未逐欄重建 Calculator 輸入，也未取得正式提案試算原稿，因此尚不能宣稱「與提案所有參數及金額完全一致」。完整 S3 請求、資料傳輸及其他隱藏設定，仍需由原建立者開啟估算明細覆核；未列出的項目不視為已確認零成本。

依 [Athena 定價說明](https://aws.amazon.com/athena/pricing/)，每次查詢有最低 10 MB 計費掃描量。本次實測 6.46 KB／1.13 KB 都低於此門檻，**掃描量減少約 82.5% 不直接等同費用減少 82.5%**；Calculator 的月情境也不等同本次 133 筆交易的實際費用。

### 完成項目與後續交付

- [x] 從組員 PDF 取得本專案專屬估算連結。
- [x] 核對可見服務明細與月費 US$11.05，加總一致。
- [x] 核對 12 個月 US$132.60，推算固定情境三年 US$397.80。
- [x] 記錄日期、區域、幣別、用量假設及證據限制。
- [ ] 原建立者覆核完整 Calculator 設定，並與正式提案情境逐項比對。
- [x] 簡報第 14 頁成本欄已經使用者確認並儲存。
- [ ] 將相同成本資訊同步正式提案，與原估算建立者覆核。
- [ ] 將專屬估算連結、PDF 與本文件附在看板工作項目，交由組員覆核後更新狀態。

以上成本核對不改變既有 **21／21 PASS** 結論；未做逐列核對與完整重跑的限制持續保留。

## Scrum 補充文件與證據入口

前輪四份文件位於 `c/scrum-evidence`；本輪將其整合並更新至 `c/qa-completion-20261105`，目錄為 `docs/scrum/`，尚未合併 main。以下連結指向本輪交付分支，與前述資料基準 commit 分開記錄。

| 檔案 | 內容與狀態 |
|---|---|
| [README.md](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/README.md) | 看板入口、Sprint 1–2 目標與證據清單、燃盡圖缺檔註記，以及可同步至提案第 7 章的文字 |
| [retrospective.md](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/retrospective.md) | 實際 Retro 日期與會議紀錄尚缺；保留待補欄位及可查證的 PR 審查事件，不冒充會議決議 |
| [mentor_feedback.md](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/mentor_feedback.md) | 10/29 業師回饋原文、mentor Issue 與 Backlog 調整待補；不以組員 code review 代替業師回饋 |
| [pr_review_log.md](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/pr_review_log.md) | 逐筆列出 GitHub 已合併／未合併 PR、審查與一般留言原文連結，以及各人目前可確認的交付數 |

燃盡圖規劃存於同一目錄：`sprint1_burndown.png`、`sprint2_burndown.png`。目前未取得真實圖檔與每日點數，README 保留缺漏說明及待啟用連結，未製造圖表。

更新查核快照（2026-11-05，Asia/Taipei）：PR #1、#2、#4、#5、#6、#7 已合併；#3 關閉未合併；本輪#9為草稿未合併。李芷琪可確認 3 個已合併 PR（#1、#6、#7），許育偉 2 個（#2、#5），陳宥憲 1 個（#4）；具體審查留言與空白 Approve、短評、作者自述分開呈現。狀態以後續 GitHub 更新為準，是否符合期中凍結期限由老師規定認定。

本輪已由使用者畫面取得[正式 GitHub 看板](https://github.com/users/Leeeee48/projects/1)與[成本工作卡 #8](https://github.com/Leeeee48/10_mid/issues/8)，並讀取[既有八則 Backlog](https://docs.google.com/spreadsheets/d/1nF0QacgfN-rp1ENfK-QaVrsW7-L-UvilPvCLgt00lBA/edit)。Sprint 1–2 原始期間／目標、兩張真實燃盡圖、Retro 原文及 10/29 業師回饋仍缺。已在 Scrum README 提供可同步至提案第 7 章的整理段落，尚未直接修改團隊正式提案檔案。以上 Scrum 補充不變更既有 21／21 PASS 或未做逐列核對、完整重跑的說明。

## 可直接貼入 PR／驗收欄的文字

已將 Athena 查詢結果與 A 的 `02_full/expected/channel_summary.csv`、`02_full/expected/risk_summary.csv` 核對：四個通路的 12 項數值全部一致；低、中、高三個模擬風險分群的 9 項數值全部一致，共 21／21 項 PASS。兩項分析均涵蓋 133 筆交易，風險分群共有 28 位有交易客戶；通路交易總額 1,183,360.00 元，與 A 的品質摘要相符。本次依 Athena 截圖進行彙總值驗收，風險等級為模擬分類，不代表真實風險或異常交易。

格式比較補充：相同彙總邏輯下，依提供的結果表，CSV／Parquet 均為 133 筆、1,183,360.00 元；截圖顯示掃描量分別為 6.46 KB／1.13 KB，依顯示值計算約減少 82.5%。本次 Parquet 並未較快，不宣稱查詢加速或實際帳單節省。

成本補充：沿用組員 2026-11-05 的 Pricing Calculator 估算，PDF 可見服務明細合計 US$11.05／月，12 個月 US$132.60；按固定用量與單價推算 36 個月為 US$397.80，未含稅。已保存[專屬估算連結](https://calculator.aws/#/estimate?id=65c415eb8c7ea55f32ce65b507677dbcc8ef1756)與 PDF，用量描述已列明；完整設定及正式提案參數仍待原建立者覆核。

查詢追溯補充：已依使用者提供的 Recent Queries 原檔補齊 CSV-628 與 PARQUET-970 的 Start time、完整 Query ID，並核對 SQL、SUCCEEDED、掃描量與執行時間。另執行 main 固定版本的 6 個資料重現測試全部通過；此為本機資料包測試，未完成全新 clone 到 AWS 的完整重跑。


## 本輪可交付入口

- [C QA總覽](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/qa/README.md)
- [本機重現紀錄](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/qa/reproduction.md)：6個既有測試PASS，未冒充完整AWS重跑。
- [月份圖與20項核對](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/figures/monthly_transactions.svg)
- [風險登錄](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/governance/risk_register.md)、[成本文件](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/cost_estimate.md)
- [Backlog補充](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/backlog.md)、[DoD](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/definition_of_done.md)、[Sprint 3–5草案](https://github.com/Leeeee48/10_mid/blob/c/qa-completion-20261105/docs/scrum/sprint_plan.md)

本輪簡報增補為待預覽確認草稿，尚未儲存；原第14頁成本已於前輪確認並儲存。看板Status未由本輪代改。


更新追蹤：整理期間PR #7已於2026-11-05 12:10:34 +08:00合併。PO目前可確認3個已合併PR（#1、#6、#7），C為2個、A為1個；先前表述為查核時快照。本輪C交付為[草稿PR #9](https://github.com/Leeeee48/10_mid/pull/9)，尚未合併。main新增[新版e670b0…成本連結](https://calculator.aws/#/estimate?id=e670b0da1149493b27e4beb7b9541b8083c1e513)與詳細輸入說明，本輪保留該內容與原PDF 65c415…版本，兩者未逐欄獨立覆核，不因同額宣稱設定完全一致。
