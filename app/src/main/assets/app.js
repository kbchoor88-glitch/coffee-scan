(function () {
  const E = window.Engine;
  const $ = s => document.querySelector(s);
  const A = window.Android || null;
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('ما قدرت أحفظ'); } },
  };
  const DEFAULT_MODEL = { claude: 'claude-sonnet-5-5', gemini: 'gemini-flash-latest', none: '' };
  const HOT_CUPS = [150, 200, 250, 300, 350];
  const ICED_CUPS = [150, 200, 250, 300, 350, 400];

  const state = {
    view: 'home', stack: [], bean: blankBean(), thumb: '', ocr: '', ai: null,
    mode: 'hot', cup: 250, strength: 'normal', recipe: null, editingId: null, adj: {},
  };
  function blankBean() { return { name: '', roaster: '', origin: '', region: '', process: '', variety: '', altitude: '', roast: '', notes: [] }; }

  // ---------- navigation ----------
  function show(v, push = true) {
    if (push && state.view !== v) state.stack.push(state.view);
    state.view = v;
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('active', s.id === v));
    $('#btnBack').hidden = v === 'home';
    $('#btnSettings').hidden = v === 'settings';
    window.scrollTo(0, 0);
    if (v === 'home') { renderSaved(); window.Ready && window.Ready.renderHome(); }
  }
  window.onBack = function () {
    if (!$('#loading').hidden) return true;
    if (state.view === 'home') return false;
    show(state.stack.pop() || 'home', false);
    return true;
  };
  $('#btnBack').onclick = () => window.onBack();
  $('#btnSettings').onclick = () => { loadSettings(); show('settings'); };

  // ---------- helpers ----------
  let toastT;
  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2200);
  }
  window.__toast = toast;
  function loading(on, text) { $('#loading').hidden = !on; if (text) $('#loadingText').textContent = text; }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const noteAr = n => E.NOTES[n] ? `${E.NOTES[n]}` : n;

  // origin select
  (function fillOrigins() {
    const sel = $('#f_origin');
    sel.innerHTML = '<option value="">غير معروف</option>' + E.ORIGINS.map(o => `<option value="${o[0]}">${o[1]} · ${o[0]}</option>`).join('');
  })();

  // ---------- capture ----------
  $('#btnCamera').onclick = () => { if (A) A.takePhoto(); else demoImage(); };
  $('#btnGallery').onclick = () => { if (A) A.pickPhoto(); else demoImage(); };
  $('#btnManual').onclick = () => {
    state.bean = blankBean(); state.thumb = ''; state.ocr = ''; state.ai = null; state.editingId = null;
    fillBean(); $('#beanStatus').innerHTML = 'دخّل المعلومات من الكيس، وكل ما زادت المعلومات زادت دقة الوصفة.';
    show('bean');
  };

  window.onImageProcessing = () => loading(true, 'جاري قراءة الكيس…');
  window.onImageCancelled = () => loading(false);
  window.onImageError = msg => { loading(false); toast(msg || 'صار خطأ'); };
  window.onImage = function (res) {
    if (window.App.onImageHook && window.App.onImageHook(res)) return;
    state.thumb = res.thumb || ''; state.ocr = res.ocr || ''; state.ai = null; state.editingId = null;
    state.bean = E.parseBag(state.ocr);
    const s = settings();
    if (s.provider !== 'none' && s.key && A && A.hasImage()) {
      loading(true, 'الذكاء الاصطناعي يحلل الكيس…');
      A.aiAnalyze(s.provider, s.key, s.model || DEFAULT_MODEL[s.provider], E.AI_PROMPT);
    } else {
      loading(false); afterRead(false);
    }
  };
  window.onAiResult = function (r) {
    loading(false);
    let text = '';
    if (r.ok) {
      try {
        const j = JSON.parse(r.body);
        text = j.content ? j.content.map(c => c.text || '').join('') : (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
      } catch (e) { }
    }
    const ai = E.parseAiJson(text);
    if (ai) {
      // AI wins; keep local values for anything AI left blank
      const b = state.bean;
      for (const k of Object.keys(b)) {
        if (k === 'notes') { if (ai.notes.length) b.notes = ai.notes; }
        else if (ai[k]) b[k] = ai[k];
      }
      state.ai = ai;
      afterRead(true);
    } else {
      let why = 'ما قدر الذكاء الاصطناعي يقرا الكيس';
      if (r.status === 401 || r.status === 403) why = 'مفتاح API غلط أو منتهي';
      else if (r.status === 404) why = 'اسم الموديل غلط — عدّله من الإعدادات';
      else if (r.status === 429) why = 'وصلت حد الاستخدام للمفتاح';
      else if (r.status === 0) why = 'ما في إنترنت';
      toast(why + ' — استخدمت القراءة المحلية');
      afterRead(false);
    }
  };

  function afterRead(usedAi) {
    fillBean();
    const b = state.bean;
    const found = ['origin', 'process', 'roast'].filter(k => b[k]).length + (b.notes.length ? 1 : 0);
    let msg;
    if (!state.ocr && !usedAi) msg = 'ما قدرت أقرا نص واضح. صوّر الكيس من قريب وبإضاءة زينة، أو دخّل المعلومات تحت.';
    else if (found >= 3) msg = `<b>تمام!</b> قريت معلومات الكيس${usedAi ? ' بالذكاء الاصطناعي' : ''}. تأكد منها وبعدين اطلع الوصفة.`;
    else msg = `قريت بعض المعلومات${usedAi ? '' : ' (القراءة المحلية تقرا الإنجليزي بس)'}. كمّل الناقص تحت — أهم شي <b>التحميص</b> و<b>المعالجة</b>.`;
    $('#beanStatus').innerHTML = msg;
    show('bean');
  }

  // ---------- bean form ----------
  const F = ['name', 'roaster', 'origin', 'region', 'process', 'variety', 'altitude', 'roast'];
  function fillBean() {
    const b = state.bean;
    F.forEach(k => { const el = $('#f_' + k); el.value = b[k] || ''; if (el.tagName === 'SELECT' && el.value !== (b[k] || '')) { // unknown origin
      if (k === 'origin' && b[k]) { el.insertAdjacentHTML('beforeend', `<option value="${esc(b[k])}">${esc(b[k])}</option>`); el.value = b[k]; } } });
    $('#f_notes').value = b.notes.join(', ');
    renderChips();
    $('#beanThumb').src = state.thumb || '';
    $('#ocrText').textContent = state.ocr || '—';
    $('.ocr').hidden = !state.ocr;
    const sum = state.ai && state.ai.summary;
    $('#aiSummary').hidden = !sum; $('#aiSummary').textContent = sum ? '☕ ' + sum : '';
    const rec = state.ai && state.ai.recommended;
    $('#bagRecipe').hidden = !rec; $('#bagRecipe').textContent = rec ? 'وصفة المحمصة على الكيس: ' + rec : '';
  }
  function readBean() {
    const b = state.bean;
    F.forEach(k => b[k] = $('#f_' + k).value.trim());
    b.notes = $('#f_notes').value.split(/[,،\n]/).map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 8);
  }
  function renderChips() {
    const notes = $('#f_notes').value.split(/[,،\n]/).map(s => s.trim().toLowerCase()).filter(Boolean);
    $('#notesChips').innerHTML = notes.map(n => `<span class="chip">${esc(noteAr(n))}</span>`).join('');
  }
  $('#f_notes').oninput = renderChips;

  $('#btnToRecipe').onclick = () => {
    readBean();
    if (!state.bean.roast) toast('ما حددت التحميص — بفترض فاتح-وسط');
    if (!state.editingId) { $('#recipeName').value = defaultName(); state.adj = {}; }
    renderCups(); renderRecipe(); show('recipe');
  };
  function defaultName() {
    const b = state.bean;
    const o = b.origin ? (E.ar.origin[b.origin] || b.origin) : '';
    return [b.name && b.name.length < 30 ? b.name : '', !b.name ? o : ''].filter(Boolean).join(' ') || 'وصفتي';
  }

  // ---------- recipe ----------
  function seg(id, key, after) {
    $(id).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      state[key] = b.dataset.v;
      $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      after && after();
    });
  }
  function setSeg(id, v) { $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); }
  seg('#segMode', 'mode', () => { state.cup = state.mode === 'iced' ? 300 : 250; delete state.adj.dose; delete state.adj.ratio; delete state.adj.pours; renderCups(); renderRecipe(); });
  seg('#segStrength', 'strength', () => { delete state.adj.ratio; renderRecipe(); });

  function renderCups() {
    const cups = state.mode === 'iced' ? ICED_CUPS : HOT_CUPS;
    if (!cups.includes(state.cup)) state.cup = cups[1];
    $('#cupChips').innerHTML = cups.map(c => `<span class="chip ${c === state.cup ? 'on' : ''}" data-c="${c}">${c} مل</span>`).join('');
  }
  $('#cupChips').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    state.cup = +c.dataset.c; delete state.adj.dose; renderCups(); renderRecipe();
  });

  function renderRecipe() {
    const r = state.recipe = E.buildRecipe(state.bean, { mode: state.mode, cup: state.cup, strength: state.strength, ...state.adj });
    $('#amounts').innerHTML = `
      <div class="amt"><div class="v">${r.dose}</div><div class="u">غرام</div><div class="l">☕ قهوة</div></div>
      <div class="amt"><div class="v">${r.water}</div><div class="u">مل</div><div class="l">💧 ماي حار</div></div>
      <div class="amt ice ${r.ice ? '' : 'off'}"><div class="v">${r.ice || 0}</div><div class="u">غرام</div><div class="l">🧊 ثلج</div></div>`;
    const ch = k => state.adj[k] != null && state.adj[k] !== 0;
    const items = [
      ['dose', '☕ القهوة (غ)', r.dose],
      ['ratio', 'النسبة', '1:' + r.ratio],
      ['grind', 'الطحنة (1-80)', r.grind],
      ['temp', 'الحرارة °C', r.temp + '°'],
      ['pours', 'صبات بعد التفتيح', r.nPours],
    ];
    if (r.mode === 'iced') items.splice(2, 0, ['ice', '🧊 الثلج', r.icePct + '%']);
    const keyOf = { dose: 'dose', ratio: 'ratio', grind: 'grindAdj', temp: 'tempAdj', pours: 'pours', ice: 'icePct' };
    $('#steppers').innerHTML = items.map(([k, l, v]) => `<div class="stp ${ch(keyOf[k]) ? 'changed' : ''}"><div class="l">${l}</div>
      <div class="ctl"><button data-k="${k}" data-d="1">+</button><div class="v">${v}</div><button data-k="${k}" data-d="-1">−</button></div></div>`).join('');
    $('#pours').innerHTML = r.pours.map((p, i) => `
      <div class="pour"><div class="i">${i + 1}</div>
        <div><div>${p.label}</div><div class="d">${E.PATTERN_AR[p.pattern]} · ${p.temp}° · ${p.flow} مل/ث${p.pause ? ` · انتظار ${p.pause} ث` : ''}</div></div>
        <div class="vol">${p.vol}<small> مل</small></div></div>`).join('');
    const mm = Math.floor(r.estTime / 60), ss = String(r.estTime % 60).padStart(2, '0');
    $('#est').textContent = `الكوب تقريباً ${r.mode === 'iced' ? r.beverage + ' مل (مع الثلج)' : r.beverage + ' مل'} · الوقت تقريباً ${mm}:${ss}`;
    $('#tips').innerHTML = r.tips.map(t => `<div>• ${esc(t)}</div>`).join('');
  }

  $('#steppers').addEventListener('click', e => {
    const btn = e.target.closest('button[data-k]'); if (!btn) return;
    const d = +btn.dataset.d, r = state.recipe, A2 = state.adj;
    switch (btn.dataset.k) {
      case 'dose': A2.dose = Math.min(25, Math.max(8, r.dose + d * 0.5)); break;
      case 'ratio': A2.ratio = Math.min(20, Math.max(10, r.ratio + d * 0.5)); break;
      case 'grind': A2.grindAdj = (A2.grindAdj || 0) + d; break;
      case 'temp': A2.tempAdj = (A2.tempAdj || 0) + d; break;
      case 'pours': A2.pours = Math.min(5, Math.max(1, r.nPours + d)); break;
      case 'ice': A2.icePct = Math.min(60, Math.max(20, r.icePct + d * 5)); break;
    }
    renderRecipe();
  });
  $('#btnReset').onclick = () => { state.adj = {}; renderRecipe(); toast('رجعت الأرقام الأصلية'); };

  const text = () => E.recipeText(state.bean, state.recipe, $('#recipeName').value.trim());
  $('#btnCopy').onclick = () => { if (A) A.copyText(text()); else { navigator.clipboard?.writeText(text()); toast('انسخت ✓'); } };
  $('#btnShare').onclick = () => { if (A) A.shareText(text()); else toast('المشاركة بالجوال بس'); };
  $('#btnXbloom').onclick = () => {
    if (A) { A.copyText(text()); const r = A.openXbloom(); if (r === 'store') toast('ما لقيت تطبيق xBloom — فتحت المتجر'); }
    else toast('يفتح تطبيق xBloom بالجوال');
  };

  // ---------- saving ----------
  $('#btnSave').onclick = () => {
    const list = LS.get('recipes', []);
    const item = {
      id: state.editingId || Date.now(), date: new Date().toISOString(),
      name: $('#recipeName').value.trim() || defaultName(),
      bean: { ...state.bean, notes: [...state.bean.notes] }, thumb: state.thumb, ocr: state.ocr.slice(0, 2000),
      ai: state.ai, mode: state.mode, cup: state.cup, strength: state.strength, adj: { ...state.adj }, recipe: state.recipe,
    };
    const i = list.findIndex(x => x.id === item.id);
    if (i >= 0) { item.xbId = list[i].xbId; list[i] = item; } else list.unshift(item);
    LS.set('recipes', list);
    state.editingId = item.id;
    toast('انحفظت الوصفة ✓');
  };

  function renderSaved() {
    const list = LS.get('recipes', []);
    if (!list.length) { $('#savedList').innerHTML = '<div class="empty"><img src="relax.jpg" alt="">ما في وصفات محفوظة للحين</div>'; return; }
    $('#savedList').innerHTML = list.map(x => {
      const r = x.recipe || {};
      const o = x.bean.origin ? (E.ar.origin[x.bean.origin] || x.bean.origin) : '';
      return `<div class="item" data-id="${x.id}">
        ${x.thumb ? `<img src="${x.thumb}" alt="">` : '<div class="ph">☕</div>'}
        <div class="t"><div class="n">${esc(x.name)}<span class="tag ${x.mode}">${x.mode === 'iced' ? 'بارد' : 'حار'}</span>${x.xbId ? '<span class="tag hot" style="background:rgba(212,163,95,.18);color:var(--gold2)">☁️ xBloom</span>' : ''}</div>
        <div class="m">${[o, r.dose && r.dose + 'g', r.grind && 'طحنة ' + r.grind, r.temp && r.temp + '°'].filter(Boolean).join(' · ')}</div></div>
        <button class="del" data-del="${x.id}" aria-label="حذف">✕</button></div>`;
    }).join('');
  }
  $('#savedList').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      if (!confirm('تبي تحذف الوصفة؟')) return;
      LS.set('recipes', LS.get('recipes', []).filter(x => String(x.id) !== del.dataset.del)); renderSaved(); return;
    }
    const it = e.target.closest('.item'); if (!it) return;
    const x = LS.get('recipes', []).find(y => String(y.id) === it.dataset.id); if (!x) return;
    if (x.fixed) { window.Ready.openLocal(x); return; }
    state.bean = { ...blankBean(), ...x.bean }; state.thumb = x.thumb || ''; state.ocr = x.ocr || ''; state.ai = x.ai || null;
    state.mode = x.mode; state.cup = x.cup; state.strength = x.strength || 'normal'; state.adj = { ...(x.adj || {}) }; state.editingId = x.id;
    setSeg('#segMode', state.mode); setSeg('#segStrength', state.strength);
    $('#recipeName').value = x.name;
    fillBean(); $('#beanStatus').innerHTML = 'وصفة محفوظة — تقدر تعدّل وتحفظ من جديد.';
    renderCups(); renderRecipe(); show('recipe');
  });

  // ---------- xBloom account ----------
  function xbStatus() { try { return A ? JSON.parse(A.xbStatus()) : { signedIn: false }; } catch (e) { return { signedIn: false }; } }
  function renderXb() {
    const st = xbStatus();
    $('#xbState').textContent = st.signedIn ? '✓ ' + st.email : 'غير مسجّل';
    $('#xbLoginForm').hidden = st.signedIn; $('#btnXbLogout').hidden = !st.signedIn;
  }
  $('#btnXbLogin').onclick = () => {
    const e = $('#xb_email').value.trim(), p = $('#xb_pass').value;
    if (!e || !p) { toast('حط الإيميل والباسوورد'); return; }
    if (!A) { toast('يشتغل بالجوال بس'); return; }
    loading(true, 'جاري تسجيل الدخول…'); A.xbLogin(e, p);
  };
  window.onXbLogin = r => {
    loading(false); $('#xb_pass').value = '';
    if (r.ok) {
      toast('تم تسجيل الدخول ✓'); renderXb();
      if (pendingXbSave) { const f = pendingXbSave; pendingXbSave = false; if (typeof f === 'function') f(); else { show('recipe'); doXbSave(); } }
    }
    else toast(r.err || 'ما قدرت أسجّل دخول');
  };
  $('#btnXbLogout').onclick = () => { if (A) A.xbLogout(); renderXb(); toast('طلعت من الحساب'); };

  let pendingXbSave = false;
  function doXbSave() {
    $('#btnSave').click(); // keep a local copy too, and get its id
    const item = LS.get('recipes', []).find(x => x.id === state.editingId);
    const payload = E.xbloomPayload($('#recipeName').value || defaultName(), state.recipe, item && item.xbId);
    loading(true, 'أرسل الوصفة لحساب xBloom…');
    A.xbSave(JSON.stringify(payload), String(state.editingId));
  }
  $('#btnXbSave').onclick = () => {
    if (!A) { toast('يشتغل بالجوال بس'); return; }
    if (!xbStatus().signedIn) { pendingXbSave = true; loadSettings(); show('settings'); toast('سجّل دخول حساب xBloom أول'); return; }
    doXbSave();
  };
  window.onXbSaved = r => {
    loading(false);
    if (!r.ok) {
      const e = r.err || '';
      let msg = 'ما انحفظت في xBloom';
      if (/إنترنت|network|resolve|timeout|Unable/i.test(e)) msg = 'ما في إنترنت — جرّب مرة ثانية';
      else if (/password|غلط|الإيميل/i.test(e)) msg = 'الإيميل أو الباسوورد غلط — سجّل دخول من جديد من الإعدادات';
      else if (e) msg += ':\n' + e;
      if (confirm(msg + '\n\nتبي تنسخ تفاصيل المشكلة عشان ترسلها لصاحب التطبيق؟')) A.copyText(r.debug || e);
      return;
    }
    if (String(r.localId).startsWith('ready:')) {
      const m = LS.get('readyXb', {}); if (r.tableId) { m[r.localId.slice(6)] = r.tableId; LS.set('readyXb', m); }
    } else {
      const list = LS.get('recipes', []);
      const it = list.find(x => String(x.id) === r.localId);
      if (it && r.tableId) { it.xbId = r.tableId; LS.set('recipes', list); }
    }
    toast('انحفظت في حساب xBloom ✓');
  };

  // ---------- settings ----------
  function settings() { return LS.get('settings', { provider: 'none', key: '', model: '' }); }
  function loadSettings() {
    const s = settings();
    $('#s_provider').value = s.provider; $('#s_key').value = s.key; $('#s_model').value = s.model || DEFAULT_MODEL[s.provider];
    renderXb();
  }
  $('#s_provider').onchange = () => { $('#s_model').value = DEFAULT_MODEL[$('#s_provider').value]; };
  $('#btnSaveSettings').onclick = () => {
    const s = { provider: $('#s_provider').value, key: $('#s_key').value.trim(), model: $('#s_model').value.trim() };
    if (s.provider !== 'none' && !s.key) { toast('حط مفتاح API'); return; }
    LS.set('settings', s); toast('انحفظ ✓'); window.onBack();
  };
  $('#btnExport').onclick = () => {
    const data = JSON.stringify(LS.get('recipes', []).map(x => ({ ...x, thumb: '' })));
    if (A) A.shareText(data); else navigator.clipboard?.writeText(data);
  };
  $('#btnImport').onclick = () => {
    const box = $('#importBox'); box.hidden = !box.hidden;
    if (!box.hidden) $('#importText').focus();
  };
  $('#btnImportSave').onclick = () => {
    const t = $('#importText').value;
    if (!t.trim()) { toast('الصق النص أول'); return; }
    try {
      // Chat apps can add text around the message, so read only the list itself.
      const arr = JSON.parse(t.slice(Math.max(0, t.search(/\[\s*[{\]]/)), t.lastIndexOf(']') + 1)); if (!Array.isArray(arr)) throw 0;
      const list = LS.get('recipes', []); const ids = new Set(list.map(x => x.id));
      let n = 0;
      arr.forEach(x => { if (x && x.bean && x.recipe && !ids.has(x.id)) { ids.add(x.id); list.push(x); n++; } });
      LS.set('recipes', list); renderSaved();
      $('#importText').value = ''; $('#importBox').hidden = true;
      toast(n ? `تم استيراد ${n} وصفة ✓` : 'ما في وصفات يديدة بالنص');
    } catch (e) { toast('النص ناقص أو غلط، انسخه كامل'); }
  };

  // ---------- browser demo (no Android bridge) ----------
  function demoImage() {
    window.onImageProcessing();
    setTimeout(() => window.onImage({ thumb: '', ocr: 'ONYX COFFEE LAB\nEthiopia Guji Hambela\nNatural Process\nHeirloom 74110\n2000-2200 MASL\nLight Roast\nBlueberry · Jasmine · Milk Chocolate' }), 400);
  }

  window.App = {
    state, show, toast, loading, LS, esc, A, E, $, xbStatus, renderSaved,
    requireXbLogin(after) { pendingXbSave = after; loadSettings(); show('settings'); toast('سجّل دخول حساب xBloom أول'); },
    onImageHook: null,
  };
  window.Ready && window.Ready.init();
  show('home', false);
  window.onUpdate = u => { state.updateUrl = u.url; $('#updateBar').hidden = false; };
  $('#btnUpdate').onclick = () => { if (A && state.updateUrl) A.openUrl(state.updateUrl); };
  if (A) { try { $('#appVer').textContent = A.appVersion(); } catch (e) {} setTimeout(() => { try { A.checkUpdate(); } catch (e) {} }, 1500); }
  setTimeout(() => { const sp = $('#splash'); sp.classList.add('out'); setTimeout(() => sp.remove(), 600); }, 1400);
})();
