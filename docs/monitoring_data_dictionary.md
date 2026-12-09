# 交易監控資料字典

適用於 [04_monitoring 資料包](../fincloud_data/04_monitoring/README.md)的 `raw/` 和 `fixtures/` 三表。CSV 使用 UTF-8 無 BOM、LF、逗號分隔及一行標頭。所有欄位必填，ID 保留為字串。正式資料由固定版 IBM AMLSim 在本機產生，案例資料為人工編寫。 [生成設定](../fincloud_data/04_monitoring/config.json) · [來源紀錄](../fincloud_data/04_monitoring/manifest.json)

|表|欄位|格式與關聯|來源與意義|
|---|---|---|---|
|customers|`customer_id`|字串，唯一主鍵。|上游 `CUSTOMER_ID` 去重後取數字尾碼，補至少 4 位並加 `MC`。|
|customers|`region`|北部／中部／南部／東部。|依固定種子與客戶 ID 配置的臺灣模擬地區。上游 `COUNTRY` 保留於來源檔。|
|customers|`risk_level`|低／中／高。|依固定種子與客戶 ID 配置的模擬分組。其來源獨立於 `IS_SAR`、`isSAR` 和 `alertID`。|
|accounts|`account_id`|字串，唯一主鍵。|上游 `ACCOUNT_ID` 補至少 4 位並加 `MA`。|
|accounts|`customer_id`|外鍵 → customers.customer_id。|取上游帳戶列的 `CUSTOMER_ID`，使用與客戶表相同的編碼。|
|accounts|`account_type`|活期存款／薪資轉帳。|依固定種子與帳戶 ID 配置。上游 `ACCOUNT_TYPE` 保留在來源檔，兩者各有自己的分類。|
|transactions|`transaction_id`|字串，唯一主鍵。|日誌資料列序號從 1 起算，補至少 6 位並加 `MT`。例如 `MT000001` 對應日誌首筆資料列，即含表頭檔案的第 2 行。|
|transactions|`account_id`|外鍵 → accounts.account_id。|轉帳付款帳戶，取 Java 日誌的 `nameOrig`。來源 `nameDest` 保留在原始日誌。|
|transactions|`transaction_time`|`YYYY-MM-DD HH:mm:ss`，Asia/Taipei (UTC+08:00)。|起始當地時間加 `step × 60` 秒，再加合成步內偏移。詳見下方時間定義。|
|transactions|`amount`|正數，固定兩位小數，最大 `9999999999999999.99`，`DECIMAL(18,2)`。|把 Java 日誌的十進位 `amount` 精確乘以 100，單位設定為模擬 TWD。倍數屬教學情境，與市場匯率無關。|
|transactions|`channel`|ATM／網銀／行動銀行／臨櫃。|依固定種子與交易列號配置的模擬通路。上游 `type` 記錄交易種類。|

## 來源時間、合成欄位和追溯

- Java 日誌的 `step` 是從 0 開始的離散模擬步。固定版上游轉檔以天為單位將步數加到基準日期。本案定義每步 60 秒，從 `2026-12-01 09:00:00`（Asia/Taipei）起算，保留步次順序並在步內補上 0–59 秒。步內秒數與步長均屬本案的教學日曆設定。 [上游日期轉檔](https://github.com/IBM/AMLSim/blob/7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca/scripts/convert_logs.py)
- 將 UTF-8 的 `20261204:欄位:鍵` 做 SHA-256，將完整摘要視為無符號大端序整數，再對選項數取餘數。時間欄位名稱用 `time`，鍵取 `tx_log.csv` 資料列序號，對 60 取餘數。地區與風險用來源客戶 ID，帳戶種類用來源帳戶 ID，通路用日誌資料列號。選項順序在設定檔固定。 [生成設定](../fincloud_data/04_monitoring/config.json)
- `isSAR` 是 AMLSim 模擬的交易標記，`alertID` 指上游模擬情境，帳戶表另有 `IS_SAR`。這些欄位和來源餘額只放在原始檔。三表交付用於固定區間的單一付款帳戶計數。如要分析轉帳網路，需要另行建模付款及收款帳戶兩個欄位。
- 轉換保留有兩個合法帳戶端點的轉帳。設定排除現金分行事件 `CASH-IN`、`CASH-OUT`，依各交易類型記錄排除筆數。本批來源全為 `TRANSFER`。

## 案例與預期結果

`fixtures/cases.csv` 提供 `case_id`、以 `|` 分隔的 `transaction_ids`、`expected_trigger`（`true` 或 `false`）和 `reason`。一個案例的所有交易可用這些 ID 回連測試交易表。

`expected/fixture_alerts.csv` 每列是一個觸發門檻的付款帳戶及時間窗。欄位為 `case_id`、`rule_id`、`account_id`、`window_start`、`window_end` 和 `transaction_count`。規則 ID 為 `TXN_COUNT_10M`，門檻為固定窗 5 筆。區間起點包含、終點排除，視窗起訖均為 Asia/Taipei 當地時間。待查清單由案例規格手算，採獨立程式核對。
