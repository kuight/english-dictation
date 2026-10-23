// M0：3500 词表清洗 → data/words.json + data/report.md
// 零依赖，node tools/build-words.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SRC = "data-src/gaokao3500.json";
const OUT = "data";
mkdirSync(OUT, { recursive: true });

const POS_ALT = "art|ad|adv|adj|a|n|v|vt|vi|prep|conj|pron|int|num|aux|pl|abbr|modal|link-v";
const POS_RE = /(?:^|[\s，,；;\u4e00-\u9fa5])((?:art|ad|adv|adj|a|n|v|vt|vi|prep|conj|pron|int|num|aux|pl|abbr|modal|link-v)\.)/g;

const cleanPhone = (s) =>
  String(s ?? "")
    .replace(/[`´’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** 把 "ad. 大约；到处 prep. 关于；在各处" 拆成 [{pos,gloss}] */
function splitSenses(trans) {
  const text = trans.join(" ")
    .replace(/\s*\/\s*/g, " ")
    .replace(/\s*&\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const marks = [];
  let m;
  POS_RE.lastIndex = 0;
  while ((m = POS_RE.exec(text))) {
    marks.push({ pos: m[1], start: m.index + m[0].length - m[1].length, end: m.index + m[0].length });
  }
  if (!marks.length) {
    return [{ pos: "", gloss: text.replace(/^\*/, "").trim(), all: text.trim() }];
  }
  const out = [];
  for (let i = 0; i < marks.length; i++) {
    const from = marks[i].end;
    const to = i + 1 < marks.length ? marks[i + 1].start : text.length;
    const gloss = text.slice(from, to).trim().replace(/^[，,；;\s]+|[，,；;\s]+$/g, "");
    if (gloss) out.push({ pos: marks[i].pos, gloss, all: text.trim() });
  }
  return out.length ? out : [{ pos: "", gloss: text, all: text.trim() }];
}

const IRR_MARK = "【一般现在";
const CMP_MARK = "【比较级";
const isProper = (name, trans) =>
  trans.some((t) => t.trimStart().startsWith("*")) ||
  (/^[A-Z]/.test(name) && name !== "I" && name.length > 1);

// 派生词启发式：去掉常见后缀后，词干在表里 → 疑似派生
const SUFFIXES = ["ies", "ied", "ing", "ed", "ly", "ness", "ment", "tion", "sion", "al", "ful", "less",
  "able", "ible", "ive", "ous", "ity", "er", "est", "es", "s"];
function stemOf(w) {
  for (const suf of SUFFIXES) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      let s = w.slice(0, -suf.length);
      if (/(.)\1$/.test(s) && ["ing", "ed", "er", "est"].includes(suf)) s = s.slice(0, -1);
      if (suf === "ies" || suf === "ied") s += "y";
      if ((suf === "es" || suf === "s") && /(s|x|z|ch|sh)$/.test(s)) s = s.slice(0, -2);
      return s;
    }
  }
  return null;
}

// ---------- 读入 ----------
const raw = JSON.parse(readFileSync(SRC, "utf8"));

const entries = [];
const byLower = new Map();
const irregulars = [];
const eqMerged = [];
const conflicts = [];
const seenLower = new Map();

for (const e of raw) {
  let name = String(e.name ?? "").trim().replace(/\s+/g, " ");
  const trans = Array.isArray(e.trans) ? e.trans.map((t) => String(t).trim()).filter(Boolean) : [];
  if (!name || !trans) continue;

  const variants = [];

  // ① 处理 "ballpoint = ballpoint pen" / "does doesn't = does not"
  if (name.includes("=")) {
    const [leftRaw, rightRaw] = name.split("=");
    const left = leftRaw.trim().split(/\s+/).filter(Boolean);
    const primary = left[left.length - 1] ?? leftRaw.trim();
    const rest = [...left.slice(0, -1), ...(rightRaw ?? "").trim().split(/\s+/).filter(Boolean)];
    const alt = rest.join(" ").trim();
    if (alt) variants.push(alt);
    eqMerged.push({ from: name, to: primary, variants: alt ? [alt] : [] });
    name = primary;
  }

  // ② 不规则动词/比较级：name 里塞了三态
  let irregular = null;
  const tokens = name.split(/\s+/).filter(Boolean);
  const marked = trans.some((t) => t.includes(IRR_MARK) || t.includes(CMP_MARK));
  if (marked && tokens.length >= 2) {
    irregular = { base: tokens[0], forms: tokens.slice(1), kind: trans.some((t) => t.includes(CMP_MARK)) ? "cmp" : "verb" };
    irregulars.push({ ...irregular, raw: name });
    name = irregular.base;
  }

  const lower = name.toLowerCase();
  if (seenLower.has(lower)) {
    const prev = seenLower.get(lower);
    if (prev.senses[0]?.gloss !== splitSenses(trans)[0]?.gloss) conflicts.push({ word: name, a: prev.senses, b: splitSenses(trans) });
    prev.variants.push(...variants);
    continue;
  }

  const senses = splitSenses(trans);
  const entry = {
    w: name,
    uk: cleanPhone(e.ukphone),
    us: cleanPhone(e.usphone),
    senses,
    variants,
    irregular,
    proper: isProper(name, trans),
    phrase: /\s/.test(name),
    star: trans.some((t) => t.trimStart().startsWith("*")),
  };
  seenLower.set(lower, entry);
  entries.push(entry);
}

// ---------- 分级 ----------
for (const e of entries) {
  if (e.irregular) e.class = "irregular";
  else if (e.proper) e.class = "proper";
  else if (e.phrase) e.class = "phrase";
  else {
    const st = stemOf(e.w.toLowerCase());
    e.class = st && seenLower.has(st) ? "derived" : "core";
    if (e.class === "derived") e.stem = st;
  }
}

// ---------- 排序 + 分带 ----------
// core 先按词长、再按字母（短词多为基础词，先背更划算）；其余按字母
const order = { core: 0, derived: 1, phrase: 2, irregular: 3, proper: 4 };
entries.sort((a, b) => {
  const d = order[a.class] - order[b.class];
  if (d) return d;
  if (a.class === "core") {
    const la = a.w.length, lb = b.w.length;
    if (la !== lb) return la - lb;
  }
  return a.w.toLowerCase() < b.w.toLowerCase() ? -1 : 1;
});

const BAND = 200;
let band = 0;
entries.forEach((e, i) => {
  e.band = Math.floor(i / BAND) + 1;
  e.id = `en:${e.w.toLowerCase()}`;   // 内容派生：重建词表不会冲掉记忆进度
});

// ---------- 统计 ----------
const count = (c) => entries.filter((e) => e.class === c).length;
const polysemy = entries.filter((e) => e.senses.length >= 2);
const noUk = entries.filter((e) => !e.uk);
const noUs = entries.filter((e) => !e.us);
const noPhone = entries.filter((e) => !e.uk && !e.us);
const bands = Math.max(...entries.map((e) => e.band));

const L = [];
L.push("# M0 报告：3500 词清洗结果\n");
L.push(`源：\`GaoKao_3500.json\`（qwerty-learner，MIT）· 原始 ${raw.length} 条 → 清洗后 **${entries.length}** 条\n`);
L.push("## 分级");
L.push("| 类 | 数量 | 说明 |");
L.push("| --- | --- | --- |");
L.push(`| core | ${count("core")} | 基础词，先背 |`);
L.push(`| derived | ${count("derived")} | 疑似派生词（词干在表内），可整类关掉 |`);
L.push(`| phrase | ${count("phrase")} | 短语，拼写不计入核心计数 |`);
L.push(`| irregular | ${count("irregular")} | 不规则动词/比较级，已拆出原形 |`);
L.push(`| proper | ${count("proper")} | 专有名词，默认不进练习池 |`);
L.push(`\n合计 ${entries.length} 条 · 分 ${bands} 带（每带 ${BAND}）\n`);

L.push("## 音标");
L.push(`缺英音 ${noUk.length} · 缺美音 ${noUs.length} · 两者全缺 ${noPhone.length}\n`);
if (noPhone.length) L.push(`全缺清单（前 40）：\n\n\`\`\`\n${noPhone.slice(0, 40).map((e) => e.w).join("\n")}\n\`\`\`\n`);

L.push("## 一词多义（已拆成 senses）");
L.push(`≥2 词性的条目 **${polysemy.length}** 条 —— 这是「句中释义」模式的弹药库。\n`);
L.push("样例：\n");
L.push("```");
for (const e of polysemy.slice(0, 12)) L.push(`${e.w.padEnd(14)} ${e.senses.map((s) => `${s.pos} ${s.gloss}`).join(" ｜ ")}`);
L.push("```\n");

L.push("## 不规则动词（已拆）");
L.push(`共 ${irregulars.length} 条，样例：\n`);
L.push("```");
for (const r of irregulars.slice(0, 15)) L.push(`${r.base.padEnd(12)} ${r.forms.join(" / ")}   (${r.kind})`);
L.push("```\n");

L.push("## 合并与冲突");
L.push(`- \`=\` 合并 ${eqMerged.length} 条：${eqMerged.slice(0, 8).map((x) => x.from).join("、")} …`);
L.push(`- 大小写/重复去重 ${raw.length - entries.length - irregulars.length - eqMerged.length + conflicts.length} 条（近似）`);
L.push(`- 释义冲突（同名不同义）${conflicts.length} 条${conflicts.length ? "：" + conflicts.slice(0, 5).map((c) => c.word).join("、") : ""}\n`);

L.push("## 分带预览");
L.push("```");
for (let b = 1; b <= Math.min(bands, 6); b++) {
  const slice = entries.filter((e) => e.band === b);
  L.push(`band-${String(b).padStart(2, "0")} (${slice.length}) ${slice.slice(0, 8).map((e) => e.w).join(" ")} …`);
}
L.push("```\n");
L.push("> 带内顺序在 `tools/build-bank.mjs` 里按**真题语料词频降序**重排（功能词沉底），见 `data/report-bank.md`。");

writeFileSync(`${OUT}/words.json`, JSON.stringify(entries, null, 0));
writeFileSync(`${OUT}/report.md`, L.join("\n"), "utf8");

console.log(`清洗完成：${raw.length} → ${entries.length} 条`);
console.log(`core ${count("core")} | derived ${count("derived")} | phrase ${count("phrase")} | irregular ${count("irregular")} | proper ${count("proper")}`);
console.log(`一词多义 ${polysemy.length} 条 | 缺音标 ${noPhone.length} 条 | 分 ${bands} 带`);
console.log(`→ data/words.json, data/report.md`);