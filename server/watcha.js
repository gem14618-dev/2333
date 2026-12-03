'use strict';
// 爱猹收（Watcha Pay）运行时接口：只使用服务端 API Key，不接触 Agent 凭证
function base() { return (process.env.WATCHA_BASE_URL || 'https://pay.watcha.cn').replace(/\/+$/, ''); }
function apiKey() { return process.env.WATCHA_API_KEY || ''; }
function entitlementId() { return process.env.WATCHA_ENTITLEMENT_ID || ''; }

function configured() { return !!(apiKey() && entitlementId()); }

async function call(path, body) {
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 12000);
  try {
    const res = await fetch(base() + path, {
      method: 'POST',
      headers: {
        'authorization': 'Bearer ' + apiKey(),
        'content-type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      return { ok: false, status: res.status, data: data };
    }
    return { ok: true, status: res.status, data: data };
  } catch (e) {
    return { ok: false, status: 0, error: e.name === 'AbortError' ? 'timeout' : e.message };
  } finally { clearTimeout(t); }
}

async function access(userId) {
  if (!configured()) return { configured: false };
  const r = await call('/v1/entitlements/access', { entitlement_id: entitlementId(), user_id: userId });
  if (!r.ok) {
    return { configured: true, access: 'unavailable', reason: { code: r.error || ('http_' + r.status) } };
  }
  const d = r.data || {};
  return {
    configured: true,
    access: d.access,
    entitlement: d.entitlement || null,
    purchase: d.purchase || null,
    reason: d.reason || null
  };
}

async function consume(userId, amount, idempotencyKey) {
  if (!configured()) return { configured: false };
  return call('/v1/entitlements/consume', {
    entitlement_id: entitlementId(), user_id: userId, amount: amount, idempotency_key: idempotencyKey
  });
}

module.exports = { configured, access, consume, base };
