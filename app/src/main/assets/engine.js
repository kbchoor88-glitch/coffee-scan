// Coffee bag parser + xBloom Studio recipe engine (pure functions, no DOM).
(function (root) {
  const ORIGINS = [
    ['Ethiopia', 'إثيوبيا', ['ethiopia', 'ethiopian', 'yirgacheffe', 'guji', 'sidamo', 'sidama', 'harrar', 'limu', 'إثيوبيا', 'اثيوبيا', 'يرقاتشيف']],
    ['Kenya', 'كينيا', ['kenya', 'nyeri', 'kirinyaga', 'كينيا']],
    ['Colombia', 'كولومبيا', ['colombia', 'huila', 'nariño', 'narino', 'cauca', 'tolima', 'كولومبيا']],
    ['Brazil', 'البرازيل', ['brazil', 'brasil', 'cerrado', 'minas gerais', 'البرازيل']],
    ['Panama', 'بنما', ['panama', 'boquete', 'بنما']],
    ['Guatemala', 'غواتيمالا', ['guatemala', 'antigua', 'huehuetenango', 'غواتيمالا']],
    ['Costa Rica', 'كوستاريكا', ['costa rica', 'tarrazu', 'tarrazú', 'كوستاريكا']],
    ['Honduras', 'هندوراس', ['honduras', 'هندوراس']],
    ['El Salvador', 'السلفادور', ['el salvador', 'salvador', 'السلفادور']],
    ['Rwanda', 'رواندا', ['rwanda', 'رواندا']],
    ['Burundi', 'بوروندي', ['burundi', 'بوروندي']],
    ['Yemen', 'اليمن', ['yemen', 'yemeni', 'haraz', 'اليمن', 'يمني']],
    ['Indonesia', 'إندونيسيا', ['indonesia', 'sumatra', 'java', 'sulawesi', 'إندونيسيا', 'سومطرة']],
    ['Peru', 'بيرو', ['peru', 'بيرو']],
    ['Bolivia', 'بوليفيا', ['bolivia', 'بوليفيا']],
    ['Ecuador', 'الإكوادور', ['ecuador', 'الإكوادور', 'الاكوادور']],
    ['Mexico', 'المكسيك', ['mexico', 'chiapas', 'oaxaca', 'المكسيك']],
    ['Nicaragua', 'نيكاراغوا', ['nicaragua', 'نيكاراغوا']],
    ['Uganda', 'أوغندا', ['uganda', 'أوغندا']],
    ['Tanzania', 'تنزانيا', ['tanzania', 'kilimanjaro', 'تنزانيا']],
    ['India', 'الهند', ['india', 'الهند']],
    ['China', 'الصين', ['china', 'yunnan', 'الصين']],
    ['Papua New Guinea', 'بابوا غينيا', ['papua', 'png']],
    ['Jamaica', 'جامايكا', ['jamaica', 'blue mountain']],
    ['Vietnam', 'فيتنام', ['vietnam', 'فيتنام']],
  ];

  const PROCESSES = [
    ['anaerobic', 'لاهوائية', ['anaerobic', 'carbonic', 'thermal shock', 'co-ferment', 'cofermented', 'co ferment', 'infused', 'yeast', 'لاهوائي', 'لاهوائية']],
    ['honey', 'عسلية', ['honey process', 'honey processed', 'pulped natural', 'red honey', 'yellow honey', 'black honey', 'white honey', 'process: honey', 'معالجة عسلية', 'عسلية']],
    ['natural', 'طبيعية (مجففة)', ['natural', 'dry process', 'sun dried', 'sun-dried', 'طبيعي', 'طبيعية', 'مجففة']],
    ['washed', 'مغسولة', ['washed', 'wet process', 'fully washed', 'wet hulled', 'مغسول', 'مغسولة']],
  ];

  const ROASTS = [
    ['light', 'فاتح', ['light roast', 'light', 'filter roast', 'filter', 'nordic', 'فاتح', 'فاتحة', 'تحميص خفيف']],
    ['medium-light', 'فاتح-وسط', ['medium light', 'medium-light', 'omni', 'فاتح متوسط']],
    ['medium', 'وسط', ['medium roast', 'medium', 'متوسط', 'متوسطة', 'وسط']],
    ['medium-dark', 'وسط-غامق', ['medium dark', 'medium-dark', 'full city']],
    ['dark', 'غامق', ['dark roast', 'dark', 'espresso roast', 'french', 'italian', 'غامق', 'غامقة', 'داكن']],
  ];

  const VARIETIES = ['gesha', 'geisha', 'bourbon', 'pink bourbon', 'red bourbon', 'yellow bourbon', 'typica', 'caturra', 'catuai',
    'sl28', 'sl34', 'sl-28', 'sl-34', 'heirloom', '74110', '74112', '74158', 'landrace', 'pacamara', 'maragogype', 'sidra',
    'castillo', 'wush wush', 'java', 'mundo novo', 'ruiru', 'batian', 'catimor', 'villa sarchi', 'red bourbon', 'jarc', 'eugenioides'];

  const NOTES = {
    jasmine: 'ياسمين', bergamot: 'برغموت', 'earl grey': 'إيرل غراي', peach: 'خوخ', apricot: 'مشمش', nectarine: 'نكتارين',
    blueberry: 'توت أزرق', strawberry: 'فراولة', raspberry: 'توت أحمر', blackberry: 'توت أسود', blackcurrant: 'كشمش أسود',
    berry: 'توتيات', berries: 'توتيات', cherry: 'كرز', grape: 'عنب', lemon: 'ليمون', lime: 'لومي', orange: 'برتقال',
    mandarin: 'يوسفي', tangerine: 'يوسفي', grapefruit: 'جريب فروت', citrus: 'حمضيات', mango: 'مانجو', pineapple: 'أناناس',
    'passion fruit': 'باشن فروت', passionfruit: 'باشن فروت', papaya: 'بابايا', lychee: 'ليتشي', tropical: 'فواكه استوائية',
    'stone fruit': 'فواكه نواة', plum: 'برقوق', apple: 'تفاح', 'green apple': 'تفاح أخضر', pear: 'كمثرى', melon: 'شمام',
    watermelon: 'رقي', fig: 'تين', date: 'تمر', dates: 'تمر', raisin: 'زبيب', 'dried fruit': 'فواكه مجففة',
    chocolate: 'شوكولاتة', 'dark chocolate': 'شوكولاتة داكنة', 'milk chocolate': 'شوكولاتة بالحليب', cocoa: 'كاكاو',
    cacao: 'كاكاو', caramel: 'كراميل', honey: 'عسل', 'brown sugar': 'سكر بني', toffee: 'توفي', molasses: 'دبس',
    'maple': 'قيقب', vanilla: 'فانيلا', nutty: 'مكسرات', nuts: 'مكسرات', almond: 'لوز', hazelnut: 'بندق', walnut: 'جوز',
    peanut: 'فول سوداني', floral: 'زهري', rose: 'ورد', lavender: 'لافندر', hibiscus: 'كركديه', 'orange blossom': 'زهر البرتقال',
    tea: 'شاي', 'black tea': 'شاي أسود', 'green tea': 'شاي أخضر', 'oolong': 'أولونغ', wine: 'نبيذي', winey: 'نبيذي',
    rum: 'رم', whisky: 'ويسكي', cinnamon: 'دارسين', cardamom: 'هيل', clove: 'قرنفل', spice: 'بهارات', spicy: 'بهارات',
    'baking spice': 'بهارات', ginger: 'زنجبيل', tobacco: 'تبغ', cedar: 'خشب الأرز', smoky: 'مدخن', butter: 'زبدة',
    buttery: 'زبدة', cream: 'كريمي', creamy: 'كريمي', yogurt: 'زبادي', candy: 'حلاوة', 'sugar cane': 'قصب السكر',
    pomegranate: 'رمان', cranberry: 'توت بري', kiwi: 'كيوي', coconut: 'جوز الهند', banana: 'موز',
  };

  const ar = { origin: Object.fromEntries(ORIGINS.map(o => [o[0], o[1]])),
    process: Object.fromEntries(PROCESSES.map(o => [o[0], o[1]])),
    roast: Object.fromEntries(ROASTS.map(o => [o[0], o[1]])) };
  ar.process.other = 'أخرى';

  const norm = s => (s || '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ');
  const hasWord = (text, w) => {
    if (/[؀-ۿ]/.test(w)) return text.includes(w);
    const re = new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)');
    return re.test(text);
  };

  function parseBag(raw) {
    const t = norm(raw);
    const bean = { name: '', roaster: '', origin: '', region: '', process: '', variety: '', altitude: '', roast: '', notes: [] };
    for (const [en, , keys] of ORIGINS) if (keys.some(k => hasWord(t, k))) { bean.origin = en; break; }
    for (const [en, , keys] of PROCESSES) if (keys.some(k => hasWord(t, k))) { bean.process = en; break; }
    // roast: check multi-word first (list order handles it), but avoid 'light' inside 'light body' etc. is acceptable
    for (const [en, , keys] of ROASTS) {
      if (keys.some(k => hasWord(t, k + ' roast') || hasWord(t, 'roast ' + k) || (k.includes(' ') || /[؀-ۿ]/.test(k)) && hasWord(t, k))) { bean.roast = en; break; }
    }
    if (!bean.roast) for (const [en, , keys] of ROASTS) if (keys.some(k => hasWord(t, k))) { bean.roast = en; break; }
    const vars = [];
    for (const v of VARIETIES) if (hasWord(t, v) && !vars.some(x => x.includes(v) || v.includes(x))) vars.push(v);
    bean.variety = vars.map(v => v.replace(/\b\w/g, c => c.toUpperCase())).join(', ');
    const alt = t.match(/(\d[\d,.]{2,5})\s*(?:-|to|–|~)?\s*(\d[\d,.]{2,5})?\s*(?:m\.?a\.?s\.?l|masl|meters|metres|m\b)/);
    if (alt) {
      const a = parseInt(alt[1].replace(/[,.]/g, ''), 10), b = alt[2] ? parseInt(alt[2].replace(/[,.]/g, ''), 10) : 0;
      if (a >= 500 && a <= 3000) bean.altitude = b && b >= 500 && b <= 3000 ? `${a}-${b}` : `${a}`;
    }
    const found = [];
    const keys = Object.keys(NOTES).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      if (k === 'honey' && /honey process|pulped natural|(red|yellow|black|white) honey/.test(t) && !/notes?[^\n]*honey/.test(t)) continue;
      if (k === 'java' || k === 'date') continue;
      if (hasWord(t, k) && !found.some(f => f.includes(k))) found.push(k);
    }
    bean.notes = found.slice(0, 6);
    // first non-trivial line as a name guess
    const lines = (raw || '').split(/\n/).map(s => s.trim()).filter(s => s.length > 2 && s.length < 40 && /[a-zA-Z؀-ۿ]/.test(s));
    if (lines.length) bean.name = lines[0];
    return bean;
  }

  const AI_PROMPT = `You are reading a photo of a specialty coffee bag. Extract what is printed on it.
Reply with ONLY a JSON object, no markdown, with these keys:
{"name": coffee name or farm/lot (string), "roaster": roaster brand (string), "origin": country in English (string),
"region": region/farm (string), "process": one of "washed","natural","honey","anaerobic","other" or "" if unknown,
"variety": varieties (string), "altitude": e.g. "1900-2100" (string, meters, digits only),
"roast": one of "light","medium-light","medium","medium-dark","dark" or "" (if the bag says filter roast use "light", omni use "medium-light"),
"notes": array of tasting notes in English (lowercase, max 6),
"recommended": any brew recipe printed on the bag (string or ""),
"summary_ar": one short sentence in Arabic (Gulf dialect is fine) describing this coffee's expected taste}
Use "" for anything not visible. Do not guess the origin if it is not printed.`;

  function parseAiJson(text) {
    if (!text) return null;
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      const o = JSON.parse(m[0]);
      const pick = (v, list) => list.includes(v) ? v : '';
      return {
        name: o.name || '', roaster: o.roaster || '', origin: o.origin || '', region: o.region || '',
        process: pick((o.process || '').toLowerCase(), ['washed', 'natural', 'honey', 'anaerobic', 'other']),
        variety: o.variety || '', altitude: String(o.altitude || '').replace(/[^\d-]/g, ''),
        roast: pick((o.roast || '').toLowerCase(), ['light', 'medium-light', 'medium', 'medium-dark', 'dark']),
        notes: Array.isArray(o.notes) ? o.notes.map(n => String(n).toLowerCase()).slice(0, 6) : [],
        recommended: o.recommended || '', summary: o.summary_ar || '',
      };
    } catch (e) { return null; }
  }

  // ---------- recipe engine (xBloom Studio: grind 1-80 (higher = coarser), flow 3.0-3.5 ml/s, dose ≤ 25 g) ----------
  const ROAST_IDX = { light: 0, 'medium-light': 1, medium: 2, 'medium-dark': 3, dark: 4 };
  const r05 = x => Math.round(x * 2) / 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function buildRecipe(bean, opts) {
    const mode = opts.mode === 'iced' ? 'iced' : 'hot';
    const roast = bean.roast in ROAST_IDX ? bean.roast : 'medium-light';
    const ri = ROAST_IDX[roast];
    const proc = bean.process || 'washed';
    const funky = proc === 'natural' || proc === 'anaerobic';
    const alt = parseInt((bean.altitude || '').split('-').pop(), 10) || 0;
    const notes = (bean.notes || []).join(' ');
    const delicate = /jasmine|floral|bergamot|tea|rose|lavender|orange blossom|peach|apricot/.test(notes);
    const tips = [];

    // ratio (total liquid : coffee)
    let ratio = [16, 15.5, 15, 15, 14.5][ri];
    if (opts.strength === 'light') ratio += 1;
    if (opts.strength === 'strong') ratio -= 1;
    if (mode === 'iced') ratio -= 0.5;
    if (opts.ratio) ratio = clamp(+opts.ratio, 10, 20);

    // dose from desired cup size, unless fixed
    const cup = opts.cup || (mode === 'iced' ? 300 : 250);
    let dose = opts.dose ? +opts.dose : cup / (ratio - 2);
    dose = clamp(opts.dose ? r05(dose) : Math.round(dose), 10, 25);
    if (!opts.dose && cup / (ratio - 2) > 25) tips.push('الكوب كبير على أقصى جرعة للمكينة (25 غ)، فخففت الجرعة لـ25 غ.');

    const total = Math.round(dose * ratio);
    const icePct = clamp(opts.icePct != null ? +opts.icePct : 40, 20, 60);
    const ice = mode === 'iced' ? Math.max(0, Math.min(Math.round(total * icePct / 100), total - Math.ceil(dose * 7))) : 0;
    const water = total - ice;

    // temperature
    let temp = [94, 93, 91, 89, 87][ri];
    if (funky) temp -= 1;
    if (alt >= 1900 && ri <= 1) temp += 1;
    if (delicate && ri <= 1) temp += 0;
    if (mode === 'iced') temp += 1;
    temp = clamp(temp + (+opts.tempAdj || 0), 80, 98);

    // grind (xBloom Studio scale)
    let grind = [42, 44, 46, 49, 52][ri];
    if (funky) grind += 2;
    if (alt >= 2000 && ri <= 1) grind -= 1;
    if (dose >= 20) grind += 2;
    if (dose <= 13) grind -= 2;
    if (mode === 'iced') grind -= 4;
    grind = clamp(Math.round(grind + (+opts.grindAdj || 0)), 1, 80);

    // pours
    const bloom = Math.round(clamp(dose * (mode === 'iced' ? 2.5 : 3), 30, 75));
    const rest = water - bloom;
    const nPours = Math.max(opts.pours ? clamp(+opts.pours, 1, 5) : ((mode === 'iced' || ri >= 3) ? 2 : 3), Math.min(5, Math.ceil(rest / 0.55 / 235)), Math.ceil(rest / 230));
    const SPLITS = { 1: [1], 2: [0.55, 0.45], 3: [0.4, 0.35, 0.25], 4: [0.3, 0.27, 0.23, 0.2], 5: [0.24, 0.22, 0.2, 0.18, 0.16] };
    const split = SPLITS[nPours];
    const pours = [{ label: 'تفتيح (Bloom)', vol: bloom, temp, pattern: 'spiral', flow: 3.0, pause: funky ? 40 : 35 }];
    let acc = 0;
    split.forEach((f, i) => {
      const last = i === split.length - 1;
      const v = last ? rest - acc : Math.round(rest * f);
      acc += v;
      pours.push({
        label: `صبة ${i + 2}`, vol: v,
        temp: last && ri <= 1 ? temp - 1 : temp,
        pattern: last ? 'center' : (i === 0 ? 'circular' : 'spiral'),
        flow: ri <= 1 && !last ? 3.5 : 3.0,
        pause: last ? 0 : (ri <= 1 ? 20 : 15),
      });
    });

    // xBloom's rules (from xbloom-py's validator): ratio 1:N on a 0.5 grid, integer pour
    // volumes 0-240 ml, and Σ pours = dose × N (±0.5 ml). Snap N and put the difference on the last pour.
    const sumW = pours.reduce((t, p) => t + p.vol, 0);
    // Prefer a ratio where dose × ratio is a whole number, so the pours can match it exactly.
    const want = sumW / dose;
    const grid = []; for (let g = 5; g <= 25; g += 0.5) grid.push(g);
    grid.sort((x, y) => Math.abs(x - want) - Math.abs(y - want));
    const xbRatio = grid.find(g => Math.abs(dose * g - Math.round(dose * g)) < 1e-9 && Math.abs(g - want) <= 1) ?? grid.find(g => Math.abs(dose * g - Math.round(dose * g)) < 1e-9) ?? grid[0];
    const target = Math.round(dose * xbRatio);
    pours[pours.length - 1].vol += target - sumW;
    pours.forEach(p => { p.vol = clamp(Math.round(p.vol), 1, 240); p.pause = clamp(Math.round(p.pause), 0, 59); });
    const waterFinal = pours.reduce((t, p) => t + p.vol, 0);

    const estTime = Math.round(pours.reduce((s, p) => s + p.vol / p.flow + p.pause, 0) + 30);
    const beverage = Math.round(total - dose * 2);

    if (mode === 'iced') {
      tips.push(`حط ${ice} غ ثلج بالسيرفر أو الكوب قبل لا تبدأ، والقهوة تنزل عليه على طول.`);
      tips.push('إذا تبيها أبرد قدّمها على ثلج زيادة بالكوب.');
    }
    if (funky) tips.push('معالجة طبيعية/لاهوائية: خليت الطحنة أخشن شوي والحرارة أقل عشان ما تطلع مرّة أو فيها حدّة.');
    if (ri <= 1) tips.push('تحميص فاتح: إذا طلعت حامضة زيادة نعّم الطحنة 2-3 درجات.');
    if (ri >= 3) tips.push('تحميص غامق: إذا طلعت مرّة خشّن الطحنة 2-3 درجات أو نزّل الحرارة درجتين.');
    tips.push('الأرقام نقطة بداية — عدّل الطحنة حسب الطعم.');

    const rpm = [100, 90, 90, 80, 80][ri]; // xBloom: 60-120 in steps of 10
    return { mode, roast, icePct, nPours, rpm, xbRatio, dose, ratio: mode === 'hot' ? xbRatio : ratio, total, water: waterFinal, ice, temp, grind, pours, estTime, beverage, cup, tips };
  }

  const PATTERN_AR = { center: 'مركزي (Center)', circular: 'دائري (Circular)', spiral: 'حلزوني (Spiral)' };

  function recipeText(bean, r, name) {
    const L = [];
    L.push(`☕ ${name || bean.name || 'وصفة xBloom'}`);
    const info = [bean.origin && (ar.origin[bean.origin] || bean.origin), bean.process && ar.process[bean.process], bean.roast && ('تحميص ' + ar.roast[bean.roast])].filter(Boolean);
    if (info.length) L.push(info.join(' · '));
    L.push(r.mode === 'iced' ? '🧊 بارد (Iced)' : '🔥 حار (Hot)');
    L.push(`القهوة: ${r.dose} غ | النسبة 1:${r.ratio}`);
    L.push(`الماي: ${r.water} مل${r.ice ? ` | الثلج: ${r.ice} غ` : ''}`);
    L.push(`الطحنة: ${r.grind} | الحرارة: ${r.temp}°C`);
    L.push('— الصبات —');
    r.pours.forEach((p, i) => L.push(`${i + 1}) ${p.vol} مل · ${p.temp}° · ${PATTERN_AR[p.pattern]} · ${p.flow} مل/ث${p.pause ? ` · انتظار ${p.pause} ث` : ''}`));
    return L.join('\n');
  }

  const PATTERN_CODE = { center: 1, spiral: 2, circular: 3 };
  function xbloomPayload(name, r, tableId) {
    let nm = (name || 'Recipe').trim();
    if (r.mode === "iced") nm = `${nm} - Ice ${r.ice}g`;
    return {
      name: nm.slice(0, 40), dose: r.dose, grandWater: r.xbRatio, grind: r.grind, rpm: r.rpm || 90, cupType: 3, color: r.mode === 'iced' ? '#9CC9DE' : '#D4A35F',
      tableId: tableId || '',
      pours: r.pours.map((p, i) => ({ name: i === 0 ? 'Bloom' : `Pour ${i + 1}`, volume: p.vol, temperature: p.temp, flowRate: p.flow,
        pattern: PATTERN_CODE[p.pattern], pausing: p.pause, agitate: false })),
    };
  }

  root.Engine = { xbloomPayload, parseBag, parseAiJson, buildRecipe, recipeText, AI_PROMPT, NOTES, ar, PATTERN_AR, ORIGINS };
  if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
