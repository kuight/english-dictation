# 技术细节（TECHNICAL）

面向想读懂/改这套工具的人。产品层面的用法看 [README](../README.md)，这里讲实现。

## 1. 总体架构

三个前端共用一个数据目录，互不依赖运行时框架：

```
                    ┌────────────────────────────┐
                    │        lists\*.txt         │   ← 唯一的数据源（人手可编辑）
                    └─────────────┬──────────────┘
              ┌───────────────────┼─────────────────────┐
              ▼                   ▼                     ▼
   ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
   │ dictation.ps1    │  │ build-lists.ps1  │  │ server.mjs       │
   │ 命令行引擎        │  │ 打包成 all.js     │  │ 局域网 HTTP 服务  │
   │ SAPI.SpVoice     │  │ (给 file:// 用)   │  │ 零依赖 node:http │
   └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘
            │                     │                     │
            ▼                     ▼                     ▼
   ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
   │ state\_pool_*.txt│  │ dictation.html   │  │ /api/lists       │
   │ 各库抽词进度      │  │ (浏览器 TTS)      │  │ /api/wrong       │
   └──────────────────┘  │ localStorage 进度 │  │ 错词直接落盘      │
                         └──────────────────┘  └──────────────────┘
```

- **命令行版**：PowerShell + Windows 自带 SAPI，无任何第三方依赖。
- **网页版（file://）**：纯静态页，词库经 `build-lists.ps1` 打包成 `lists/all.js`，用 `<script src>` 注入（原因见 §6）。
- **网页版（局域网）**：同一个 `dictation.html`，检测到 `http(s):` 协议就切到 API 模式（见 §5）。

判断逻辑只有一行：

```js
const API = /^https?:$/.test(location.protocol);
```

## 2. 词库文件格式

`lists/<任意名字>.txt`，UTF-8（带不带 BOM 都能读），CRLF/LF 均可：

```
#@title: Unit 3 词汇      ← 库元数据（#@ 开头）
#@type: word              ← word | sentence
#@count: 10               ← 默认题量
#@repeat: 3               ← 默认每题朗读遍数
#@gap: 1500               ← 遍间隔（毫秒）
#
castle|n.|城堡；堡垒       ← 三段：text|pos|cn
apply for|申请            ← 两段：text|cn（pos 为空）
Machu Picchu              ← 一段：仅 text
```

解析规则（三个读取端行为一致，见 `Read-ItemList` / `Read-ListFile` / server 的 `readListFile`）：

| 段数 | text | pos | cn |
| --- | --- | --- | --- |
| ≥3 | p[0] | p[1] | p[2]（多余段忽略） |
| 2 | p[0] | 空 | p[1] |
| 1 | p[0] | 空 | 空 |

- `#` 开头是注释；`#@key: value` 是 pragma；空行跳过。
- **类型默认值**：`sentence` 库默认 `count=5, repeat=2, gap=2500`；`word` 库默认 `10/3/1500`。pragma 可覆盖，命令行参数优先级最高。
- 中文释义用于**反向模式**（`-Mode zh`）与中英混合，英文 text 永远是朗读主对象。

## 3. 抽词算法（bag / 不重复抽词）

目标：一个词在一"轮"里只出现一次，词池抽干才重开。实现是**持久化的 used-list**，不是洗牌整个池子：

```
used   = state\_pool_<listId>.txt   # 每行一个 text，Set-Content 全量重写
remain = items - used
if remain 为空: used = []，remain = items     # 自动开新一轮
picked = random_sample(remain, min(count, |remain|))
used  += picked  → 去重排序 → 写回
```

- 进度按 `<listId>` 隔离：`unit2` 抽过的不影响 `sentences-unit2`。
- **错词本例外**：`wrong*.txt` 本身就是要反复刷的清单，永远走纯随机、不写进度（CLI 里 `$noBagHere = $NoBag -or ($listId -eq 'wrong')`，网页里 `isWrongList()`）。
- 网页版把同一份状态放在 `localStorage`（key：`dictation-used-v1::<listId>`），跨刷新保留；局域网模式下进度仍存浏览器（按设备隔离——每台设备自己的进度，这是有意设计）。
- 采样用 `Get-Random -Count`（PowerShell）/ `sort(random)-slice`（JS）。对 10⁴ 级别词库足够；若要上十万词，JS 侧建议换 Fisher-Yates（见 Roadmap）。

## 4. 两条 TTS 通路

| | 命令行版 | 网页/手机版 |
| --- | --- | --- |
| 引擎 | COM `SAPI.SpVoice` | Web Speech `speechSynthesis` |
| 语速 | `Rate = -1`（-10..10） | `utterance.rate = 0.85` |
| 暂停 | `SpVoice.Pause()/Resume()` + 键盘轮询 | `speechSynthesis.pause()/resume()` + 冻结计时 |
| 中文 | 同一 voice 直接读 | 自动挑 `^zh` 音色，避免英文音色念中文 |
| 兜底 | 无（SAPI 同步返回） | `onend/onerror` 之外挂 12s 看门狗 |

网页版两处细节：

1. **看门狗**：部分浏览器长句不触发 `onend`，`say()` 里用一个 interval 计时，暂停期间不断重置 deadline，保证"暂停时不跳题、卡死时能继续"。
2. **iOS 手势预热**：`#start.onclick` 里先 `speak(new SpeechSynthesisUtterance(''))`，满足 Safari"首次发声必须在用户手势调用栈内"的要求。

命令行版的暂停实现：主循环全部睡眠都走 `Wait-Gap`（100ms 分片），每片轮询 `[Console]::KeyAvailable`；`空格` 切换 `$script:Paused`，`W` 调 `Add-CurrentToWrong`，`Q`/`Esc` 置 `$script:Quit`。stdin 被重定向时 `KeyAvailable` 会抛异常，捕获后置 `$script:NoInput` 永久跳过键盘轮询——所以脚本在管道/CI 里也能跑。

## 5. 局域网服务（server.mjs）

零依赖，只用 `node:http / node:fs / node:os`：

| 端点 | 方法 | 说明 |
| --- | --- | --- |
| `/api/health` | GET | `{ok, root, lists, port}` |
| `/api/lists` | GET | 全部词库（含解析后的 items 三元组），`Cache-Control: no-store` |
| `/api/wrong` | GET | `?listId=unit2&split=1` → 读 `lists/wrong-unit2.txt` 或 `lists/wrong.txt` |
| `/api/wrong` | POST | body `{listId,text,pos,cn,split}` → 追加错词（按 text 去重），返回 `{added,file,count}` |
| 其余 | GET/HEAD | 静态文件，`/` → `dictation.html` |

安全与行为：

- **路径穿越防护**：`path.normalize(path.join(ROOT, rel))` 后必须 `startsWith(ROOT)`，否则 403（`/%2e%2e%2fserver.mjs` 实测被拦）。
- **写边界**：唯一可写操作是 `/api/wrong`，且目标文件名只由 `wrong.txt` / `wrong-<listId>.txt` 两种模板生成，`listId` 不进路径拼接的自由部分（`listId` 只用于模板内插，且 `..` 形态会被 `wrong-` 前缀 + `.txt` 后缀约束住；如要对外开放到不可信网络，见 §8）。
- **缓存**：`.html/.js/.txt/.json` 一律 `no-store`（词库改完手机刷新即见），图片允许 1h。
- **错词落盘**：新文件自动写 pragma 表头；追加前把尾部空行压掉，统一 CRLF；已存在则返回 `added:false`，前端显示"错词本里已经有了"。
- 启动时枚举非内网回环 IPv4，按"物理网卡优先"排序打印手机地址（VMware/vEthernet/Radmin 排后面）。

## 6. 为什么 file:// 模式要走 all.js（踩坑记录）

浏览器在 `file://` 源下禁止 `fetch/XHR` 读本地文件（CORS，origin 为 null），但**允许** `<script src="相对路径.js">`。所以本地模式不做"运行时读目录"，而是：

```
lists/*.txt ──build-lists.ps1──▶ lists/all.js ──<script>──▶ window.VOCAB_LISTS
```

代价：改词库后要重跑一次打包（`网页版-打开.cmd` 已内置）。局域网模式没有这个限制，`/api/lists` 实时读盘。

## 7. 编码与控制台的坑（都是实际踩过的）

| 坑 | 现象 | 处理 |
| --- | --- | --- |
| `.ps1` 无 BOM | PowerShell 5.1 按 GBK 解码，中文注释变乱码，`param()` 里直接语法报错 | 所有 `.ps1` 统一写 **UTF-8 with BOM**（仓库内已是） |
| `.cmd` 里 `chcp 65001` + 中文 `rem` | 切码页后 cmd 按新码页**重读**批处理缓冲，中文注释被当命令执行（`'xxx' is not recognized...`） | `.cmd` 注释一律 ASCII；输出中文交给 PowerShell |
| 控制台输出编码 | 老 conhost 默认 GBK 显示乱码 | 脚本头部 `[Console]::OutputEncoding = UTF8` |
| `.txt` 行尾混用 | 三端解析不一致 | 三端都按 `\r?\n` 切分；服务端写文件统一 CRLF |
| BOM 混入首行 | server 读文件先剥 `0xFEFF` | 三端读文件都兼容带/不带 BOM |

`.gitattributes` 已固定：`*.cmd`、`*.ps1` 一律 CRLF，图片/zip 二进制——防止 clone 一轮之后 cmd 文件被 LF 化弄坏。

## 8. 安全模型与边界

- 服务**无鉴权**，定位是"家庭/宿舍局域网里给自己的孩子同学用"。不要暴露到公网；要挂公网请自己加反代 + Basic Auth + HTTPS。
- 已做：路径穿越 403、写操作仅限错词文件、请求体 64KB 上限、非 GET/POST 一律 405。
- 未做（刻意保持零依赖）：鉴权、HTTPS、速率限制。Roadmap 见下。

## 9. 测试方法（本仓库怎么验证的）

没有引入测试框架，验证靠三类手段，全部可复现：

1. **CLI 黑盒**：`-NoRead` 静音跑多轮，断言 stdout 里的"词池剩余 N/M"与文件内容（例：连跑 5×20 题断言 20→49→29→9→自动重开）。
2. **真实控制台按键注入**：`Start-Process powershell` 开真窗口 + `Start-Transcript` 落盘 + `WScript.Shell.SendKeys` 发 `空格/W`，验证暂停与记错词（窗口焦点不稳时的替代方案：复制脚本仅替换"触发方式"为自动调用 `Add-CurrentToWrong`，函数本身仍是生产代码）。
3. **无头浏览器 + CDP**：`msedge --headless --remote-debugging-port=…` + Node 原生 WebSocket，`Runtime.evaluate` 断言 DOM/行为（抽词数、暂停冻结、localStorage、导出内容），`Emulation.setDeviceMetricsOverride(390×844, mobile)` 验手机布局与 `scrollWidth == innerWidth`，`Page.captureScreenshot` 出预览图。

## 10. Roadmap（想做没做的）

- [ ] 错词自动判定：念完每词后倒计时按 1=对 2=错，自动累计错词本（现在靠手动 W）
- [ ] JS 采样换 Fisher-Yates；词库上万时的性能基线
- [ ] 服务端可选 Token（环境变量 `DICTATION_TOKEN`），手机首次打开输一次
- [ ] 单词发音对比：浏览器 `SpeechSynthesis` vs 真人音（如有本地音频）
- [ ] 英式/美式拼写容差（recognise/recognize）记为同一词

---

## 附：高考 3500 词数据管线（2026-10 起）

三步，零依赖，全部可重跑：

```bash
node tools/build-words.mjs     # data-src/gaokao3500.json → data/words.json + data/report.md
node tools/extract-exam.mjs    # data-src/exam/*.html    → data/exam/*.json + data/report-exam.md
node tools/build-bank.mjs      # 合表 + 真题词频重排      → data/bank.json + data/report-bank.md
```

- `data-src/` 是**下载缓存**（词表 680KB + 真题页），已在 .gitignore 里，不进仓库。
- `data/bank.json` 是 M1 唯一的数据入口；`id` 用 `en:word` 内容派生，**重建词表不会冲掉记忆进度**。
- 真题抓取：搜索走 `html.duckduckgo.com/html/?q=`（`searxng` 后端会挂）；全文页优先
  `gaokao.eol.cn`（语文，官方解析）与 `edu.newdu.com`（分页 `_1.._N`，重复段落会自动去重）。
