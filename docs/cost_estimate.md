# 金融資料上雲：AWS 成本估算

核對日期：2026-11-05（Asia/Taipei）。Region：us-east-1。幣別：USD，未稅。

## 估算狀態

已在 AWS Pricing Calculator 建立第 10 組 S3、Glue、Athena 情境並核對畫面。估算名稱為 `11501 FinCloud Group10 - S3 Glue Athena - monthly scenario 2026-11-05`。

專屬分享連結：[第 10 組 S3／Glue／Athena 估算](https://calculator.aws/#/estimate?id=e670b0da1149493b27e4beb7b9541b8083c1e513)。已於 2026-11-05 經使用者同意公開儲存，畫面顯示連結於 1 年後到期。

[Calculator 摘要截圖](../evidence/screenshots/pricing_calculator_summary.png)。

這是固定低流量教學延伸情境，不是 133 筆 MVP 的實際帳單，也不是正式金融系統總持有成本。未部署額外 AWS 資源。

## 用量假設與核對

| 項目 | 每月用量假設 | 計算／Calculator 畫面金額（USD） |
|---|---|---:|
| Glue Spark ETL | Glue 2.0–5.1 的標準執行費率情境，30 次，每次 2 DPU、5 分鐘，共 5 DPU-hours | 5 × 0.44 = 2.20 |
| Glue Crawlers | raw、processed 共 2 個，每個每月 30 次。每次假設 2 DPU，最低計費 10 分鐘，共 20 DPU-hours | 20 × 0.44 = 8.80 |
| Glue 合計 | ETL 與 Crawler 合計 25 DPU-hours | **11.00** |
| Athena SQL | 每月 300 次，每次按最低 10 MB 計費，不使用預留容量或 Spark | **0.01**（Calculator 顯示） |
| S3 Standard | 平均總儲存量 1 GB，PUT/COPY/POST/LIST 2,000 次，GET 等請求 10,000 次 | **0.04**（Calculator 顯示） |
| 合計 | 不含預付費用 | **11.05／月**（Calculator 顯示） |

平均總儲存量 1 GB 是持續清理後的固定平均量，不是每月新增並永久保留 1 GB。此次未讀取帳單以驗證實際用量，2 DPU、5 分鐘與每月次數均為估算假設。原成功 Job 的 Glue 版本及實際 worker 設定仍須以執行紀錄核實。

Data Catalog 的六張表、少量分區與請求假設位於免費中繼資料額度內，未另外加入付費用量。此假設須與同帳號其他使用量合併核對。

## Calculator 輸入對照

- Glue：選取 Glue 5.1 及以下版本。Apache Spark DPU 填 2，持續時間填每月 150 分鐘。Python Shell、互動式工作階段與開發端點不填用量。
- Crawler：工具的計算式未另外提供每次 DPU 欄位，且輸入 10 分鐘時會在計算中轉成 0.17 小時。為保持每月 20 DPU-hours 與原假設一致，採彙總等值輸入：數目 2、持續時間 600 分鐘，即 2 × 10 小時 × 0.44 = 8.80。這裡的 600 是每個 crawler 每月 DPU 加權累計分鐘（30 × 10 × 2），不是每次 crawl 跑 600 分鐘。分享估算的描述已標明 DPU-hours 彙總口徑。
- Athena：查詢數 300／月，每次 10 MB。不將本案畫面的 1.13 KB 直接當成計費量。
- S3：Standard 1 GB／月，2,000 次 PUT 類與 10,000 次 GET 類。未加入資料傳出用量。

## 三年成本與舊版差異

以 Calculator 顯示月費為統一呈現基準：

```text
預付費用 = 0.00
月費 = 11.05
一年 = 11.05 × 12 = 132.60
三年 = 11.05 × 36 = 397.80 USD
```

三年 **397.80 美元**為本文件依畫面月費延伸計算，Calculator 摘要本身顯示的是 12 個月 132.60 美元。假設 36 個月的用量與單價均不變，未折現。

原提案以近似十進位換算計算 Athena 為 0.015、S3 為 0.037，合計 11.052，再乘 36 得 397.872，四捨五入為 397.87。此為舊手算口徑，與 Calculator 各服務顯示金額及容量換算口徑有差異。新版提案與簡報建議統一使用 **約 11.05 美元／月、約 397.80 美元／三年（按 Calculator 顯示月費乘 36）**，不要把兩種精度混用為完全相同結果。

## 成本控制與範圍

- Crawler 是本情境主要成本，須按 schema 與分區更新需求決定執行頻率，避免無需更新時重跑。
- Job 限制重試與逾時。S3 暫存及 Athena 結果依保存政策清理。
- Athena 設定查詢掃描量上限。CSV 6.46 KB 與 Parquet 1.13 KB 都低於每查詢最低 10 MB，本次掃描量約減少 82.5% 不等於帳單減少 82.5%。
- 未含稅、匯率、人力、付費支援、網際網路資料傳出、KMS、CloudTrail 資料事件、CloudWatch 日誌、備份、NAT Gateway、跨區與高可用成本。日誌等實際產生費用須另行補估，不應將本表視為完整正式營運預算。
- 沒有將 Learner Lab 額度、促銷金或帳號個別免費方案當成可長期使用的折扣。

## 官方來源

- [AWS Pricing Calculator](https://calculator.aws/)
- [AWS Glue 計價](https://aws.amazon.com/glue/pricing/)
- [Amazon Athena 計價](https://aws.amazon.com/athena/pricing/)
- [Amazon S3 計價](https://aws.amazon.com/s3/pricing/)
- [Calculator 假設與限制](https://aws.amazon.com/calculator/calculator-assumptions/)


## C 本輪核對與來源版本

C於2026-11-05讀取組員提供的[原始估算PDF](https://chatgpt.com/library?file_id=libfile_540e86a4e9988191bd1864b754bcfe11&account_id=personal)，PDF匯出時間為當日11:15:44（未標示時區），所附舊分享URL為[65c415…版本](https://calculator.aws/#/estimate?id=65c415eb8c7ea55f32ce65b507677dbcc8ef1756)。明細Glue11.00、Athena0.01、S3 0.04加總11.05；11.05×12=132.60、×36=397.80均核對一致。

本文件上方的新版e670b0…連結與詳細輸入說明來自組員剛合併的main `2a130ac63b12d7deaf2cdfd7a9e8afe92846ae91`。保留兩個來源版本，不因金額相同就宣稱已逐欄確認兩份估算的完整設定一致。C本輪未重新操作Calculator或讀實際帳單；正式提案採用哪一版本，由原建立者與PO覆核確認。

實際Job成功畫面可見Glue6.0；上方Calculator情境選取5.1及以下費率。這是估算情境與原執行版本的差異，應在最終覆核時確認採用的成本口徑，不能把情境假設當成本次6.0 Job實際帳單。完整AWS重跑、未計入服務及用量成長限制仍依前述範圍保留。
