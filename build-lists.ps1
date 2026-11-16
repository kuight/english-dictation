# ============================================================
#  把 lists\*.txt 打包成 lists\all.js，给网页版读取
#  （网页在 file:// 下不能读本地文件，所以走 <script src> 这条路）
#  双击「网页版-打开.cmd」会自动先跑这个脚本。
# ============================================================

param(
    [string]$OutFile = ""
)

$ErrorActionPreference = 'Stop'

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch { }

$RootDir  = $PSScriptRoot
$ListsDir = Join-Path $RootDir 'lists'
if (-not $OutFile) { $OutFile = Join-Path $ListsDir 'all.js' }

function ConvertTo-JsString {
    param([string]$Text)
    if ($null -eq $Text) { return '' }
    $s = $Text -replace '\\', '\\\\'
    $s = $s -replace '"', '\"'
    $s = $s -replace "`r", ''
    $s = $s -replace "`n", '\n'
    return $s
}

function Read-ListFile {
    param([string]$Path)
    $meta = @{}
    $items = New-Object System.Collections.ArrayList
    foreach ($line in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
        $t = $line.Trim()
        if (-not $t) { continue }
        if ($t.StartsWith('#@')) {
            $kv = $t.Substring(2) -split ':', 2
            if ($kv.Count -eq 2) { $meta[$kv[0].Trim().ToLower()] = $kv[1].Trim() }
            continue
        }
        if ($t.StartsWith('#')) { continue }
        $p = $t -split '\|'
        $text = $p[0].Trim()
        $pos  = if ($p.Count -ge 3) { $p[1].Trim() } else { '' }
        $cn   = if ($p.Count -ge 3) { $p[2].Trim() } elseif ($p.Count -eq 2) { $p[1].Trim() } else { '' }
        if ($text) { [void]$items.Add(@($text, $pos, $cn)) }
    }
    $id = [System.IO.Path]::GetFileNameWithoutExtension($Path)
    $type = if ($meta.ContainsKey('type')) { $meta['type'] } else { 'word' }
    [pscustomobject]@{
        Id     = $id
        Title  = if ($meta.ContainsKey('title')) { $meta['title'] } else { $id }
        Type   = $type
        Count  = if ($meta.ContainsKey('count'))  { [int]$meta['count'] }  else { if ($type -eq 'sentence') { 5 } else { 10 } }
        Repeat = if ($meta.ContainsKey('repeat')) { [int]$meta['repeat'] } else { if ($type -eq 'sentence') { 2 } else { 3 } }
        Gap    = if ($meta.ContainsKey('gap'))    { [int]$meta['gap'] }    else { if ($type -eq 'sentence') { 2500 } else { 1500 } }
        Default = if ($meta.ContainsKey('default') -and $meta['default'].Trim() -ne '0') { $true } else { $false }
        Items  = $items
    }
}

if (-not (Test-Path -LiteralPath $ListsDir)) {
    throw "找不到词库目录：$ListsDir"
}

$files = @(Get-ChildItem -LiteralPath $ListsDir -Filter '*.txt' -File |
           Sort-Object @{ Expression = { if ($_.BaseName -eq 'wrong') { 1 } else { 0 } } }, Name)

$lists = @()
foreach ($f in $files) { $lists += (Read-ListFile $f.FullName) }

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('// 本文件由 build-lists.ps1 自动生成，请不要手改。')
[void]$sb.AppendLine('// 源数据在 lists\*.txt，改完双击「网页版-打开.cmd」或「工具-刷新网页词库.cmd」重新生成。')
[void]$sb.AppendLine('// 生成时间：' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
[void]$sb.AppendLine('window.VOCAB_LISTS = [')

for ($i = 0; $i -lt $lists.Count; $i++) {
    $l = $lists[$i]
    [void]$sb.AppendLine('  {')
    [void]$sb.AppendLine('    id: "' + (ConvertTo-JsString $l.Id) + '",')
    [void]$sb.AppendLine('    title: "' + (ConvertTo-JsString $l.Title) + '",')
    [void]$sb.AppendLine('    type: "' + (ConvertTo-JsString $l.Type) + '",')
    [void]$sb.AppendLine('    count: ' + $l.Count + ', repeat: ' + $l.Repeat + ', gap: ' + $l.Gap + ',')
    if ($l.Default) { [void]$sb.AppendLine('    default: true,') }
    [void]$sb.Append('    items: [')
    $rows = @()
    foreach ($it in $l.Items) {
        $rows += '["' + (ConvertTo-JsString $it[0]) + '","' + (ConvertTo-JsString $it[1]) + '","' + (ConvertTo-JsString $it[2]) + '"]'
    }
    [void]$sb.Append($rows -join ',')
    [void]$sb.AppendLine(']')
    $close = if ($i -lt $lists.Count - 1) { '  },' } else { '  }' }
    [void]$sb.AppendLine($close)
}
[void]$sb.AppendLine('];')

Set-Content -LiteralPath $OutFile -Value $sb.ToString() -Encoding UTF8

$total = ($lists | ForEach-Object { $_.Items.Count } | Measure-Object -Sum).Sum
Write-Host ("已生成 " + $OutFile) -ForegroundColor Green
foreach ($l in $lists) {
    Write-Host ("  - {0,-22} {1,-16} {2,3} 条" -f $l.Id, $l.Title, $l.Items.Count)
}
Write-Host ("共 {0} 个词库、{1} 条内容" -f $lists.Count, $total)