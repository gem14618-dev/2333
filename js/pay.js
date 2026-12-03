(function () {
  'use strict';
  var cfg = null;
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:999;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.2)';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function api(url, opts) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
    return fetch(url, opts);
  }
  function ready() {
    api('/api/config', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (d) { cfg = d; })
      .catch(function () { cfg = null; });
  }
  function nameToKey(name) { return name.indexOf('团队') >= 0 ? 'team' : 'pro'; }
  function customerRef() {
    var key = 'proofmeter.customerRef';
    var v = '';
    try { v = localStorage.getItem(key) || ''; } catch (e) {}
    if (!v) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
        ('pm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
      try { localStorage.setItem(key, v); } catch (e) {}
    }
    return v;
  }
  function openModal(key) {
    var plan = cfg && cfg.plans && cfg.plans[key];
    var title = plan ? plan.name : (key === 'team' ? '团队版' : '专业版');
    var amount = plan ? plan.amount : (key === 'team' ? 499 : 99);
    var live = cfg && cfg.mode === 'live';
    var isSub = key === 'pro' && cfg && cfg.subscription && cfg.subscription.enabled;
    var mask = document.createElement('div');
    mask.className = 'pay-mask';
    mask.innerHTML = '<div class="pay-modal" role="dialog" aria-modal="true">' +
      '<button class="pay-close" aria-label="关闭">×</button>' +
      '<div class="pay-kicker">' + (isSub ? '订阅 ' : '升级 ') + title + '</div>' +
      '<div class="pay-amount">¥' + Number(amount).toFixed(2) + '<span>/ 月</span></div>' +
      (isSub
        ? '<ul class="pay-list"><li>首月生效，之后按月自动续费</li><li>10 个项目、无限笔数、按 Agent 分账</li><li>可随时取消，当前周期内继续可用</li></ul>'
        : '<ul class="pay-list"><li>10 个项目、无限笔数</li><li>CSV / API 导出、自定义账单</li><li>按 Agent 分账</li></ul>') +
      (isSub && live ? '<label class="pay-field">邮箱（用于订阅通知）<input id="payEmail" type="email" placeholder="you@example.com" autocomplete="email"></label>' : '') +
      '<button class="btn btn-primary btn-block" id="payGo">' + (isSub ? '订阅专业版' : '支付宝支付') + '</button>' +
      '<p class="pay-note">' + (isSub
        ? (live ? '将跳转到支付宝签约页，首月扣款并授权后续按月自动续费；结果以异步通知为准。' : '当前是演示模式：本地模拟签约，不产生真实扣款。')
        : (live ? '将跳转到支付宝收银台，支付结果以异步通知为准。' : '当前是演示模式：本地模拟收银台，不产生真实扣款。')) + '</p>' +
      '</div>';
    document.body.appendChild(mask);
    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    mask.querySelector('.pay-close').addEventListener('click', close);
    mask.querySelector('#payGo').addEventListener('click', function () {
      var btn = this; btn.disabled = true; btn.textContent = isSub ? '正在创建订阅…' : '正在创建订单…';
      var req;
      if (isSub) {
        var emailEl = mask.querySelector('#payEmail');
        req = api('/api/subscriptions', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ plan: 'pro', customerRef: customerRef(), email: emailEl ? emailEl.value.trim() : '' })
        });
      } else {
        req = api('/api/orders', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ plan: key })
        });
      }
      req.then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || '请求失败'); return d; }); })
        .then(function (d) { window.location.href = d.payUrl; })
        .catch(function (e) { btn.disabled = false; btn.textContent = isSub ? '订阅专业版' : '支付宝支付'; toast(e.message); });
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.upgradeBtn');
    if (!b) return;
    e.preventDefault();
    var key = nameToKey(b.dataset.plan || '专业版');
    if (!cfg) {
      api('/api/config', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) { cfg = d; openModal(key); })
        .catch(function () { toast('当前是静态预览，启动 server/server.js 后可用支付'); });
      return;
    }
    openModal(key);
  });
  ready();
})();
