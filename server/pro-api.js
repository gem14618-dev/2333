'use strict';
const crypto = require('crypto');
const { db } = require('./db');
const auth = require('./auth');
const watcha = require('./watcha');

const FREE_LIMIT = Number(process.env.FREE_LIMIT || 500);
const MODELS = {
  'DeepSeek-V3': [2, 8],
  'GPT-4o mini': [1, 4],
  'Qwen-Max': [2.4, 9.6],
  'Claude Sonnet': [22, 108]
};
const planCache = new Map();
const rate = new Map();

function json(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, headers || {}));
  res.end(JSON.stringify(obj));
}
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function round4(n) { return Math.round(n * 10000) / 10000; }
function monthStart() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const y = Number(parts.find(function (p) { return p.type === 'year'; }).value);
  const m = Number(parts.find(function (p) { return p.type === 'month'; }).value);
  return Date.UTC(y, m - 1, 1) - 8 * 3600 * 1000;
}
function usedThisMonth(userId) {
  const r = db.prepare('SELECT COUNT(*) AS c FROM entries WHERE user_id=? AND created_at>=?').get(userId, monthStart());
  return r ? r.c : 0;
}
function limitRate(req, bucket, max, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const key = bucket + ':' + ip;
  const now = Date.now();
  const cur = rate.get(key);
  if (!cur || cur.reset < now) { rate.set(key, { n: 1, reset: now + windowMs }); return true; }
  cur.n++;
  return cur.n <= max;
}
function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}
async function resolvePlan(user) {
  if (user.plan === 'pro' && user.plan_expires > Date.now()) {
    return { plan: 'pro', expires: user.plan_expires };
  }
  const cached = planCache.get(user.id);
  if (cached && cached.at > Date.now() - 60000) return cached.value;
  let value = { plan: 'free', expires: 0 };
  if (watcha.configured()) {
    try {
      const r = await watcha.access(user.id);
      if (r.access === 'granted' && r.entitlement && r.entitlement.expires_at) {
        const exp = r.entitlement.expires_at * 1000;
        db.prepare('UPDATE users SET plan=?, plan_expires=? WHERE id=?').run('pro', exp, user.id);
        value = { plan: 'pro', expires: exp };
      }
    } catch (e) {}
  }
  planCache.set(user.id, { at: Date.now(), value: value });
  return value;
}
function entryPayload(e) {
  return JSON.stringify({ ts: e.ts, model: e.model, caller: e.caller, tin: e.tin, tout: e.tout, pin: e.pin, pout: e.pout, amount: e.amount, note: e.note });
}
function makeEntry(payload) {
  return { id: 'e_' + crypto.randomBytes(9).toString('hex'), ts: Date.now(), model: payload.model,
    caller: payload.caller, tin: payload.tin, tout: payload.tout, pin: payload.pin, pout: payload.pout,
    amount: payload.amount, note: payload.note, created_at: Date.now() };
}
function publicUser(u, plan, used) {
  return { id: u.id, email: u.email, plan: plan.plan, plan_expires: plan.expires,
    quota: { used: used, limit: FREE_LIMIT }, entitlement: watcha.configured() };
}

async function handle(req, res, pathname, u) {
  // 所有写接口做同源检查
  if (req.method === 'POST' && !checkOrigin(req)) return json(res, 403, { error: 'bad_origin' });

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    if (!limitRate(req, 'auth', 20, 60000)) return json(res, 429, { error: 'rate_limited' });
    let body = {};
    try { body = JSON.parse(await readBody(req, 20000) || '{}'); } catch (e) { return json(res, 400, { error: 'bad_json' }); }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!auth.validEmail(email)) return json(res, 400, { error: 'invalid_email' });
    if (password.length < 8 || password.length > 200) return json(res, 400, { error: 'weak_password' });
    const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email);
    if (exists) return json(res, 409, { error: 'email_exists' });
    const id = 'u_' + crypto.randomBytes(12).toString('hex');
    try {
      db.prepare('INSERT INTO users(id,email,pass,created_at) VALUES(?,?,?,?)').run(id, email, auth.hashPassword(password), Date.now());
    } catch (e) {
      if (String(e.message || '').indexOf('UNIQUE') >= 0) return json(res, 409, { error: 'email_exists' });
      throw e;
    }
    const s = auth.createSession(id);
    return json(res, 201, { user: publicUser({ id: id, email: email }, { plan: 'free', expires: 0 }, 0) }, { 'set-cookie': auth.cookieHeader(s.token, auth.isSecure(req)) });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    if (!limitRate(req, 'login', 20, 60000)) return json(res, 429, { error: 'rate_limited' });
    let body = {};
    try { body = JSON.parse(await readBody(req, 20000) || '{}'); } catch (e) { return json(res, 400, { error: 'bad_json' }); }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const row = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!row || !auth.verifyPassword(password, row.pass)) return json(res, 401, { error: 'bad_credentials' });
    const s = auth.createSession(row.id);
    return json(res, 200, { ok: true }, { 'set-cookie': auth.cookieHeader(s.token, auth.isSecure(req)) });
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = auth.parseCookies(req)[auth.COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(crypto.createHash('sha256').update(token).digest('hex'));
    return json(res, 200, { ok: true }, { 'set-cookie': auth.clearCookie(auth.isSecure(req)) });
  }

  if (pathname === '/api/me' && req.method === 'GET') {
    const user = auth.requireUser(req, res); if (!user) return;
    const plan = await resolvePlan(user);
    return json(res, 200, publicUser(user, plan, usedThisMonth(user.id)));
  }

  if (pathname === '/api/entries' && req.method === 'GET') {
    const user = auth.requireUser(req, res); if (!user) return;
    const rows = db.prepare('SELECT * FROM entries WHERE user_id=? ORDER BY created_at ASC, id ASC').all(user.id);
    const plan = await resolvePlan(user);
    return json(res, 200, { entries: rows, plan: plan.plan, quota: { used: rows.filter(function (r) { return r.created_at >= monthStart(); }).length, limit: FREE_LIMIT } });
  }

  if (pathname === '/api/entries' && req.method === 'POST') {
    const user = auth.requireUser(req, res); if (!user) return;
    if (!limitRate(req, 'entries', 120, 60000)) return json(res, 429, { error: 'rate_limited' });
    let body = {};
    try { body = JSON.parse(await readBody(req, 50000) || '{}'); } catch (e) { return json(res, 400, { error: 'bad_json' }); }
    const model = String(body.model || '');
    const prices = MODELS[model];
    if (!prices) return json(res, 400, { error: 'unknown_model' });
    const tin = Math.max(0, Math.round(Number(body.tin) || 0));
    const tout = Math.max(0, Math.round(Number(body.tout) || 0));
    if (tin + tout <= 0) return json(res, 400, { error: 'no_tokens' });
    const caller = String(body.caller || '未标注').slice(0, 80);
    const note = String(body.note || '').slice(0, 500);
    const plan = await resolvePlan(user);
    if (plan.plan !== 'pro' && usedThisMonth(user.id) >= FREE_LIMIT) {
      return json(res, 402, { error: 'quota_exceeded', message: '免费额度已用完', upgrade: true });
    }
    const amount = round4(tin / 1e6 * prices[0] + tout / 1e6 * prices[1]);
    const e = makeEntry({ model: model, caller: caller, tin: tin, tout: tout, pin: prices[0], pout: prices[1], amount: amount, note: note });
    const last = db.prepare('SELECT hash FROM entries WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 1').get(user.id);
    e.prev_hash = last ? last.hash : 'GENESIS';
    e.hash = sha('v1|' + user.id + '|' + e.prev_hash + '|' + entryPayload(e));
    db.prepare('INSERT INTO entries(id,user_id,ts,model,caller,tin,tout,pin,pout,amount,note,prev_hash,hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(e.id, user.id, e.ts, e.model, e.caller, e.tin, e.tout, e.pin, e.pout, e.amount, e.note, e.prev_hash, e.hash, e.created_at);
    return json(res, 201, { entry: e, quota: { used: usedThisMonth(user.id), limit: FREE_LIMIT }, plan: plan.plan });
  }

  if (pathname === '/api/verify' && req.method === 'GET') {
    const user = auth.requireUser(req, res); if (!user) return;
    const rows = db.prepare('SELECT * FROM entries WHERE user_id=? ORDER BY created_at ASC, id ASC').all(user.id);
    let prev = 'GENESIS';
    for (let i = 0; i < rows.length; i++) {
      const e = rows[i];
      const h = sha('v1|' + user.id + '|' + prev + '|' + entryPayload(e));
      if (e.prev_hash !== prev || h !== e.hash) return json(res, 200, { ok: false, index: i, count: rows.length });
      prev = h;
    }
    return json(res, 200, { ok: true, count: rows.length, head: prev });
  }

  if (pathname === '/api/upgrade' && req.method === 'POST') {
    const user = auth.requireUser(req, res); if (!user) return;
    if (!watcha.configured()) return json(res, 200, { configured: false });
    const r = await watcha.access(user.id);
    if (r.access === 'granted' && r.entitlement && r.entitlement.expires_at) {
      const exp = r.entitlement.expires_at * 1000;
      db.prepare('UPDATE users SET plan=?, plan_expires=? WHERE id=?').run('pro', exp, user.id);
      planCache.set(user.id, { at: Date.now(), value: { plan: 'pro', expires: exp } });
    }
    return json(res, 200, { configured: true, access: r.access, purchase: r.purchase || null, entitlement: r.entitlement || null });
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    return json(res, 200, { ok: true, configured: watcha.configured(), time: Date.now() });
  }

  return false;
}

let readBody;
function setReadBody(fn) { readBody = fn; }

module.exports = { handle, setReadBody, MODELS, FREE_LIMIT };
