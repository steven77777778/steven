@echo off
title Qwen4-35B-A3B download
set "SELF=%~f0"
powershell -NoProfile -Command "$t=[IO.File]::ReadAllText($env:SELF,[Text.Encoding]::UTF8); $m='#=='+'SCRIPT=='; & ([scriptblock]::Create($t.Substring($t.IndexOf($m,[StringComparison]::Ordinal))))"
echo.
pause
exit /b
#==SCRIPT==
$ErrorActionPreference = 'Stop'

function Say($text, $color) { if (-not $color) { $color = 'Gray' }; Write-Host $text -ForegroundColor $color }
function GB($n) { '{0:N1} GB' -f ($n / 1e9) }
function SizeOf($path) { if ([IO.File]::Exists($path)) { return (New-Object IO.FileInfo $path).Length }; return [long]0 }

$Base     = 'https://huggingface.co'
$MainRepo = 'RadixArk/Qwen4-35B-A3B-NVFP4/resolve/7d83fac3c8f038eebf69d6373e332853fb5001a7'
$MtpRepo  = 'ThinkOff/Qwen4-35B-A3B-NVFP4-MTP-Dec8/resolve/beef904394a40b714d927ea17107f3f443feec07'
$Folder   = 'Qwen4-35B-A3B-NVFP4'
$Curl     = Join-Path $env:SystemRoot 'System32\curl.exe'
$Parallel = 4

# repo|size|sha256|path   (the same list the LocalFrontier app checks)
$Manifest = @'
R|26083|a8ef46632c62dbc4a69372d806da844df0a7add1da899a8c9d4b973666f684e7|config.json
R|29|8fa209ef18ac53dea0c47cf8d6f4e92c907565a4971bee413c1772e314a251fa|configuration.json
R|201|fd7aeda4b1c5c23c80381ab32a06bde66a1da9a0266a3ae75eff7395c83a09fc|generation_config.json
R|19278|dacf3dea8f63a9bc102a4b87368266b19af6a5d1a15284921ce8e1f2902fe228|hf_quant_config.json
R|4320101152|566336d97ebfd9aeb83093cf024d40a73240790201dc6c4010e3aa442f189f63|model-00001-of-00011.safetensors
R|4320101160|8cb0444328c504137fca8ade50c3b4a9f6220cdd94c4a41e25a0bd77d30d5ab5|model-00002-of-00011.safetensors
R|4320101160|af172e98b6e71431dcaf0ce3c54c418af3b5771703d15d6bb11c19e52de9d35a|model-00003-of-00011.safetensors
R|4320101168|082608a9178ef1ef898637e4efcdf538db94a22257f704cc9d359254e13950f3|model-00004-of-00011.safetensors
R|3200074952|8fbb9547980711d6650a4711561d72df9495c657912726d5c567cf24070a970b|model-00005-of-00011.safetensors
R|5001858732|ffb28872f4e6b7ded5d607543b3efe7a2e4227997cd6688b8d3a22da18c4899f|model-00006-of-00011.safetensors
R|5003655704|a9c6ee89bdf9226257a667c6dde66d8a9ae981f1ae8282a8c8937439642b5bd3|model-00007-of-00011.safetensors
R|4985053736|44312db528b88f06f84f33a2b18a5c8635ecbfa9d56fbfb10ab4474d2564239d|model-00008-of-00011.safetensors
R|5003360472|268bd47f06b70c160ecd70a151e2ed5cc18c30af3c3b3f939b7841445fc8a307|model-00009-of-00011.safetensors
T|4783456968|090252248c2837f16c172572f091256ec74f6af20f6911c111b66f9273f3168e|model-00010-of-00011.safetensors
T|1620050576|367f88bb517355a26207ba4414cec3eca215340f5c0816bf7f2e21a9f29dade5|model-00011-of-00011.safetensors
R|13708825|d9a3a102b669ec1be69fb9fd532e4f8dab63a6505240c677ae3a276ab215294c|model.safetensors.index.json
R|476|87f21cf5bc2c54d3932ae6f9c1a7a7bae4fa08f622a78b92242ff291f1aaad3b|preprocessor_config.json
R|132|7d9a7834fe6f1b1510142f99002d51cef1654761976925642f08997b4dc276af|processor_config.json
R|4827458|0962a705e31bbe4a227efd28017240ad97378a5aeb16ea0fa0b818048dda7315|tiktoken.model
R|11373|50383841da44f207c2963a785171af043576cd160e905140878537cf72dd4e78|tokenizer-compat/chat_template.jinja
R|3600846|c816d8f77053cf52c4e3f7eca130460b3f6cc72c1eac31bb0251db38a86a75dd|tokenizer-compat/merges.txt
R|13305274|acfb8b5f1aefe5b6705cb33f4bd82e0525efcd6c26658f26a15397696983262e|tokenizer-compat/tokenizer.json
R|8313|370f3e904d062c22c95d05e4e0d1249f5e7c7b7143efef594395d7166b4dc3f0|tokenizer-compat/tokenizer_config.json
R|6970804|af00aa80af1c7596b813f6f4123ffc70791aeafcf903f66dc5506cf8d93b7b42|tokenizer-compat/vocab.json
R|7334|905ca410d792e6ac350c8b3047f49ea51ab5e9a2e83f054226a68cf458112d15|tokenizer_config.json
R|471|c84e9c5e79d3d05b7cdd19362a03d9b41cc1cc1af4c41b7ddabe399c1628a85a|video_preprocessor_config.json
T|453266984|b26cbe4b9892f9bbcc45b68a54fac43878e6de1fef9fef681001f938831c5390|mtp_experts_nvfp4.safetensors
'@

$Files = @()
foreach ($line in ($Manifest -split "`r?`n")) {
    if (-not $line.Trim()) { continue }
    $p = $line.Trim().Split('|')
    $repo = $MainRepo; if ($p[0] -eq 'T') { $repo = $MtpRepo }
    $Files += New-Object PSObject -Property @{
        Url = "$Base/$repo/$($p[3])"; Size = [long]$p[1]; Sha = $p[2]; Path = $p[3]
        Fails = 0; After = [DateTime]::MinValue; Before = [long]0; Proc = $null; Error = ''
    }
}
$Total = [long]0; foreach ($f in $Files) { $Total += $f.Size }

$Here = Split-Path -Parent $env:SELF
$Dest = Join-Path $Here $Folder
$LockPath = Join-Path $Here 'qwen4-download.lock'
$Lock = $null

function FinalPath($f) { Join-Path $Dest $f.Path }
function PartPath($f)  { (Join-Path $Dest $f.Path) + '.part' }
function DoneBytes {
    $sum = [long]0
    foreach ($f in $Files) {
        $n = SizeOf (FinalPath $f)
        if ($n -ne $f.Size) { $n = [Math]::Min((SizeOf (PartPath $f)), $f.Size) }
        $sum += $n
    }
    return $sum
}

function StartCurl($f) {
    $f.Before = SizeOf (PartPath $f)
    $i = New-Object Diagnostics.ProcessStartInfo
    $i.FileName = $Curl
    # Relative names: the folder may hold characters that curl can not open by full path.
    $i.WorkingDirectory = $Dest
    $i.Arguments = '-L --fail -sS -C - --connect-timeout 30 --speed-limit 1024 --speed-time 60 -o "' + $f.Path + '.part" "' + $f.Url + '"'
    $i.UseShellExecute = $false
    $i.RedirectStandardError = $true
    $f.Proc = [Diagnostics.Process]::Start($i)
}

function DownloadAll {
    $todo = @()
    foreach ($f in $Files) {
        if ((SizeOf (FinalPath $f)) -eq $f.Size) { continue }
        if ((SizeOf (PartPath $f)) -gt $f.Size) { [IO.File]::Delete((PartPath $f)) }
        $f.Fails = 0; $f.After = [DateTime]::MinValue; $f.Proc = $null; $f.Error = ''
        $todo += $f
    }
    $marks = New-Object Collections.Queue
    try {
        while ($true) {
            $left = @($todo | Where-Object { (SizeOf (FinalPath $_)) -ne $_.Size -and $_.Fails -lt 10 })
            if ($left.Count -eq 0) { break }

            foreach ($f in @($left | Where-Object { $_.Proc -and $_.Proc.HasExited })) {
                $message = $f.Proc.StandardError.ReadToEnd().Trim()
                $f.Proc.Dispose(); $f.Proc = $null
                $now = SizeOf (PartPath $f)
                if ($now -eq $f.Size) {
                    if ([IO.File]::Exists((FinalPath $f))) { [IO.File]::Delete((FinalPath $f)) }
                    [IO.File]::Move((PartPath $f), (FinalPath $f))
                    continue
                }
                if ($now -gt $f.Size) { [IO.File]::Delete((PartPath $f)); $now = [long]0 }
                if ($now -gt $f.Before) { $f.Fails = 0 } else { $f.Fails++ }
                $f.Error = $message
                $f.After = (Get-Date).AddSeconds([Math]::Min(60, 3 + 5 * $f.Fails))
            }

            $busy = @($left | Where-Object { $_.Proc }).Count
            foreach ($f in $left) {
                if ($busy -ge $Parallel) { break }
                if ($f.Proc -or $f.After -gt (Get-Date) -or (SizeOf (FinalPath $f)) -eq $f.Size -or $f.Fails -ge 10) { continue }
                if ((SizeOf (PartPath $f)) -eq $f.Size) { [IO.File]::Move((PartPath $f), (FinalPath $f)); continue }
                StartCurl $f
                $busy++
            }

            $done = DoneBytes
            $marks.Enqueue(@((Get-Date), $done))
            while ($marks.Count -gt 30) { [void]$marks.Dequeue() }
            $first = $marks.Peek()
            $seconds = ((Get-Date) - $first[0]).TotalSeconds
            $speed = 0; if ($seconds -gt 1) { $speed = [Math]::Max(0, ($done - $first[1]) / $seconds) }
            $eta = '計算中'
            if ($speed -gt 10000) { $t = [TimeSpan]::FromSeconds(($Total - $done) / $speed); $eta = '{0} 小時 {1} 分' -f [int][Math]::Floor($t.TotalHours), $t.Minutes }
            $text = '  {0:N1}%   {1} / {2}   {3:N1} MB/s   剩 {4}' -f (100 * $done / $Total), (GB $done), (GB $Total), ($speed / 1e6), $eta
            Write-Host ("`r" + $text.PadRight(74)) -NoNewline
            Start-Sleep -Milliseconds 1000
        }
    } finally {
        foreach ($f in $todo) { if ($f.Proc) { try { if (-not $f.Proc.HasExited) { $f.Proc.Kill() } } catch {}; $f.Proc = $null } }
        Write-Host ''
    }
    return @($todo | Where-Object { (SizeOf (FinalPath $_)) -ne $_.Size })
}

function VerifyAll {
    $bad = 0; $n = 0
    foreach ($f in $Files) {
        $n++
        Write-Host ("`r" + ('  檢查 {0}/{1}  {2}' -f $n, $Files.Count, $f.Path).PadRight(74)) -NoNewline
        $hash = (Get-FileHash -LiteralPath (FinalPath $f) -Algorithm SHA256).Hash
        if ($hash -ne $f.Sha) {
            $bad++
            Write-Host ''
            Say "  壞檔，會重新下載：$($f.Path)" 'Yellow'
            [IO.File]::Delete((FinalPath $f))
        }
    }
    Write-Host ''
    return $bad
}

try {
    Say ''
    Say '=== Qwen4-35B-A3B 下載（給 iPhone 的 LocalFrontier 用）===' 'Cyan'
    Say "存到：$Dest"

    if (-not [IO.File]::Exists($Curl)) { throw '這台電腦沒有內建 curl.exe。請先更新 Windows（需要 Windows 10 1803 以上）。' }
    foreach ($cloud in @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial)) {
        if ($cloud -and ($Here + '\').StartsWith($cloud.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) {
            throw "這個檔案放在 OneDrive 裡，47 GB 會被同步上雲端。請把它搬到例如 C:\Qwen4 再執行。"
        }
    }
    try { $Lock = [IO.File]::Open($LockPath, 'OpenOrCreate', 'ReadWrite', 'None') }
    catch { throw '無法寫入這個資料夾，或是已經有另一個下載視窗在跑。' }

    [void][IO.Directory]::CreateDirectory((Join-Path $Dest 'tokenizer-compat'))
    $drive = $null
    try { $drive = New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Dest)) } catch {}
    if ($drive) {
        if ($drive.DriveFormat -eq 'FAT32') { throw '這個磁碟是 FAT32，放不下超過 4 GB 的檔案。請換到 NTFS 或 exFAT 的磁碟。' }
        $need = $Total - (DoneBytes) + 1e9
        if ($drive.AvailableFreeSpace -lt $need) { throw ('空間不夠：還需要 {0}，這個磁碟只剩 {1}。' -f (GB $need), (GB $drive.AvailableFreeSpace)) }
    }

    # Keep the PC awake while this window is open (the screen may still turn off).
    try {
        $api = Add-Type -Name Power -Namespace Q4 -PassThru -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
        [void]$api::SetThreadExecutionState([uint32]2147483649)
    } catch {}

    Say '可以隨時關掉視窗，下次再雙擊會從中斷的地方繼續。'
    $ok = $false
    for ($round = 1; $round -le 3 -and -not $ok; $round++) {
        Say ''
        Say '[1/2] 下載中' 'Cyan'
        $failed = @(DownloadAll)
        if ($failed.Count -gt 0) {
            foreach ($f in $failed) { Say "  沒抓到：$($f.Path)  $($f.Error)" 'Yellow' }
            throw '有檔案一直下載失敗。檢查網路後再雙擊一次，會接著下載。'
        }
        Say '[2/2] 檢查檔案是否完整（要幾分鐘）' 'Cyan'
        $ok = ((VerifyAll) -eq 0)
    }
    if (-not $ok) { throw '重新下載後仍有壞檔。請再執行一次，或檢查硬碟。' }

    [IO.File]::Copy((Join-Path $Dest 'tokenizer-compat/tokenizer.json'), (Join-Path $Dest 'tokenizer.json'), $true)
    Say ''
    Say "完成！$($Files.Count) 個檔案都正確，共 $(GB $Total)。" 'Green'
    Say '下一步：'
    Say '  1. 手機 LocalFrontier 按 Cancel download，然後關掉 App。'
    Say '  2. 接上 USB，打開 Apple Devices，選 iPhone，再點 Files。'
    Say "  3. 把整個 $Folder 資料夾拖進 LocalFrontier。"
    try { Start-Process explorer.exe -ArgumentList ('/select,"' + $Dest + '"') } catch {}
} catch {
    Say ''
    Say "停止：$($_.Exception.Message)" 'Red'
} finally {
    if ($Lock) { $Lock.Dispose(); try { [IO.File]::Delete($LockPath) } catch {} }
}
