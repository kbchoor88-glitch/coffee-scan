// "وصفات جاهزة" — curated recipes everyone sees; only the admin (with a GitHub token) can publish.
// Storage: docs/recipes/index.json + docs/recipes/img/<id>.jpg in the GitHub repo, served by GitHub Pages.
(function () {
  const OWNER = 'kbchoor88-glitch', REPO = 'coffee-scan', BRANCH = 'main';
  const BASE = `https://${OWNER}.github.io/${REPO}/recipes/`;
  const INDEX_PATH = 'docs/recipes/index.json';
  let App, $, E, A, LS, esc, toast, loading;
  let list = [];          // loaded ready recipes
  let current = null;     // recipe open in the detail view
  let filter = 'all';
  let pub = { img: '', b64: '' };

  // ---------- helpers ----------
  const isAdmin = () => !!LS.get('ghToken', '');
  const modeOf = r => r.mode || (r.recipe && r.recipe.mode) || '';
  const imgUrl = r => r.preview || (r.image ? (/^https?:|^data:/.test(r.image) ? r.image : BASE + r.image) : '');
  const arOrigin = o => (o && (E.ar.origin[o] || o)) || '';
  const normAr = s => String(s || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ـ/g, '');
  function haystack(r) {
    const b = r.bean || {};
    return normAr([r.name, r.roaster, r.note, r.link ? 'xbloom' : '', b.origin, arOrigin(b.origin), b.region, b.variety,
      b.process, b.process && E.ar.process[b.process], b.roast, b.roast && E.ar.roast[b.roast],
      (b.notes || []).join(' '), (b.notes || []).map(n => E.NOTES[n] || '').join(' '),
      modeOf(r) === 'iced' ? 'بارد iced ثلج' : modeOf(r) === 'hot' ? 'حار hot' : ''].join(' '));
  }
  const utf8b64 = str => { const u = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const b64utf8 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));

  // ---------- load ----------
  async function load() {
    try {
      const r = await fetch(BASE + 'index.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      list = Array.isArray(j.recipes) ? j.recipes : [];
      LS.set('readyCache', list);
    } catch (e) {
      list = LS.get('readyCache', []);
    }
    renderHome(); if (App.state.view === 'ready') renderGrid();
  }

  // ---------- cards ----------
  function card(r) {
    const b = r.bean || {}, rc = { ...(r.recipe || {}), mode: modeOf(r) };
    const im = imgUrl(r);
    const meta = [arOrigin(b.origin), b.roast && E.ar.roast[b.roast], rc.dose && rc.dose + 'g'].filter(Boolean).join(' · ') || r.roaster || '';
    return `<div class="rc" data-rid="${esc(r.id)}">
      <div class="im">${im ? `<img src="${esc(im)}" loading="lazy" alt="" onerror="this.replaceWith(document.createTextNode('☕'))">` : '☕'}</div>
      <span class="badge">${rc.mode === 'iced' ? '🧊' : rc.mode === 'hot' ? '🔥' : '☕'}</span>
      <div class="tx"><div class="n">${esc(r.name)}</div><div class="m">${esc(meta || r.roaster || '')}</div></div></div>`;
  }
  function renderHome() {
    const el = $('#readyStrip'); if (!el) return;
    const items = list.slice(0, 8);
    el.innerHTML = items.length ? items.map(card).join('') : `<div class="empty">${isAdmin() ? 'ما في وصفات جاهزة للحين — انشر أول وصفة من صفحة أي وصفة 📢' : 'الوصفات الجاهزة بتنزل هني قريب ☕'}</div>`;
    $('#btnReadyAll').hidden = !list.length;
    $('#readyCount').hidden = !list.length; $('#readyCount').textContent = list.length;
  }
  function renderGrid() {
    const q = normAr($('#readySearch').value.trim());
    const words = q.split(/\s+/).filter(Boolean);
    const items = list.filter(r => (filter === 'all' || modeOf(r) === filter) &&
      (!words.length || (h => words.every(w => h.includes(w)))(haystack(r))));
    $('#readyGrid').innerHTML = items.length ? items.map(card).join('') :
      `<div class="empty">${list.length ? 'ما لقيت شي بهالبحث' : 'ما في وصفات جاهزة للحين'}</div>`;
  }

  // ---------- detail ----------
  function detailHtml(r) {
    const b = r.bean || {}, rc = r.recipe;
    if (!rc) {
      const im0 = imgUrl(r);
      const chips0 = [arOrigin(b.origin), b.process && E.ar.process[b.process], b.roast && 'تحميص ' + E.ar.roast[b.roast]]
        .filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('');
      return `${im0 ? `<img class="rd-hero" src="${esc(im0)}" alt="">` : ''}
        <div class="rd-title">${esc(r.name)}${modeOf(r) ? ` <span class="tag ${modeOf(r)}">${modeOf(r) === 'iced' ? 'بارد' : 'حار'}</span>` : ''}</div><div class="rd-sub">${esc(r.roaster || '')}</div>
        ${chips0 ? `<div class="chips" style="margin-bottom:12px">${chips0}</div>` : ''}
        ${r.note ? `<div class="rd-note">💬 ${esc(r.note)}</div>` : ''}
        <p class="fine">اضغط الزر وتنفتح الوصفة في تطبيق xBloom، ومنه احفظها عندك.</p>`;
    }
    const im = imgUrl(r);
    const chips = [arOrigin(b.origin), b.region, b.process && E.ar.process[b.process], b.roast && 'تحميص ' + E.ar.roast[b.roast], b.variety]
      .filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('');
    const notes = (b.notes || []).map(n => `<span class="chip">${esc(E.NOTES[n] || n)}</span>`).join('');
    const mm = Math.floor((rc.estTime || 0) / 60), ss = String((rc.estTime || 0) % 60).padStart(2, '0');
    return `
      ${im ? `<img class="rd-hero" src="${esc(im)}" alt="">` : ''}
      <div class="rd-title">${esc(r.name)} <span class="tag ${rc.mode}">${rc.mode === 'iced' ? 'بارد' : 'حار'}</span></div>
      <div class="rd-sub">${esc(r.roaster || '')}</div>
      ${chips ? `<div class="chips" style="margin-bottom:8px">${chips}</div>` : ''}
      ${notes ? `<div class="chips" style="margin-bottom:12px">${notes}</div>` : ''}
      ${r.note ? `<div class="rd-note">💬 ${esc(r.note)}</div>` : ''}
      <div class="amounts">
        <div class="amt"><div class="v">${rc.dose}</div><div class="u">غرام</div><div class="l">☕ قهوة</div></div>
        <div class="amt"><div class="v">${rc.water}</div><div class="u">مل</div><div class="l">💧 ماي حار</div></div>
        <div class="amt ice ${rc.ice ? '' : 'off'}"><div class="v">${rc.ice || 0}</div><div class="u">غرام</div><div class="l">🧊 ثلج</div></div>
      </div>
      <div class="card">
        <div class="card-h">إعدادات xBloom</div>
        <div class="params">${[['الطحنة', rc.grind], ['الحرارة', rc.temp + '°'], ['النسبة', '1:' + (rc.mode === 'hot' ? rc.xbRatio || rc.ratio : rc.ratio)],
          ['الجرعة', rc.dose + 'g'], ['سرعة الطاحونة', rc.rpm || 90], ['الصبات', rc.pours.length]]
          .map(([l, v]) => `<div class="param"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
        <div class="card-h mt">الصبات (Pours)</div>
        ${rc.pours.map((p, i) => `<div class="pour"><div class="i">${i + 1}</div>
          <div><div>${esc(p.label || (i ? 'صبة ' + (i + 1) : 'تفتيح (Bloom)'))}</div><div class="d">${E.PATTERN_AR[p.pattern]} · ${p.temp}° · ${p.flow} مل/ث${p.pause ? ` · انتظار ${p.pause} ث` : ''}</div></div>
          <div class="vol">${p.vol}<small> مل</small></div></div>`).join('')}
        ${rc.estTime ? `<div class="est">الوقت تقريباً ${mm}:${ss}</div>` : ''}
      </div>
      ${rc.ice ? `<div class="tips"><div>• حط ${rc.ice} غ ثلج بالسيرفر أو الكوب قبل لا تبدأ.</div></div>` : ''}`;
  }
  function open(r, fromLocal) {
    current = r;
    $('#rdBody').innerHTML = detailHtml(r);
    $('#rdDelete').hidden = !(isAdmin() && !fromLocal);
    $('#rdEdit').hidden = !(isAdmin() && !fromLocal);
    $('#rdOpenLink').hidden = !r.link;
    $('#rdXbSave').hidden = !r.recipe;
    $('#rdSaveLocal').closest('.row2').hidden = !r.recipe;
    $('#rdCopy').closest('.row2').hidden = !r.recipe && !r.link;
    App.show('readyDetail');
  }
  const text = r => (r.recipe ? E.recipeText(r.bean || {}, r.recipe, r.name) : '☕ ' + r.name) + (r.note ? '\n💬 ' + r.note : '') + (r.link ? '\n' + r.link : '');
  const openLink = r => { if (r && r.link && A) A.openUrl(r.link); };

  function saveToXbloom() {
    const r = current; if (!r) return;
    if (!A) { toast('يشتغل بالجوال بس'); return; }
    if (!App.xbStatus().signedIn) { App.requireXbLogin(() => { App.show('readyDetail'); saveToXbloom(); }); return; }
    const prev = LS.get('readyXb', {})[r.id];
    const payload = E.xbloomPayload(r.name, r.recipe, prev);
    loading(true, 'أرسل الوصفة لحساب xBloom…');
    A.xbSave(JSON.stringify(payload), 'ready:' + r.id);
  }
  function saveLocal() {
    const r = current; if (!r) return;
    const recipes = LS.get('recipes', []);
    if (recipes.some(x => x.fixed && x.readyId === r.id)) { toast('محفوظة عندك من قبل ✓'); return; }
    recipes.unshift({ id: Date.now(), date: new Date().toISOString(), name: r.name, bean: r.bean || {}, thumb: imgUrl(r),
      mode: r.recipe.mode, recipe: r.recipe, fixed: true, readyId: r.id, roaster: r.roaster, note: r.note, image: r.image, link: r.link });
    LS.set('recipes', recipes);
    toast('انحفظت في وصفاتك ✓');
  }

  // ---------- admin: GitHub ----------
  async function gh(path, opts = {}) {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}${path}`, {
      ...opts, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + LS.get('ghToken', ''), Accept: 'application/vnd.github+json', ...(opts.headers || {}) },
    });
    const t = await r.text();
    if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}`), { status: r.status, body: t });
    return t ? JSON.parse(t) : null;
  }
  async function getFile(path) {
    try { return await gh(`/contents/${path}?ref=${BRANCH}`); } catch (e) { if (e.status === 404) return null; throw e; }
  }
  const putFile = (path, b64, message, sha) =>
    gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: b64, branch: BRANCH, ...(sha ? { sha } : {}) }) });
  async function readIndex() {
    const f = await getFile(INDEX_PATH);
    if (!f) return { sha: null, data: { recipes: [] } };
    return { sha: f.sha, data: JSON.parse(b64utf8(f.content)) };
  }
  async function writeIndex(mutate, message) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { sha, data } = await readIndex();
      data.recipes = mutate(Array.isArray(data.recipes) ? data.recipes : []);
      data.updated = new Date().toISOString();
      try { await putFile(INDEX_PATH, utf8b64(JSON.stringify(data, null, 1)), message, sha); return data.recipes; }
      catch (e) { if (e.status !== 409 && e.status !== 422) throw e; }  // someone else changed it — read again
    }
    throw new Error('ما قدرت أحدّث القائمة');
  }
  const ghError = e => e.status === 401 ? 'مفتاح GitHub غلط أو منتهي' : e.status === 403 || e.status === 404 ? 'المفتاح ما عنده صلاحية الكتابة على coffee-scan' : (e.message || 'صار خطأ');

  async function verifyToken(tok) {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}`, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } });
    if (r.status === 401) throw new Error('المفتاح غلط');
    if (!r.ok) throw new Error('المفتاح ما يوصل لمستودع coffee-scan');
    const j = await r.json();
    if (!(j.permissions && j.permissions.push)) throw new Error('المفتاح ما عنده صلاحية الكتابة (Contents: Read and write)');
  }

  function resizeB64(b64, maxSide, q) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', q).split(',')[1]);
      };
      img.onerror = rej;
      img.src = b64.startsWith('data:') ? b64 : 'data:image/jpeg;base64,' + b64;
    });
  }

  function openPublish(fromRecipe) {
    const st = App.state;
    pub = { img: '', b64: '', withRecipe: !!(fromRecipe && st.recipe) };
    $('#pubTitle').textContent = 'نشر وصفة جاهزة'; $('#pubGo').textContent = '📢 انشر';
    if (pub.withRecipe) {
      pub.img = st.thumb || ''; pub.b64 = (st.thumb && A && A.getImage) ? A.getImage() : '';
      $('#pubName').value = $('#recipeName').value.trim() || st.bean.name || '';
      $('#pubRoaster').value = st.bean.roaster || '';
      const r = st.recipe;
      $('#pubSummary').textContent = `${r.mode === 'iced' ? '🧊 بارد' : '🔥 حار'} · ${r.dose} غ قهوة · ${r.water} مل ماي${r.ice ? ' · ' + r.ice + ' غ ثلج' : ''} · طحنة ${r.grind} · ${r.temp}°`;
    } else {
      $('#pubName').value = ''; $('#pubRoaster').value = '';
      $('#pubSummary').textContent = 'حط رابط الوصفة من xBloom، وأول ما أحد يضغط عليها تنفتح له في تطبيق xBloom.';
    }
    pub.mode = pub.withRecipe ? st.recipe.mode : 'hot';
    $('#pubMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === pub.mode));
    $('#pubImg').src = pub.img;
    $('#pubLink').value = ''; $('#pubNote').value = '';
    App.show('publish');
  }
  function openEdit(r) {
    pub = { editId: r.id, img: imgUrl(r), b64: '', photoChanged: false, withRecipe: !!r.recipe, mode: modeOf(r) || 'hot', old: r };
    $('#pubTitle').textContent = 'تعديل الوصفة'; $('#pubGo').textContent = '💾 احفظ التعديل';
    $('#pubImg').src = pub.img;
    $('#pubLink').value = r.link || ''; $('#pubName').value = r.name || ''; $('#pubRoaster').value = r.roaster || ''; $('#pubNote').value = r.note || '';
    $('#pubMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === pub.mode));
    $('#pubSummary').textContent = r.recipe ? 'الأرقام تبقى مثل ما هي — تقدر تغيّر الاسم والصورة والرابط والملاحظة.' : '';
    App.show('publish');
  }
  async function saveEdit(name, link) {
    const old = pub.old;
    loading(true, 'أحفظ التعديل…');
    try {
      let image = old.image, preview = null;
      if (pub.photoChanged) {
        const photo = await resizeB64(pub.b64 || pub.img, 900, 0.82);
        image = `img/${old.id}-${Date.now().toString(36)}.jpg`;   // new file name so phones don't show the old cached photo
        await putFile(`docs/recipes/${image}`, photo, `Ready recipe photo: ${name}`);
        preview = 'data:image/jpeg;base64,' + photo;
      }
      const changes = { name, roaster: $('#pubRoaster').value.trim(), note: $('#pubNote').value.trim(), link, mode: pub.mode, image, edited: new Date().toISOString() };
      if (old.recipe && old.recipe.mode && old.recipe.mode !== pub.mode) changes.mode = pub.mode;
      list = await writeIndex(rs => rs.map(x => x.id === old.id ? { ...x, ...changes } : x), `Edit ready recipe: ${name}`);
      if (pub.photoChanged && old.image && old.image !== image && !/^https?:|^data:/.test(old.image)) {
        try { const f = await getFile(`docs/recipes/${old.image}`); if (f) await gh(`/contents/docs/recipes/${old.image}`, { method: 'DELETE', body: JSON.stringify({ message: 'Remove old photo', sha: f.sha, branch: BRANCH }) }); } catch (e) { }
      }
      list = list.map(x => x.id === old.id && preview ? { ...x, preview } : x);
      LS.set('readyCache', list.map(x => { const y = { ...x }; delete y.preview; return y; }));
      loading(false); toast('انحفظ التعديل ✓ — يوصل للكل خلال دقيقة');
      renderHome(); open(list.find(x => x.id === old.id)); App.state.stack.splice(-2, 2);
    } catch (e) { loading(false); toast(ghError(e)); }
  }

  function pickPublishPhoto() {
    if (!A) return;
    App.onImageHook = res => {
      App.onImageHook = null; loading(false);
      pub.img = res.thumb || ''; pub.b64 = (A.getImage && A.getImage()) || ''; pub.photoChanged = true;
      $('#pubImg').src = pub.img;
      return true;
    };
    A.pickPhoto();
  }
  async function doPublish() {
    const st = App.state, name = $('#pubName').value.trim();
    if (!name) { toast('حط اسم للوصفة'); return; }
    if (!pub.b64 && !pub.img) { toast('اختار صورة للمحصول'); return; }
    const linkRaw = $('#pubLink').value.trim();
    const link = (linkRaw.match(/https?:\/\/\S+/) || [''])[0];
    if (linkRaw && !link) { toast('الرابط لازم يبدأ بـ https://'); return; }
    if (!link && !pub.withRecipe) { toast('حط رابط الوصفة من xBloom'); return; }
    if (pub.editId) { saveEdit(name, link); return; }
    loading(true, 'أنشر الوصفة…');
    try {
      const id = 'r' + Date.now().toString(36);
      const photo = await resizeB64(pub.b64 || pub.img, 900, 0.82);
      await putFile(`docs/recipes/img/${id}.jpg`, photo, `Ready recipe photo: ${name}`);
      let bean = {}, rc = null;
      if (pub.withRecipe) {
        bean = { ...st.bean, notes: [...(st.bean.notes || [])] }; delete bean.name;
        rc = JSON.parse(JSON.stringify(st.recipe)); delete rc.tips;
      }
      const entry = { id, date: new Date().toISOString(), name, roaster: $('#pubRoaster').value.trim(),
        note: $('#pubNote').value.trim(), image: `img/${id}.jpg`, bean, recipe: rc, link, mode: pub.mode };
      list = await writeIndex(rs => [entry, ...rs.filter(x => x.id !== id)], `Ready recipe: ${name}`);
      // show right away from memory; the site itself updates in about a minute
      list = list.map(x => x.id === id ? { ...entry, preview: 'data:image/jpeg;base64,' + photo } : x);
      LS.set('readyCache', list.map(x => { const y = { ...x }; delete y.preview; return y; }));
      const shown = list.find(x => x.id === id);
      loading(false);
      toast('انتشرت ✓ — تطلع للكل خلال دقيقة تقريباً');
      renderHome(); open(shown); App.state.stack.pop();
    } catch (e) { loading(false); toast(ghError(e)); }
  }
  async function doDelete() {
    const r = current; if (!r || !confirm(`تبي تحذف "${r.name}" من الوصفات الجاهزة؟`)) return;
    loading(true, 'أحذف…');
    try {
      list = await writeIndex(rs => rs.filter(x => x.id !== r.id), `Remove ready recipe: ${r.name}`);
      if (r.image && !/^https?:|^data:/.test(r.image)) try { const f = await getFile(`docs/recipes/${r.image}`); if (f) await gh(`/contents/docs/recipes/${r.image}`, { method: 'DELETE', body: JSON.stringify({ message: 'Remove photo', sha: f.sha, branch: BRANCH }) }); } catch (e) { }
      LS.set('readyCache', list);
      loading(false); toast('انحذفت ✓'); App.show('ready'); renderGrid(); renderHome();
    } catch (e) { loading(false); toast(ghError(e)); }
  }

  function renderAdmin() {
    const on = isAdmin();
    $('#adminCard').hidden = !(on || LS.get('adminUnlocked', false));
    $('#adminState').textContent = on ? '✓ مفعّل' : 'مقفل';
    $('#ghToken').closest('label').hidden = on; $('#btnAdminSave').hidden = on; $('#btnAdminOff').hidden = !on;
    $('#btnPublish').hidden = !on;
    $('#btnReadyAdd').hidden = !on;
  }

  // ---------- wiring ----------
  function init() {
    App = window.App; ({ $, E, A, LS, esc, toast, loading } = App);
    $('#btnReadyAll').onclick = $('#btnReadyHero').onclick = () => { App.show('ready'); renderGrid(); load(); };
    // pick up new recipes whenever the app comes back to the front
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    const onCard = e => {
      const c = e.target.closest('.rc'); if (!c) return;
      const r = list.find(x => x.id === c.dataset.rid); if (!r) return;
      if (r.link && !isAdmin()) openLink(r); else open(r);
    };
    $('#readyStrip').addEventListener('click', onCard);
    $('#readyGrid').addEventListener('click', onCard);
    $('#readySearch').addEventListener('input', renderGrid);
    $('#readyFilter').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; filter = b.dataset.v;
      $('#readyFilter').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderGrid();
    });
    $('#rdXbSave').onclick = saveToXbloom;
    $('#rdSaveLocal').onclick = saveLocal;
    $('#rdOpenXb').onclick = () => { if (!current) return; if (A) { A.copyText(text(current)); A.openXbloom(); } };
    $('#rdCopy').onclick = () => current && A && A.copyText(text(current));
    $('#rdShare').onclick = () => current && A && A.shareText(text(current) + '\n\nحبتين بن: https://kbchoor88-glitch.github.io/coffee-scan/');
    $('#rdDelete').onclick = doDelete;
    $('#rdEdit').onclick = () => current && openEdit(current);
    $('#btnPublish').onclick = () => openPublish(true);
    $('#btnReadyAdd').onclick = () => openPublish(false);
    $('#rdOpenLink').onclick = () => openLink(current);
    $('#pubMode').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; pub.mode = b.dataset.v;
      $('#pubMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    });
    $('#pubPick').onclick = pickPublishPhoto;
    $('#pubGo').onclick = doPublish;

    // admin unlock: tap the version line 5 times
    let taps = 0, tapT;
    $('#appVer').closest('p').addEventListener('click', () => {
      clearTimeout(tapT); tapT = setTimeout(() => taps = 0, 1500);
      if (++taps >= 5) { taps = 0; LS.set('adminUnlocked', true); renderAdmin(); toast('وضع المدير ظاهر'); }
    });
    $('#btnAdminSave').onclick = async () => {
      const tok = $('#ghToken').value.trim(); if (!tok) { toast('حط المفتاح'); return; }
      loading(true, 'أتأكد من المفتاح…');
      try { await verifyToken(tok); LS.set('ghToken', tok); $('#ghToken').value = ''; loading(false); toast('وضع المدير مفعّل ✓'); renderAdmin(); renderHome(); }
      catch (e) { loading(false); toast(e.message); }
    };
    $('#btnAdminOff').onclick = () => { LS.set('ghToken', ''); LS.set('adminUnlocked', false); renderAdmin(); renderHome(); toast('طلعت من وضع المدير'); };
    $('#btnSettings').addEventListener('click', renderAdmin);

    renderAdmin();
    list = LS.get('readyCache', []); renderHome();
    load();
  }

  window.Ready = { init, renderHome, openLocal: x => open({ id: x.readyId || x.id, name: x.name, roaster: x.roaster, note: x.note,
    image: x.image || x.thumb, bean: x.bean, recipe: x.recipe, link: x.link }, true), reload: load };
})();
