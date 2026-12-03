(function () {
  'use strict';
  var KEY = 'proofmeter.v1';
  var $ = function (id) { return document.getElementById(id); };
  var MODELS = {
    'DeepSeek-V3': [2, 8],
    'GPT-4o mini': [1, 4],
    'Qwen-Max': [2.4, 9.6],
    'Claude Sonnet': [22, 108]
  };
  var state = {
    task: { project: '', client: '', period: '', currency: 'CNY' },
    entries: []
  };

  function thisQuarter() {
    var d = new Date();
    return d.getFullYear() + ' Q' + (Math.floor(d.getMonth() / 3) + 1);
  }
  function defaultTask() {
    return { project: '默认账期', client: '', period: thisQuarter(), currency: 'CNY' };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.task && Array.isArray(d.entries)) state = d;
      }
    } catch (e) {}
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function sym() { return state.task.currency === 'USD' ? '$' : '¥'; }
  function money(n) { return sym() + Number(n || 0).toFixed(2); }
  function int(n) { return Number(n || 0).toLocaleString('zh-CN'); }
  function nowText(ts) {
    var d = new Date(ts), p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function toast(msg, kind) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99;' +
      'background:' + (kind === 'bad' ? '#b91c1c' : '#0f172a') + ';color:#fff;padding:10px 16px;' +
      'border-radius:10px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.2);opacity:0;transition:.2s';
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.style.opacity = '1'; t.style.bottom = '36px'; });
    setTimeout(function () { t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 220); }, 2200);
  }
  function calAmount(tin, tout, pin, pout) {
    return Math.round(((tin / 1e6) * pin + (tout / 1e6) * pout) * 10000) / 10000;
  }
  function payloadOf(e) {
    return JSON.stringify({
      id: e.id, ts: e.ts, model: e.model, caller: e.caller,
      tin: e.tin, tout: e.tout, pin: e.pin, pout: e.pout,
      amount: e.amount, note: e.note
    });
  }
  function hashOf(e, prev) { return sha256Hex(prev + '|' + payloadOf(e)); }
  function isBig(e) { return (e.tin + e.tout) > 3000000; }
  function isAnomaly(e) { return isBig(e) || !(e.note || '').trim(); }

  /* ---------- 渲染 ---------- */
  function fillTask() {
    $('project').value = state.task.project || '';
    $('client').value = state.task.client || '';
    $('period').value = state.task.period || '';
    $('currency').value = state.task.currency || 'CNY';
    $('taskLabel').textContent = state.task.project + (state.task.period ? ' · ' + state.task.period : '');
  }

  function renderTimeline() {
    var box = $('timeline');
    if (!state.entries.length) {
      box.className = 'timeline empty';
      box.textContent = '还没有记录。先建账期，再记一笔调用。';
      return;
    }
    box.className = 'timeline';
    box.innerHTML = state.entries.slice().reverse().map(function (e) {
      var bad = isAnomaly(e);
      return '<div class="entry' + (bad ? ' risk' : '') + '">' +
        '<div class="entry-top"><span class="entry-model">' + esc(e.model) + '</span>' +
        '<span class="entry-time">' + nowText(e.ts) + '</span></div>' +
        '<p class="entry-q">' + esc(e.caller || '未标注调用方') +
        '：' + int(e.tin) + ' in / ' + int(e.tout) + ' out' +
        (bad ? ' <span class="tag-warn">待补说明</span>' : '') + '</p>' +
        '<p class="entry-note">' + (e.note ? esc(e.note) : '没写用途，对账时说不清') + '</p>' +
        '<div class="entry-foot"><span class="entry-amount">' + money(e.amount) + '</span>' +
        '<span class="hash" title="' + esc(e.hash) + '">#' + esc(e.hash.slice(0, 8)) + '</span></div>' +
        '</div>';
    }).join('');
  }

  function sums() {
    var t = { tin: 0, tout: 0, amount: 0 };
    state.entries.forEach(function (e) { t.tin += e.tin; t.tout += e.tout; t.amount += e.amount; });
    t.amount = Math.round(t.amount * 100) / 100;
    return t;
  }

  function renderStats() {
    var n = state.entries.length, s = sums();
    var missing = state.entries.filter(function (e) { return !(e.note || '').trim(); }).length;
    var big = state.entries.filter(isBig).length;
    var anomaly = state.entries.filter(isAnomaly).length;
    var score = n ? Math.max(0, 100 - 10 * missing - 8 * big) : 0;
    $('scoreNum').textContent = n ? score : '--';
    $('statTokens').textContent = int(s.tin + s.tout);
    $('statAmount').textContent = money(s.amount);
    $('statCount').textContent = n;
    $('statRisk').textContent = anomaly;
    $('ring').style.setProperty('--p', score);
    $('ring').style.background = 'conic-gradient(' + (score >= 80 ? '#0f766e' : score >= 55 ? '#d97706' : '#b91c1c') + ' ' + score + '%, #e2e8f0 0)';
    var hint;
    if (!n) hint = '记两笔，可信度才有意义。';
    else if (!missing && !big) hint = '账目看起来干净：每笔都有用途，没有异常大的消耗。可以出账单了。';
    else {
      hint = '有 ' + anomaly + ' 笔记录需要说明：';
      if (missing && big) hint += (missing === anomaly && big === anomaly) ? '既没写用途，单次又超过 300 万 tokens。' : '部分没写用途，部分单次超过 300 万 tokens。';
      else if (missing) hint += '没写用途，对账时说不清这笔钱花在哪。';
      else hint += '单次超过 300 万 tokens，建议拆单或补说明。';
      hint += '处理完，可信度会回来。';
    }
    $('scoreHint').textContent = hint;

    var used = state.entries.length, cap = 500;
    $('quotaText').textContent = '本月 ' + used + ' / ' + cap + ' 笔';
    $('quotaBar').style.width = Math.max(1, Math.min(100, used / cap * 100)) + '%';

    // 分账
    var by = {};
    state.entries.forEach(function (e) {
      var k = e.caller || '未标注';
      by[k] = by[k] || { amount: 0, count: 0 };
      by[k].amount += e.amount; by[k].count++;
    });
    var list = Object.keys(by).map(function (k) { return { k: k, v: by[k] }; })
      .sort(function (a, b) { return b.v.amount - a.v.amount; }).slice(0, 5);
    var max = list.length ? list[0].v.amount : 1;
    $('split').innerHTML = list.length ?
      '<p class="split-title">按调用方分账</p>' + list.map(function (x) {
        return '<div class="split-row"><span>' + esc(x.k) + '</span>' +
          '<span class="bar"><i style="width:' + Math.max(3, x.v.amount / max * 100) + '%"></i></span>' +
          '<b>' + money(x.v.amount) + '</b></div>';
      }).join('') : '';
  }

  function renderStatement() {
    var t = state.task, es = state.entries;
    if (!t.project) { $('statement').textContent = '保存账期并记录调用后，这里会自动生成对账单。'; return; }
    var s = sums();
    var L = [];
    L.push('AI 用量对账单');
    L.push('');
    L.push('项目：' + t.project);
    L.push('客户 / 团队：' + (t.client || '—'));
    L.push('结算周期：' + (t.period || '—'));
    L.push('币种：' + (t.currency === 'USD' ? 'USD' : 'CNY'));
    L.push('调用笔数：' + es.length + ' 笔');
    L.push('总 tokens：' + int(s.tin + s.tout) + '（输入 ' + int(s.tin) + ' / 输出 ' + int(s.tout) + '）');
    L.push('应付金额：' + money(s.amount));
    L.push('校验码：' + (es.length ? es[es.length - 1].hash.slice(0, 16) : '—'));
    L.push('');
    L.push('一、调用明细');
    if (!es.length) L.push('（暂无记录）');
    es.forEach(function (e, i) {
      L.push((i + 1) + '. ' + nowText(e.ts) + '  ' + e.model + ' / ' + (e.caller || '未标注') +
        '  ' + int(e.tin) + ' in + ' + int(e.tout) + ' out  ' + money(e.amount) +
        '  ' + (e.note || '（无备注）'));
    });
    L.push('');
    L.push('二、按调用方分账');
    var by = {};
    es.forEach(function (e) {
      var k = e.caller || '未标注';
      by[k] = by[k] || { a: 0, c: 0 }; by[k].a += e.amount; by[k].c++;
    });
    Object.keys(by).forEach(function (k) {
      L.push(k + '：' + money(by[k].a) + '（' + by[k].c + ' 笔）');
    });
    L.push('');
    L.push('三、说明');
    L.push('1. 本对账单由调用日志逐条生成，每条记录含前序哈希，链尾校验码见上。');
    L.push('2. 改动任何一条记录都会导致校验失败；核验方式见项目 README。');
    L.push('3. 单价由双方在账期中约定，本工具只保证用量记录未被改动，不判断单价是否合理。');
    $('statement').textContent = L.join('\n');
  }

  function renderChain() {
    var box = $('chain');
    if (!state.entries.length) { box.innerHTML = '<div class="muted small">暂无记录。</div>'; return; }
    box.innerHTML = state.entries.map(function (e, i) {
      return '<div class="chain-item"><span class="chain-dot"></span>' +
        '<span>#' + (i + 1) + '</span><span class="hash">' + esc(e.hash.slice(0, 12)) + '…</span>' +
        '<span>← ' + (i === 0 ? '起点' : '#' + i) + '</span></div>';
    }).join('');
  }

  function renderAll() {
    fillTask(); renderTimeline(); renderStats(); renderStatement();
    renderChain(); $('entryCount').textContent = state.entries.length + ' 笔';
    $('chainPill').className = 'pill'; $('chainPill').textContent = '未校验';
    $('verifyResult').className = 'verify-result'; $('verifyResult').textContent = '';
  }

  function updatePreview() {
    var tin = Number($('tin').value) || 0, tout = Number($('tout').value) || 0;
    var pin = Number($('pin').value) || 0, pout = Number($('pout').value) || 0;
    $('previewAmount').textContent = money(calAmount(tin, tout, pin, pout));
    $('previewTokens').textContent = int(tin + tout) + ' tokens';
  }

  /* ---------- 动作 ---------- */
  function saveTask() {
    state.task = {
      project: $('project').value.trim(),
      client: $('client').value.trim(),
      period: $('period').value.trim(),
      currency: $('currency').value
    };
    if (!state.task.project) state.task.project = '默认账期';
    if (!state.task.period) state.task.period = thisQuarter();
    save(); renderAll(); toast('账期已保存');
  }

  function addEntry() {
    var tin = Number($('tin').value) || 0, tout = Number($('tout').value) || 0;
    if (tin <= 0 && tout <= 0) { toast('输入/输出 tokens 至少填一个大于 0 的数', 'bad'); return; }
    var pin = Number($('pin').value) || 0, pout = Number($('pout').value) || 0;
    var prev = state.entries.length ? state.entries[state.entries.length - 1].hash : 'GENESIS';
    var e = {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts: Date.now(),
      model: $('model').value,
      caller: $('caller').value.trim() || '未标注',
      tin: Math.round(tin), tout: Math.round(tout),
      pin: pin, pout: pout,
      amount: calAmount(tin, tout, pin, pout),
      note: $('note').value.trim(),
      prevHash: prev
    };
    e.hash = hashOf(e, prev);
    state.entries.push(e); save(); renderAll();
    $('tin').value = ''; $('tout').value = ''; $('note').value = '';
    updatePreview();
    toast('已入账，哈希 #' + e.hash.slice(0, 8));
  }

  function verifyChain(entries) {
    var prev = 'GENESIS';
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.prevHash !== prev) return { ok: false, index: i, reason: '第 ' + (i + 1) + ' 条的前序哈希对不上' };
      if (hashOf(e, prev) !== e.hash) return { ok: false, index: i, reason: '第 ' + (i + 1) + ' 条内容被改动过' };
      prev = e.hash;
    }
    return { ok: true, count: entries.length };
  }

  function verify() {
    var box = $('verifyResult'), pill = $('chainPill');
    if (!state.entries.length) {
      box.className = 'verify-result bad'; box.textContent = '还没有记录可校验。';
      pill.className = 'pill pill-warn'; pill.textContent = '空账本'; return;
    }
    var r = verifyChain(state.entries);
    if (r.ok) {
      box.className = 'verify-result ok';
      box.textContent = '校验通过：' + r.count + ' 笔记录完整，链尾 ' + state.entries[r.count - 1].hash.slice(0, 16) + '…';
      pill.className = 'pill pill-green'; pill.textContent = '账本完整';
    } else {
      box.className = 'verify-result bad';
      box.textContent = '校验失败：' + r.reason + '。这笔可能被改过。';
      pill.className = 'pill pill-bad'; pill.textContent = '链已断';
    }
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  }

  function copyStatement() {
    var text = $('statement').textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('已复制'); } catch (e) { toast('复制失败，请手动选择', 'bad'); }
    ta.remove();
  }

  function exportJSON() {
    var data = { app: 'ProofMeter', version: 1, exportedAt: new Date().toISOString(), task: state.task, entries: state.entries };
    download('ProofMeter-对账数据-' + (state.task.project || '项目') + '.json', JSON.stringify(data, null, 2), 'application/json');
  }

  function exportCSV() {
    var rows = [['时间', '模型', '调用方', '输入tokens', '输出tokens', '输入单价', '输出单价', '金额', '备注', '哈希']];
    state.entries.forEach(function (e) {
      rows.push([new Date(e.ts).toLocaleString('zh-CN'), e.model, e.caller, e.tin, e.tout, e.pin, e.pout, e.amount, e.note, e.hash]);
    });
    var csv = '\ufeff' + rows.map(function (r) {
      return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    download('ProofMeter-账单明细.csv', csv, 'text/csv');
  }

  function importJSON(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(reader.result);
        if (!d.entries || !Array.isArray(d.entries)) throw new Error('bad');
        var r = verifyChain(d.entries);
        var box = $('verifyResult');
        if (r.ok) {
          box.className = 'verify-result ok';
          box.textContent = '导入校验通过：' + d.entries.length + ' 笔，项目《' + ((d.task && d.task.project) || '未命名') + '》。';
        } else {
          box.className = 'verify-result bad';
          box.textContent = '导入校验失败：' + r.reason;
        }
      } catch (e) { toast('文件解析失败，确认是 ProofMeter 导出的 JSON', 'bad'); }
    };
    reader.readAsText(file);
  }

  /* ---------- 演示 ---------- */
  function demo() {
    state.task = { project: '电商客服 Agent 结算', client: '某电商平台', period: '2026 Q4', currency: 'CNY' };
    state.entries = [];
    var base = Date.now() - 1000 * 60 * 60 * 30;
    var rows = [
      ['DeepSeek-V3', '客服 Agent', 1280000, 460000, '售前咨询批量回复（第三批）', 0],
      ['GPT-4o mini', '内容生成 Agent', 960000, 1520000, '商品详情页文案生成', 3600],
      ['Qwen-Max', '客服 Agent', 2400000, 380000, '售后工单摘要与分类', 7200],
      ['Claude Sonnet', '审核 Agent', 420000, 120000, '广告话术合规审核', 10800],
      ['DeepSeek-V3', '数据采集 Agent', 3200000, 400000, '', 14400]
    ];
    var prev = 'GENESIS';
    rows.forEach(function (r, i) {
      var prices = MODELS[r[0]] || [2, 8];
      var e = {
        id: 'demo' + i, ts: base + r[5] * 1000,
        model: r[0], caller: r[1], tin: r[2], tout: r[3],
        pin: prices[0], pout: prices[1],
        amount: calAmount(r[2], r[3], prices[0], prices[1]),
        note: r[4], prevHash: prev
      };
      e.hash = hashOf(e, prev); prev = e.hash;
      state.entries.push(e);
    });
    save(); renderAll(); updatePreview();
    toast('演示账本已载入，点“校验完整性”试试');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- 粘贴解析 ---------- */
  function parseUsage(text) {
    if (!text || !text.trim()) { toast('先粘贴一段 usage', 'bad'); return; }
    var num = function (x) { return Number(String(x).replace(/,/g, '')); };
    var pick = function (res) {
      for (var i = 0; i < res.length; i++) { var m = text.match(res[i]); if (m) return num(m[1]); }
      return null;
    };
    var tin = pick([/(?:prompt|input)_tokens["'\s]*[:=]\s*["']?([\d,]+)/i, /输入[^\d]{0,10}([\d,]+)\s*(?:个)?\s*tokens?/i]);
    var tout = pick([/(?:completion|output)_tokens["'\s]*[:=]\s*["']?([\d,]+)/i, /输出[^\d]{0,10}([\d,]+)\s*(?:个)?\s*tokens?/i]);
    var mm = text.match(/["']?model(?:_name)?["']?\s*[:=]\s*["']?([\w.\-]+)/i);
    if (tin === null && tout === null) { toast('没认出 tokens，手动填两个数也很快', 'bad'); return; }
    if (tin !== null) $('tin').value = tin;
    if (tout !== null) $('tout').value = tout;
    if (mm) {
      var name = mm[1].toLowerCase();
      if (name.indexOf('deepseek') >= 0) $('model').value = 'DeepSeek-V3';
      else if (name.indexOf('gpt-4o-mini') >= 0 || name.indexOf('4o-mini') >= 0) $('model').value = 'GPT-4o mini';
      else if (name.indexOf('qwen') >= 0) $('model').value = 'Qwen-Max';
      else if (name.indexOf('claude') >= 0) $('model').value = 'Claude Sonnet';
      var p = MODELS[$('model').value];
      if (p) { $('pin').value = p[0]; $('pout').value = p[1]; }
    }
    updatePreview();
    toast('已识别：输入 ' + (tin === null ? '—' : int(tin)) + ' / 输出 ' + (tout === null ? '—' : int(tout)));
  }

  /* ---------- 绑定 ---------- */
  load();
  if (!state.task.project) state.task.project = '默认账期';
  if (!state.task.period) state.task.period = thisQuarter();
  renderAll(); updatePreview();
  $('saveTaskBtn').addEventListener('click', saveTask);
  $('addEntryBtn').addEventListener('click', addEntry);
  $('verifyBtn').addEventListener('click', verify);
  $('copyBtn').addEventListener('click', copyStatement);
  $('downloadBtn').addEventListener('click', function () {
    download('AI用量对账单-' + (state.task.project || '项目') + '.md', $('statement').textContent);
  });
  $('exportBtn').addEventListener('click', exportJSON);
  $('csvBtn').addEventListener('click', exportCSV);
  $('demoBtn').addEventListener('click', demo);
  $('parseBtn').addEventListener('click', function () { parseUsage($('pasteBox').value); });
  $('pasteBox').addEventListener('paste', function () {
    var el = this; setTimeout(function () { parseUsage(el.value); }, 60);
  });
  ['tin', 'tout'].forEach(function (id) {
    $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addEntry(); } });
  });
  $('resetBtn').addEventListener('click', function () {
    if (!confirm('清空本机的账期和全部记录？此操作不可恢复。')) return;
    state = { task: defaultTask(), entries: [] };
    save(); renderAll(); updatePreview(); toast('已清空');
  });
  $('model').addEventListener('change', function () {
    var p = MODELS[this.value];
    if (p) { $('pin').value = p[0]; $('pout').value = p[1]; updatePreview(); }
  });
  ['tin', 'tout', 'pin', 'pout', 'currency'].forEach(function (id) {
    $(id).addEventListener('input', updatePreview);
  });
  ['project', 'client', 'period', 'currency'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      state.task.project = $('project').value.trim();
      state.task.client = $('client').value.trim();
      state.task.period = $('period').value.trim();
      state.task.currency = $('currency').value;
      save(); renderStatement(); renderStats();
    });
  });
})();
