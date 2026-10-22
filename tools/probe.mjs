// 探针：先摸清 3500 词表的脏数据分布，再定清洗规则
import { readFileSync } from "node:fs";

const raw = JSON.parse(readFileSync("data-src/gaokao3500.json", "utf8"));
const POS = /(?:^|[\s；;，,])(art|ad|adv|adj|a|n|v|vt|vi|prep|conj|pron|int|num|aux|pl|abbr|modal|link-v)\./g;

const stat = {
  total: raw.length,
  noName: 0, noTrans: 0, noUk: 0, noUs: 0,
  multiWord: 0, threeWord: 0, irregularMark: 0,
  hasStar: 0, hasEquals: 0, hasDigit: 0, hasUpperFirst: 0,
  multiPos: 0, multiSenses: 0,
  backtick: 0, slashInPhone: 0,
  dupExact: 0, dupLower: 0,
};
const seen = new Map();
const dupSamples = [];
const irrSamples = [], eqSamples = [], multiPosSamples = [], phoneSamples = [];

for (const e of raw) {
  const name = String(e.name ?? "").trim();
  const trans = Array.isArray(e.trans) ? e.trans : [];
  if (!name) stat.noName++;
  if (!trans.length) stat.noTrans++;
  if (!String(e.ukphone ?? "").trim()) stat.noUk++;
  if (!String(e.usphone ?? "").trim()) stat.noUs++;

  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 1) stat.multiWord++;
  if (words.length >= 3) stat.threeWord++;
  if (trans.some((t) => t.includes("【一般现在"))) { stat.irregularMark++; if (irrSamples.length < 8) irrSamples.push(name); }
  if (trans.some((t) => t.trimStart().startsWith("*"))) stat.hasStar++;
  if (name.includes("=")) { stat.hasEquals++; if (eqSamples.length < 6) eqSamples.push(name); }
  if (/\d/.test(name)) stat.hasDigit++;
  if (/^[A-Z]/.test(name)) stat.hasUpperFirst++;
  if (String(e.ukphone ?? "").includes("`") || String(e.usphone ?? "").includes("`")) stat.backtick++;
  if (/[;；]/.test(String(e.ukphone ?? ""))) stat.slashInPhone++;

  const joined = trans.join(" ");
  const posCount = (joined.match(POS) ?? []).length;
  if (posCount >= 2) { stat.multiPos++; if (multiPosSamples.length < 6) multiPosSamples.push([name, joined.slice(0, 90)]); }
  if (joined.includes("；")) stat.multiSenses++;

  const k = name.toLowerCase();
  if (seen.has(k)) { stat.dupLower++; if (dupSamples.length < 10) dupSamples.push(name); }
  else seen.set(k, name);
}

console.log("=== 总量 ===");
console.log("条目", stat.total, "| 去重后", seen.size, "| 小写重复", stat.dupLower);
console.log("\n=== 字段缺失 ===");
console.log("无 name", stat.noName, "| 无 trans", stat.noTrans, "| 缺英音", stat.noUk, "| 缺美音", stat.noUs);
console.log("\n=== 形态分布 ===");
console.log("多词条目", stat.multiWord, "| ≥3 词", stat.threeWord);
console.log("带【不规则】标记", stat.irregularMark, irrSamples);
console.log("带 * 专名", stat.hasStar);
console.log("含 = ", stat.hasEquals, eqSamples);
console.log("含数字", stat.hasDigit, "| 首字母大写", stat.hasUpperFirst);
console.log("音标含反引号", stat.backtick, "| 音标含分号", stat.slashInPhone);
console.log("\n=== 释义 ===");
console.log("多词性条目", stat.multiPos, "| 多义项(有；)", stat.multiSenses);
console.log("多词性样例:");
for (const [n, t] of multiPosSamples) console.log("  ", n, "→", t);