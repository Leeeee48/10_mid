# C 驗收紀錄：Athena 彙總核對與 CSV／Parquet 比較

## 驗收結論

**四個通路的 12 項數值全部一致。**

**低、中、高三個模擬風險分群的 9 項數值全部一致。**

本次兩項彙總核對合計 **21／21 項 PASS**；通路及風險分群皆合計 133 筆交易，風險分群涵蓋 28 位有交易的不同客戶。通路交易總額為 **新臺幣 1,183,360.00 元（合成資料）**。

「PASS」表示本紀錄列出的彙總數值相符，不代表 GitHub PR 已核准或已合併，也不代表所有資料列與完整 ETL 重現流程皆已驗收。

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

## 可直接貼入 PR／驗收欄的文字

已將 Athena 查詢結果與 A 的 `02_full/expected/channel_summary.csv`、`02_full/expected/risk_summary.csv` 核對：四個通路的 12 項數值全部一致；低、中、高三個模擬風險分群的 9 項數值全部一致，共 21／21 項 PASS。兩項分析均涵蓋 133 筆交易，風險分群共有 28 位有交易客戶；通路交易總額 1,183,360.00 元，與 A 的品質摘要相符。本次依 Athena 截圖進行彙總值驗收，風險等級為模擬分類，不代表真實風險或異常交易。

格式比較補充：相同彙總邏輯下，依提供的結果表，CSV／Parquet 均為 133 筆、1,183,360.00 元；截圖顯示掃描量分別為 6.46 KB／1.13 KB，依顯示值計算約減少 82.5%。本次 Parquet 並未較快，不宣稱查詢加速或實際帳單節省。