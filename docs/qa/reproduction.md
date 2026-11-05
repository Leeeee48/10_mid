# 本機資料包重現與彙總核對

實測時間：2026-11-05 約 12:02 +08:00。來源 main `a53c254bf84af444d09b3266b3a2922f9ff24f3d`。環境：macOS 26.2、arm64、Python 3.13.5。

## 已執行

透過 GitHub 讀取固定 commit 的 67 個 UTF-8 程式與資料檔建立乾淨本機快照，未複製本案唯一的二進位截圖。未使用 git clone，故不將快照測試宣稱為全新 clone 驗收。沒有修改資料產生器、原始資料或 A 的預期結果。

在 Repo 根目錄執行：

```bash
python3 -m unittest discover -s tests -v
python3 tools/verify_evidence.py
```

既有測試結果：`Ran 6 tests in 1.255s`，`OK`。

| 測試 | 結果 |
|---|---|
| DECIMAL 金額上下限與精度 | PASS |
| 交付檔與 checksum 經兩次產生後相同 | PASS |
| JSON 固定 UTF-8／LF 位元組 | PASS |
| 缺少契約檔時回報錯誤 | PASS |
| 溢位 fixture 隔離，正常樣本保留 | PASS |
| 無關檔案與巢狀輸出不影響 checksum | PASS |

現有測試會在暫存目錄實際執行產生器，讀取 checksum、重跑兩次並比較交付檔位元組；不是只做語法檢查。產生器亦包含 Python 彙總與 SQLite 的獨立對帳。

## 匯出結果核對

| 檔案 | 分組 | 數值比較 | 結果 |
|---|---:|---:|---|
| channel_summary.csv | 4 | 12 | 全部一致 |
| risk_summary.csv | 3 | 9 | 全部一致 |
| monthly_transactions.csv | 10 | 20 | 全部一致 |

按分組鍵檢查無重複、缺少或多出的分組，再以 Decimal 比較數值，不因 CSV 引號、行序或換行而誤判。不重複將月份 20 項計入既有 **21／21 PASS**。

完整執行環境與比較摘要：[local_reconciliation.json](../../evidence/qa/local_reconciliation.json)。現有 `fincloud_data/verification.json` 只記錄早期 Windows 執行，本次 macOS 實測另存此檔，不改寫來源包的既有 checksum 契約。

## 尚未執行

沒有 AWS 登入連線，因此沒有建立資源、啟動 Glue／Crawler、重新執行 Athena，沒有測量新 run_id 或新速度。既有原始碼可重現與既有 AWS 已下載結果一致，均不足以代表完整雲端流程或逐列交易已驗收。
