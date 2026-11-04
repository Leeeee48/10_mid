# 已下載結果與 A 基準的本機比對

比對日期：2026-11-05。採用 Python 標準函式庫 csv 讀取檔案，以分組鍵比對所有欄位文字值，不受換行、CSV 引號或分組排列順序影響。

|AWS 下載結果|A 的比對檔（fincloud_data/02_full/expected）|分組數|結果|
|---|---|---:|---|
|monthly_transactions.csv|monthly_transactions.csv|10|全部分組、欄位值一致，交易筆數合計 133|
|channel_summary.csv|channel_summary.csv|4|全部分組、欄位值一致，交易筆數合計 133|
|risk_summary.csv|risk_summary.csv|3|全部分組、欄位值一致，交易筆數合計 133|

本紀錄為 Codex 對已下載結果的本機核對，不代表重新連線 AWS 執行，也不代替 C 的獨立重現與驗收。SQL 未在本機 Athena 引擎重跑。ETL 程式通過 Python 語法檢查，原成功 Job 的實際 Script 是否與本檔逐位元一致仍需由 B 匯出核對。
