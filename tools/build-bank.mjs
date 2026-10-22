// 把词表 + 真题语料合成一张「词库主表」，并按真题词频重排分带
// 输出：data/bank.json · data/report-bank.md
import { readFileSync, writeFileSync } from "node:fs";

const words = JSON.parse(readFileSync("data/words.json", "utf8"));
const { en } = JSON.parse(readFileSync("data/exam/sentences.json", "utf8"));
const examples = JSON.parse(readFileSync("data/exam/word-examples.json", "utf8"));

// ---------- 真题语料词频 ----------
const freq = new Map();
for (const s of en) {
  for (const t of s.text.toLowerCase().match(/[a-z']+/g) ?? []) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
}
// 词形归并：把 -s/-ed/-ing 的频次折回原形（粗粒度但够用）
function forms(w) {
  const l = w.toLowerCase();
  const out = new Set([l, l + "s", l + "es", l + "ed", l + "ing", l + "ly"]);
  if (/e$/.test(l)) { out.add(l.slice(0, -1) + "ing"); out.add(l + "d"); }
  if (/y$/.test(l)) { out.add(l.slice(0, -1) + "ies"); out.add(l.slice(0, -1) + "ied"); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(l)) { out.add(l + l.slice(-1) + "ed"); out.add(l + l.slice(-1) + "ing"); }
  return [...out];
}
const weight = (w) => forms(w).reduce((n, f) => n + (freq.get(f) ?? 0), 0);

// ---------- 功能词（虚词）识别：频次再高也不该占学习位 ----------
const FUNC = new Set(`a an the this that these those
i me my mine you your yours he him his she her hers it its we us our ours they them their theirs
who whom whose which what when where why how whether
and or but nor for so yet because although though while if unless since as than then
of in on at by to from with without into onto upon about above below under over between among
during before after behind beside against toward towards around through across along
be am is are was were been being have has had do does did done will would shall should can could may might must ought
not no yes very too also just only even still already always never often sometimes usually
there here now soon later today tomorrow yesterday
one two three four five six seven eight nine ten first second third
mr mrs ms dr ok oh ah well please thank thanks
per via etc eg ie` .split(/\s+/).filter(Boolean));

// ---------- 重排 ----------
const CLASS_ORDER = { core: 0, derived: 1, phrase: 2, irregular: 3, proper: 4 };
for (const w of words) {
  w.freq = weight(w.w);
  w.exam = examples[w.w] ?? null;
  w.function = FUNC.has(w.w.toLowerCase());
}
words.sort((a, b) => {
  const d = CLASS_ORDER[a.class] - CLASS_ORDER[b.class];
  if (d) return d;
  if (a.class === "core") {
    // 功能词沉底；其余高频先背；词频相同再看词长
    if (a.function !== b.function) return a.function ? 1 : -1;
    if (!a.function && b.freq !== a.freq) return b.freq - a.freq;
    if (a.w.length !== b.w.length) return a.w.length - b.w.length;
  }
  return a.w.toLowerCase() < b.w.toLowerCase() ? -1 : 1;
});

const BAND = 200;
words.forEach((w, i) => { w.band = Math.floor(i / BAND) + 1; });

const core = words.filter((w) => w.class === "core");
const hit = core.filter((w) => w.exam);
const top = [...core].filter((w) => !w.function).sort((a, b) => b.freq - a.freq).slice(0, 40);
const zero = core.filter((w) => !w.freq);

writeFileSync("data/bank.json", JSON.stringify(words, null, 0));

const R = [];
R.push("# 词库主表报告（M0 + M0.5 合表）\n");
R.push(`总条 **${words.length}** · core **${core.length}** · 分带 **${Math.max(...words.map((w) => w.band))}**（每带 ${BAND} 词）\n`);
const fn = words.filter((w) => w.function);
R.push("## 分带已按真题词频重排（功能词沉底）");
R.push(`功能词共 **${fn.length}** 个（其中 core 里 ${core.filter((w) => w.function).length} 个，the / of / to / i …）已标 \`function: true\` 并排到最后，默认不进学习池 —— 它们频次最高但早就认识，占着第一带纯属浪费时间。`);
R.push(`**学习池 = core ${core.length} − 功能词 ${core.filter((w) => w.function).length} = ${core.filter((w) => !w.function).length} 词**，和「核心 3000」量级对得上。
`);
R.push(`core 里 **${hit.length}** 个词（${((hit.length / core.length) * 100).toFixed(1)}%）有真题原句，其余 ${zero.length} 个真题里没出现过。\n`);
R.push("### 真题最高频 40 词（建议重点核对释义是否覆盖考法）\n");
R.push("```");
R.push(top.map((w) => `${w.w}(${w.freq})`).join("  "));
R.push("```\n");
R.push("### 前两带长这样（band-01 / band-02 前 20）\n");
R.push("```");
for (const b of [1, 2]) {
  const s = words.filter((w) => w.band === b).slice(0, 20);
  R.push(`band-${String(b).padStart(2, "0")}: ${s.map((w) => w.w).join(" ")}`);
}
R.push("```\n");
R.push("## 字段说明（M1 直接用）");
R.push("```jsonc");
R.push(`{
  "id": "en:abandon",          // 内容派生，重建词表不丢进度
  "w": "abandon",
  "uk": "ə'bændən", "us": "əˈbændən",
  "senses": [{ "pos": "v.", "gloss": "抛弃，舍弃，放弃" }],   // 一词多义就在这
  "class": "core", "band": 3, "freq": 7,                    // freq = 真题语料出现次数
  "exam": [{ "text": "...", "src": "2023 新高考Ⅰ卷" }],      // 真题原句，可能为 null
  "variants": [], "irregular": null, "proper": false
}`);
R.push("```\n");
R.push("## 已知缺口");
R.push("- 2025 语文、2021/2022 两科未抓到可解析全文（PDF/图片），补 URL 即可增量；管线已参数化。");
R.push("- 无真题句的 2600+ 词，M1 会用「教材句 / 自造句」，并在界面上标 `例句来源`，不冒充真题。");
R.push("- `freq` 是词形归并后的粗计数，用于排序足矣，不作为考频结论。");

writeFileSync("data/report-bank.md", R.join("\n"), "utf8");
console.log(`主表 ${words.length} 条 | core ${core.length} | 有真题句 ${hit.length} (${((hit.length / core.length) * 100).toFixed(1)}%) | 带 ${Math.max(...words.map((w) => w.band))}`);
console.log(`→ data/bank.json, data/report-bank.md`);