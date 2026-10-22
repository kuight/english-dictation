// M0.5：真题语料抽取 —— 从抓下来的真题页里切出「干净句子」
// 输出：data/exam/sentences.json · data/exam/word-examples.json · data/report-exam.md
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

mkdirSync("data/exam", { recursive: true });

const html2text = (h) =>
  h.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&pound;/g, "£")
    .replace(/[ \t\u3000]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();

const CN = /[\u4e00-\u9fa5]/;
const cyrillicFix = (s) => s.replace(/([A-Za-z])\u2019([A-Za-z])/g, "$1'$2");

/** 英文长句切分 */
function splitSentences(block) {
  return block
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z"(“])/)
    .map((s) => s.replace(/^[“"'\s]+/, "").replace(/[”"'\s]+$/, "").trim())
    .filter(Boolean);
}

const BAD_START = /^(?:[A-D][.)]\s|Paragraph|Reading|Part\b|Section\b|第|注意|考生|绝密|英语|语\s*文|202\d)/i;
const BAD_ANY = /(Choose the best|Read the following|according to the passage|答题卡|试卷|第二节|第一节|录音|听下面|小题)/i;

const QSTEM = /^(What|Which|Why|How|Who|Where|When|Whose|What's)/i;

function keepSentence(s) {
  if (s.length < 40 || s.length > 320) return false;
  if (CN.test(s)) return false;                 // 题干中文 → 不要
  if (/_{2,}|\.{4,}/.test(s)) return false;     // 挖空/省略
  if (BAD_START.test(s)) return false;
  if (BAD_ANY.test(s)) return false;
  if (/\?$/.test(s) && QSTEM.test(s)) return false;   // 题干问句不是原文
  const letters = (s.match(/[A-Za-z]/g) ?? []).length;
  if (letters / s.length < 0.72) return false;
  const words = s.split(/\s+/).length;
  if (words < 7) return false;
  return true;
}

// ---------- 英语卷 ----------
const EN_SOURCES = [
  { file: "yy-sohu.html", year: 2024, paper: "新高考Ⅰ卷" },
  ...Array.from({ length: 9 }, (_, i) => ({ file: `yy-2023-${i}.html`, year: 2023, paper: "新高考Ⅰ卷" })),
  ...Array.from({ length: 10 }, (_, i) => ({ file: `yy-2025-${i + 1}.html`, year: 2025, paper: "全国一卷" })),
];

const enSeen = new Set();
const enSent = [];
for (const src of EN_SOURCES) {
  let html;
  try { html = readFileSync(`data-src/exam/${src.file}`, "utf8"); } catch { continue; }
  const text = cyrillicFix(html2text(html));
  for (const s of splitSentences(text)) {
    if (!keepSentence(s)) continue;
    const key = s.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
    if (key.length < 40 || enSeen.has(key)) continue;
    enSeen.add(key);
    enSent.push({ text: s, year: src.year, paper: src.paper, subject: "en", src: `${src.year} ${src.paper}` });
  }
}

// ---------- 语文文言文 ----------
/** 取出「材料一：…」到注释/题号之间的文言原文 */
function sliceWenyan(text) {
  const out = [];
  const re = /材料[一二]\s*[:：]?\s*([\s\S]{80,2500}?)(?=(?:材料[一二]\s*[:：])|(?:\[\s*注\s*\])|(?:\d+\.\s*[下对])|(?:\(节选自)|(?:（节选自)|$)/g;
  let m;
  while ((m = re.exec(text))) {
    const body = m[1]
      .replace(/\[[^\]]{0,30}\]/g, "")                  // 去掉 [注] 之类的方括号夹注
      .replace(/\([^)]{0,40}\)|（[^）]{0,40}）/g, "")   // 去掉圆括号夹注
      .replace(/\s+/g, "")
      .replace(/[$]{2,}/g, "");
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 160);
    const name = (after.match(/节选自《?([^》（）\s]{2,30})/) ?? [])[1] ?? "";
    if (body.length >= 80) out.push({ body, name });
  }
  return out;
}

const WENYAN_SOURCES = [
  { file: "yw-2024-1.html", year: 2024 },
  { file: "yw-2023-1.html", year: 2023 },
];

const wySent = [];
const wySeen = new Set();
for (const src of WENYAN_SOURCES) {
  let html;
  try { html = readFileSync(`data-src/exam/${src.file}`, "utf8"); } catch { continue; }
  const text = html2text(html);
  for (const mat of sliceWenyan(text)) {
    const srcName = mat.name;
    for (const s of mat.body.split(/(?<=[。！？；])/)) {
      const t = s
        .replace(/[①-⑳]/g, "")
        .replace(/^[“"「]|[”"」]$/g, "")
        .trim();
      if (t.length < 12 || t.length > 160) continue;
      if (wySeen.has(t)) continue;
      wySeen.add(t);
      wySent.push({ text: t, year: src.year, paper: "新课标Ⅰ卷", subject: "wenyan", src: `${src.year}·${srcName || "文言文"}` });
    }
  }
}

// ---------- 回挂到词表 ----------
const words = JSON.parse(readFileSync("data/words.json", "utf8"));

/** 词形还原的轻量版：只处理 -s/-es/-ed/-ing/-ly */
function forms(w) {
  const set = new Set([w]);
  const l = w.toLowerCase();
  set.add(l);
  set.add(l + "s");
  if (/(ch|sh|s|x|z)$/.test(l)) set.add(l + "es");
  if (/[^e]e$/.test(l)) { set.add(l + "d"); set.add(l.slice(0, -1) + "ing"); }
  else { set.add(l + "ed"); set.add(l + "ing"); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(l)) { set.add(l + l.slice(-1) + "ed"); set.add(l + l.slice(-1) + "ing"); }
  if (/y$/.test(l)) { set.add(l.slice(0, -1) + "ies"); set.add(l.slice(0, -1) + "ied"); }
  set.add(l + "ly");
  return [...set];
}

const idx = new Map();     // form → [sentenceIndex]
enSent.forEach((s, i) => {
  const toks = new Set(s.text.toLowerCase().match(/[a-z']+/g) ?? []);
  for (const t of toks) {
    if (!idx.has(t)) idx.set(t, []);
    idx.get(t).push(i);
  }
});

let covered = 0;
const examples = {};
for (const w of words) {
  if (w.class !== "core" && w.class !== "derived" && w.class !== "irregular") continue;
  const hits = new Set();
  for (const f of forms(w.w)) for (const i of idx.get(f) ?? []) hits.add(i);
  if (!hits.size) continue;
  covered++;
  const list = [...hits].sort((a, b) => enSent[a].text.length - enSent[b].text.length).slice(0, 3);
  examples[w.w] = list.map((i) => ({ text: enSent[i].text, src: enSent[i].src, year: enSent[i].year }));
}

writeFileSync("data/exam/sentences.json", JSON.stringify({ en: enSent, wenyan: wySent }, null, 0));
writeFileSync("data/exam/word-examples.json", JSON.stringify(examples, null, 0));

// ---------- 报告 ----------
const pool = words.filter((w) => ["core", "derived", "irregular"].includes(w.class));
const byYear = {};
for (const s of enSent) byYear[s.year] = (byYear[s.year] ?? 0) + 1;
const polysemy = words.filter((w) => w.senses.length >= 2);
const polysemyHit = polysemy.filter((w) => examples[w.w]);

const R = [];
R.push("# M0.5 报告：真题语料抽取\n");
R.push("## 语料");
R.push("| 科目 | 年份 | 句数 |");
R.push("| --- | --- | --- |");
for (const [y, n] of Object.entries(byYear)) R.push(`| 英语 | ${y} | ${n} |`);
R.push(`| 语文·文言文 | 2023/2024 | ${wySent.length} |`);
R.push(`\n英语句库合计 **${enSent.length}** 句；文言文句库 **${wySent.length}** 句。\n`);
R.push("## 覆盖率（关键指标）");
R.push(`词池（core+derived+irregular）**${pool.length}** 词，其中 **${covered}** 词（${((covered / pool.length) * 100).toFixed(1)}%）在真题里找到了原句。`);
R.push(`一词多义词 ${polysemy.length} 个，命中 ${polysemyHit.length} 个。\n`);
R.push("> 覆盖率就是「M1 里模式 B（句中释义）能用真题出题」的比例；剩下的词只能退回教材句或自造句，标签会写明。\n");
R.push("## 样例（词 → 真题原句）");
R.push("```");
for (const w of ["abandon", "address", "observe", "appreciate", "hold", "matter", "present", "figure"]) {
  const ex = examples[w];
  if (ex?.[0]) R.push(`${w}\n  ${ex[0].text}\n  —— ${ex[0].src}`);
}
R.push("```\n");
R.push("## 文言文样例");
R.push("```");
for (const s of wySent.slice(0, 6)) R.push(`${s.text}\n  —— ${s.src}`);
R.push("```\n");
R.push("## 未覆盖说明");
R.push("- 2025 年两科尚未抓到可直接解析全文的页面（PDF/图片版居多），管线已支持，补 URL 即可增量。");
R.push("- 听力原文未纳入（听力不考拼写，且原文多为短对话，对词义例句价值低）。");
R.push("- 题干里的中文说明、选项行、挖空句已全部过滤。");

writeFileSync("data/report-exam.md", R.join("\n"), "utf8");

console.log(`英语句库 ${enSent.length} 句（${Object.entries(byYear).map(([y, n]) => y + ":" + n).join(" ")}）`);
console.log(`文言文句库 ${wySent.length} 句`);
console.log(`词池 ${pool.length}，真题覆盖 ${covered}（${((covered / pool.length) * 100).toFixed(1)}%）`);
console.log(`→ data/exam/sentences.json, data/exam/word-examples.json, data/report-exam.md`);