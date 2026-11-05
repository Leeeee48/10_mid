# PR #7 文件審查筆記（未送出 Review）

2026-11-05，檢查 [PR #7](https://github.com/Leeeee48/10_mid/pull/7)，head `0cca4ead3be8edf54ce489d29da1fa6b9250ebc6`、base `a53c254bf84af444d09b3266b3a2922f9ff24f3d`。這是本輪AI協助C實際查核後整理的草稿，沒有代送GitHub留言、核准或合併，不計入已送出的審查數。

## 應同步的具體項目

1. **成本入口過時**：新增README的成果表仍寫專屬Calculator連結與核對結果待補。現在已取得組員估算PDF與專屬URL，月費US$11.05、固定三年US$397.80。本輪另附cost_estimate.md，可連到該檔，保留「完整設定待原建立者覆核」。避免讀者誤認連結尚未建立，或以為三年數字是Calculator直接報價。
2. **Job實際設定與建議重現設定應分列**：PR新增的Job成功圖可見Glue 6.0、G.1X、2 DPU、0重試；main的aws_reproduce.md仍寫當次版本與Worker尚未取得畫面，另建議5.0。建議將圖中可確認欄位補成實際觀測，timeout、完整參數與Script雜湊仍待補。不要將5.0建議值覆蓋成原始成功版本。
3. **查詢證據可補足追溯**：PR中的兩張格式比較圖未顯示Query ID，現已由Recent Queries補齊03:09:52.447／03:11:57.382 +08:00與兩個完整ID；可連到本輪驗收MD與metadata CSV。月份較後一次11:30查詢與原下載CSV的02:51查詢不同，應分開標示。

## 已確認保留的說明

- PR將分區目錄與分區裁剪效益分開，沒有只靠10個目錄宣稱效能改善。
- SSE-S3與封鎖公開證據沒有被當成完整IAM最小權限／CloudTrail驗收。
- 明示fail-fast、curated未實作、21／21只屬彙總，不主張完整AWS重跑已驗收。

本輪不改寫PR #7的lee分支，以免干擾作者正在進行的交付。對應補充放在C自己的交付分支，合併時再由作者協調README入口。
