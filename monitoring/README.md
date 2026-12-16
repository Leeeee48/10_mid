# FinCloud 交易監控工作台

本機版以合成交易示範每日人工初篩。**每條適用規則都會檢查交易**，任何一條成立即可入列。案件只供回查，不會自動判定洗錢、封鎖帳戶或申報。網站未連線 AWS，Athena 結果匯入仍待團隊確認交換格式。

## 開啟和驗收

在專案根目錄啟動本機伺服器。使用 Python 3.11 以上，瀏覽器建議使用 Chrome。

```sh
python3 -m http.server 8726 --bind 127.0.0.1
```

[監控總覽](http://127.0.0.1:8726/monitoring/) 預載 34 筆測試交易。按「匯入資料」切換內建批次，也可以直接開啟下列頁面。正式資料都是同一批 65,496 筆合成轉帳。

| 入口 | 先看什麼 |
|---|---|
| [完整資金流批次](http://127.0.0.1:8726/monitoring/?batch=transfers) | 從交易日誌補回收款帳戶，啟用密度、單筆金額、測試名單、快速進出、集中收款 |
| [正式合成交易](http://127.0.0.1:8726/monitoring/?batch=formal) | 原始五欄的多規則結果，缺少收款欄位和多日歷史 |
| [僅交易密度](http://127.0.0.1:8726/monitoring/?batch=formal&mode=density) | 沿用原版規則，供 Athena 對帳。匯出末端增列待查原因與查證重點 |
| [多規則測試](http://127.0.0.1:8726/monitoring/?batch=multi-fixture) | 搜尋 `MR-01` 看單筆門檻，`MR-02` 看測試名單，`MR-03` 看合併理由 |
| [資金流測試](http://127.0.0.1:8726/monitoring/?batch=flow-fixture) | 搜尋 `FLOW-01` 回看跨窗入帳，`POOL-01` 看集中收款，`FLOW-11` 看收款名單與單筆金額 |
| [歷史比較測試](http://127.0.0.1:8726/monitoring/?batch=history-fixture) | 搜尋 `H-44` 查看偏離歷史平均及首次匯給新對象的兩項證據 |

在本機網站重新整理時，網址會保留已選的內建批次和模式。自選 CSV 不會寫入網址，重新整理後需再選原檔。也可以用 Node.js 22 以上執行 `node monitoring/tools/build-offline.mjs`，以 Chrome 開啟生成的 `monitoring/FinCloud.html`。該檔包含示範資料，改動程式或樣本後需重新建置。

## CSV 與方向

使用 UTF-8 編碼，一筆交易一列。必要欄位如下。非空白字串保留前導零，含逗號、引號或換行的值依 CSV 格式加雙引號。

| 欄位 | 條件 |
|---|---|
| `transaction_id` | 必填且全批唯一 |
| `account_id` | 付款帳戶，必填 |
| `transaction_time` | 台北當地時間 `YYYY-MM-DD HH:mm:ss`，相同秒的不同 ID 分別計數 |
| `amount` | 大於零，最多兩位小數。以整數分精確加總 |
| `channel` | 通路字串，必填 |
| `recipient_id` | 選填欄位。提供此欄時每列都須有收款帳戶，方向由付款方指向收款方，每筆轉帳只需一列 |

欄位、日期、金額或 ID 驗證失敗時保留舊批次並指出原因。有效交易沒有命中時顯示 0 件。自選交易檔在目前瀏覽器處理，不會與內建資料拼接。

「完整資金流批次」只使用資料包內的 [原交易表](../fincloud_data/04_monitoring/raw/transactions.csv) 和 AMLSim `tx_log.csv`。先核對兩檔的 [SHA-256](../fincloud_data/04_monitoring/SHA256SUMS.csv)，再由 `MT` 交易號對應原日誌列號，檢查轉帳類型、`nameOrig` 和模擬金額換算，從 `nameDest` 產生 `recipient_id`。原檔保留不動。瀏覽器與 Python 分別重建含收款欄位的 CSV，其 SHA-256 用來識別新批次。規則不讀取 `isSAR`、`risk_level`、`alertID` 或人工預期答案。

## 七類規則

規則版本均為 1.0.0。金額單位為模擬 TWD，新增門檻用於教學測試，尚未以實務資料校準。固定窗每小時從 00、10、20、30、40、50 分開始，含起點、排除終點。

| 名稱 | 觸發及適用範圍 |
|---|---|
| 交易密度 `TXN_COUNT_10M` | 同一付款帳戶於一個固定 10 分鐘窗內付款至少 5 筆。密度模式僅執行此規則 |
| 單筆金額 `TXN_AMOUNT_TEST` | 單筆付款達 99,000.00 |
| 測試名單 | 合成名單 `demo-1` 只含 `DEMO-WATCH-01`。五欄模式用 `PAYER_WATCHLIST_TEST` 精確比對付款欄。有收款欄時用 `ACCOUNT_WATCHLIST_TEST` 比對兩端，任一端命中即列入該付款方的案件，保存命中欄位 |
| 快速進出 `RAPID_OUT_TEST` | 入帳至少 80,000.00，之後 1 至 600 秒內單筆轉出該筆的 90% 至 100%。按時間配對最近且尚未使用的合格入帳，歸轉出所在窗。排除收付款帳戶相同的交易 |
| 集中收款 `FAN_IN_10M_TEST` | 收款帳戶在固定窗內收到至少 3 個不同外部付款帳戶的匯款。重複付款者只算一個，案件歸收款帳戶 |
| 金額偏離 `AMOUNT_DEVIATION_TEST` | 當筆付款達歷史平均的 5 倍，門檻向上取整至分 |
| 新對象大額 `NEW_PAYEE_TEST` | 有收款欄，當筆付款達 80,000.00，且為目前檔案中該付款帳戶首次向該收款帳戶付款，排除相同帳戶互轉。同秒以交易 ID 排序 |

最後兩條需要同一付款帳戶在交易日前 30 個完整日曆日內，至少有 20 筆付款且分布於至少 7 天。平均值排除當天及未來交易。判定首次付款時會查看檔內所有較早紀錄，含當日。單日正式批次無足夠歷史，這兩條會停用。每次匯入獨立計算，跨日分析須在同檔提供歷史。

## 如何判讀待查原因

清單的「規則與待查原因」逐條顯示命中線索。開啟「查看明細」後，先看本案的交易，再對照「比對條件」與「查證重點」。畫面及匯出由 [explainTrigger](src/monitoring.mjs) 使用同一組命中資料產生。每條規則獨立解釋，合併案件不會只留下第一個理由。

| 線索 | 用哪個數字或欄位判讀 | 人工覆核時可查 |
|---|---|---|
| 交易密度 | 窗內實際付款筆數，排除入帳 | 同一批例行付款或分次支付的依據 |
| 單筆金額 | 達門檻的單筆交易 ID 與實際金額，多筆時摘要顯示最高一筆 | 是否有發票、契約或其他付款憑證 |
| 測試名單 | 命中付款或收款欄位、識別碼與合成名單版本 | 確認命中的是哪一方 |
| 快速進出 | 各組入帳和轉出編號、間隔秒數、轉出占比 | 兩筆用途、交易對象與實際關聯 |
| 集中收款 | 不同付款方數、入帳筆數與合計，摘要最多列三個付款方 | 是否為商家集中收款等正常情況 |
| 金額偏離 | 歷史樣本數、付款日數、平均金額、當筆倍數 | 採購等一次性支出的依據 |
| 新對象大額 | 首次在本檔觀察到的收款方、交易 ID 與金額 | 檔案涵蓋期間以外的往來及交易目的 |

例如資金流測試中的 RELAY-01 收到 FLOW-01 的 80,000.00 元，40 秒後由 FLOW-02 轉出 72,000.00 元，等於入帳的 90%。兩筆交易跨越固定窗，入帳只作佐證。單靠時間及金額無法認定款項來源相同。比例與倍數若有兩位以上的小數，畫面截至小數第二位並標示「約」，規則本身使用整數精確比較。

兩種模式的案件 CSV 都在原有欄位之後加入 `trigger_reason`（實際命中事實和門檻）及 `review_focus`（需要人工查證的事項）。多規則版同時保留 `trigger_details` JSON。每條說明前的規則名稱與 `rule_id` 順序一致。系統不會把說明寫入 `review_note`，也不會變更人工覆核狀態。若下游按固定欄數讀取，請改以欄名讀取，或取前 11 個原版欄位。

## 回查和覆核

- 依案件帳戶和固定窗起點合併，同案保留所有命中理由。規則按鈕顯示整批各規則件數，同案可同時出現在多個按鈕的結果中。
- 窗內合計包含案件帳戶的付款及各規則引用的入帳，同筆只計一次。前一窗的入帳另列為跨窗佐證。收付款雙方可能各有案件，整批總額請以監控總覽為準。
- 搜尋可查交易 ID、案件帳戶與相關交易兩端的帳戶。日期依案件窗起點篩選。匯出包含篩選後的所有頁。多規則匯出每案一列，`rule_id` 與 `rule_version` 依相同順序以直線符號分隔，`trigger_details` 是 JSON 證據陣列。
- 狀態有待覆核、待追查、已覆核。後兩者須記錄理由。重設狀態或清除紀錄前會要求確認。註記存在目前瀏覽器的 `localStorage`，依網站來源、批次 SHA-256、規則模式、版本與案件隔離。無多人共用或跨裝置同步，已覆核仍可能存在風險。

## 重跑驗收

在專案根目錄執行。先清除篩選，分別從網站下載完整 CSV，再將示例路徑換成實際匯出檔。Python 以標準函式庫重新分組和計算。

```sh
git rev-parse HEAD
node --test monitoring/tests/*.test.mjs
python3 tools/validate_monitoring_data.py

data=fincloud_data/04_monitoring
check=monitoring/tools/verify_batch.py
python3 "$check" "$data/fixtures/transactions.csv" --fixture --browser-export "$HOME/Downloads/fincloud-cases-b28f2c1335-multi.csv"
python3 "$check" "$data/raw/transactions.csv" --mode density --browser-export "$HOME/Downloads/fincloud-cases-623f08668e.csv"
python3 "$check" "$data/raw/transactions.csv" --mode multi --browser-export "$HOME/Downloads/fincloud-cases-623f08668e-multi.csv"
python3 "$check" "$data/raw/transactions.csv" --with-recipients --browser-export "$HOME/Downloads/fincloud-cases-1177ace8e2-multi.csv"
```

未帶匯出檔時預設重算密度，可指定 `--mode multi` 或 `--with-recipients`。有匯出檔時可自動依 `trigger_details` 辨識多規則格式。內建資金流正式批次需要 `--with-recipients`，自選六欄檔直接傳入該檔即可。`--subset` 只用於篩選後的局部比對，完整驗收不得使用。驗收程式核對規則、版本、時間窗、筆數、金額、批次、觸發證據及重複案件，人工理由和時間需另對照實際操作。

詳見[驗收紀錄](VALIDATION.md)、[測試輸出](validation/2026-12-15.txt)與[合成資料來源及授權](../fincloud_data/04_monitoring/README.md)。
