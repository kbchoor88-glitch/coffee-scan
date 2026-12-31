// Web/iPhone stand-in for the Android bridge (window.Android) used by app.js.
// Same method names; async results come back through the same global callbacks.
(function () {
  const LSget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const LSset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const call = (fn, arg) => setTimeout(() => window[fn] && window[fn](arg), 0);
  const XBLOOM_APPSTORE = 'https://apps.apple.com/app/id6473127142';
  const API = 'https://client-api.xbloom.com/';

  let lastImageB64 = null;

  // ---------- photos ----------
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.style.display = 'none';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(input));

  function pick(capture) {
    input.value = '';
    if (capture) input.setAttribute('capture', 'environment'); else input.removeAttribute('capture');
    if (!input.isConnected) document.body.appendChild(input);
    input.click();
  }

  function loadImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url;
    });
  }
  function toJpeg(img, maxSide, q) {
    const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  }

  let tessLoading = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!tessLoading) tessLoading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'tess/tesseract.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    return tessLoading;
  }
  async function ocr(dataUrl) {
    await loadTesseract();
    const abs = p => new URL(p, location.href).href;
    if (!window.__tessWorker) window.__tessWorker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: abs('tess/worker.min.js'), corePath: abs('tess/'), langPath: abs('tess/lang'), gzip: true,
    });
    const r = await window.__tessWorker.recognize(dataUrl);
    return (r && r.data && r.data.text) || '';
  }

  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    if (!f) { call('onImageCancelled'); return; }
    call('onImageProcessing');
    try {
      const img = await loadImg(f);
      const full = toJpeg(img, 1568, 0.85);
      const thumb = toJpeg(img, 360, 0.7);
      lastImageB64 = full.split(',')[1];
      let text = '';
      const s = LSget('settings', { provider: 'none' });
      // With an AI key the AI reads the bag; skip the slower on-phone OCR in that case.
      if (!(s.provider && s.provider !== 'none' && s.key)) {
        const lt = document.getElementById('loadingText');
        if (lt) lt.textContent = 'جاري قراءة الكيس… (أول مرة ياخذ شوي)';
        try { text = await ocr(toJpeg(img, 1600, 0.9)); } catch (e) { }
      }
      call('onImage', { thumb, ocr: text });
    } catch (e) {
      call('onImageError', 'ما قدرت أفتح الصورة');
    }
  });

  // ---------- RSA PKCS#1 v1.5 (xBloom's public key) ----------
  const N = BigInt('0xb82c5e34199ef649d84cca5efae4afe2e2763908f707cf643520a58a67d4bbf7198aec6f295216d57f81192ef9cd175fbd22f385414295e59ed934dbe2a92a67aa5f6d013fbcf89fc77b447ba5c8abbd54b181daf68bd57f0bf826a80119e6a553cd19dddee59d1682b33dd101c4fd08a68ac9d5505b0aff74c8148e855c4ef9');
  const E = 65537n;
  function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  function rsaEncrypt(bytes, n = N, e = E) {
    const k = (n.toString(16).length + 1) >> 1; // 128
    const out = [];
    for (let off = 0; off < bytes.length; off += k - 11) {
      const m = bytes.slice(off, off + k - 11);
      const ps = new Uint8Array(k - 3 - m.length);
      crypto.getRandomValues(ps);
      for (let i = 0; i < ps.length; i++) while (ps[i] === 0) ps[i] = crypto.getRandomValues(new Uint8Array(1))[0];
      const em = new Uint8Array(k); em[1] = 2; em.set(ps, 2); em.set(m, 3 + ps.length);
      let x = 0n; for (const b of em) x = (x << 8n) | BigInt(b);
      let c = modPow(x, e, n).toString(16).padStart(k * 2, '0');
      for (let i = 0; i < k; i++) out.push(parseInt(c.substr(i * 2, 2), 16));
    }
    return new Uint8Array(out);
  }
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

  // ---------- xBloom account ----------
  const acct = () => LSget('xbloom_account', {});
  function envelope(auth) {
    const o = { interfaceVersion: 20240918, skey: 'testskey', clientType: 2, phoneType: 'Android', languageType: 0 };
    if (auth) { const a = acct(); o.memberId = a.member; o.token = a.token; }
    return o;
  }
  async function post(endpoint, body) {
    let r;
    try {
      r = await fetch(API + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    } catch (e) {
      throw Object.assign(new Error('المتصفح ما قدر يوصل لسيرفر xBloom (ممكن ما في إنترنت، أو xBloom ما يسمح للمواقع)'), { cors: true });
    }
    const text = await r.text();
    if (!r.ok) throw new Error('xBloom رد بخطأ (' + r.status + ')');
    return text;
  }
  async function postEncrypted(endpoint, obj) {
    const enc = b64(rsaEncrypt(new TextEncoder().encode(JSON.stringify(obj))));
    return post(endpoint, '"' + enc + '"');
  }
  function check(text) {
    let d; try { d = JSON.parse(text); } catch (e) { throw new Error('رد غريب من xBloom'); }
    if (d.result === 'success') return d;
    let expired = false;
    for (const k of ['code', 'errorCode', 'resultCode', 'status']) if ([10001, 20003].includes(+d[k])) expired = true;
    let msg = 'الطلب ما نجح';
    for (const k of ['msg', 'message', 'errorMsg', 'errorMessage', 'error', 'reason', 'tips', 'info']) if (d[k]) { msg = String(d[k]); break; }
    if (expired) msg = 'انتهت جلسة الدخول';
    else if (/pouring|abnormal/i.test(msg)) msg = 'xBloom ما قبل أرقام الصبات (' + msg + ')';
    throw Object.assign(new Error(msg), { expired });
  }
  async function login(email, pass) {
    const d = JSON.parse(await post('tMemberLogin.thtml', JSON.stringify({ ...envelope(false), email, password: pass })));
    if (d.result !== 'success') {
      let msg = 'الإيميل أو الباسوورد غلط';
      for (const k of ['msg', 'message', 'info', 'error']) if (d[k]) { msg = String(d[k]); break; }
      throw new Error(msg);
    }
    const member = d.member && d.member.tableId, token = d.token;
    if (!member || !token) throw new Error('xBloom ما رجّع جلسة دخول');
    LSset('xbloom_account', { email, pass, member: Number(member), token });
  }
  async function withRelogin(fn) {
    try { return await fn(); } catch (e) {
      const a = acct();
      if (!e.expired || !a.pass) throw e;
      await login(a.email, a.pass);
      return fn();
    }
  }
  let lastBody = '', lastResp = '';
  async function send(r, tableId) {
    return withRelogin(async () => {
      const body = { ...envelope(true) };
      if (tableId) body.tableId = tableId;
      Object.assign(body, {
        theName: String(r.name || 'Recipe').trim().slice(0, 40), dose: r.dose, grandWater: r.grandWater,
        grinderSize: r.grind, rpm: r.rpm || 90, cupType: r.cupType || 3, adaptedModel: 1, isEnableBypassWater: 2,
        isSetGrinderSize: 1, theColor: r.color || '#D4A35F', theSubsetId: 0, subSetType: 2, appPlace: [4],
        createTimeStamp: Date.now(), isShortcuts: 2,
        pourDataJSONStr: JSON.stringify(r.pours.map((p, i) => ({
          theName: p.name || (i ? 'Pour ' + (i + 1) : 'Bloom'), volume: p.volume, temperature: p.temperature,
          flowRate: p.flowRate, pattern: p.pattern, pausing: p.pausing, isEnableVibrationBefore: 2,
          isEnableVibrationAfter: p.agitate ? 1 : 2,
        }))),
      });
      const shown = { ...body }; delete shown.token; delete shown.memberId; lastBody = JSON.stringify(shown);
      const resp = await postEncrypted(tableId ? 'tuRecipeUpdate.tuhtml' : 'tuRecipeAdd.tuhtml', body);
      lastResp = resp;
      const d = check(resp);
      return tableId ? tableId : String(d.tableId || '');
    });
  }
  async function saveRecipe(r) {
    if (!acct().token) throw new Error('سجّل دخول حساب xBloom من الإعدادات أول');
    const old = r.tableId || '';
    const id = await send(r, '');          // edits are saved as a new recipe…
    if (old) {                              // …and the old copy removed
      try { await withRelogin(async () => check(await postEncrypted('tuRecipeDelete.tuhtml', { ...envelope(true), tableId: old }))); } catch (e) { }
    }
    return id;
  }

  // ---------- the bridge ----------
  window.Android = {
    isWeb: true,
    takePhoto() { pick(true); },
    pickPhoto() { pick(false); },
    hasImage() { return !!lastImageB64; },
    getImage() { return lastImageB64 || ''; },

    async aiAnalyze(provider, key, model, prompt) {
      const res = { ok: false, status: 0, body: '' };
      try {
        let r;
        if (provider === 'gemini') {
          r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: lastImageB64 } }, { text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json' } }),
          });
        } else {
          r = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01',
              'anthropic-dangerous-direct-browser-access': 'true' },
            body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: 'user', content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: lastImageB64 } }, { type: 'text', text: prompt }] }] }),
          });
        }
        res.status = r.status; res.ok = r.ok; res.body = await r.text();
      } catch (e) { res.body = String(e); }
      call('onAiResult', res);
    },

    openXbloom() { window.location.href = XBLOOM_APPSTORE; return 'opened'; },
    copyText(t) {
      const done = () => window.__toast && window.__toast('انسخت ✓');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t));
      else fallbackCopy(t);
      function fallbackCopy(x) { const ta = document.createElement('textarea'); ta.value = x; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { } ta.remove(); }
    },
    shareText(t) { if (navigator.share) navigator.share({ text: t }).catch(() => { }); else this.copyText(t); },
    toast(t) { window.__toast && window.__toast(t); },
    appVersion() { return 'web'; },
    openUrl(u) { window.open(u, '_blank'); },
    checkUpdate() { },

    xbStatus() { const a = acct(); return JSON.stringify({ signedIn: !!a.token, email: a.email || '' }); },
    xbLogout() { localStorage.removeItem('xbloom_account'); },
    xbLogin(email, pass) {
      login(email.trim(), pass).then(() => call('onXbLogin', { ok: true }), e => call('onXbLogin', { ok: false, err: e.message }));
    },
    xbSave(json, localId) {
      lastBody = ''; lastResp = '';
      saveRecipe(JSON.parse(json)).then(
        id => call('onXbSaved', { ok: true, tableId: id, localId }),
        e => call('onXbSaved', { ok: false, err: e.message, localId, debug: `error: ${e.message}\n\nsent:\n${lastBody}\n\nreply:\n${lastResp}` }));
    },
  };
  window.__rsaEncrypt = rsaEncrypt; // for testing
})();
