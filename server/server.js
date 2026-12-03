'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

// 读取 .env.production / .env（不覆盖已有环境变量）
(function loadEnv() {
  const fsx = require('fs');
  const px = require('path');
  ['/.env.production', '/.env'].forEach(function (name) {
    const f = px.resolve(__dirname, '..' + name);
    if (!fsx.existsSync(f)) return;
    fsx.readFileSync(f, 'utf8').split(/\r?\n/).forEach(function (line) {
      if (!line || line.trim().startsWith('#')) return;
      const i = line.indexOf('=');
      if (i < 0) return;
      const k = line.slice(0, i).trim();
      let v = line.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!(k in process.env)) process.env[k] = v;
    });
  });
})();

const watcha = require('./watcha');
const pro = require('./pro-api');

const PORT = Number(process.env.PORT || 8787);
const ROOT = path.resolve(__dirname, '..');

// 商业化版本：没有支付配置就直接拒绝启动，绝不静默进入模拟模式
const ALLOW_UNCONFIGURED = process.env.ALLOW_UNCONFIGURED === '1';
if (!watcha.configured() && !ALLOW_UNCONFIGURED) {
  console.error('[ProofMeter] 缺少 WATCHA_API_KEY 或 WATCHA_ENTITLEMENT_ID。');
  console.error('[ProofMeter] 个人版不提供模拟支付，请先在 .env.production 配置正式参数。');
  process.exit(1);
}
if (!watcha.configured()) {
  console.warn('[ProofMeter] 支付未配置：当前是只读/免费模式，升级按钮会提示“支付未配置”。');
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8'
};
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN'
};

function json(res, code, obj) {
  res.writeHead(code, Object.assign({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  }, SECURITY_HEADERS));
  res.end(JSON.stringify(obj));
}
function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    let data = '';
    req.on('data', function (c) {
      data += c;
      if (data.length > (limit || 1e6)) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', function () { resolve(data); });
    req.on('error', reject);
  });
}
pro.setReadBody(readBody);

async function handle(req, res) {
  const u = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end('bad path'); }

  if (pathname.indexOf('/api/') === 0) {
    const handled = await pro.handle(req, res, pathname);
    if (handled !== false) return;
    return json(res, 404, { error: 'not_found' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405); return res.end('method not allowed');
  }

  let rel = pathname === '/' ? '/app.html' : pathname;
  if (rel.indexOf('/server') === 0 || rel.indexOf('/.') === 0 || rel.indexOf('/deploy') === 0) {
    res.writeHead(404); return res.end('not found');
  }
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('forbidden'); }

  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, Object.assign({
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-store' : 'public, max-age=300'
    }, SECURITY_HEADERS));
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(function (req, res) {
  handle(req, res).catch(function (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: 'server_error' });
  });
}).listen(PORT, function () {
  console.log('[ProofMeter] listening on :' + PORT + ' · DB=' + (process.env.DB_PATH || 'server/data/proofmeter.db'));
});
