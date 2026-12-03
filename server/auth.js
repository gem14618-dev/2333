'use strict';
const crypto = require('crypto');
const { db } = require('./db');

const SESSION_DAYS = 30;
const COOKIE = 'pm_session';

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + h;
}
function verifyPassword(pw, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const h = crypto.scryptSync(pw, parts[0], 64);
  const b = Buffer.from(parts[1], 'hex');
  return h.length === b.length && crypto.timingSafeEqual(h, b);
}
function tokenHash(t) { return crypto.createHash('sha256').update(t).digest('hex'); }

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const exp = Date.now() + SESSION_DAYS * 86400000;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(tokenHash(token), userId, exp);
  return { token, expires: exp };
}
function cookieHeader(token, secure) {
  return COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (SESSION_DAYS * 86400) + (secure ? '; Secure' : '');
}
function clearCookie(secure) {
  return COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + (secure ? '; Secure' : '');
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(function (p) {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?')
    .get(tokenHash(token), Date.now());
  if (!row) return null;
  return { id: row.id, email: row.email, plan: row.plan, plan_expires: row.plan_expires, created_at: row.created_at };
}
function requireUser(req, res) {
  const u = currentUser(req);
  if (!u) {
    res.writeHead(401, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return null;
  }
  return u;
}
function isSecure(req) {
  return req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE_COOKIES === '1';
}
function validEmail(e) { return typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254; }

module.exports = { db, hashPassword, verifyPassword, createSession, cookieHeader, clearCookie, currentUser, requireUser, isSecure, validEmail, COOKIE };
