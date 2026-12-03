(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var MODELS = { 'DeepSeek-V3': [2, 8], 'GPT-4o mini': [1, 4], 'Qwen-Max': [2.4, 9.6], 'Claude Sonnet': [22, 108] };
  var state = { me: null, entries: [], authMode: 'login' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(n) { return '¥' + Number(n || 0).toFixed(2); }
  function int(n) { return Number(n || 0).toLocaleString('zh-CN'); }
  function day(ts) { var d = new Date(ts), p = function (n) { return n < 10 ? '0' + n : n; }; return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function toast(msg) {
    var t = document.createElement('div'); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:999;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px';
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400);
  }
  function api(path, opts) {
    opts = opts || {};
    opts.credentials = 'same-origin';
    opts.headers = Object.assign({ 'content-type': 'application/json' }, opts.headers || {});
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401) { var e = new Error('unauthorized'); e.code = 401; throw e; }
        if (!r.ok) { var e2 = new Error(d.error || ('http_' + r.status)); e2.code = r.status; e2.data = d; throw e2; }
        return d;
      });
    });
  }

  /* ---------- 认证 ---------- */
  function showAuth(show) {
    $('authMask').classList.toggle('hidden', !show);
    $('appMain').classList.toggle('hidden', show);
  }
  function setAuthMode(m) {
    state.authMode = m;
    $('tabLogin').classList.toggle('on', m === 'login');
    $('tabRegister').classList.toggle('on', m === 'register');
    $('submitBtn').textContent = m === 'login' ? '登录' : '注册';
    $('authMsg').textContent = '';
  }
  $('tabLogin').addEventListener('click', function () { setAuthMode('login'); });
  $('tabRegister').addEventListener('click', function () { setAuthMode('register'); });
  $('authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('email').value.trim(), password = $('password').value;
    if (!email || password.length < 8) { $('authMsg').textContent = '邮箱要有效，密码至少 8 位'; return; }
    $('submitBtn').disabled = true;
    api('/api/auth/' + (state.authMode === 'login' ? 'login' : 'register'), { method: 'POST', body: JSON.stringify({ email: email, password: password }) })
      .then(function () { return init(); })
      .catch(function (err) {
        $('submitBtn').disabled = false;
        var map = { bad_credentials: '邮箱或密码不对', email_exists: '这个邮箱已经注册过', invalid_email: '邮箱格式不对', weak_password: '密码至少 8 位', rate_limited: '试得太频繁，等一分钟' };
        $('authMsg').textContent = map[err.message] || '操作失败，稍后再试';
      });
  });

  function init() {
    return api('/api/me').then(function (me) {
      state.me = me; showAuth(false); return loadEntries();
    }).catch(function (e) {
      if (e.code === 401) { state.me = null; showAuth(true); return; }
      showAuth(true); $('authMsg').textContent = '服务异常，稍后再试';
    });
  }

  /* ---------- 数据 ---------- */
  function loadEntries() {
    return api('/api/entries').then(function (d) {
      state.entries = d.entries || [];
      if (d.plan) { state.me.plan = d.plan; }
      if (d.quota) { state.me.quota = d.quota; }
      render();
    });
  }

  function planLabel() {
    var m = state.me; if (!m) return '免费版';
    if (m.plan === 'pro') {
      var days = m.plan_expires ? Math.max(0, Math.ceil((m.plan_expires - Date.now()) / 86400000)) : 0;
      return '专业版 · 剩余 ' + days + ' 天';
    }
    return '免费版';
  }

  function render() {
    var m = state.me, es = state.entries;
    $('userEmail').textContent = m ? m.email : '';
    $('planPill').textContent = planLabel();
    $('planPill').className = 'pill ' + (m && m.plan === 'pro' ? 'pill-green' : '');
    $('planPill2').textContent = planLabel();
    $('planPill2').className = 'pill ' + (m && m.plan === 'pro' ? 'pill-green' : '');
    $('entryCount').textContent = es.length + ' 笔';
    var used = m && m.quota ? m.quota.used : es.length;
    var limit = m && m.quota ? m.quota.limit : 500;
    $('quotaHint').textContent = '本月 ' + used + ' / ' + limit + ' 笔';
    $('statQuota').textContent = used + ' / ' + limit;

    var tin = 0, tout = 0, amt = 0;
    es.forEach(function (e) { tin += e.tin; tout += e.tout; amt += e.amount; });
    $('statTokens').textContent = int(tin + tout);
    $('statAmount').textContent = money(amt);
    $('statCount').textContent = es.length;
    var missing = es.filter(function (e) { return !(e.note || '').trim(); }).length;
    var big = es.filter(function (e) { return e.tin + e.tout > 3000000; }).length;
    var score = es.length ? Math.max(0, 100 - 10 * missing - 8 * big) : 0;
    $('scoreNum').textContent = es.length ? score : '--';
    $('ring').style.background = 'conic-gradient(' + (score >= 80 ? '#0f766e' : score >= 55 ? '#d97706' : '#b91c1c') + ' ' + score + '%, #e2e8f0 0)';
    $('scoreHint').textContent = !es.length ? '记两笔，可信度才有意义。' :
      (missing || big) ? ('有 ' + (missing + big) + ' 处待说明：缺备注或单笔超 300 万 tokens。') :
      '账目干净：每笔都有用途，没有异常大的消耗。';

    var box = $('timeline');
    if (!es.length) { box.className = 'timeline empty'; box.textContent = '还没有记录。'; }
    else {
      box.className = 'timeline';
      box.innerHTML = es.slice().reverse().map(function (e) {
        var bad = !(e.note || '').trim() || (e.tin + e.tout > 3000000);
        return '<div class="entry' + (bad ? ' risk' : '') + '"><div class="entry-top"><span class="entry-model">' + esc(e.model) + '</span><span class="entry-time">' + day(e.ts) + '</span></div>' +
          '<p class="entry-q">' + esc(e.caller) + '：' + int(e.tin) + ' in / ' + int(e.tout) + ' out</p>' +
          '<p class="entry-note">' + (e.note ? esc(e.note) : '没写用途') + '</p>' +
          '<div class="entry-foot"><span class="entry-amount">' + money(e.amount) + '</span><span class="hash">#' + esc(e.hash.slice(0, 8)) + '</span></div></div>';
      }).join('');
    }
    renderBill();
  }

  function renderBill() {
    var m = state.me, es = state.entries;
    if (!m) return;
    var tot = es.reduce(function (s, e) { return s + e.amount; }, 0);
    var tin = es.reduce(function (s, e) { return s + e.tin; }, 0);
    var tout = es.reduce(function (s, e) { return s + e.tout; }, 0);
    var L = ['AI 用量对账单', '', '账户：' + m.email, '记录：' + es.length + ' 笔', '总 tokens：' + int(tin + tout) + '（输入 ' + int(tin) + ' / 输出 ' + int(tout) + '）', '应付金额：' + money(tot), ''];
    es.forEach(function (e, i) { L.push((i + 1) + '. ' + day(e.ts) + ' ' + e.model + ' / ' + e.caller + ' ' + int(e.tin) + '+' + int(e.tout) + ' ' + money(e.amount)); });
    L.push(''); L.push('说明：账本由服务端逐笔写入并串成哈希链，改动任意一笔校验会失败。');
    $('bill').textContent = L.join('\n');
  }

  /* ---------- 记账 ---------- */
  function preview() {
    var p = MODELS[$('model').value] || [0, 0];
    var tin = Number($('tin').value) || 0, tout = Number($('tout').value) || 0;
    $('previewAmount').textContent = money(tin / 1e6 * p[0] + tout / 1e6 * p[1]);
    $('previewTokens').textContent = int(tin + tout) + ' tokens';
  }
  ['tin', 'tout', 'model'].forEach(function (id) { $(id).addEventListener('input', preview); });
  $('model').addEventListener('change', preview);

  $('addBtn').addEventListener('click', function () {
    var btn = this; btn.disabled = true;
    api('/api/entries', { method: 'POST', body: JSON.stringify({
      model: $('model').value, caller: $('caller').value.trim(), tin: Number($('tin').value) || 0,
      tout: Number($('tout').value) || 0, note: $('note').value.trim()
    }) }).then(function () {
      $('tin').value = ''; $('tout').value = ''; $('note').value = ''; preview();
      return loadEntries();
    }).catch(function (e) {
      if (e.code === 402) { toast('免费额度用完了，升级专业版继续记'); openUpgrade(); }
      else if (e.code === 401) { showAuth(true); }
      else toast('记账失败：' + e.message);
    }).then(function () { btn.disabled = false; });
  });

  /* ---------- 校验 / 导出 ---------- */
  $('verifyBtn').addEventListener('click', function () {
    api('/api/verify').then(function (r) {
      var box = $('verifyResult');
      if (r.ok) { box.className = 'verify-result ok'; box.textContent = '校验通过：' + r.count + ' 笔完整，链尾 ' + (r.head || '').slice(0, 16) + '…'; }
      else { box.className = 'verify-result bad'; box.textContent = '校验失败：第 ' + (r.index + 1) + ' 笔被改动过。'; }
    }).catch(function () { toast('校验失败，稍后再试'); });
  });
  $('csvBtn').addEventListener('click', function () {
    var rows = [['时间', '模型', '调用方', '输入tokens', '输出tokens', '金额', '备注', '哈希']];
    state.entries.forEach(function (e) { rows.push([new Date(e.ts).toLocaleString('zh-CN'), e.model, e.caller, e.tin, e.tout, e.amount, e.note, e.hash]); });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'ProofMeter-账单.csv'; a.click();
  });
  $('copyBill').addEventListener('click', function () {
    var t = $('bill').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast('已复制'); });
    else toast('请手动选择复制');
  });

  /* ---------- 升级 ---------- */
  function openUpgrade() {
    api('/api/upgrade', { method: 'POST' }).then(function (d) {
      if (d.access === 'granted') { toast('专业版已开通'); return init(); }
      if (!d.purchase || !d.purchase.url) { toast(d.configured ? '暂时拿不到购买入口' : '支付未配置'); return; }
      var mask = document.createElement('div'); mask.className = 'pay-mask';
      mask.innerHTML = '<div class="pay-modal"><button class="pay-close">×</button>' +
        '<div class="pay-kicker">ProofMeter 专业版</div><div class="pay-amount">按档位<span>以收银台为准</span></div>' +
        '<ul class="pay-list"><li>无限笔数、不再受每月 500 笔限制</li><li>CSV 导出与完整对账单</li><li>多 Agent 分账</li></ul>' +
        (d.purchase.qr_code_url ? '<img class="pay-qr" src="' + d.purchase.qr_code_url + '" alt="支付二维码">' : '') +
        '<a class="btn btn-primary btn-block" target="_blank" rel="noopener" href="' + d.purchase.url + '">打开支付宝支付</a>' +
        '<button class="btn btn-ghost btn-block" id="recheck" style="margin-top:8px">我已支付，重新检查</button>' +
        '<p class="pay-note">支付完成后点重新检查，以服务端权益为准。</p></div>';
      document.body.appendChild(mask);
      mask.querySelector('.pay-close').addEventListener('click', function () { mask.remove(); });
      mask.querySelector('#recheck').addEventListener('click', function () {
        this.disabled = true; this.textContent = '检查中…';
        var self = this;
        api('/api/upgrade', { method: 'POST' }).then(function (x) {
          if (x.access === 'granted') { mask.remove(); toast('已开通专业版'); init(); }
          else { self.disabled = false; self.textContent = '我已支付，重新检查'; toast('还没查到权益'); }
        }).catch(function () { self.disabled = false; self.textContent = '我已支付，重新检查'; });
      });
    }).catch(function (e) { if (e.code === 401) showAuth(true); else toast('升级失败，稍后再试'); });
  }
  $('upgradeBtn').addEventListener('click', openUpgrade);

  $('logoutBtn').addEventListener('click', function () {
    api('/api/auth/logout', { method: 'POST' }).then(function () { state.me = null; state.entries = []; showAuth(true); });
  });

  /* ---------- 启动 ---------- */
  preview();
  init();
})();
