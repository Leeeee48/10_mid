# C／SM 本次交付與剩餘工作

整理日期：2026-11-05，Asia/Taipei。基準為 main `a53c254bf84af444d09b3266b3a2922f9ff24f3d`，不是未驗證的最新分支。

| 項目 | 本次實際完成 | 證據 |
|---|---|---|
| Athena 查詢追溯 | 補齊 CSV 628 ms、Parquet 970 ms 的開始時間、完整 Query ID、SQL 與狀態核對 | [驗收 MD](../../athena_channel_risk_reconciliation.md)、[七筆相關查詢](../../evidence/qa/athena_query_executions.csv)、[原檔來源與雜湊](../../evidence/qa/source.md) |
| 彙總對帳 | 通路 12、模擬風險 9 項一致；另核對月份 20 項一致 | [程式](../../tools/verify_evidence.py)、[本次結果](../../evidence/qa/local_reconciliation.json) |
| 本機重現 | main 既有 6 個測試在 macOS／Python 3.13.5 通過 | [重現紀錄](reproduction.md) |
| 視覺化 | 依已下載月份結果產生交易筆數及總額比較圖，保留合成資料與樣本數 | [月份圖](../figures/monthly_transactions.svg) |
| 成本 | 月費 US$11.05；固定情境三年 US$397.80，未含稅；專屬連結已記錄 | [成本說明](../cost_estimate.md) |
| Scrum | 已取得正式 GitHub Project、既有八則 Backlog、更新 PR 狀態，補草擬任務與驗收條件 | [Scrum 入口](../scrum/README.md)、[Backlog](../scrum/backlog.md) |
| 風險與治理 | 建立風險、對策、負責角色建議與剩餘證據清單 | [風險登錄](../governance/risk_register.md) |
| 同儕審查 | 對 PR #7 產出具體文件審查筆記，未冒充已送出 Review | [審查筆記](pr7_review.md) |

## 尚不能宣告完成

- 全新 clone 至 AWS 的完整獨立重跑、交易逐列核對及成功 Job Script 身分驗證。
- 原估算建立者對完整 Calculator 設定與正式提案的一致性覆核。
- Sprint 1–2 原始期間、每日剩餘點數、實際 Retro 及 10/29 業師回饋原文。
- 原組員對本輪草擬的 DoD、優先級、估點與 Sprint 3–5 範圍確認。

以上缺漏保留原狀。本輪新增證據不能回填成過去不存在的會議、估點、每日進度或 AWS 執行。

## 看板操作與證據

[正式看板](https://github.com/users/Leeeee48/projects/1)；[成本卡 #8](https://github.com/Leeeee48/10_mid/issues/8)。卡片勾選清單與 Projects Status 分開管理。本輪未透過 Projects 介面修改卡片狀態，也未代組員完成覆核。

建議將「查詢追溯補齊」「本機資料包重現與彙總核對」「風險與 Scrum 文件整理」作為本輪實際完成的工作，附本次 PR／報告後由組員依團隊 DoD 確認。成本卡仍須原建立者覆核後才可 Done。不要用切換狀態的截圖冒充歷史進度。


整合更新：組員PR #7已合併，PO已合併數增為3；本輪[草稿PR #9](https://github.com/Leeeee48/10_mid/pull/9)不計已合併。新main成本文件與截圖完整保留，C對舊PDF的核對補充另列於成本章。
