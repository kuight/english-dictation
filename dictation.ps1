# ============================================================
#  通用听写引擎（单词 / 单元 / 句子都能装）
# ============================================================
#  词库放 lists\ 目录，一行一条；引擎自动读它的 #@ 设置。
#  新增词库 = 往 lists\ 丢一个 txt，别的都不用改。
#
#  用法：
#    .\dictation.ps1                      用默认词库（unit2）
#    .\dictation.ps1 -Set sentences-unit2 用句子库
#    .\dictation.ps1 -Set wrong           只刷错词本
#    .\dictation.ps1 -Pick                列出所有词库，选一个再听写
#    .\dictation.ps1 -ListSets            只看词库清单和词池进度
#    .\dictation.ps1 -ShowPool            只看当前词库的词池进度
#    .\dictation.ps1 -Count 20 -GapMs 2000
#    .\dictation.ps1 -Chinese             读完英文再读中文（=-Mode mix）
#    .\dictation.ps1 -Mode zh             反向听写：读中文，你写英文
#    .\dictation.ps1 -Mode en|zh|mix      选朗读模式
#    .\dictation.ps1 -SplitWrong          错词本按词库分文件（wrong-unit2.txt）
#    .\dictation.ps1 -Set wrong -AllWrong 把 lists\wrong*.txt 全部合并来刷
#    .\dictation.ps1 -ResetPool           清空当前词库的"已抽过"记录
#    .\dictation.ps1 -NoBag               关掉"抽过不再出现"
#    .\dictation.ps1 -ListVoices / -Voice "Zira"
#
#  听写途中：空格=暂停/继续   W=把当前词记入错词本   Q=退出
# ============================================================

param(
    [string]$Set = "unit2",
    [int]$Count = 0,
    [int]$Repeat = 0,
    [int]$GapMs = 0,
    [ValidateSet('en', 'zh', 'mix')]
    [string]$Mode = 'en',
    [switch]$Chinese,
    [switch]$SplitWrong,
    [switch]$AllWrong,
    [switch]$NoRead,
    [switch]$ListSets,
    [switch]$ShowPool,
    [switch]$Pick,
    [switch]$NoBag,
    [switch]$NoMark,
    [switch]$ResetPool,
    [string]$Pool = "",
    [string]$WrongFile = "",
    [string]$Voice = "",
    [switch]$ListVoices
)

$ErrorActionPreference = 'Stop'

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
} catch { }

$RootDir  = $PSScriptRoot
$ListsDir = Join-Path $RootDir 'lists'
$StateDir = Join-Path $RootDir 'state'
if (-not (Test-Path $ListsDir)) { New-Item -ItemType Directory -Path $ListsDir | Out-Null }
if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir | Out-Null }

if (-not $WrongFile) { $WrongFile = '' }   # 空 = 按词库名自动决定（见 Get-WrongPath）

# ---------- 词库 ----------

function Get-ListId {
    param([string]$Path)
    return [System.IO.Path]::GetFileNameWithoutExtension($Path)
}

# 错词本路径：-WrongFile 指定 > -SplitWrong 按词库分文件 > 合并的 wrong.txt
function Get-WrongPath {
    param([string]$ListId, [string]$Explicit, [bool]$Split)
    if ($Explicit) { return $Explicit }
    $isWrongItself = ($ListId -eq 'wrong') -or $ListId.StartsWith('wrong-')
    if ($Split -and $ListId -and -not $isWrongItself) {
        return (Join-Path $ListsDir ('wrong-' + $ListId + '.txt'))
    }
    return (Join-Path $ListsDir 'wrong.txt')
}

# 错词本文件头（新建时写入）
function Ensure-WrongFile {
    param([string]$Path, [string]$Title)
    if (Test-Path -LiteralPath $Path) { return }
    $header = @(
        ('#@title: ' + $Title),
        '#@type: word',
        '#@count: 10',
        '#@repeat: 3',
        '#@gap: 1500',
        '#',
        '# 这个文件不用手写：听写时按【W】就记进来；手机/网页版点「记入错词本」也会写进来。',
        '# 也可以手动加行，格式：单词|词性|中文'
    )
    Set-Content -LiteralPath $Path -Value $header -Encoding UTF8
}

# 把所有 wrong*.txt 合成一个虚拟词库（-AllWrong）
function Get-AllWrongItems {
    $out = New-Object System.Collections.ArrayList
    $seen = @{}
    foreach ($f in (Get-ChildItem -LiteralPath $ListsDir -Filter 'wrong*.txt' -File | Sort-Object Name)) {
        foreach ($it in (Read-ItemList $f.FullName).Items) {
            if (-not $seen.ContainsKey($it.Text)) {
                $seen[$it.Text] = $true
                [void]$out.Add($it)
            }
        }
    }
    return $out
}

function Resolve-SetPath {
    param([string]$Name)
    if (Test-Path -LiteralPath $Name) { return (Resolve-Path -LiteralPath $Name).Path }
    foreach ($cand in @((Join-Path $ListsDir ($Name + '.txt')), (Join-Path $ListsDir $Name))) {
        if (Test-Path -LiteralPath $cand) { return (Resolve-Path -LiteralPath $cand).Path }
    }
    return $null
}

function Read-ItemList {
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
        $it = [pscustomobject]@{
            Text = $p[0].Trim()
            Pos  = if ($p.Count -ge 3) { $p[1].Trim() } else { '' }
            Cn   = if ($p.Count -ge 3) { $p[2].Trim() } elseif ($p.Count -eq 2) { $p[1].Trim() } else { '' }
        }
        if ($it.Text) { [void]$items.Add($it) }
    }
    $type = if ($meta.ContainsKey('type')) { $meta['type'] } else { 'word' }
    [pscustomobject]@{
        Meta  = $meta
        Type  = $type
        Title = if ($meta.ContainsKey('title')) { $meta['title'] } else { (Get-ListId $Path) }
        Items = $items
    }
}

function Get-ListFiles {
    return @(Get-ChildItem -LiteralPath $ListsDir -Filter '*.txt' -File | Sort-Object Name)
}

function Get-PoolPath {
    param([string]$Id, [string]$Override)
    if ($Override) { return $Override }
    return (Join-Path $StateDir ('_pool_' + $Id + '.txt'))
}

function Get-UsedWords {
    param([string]$PoolFile)
    if (-not (Test-Path -LiteralPath $PoolFile)) { return @() }
    return @(Get-Content -LiteralPath $PoolFile -Encoding UTF8 |
             Where-Object { $_.Trim() } | ForEach-Object { $_.Trim() })
}

function Write-SetTable {
    $files = Get-ListFiles
    if (-not $files.Count) {
        Write-Host "lists\ 里还没有词库文件（放一个 txt 进去就行）" -ForegroundColor Yellow
        return
    }
    Write-Host ""
    Write-Host "可用词库（$ListsDir）" -ForegroundColor Green
    Write-Host ("  {0,-5}{1,-22}{2,-16}{3,-6}{4,-6}{5}" -f '#', '文件', '标题', '类型', '条数', '词池剩余')
    $i = 0
    foreach ($f in $files) {
        $i++
        $list = Read-ItemList $f.FullName
        $id = Get-ListId $f.FullName
        $used = (Get-UsedWords (Get-PoolPath $id '')).Count
        $left = [Math]::Max(0, $list.Items.Count - $used)
        $typeName = if ($list.Type -eq 'sentence') { '句子' } else { '单词' }
        Write-Host ("  [{0}] {1,-20}{2,-16}{3,-6}{4,-6}{5}" -f $i, $id, $list.Title, $typeName, $list.Items.Count, $left)
    }
    Write-Host ""
}

if ($ListSets) {
    Write-SetTable
    Write-Host "用法：.\dictation.ps1 -Set <文件名>   （或 -Pick 交互选择）" -ForegroundColor DarkGray
    return
}

if ($Pick) {
    $files = Get-ListFiles
    if (-not $files.Count) { throw "lists\ 里没有词库文件" }
    Write-SetTable
    $sel = Read-Host "输入要听写的编号（直接回车=1）"
    if (-not $sel) { $sel = '1' }
    $idx = 0
    if (-not [int]::TryParse($sel, [ref]$idx) -or $idx -lt 1 -or $idx -gt $files.Count) {
        throw "编号不对：$sel"
    }
    $Set = Get-ListId $files[$idx - 1].FullName
}

$setPath = Resolve-SetPath $Set
if (-not $setPath) {
    Write-Host "找不到词库「$Set」" -ForegroundColor Yellow
    Write-SetTable
    throw "请用 -Set <文件名> 指定，或 -Pick 交互选择"
}

$listData = Read-ItemList $setPath
$listId = Get-ListId $setPath

# -AllWrong：把 lists\wrong*.txt 全部合成一个词库来刷
if ($AllWrong -and $listId -eq 'wrong') {
    $merged = Get-AllWrongItems
    if ($merged.Count -eq 0) {
        Write-Host "错词本还是空的（lists\ 下没有 wrong*.txt 的内容）。" -ForegroundColor Yellow
        return
    }
    $listData = [pscustomobject]@{
        Meta  = @{}
        Type  = 'word'
        Title = '错词本（全部合并）'
        Items = $merged
    }
}

if ($listData.Items.Count -eq 0) {
    if ($listId -eq 'wrong') {
        Write-Host "错词本还是空的。" -ForegroundColor Yellow
        Write-Host "用法：听写时按【W】把当前词记进来（或者手动编辑 $setPath），之后再运行 .\dictation.ps1 -Set wrong 就能只刷错词。" -ForegroundColor DarkGray
        return
    }
    throw "词库是空的：$setPath"
}

# 参数优先级：命令行 > 词库 #@ 设置 > 类型默认值
$isSentence = ($listData.Type -eq 'sentence')
$defCount  = if ($listData.Meta.ContainsKey('count'))  { [int]$listData.Meta['count'] }  else { if ($isSentence) { 5 } else { 10 } }
$defRepeat = if ($listData.Meta.ContainsKey('repeat')) { [int]$listData.Meta['repeat'] } else { if ($isSentence) { 2 } else { 3 } }
$defGap    = if ($listData.Meta.ContainsKey('gap'))    { [int]$listData.Meta['gap'] }    else { if ($isSentence) { 2500 } else { 1500 } }

if ($Count  -le 0) { $Count  = $defCount }
if ($Repeat -le 0) { $Repeat = $defRepeat }
if ($GapMs  -le 0) { $GapMs  = $defGap }

# 朗读模式：-Chinese 等价于 -Mode mix（老写法继续可用）
if ($Chinese) { $Mode = 'mix' }
$modeLabel = switch ($Mode) {
    'zh'  { '读中文 → 写英文（反向听写）' }
    'mix' { '英文 ' + $Repeat + ' 遍，再读中文' }
    default { '读英文 → 写英文' }
}

# 错词本落盘位置
$wrongPath = Get-WrongPath -ListId $listId -Explicit $WrongFile -Split ([bool]$SplitWrong)
$wrongTitle = if ($SplitWrong -and $listId -ne 'wrong' -and -not $listId.StartsWith('wrong-')) {
    '错词本 · ' + $listId
} else {
    '错词本'
}
Ensure-WrongFile -Path $wrongPath -Title $wrongTitle

$poolPath = Get-PoolPath $listId $Pool

# ---------- 语音 ----------

$script:speaker = New-Object -ComObject SAPI.SpVoice

if ($ListVoices) {
    $script:speaker.GetVoices() | ForEach-Object { $_.GetDescription() }
    return
}
if ($Voice) {
    $vo = $script:speaker.GetVoices() |
        Where-Object { $_.GetDescription() -like "*$Voice*" } |
        Select-Object -First 1
    if ($vo) { $script:speaker.Voice = $vo }
}
$script:speaker.Rate = -1        # -10..10，负数更慢，适合听写

# ---------- 词池状态 ----------

if ($ShowPool) {
    $used = Get-UsedWords $poolPath
    $left = [Math]::Max(0, $listData.Items.Count - $used.Count)
    Write-Host ("词库「{0}」：已抽 {1} / {2}，剩余 {3} 条" -f $listData.Title, $used.Count, $listData.Items.Count, $left)
    return
}

if ($ResetPool -and (Test-Path -LiteralPath $poolPath)) {
    Remove-Item -LiteralPath $poolPath -Force
    Write-Host "已清空该词库的抽词记录" -ForegroundColor Yellow
}

# ---------- 抽词：抽过就不再出现，抽完自动开新一轮 ----------
# 错词本例外：它是"要反复刷"的清单，不记进度、允许重复

$n = [Math]::Min($Count, $listData.Items.Count)
$noBagHere = $NoBag -or ($listId -eq 'wrong')

if ($noBagHere) {
    $picked = @($listData.Items | Get-Random -Count $n)
    $poolLabel = if ($listId -eq 'wrong') {
        "错词本整本刷：不记进度，每轮都能重来"
    } else {
        "纯随机模式（-NoBag）：抽过的不记录，下一轮还会出现"
    }
} else {
    $used = Get-UsedWords $poolPath
    $remaining = @($listData.Items | Where-Object { $used -notcontains $_.Text })

    if ($remaining.Count -eq 0) {
        Write-Host "词池已抽完，自动开始新一轮" -ForegroundColor Yellow
        $used = @()
        $remaining = @($listData.Items)
    }

    $take = [Math]::Min($n, $remaining.Count)
    if ($take -lt $n) {
        Write-Host ("词池只剩 {0} 条，本轮全抽完（题目少于 {1}）" -f $take, $n) -ForegroundColor Yellow
    }

    $picked = @($remaining | Get-Random -Count $take)

    $newUsed = @(@($used) + @($picked | ForEach-Object { $_.Text }) | Sort-Object -Unique)
    $newUsed | Set-Content -LiteralPath $poolPath -Encoding UTF8

    $leftCount = $listData.Items.Count - $newUsed.Count
    $poolLabel = "抽过不重复：本轮后词池剩余 $leftCount / $($listData.Items.Count) 条"
    if ($leftCount -le 0) { $poolLabel = $poolLabel + "（下一轮自动重开）" }
}

# ---------- 键盘：暂停 / 记错词 / 退出 ----------

$script:Paused     = $false
$script:NoInput    = $false
$script:Quit       = $false
$script:Current    = $null
$script:WrongFile  = $wrongPath
$script:NoMark     = [bool]$NoMark
$script:WrongCount = 0

function Add-CurrentToWrong {
    if ($script:NoMark -or -not $script:Current) { return }
    $cur = $script:Current
    $existing = @()
    if (Test-Path -LiteralPath $script:WrongFile) {
        $existing = @(Get-Content -LiteralPath $script:WrongFile -Encoding UTF8)
    }
    $already = $existing | Where-Object { ($_ -split '\|')[0].Trim() -eq $cur.Text }
    if ($already) {
        Write-Host ("  [错词本里已有] " + $cur.Text) -ForegroundColor DarkYellow
        return
    }
    $line = if ($cur.Pos) { "$($cur.Text)|$($cur.Pos)|$($cur.Cn)" } else { "$($cur.Text)|$($cur.Cn)" }
    ($existing + $line) | Set-Content -LiteralPath $script:WrongFile -Encoding UTF8
    $script:WrongCount++
    Write-Host ("  [已记入错词本] " + $cur.Text) -ForegroundColor Magenta
}

function Read-Keys {
    if ($script:NoInput) { return }
    try {
        while ([Console]::KeyAvailable) {
            $k = [Console]::ReadKey($true)
            switch ($k.Key) {
                'Spacebar' {
                    $script:Paused = -not $script:Paused
                    if ($script:Paused) {
                        try { $script:speaker.Pause() } catch { }
                        Write-Host "  [暂停] 按空格继续，W 记错词" -ForegroundColor Yellow
                    } else {
                        try { $script:speaker.Resume() } catch { }
                        Write-Host "  [继续]" -ForegroundColor Green
                    }
                }
                'W' { Add-CurrentToWrong }
                'Q' { $script:Quit = $true; Write-Host "  [退出听写]" -ForegroundColor Yellow }
                'Escape' { $script:Quit = $true; Write-Host "  [退出听写]" -ForegroundColor Yellow }
                default { }
            }
        }
    } catch { $script:NoInput = $true }
}

function Wait-Gap {
    param([int]$Milliseconds)
    $step = 100
    $left = $Milliseconds
    while ($left -gt 0) {
        Read-Keys
        if ($script:Quit) { break }
        if ($script:Paused) { Start-Sleep -Milliseconds $step; continue }
        $s = [Math]::Min($step, $left)
        Start-Sleep -Milliseconds $s
        $left -= $s
    }
}

function Wait-IfPaused {
    while ($script:Paused -and -not $script:Quit) {
        Read-Keys
        Start-Sleep -Milliseconds 120
    }
}

# ---------- 开读 ----------

$typeLabel = if ($isSentence) { '句子' } else { '单词' }
Write-Host ""
Write-Host ("=== 听写开始｜{0}（{1}）｜共 {2} 题，每题朗读 {3} 遍 ===" -f $listData.Title, $typeLabel, $picked.Count, $Repeat) -ForegroundColor Green
Write-Host ("模式：{0}" -f $modeLabel) -ForegroundColor DarkCyan
Write-Host $poolLabel -ForegroundColor DarkGray
Write-Host ("错词本：{0}" -f $wrongPath) -ForegroundColor DarkGray
if (-not $NoRead) {
    Write-Host "（空格=暂停/继续　W=记入错词本　Q=退出）" -ForegroundColor DarkGray
}
Write-Host ""

$i = 0
foreach ($w in $picked) {
    if ($script:Quit) { break }
    $i++
    $script:Current = $w
    Write-Host ("[{0,2}] " -f $i) -NoNewline
    if ($Mode -eq 'zh') {
        Write-Host $(if ($w.Cn) { $w.Cn } else { $w.Text }) -ForegroundColor Cyan
    } else {
        Write-Host $w.Text -ForegroundColor Cyan
    }

    if ($NoRead) { continue }

    for ($r = 1; $r -le $Repeat; $r++) {
        if ($script:Quit) { break }
        Wait-IfPaused
        if ($script:Quit) { break }
        $say = if ($Mode -eq 'zh') { if ($w.Cn) { $w.Cn } else { $w.Text } } else { $w.Text }
        [void]$script:speaker.Speak($say)
        Wait-Gap -Milliseconds $GapMs
    }
    if ($Mode -eq 'mix' -and -not $script:Quit) {
        Wait-IfPaused
        if ($w.Cn) { [void]$script:speaker.Speak($w.Cn) }
        Wait-Gap -Milliseconds 900
    }
    Wait-Gap -Milliseconds 1200
}

Write-Host ""
if ($script:Quit) {
    Write-Host "=== 已提前退出（抽词记录仍然保留）===" -ForegroundColor Green
} else {
    Write-Host "=== 听写结束，对照上面的内容自批 ===" -ForegroundColor Green
}
if (-not $noBagHere) { Write-Host $poolLabel -ForegroundColor DarkGray }
if ($script:WrongCount -gt 0) {
    Write-Host ("本轮记入错词本 {0} 条 → {1}" -f $script:WrongCount, $script:WrongFile) -ForegroundColor Magenta
    if ($SplitWrong) {
        Write-Host ("下次直接：.\dictation.ps1 -Set " + $listId + " -NoBag  （或双击 听写-错词本.cmd）") -ForegroundColor DarkGray
    } else {
        Write-Host "下次直接：.\dictation.ps1 -Set wrong" -ForegroundColor DarkGray
    }
}