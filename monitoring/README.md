# 交易監控工作台

## 從 main 啟動

使用前請安裝 Git、Python 3，並準備 Chrome 瀏覽器。

### 1. 下載並啟動

首次使用時，在終端機依序執行下列指令，下載 main 分支並啟動網站：

```sh
git clone --branch main --single-branch https://github.com/Leeeee48/10_mid.git
cd 10_mid
python3 -m http.server 8000 --bind 127.0.0.1
```

若已下載專案，請在專案根目錄執行最後一行啟動指令。

啟動後請保持終端機開啟，在瀏覽器開啟：

<http://localhost:8000/monitoring/>

### 2. 載入資料並操作

網站預載 34 筆測試交易。開啟匯入資料，切換為正式合成交易，即可查看完整資料產生的案件。

可操作案件搜尋、日期與狀態篩選、案件明細、人工覆核及 CSV 匯出。案件明細包含觸發原因、時間窗與相關交易。

也可匯入自己的 UTF-8 CSV，必要欄位為：

```text
transaction_id,account_id,transaction_time,amount,channel
```

交易時間使用台北當地時間，格式為 `YYYY-MM-DD HH:mm:ss`。其他資料條件見下方每日初篩說明。

### 3. 結束使用

回到終端機，按下 `Ctrl + C` 停止服務。

### 展示範圍

目前由瀏覽器讀取交易 CSV 並計算案件，尚未直接連線 AWS。人工覆核註記僅保存在目前瀏覽器，沒有多人或跨裝置同步。

上述 localhost 網址需在執行啟動指令的電腦開啟。老師若使用另一台電腦，需依上述步驟自行啟動，或使用另行提供的公開 Demo 連結。此說明不代表已完成公開部署。

## 離線版

若要製作可直接開啟的離線版，可用 Node.js 22 以上執行 `node monitoring/tools/build-offline.mjs`，以 Chrome 開啟產生的 `monitoring/FinCloud.html`。

## 每日初篩

預載 A 的 34 筆測試交易。在「匯入資料」切換為正式合成交易或匯入 UTF-8 CSV。必要欄位為 transaction_id、account_id、transaction_time、amount、channel。交易編號唯一，時間為台北當地 YYYY-MM-DD HH:mm:ss，金額為最多兩位小數的正數。全批成功才替換現有資料。

同一付款帳戶在一個固定 10 分鐘窗內達五筆即入列，含起點、排除終點。以 TXN_COUNT_10M v1.0.0 產生待查案件，搜尋、日期、狀態、分頁、明細、CSV 匯出及本機覆核均在瀏覽器完成。註記依批次檔案 SHA-256、規則版本與案件隔離。已覆核僅記錄人工處理；判定仍須依人工查證。無跨裝置或多人同步。

## 重跑

以下指令在 repo 根目錄執行。測試讀取 repo 原有交易表。案例說明與人工預期檔僅供驗收。

```sh
node --test monitoring/tests/monitoring.test.mjs
python3 monitoring/tools/verify_batch.py fincloud_data/04_monitoring/fixtures/transactions.csv --fixture
python3 monitoring/tools/verify_batch.py fincloud_data/04_monitoring/raw/transactions.csv
```

完整規則、來源與限制見網站「規則與來源」、[資料包](../fincloud_data/04_monitoring/README.md)及[開發端實測紀錄](VALIDATION.md)。目前採本機計算，AWS 未連線。Athena 結果匯入有待 B 確認規格，C 獨立覆核尚待完成。
