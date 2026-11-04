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
- Athena 證據：使用者提供的通路查詢截圖（前一輪）與風險分群查詢截圖（本輪），兩張均顯示 `Completed`。本次由截圖擷取可見結果，再以程式核對，未直接連線 AWS 重跑查詢，亦未取得這兩次查詢的原始匯出 CSV 或 Query ID。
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

證據來源：交易筆數與總額依使用者提供的比較表；SQL、`Completed` 狀態、掃描量及執行時間可由本輪兩張 Athena 截圖核對。本輪裁切截圖未包含實際結果列，因此筆數與總額在此標示為使用者提供值，尚未獨立讀取兩次查詢的原始結果 CSV 或 Query ID。兩張截圖的 `Reuse query results` 開關皆顯示關閉。

### 查詢日期與 Query ID：分次量測紀錄

下列兩列各代表一次獨立的 Athena 查詢執行。量測標籤是本文件的識別名稱，**不是 AWS Query ID**；查詢日期與 Query ID 尚待從對應執行紀錄補齊。

| 量測標籤（本文件） | 格式 | 查詢日期與時間（含時區） | Athena Query ID／QueryExecutionId | Run time | Data scanned | 對應 SQL |
|---|---|---|---|---:|---:|---|
| CSV-628 | CSV | 待補：尚無查詢執行時間證據 | 待補：尚未取得 | 628 ms | 6.46 KB | 下方 CSV SQL |
| PARQUET-970 | Parquet | 待補：尚無查詢執行時間證據 | 待補：尚未取得 | 970 ms | 1.13 KB | 下方 Parquet SQL |

證據索引：

- CSV-628：使用者提供的 `image(20261104-191617).png`，畫面顯示 `raw_transactions`、`Completed`、628 ms、6.46 KB。
- PARQUET-970：使用者提供的 `image(20261104-191640).png`，畫面顯示 `processed_transactions`、`Completed`、970 ms、1.13 KB。
- 比例計算圖：`image(20261104-191722).png`，為依顯示值計算的說明圖，不是第三次 Athena 查詢量測。

補登規則：從 Athena 對應的查詢歷史／執行詳情，取得該次查詢的執行日期、時間、時區及完整 Query ID；以資料表、SQL、執行時間與掃描量確認是否對應。時間以 `YYYY-MM-DD HH:mm:ss +08:00（Asia/Taipei）` 記錄，若來源提供 UTC，先保留原始時間並註明轉換。未取得時保持「待補」，不可將截圖檔名、上傳時間、文件整理日期或 Glue ETL 的 run_id 當成 Athena 查詢日期／Query ID。

先前 Parquet 截圖的 **786 ms** 屬於另一筆量測，不以它替換本表的 **970 ms**；若納入歷史比較，需另列一筆並補上該次日期、Query ID、SQL 與掃描量。本次掃描量比較使用 CSV-628 與 PARQUET-970，未做重複量測。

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

## 成本補充與待辦

提案目前已有情境試算（依使用者補充）；目前仍需建立可分享的 AWS Pricing Calculator 專屬估算連結，並核對月費與三年成本。本次僅補充待辦，未讀取提案試算原稿、建立估算連結或完成金額核對。

- [ ] 建立本專案的 Pricing Calculator 專屬估算，保存可分享連結；不能以 Calculator 首頁取代專屬估算連結。
- [ ] 逐項核對提案的情境試算與 Calculator 輸入：Region、服務項目、資料量、ETL 執行頻率與時長、查詢次數及掃描量等，並註明幣別與估算日期。
- [ ] 核對月費，記錄服務明細、合計與提案試算差異。
- [ ] 核對三年成本，說明是否採固定月費 × 36 個月，以及是否包含用量成長、一次性費用或其他假設。
- [ ] 將確認後的估算連結、月費與三年成本同步補入提案及簡報成本欄。

| 核對項目 | 目前狀態 | 待補值／證據 |
|---|---|---|
| 提案情境試算 | 已有（使用者說明），本次未重算 | 提案對應頁碼與用量假設 |
| Pricing Calculator 專屬估算連結 | 待建立 | 可分享的專屬估算 URL |
| 月費 | 待核對 | 金額、幣別、估算日期與服務明細 |
| 三年成本 | 待核對 | 金額、幣別、36 個月期間及計算假設 |

掃描量降低約 82.5% 是本次小型資料查詢的觀測，不直接等同月費或三年成本降低 82.5%。以上成本待辦不改變既有 21／21 PASS 的彙總核對結論；未做逐列核對與完整重跑的限制持續保留。

## Scrum 補充文件與證據入口

依使用者提供的整理要求，四份文件已加入 `Leeeee48/10_mid` 的 `c/scrum-evidence` 分支，目錄為 `docs/scrum/`；目前尚未合併至 main。以下連結固定於 `d74a26b2b346e45014e437eb0465a55b42a37bb9`，與前述資料分析基準的 chen 版本分開記錄。

| 檔案 | 內容與狀態 |
|---|---|
| [README.md](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/README.md) | 看板入口、Sprint 1–2 目標與證據清單、燃盡圖缺檔註記，以及可同步至提案第 7 章的文字 |
| [retrospective.md](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/retrospective.md) | 實際 Retro 日期與會議紀錄尚缺；保留待補欄位及可查證的 PR 審查事件，不冒充會議決議 |
| [mentor_feedback.md](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/mentor_feedback.md) | 10/29 業師回饋原文、mentor Issue 與 Backlog 調整待補；不以組員 code review 代替業師回饋 |
| [pr_review_log.md](https://github.com/Leeeee48/10_mid/blob/d74a26b2b346e45014e437eb0465a55b42a37bb9/docs/scrum/pr_review_log.md) | 逐筆列出 GitHub 已合併／未合併 PR、審查與一般留言原文連結，以及各人目前可確認的交付數 |

燃盡圖規劃存於同一目錄：`sprint1_burndown.png`、`sprint2_burndown.png`。目前未取得真實圖檔與每日點數，README 保留缺漏說明及待啟用連結，未製造圖表。

查核快照（2026-11-05，Asia/Taipei）：PR #1、#2、#4 已合併；#3 關閉未合併；#5 開啟未合併。三位組員目前各可確認 1 個已合併 PR；具體審查留言與空白 Approve、短評、作者自述分開呈現。狀態以後續 GitHub 更新為準，是否符合期中凍結期限由老師規定認定。

目前仍缺看板連結、Sprint 1–2 原始目標、兩張燃盡圖、Retro 原文及 10/29 業師回饋。已在 Scrum README 提供可同步至提案第 7 章的整理段落，尚未直接修改團隊正式提案檔案。以上 Scrum 補充不變更既有 21／21 PASS 或未做逐列核對、完整重跑的說明。

## 可直接貼入 PR／驗收欄的文字

已將 Athena 查詢結果與 A 的 `02_full/expected/channel_summary.csv`、`02_full/expected/risk_summary.csv` 核對：四個通路的 12 項數值全部一致；低、中、高三個模擬風險分群的 9 項數值全部一致，共 21／21 項 PASS。兩項分析均涵蓋 133 筆交易，風險分群共有 28 位有交易客戶；通路交易總額 1,183,360.00 元，與 A 的品質摘要相符。本次依 Athena 截圖進行彙總值驗收，風險等級為模擬分類，不代表真實風險或異常交易。

格式比較補充：相同彙總邏輯下，依提供的結果表，CSV／Parquet 均為 133 筆、1,183,360.00 元；截圖顯示掃描量分別為 6.46 KB／1.13 KB，依顯示值計算約減少 82.5%。本次 Parquet 並未較快，不宣稱查詢加速或實際帳單節省。
