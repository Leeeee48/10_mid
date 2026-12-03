# 交易監控資料包

這批資料供 B 測試上雲資料量、C 獨立驗收固定 10 分鐘交易筆數規則。正式資料由 IBM AMLSim 的 Python 交易圖生成器和 Java 模擬器在本機產生，採用上游 `paramFiles/1K` 與固定 commit `7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca`。上游開源授權為 Apache-2.0，完整授權及本案轉換聲明隨附。 [固定版本](https://github.com/IBM/AMLSim/tree/7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca) · [LICENSE](LICENSE) · [NOTICE](NOTICE.txt)

## 交付檔案

|位置|內容|
|---|---|
|`raw/`|1,446 位合成客戶、1,446 個帳戶、65,496 筆付款帳戶交易。上雲使用這三張表。|
|`source/amlsim_output/`|上游圖生成器輸出的 `accounts.csv`、Java 模擬器輸出的 `tx_log.csv`，保留原始位元及上游欄位。|
|`source/amlsim_config.json`|由固定版上游 `conf.json` 套用交付設定後實際傳給兩個生成階段的完整設定。|
|`fixtures/`|7 位客戶、7 個帳戶和 34 筆人工編寫的交易，以及 F01–F06 案例與理由。|
|`expected/fixture_alerts.csv`|依案例規格手算的 3 筆預期待查結果。|
|`config.json`、`manifest.json`|版本、種子、步數、原始檔雜湊、筆數及欄位轉換。|
|`quality/`、`SHA256SUMS.csv`|本機品質摘要、驗證與重跑證據、交付檔案的 SHA-256。|

上游試跑使用同一版本和種子，先跑 40 步產生 9,757 筆轉帳，確認付款及收款帳戶可回連帳戶表，並查驗原始 `isSAR` 有 0 和 1 兩種值，再將正式批次設為 288 步。Windows 安裝時，上游 README 指向的舊 `mason20.zip` 網址回傳 HTML，改從 MASON 官方舊版發行頁取得 `mason.20.jar`。上游 `paramFiles/100` 的帳戶數 100 也與其 389 筆度數週期不相容，因此試跑以 `1K` 的 40 步完成。相容處理包含 NetworkX 1.11 的 `fractions.gcd`、Python 3.11 的集合抽樣、Windows 的 CSV 換行及 Java 2 GB heap。 [上游執行說明](https://github.com/IBM/AMLSim/blob/7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca/README.md) · [MASON 舊版下載](https://people.cs.gmu.edu/~eclab/projects/mason/)

## 時間與規則

`tx_log.csv` 的 `step` 是從 0 開始的模擬步數。上游 `convert_logs.py` 以日期基準加上同等天數產生日期。本案的教學日曆以 Asia/Taipei 當地時間 `2026-12-01 09:00:00` 起算，每步對應 60 秒，並以種子 `20261204` 和交易日誌列號補上步內 0–59 秒。這些時間及其間距是合成假設。欄位沿用 `YYYY-MM-DD HH:mm:ss`，讀取時使用 Asia/Taipei（UTC+08:00）。 [上游日期轉換程式](https://github.com/IBM/AMLSim/blob/7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca/scripts/convert_logs.py) · [欄位字典](../../docs/monitoring_data_dictionary.md)

`TXN_COUNT_10M` 依付款帳戶及固定區間計算交易筆數，達 5 筆便列出一筆待查結果。區間從每小時的 `00`、`10`、`20`、`30`、`40`、`50` 分起算，包含起點並排除終點。`10:10:00` 因此落在 `[10:10:00, 10:20:00)`。交易 ID 不同的兩筆交易可有相同時間。原始 `isSAR` 和 `alertID` 用於追溯模擬情境，`risk_level` 是另外配置的模擬分組。規則結果只代表待查線索。

## B 與 C 的交接

- B 上傳 `raw/` 的三份 CSV，每張表使用獨立前綴，例如 `raw/monitoring/customers/`、`raw/monitoring/accounts/`、`raw/monitoring/transactions/`。測試案例三表使用 `raw/monitoring_fixture/customers/`、`raw/monitoring_fixture/accounts/`、`raw/monitoring_fixture/transactions/`。表頭依既有 AWS 三表契約，金額為模擬 TWD 的 `DECIMAL(18,2)`。原始輸出、`cases.csv`、預期結果及品質報告留在資料包。
- C 以 `fixtures/` 三表執行規則，比對 `account_id`、`window_start`、`window_end`、`rule_id` 和 `transaction_count`。預期三筆為 FA02 的 10:00 區間、FA03 的 10:20 區間、FA06 的 10:10 區間。F06 前一窗四筆，下一窗五筆，足以辨識區間邊界是否算錯。`case_id` 提供人工對照。 [案例規格](fixtures/cases.csv) · [預期結果](expected/fixture_alerts.csv)

## 驗證與離線重建

在 repo 根目錄執行，使用 Python 3.11 以上。離線模式以交付包內的固定 AMLSim 輸出轉換兩次，並比對逐位元結果。

```powershell
python tools/validate_monitoring_data.py
python tools/generate_monitoring_data.py --output (Join-Path $env:TEMP 'fincloud-monitoring-offline')
python tools/validate_monitoring_data.py --compare (Join-Path $env:TEMP 'fincloud-monitoring-offline')
```

輸出須指定一個尚未存在的目錄。驗證程式會檢查固定清單中的 SHA-256、重算摘要，並依固定區間直接計算 F01–F06，對照手寫預期結果。兩種重跑模式比較相同的來源、設定、資料、測試案例與品質摘要。`validation.json` 和由它衍生的校驗清單會記錄這次採用的重跑模式，因此離線重建的這兩個檔案會反映離線驗證範圍。

## 從完整 AMLSim 重新生成（Windows PowerShell）

完整重跑使用 Git、curl、CPython 3.11.9、Temurin JDK 8u514-b01 與 `config.json` 所列相依套件。下面在系統暫存目錄安裝獨立環境，使用 `uv` 取得固定 Python；已有對應的 Python 時，仍可執行同一組指令。正式生成會在兩個空工作目錄各執行一次上游模擬與轉換，再檢查位元是否一致。 [Temurin 8u514-b01](https://github.com/adoptium/temurin8-binaries/releases/tag/jdk8u514-b01)

```powershell
$work = Join-Path $env:TEMP ('fincloud-amlsim-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
$settings = Get-Content -Raw -Encoding UTF8 fincloud_data/04_monitoring/config.json | ConvertFrom-Json
$upstream = Join-Path $work AMLSim
git clone $settings.amlsim.repository $upstream
git -C $upstream checkout --detach $settings.amlsim.commit

$jdkZip = Join-Path $work 'jdk.zip'
$jdkRelease = 'https://github.com/adoptium/temurin8-binaries/releases/download/jdk8u514-b01'
curl.exe -fL "$jdkRelease/OpenJDK8U-jdk_x64_windows_hotspot_8u514b01.zip" -o $jdkZip
Expand-Archive -LiteralPath $jdkZip -DestinationPath $work
$jdk = Join-Path $work 'jdk8u514-b01'

uv venv --python $settings.amlsim.runtime.python (Join-Path $work 'venv')
$python = Join-Path $work 'venv/Scripts/python.exe'
$requirements = $settings.amlsim.runtime.packages.PSObject.Properties | ForEach-Object {
    "$($_.Name)==$($_.Value)"
}
uv pip install --python $python @requirements
foreach ($jar in $settings.amlsim.jars.PSObject.Properties) {
    $destination = Join-Path (Join-Path $upstream 'jars') ($jar.Name.Split('/')[-1])
    curl.exe -fL $jar.Name -o $destination
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash $destination).Hash -ne $jar.Value) {
        throw "JAR download or SHA-256 check failed for $destination"
    }
}

& $python tools/generate_monitoring_data.py --amlsim $upstream --java-home $jdk --smoke
$rebuild = Join-Path $work 'monitoring-rebuild'
& $python tools/generate_monitoring_data.py --amlsim $upstream --java-home $jdk --output $rebuild
& $python tools/validate_monitoring_data.py --compare $rebuild
(Get-FileHash fincloud_data/04_monitoring/SHA256SUMS.csv).Hash -eq (Get-FileHash (Join-Path $rebuild 'SHA256SUMS.csv')).Hash
```
