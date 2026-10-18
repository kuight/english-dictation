// ============================================================
//  听写器 · 局域网服务（零依赖，只用 Node 自带模块）
//
//  作用：
//   1. 把 dictation.html 和 lists\ 里的词库发布到局域网，手机浏览器直接打开就能用
//   2. 提供 /api/lists，网页版能实时拿到词库列表（改了 lists\ 不用再手动打包）
//   3. 提供 /api/wrong，手机上报的错词直接写进 lists\wrong.txt（和命令行版共用）
//
//  启动：双击「局域网-启动服务.cmd」，或  node server.mjs
//  换端口：set PORT=9000 && node server.mjs
// ============================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LISTS_DIR = path.join(ROOT, 'lists');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8'
};

/* ---------------- 词库读写 ---------------- */

function readListFile(file) {
  const full = path.join(LISTS_DIR, file);
  const id = path.basename(file, '.txt');
  const meta = {};
  const items = [];
  let raw = '';
  try {
    raw = fs.readFileSync(full, 'utf8');
  } catch (e) {
    return null;
  }
  if (raw.charCodeAt(0) === 0xfeff) { raw = raw.slice(1); }
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) { continue; }
    if (t.startsWith('#@')) {
      const i = t.indexOf(':');
      if (i > 0) { meta[t.slice(2, i).trim().toLowerCase()] = t.slice(i + 1).trim(); }
      continue;
    }
    if (t.startsWith('#')) { continue; }
    const p = t.split('|').map(function (x) { return x.trim(); });
    if (!p[0]) { continue; }
    const pos = p.length >= 3 ? p[1] : '';
    const cn = p.length >= 3 ? p[2] : (p.length === 2 ? p[1] : '');
    items.push([p[0], pos, cn]);
  }
  const type = meta.type === 'sentence' ? 'sentence' : 'word';
  const isWrong = id === 'wrong' || id.startsWith('wrong-');
  return {
    id: id,
    title: meta.title || id,
    type: type,
    count: meta.count ? Number(meta.count) : (type === 'sentence' ? 5 : 10),
    repeat: meta.repeat ? Number(meta.repeat) : (type === 'sentence' ? 2 : 3),
    gap: meta.gap ? Number(meta.gap) : (type === 'sentence' ? 2500 : 1500),
    isWrong: isWrong,
    source: isWrong && id !== 'wrong' ? id.slice(6) : (isWrong ? 'all' : ''),
    items: items
  };
}

function listFileNames() {
  let names = [];
  try {
    names = fs.readdirSync(LISTS_DIR).filter(function (f) { return f.toLowerCase().endsWith('.txt'); });
  } catch (e) { names = []; }
  // 普通词库按名字排，错词本排最后
  names.sort(function (a, b) {
    const aw = /^wrong(-|\.)/i.test(a) ? 1 : 0;
    const bw = /^wrong(-|\.)/i.test(b) ? 1 : 0;
    if (aw !== bw) { return aw - bw; }
    return a.localeCompare(b);
  });
  return names;
}

function readAllLists() {
  const out = [];
  for (const f of listFileNames()) {
    const l = readListFile(f);
    if (l) { out.push(l); }
  }
  return out;
}

const WRONG_HEADER = [
  '#@title: 错词本',
  '#@type: word',
  '#@count: 10',
  '#@repeat: 3',
  '#@gap: 1500',
  '#',
  '# 这个文件不用手写：命令行版听写时按【W】记进来，手机/网页版点「记入错词本」也会写进来。',
  '# 也可以手动加行，格式：单词|词性|中文',
  ''
];

function appendWrong(listId, item, split) {
  const text = String(item.text || '').trim();
  if (!text) { return { ok: false, message: '空内容' }; }
  const useSplit = !!split && listId && listId !== 'wrong' && !String(listId).startsWith('wrong-');
  const fileName = useSplit ? ('wrong-' + listId + '.txt') : 'wrong.txt';
  const full = path.join(LISTS_DIR, fileName);
  const isNew = !fs.existsSync(full);

  let lines = [];
  if (!isNew) {
    let raw = fs.readFileSync(full, 'utf8');
    if (raw.charCodeAt(0) === 0xfeff) { raw = raw.slice(1); }
    lines = raw.split(/\r?\n/);
  } else {
    const header = WRONG_HEADER.slice();
    if (useSplit) {
      header[0] = '#@title: 错词本 · ' + listId;
    }
    lines = header;
  }

  const exists = lines.some(function (l) {
    const t = l.trim();
    return t && !t.startsWith('#') && t.split('|')[0].trim() === text;
  });
  const countOf = function () {
    return lines.filter(function (l) { return l.trim() && !l.trim().startsWith('#'); }).length;
  };
  if (exists) { return { ok: true, added: false, file: fileName, count: countOf(), message: '错词本里已经有了' }; }

  const pos = String(item.pos || '').trim();
  const cn = String(item.cn || '').trim();
  const line = pos ? (text + '|' + pos + '|' + cn) : (text + '|' + cn);
  while (lines.length && !lines[lines.length - 1].trim()) { lines.pop(); }
  lines.push(line);
  fs.writeFileSync(full, lines.join('\r\n') + '\r\n', 'utf8');
  return { ok: true, added: true, file: fileName, count: countOf(), message: '已写入 ' + fileName };
}

/* ---------------- HTTP ---------------- */

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendText(res, code, text) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    let data = '';
    req.on('data', function (chunk) {
      data += chunk;
      if (data.length > (limit || 262144)) { reject(new Error('请求体过大')); req.destroy(); }
    });
    req.on('end', function () { resolve(data); });
    req.on('error', reject);
  });
}

function localAddresses() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push({ name: name, address: info.address });
      }
    }
  }
  // 真实网卡优先，虚拟网卡放后面
  out.sort(function (a, b) {
    const av = /VMware|VirtualBox|vEthernet|Loopback/i.test(a.name) ? 1 : 0;
    const bv = /VMware|VirtualBox|vEthernet|Loopback/i.test(b.name) ? 1 : 0;
    if (av !== bv) { return av - bv; }
    return 0;
  });
  return out;
}

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath);
  if (rel === '/' || rel === '') { rel = '/dictation.html'; }
  const target = path.normalize(path.join(ROOT, rel));
  if (!target.startsWith(ROOT)) {
    sendText(res, 403, '禁止访问该路径');
    return;
  }
  fs.stat(target, function (err, st) {
    if (err || !st.isFile()) {
      sendText(res, 404, '找不到：' + rel);
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const noStore = ['.html', '.js', '.mjs', '.txt', '.json'].indexOf(ext) >= 0;
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': noStore ? 'no-store' : 'public, max-age=3600',
      'Content-Length': st.size
    });
    fs.createReadStream(target).pipe(res);
  });
}

const server = http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;

  try {
    if (p === '/api/lists') {
      const lists = readAllLists();
      sendJson(res, 200, {
        ok: true,
        lists: lists,
        total: lists.reduce(function (n, l) { return n + l.items.length; }, 0)
      });
      return;
    }

    if (p === '/api/wrong' && req.method === 'GET') {
      const id = url.searchParams.get('listId') || '';
      const split = url.searchParams.get('split') === '1';
      const fileName = (split && id && id !== 'wrong') ? ('wrong-' + id + '.txt') : 'wrong.txt';
      const l = readListFile(fileName);
      sendJson(res, 200, { ok: true, file: fileName, items: l ? l.items : [] });
      return;
    }

    if (p === '/api/wrong' && req.method === 'POST') {
      const body = await readBody(req);
      let data = {};
      try { data = JSON.parse(body || '{}'); } catch (e) { data = {}; }
      const result = appendWrong(data.listId, data, data.split);
      sendJson(res, result.ok ? 200 : 400, result);
      return;
    }

    if (p === '/api/health') {
      sendJson(res, 200, { ok: true, root: ROOT, lists: listFileNames().length, port: PORT });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, '只支持 GET / POST');
      return;
    }

    serveStatic(req, res, p);
  } catch (e) {
    sendText(res, 500, '服务出错：' + (e && e.message ? e.message : String(e)));
  }
});

server.listen(PORT, HOST, function () {
  const addrs = localAddresses();
  console.log('');
  console.log('  听写器服务已启动（词库目录：' + LISTS_DIR + '）');
  console.log('');
  console.log('  本机打开：  http://127.0.0.1:' + PORT);
  if (addrs.length) {
    console.log('  手机打开：  http://' + addrs[0].address + ':' + PORT + '   ← 手机连同一个 Wi-Fi，浏览器输入这个');
    for (let i = 1; i < addrs.length; i++) {
      console.log('  备用地址：  http://' + addrs[i].address + ':' + PORT + '   (' + addrs[i].name + ')');
    }
  } else {
    console.log('  （没检测到局域网地址，检查一下网络连接）');
  }
  console.log('');
  console.log('  改端口：set PORT=9000 && node server.mjs      停止：在这个窗口按 Ctrl+C');
  console.log('');
});

server.on('error', function (e) {
  if (e.code === 'EADDRINUSE') {
    console.error('端口 ' + PORT + ' 已被占用：换一个端口再试，比如 set PORT=8788 && node server.mjs');
  } else {
    console.error('启动失败：' + e.message);
  }
  process.exit(1);
});