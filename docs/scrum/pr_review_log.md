# PR 與審查證據紀錄

整理日期：2026-11-05（Asia/Taipei）。來源：GitHub PR、Reviews、Issue comments 與 inline review comments API 的查詢快照。連結保留原文，狀態可能隨後續合併或審查改變。

## PR 狀態

| PR | 標題 | 作者 | 查詢時狀態 | 合併時間（Asia/Taipei） |
|---|---|---|---|---|
| [#1](https://github.com/Leeeee48/10_mid/pull/1) | docs: 新增 Product Goal 與角色分工 | Leeeee48 | 已合併 | 2026-11-05 01:01:21 +08:00 |
| [#2](https://github.com/Leeeee48/10_mid/pull/2) | docs: 更新 README 說明 | yxu824095-byte | 已合併 | 2026-11-05 01:16:57 +08:00 |
| [#3](https://github.com/Leeeee48/10_mid/pull/3) | 新增資料交付與專案目錄 | kevin1009651 | 已關閉、未合併 | — |
| [#4](https://github.com/Leeeee48/10_mid/pull/4) | 新增資料交付與專案目錄 | kevin1009651 | 已合併 | 2026-11-05 04:00:16 +08:00 |
| [#5](https://github.com/Leeeee48/10_mid/pull/5) | docs: 新增 C 負責的文件 | yxu824095-byte | 已合併 | 2026-11-05 04:28:13 +08:00 |
| [#6](https://github.com/Leeeee48/10_mid/pull/6) | feat: 新增 AWS ETL、分析 SQL、重現文件與執行證據 | Leeeee48 | 已合併 | 2026-11-05 10:10:13 +08:00 |
| [#7](https://github.com/Leeeee48/10_mid/pull/7) | docs: 更新交付 | Leeeee48 | 已合併 | 2026-11-05 12:10:34 +08:00 |
| [#9](https://github.com/Leeeee48/10_mid/pull/9) | C本輪查詢追溯與QA／Scrum交付 | yxu824095-byte | 草稿、未合併 | — |

本輪重新讀取PR列表：#3雖為Closed，但merged_at為空；#5與#6已合併；#7已合併、#9為草稿。其餘留言表保留較早取得的原文，以下另列#6／#7本輪取得狀態，不冒充所有舊PR留言已全面重查。

## 每人交付與審查概況

| 成員 | 已合併 PR | 已合併數 | 可確認具體同儕審查留言 | 尚缺項目 |
|---|---|---:|---|---|
| 李芷琪／Leeeee48 | #1、#6、#7 | 3 | 先前已取得#3的1則、#4的2則、#5的1則，共4則（3個不同PR） | 本輪未全面重查舊留言；計分依課程規定 |
| 陳宥憲／kevin1009651 | [#4](https://github.com/Leeeee48/10_mid/pull/4) | 1 | 本輪#6取得空白APPROVED，未列為具體審查 | 尚差1個已合併PR；具體審查依實際原文認定 |
| 許育偉／yxu824095-byte | #2、#5 | 2 | 舊紀錄為Approve／短評／作者自述；#7兩則ok已DISMISSED，不當作具體審查 | 仍需實際具體同儕審查；本輪PR #7筆記尚未送出 |

此處「具體同儕審查」以作者以外成員提出可辨識問題、影響、檢查結果或修改建議為整理準則。老師是否採認及計數方式以課程評分為準；不把空白核准、`讚`、`k` 或作者自行貼文件算成具體同儕審查。未提供證據不等於成員沒有做過其他工作。

## Review 與留言原文

| PR | 留言者 | 類型 | 內容摘要 | 本紀錄分類 | 證據 | 時間（Asia/Taipei） |
|---|---|---|---|---|---|---|
| [#5](https://github.com/Leeeee48/10_mid/pull/5) | Leeeee48 | ISSUE_COMMENT | 要求補查詢日期／Query ID、SQL 格式與驗收範圍 | 具體同儕審查 | [原文](https://github.com/Leeeee48/10_mid/pull/5#issuecomment-6640644184) | 2026-11-05 03:56:28 +08:00 |
| [#4](https://github.com/Leeeee48/10_mid/pull/4) | Leeeee48 | CHANGES_REQUESTED | JSON 換行、重現性或相關品質問題 | 具體同儕審查 | [原文](https://github.com/Leeeee48/10_mid/pull/4#pullrequestreview-5774184415) | 2026-11-05 03:08:34 +08:00 |
| [#4](https://github.com/Leeeee48/10_mid/pull/4) | Leeeee48 | CHANGES_REQUESTED | checksum 範圍與 DECIMAL precision 驗證 | 具體同儕審查 | [原文](https://github.com/Leeeee48/10_mid/pull/4#pullrequestreview-5774416396) | 2026-11-05 03:22:58 +08:00 |
| [#4](https://github.com/Leeeee48/10_mid/pull/4) | Leeeee48 | APPROVED | 修改完成 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/4#pullrequestreview-5774533163) | 2026-11-05 03:31:32 +08:00 |
| [#3](https://github.com/Leeeee48/10_mid/pull/3) | yxu824095-byte | APPROVED | 無文字，僅狀態 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/3#pullrequestreview-5773140343) | 2026-11-05 01:54:12 +08:00 |
| [#3](https://github.com/Leeeee48/10_mid/pull/3) | Leeeee48 | CHANGES_REQUESTED | JSON 換行、重現性或相關品質問題 | 具體同儕審查 | [原文](https://github.com/Leeeee48/10_mid/pull/3#pullrequestreview-5773169738) | 2026-11-05 01:56:21 +08:00 |
| [#2](https://github.com/Leeeee48/10_mid/pull/2) | Leeeee48 | COMMENTED | k | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/2#pullrequestreview-5772620567) | 2026-11-05 01:15:31 +08:00 |
| [#2](https://github.com/Leeeee48/10_mid/pull/2) | Leeeee48 | APPROVED | 無文字，僅狀態 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/2#pullrequestreview-5772637357) | 2026-11-05 01:16:46 +08:00 |
| [#2](https://github.com/Leeeee48/10_mid/pull/2) | yxu824095-byte | COMMENTED | 作者自行貼上 Product Goal／分工 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/2#pullrequestreview-5772778204) | 2026-11-05 01:26:31 +08:00 |
| [#1](https://github.com/Leeeee48/10_mid/pull/1) | yxu824095-byte | COMMENTED | 讚 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/1#pullrequestreview-5772329619) | 2026-11-05 00:55:48 +08:00 |
| [#1](https://github.com/Leeeee48/10_mid/pull/1) | yxu824095-byte | APPROVED | 無文字，僅狀態 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/1#pullrequestreview-5772394788) | 2026-11-05 01:00:02 +08:00 |
| [#1](https://github.com/Leeeee48/10_mid/pull/1) | yxu824095-byte | APPROVED | 無文字，僅狀態 | 不列入具體審查計數 | [原文](https://github.com/Leeeee48/10_mid/pull/1#pullrequestreview-5772399889) | 2026-11-05 01:00:21 +08:00 |

查詢時各 PR 的 inline review comments 列表皆未取得額外紀錄；上表列出可見的 review submissions 與 PR 一般留言，未混用留言種類。

## 後續更新

- 合併新 PR 後，重新核對 `merged_at`，再更新各人合併數。
- 補審查時依實際檢查內容留言；不得事後把空白 Approve 改寫成不存在的歷史審查。
- 若狀態為待修改／待核准，保留原始審查與後續修正證據。
- 上表合併及審查時間為 GitHub UTC 時間換算至 +08:00；整理日期不代表工作完成日期。是否符合期中凍結期限應依老師規定認定，不追溯宣稱已完成。


## 本輪新增查詢快照（2026-11-05 約12:08 +08:00）

| PR | 人員 | 狀態／原文 | 證據 | 整理分類 |
|---|---|---|---|---|
| #6 | kevin1009651 | APPROVED，無文字；2026-11-05 10:09:56 +08:00 | [原文](https://github.com/Leeeee48/10_mid/pull/6#pullrequestreview-5778841002) | 不列具體審查 |
| #7 | yxu824095-byte | DISMISSED，ok；2026-11-05 10:46:10 +08:00 | [原文](https://github.com/Leeeee48/10_mid/pull/7#pullrequestreview-5779173042) | 不列具體審查／有效核准 |
| #7 | yxu824095-byte | DISMISSED，ok；2026-11-05 12:02:32 +08:00 | [原文](https://github.com/Leeeee48/10_mid/pull/7#pullrequestreview-5779702258) | 不列具體審查／有效核准 |

#6、#7的一般Issue comments本輪皆為空。[本輪PR #7具體檢查筆記](../qa/pr7_review.md)為待送出草稿，尚無已送出Review連結，故不計入審查數。上述時間取GitHub原始時間換算，快照之後的狀態以GitHub為準。


## 後續合併追蹤（本輪整理期間）

PR #7已於2026-11-05 12:10:34 +08:00合併，head `b243c3b9308019ea477b880267994ab8402c097d`，main `2a130ac63b12d7deaf2cdfd7a9e8afe92846ae91`。PO已合併數因此更新為3（#1、#6、#7），C為2、A為1。上方Open描述保留為較早快照。

#7另有C的[k短評](https://github.com/Leeeee48/10_mid/pull/7#issuecomment-6649429558)，2026-11-05 12:09:14 +08:00，以及[空白APPROVED](https://github.com/Leeeee48/10_mid/pull/7#pullrequestreview-5779752823)，12:10:26 +08:00；仍不列入具體審查數。

[C本輪草稿PR #9](https://github.com/Leeeee48/10_mid/pull/9)尚未合併，不列入已合併數。
