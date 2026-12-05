/* ==========================================================
   تجربة كود B7 — منطق التطبيق
   ========================================================== */
(function () {
  'use strict';
  const C = window.CONFIG;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const fmt = n => n.toFixed(2);
  const money = n => fmt(n) + ' <span class="cur">' + C.currency + '</span>';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  /* ---------- مؤقتات قابلة للإلغاء عند إعادة التجربة ---------- */
  const T = {
    to: new Set(), iv: new Set(),
    set(fn, ms) { const id = setTimeout(() => { this.to.delete(id); fn(); }, ms); this.to.add(id); return id; },
    every(fn, ms) { const id = setInterval(fn, ms); this.iv.add(id); return id; },
    stop(id) { clearTimeout(id); clearInterval(id); this.to.delete(id); this.iv.delete(id); },
    clear() { this.to.forEach(clearTimeout); this.iv.forEach(clearInterval); this.to.clear(); this.iv.clear(); }
  };

  /* ---------- البيانات ---------- */
  const REST = {}, MEALS = {};
  C.restaurants.forEach(r => {
    REST[r.id] = r;
    r.sections.forEach(s => s.meals.forEach(m => { MEALS[m.id] = Object.assign({}, m, { restId: r.id }); }));
  });
  const allMeals = () => Object.values(MEALS);
  const groupsOf = m => m.optionGroups || [{ id: 'addons', title: 'الإضافات', type: 'multi', options: m.addons || C.defaultAddons }];
  const addonsOf = m => groupsOf(m).reduce((a, g) => a.concat(g.options), []);

  /* ---------- الحالة ---------- */
  const S = { cart: [], couponApplied: false, order: null, callMissed: false, callTriggered: false, callFinished: false, filter: 'all' };
  const cartCount = () => S.cart.reduce((a, i) => a + i.qty, 0);
  const cartSub = () => S.cart.reduce((a, i) => a + i.unit * i.qty, 0);
  const cartRest = () => (S.cart.length ? S.cart[0].restId : null);

  // شعار Apple من خط النظام — يظهر فقط على أجهزة Apple
  const APPLE = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent) ? '\uF8FF' : '';
  // متصفح الآيفون ما يشغّل الفيديو/الصوت المضمّن كـ data: — نحوله لرابط blob محلي
  const blobCache = {};
  function mediaURL(u) {
    if (!u || !/^data:/.test(u)) return u;
    if (blobCache[u]) return blobCache[u];
    try {
      const i = u.indexOf(','), mt = u.slice(5, i).split(';')[0], bin = atob(u.slice(i + 1));
      const arr = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      return (blobCache[u] = URL.createObjectURL(new Blob([arr], { type: mt })));
    } catch (e) { return u; }
  }
  /* ---------- مساعدات العرض ---------- */
  window.imgFail = im => im.parentNode && im.parentNode.classList.add('missing');
  window.logoFail = im => { const s = document.createElement('span'); s.className = 'word'; s.textContent = 'Jahez'; im.replaceWith(s); };
  const img = (src, label, cls) =>
    '<div class="img ' + (cls || '') + '"><img src="' + src + '" alt="" draggable="false" onerror="imgFail(this)"><div class="ph">' + icon('image') + '<span>' + (label || '') + '</span></div></div>';
  const logoImg = () => '<img src="' + C.assets.logo + '" alt="Jahez" draggable="false" onerror="logoFail(this)">';
  const driverAv = () => icon('scooter') + '<img class="drv-img" src="' + C.assets.driverAvatar + '" alt="" onerror="this.remove()">';
  const restLogo = r => '<div class="rlogo"><img src="' + r.logo + '" alt="" onerror="this.remove()">' + esc(r.name.charAt(0)) + '</div>';

  function toast(msg, ic, force) {
    if (!force) return; // الرسائل السفلية متوقفة بطلب صاحبة المشروع، ما عدا رسائل النسخ
    const t = $('#toast');
    t.innerHTML = icon(ic || 'check') + '<span>' + esc(msg) + '</span>';
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function confirmBox(title, text, okLabel, onOk) {
    const ov = $('#overlay');
    const dim = document.createElement('div'); dim.className = 'dim'; dim.style.zIndex = 45;
    const box = document.createElement('div'); box.className = 'alert-box';
    box.innerHTML = '<div class="ab"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p></div><div class="acts"><button data-x>إلغاء</button><button data-ok class="danger">' + esc(okLabel) + '</button></div>';
    ov.append(dim, box);
    const close = () => { dim.remove(); box.remove(); };
    box.querySelector('[data-x]').onclick = close;
    dim.onclick = close;
    box.querySelector('[data-ok]').onclick = () => { close(); onOk(); };
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    fallbackCopy(text); return Promise.resolve();
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove();
  }

  /* ---------- الإشعارات التعليمية (مرة واحدة فقط) ---------- */
  const Notif = (function () {
    const KEY = 'b7_tips_seen';
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { seen = {}; }
    const q = []; let busy = false;
    const layer = $('#notifLayer');
    function once(key, delay) {
      if (seen[key] || !C.tips[key]) return;
      seen[key] = 1;
      try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch (e) {}
      setTimeout(() => { q.push(C.tips[key]); pump(); }, delay || 450);
    }
    function pump() {
      if (busy || !q.length) return;
      busy = true;
      const msg = q.shift();
      const n = document.createElement('div');
      n.className = 'ios-notif';
      n.innerHTML = '<div class="appic">' + logoImg() + '</div><div class="nb"><div class="nh"><b>جاهز</b><small>الآن</small></div><p>' + esc(msg) + '</p></div>';
      layer.appendChild(n);
      SFX.notif(); SFX.vibrate(15);
      let closed = false, y0 = null;
      const close = () => {
        if (closed) return; closed = true;
        n.classList.add('out');
        setTimeout(() => { n.remove(); busy = false; setTimeout(pump, 300); }, 400);
      };
      n.addEventListener('click', close);
      n.addEventListener('pointerdown', e => { y0 = e.clientY; });
      n.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 < -12) close(); y0 = null; });
      setTimeout(close, 4000);
    }
    return { once };
  })();

  /* ---------- التنقل بين الشاشات ---------- */
  const appEl = $('#app');
  let stack = [];
  const VIEWS = {};
  const DUR = { 'push-in': 430, 'push-out': 430, 'pop-in': 430, 'pop-out': 430, 'up-in': 490, 'down-out': 390, 'fade-in': 360, 'fade-out': 360 };

  function anim(el, cls, cb) {
    el.classList.add(cls);
    setTimeout(() => { el.classList.remove(cls); cb && cb(); }, DUR[cls] || 400);
  }
  function build(name, params) {
    const el = document.createElement('div');
    el.className = 'view v-' + name;
    el.dataset.name = name;
    VIEWS[name](el, params || {});
    return el;
  }
  function destroy(el) { el._destroy && el._destroy(); el.remove(); }
  function top() { return stack[stack.length - 1]; }

  function push(name, params, how) {
    how = how || 'push';
    const prev = top();
    const el = build(name, params);
    appEl.appendChild(el);
    stack.push({ name, params, el, how });
    if (how === 'push') {
      anim(el, 'push-in');
      if (prev) anim(prev.el, 'push-out', () => { if (top().el !== prev.el) prev.el.style.visibility = 'hidden'; });
    } else if (how === 'up') {
      anim(el, 'up-in', () => { if (prev && top().el !== prev.el) prev.el.style.visibility = 'hidden'; });
    }
    chrome();
    return el;
  }
  function pop() {
    if (stack.length < 2) return;
    const t = stack.pop(), prev = top();
    prev.el.style.visibility = '';
    prev.el._refresh && prev.el._refresh();
    if (t.how === 'up') anim(t.el, 'down-out', () => destroy(t.el));
    else { anim(t.el, 'pop-out', () => destroy(t.el)); anim(prev.el, 'pop-in'); }
    chrome();
  }
  function popTo(name) {
    const idx = stack.map(s => s.name).lastIndexOf(name);
    if (idx < 0) return false;
    while (stack.length - 2 > idx) { const mid = stack.splice(stack.length - 2, 1)[0]; destroy(mid.el); }
    pop();
    return true;
  }
  function setRoot(name, params) {
    const old = stack.slice();
    stack = [];
    const el = build(name, params);
    appEl.appendChild(el);
    stack.push({ name, params, el, how: 'root' });
    anim(el, 'fade-in', () => old.forEach(o => destroy(o.el)));
    chrome();
  }
  // يبقي الجذر فقط ويفتح شاشة جديدة فوقه
  function resetTo(name, params) {
    const keep = stack[0];
    const mids = stack.slice(1);
    const el = build(name, params);
    appEl.appendChild(el);
    stack = [keep, { name, params, el, how: 'up' }];
    anim(el, 'up-in', () => { mids.forEach(m => destroy(m.el)); keep.el.style.visibility = 'hidden'; keep.el._refresh && keep.el._refresh(); });
    chrome();
  }
  function replaceTop(name, params) {
    const old = top();
    const el = build(name, params);
    appEl.appendChild(el);
    stack[stack.length - 1] = { name, params, el, how: old.how };
    anim(el, 'fade-in', () => destroy(old.el));
    chrome();
  }

  function chrome() {
    const ov = $('#overlay');
    const dark = !!ov.querySelector('.call, .reveal');
    const t = top();
    let light = dark;
    if (!dark && t) light = t.el.dataset.sb === 'light';
    $('#statusbar').classList.toggle('light', light);
    $('#screen').classList.toggle('dark-ui', dark || (t && (t.name === 'splash' || t.name === 'fawasel')));
  }

  /* ---------- مكونات مشتركة ---------- */
  function tabbar(active) {
    const tabs = [
      ['home', 'الرئيسية', 'home'], ['orders', 'طلباتي', 'receipt'], ['offers', 'اكسبلور', 'compass'], ['fawasel', 'فواصل', 'reels'], ['account', 'المزيد', 'user']
    ];
    return '<nav class="tabbar' + (active === 'fawasel' ? ' dark' : '') + '">' + tabs.map(t =>
      '<button class="tab ' + (t[0] === active ? 'on' : '') + '" data-tab="' + t[0] + '">' +
      icon(t[0] === 'home' && active === 'home' ? 'homeFill' : t[2]) + '<span>' + t[1] + '</span>' +
      (t[0] === 'orders' && S.order ? '<span class="badge">1</span>' : '') + '</button>').join('') + '</nav>';
  }
  function bindTabs(el, active) {
    $$('[data-tab]', el).forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.tab;
      if (t !== active) setRoot(t);
    }));
  }
  function paintCart(el, opts) {
    opts = opts || {};
    const n = cartCount();
    $$('[data-cartbadge]', el).forEach(b => {
      const old = b.textContent;
      b.textContent = n; b.style.display = n ? '' : 'none';
      if (old !== String(n) && n) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    });
    const f = $('.cart-float', el);
    const show = n && (!opts.rest || cartRest() === opts.rest);
    if (!show) { f && f.remove(); return; }
    const html = '<span class="l"><span class="cnt">' + n + '</span>عرض السلة</span><span>' + money(cartSub()) + '</span>';
    if (f) { f.innerHTML = html; return; }
    const b = document.createElement('button');
    b.className = 'cart-float' + (opts.noTab ? ' no-tab' : '');
    b.innerHTML = html;
    b.addEventListener('click', () => push('cart'));
    el.appendChild(b);
  }
  function openMeal(mealId) { push('meal', { mealId }, 'up'); }
  function openRest(id) { push('restaurant', { id }); }

  /* ---------- الخريطة ---------- */
  let mapUid = 0;
  function mapSVG(route, restName) {
    const uid = ++mapUid;
    const xs = [-90, 0, 70, 150, 230, 300, 380, 450, 530, 620, 700];
    const ys = [-90, 0, 80, 150, 240, 310, 390, 470, 540, 620, 700];
    const majX = 300, majY = 310;
    const parks = { '3,6': 1, '7,2': 1, '1,8': 1, '8,7': 1 };
    let s = '<svg class="mapsvg" viewBox="-90 -90 790 790" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="sh' + uid + '" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-opacity=".28"/></filter></defs>' +
      '<rect x="-90" y="-90" width="790" height="790" fill="#FFFFFF"/>';
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < ys.length - 1; j++) {
        const gl = xs[i] === majX ? 12 : 5, gr = xs[i + 1] === majX ? 12 : 5;
        const gt = ys[j] === majY ? 12 : 5, gb = ys[j + 1] === majY ? 12 : 5;
        const x = xs[i] + gl, y = ys[j] + gt, w = xs[i + 1] - xs[i] - gl - gr, h = ys[j + 1] - ys[j] - gt - gb;
        const park = parks[i + ',' + j];
        const fill = park ? '#D9EFD7' : ((i + j) % 3 === 0 ? '#ECEEF1' : '#EFF1F3');
        s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="' + fill + '"/>';
        if (!park && (i * 7 + j * 3) % 5 === 0 && w > 40 && h > 40) {
          s += '<rect x="' + (x + 8) + '" y="' + (y + 8) + '" width="' + (w / 2 - 10) + '" height="' + (h / 2 - 10) + '" rx="3" fill="#E4E7EA"/>';
        }
      }
    }
    s += '<path d="M -90 250 C 0 300, 30 420, 100 500 S 190 640, 240 720" fill="none" stroke="#D3E7F4" stroke-width="16" stroke-linecap="round"/>';
    s += '<rect x="' + (majX - 9) + '" y="-90" width="18" height="790" fill="#FFE3A3"/><line x1="' + majX + '" y1="-90" x2="' + majX + '" y2="700" stroke="#F4C866" stroke-width="1" stroke-dasharray="8 8"/>';
    s += '<rect x="-90" y="' + (majY - 9) + '" width="790" height="18" fill="#FFE3A3"/><line x1="-90" y1="' + majY + '" x2="700" y2="' + majY + '" stroke="#F4C866" stroke-width="1" stroke-dasharray="8 8"/>';
    if (route) {
      const p0 = 'M 150 -40 L 150 150';
      const p1 = 'M 150 150 L 300 150 L 300 390 L 450 390 L 450 470';
      s += '<path class="r-p0" d="' + p0 + '" fill="none" stroke="none"/>';
      s += '<path d="' + p1 + '" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>';
      s += '<path class="r-base" d="' + p1 + '" fill="none" stroke="#C9CDD3" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 9"/>';
      s += '<path class="r-p1" d="' + p1 + '" fill="none" stroke="#E4202D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
      // المطعم
      const lw = restName.length * 7.2 + 22;
      s += '<g transform="translate(150 150)" filter="url(#sh' + uid + ')">' +
        '<rect x="22" y="-14" width="' + lw + '" height="28" rx="14" fill="#fff"/>' +
        '<text x="' + (22 + lw / 2) + '" y="5" text-anchor="middle" font-size="12" font-weight="700" fill="#17181A" font-family="IBM Plex Sans Arabic, sans-serif">' + esc(restName) + '</text>' +
        '<circle r="18" fill="#E4202D" stroke="#fff" stroke-width="3"/>' + iconAt('store', -10, -10, 20, '#fff', 2) + '</g>';
      // موقع التوصيل
      s += '<g transform="translate(450 470)"><circle class="home-pulse" r="14" fill="rgba(23,24,26,.18)"><animate attributeName="r" values="12;34" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="2s" repeatCount="indefinite"/></circle>' +
        '<g filter="url(#sh' + uid + ')"><circle r="16" fill="#17181A" stroke="#fff" stroke-width="3"/>' + iconAt('home', -9, -9.5, 18, '#fff', 2) + '</g>' +
        '<g filter="url(#sh' + uid + ')"><rect x="-72" y="22" width="72" height="26" rx="13" fill="#fff"/><text x="-36" y="40" text-anchor="middle" font-size="11.5" font-weight="700" fill="#17181A" font-family="IBM Plex Sans Arabic, sans-serif">' + esc(C.city) + '</text></g></g>';
      // المندوب
      s += '<g class="driver" style="opacity:0"><g filter="url(#sh' + uid + ')"><circle r="19" fill="#fff"/><circle r="15.5" fill="#E4202D"/>' + iconAt('scooter', -10.5, -10.5, 21, '#fff', 1.9) + '</g></g>';
    }
    return s + '</svg>';
  }

  /* ---------- محاكاة الطلب والتتبع ---------- */
  const STEPS = [
    { t: 0, label: 'تم استلام طلبك', sub: 'وصل طلبك للمطعم', ic: 'receipt', eta: 30 },
    { t: 1500, label: 'تم قبول الطلب', sub: 'المطعم قبل طلبك', ic: 'check', eta: 28 },
    { t: 3500, label: 'المطعم يحضّر طلبك', sub: 'جاري تجهيز وجبتك', ic: 'store', eta: 22 },
    { t: 9000, label: 'المندوب استلم طلبك', sub: 'طلبك مع المندوب الحين', ic: 'bag', eta: 14 },
    { t: 10500, label: 'المندوب في الطريق إليك', sub: 'تقدر تتابع المندوب على الخريطة', ic: 'scooter', eta: 10 },
    { t: 22500, label: 'المندوب وصل', sub: 'المندوب عند موقع التوصيل', ic: 'pin', eta: 0 }
  ];
  const DRV0 = [3500, 8500], DRV1 = [10500, 22000], CALL_AT = 24000;

  const Sim = {
    t0: 0, raf: 0, step: -1, subs: new Set(), active: false,
    start() { this.t0 = performance.now(); this.step = -1; this.active = true; Voice.load(); this.loop(); },
    elapsed() { return this.active || S.order ? Math.min(performance.now() - this.t0, CALL_AT) : 0; },
    loop() {
      const e = performance.now() - this.t0;
      let s = 0;
      STEPS.forEach((st, i) => { if (e >= st.t) s = i; });
      if (s !== this.step) {
        this.step = s;
        if (S.order) S.order.step = s;
        if (s > 0) { SFX.notif(); }
        this.subs.forEach(f => f('step', s));
      }
      this.subs.forEach(f => f('tick', Math.min(e, CALL_AT)));
      if (e >= CALL_AT && !S.callTriggered) { S.callTriggered = true; Call.incoming(); }
      if (e < CALL_AT + 50) this.raf = requestAnimationFrame(() => this.loop());
      else this.active = false;
    },
    stop() { cancelAnimationFrame(this.raf); this.active = false; this.step = -1; }
  };

  /* ==========================================================
     الشاشات
     ========================================================== */

  /* ---------- الافتتاحية ---------- */
  VIEWS.splash = function (el) {
    el.classList.add('splash');
    el.dataset.sb = 'light';
    el.innerHTML = '<button class="skip-btn" type="button">Skip</button>';
    let done = false, started = false;
    const finish = () => {
      if (done) return; done = true;
      const home = build('home');
      appEl.insertBefore(home, el);
      stack = [{ name: 'home', el: home, how: 'root' }];
      el.classList.add('splash-out');
      chrome();
      setTimeout(() => el.remove(), 280);
    };
    $('.skip-btn', el).addEventListener('click', finish);

    // الحركة المطابقة للتسجيل: WebP متحرك شفاف (60 إطار/ث) مأخوذ من التسجيل المرجعي
    const playAnim = url => {
      if (started || done) return; started = true;
      const im = new Image();
      im.className = 'splash-anim';
      im.alt = '';
      im.draggable = false;
      im.onload = () => { el.appendChild(im); setTimeout(finish, C.splashAnimMs); };
      im.onerror = fallback;
      im.src = url;
    };
    // بديل في حال تعذر تحميل الحركة
    function fallback() {
      if (done) return;
      started = true;
      const box = document.createElement('div');
      box.className = 'splash-logo';
      box.innerHTML = '<div class="mover"><div class="reveal-word">' + logoImg() + '</div></div>';
      box.style.setProperty('--j', C.splashJFraction || .32);
      el.appendChild(box);
      setTimeout(finish, C.splashMs);
    }
    const src = C.assets.splashAnim;
    // تحميل الملف كـ blob حتى تبدأ الحركة من أول إطار لحظة ظهورها
    if (window.fetch && !/^file:/.test(location.protocol)) {
      fetch(src).then(r => { if (!r.ok) throw 0; return r.blob(); })
        .then(b => playAnim(URL.createObjectURL(b))).catch(() => playAnim(src));
    } else playAnim(src);
    setTimeout(() => { if (!started) fallback(); }, 3000);
  };

  /* ---------- الرئيسية ---------- */
  VIEWS.home = function (el) {
    const banners = [
      { cls: 'b1', t: 'وجبات باور وصلت جاهز', p: 'اطلب وجبات أعضاء باور الحين', img: MEALS['sireh-box'].image, go: 'burgerizzr' },
      { cls: 'b2', t: 'شاورما كلاسك X باور', p: 'بوكس صاروخ الأبراج', img: MEALS['saroukh-abraj'].image, go: 'shawarma-classic' },
      { cls: 'b3', t: 'برغرايززر X باور', p: 'بوكس زنجر شونق وسيريه بوكس', img: MEALS['zinger-shoung'].image, go: 'burgerizzr' }
    ];
    const chips = [['all', 'الكل'], ['power', 'وجبات باور'], ['shawarma', 'شاورما'], ['burger', 'برغر']];
    el.innerHTML =
      '<div class="home-head">' +
        '<div class="head-row">' +
          '<button class="loc-btn" data-loc><span class="brand-badge">' + logoImg() + '</span><span class="loc-text"><small>التوصيل إلى</small><strong>' + esc(C.city) + icon('chevDown') + '</strong></span></button>' +
          '<button class="icon-btn" data-cart aria-label="السلة">' + icon('bag') + '<span class="badge" data-cartbadge style="display:none">0</span></button>' +
        '</div>' +
        '<button class="search-bar" data-search>' + icon('search') + '<span>ابحث عن مطعم أو وجبة</span></button>' +
      '</div>' +
      '<div class="scroll">' +
        '<div class="chips">' + chips.map(c => '<button class="chip ' + (S.filter === c[0] ? 'on' : '') + '" data-chip="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>' +
        '<div class="banners">' + banners.map(b =>
          '<button class="banner ' + b.cls + '" data-rest="' + b.go + '"><h3>' + b.t + '</h3><p>' + b.p + '</p><span class="cta">اطلب الآن</span><div class="b-img">' + img(b.img, '') + '</div></button>').join('') + '</div>' +
        '<div class="dots">' + banners.map((b, i) => '<i class="' + (i ? '' : 'on') + '"></i>').join('') + '</div>' +
        '<div class="sec-title"><h2>وجبات باور</h2><button data-tabgo="offers">عرض الكل</button></div>' +
        '<div class="hmeals"></div>' +
        '<div class="sec-title"><h2>مطاعم باور</h2></div>' +
        '<div class="rlist"></div>' +
      '</div>' + tabbar('home');

    function paintLists() {
      const f = S.filter;
      const rests = C.restaurants.filter(r => f === 'all' || r.tags.includes(f));
      $('.hmeals', el).innerHTML = allMeals().filter(m => rests.some(r => r.id === m.restId)).map(m =>
        '<button class="hmeal press" data-meal="' + m.id + '">' + img(m.image, 'صورة الوجبة') +
        '<div class="t"><h4>' + esc(m.name) + '</h4><small>' + esc(REST[m.restId].name) + '</small><div class="price">' + money(m.price) + '</div></div></button>').join('');
      $('.rlist', el).innerHTML = rests.map(r =>
        '<button class="rcard press" data-rest="' + r.id + '"><div class="cover">' + img(r.cover, 'صورة المطعم') + '<span class="power-tag">X باور</span></div>' +
        '<div class="body">' + restLogo(r) + '<div><h3>' + esc(r.name) + '</h3><div class="meta"><span>' + esc(r.cuisine) + '</span><span>' + icon('clock') + r.eta + ' د</span></div></div></div></button>').join('');
    }
    paintLists();

    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.chip) { S.filter = t.dataset.chip; $$('.chip', el).forEach(c => c.classList.toggle('on', c === t)); paintLists(); }
      else if (t.dataset.meal) openMeal(t.dataset.meal);
      else if (t.dataset.rest) openRest(t.dataset.rest);
      else if (t.hasAttribute('data-cart')) push('cart');
      else if (t.hasAttribute('data-search')) push('search');
      else if (t.hasAttribute('data-loc')) toast('موقع التوصيل في التجربة: ' + C.city, 'pin');
      else if (t.dataset.tabgo) setRoot(t.dataset.tabgo);
    });
    bindTabs(el, 'home');

    // البنرات
    const bn = $('.banners', el), dots = $$('.dots i', el);
    let bi = 0;
    bn.addEventListener('scroll', () => {
      const w = bn.firstElementChild.offsetWidth + 10;
      bi = Math.round(Math.abs(bn.scrollLeft) / w);
      dots.forEach((d, i) => d.classList.toggle('on', i === bi));
    }, { passive: true });
    const iv = setInterval(() => {
      if (!el.isConnected) return clearInterval(iv);
      if (el.style.visibility === 'hidden') return;
      bi = (bi + 1) % dots.length;
      const w = bn.firstElementChild.offsetWidth + 10;
      bn.scrollTo({ left: -bi * w, behavior: 'smooth' });
    }, 4200);
    el._destroy = () => clearInterval(iv);
    el._refresh = () => paintCart(el);
    paintCart(el);
  };

  /* ---------- البحث ---------- */
  VIEWS.search = function (el) {
    el.innerHTML = '<div class="search-head"><button class="back-btn" data-back>' + icon('chevRight') + '</button><div class="field">' + icon('search') + '<input type="search" placeholder="ابحث عن مطعم أو وجبة" autocomplete="off"></div></div><div class="scroll" style="background:#fff"></div>';
    const inp = $('input', el), list = $('.scroll', el);
    function paint() {
      const q = inp.value.trim();
      const res = allMeals().filter(m => !q || m.name.includes(q) || REST[m.restId].name.includes(q) || (REST[m.restId].nameEn || '').toLowerCase().includes(q.toLowerCase()));
      list.innerHTML = res.length ? res.map(m => '<button class="sres" data-meal="' + m.id + '">' + img(m.image, '') + '<div><b>' + esc(m.name) + '</b><small>' + esc(REST[m.restId].name) + ' · ' + fmt(m.price) + ' ' + C.currency + '</small></div></button>').join('')
        : '<div class="empty"><div class="circle">' + icon('search') + '</div><h3>ما لقينا نتائج</h3><p>جرّب تبحث باسم الوجبة أو المطعم</p></div>';
    }
    inp.addEventListener('input', paint);
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-back')) pop();
      else if (t.dataset.meal) openMeal(t.dataset.meal);
    });
    paint();
  };

  /* ---------- المطعم ---------- */
  VIEWS.restaurant = function (el, p) {
    const r = REST[p.id];
    el.dataset.sb = 'light';
    el.innerHTML =
      '<div class="rest-compact"><span>' + esc(r.name) + '</span></div>' +
      '<div class="float-btns"><button class="round-w" data-back aria-label="رجوع">' + icon('chevRight') + '</button><div style="display:flex;gap:8px"><button class="round-w" data-share aria-label="مشاركة">' + icon('share') + '</button><button class="round-w" data-search aria-label="بحث">' + icon('search') + '</button></div></div>' +
      '<div class="scroll">' +
        '<div class="rest-hero">' + img(r.cover, 'صورة المطعم') + '</div>' +
        '<div class="rest-info">' + restLogo(r) + '<h1>' + esc(r.name) + '</h1><div class="sub">' + esc(r.cuisine) + '</div>' +
          '<div class="rest-stats"><div><b>' + r.eta + ' د</b>وقت التوصيل</div><div><b>' + fmt(C.deliveryFee) + '</b>رسوم التوصيل</div><div><b>' + esc(C.city) + '</b>التوصيل إلى</div></div>' +
        '</div>' +
        '<div class="menu-tabs">' + r.sections.map((s, i) => '<button class="' + (i ? '' : 'on') + '" data-sec="' + i + '">' + esc(s.title) + '</button>').join('') + '</div>' +
        r.sections.map((s, i) => '<section class="menu-sec" data-secid="' + i + '"><h2>' + esc(s.title) + '</h2>' + s.meals.map(m => mealCard(m)).join('') + '</section>').join('') +
        '<div style="height:110px"></div>' +
      '</div>';

    function mealCard(m) {
      const inCart = S.cart.filter(c => c.mealId === m.id).reduce((a, c) => a + c.qty, 0);
      return '<button class="mcard press" data-meal="' + m.id + '"><div style="position:relative">' + img(m.image, 'ضع صورة الوجبة الأصلية هنا') +
        (inCart ? '<span class="add"><span class="q">' + inCart + '</span></span>' : '') + '</div>' +
        '<div class="t"><div class="tr"><h3>' + esc(m.name) + '</h3><div class="price">' + fmt(m.price) + ' ' + C.currency + '</div></div><p>' + esc(m.desc) + '</p></div></button>';
    }

    const sc = $('.scroll', el), compact = $('.rest-compact', el);
    sc.addEventListener('scroll', () => {
      const on = sc.scrollTop > 170;
      compact.classList.toggle('on', on);
      el.dataset.sb = on ? 'dark' : 'light';
      chrome();
    }, { passive: true });

    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-back')) pop();
      else if (t.hasAttribute('data-search')) push('search');
      else if (t.hasAttribute('data-share')) shareSite();
      else if (t.dataset.meal) openMeal(t.dataset.meal);
      else if (t.dataset.sec) {
        $$('.menu-tabs button', el).forEach(b => b.classList.toggle('on', b === t));
        const sec = $('[data-secid="' + t.dataset.sec + '"]', el);
        sc.scrollTo({ top: sec.offsetTop - 60, behavior: 'smooth' });
      }
    });
    el._refresh = () => {
      r.sections.forEach((s, i) => {
        const sec = $('[data-secid="' + i + '"]', el);
        sec.innerHTML = '<h2>' + esc(s.title) + '</h2>' + s.meals.map(m => mealCard(m)).join('');
      });
      paintCart(el, { noTab: true, rest: r.id });
    };
    paintCart(el, { noTab: true, rest: r.id });
  };

  /* ---------- تفاصيل الوجبة ---------- */
  VIEWS.meal = function (el, p) {
    const m = MEALS[p.mealId], r = REST[m.restId];
    const groups = groupsOf(m), addons = addonsOf(m);
    const st = { qty: 1, add: new Set(groups.filter(g => g.def).map(g => g.def)) };
    const arDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    const groupSub = g => g.required ? '<small class="req">' + icon('check') + 'مطلوب</small>'
      : '<small>اختياري' + (g.max ? ' يمكنك اضافة ' + (g.maxLabel || arDigits(g.max) + ' خيارات') : '') + '</small>';
    const priceTxt = v => v ? '+ ' + fmt(v) + ' ' + C.currency : 'مجاني';
    el.classList.add('meal-view');
    el.innerHTML =
      '<div class="mv-dim" data-close></div>' +
      '<div class="mv-sheet">' +
        '<div class="mv-bar"><span>' + esc(m.name) + '</span></div>' +
        '<button class="mv-close" data-close aria-label="إغلاق">' + icon('x') + '</button>' +
        '<div class="scroll">' +
          '<div class="mv-hero">' + img(m.image, 'صورة الوجبة') + '</div>' +
          '<div class="mv-head">' +
            '<h1>' + esc(m.name) + '</h1>' +
            '<p class="mv-desc">' + esc(m.desc) + '</p>' +
            '<button class="mv-more" data-more><span>اظهار التفاصيل</span>' + icon('chevDown') + '</button>' +
          '</div>' +
          groups.map(g =>
            '<section class="mv-group" data-group="' + g.id + '"><h3>' + esc(g.title) + '</h3>' + groupSub(g) +
            g.options.map(o => '<button class="mv-opt" data-opt="' + o.id + '" data-g="' + g.id + '"><span class="n">' + esc(o.name) + '</span><span class="p">' + priceTxt(o.price) + '</span><span class="' + (g.style === 'check' ? 'chk' : 'radio') + '">' + (g.style === 'check' ? icon('check') : '') + '</span></button>').join('') +
            '</section>').join('') +
          '<section class="mv-group"><h3>ملاحظات الطلب</h3><small>اختياري</small><textarea class="notes" maxlength="120" placeholder="مثال: بدون بصل، صوص زيادة…"></textarea></section>' +
          '<div style="height:120px"></div>' +
        '</div>' +
        '<div class="mv-foot"><div class="mv-stepper"><button data-dec aria-label="نقصان">' + icon('minus') + '</button><span class="v">1</span><button data-inc aria-label="زيادة">' + icon('plus') + '</button></div>' +
        '<button class="mv-add" data-addcart><span>إضافة للسلة</span><span class="tot"></span></button></div>' +
      '</div>';

    const unit = () => m.price + addons.filter(a => st.add.has(a.id)).reduce((s, a) => s + a.price, 0);
    function paint() {
      $('.mv-stepper .v', el).innerHTML = '<span class="tick">' + st.qty + '</span>';
      $('[data-dec]', el).classList.toggle('off', st.qty <= 1);
      $('.tot', el).innerHTML = fmt(unit() * st.qty) + ' ' + C.currency;
      $$('.mv-opt', el).forEach(o => o.classList.toggle('on', st.add.has(o.dataset.opt)));
    }
    paint();
    const msc = $('.scroll', el), bar = $('.mv-bar', el);
    msc.addEventListener('scroll', () => bar.classList.toggle('on', msc.scrollTop > 160), { passive: true });
    // الوصف: سطرين + عرض المزيد (يختفي إذا الوصف قصير)
    requestAnimationFrame(() => {
      const d = $('.mv-desc', el);
      if (d.scrollHeight <= d.clientHeight + 2) $('.mv-more', el).style.display = 'none';
    });

    el.addEventListener('click', e => {
      const t = e.target.closest('[data-close],button'); if (!t) return;
      if (t.hasAttribute('data-close')) pop();
      else if (t.hasAttribute('data-more')) { $('.mv-desc', el).classList.toggle('open'); t.classList.toggle('open'); t.firstChild.textContent = t.classList.contains('open') ? 'إخفاء التفاصيل' : 'اظهار التفاصيل'; }
      else if (t.dataset.opt) {
        const id = t.dataset.opt, g = groups.find(x => x.id === t.dataset.g);
        if (st.add.has(id)) { if (!g.required) st.add.delete(id); }
        else {
          if (g.type === 'single') g.options.forEach(o => st.add.delete(o.id));
          else if (g.max && g.options.filter(o => st.add.has(o.id)).length >= g.max) return;
          st.add.add(id);
        }
        paint();
      }
      else if (t.hasAttribute('data-inc')) { if (st.qty < 20) st.qty++; paint(); }
      else if (t.hasAttribute('data-dec')) { if (st.qty > 1) st.qty--; paint(); }
      else if (t.hasAttribute('data-addcart')) {
        const doAdd = () => {
          const note = $('.notes', el).value.trim();
          const ids = addons.filter(a => st.add.has(a.id)).map(a => a.id);
          const key = m.id + '|' + ids.join(',') + '|' + note;
          const ex = S.cart.find(c => c.key === key);
          if (ex) ex.qty += st.qty;
          else S.cart.push({ key, mealId: m.id, restId: r.id, qty: st.qty, addons: ids, note, unit: unit() });
          SFX.add(); SFX.vibrate(12);
          toast('تمت الإضافة للسلة');
          pop();
        };
        if (cartRest() && cartRest() !== r.id) {
          confirmBox('بدء سلة جديدة؟', 'سلتك فيها وجبات من مطعم ثاني. تبي تفرّغها وتضيف هذي الوجبة؟', 'سلة جديدة', () => { S.cart = []; doAdd(); });
        } else doAdd();
      }
    });
    Notif.once('pickMeal', 550);
  };

  /* ---------- السلة ---------- */
  VIEWS.cart = function (el) {
    el.innerHTML = '<div class="topbar"><button class="back-btn" data-back>' + icon('chevRight') + '</button><h1>السلة</h1><span class="sp"></span></div><div class="scroll"></div><div class="foot-bar"></div>';
    const sc = $('.scroll', el), foot = $('.foot-bar', el);
    function paint() {
      if (!S.cart.length) {
        sc.innerHTML = '<div class="empty"><div class="circle">' + icon('bag') + '</div><h3>سلتك فاضية</h3><p>أضف وجبات باور وارجع هنا</p><button class="btn-main center" data-browse>تصفح المطاعم</button></div>';
        foot.style.display = 'none';
        return;
      }
      const r = REST[cartRest()];
      const sub = cartSub();
      sc.innerHTML =
        '<div class="cart-rest">' + restLogo(r) + '<div><b>' + esc(r.name) + '</b><small>توصيل خلال ' + r.eta + ' دقيقة</small></div></div>' +
        '<div class="card-box"><h3>طلبك</h3>' + S.cart.map(c => {
          const m = MEALS[c.mealId];
          const ex = addonsOf(m).filter(a => c.addons.includes(a.id)).map(a => a.name);
          if (c.note) ex.push('ملاحظة: ' + c.note);
          return '<div class="citem" data-key="' + esc(c.key) + '">' + img(m.image, '') +
            '<div class="info"><h4>' + esc(m.name) + '</h4>' + (ex.length ? '<div class="ex">' + esc(ex.join(' · ')) + '</div>' : '') +
            '<div class="row"><span class="price">' + money(c.unit * c.qty) + '</span>' +
            '<div class="stepper sm"><button data-inc aria-label="زيادة">' + icon('plus') + '</button><span class="v">' + c.qty + '</span>' +
            '<button data-dec class="' + (c.qty === 1 ? 'trash-btn' : '') + '" aria-label="' + (c.qty === 1 ? 'حذف' : 'نقصان') + '">' + icon(c.qty === 1 ? 'trash' : 'minus') + '</button></div></div></div></div>';
        }).join('') +
        '<button class="add-more" data-more>' + icon('plus') + 'إضافة وجبات أخرى</button></div>' +
        '<div class="card-box"><h3>ملخص الطلب</h3>' +
          '<div class="sum-row"><span>المجموع الفرعي</span><span>' + money(sub) + '</span></div>' +
          '<div class="sum-row"><span>رسوم التوصيل</span><span>' + money(C.deliveryFee) + '</span></div>' +
          '<div class="sum-row total"><span>الإجمالي</span><span>' + money(sub + C.deliveryFee) + '</span></div></div>' +
        '<div style="height:110px"></div>';
      foot.style.display = '';
      foot.innerHTML = '<button class="btn-main" data-next><span>متابعة الطلب</span><span>' + money(sub + C.deliveryFee).replace('class="cur"', 'class="cur" style="color:inherit;opacity:.85"') + '</span></button>';
    }
    paint();
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-back')) return pop();
      if (t.hasAttribute('data-browse')) { stack.length > 1 && popTo(stack[0].name) || pop(); return; }
      if (t.hasAttribute('data-more')) {
        const rid = cartRest();
        const idx = stack.findIndex(s => s.name === 'restaurant' && s.params.id === rid);
        if (idx >= 0) popTo('restaurant'); else { pop(); setTimeout(() => openRest(rid), 60); }
        return;
      }
      if (t.hasAttribute('data-next')) return push('location');
      const row = t.closest('.citem'); if (!row) return;
      const c = S.cart.find(x => x.key === row.dataset.key); if (!c) return;
      if (t.hasAttribute('data-inc')) { c.qty = Math.min(20, c.qty + 1); paint(); }
      else if (t.hasAttribute('data-dec')) {
        if (c.qty > 1) { c.qty--; paint(); }
        else { row.classList.add('removing'); setTimeout(() => { S.cart = S.cart.filter(x => x !== c); paint(); }, 330); }
      }
    });
    el._refresh = paint;
    Notif.once('cart', 650);
  };

  /* ---------- تأكيد موقع التوصيل ---------- */
  VIEWS.location = function (el) {
    el.innerHTML =
      '<div class="topbar"><button class="back-btn" data-back>' + icon('chevRight') + '</button><h1>موقع التوصيل</h1><span class="sp"></span></div>' +
      '<div class="map loc-map">' + mapSVG(false) + '<span class="pulse-ring"></span><span class="center-pin">' + icon('pinFill') + '</span></div>' +
      '<div class="sheet-card"><div class="grabber"></div><h2>تأكيد موقع التوصيل</h2>' +
        '<div class="addr"><span class="pinb">' + icon('pin') + '</span><div><b>' + esc(C.city) + '</b><small>المملكة العربية السعودية</small></div></div>' +
        '<div class="note-small">' + icon('info') + '<span>موقع افتراضي للتجربة — ما نحتاج موقعك الحقيقي ولا أي بيانات شخصية.</span></div>' +
        '<button class="btn-main center" data-ok>تأكيد الموقع</button></div>';
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-back')) pop();
      else if (t.hasAttribute('data-ok')) push('checkout');
    });
  };

  /* ---------- إتمام الطلب ---------- */
  VIEWS.checkout = function (el) {
    el.classList.add('co-view');
    el.innerHTML =
      '<div class="mv-dim"></div>' +
      '<div class="co-sheet">' +
        '<div class="co-head"><button class="co-back" data-back aria-label="رجوع">' + icon('chevRight') + '</button><h1>إتمام الطلب</h1></div>' +
        '<div class="scroll"></div>' +
        '<div class="co-foot"></div>' +
      '</div>';
    const sc = $('.scroll', el), foot = $('.co-foot', el);
    const ui = { items: false, cutlery: false };
    const vatOf = t => t * 15 / 115;

    function fieldHtml(state, val) {
      if (state === 'applied') return '<button class="cf-x" data-clear aria-label="إزالة الكود">' + icon('x') + '</button><span class="cf-val">' + esc(C.promoCode) + '</span>';
      if (state === 'edit') return '<button class="cf-apply" data-capply ' + (val ? '' : 'disabled') + '>تطبيق</button><span class="cf-val">' + esc(val) + '</span><span class="caret"></span>';
      return '<span class="cf-ph">أدخل رمز الكوبون</span>';
    }
    function paint() {
      if (!S.cart.length) { sc.innerHTML = '<div class="empty"><div class="circle">' + icon('bag') + '</div><h3>سلتك فاضية</h3></div>'; foot.innerHTML = ''; return; }
      const sub = cartSub(), total = sub + C.deliveryFee, ap = S.couponApplied;
      const n = cartCount();
      sc.innerHTML =
        '<div class="co-map map">' + mapSVG(false) + '<span class="co-pin">' + icon('homeFill') + '</span><span class="co-dot"></span></div>' +
        '<div class="co-body">' +
          '<h2 class="co-h">التوصيل إلى</h2>' +
          '<div class="co-card co-addr"><span class="ic-l">' + icon('homeFill') + '</span><div class="tx"><b>' + esc(C.city) + '</b><small>المملكة العربية السعودية · موقع افتراضي</small></div><button class="co-change" data-change>تغيير' + icon('chevLeft') + '</button></div>' +
          '<h2 class="co-h">وقت التوصيل</h2>' +
          '<div class="co-times"><div class="co-time on"><b>' + iconBolt() + 'الآن</b><small>يصل خلال 20 - 30 د تقريبًا</small></div>' +
            '<div class="co-time off"><b>' + icon('clock') + 'التوصيل لاحقاً</b><small>غير متاح لهذا المطعم</small>' + icon('chevLeft') + '</div></div>' +
          '<h2 class="co-h">طريقة الدفع</h2>' +
          '<div class="co-card co-pay"><span class="apay-badge">' + APPLE + 'Pay</span><div class="tx"><b>Apple Pay</b><small>دفع تجريبي — ما يتم خصم أي مبلغ</small></div><button class="co-change" data-paychange>تغيير</button></div>' +
          '<h2 class="co-h co-coupon-h">' + icon('tag') + 'رمز الكوبون</h2>' +
          '<div class="co-card cf ' + (ap ? 'applied' : 'hint-glow') + '" data-cfield>' + fieldHtml(ap ? 'applied' : 'idle', '') + '</div>' +
          '<div class="cf-msg ' + (ap ? 'ok' : '') + '">' + (ap ? icon('check') + '<span>' + C.cashbackMsg + '</span>' : '') + '</div>' +
        '</div>' +
        '<button class="co-items-row" data-items><span>المنتجات ( ' + n + ' )</span><span class="tg">' + (ui.items ? 'إخفاء' : 'أظهر') + icon(ui.items ? 'chevDown' : 'chevDown') + '</span></button>' +
        '<div class="co-items ' + (ui.items ? 'open' : '') + '"><div>' + S.cart.map(c => '<div class="mini-item"><span>' + c.qty + ' × ' + esc(MEALS[c.mealId].name) + '</span><span>' + money(c.unit * c.qty) + '</span></div>').join('') + '</div></div>' +
        '<div class="co-body">' +
          '<div class="co-card co-cutlery"><span class="ic-l">' + icon('note') + '</span><div class="tx"><b>بدون أدوات طعام</b><small>ساهم في تقليل النفايات</small></div><button class="switch ' + (ui.cutlery ? 'on' : '') + '" data-cutlery aria-label="بدون أدوات طعام"></button></div>' +
          '<div class="co-sum">' +
            '<div class="sum-row"><span>المجموع الفرعي</span><span>' + money(sub) + '</span></div>' +
            '<div class="sum-row"><span>رسوم التوصيل</span><span>' + money(C.deliveryFee) + '</span></div>' +
            '<div class="sum-row"><span>ضريبة القيمة المضافة (15.0%)</span><span>' + money(vatOf(total)) + '</span></div>' +
            (ap ? '<div class="sum-row"><span>الكود الترويجي</span><span class="ok">' + icon('check') + C.promoCode + '</span></div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="kb-spacer"></div>';
      foot.innerHTML = '<div class="co-total"><b>المجموع الكلي <span class="vbadge">' + icon('check') + '</span></b><span>' + money(total) + '</span></div>' +
        '<button class="co-place apay ' + (ap ? 'hint-glow' : '') + '" data-place><span>الدفع باستخدام</span><span class="apay-mark">' + (APPLE ? APPLE + 'Pay' : 'Apple Pay') + '</span></button>';
    }
    function iconBolt() { return '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 2 4.5 13.5h6L9.5 22l9-11.5h-6z"/></svg>'; }
    paint();

    // ربط الكيبورد بخانة الكوبون داخل الصفحة
    const couponUI = {
      render(state, val) { const f = $('[data-cfield]', el); if (!f) return; f.className = 'co-card cf ' + (state === 'edit' ? 'editing' : state === 'applied' ? 'applied' : 'hint-glow'); f.innerHTML = fieldHtml(state, val); },
      msg(kind) {
        const m = $('.cf-msg', el); if (!m) return;
        m.className = 'cf-msg ' + (kind || '');
        m.innerHTML = kind === 'ok' ? icon('check') + '<span>' + C.cashbackMsg + '</span>'
          : kind === 'err' ? icon('info') + '<span>الكود غير صحيح، تأكد من الكود وحاول مرة ثانية.</span>'
          : kind === 'need' ? icon('info') + '<span>أضف كود ' + C.promoCode + ' قبل تأكيد الطلب</span>' : '';
        if (kind === 'err' || kind === 'need') { const f = $('[data-cfield]', el); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); }
      },
      reveal(on) {
        $('.kb-spacer', el).style.height = on ? '300px' : '0px';
        if (on) setTimeout(() => { const f = $('[data-cfield]', el); sc.scrollTo({ top: f.offsetTop - 150, behavior: 'smooth' }); }, 60);
      },
      done() { paint(); }
    };

    el.addEventListener('click', e => {
      const t = e.target.closest('button, [data-cfield]');
      // الضغط خارج خانة الكوبون يقفل الكيبورد
      if (Coupon.isOpen() && (!t || !t.closest('[data-cfield]'))) { Coupon.close(); if (!t || !t.hasAttribute('data-place')) return; }
      if (!t) return;
      if (t.hasAttribute('data-back')) { Coupon.close(); pop(); }
      else if (t.hasAttribute('data-capply')) { e.stopPropagation(); Coupon.apply(); }
      else if (t.hasAttribute('data-clear')) { e.stopPropagation(); S.couponApplied = false; paint(); }
      else if (t.hasAttribute('data-cfield')) { if (!S.couponApplied) Coupon.open(couponUI); }
      else if (t.hasAttribute('data-paychange')) toast('طريقة الدفع في التجربة: Apple Pay (تجريبي)', 'wallet');
      else if (t.hasAttribute('data-change')) toast('موقع التوصيل في التجربة: ' + C.city, 'pin');
      else if (t.hasAttribute('data-items')) { ui.items = !ui.items; const box = $('.co-items', el); box.classList.toggle('open', ui.items); t.querySelector('.tg').innerHTML = (ui.items ? 'إخفاء' : 'أظهر') + icon('chevDown'); t.classList.toggle('open', ui.items); }
      else if (t.hasAttribute('data-cutlery')) { ui.cutlery = !ui.cutlery; t.classList.toggle('on', ui.cutlery); }
      else if (t.hasAttribute('data-place')) {
        if (!S.couponApplied) {
          couponUI.msg('need'); SFX.error(); SFX.vibrate(40);
          const f = $('[data-cfield]', el); sc.scrollTo({ top: f.offsetTop - 160, behavior: 'smooth' });
          return;
        }
        placeOrder();
      }
    });
    el._refresh = paint;
    el._destroy = () => Coupon.close();
    Notif.once('checkout', 700);
  };

  function placeOrder() {
    const sub = cartSub();
    S.order = {
      no: String(Math.floor(7000000000 + Math.random() * 999999999)), time: Date.now(),
      restId: cartRest(),
      items: S.cart.map(c => Object.assign({}, c)),
      sub, fee: C.deliveryFee, total: sub + C.deliveryFee, step: 0, accepted: false
    };
    S.cart = [];
    resetTo('waiting');
  }

  /* ---------- كيبورد iOS لخانة الكوبون ---------- */
  const Coupon = (function () {
    let kb = null, catcher = null, val = '', mode = 'abc', ui = null, applied = false, keyHandler = null;
    const ABC = [['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'], ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'], ['#shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '#back'], ['#123', '#space', '#done']];
    const NUM = [['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'], ['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'], ['#sym', '.', ',', '?', '!', "'", '#back'], ['#abc', '#space', '#done']];
    const target = () => C.promoCode.toUpperCase();
    const isLit = k => target().includes(k);

    function open(u) {
      if (kb) return;
      ui = u; val = ''; mode = 'abc'; applied = false;
      const ov = $('#overlay');
      kb = document.createElement('div'); kb.className = 'kb kb-float';
      ov.append(kb);
      paintKb();
      ui.render('edit', val); ui.msg(''); ui.reveal(true);
      keyHandler = e => {
        if (applied) return;
        if (e.key === 'Backspace') { e.preventDefault(); press('#back'); }
        else if (e.key === 'Enter') { e.preventDefault(); apply(); }
        else if (e.key === 'Escape') close();
        else if (/^[a-zA-Z0-9]$/.test(e.key)) { e.preventDefault(); press(e.key.toUpperCase()); }
      };
      document.addEventListener('keydown', keyHandler);
      Notif.once('couponOpen', 500);
    }
    function close() {
      if (!kb) return;
      document.removeEventListener('keydown', keyHandler);
      const k = kb; kb = null;
      k.classList.add('out');
      setTimeout(() => k.remove(), 320);
      if (ui) { if (!applied) { ui.render(S.couponApplied ? 'applied' : 'idle', ''); } ui.reveal(false); }
    }
    function paintKb() {
      const rows = mode === 'abc' ? ABC : NUM;
      kb.innerHTML = rows.map((row, ri) => '<div class="kb-row r' + (ri + 1) + '">' + row.map(k => keyHtml(k)).join('') + '</div>').join('') +
        '<div class="kb-bottom">' + icon('globe') + icon('mic') + '</div>';
      $$('.key', kb).forEach(b => {
        b.addEventListener('pointerdown', () => {
          b.classList.add('down');
          if (b.dataset.k.length === 1) { const pp = document.createElement('span'); pp.className = 'pop'; pp.textContent = b.dataset.k; b.appendChild(pp); }
        });
        const up = () => { b.classList.remove('down'); const pp = $('.pop', b); pp && pp.remove(); };
        b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
        b.addEventListener('click', () => press(b.dataset.k));
      });
    }
    function keyHtml(k) {
      if (k.length === 1) return '<button class="key ' + (isLit(k) ? 'lit' : 'dim-k') + '" data-nosnd data-k="' + esc(k) + '">' + esc(k) + '</button>';
      const map = {
        '#shift': ['fn', icon('shift')], '#back': ['fn', icon('backspace')],
        '#123': ['fn wide' + (mode === 'abc' && val === target().slice(0, 1) && target().length > 1 && /\d/.test(target()[1]) ? ' lit' : ''), '123'],
        '#abc': ['fn wide', 'ABC'], '#sym': ['fn wide', '#+='], '#space': ['space', 'space'], '#done': ['ret', 'done']
      };
      const m = map[k];
      return '<button class="key ' + m[0] + '" data-nosnd data-k="' + k + '">' + m[1] + '</button>';
    }
    function press(k) {
      if (!kb || applied) return;
      SFX.key();
      if (k === '#back') val = val.slice(0, -1);
      else if (k === '#123') { mode = 'num'; paintKb(); return; }
      else if (k === '#abc') { mode = 'abc'; paintKb(); return; }
      else if (k === '#shift' || k === '#sym' || k === '#space') return;
      else if (k === '#done') { apply(); return; }
      else if (k.length === 1 && val.length < 12) val += k.toUpperCase();
      ui.render('edit', val); ui.msg('');
      if (val === target()) { const ab = $('[data-capply]'); ab && ab.classList.add('hint-glow'); Notif.once('typed', 250); }
      if (mode === 'abc') paintKb();
    }
    function apply() {
      if (!kb || applied || !val) return;
      if (val === target()) {
        applied = true; S.couponApplied = true;
        ui.render('applied', val); ui.msg('ok'); toast('تم تطبيق الكود بنجاح.');
        $$('.key', kb).forEach(k => k.classList.add('dim-k'));
        SFX.success(); SFX.vibrate([20, 40, 30]);
        setTimeout(() => { close(); ui.done(); Notif.once('applied', 400); }, 900);
      } else {
        ui.msg('err'); SFX.error(); SFX.vibrate(60);
      }
    }
    return { open, close, apply, isOpen: () => !!kb };
  })();

  /* ---------- انتظار قبول المطعم ---------- */
  VIEWS.waiting = function (el) {
    el.classList.add('wt-view');
    const r = REST[S.order.restId];
    const d = new Date(S.order.time || Date.now());
    const h = d.getHours(), when = d.getDate() + '/' + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + '، ' + (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + (h < 12 ? 'ص' : 'م');
    const R = 128, CIRC = 2 * Math.PI * R;
    el.innerHTML =
      '<div class="mv-dim"></div>' +
      '<div class="wt-sheet">' +
        '<div class="wt-head"><button class="wt-x" data-x aria-label="إغلاق">' + icon('x') + '</button>' +
          '<div class="wt-title"><b>طلب #' + S.order.no + '</b><button class="wt-copy" data-copyno aria-label="نسخ رقم الطلب">' + icon('copy') + '</button></div>' +
          '<small>' + esc(r.name) + ' · ' + when + '</small></div>' +
        '<div class="wt-ring"><svg viewBox="0 0 272 272"><circle class="bg" cx="136" cy="136" r="' + R + '"/><circle class="fg" cx="136" cy="136" r="' + R + '" stroke-dasharray="' + CIRC.toFixed(1) + '" stroke-dashoffset="0"/></svg>' +
          '<div class="wt-center"><span class="wt-num">5:00</span></div></div>' +
        '<p class="wt-msg">يرجى انتظار قبول المطعم</p>' +
      '</div>';
    // عدّاد 5:00 مثل التطبيق، والقبول يصير بعد ثوانٍ
    let left = 300;
    const num = $('.wt-num', el), fg = $('.fg', el);
    requestAnimationFrame(() => el.classList.add('ready'));
    const iv = T.every(() => {
      left--;
      num.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }, 1000);
    T.set(() => {
      T.stop(iv);
      el.classList.add('accepted');
      $('.wt-center', el).innerHTML = '<span class="wt-ok">' + icon('check') + '</span>';
      $('.wt-msg', el).textContent = 'تم قبول طلبك';
      SFX.accept(); SFX.vibrate([25, 50, 25]);
      S.order.accepted = true;
      T.set(() => { Sim.start(); replaceTop('order'); }, 1600);
    }, C.waitingSeconds * 1000);
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-copyno')) copyText(S.order.no).then(() => toast('تم نسخ رقم الطلب'));
      else if (t.hasAttribute('data-x')) toast('طلبك بانتظار قبول المطعم', 'clock');
    });
  };

  /* ---------- تفاصيل الطلب بعد القبول ---------- */
  function fmtTime(d) { const h = d.getHours(); return (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + (h < 12 ? 'ص' : 'م'); }
  function orderHead() {
    const o = S.order, r = REST[o.restId], d = new Date(o.time || Date.now());
    const when = d.getDate() + '/' + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + '، ' + fmtTime(d);
    return '<div class="wt-head"><button class="wt-x" data-x aria-label="إغلاق">' + icon('x') + '</button>' +
      '<div class="wt-title"><b>طلب #' + o.no + '</b><button class="wt-copy" data-copyno aria-label="نسخ رقم الطلب">' + icon('copy') + '</button></div>' +
      '<small>' + esc(r.name) + ' · ' + when + '</small></div>';
  }
  VIEWS.order = function (el) {
    const o = S.order;
    el.classList.add('od-view');
    const t0 = new Date(o.time || Date.now());
    const eta1 = new Date(t0.getTime() + 20 * 60000), eta2 = new Date(t0.getTime() + 30 * 60000);
    let open = false;
    el.innerHTML =
      '<div class="mv-dim"></div>' +
      '<div class="wt-sheet od-sheet">' + orderHead() +
        '<div class="scroll">' +
          '<div class="od-top"><small>وقت التوصيل المتوقع</small><b>' + fmtTime(eta1) + ' - ' + fmtTime(eta2) + '</b>' +
            '<div class="od-steps">' +
              '<div class="od-st" data-i="0"><span class="c">' + icon('bag') + '</span><span class="l">يتم التحضير</span></div>' +
              '<div class="od-bar"><i></i></div>' +
              '<div class="od-st" data-i="1"><span class="c">' + icon('scooter') + '</span><span class="l">في الطريق</span></div>' +
              '<div class="od-bar"><i></i></div>' +
              '<div class="od-st" data-i="2"><span class="c">' + icon('pinFill') + '</span><span class="l">تم التوصيل</span></div>' +
            '</div></div>' +
          '<button class="co-items-row od-items-row" data-items><span>المنتجات ( ' + o.items.reduce((a, c) => a + c.qty, 0) + ' )</span><span class="tg">عرض' + icon('chevDown') + '</span></button>' +
          '<div class="co-items"><div>' + o.items.map(c => '<div class="mini-item"><span>' + c.qty + ' × ' + esc(MEALS[c.mealId].name) + '</span><span>' + money(c.unit * c.qty) + '</span></div>').join('') + '</div></div>' +
          '<div class="co-body">' +
            '<h2 class="co-h">طريقة الدفع</h2>' +
            '<div class="co-card co-pay"><span class="apay-badge">' + APPLE + 'Pay</span><div class="tx"><b>Apple Pay</b><small>دفع تجريبي — ما تم خصم أي مبلغ</small></div><span class="od-paid">مدفوع</span></div>' +
            '<div class="co-sum">' +
              '<div class="sum-row"><span>المجموع الفرعي</span><span>' + money(o.sub) + '</span></div>' +
              '<div class="sum-row"><span>رسوم التوصيل</span><span>' + money(o.fee) + '</span></div>' +
              '<div class="sum-row"><span>ضريبة القيمة المضافة (15.0%)</span><span>' + money(o.total * 15 / 115) + '</span></div>' +
              '<div class="sum-row"><span>استرداد نقدي</span><span>' + money(1) + '</span></div>' +
            '</div>' +
          '</div>' +
          '<div style="height:170px"></div>' +
        '</div>' +
        '<div class="co-foot od-foot"><div class="co-total"><b>المجموع الكلي</b><span>' + money(o.total) + '</span></div>' +
          '<button class="od-track" data-trackmap>' + iconNav() + 'تتبع الطلب</button></div>' +
      '</div>';
    function iconNav() { return '<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 3.5 3.5 10.6l7.2 2.7 2.7 7.2z"/></svg>'; }

    // حالة التقدّم حسب محاكاة الطلب
    function paint(step, e) {
      const phase = step >= 5 ? 2 : step >= 3 ? 1 : 0;
      $$('.od-st', el).forEach((n, i) => { n.classList.toggle('on', i <= phase); n.classList.toggle('cur', i === phase); });
      const bars = $$('.od-bar i', el);
      const p0 = phase > 0 ? 1 : clamp(0.15 + (e || 0) / 9000 * 0.6, 0, .75);
      const p1 = phase > 1 ? 1 : phase === 1 ? clamp(0.1 + ((e || 0) - DRV1[0]) / (DRV1[1] - DRV1[0]) * 0.85, 0.1, .95) : 0;
      bars[0].style.transform = 'scaleX(' + p0 + ')';
      bars[1].style.transform = 'scaleX(' + p1 + ')';
    }
    const e0 = Sim.elapsed();
    let s0 = 0; STEPS.forEach((st, i) => { if (e0 >= st.t) s0 = i; });
    paint(s0, e0);
    let lastStep = s0, lastPaint = 0;
    const sub = (type, v) => {
      if (type === 'step') { lastStep = v; paint(v, Sim.elapsed()); }
      else if (type === 'tick' && v - lastPaint > 300) { lastPaint = v; paint(lastStep, v); }
    };
    Sim.subs.add(sub);
    el._destroy = () => Sim.subs.delete(sub);

    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-copyno')) copyText(o.no).then(() => toast('تم نسخ رقم الطلب'));
      else if (t.hasAttribute('data-x')) { stack.length > 1 ? pop() : setRoot('home'); }
      else if (t.hasAttribute('data-trackmap')) push('tracking');
      else if (t.hasAttribute('data-items')) { open = !open; $('.co-items', el).classList.toggle('open', open); t.classList.toggle('open', open); t.querySelector('.tg').innerHTML = (open ? 'إخفاء' : 'عرض') + icon('chevDown'); }
    });
  };

  /* ---------- تتبع الطلب ---------- */
  VIEWS.tracking = function (el) {
    const o = S.order, r = REST[o.restId];
    el.innerHTML =
      '<div class="map track-map">' + mapSVG(true, r.name) + '</div>' +
      '<div class="track-top"><button class="round-w" data-back aria-label="رجوع">' + icon('chevRight') + '</button><div class="eta-pill">' + icon('clock') + '<span class="eta"></span></div></div>' +
      '<div class="track-sheet"><div class="grabber" style="margin:10px auto 4px"></div><div class="scroll">' +
        '<div class="status-now"><span class="sic"></span><div><h2></h2><small></small></div></div>' +
        '<div class="prog">' + STEPS.map(() => '<i></i>').join('') + '</div>' +
        '<div class="missed"><span class="ic-w">' + icon('phone') + '</span><div class="tx">مكالمة فائتة من مندوب جاهز<small>المندوب حاول يتصل عليك</small></div><button class="cb" data-callback>معاودة الاتصال</button></div>' +
        '<div class="driver-card" style="display:none"><span class="av">' + driverAv() + '</span><div class="tx"><b>مندوب جاهز</b><small>على دراجة نارية</small></div><button class="callb" data-drvcall aria-label="اتصال">' + icon('phone') + '</button></div>' +
        '<div class="steps">' + STEPS.map(s => '<div class="step"><span class="dot">' + icon('check') + '</span><span class="lbl">' + s.label + '</span></div>').join('') + '</div>' +
        '<button class="details-toggle" data-details><span>تفاصيل الطلب</span>' + icon('chevDown') + '</button>' +
        '<div class="details"><div>' +
          '<div class="order-no">رقم الطلب #' + o.no + ' · ' + esc(r.name) + '</div>' +
          o.items.map(c => '<div class="mini-item"><span>' + c.qty + ' × ' + esc(MEALS[c.mealId].name) + '</span><span>' + money(c.unit * c.qty) + '</span></div>').join('') +
          '<div class="mini-item"><span>رسوم التوصيل</span><span>' + money(o.fee) + '</span></div>' +
          '<div class="mini-item"><span>الكود الترويجي</span><span style="color:var(--green);font-weight:700;direction:ltr">' + C.promoCode + '</span></div>' +
          '<div class="sum-row total"><span>الإجمالي</span><span>' + money(o.total) + '</span></div>' +
          '<div class="mini-item"><span>التوصيل إلى</span><span>' + esc(C.city) + '</span></div>' +
        '</div></div>' +
      '</div></div>';

    const svg = $('svg', el);
    const p0 = $('.r-p0', svg), p1 = $('.r-p1', svg), drv = $('.driver', svg);
    const L0 = p0.getTotalLength(), L1 = p1.getTotalLength();
    p1.style.strokeDasharray = L1; p1.style.strokeDashoffset = L1;
    let shown = -1;

    function paintStep(s) {
      if (s === shown) return; shown = s;
      const st = STEPS[s];
      $('.sic', el).innerHTML = icon(st.ic);
      const h = $('.status-now h2', el); h.textContent = st.label; h.classList.remove('swap'); void h.offsetWidth; h.classList.add('swap');
      $('.status-now small', el).textContent = st.sub;
      $$('.prog i', el).forEach((i, k) => i.classList.toggle('on', k <= s));
      $$('.step', el).forEach((d, k) => { d.classList.toggle('done', k < s || (k === s && s === STEPS.length - 1)); d.classList.toggle('cur', k === s && s < STEPS.length - 1); });
      $('.eta', el).textContent = st.eta ? 'الوصول خلال ' + st.eta + ' د تقريبًا' : 'المندوب وصل';
      $('.driver-card', el).style.display = s >= 3 ? '' : 'none';
    }
    function paintDriver(e) {
      let pt, vis = 1;
      if (e < DRV0[0]) { vis = 0; pt = p0.getPointAtLength(0); }
      else if (e < DRV1[0]) { const k = ease(clamp((e - DRV0[0]) / (DRV0[1] - DRV0[0]), 0, 1)); pt = p0.getPointAtLength(L0 * k); }
      else { const k = clamp((e - DRV1[0]) / (DRV1[1] - DRV1[0]), 0, 1); const kk = ease(k); pt = p1.getPointAtLength(L1 * kk); p1.style.strokeDashoffset = L1 * (1 - kk); }
      drv.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')');
      drv.style.opacity = vis;
      drv.style.transition = 'opacity .5s';
    }
    function paintMissed() { $('.missed', el).classList.toggle('show', S.callMissed && !S.callFinished); }

    const e0 = Sim.elapsed();
    let s0 = 0; STEPS.forEach((st, i) => { if (e0 >= st.t) s0 = i; });
    paintStep(s0); paintDriver(e0); paintMissed();
    const sub = (type, v) => { if (type === 'step') paintStep(v); else if (type === 'tick') paintDriver(v); else if (type === 'call') paintMissed(); };
    Sim.subs.add(sub);
    el._destroy = () => Sim.subs.delete(sub);
    el._refresh = paintMissed;

    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-back')) { stack.length > 1 ? pop() : setRoot('home'); }
      else if (t.hasAttribute('data-details')) { t.classList.toggle('open'); $('.details', el).classList.toggle('open'); }
      else if (t.hasAttribute('data-callback')) Call.callback();
      else if (t.hasAttribute('data-drvcall')) {
        if (S.callMissed && !S.callFinished) Call.callback();
        else toast(S.callFinished ? 'تم التواصل مع المندوب' : 'المندوب بيتصل عليك أول ما يوصل', 'phone');
      }
    });
  };

  /* ---------- العروض ---------- */
  VIEWS.offers = function (el) {
    el.innerHTML = '<div class="plain-head"><h1>اكسبلور</h1></div><div class="scroll"><div class="menu-sec"><h2>وجبات باور <span class="pw">X POWR</span></h2>' +
      allMeals().map(m => '<button class="mcard press" data-meal="' + m.id + '"><div style="position:relative">' + img(m.image, 'ضع صورة الوجبة الأصلية هنا') + '</div><div class="t"><div class="tr"><h3>' + esc(m.name) + '</h3><div class="price">' + fmt(m.price) + ' ' + C.currency + '</div></div><p>' + esc(m.desc) + '</p></div></button>').join('') +
      '</div><div style="height:150px"></div></div>' + tabbar('offers');
    el.addEventListener('click', e => { const t = e.target.closest('[data-meal]'); if (t) openMeal(t.dataset.meal); });
    bindTabs(el, 'offers');
    el._refresh = () => paintCart(el);
    paintCart(el);
  };

  /* ---------- فواصل (مقاطع إعلانية عمودية مثل الشورتس) ---------- */
  VIEWS.fawasel = function (el) {
    el.dataset.sb = 'light';
    el.classList.add('fw-view');
    const list = C.fawasel || [];
    el.innerHTML = '<div class="fw-feed">' + list.map((v, i) =>
      '<section class="fw-item' + (v.poster ? ' has-poster' : '') + (v.type === 'image' ? ' is-img ready' : '') + '" data-i="' + i + '"' + (v.poster ? ' style="background:#000 url(' + v.poster + ') center/cover"' : '') + '>' +
        (v.type === 'image' ? '<img class="fw-img-bg" src="' + v.src + '" alt="" aria-hidden="true"><img class="fw-img" src="' + v.src + '" alt="" draggable="false">'
          : '<video class="fw-video" playsinline webkit-playsinline loop muted' + (i === 0 ? ' autoplay' : '') + ' preload="auto"' + (v.poster ? ' poster="' + v.poster + '"' : '') + ' src="' + mediaURL(v.src) + '"></video>') +
        '<div class="fw-ph"><span class="ic-w">' + icon('reels') + '</span><b>مقطع إعلاني ' + (i + 1) + '</b><small>ضع المقطع هنا<br><span dir="ltr">' + esc(v.src) + '</span></small></div>' +
        '<div class="fw-shade"></div>' +
        (v.caption ? '<p class="fw-cap">' + esc(v.caption) + '</p>' : '') +
        '<div class="fw-prog"><i></i></div>' +
      '</section>').join('') + '</div>' + tabbar('fawasel');
    bindTabs(el, 'fawasel');
    const feed = $('.fw-feed', el);
    const vids = $$('.fw-video', el);
    vids.forEach(v => {
      v.addEventListener('error', () => v.closest('.fw-item').classList.add('missing'));
      v.addEventListener('loadeddata', () => v.closest('.fw-item').classList.add('ready'));
      v.addEventListener('playing', () => { const it = v.closest('.fw-item'); it.classList.add('ready'); it.classList.remove('paused'); });
      v.addEventListener('timeupdate', () => { const b = $('.fw-prog i', v.closest('.fw-item')); if (b && v.duration) b.style.transform = 'scaleX(' + (v.currentTime / v.duration) + ')'; });
    });
    let current = null;
    // تشغيل تلقائي: نحاول بالصوت، ولو المتصفح منع نشغّله بدون صوت (مسموح دائمًا)
    function play(v) {
      if (!v) { vids.forEach(o => o.pause()); current = null; return; }
      vids.forEach(o => { if (o !== v) o.pause(); });
      current = v;
      const tryMuted = () => { v.muted = true; try { const p2 = v.play(); if (p2 && p2.catch) p2.catch(() => {}); } catch (e) {} };
      const active = navigator.userActivation ? navigator.userActivation.isActive : false;
      if (active) {
        v.muted = false;
        try { const p = v.play(); if (p && p.catch) p.catch(tryMuted); } catch (e) { tryMuted(); }
      } else tryMuted();
    }
    // يفتح صلاحية التشغيل لكل المقاطع ضمن لمسة المستخدم (للآيفون)
    function unlockAll() {
      vids.forEach(v => {
        if (v === current) return;
        v.muted = true;
        try { const p = v.play(); if (p && p.then) p.then(() => { if (v !== current) v.pause(); }).catch(() => {}); } catch (e) {}
      });
    }
    function visibleVideo() {
      const i = Math.round(feed.scrollTop / feed.clientHeight);
      const items = $$('.fw-item', el);
      return $('.fw-video', items[Math.max(0, Math.min(items.length - 1, i))]);
    }
    play(vids[0]);
    unlockAll();
    let st = null;
    feed.addEventListener('scroll', () => {
      clearTimeout(st);
      st = setTimeout(() => { const v = visibleVideo(); if (!v || v !== current || v.paused) play(v); }, 120);
    }, { passive: true });
    const io = new IntersectionObserver(ents => {
      ents.forEach(en => { if (en.isIntersecting && en.intersectionRatio > .6) { const v = $('.fw-video', en.target); if (!v || v !== current || v.paused) play(v); } });
    }, { root: feed, threshold: [.6] });
    $$('.fw-item', el).forEach(it => io.observe(it));
    // لو توقف المقطع لأي سبب، يرجع يشتغل وحده
    const keep = setInterval(() => {
      if (!el.isConnected) return clearInterval(keep);
      if (el.style.visibility === 'hidden' || $('#overlay .call, #overlay .reveal')) return;
      if (current && current.paused) play(current);
    }, 700);
    // أي لمسة: تشغّل المقطع الظاهر بصوته (اللمسة تسمح بالصوت)
    const onTouch = () => { const v = visibleVideo(); if (v && (v.muted || v.paused)) { current = v; vids.forEach(o => { if (o !== v) o.pause(); }); v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } };
    feed.addEventListener('touchend', onTouch, { passive: true });
    feed.addEventListener('click', onTouch);
    el._destroy = () => { io.disconnect(); clearInterval(keep); vids.forEach(v => { try { v.pause(); } catch (e) {} }); };
    el._refresh = () => paintCart(el);
  };

  /* ---------- طلباتي ---------- */
  VIEWS.orders = function (el) {
    function paint() {
      const o = S.order;
      let body;
      if (o && o.accepted) {
        const r = REST[o.restId];
        const st = STEPS[Math.max(0, o.step || 0)];
        body = '<button class="order-card press" data-track>' + restLogo(r) + '<div style="flex:1"><span class="live">طلب جاري</span><b style="display:block;font-size:15px">' + esc(r.name) + '</b><small style="color:var(--muted);font-size:12.5px">' + st.label + ' · #' + o.no + '</small></div>' + icon('chevLeft') + '</button>';
      } else if (o) {
        body = '<div class="empty"><div class="circle">' + icon('clock') + '</div><h3>طلبك بانتظار القبول</h3></div>';
      } else {
        body = '<div class="empty"><div class="circle">' + icon('receipt') + '</div><h3>ما عندك طلبات للحين</h3><p>جرّب تطلب وجبة من وجبات باور</p><button class="btn-main center" data-home>اطلب الآن</button></div>';
      }
      el.innerHTML = '<div class="plain-head"><h1>طلباتي</h1></div><div class="scroll">' + body + '</div>' + tabbar('orders');
      bindTabs(el, 'orders');
      paintCart(el);
    }
    paint();
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-track')) push('order');
      else if (t.hasAttribute('data-home')) setRoot('home');
    });
    el._refresh = paint;
  };

  /* ---------- حسابي ---------- */
  VIEWS.account = function (el) {
    el.innerHTML =
      '<div class="plain-head"><h1>حسابي</h1></div><div class="scroll">' +
        '<div class="acc-card"><span class="av">' + icon('user') + '</span><div><b>زائر</b><small>بدون تسجيل حساب · بدون بيانات شخصية</small></div></div>' +
        '<div class="list-box">' +
          '<button class="co-row" data-snd><span class="ib">' + icon('volume') + '</span><span class="tx"><b>المؤثرات الصوتية</b><small>أصوات الأزرار والإشعارات</small></span><span class="switch ' + (SFX.isMuted() ? '' : 'on') + '"></span></button>' +
          '<button class="co-row" data-open><span class="ib">' + icon('external') + '</span><span class="tx"><b>افتح تطبيق جاهز</b><small>للطلب الحقيقي واستخدام الكود</small></span>' + icon('chevLeft') + '</button>' +
          '<button class="co-row" data-copy><span class="ib">' + icon('copy') + '</span><span class="tx"><b>نسخ كود ' + C.promoCode + '</b><small>انسخه واستخدمه في طلبك</small></span>' + icon('chevLeft') + '</button>' +
        '</div>' +
        '<p class="about">هذا الموقع تجربة ترفيهية تفاعلية غير رسمية من محتوى باور، وغير تابع لتطبيق جاهز. جميع الطلبات هنا افتراضية: لا توجد مدفوعات، ولا تُرسل أي طلبات للمطاعم، ولا نطلب أي بيانات شخصية.</p>' +
      '</div>' + tabbar('account');
    bindTabs(el, 'account');
    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-snd')) { SFX.setMuted(!SFX.isMuted()); $('.switch', t).classList.toggle('on', !SFX.isMuted()); paintMute(); }
      else if (t.hasAttribute('data-open')) openJahez();
      else if (t.hasAttribute('data-copy')) copyCode();
    });
    el._refresh = () => paintCart(el);
    paintCart(el);
  };

  /* ==========================================================
     الاتصال الوارد
     ========================================================== */
  // صوت المكالمة عبر Web Audio (يشتغل حتى لو المتصفح منع عنصر الصوت العادي)
  const Voice = {
    buf: null, loading: null, src: null,
    load() {
      if (this.loading) return this.loading;
      const u = C.assets.callAudio;
      let p;
      if (/^data:/.test(u)) {
        try {
          const i = u.indexOf(','), bin = atob(u.slice(i + 1)), arr = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
          p = Promise.resolve(arr.buffer);
        } catch (e) { p = Promise.reject(e); }
      } else p = fetch(u).then(r => { if (!r.ok) throw new Error('no audio'); return r.arrayBuffer(); });
      const ctx = SFX.ctx();
      this.loading = p.then(ab => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
        .then(b => (this.buf = b)).catch(() => null);
      return this.loading;
    },
    play(onEnd) {
      const ctx = SFX.ctx();
      if (!ctx || !this.buf) return false;
      try {
        if (ctx.state === 'suspended') ctx.resume();
        const s = ctx.createBufferSource();
        s.buffer = this.buf;
        s.connect(ctx.destination);
        s.onended = onEnd;
        s.start();
        this.src = s;
        return true;
      } catch (e) { return false; }
    },
    stop() { if (this.src) { try { this.src.onended = null; this.src.stop(); } catch (e) {} this.src = null; } }
  };

  const Call = (function () {
    const audio = $('#callAudio');
    audio.src = mediaURL(C.assets.callAudio);
    let el = null, vibIv = null, missTo = null, timerIv = null, endTo = null, secs = 0, ended = false;

    function base(active) {
      const ov = $('#overlay');
      if (el) el.remove();
      el = document.createElement('div');
      el.className = 'call' + (active ? ' active' : '');
      ov.appendChild(el);
      chrome();
      return el;
    }
    function incoming() {
      if (S.callFinished) return;
      $$('.fw-video').forEach(v => { try { v.pause(); } catch (e) {} });
      ended = false;
      const c = base(false);
      c.innerHTML = '<div class="call-bg"></div>' +
        '<div class="call-top"><div class="sub">جوال</div><div class="name">مندوب جاهز</div></div>' +
        '<div class="call-avatar">' + driverAv() + '</div>' +
        '<div class="call-actions"><div class="cbtn decline"><button class="c" data-decline aria-label="رفض">' + icon('phone') + '</button><span>رفض</span></div>' +
        '<div class="cbtn accept"><button class="c" data-accept aria-label="رد">' + icon('phone') + '</button><span>رد</span></div></div>';
      $('[data-decline]', c).addEventListener('click', decline);
      $('[data-accept]', c).addEventListener('click', accept);
      SFX.ringStart();
      SFX.vibrate([400, 200, 400]);
      vibIv = setInterval(() => SFX.vibrate([400, 200, 400]), 3600);
      missTo = setTimeout(decline, 30000);
    }
    function stopRing() { SFX.ringStop(); clearInterval(vibIv); clearTimeout(missTo); SFX.vibrate(0); }
    function decline() {
      stopRing(); SFX.endCall();
      S.callMissed = true;
      closeEl();
      Sim.subs.forEach(f => f('call'));
      $$('.view').forEach(v => v._refresh && v.dataset.name === 'tracking' && v._refresh());
      toast('مكالمة فائتة من مندوب جاهز', 'phone');
    }
    function closeEl() {
      if (!el) return;
      const c = el; el = null;
      c.classList.add('out');
      setTimeout(() => { c.remove(); chrome(); }, 480);
    }
    function activeUI(statusText) {
      const c = base(true);
      c.innerHTML = '<div class="call-bg"></div>' +
        '<div class="call-top"><div class="name">مندوب جاهز</div><div class="timer">' + statusText + '</div></div>' +
        '<div class="call-avatar">' + driverAv() + '</div>' +
        '<div class="ph-slot"></div>' +
        '<div class="call-grid">' +
          [['micOff', 'كتم'], ['keypad', 'لوحة المفاتيح'], ['speaker', 'مكبر الصوت'], ['addCall', 'إضافة مكالمة'], ['video', 'FaceTime'], ['contacts', 'جهات الاتصال']]
            .map(b => '<button class="gbtn" data-g><span class="c">' + icon(b[0]) + '</span><span>' + b[1] + '</span></button>').join('') +
        '</div>' +
        '<div class="end-wrap"><button class="end-btn" data-end aria-label="إنهاء">' + icon('phone') + '</button></div>';
      $$('[data-g]', c).forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));
      $('[data-end]', c).addEventListener('click', () => finish());
      return c;
    }
    function accept() {
      stopRing();
      S.callMissed = false;
      activeUI('00:00');
      connect(true);
    }
    function callback() {
      if (S.callFinished || el) return;
      // تجهيز الصوت ضمن لمسة المستخدم (مطلوب في iOS)
      try { audio.muted = true; const pp = audio.play(); pp && pp.then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; }).catch(() => { audio.muted = false; }); } catch (e) {}
      ended = false;
      activeUI('جارٍ الاتصال…');
      setTimeout(() => { if (el && !ended) connect(false); }, 1700);
    }
    function connect(inGesture) {
      secs = 0;
      const tm = () => { const t = $('.timer', el); if (t) t.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0'); };
      tm();
      timerIv = setInterval(() => { secs++; tm(); }, 1000);
      let started = false;
      const waves = () => { const slot = $('.ph-slot', el); if (slot) slot.innerHTML = '<div class="wave-bars">' + Array.from({ length: 13 }, (_, i) => '<i style="animation-delay:' + (i * 0.07).toFixed(2) + 's"></i>').join('') + '</div>'; };
      const viaVoice = () => {
        if (started || ended) return true;
        if (Voice.play(() => finish())) { started = true; waves(); return true; }
        return false;
      };
      const giveUp = () => { if (started || ended) return; started = true; waves(); endTo = setTimeout(() => finish(), C.placeholderCallMs); };
      // 1) Web Audio لو الصوت جاهز
      if (Voice.buf && viaVoice()) return;
      // 2) عنصر الصوت العادي
      const viaElement = () => {
        audio.onended = () => finish();
        audio.muted = false;
        try {
          audio.currentTime = 0;
          const pr = audio.play();
          if (pr && pr.then) pr.then(() => { if (ended) { audio.pause(); return; } Voice.stop(); started = true; waves(); })
            .catch(() => Voice.load().then(() => { if (!viaVoice()) giveUp(); }));
        } catch (e) { Voice.load().then(() => { if (!viaVoice()) giveUp(); }); }
      };
      viaElement();
      // 3) لو ما بدأ خلال ثانيتين: نجرب Web Audio بعد ما يجهز
      setTimeout(() => {
        if (started || ended || !audio.paused) return;
        Voice.load().then(() => { if (!viaVoice()) giveUp(); });
      }, 2000);
    }
    function finish() {
      if (ended) return; ended = true;
      clearInterval(timerIv); clearTimeout(endTo);
      try { audio.pause(); } catch (e) {}
      Voice.stop();
      SFX.endCall();
      S.callFinished = true; S.callMissed = false;
      const t = el && $('.timer', el);
      if (t) t.textContent = 'انتهت المكالمة';
      if (el) $$('.call-grid, .end-wrap', el).forEach(x => { x.style.opacity = '.4'; x.style.pointerEvents = 'none'; });
      setTimeout(() => { closeEl(); Reveal.show(); }, 1100);
    }
    function reset() {
      stopRing(); clearInterval(timerIv); clearTimeout(endTo);
      try { audio.pause(); audio.currentTime = 0; } catch (e) {}
      Voice.stop();
      ended = true;
      if (el) { el.remove(); el = null; }
    }
    return { incoming, callback, reset };
  })();

  /* ==========================================================
     الكشف عن المفاجأة
     ========================================================== */
  const Reveal = (function () {
    let el = null, raf = 0;
    function show() {
      const ov = $('#overlay');
      el = document.createElement('div');
      el.className = 'reveal';
      const code = C.promoCode;
      el.innerHTML =
        '<div class="rbg"></div><div class="rays"></div><canvas></canvas>' +
        '<div class="scroll">' +
          '<h1 class="r-line1 rv" data-s="1">تخيل توصلك مكالمة تقول لك مبروك انت الفايز!</h1>' +
          '<p class="r-line2 rv" data-s="2">هذي المكالمة ممكن تكون من نصيبك إذا استخدمت كود <b>' + code + '</b> في جاهز خلال شهر ديسمبر.</p>' +
          '<div class="prizes-h rv" data-s="3">' + icon('gift') + '<span>الجوائز</span></div>' +
          '<div class="prize p1 rv" data-s="3"><span class="num">01</span><div class="pimg">' + img(C.assets.iphone, 'صورة الآيفون المرجعية') + '</div><div class="pt"><small>الجائزة الأولى</small><h3>آيفون 18<br><span>باللون البرغندي</span></h3><div class="note">الصورة للتوضيح فقط</div></div></div>' +
          '<div class="prize p2 rv" data-s="4"><span class="num">02</span><div class="coin">' + C.currency + '</div><div class="pt"><small>الجائزة الثانية</small><div class="money" data-money>0</div><h3 style="font-size:16px;margin-top:0">ريال سعودي</h3></div></div>' +
          '<p class="r-more rv" data-s="5">جوائز وسحوبات كثيرة تنتظرك خلال شهر ديسمبر!</p>' +
          '<div class="r-goal rv" data-s="5"><span class="g-num">30,000</span><span class="g-txt">السحوبات بتصير إذا وصل استخدام كود <b>' + code + '</b> في جاهز إلى 30 ألف استخدام خلال شهر ديسمبر</span></div>' +
          '<div class="big-code rv" data-s="6"><div class="lbl">استخدم كود</div><div class="code">' + code + '</div></div>' +
          '<p class="r-final rv" data-s="7">لا تنسى تستخدم كود <b>' + code + '</b> في طلباتك من جاهز خلال شهر ديسمبر، يمكن تكون أنت الفائز القادم!</p>' +
          '<div class="r-actions rv" data-s="8">' +
            '<button class="r-btn primary" data-copy>' + icon('copy') + 'نسخ كود ' + code + '</button>' +
            '<button class="r-btn white" data-open style="grid-column:1/-1">' + icon('external') + 'افتح تطبيق جاهز</button>' +
            '<button class="r-btn" data-again style="grid-column:1/-1">' + icon('refresh') + 'أعد التجربة</button>' +
          '</div>' +
          '<div class="r-disc rv" data-s="8">' + icon('info') + '<span>هذه تجربة ترفيهية غير رسمية. الاتصال والفوز داخل الموقع جزء من التجربة فقط، ولم تفز فعليًا بإتمام هذا الطلب الافتراضي.</span></div>' +
        '</div>';
      ov.appendChild(el);
      chrome();
      const at = { 1: 500, 2: 2300, 3: 4600, 4: 5900, 5: 7900, 6: 9100, 7: 10600, 8: 11600 };
      Object.keys(at).forEach(k => T.set(() => {
        if (!el) return;
        $$('[data-s="' + k + '"]', el).forEach(x => x.classList.add('in'));
        const sc = $('.scroll', el);
        if (+k >= 3) {
          const last = $$('[data-s="' + k + '"]', el).pop();
          sc.scrollTo({ top: Math.max(0, last.offsetTop + last.offsetHeight - sc.clientHeight + 40), behavior: 'smooth' });
        }
        if (k === '3') { el.classList.add('lit'); burst(140); }
        if (k === '4') { countUp($('[data-money]', el), 20000, 1600); burst(90); }
        if (k === '6') { burst(160); }
      }, at[k]));
      el.addEventListener('click', e => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-copy')) copyCode();
        else if (t.hasAttribute('data-open')) openJahez();
        else if (t.hasAttribute('data-share')) shareSite();
        else if (t.hasAttribute('data-again')) restart();
      });
      startConfetti();
    }
    function countUp(node, to, ms) {
      const t0 = performance.now();
      const f = now => {
        const k = clamp((now - t0) / ms, 0, 1);
        node.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US');
        if (k < 1 && el) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }
    // قصاصات احتفالية خفيفة
    let parts = [];
    function burst(n) {
      if (!el) return;
      const cv = $('canvas', el);
      const W = cv.width, H = cv.height;
      const cols = ['#E4202D', '#FF6B76', '#FFD27A', '#FFFFFF', '#F5A3AB'];
      for (let i = 0; i < n; i++) {
        parts.push({
          x: W / 2 + (Math.random() - .5) * 60, y: H * .38,
          vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4,
          r: Math.random() * 4 + 3, c: cols[i % cols.length], rot: Math.random() * 6, vr: (Math.random() - .5) * .3,
          life: 1, shape: Math.random() < .3 ? 1 : 0
        });
      }
    }
    function startConfetti() {
      const cv = $('canvas', el);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = 390 * dpr; cv.height = 844 * dpr;
      const ctx = cv.getContext('2d');
      parts = [];
      const loop = () => {
        if (!el) return;
        ctx.clearRect(0, 0, cv.width, cv.height);
        parts.forEach(p => {
          p.vy += 0.32; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 0.006;
          ctx.save(); ctx.globalAlpha = Math.max(p.life, 0); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
          if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.r * dpr * .55, 0, Math.PI * 2); ctx.fill(); }
          else ctx.fillRect(-p.r * dpr / 2, -p.r * dpr / 4, p.r * dpr, p.r * dpr / 2);
          ctx.restore();
        });
        parts = parts.filter(p => p.life > 0 && p.y < cv.height + 40);
        raf = requestAnimationFrame(loop);
      };
      loop();
    }
    function hide() { cancelAnimationFrame(raf); if (el) { el.remove(); el = null; } parts = []; }
    return { show, hide };
  })();

  /* ---------- إجراءات مشتركة ---------- */
  function copyCode() { copyText(C.promoCode).then(() => { toast('تم نسخ الكود ' + C.promoCode, 'check', true); }); }
  function openJahez() { window.open(C.jahezUrl, '_blank', 'noopener'); }
  function shareSite() {
    const url = location.href.split('#')[0];
    const data = { title: 'تجربة كود ' + C.promoCode, text: 'جرّب تجربة كود ' + C.promoCode + ' وشوف وش المفاجأة!', url };
    if (navigator.share) navigator.share(data).catch(() => {});
    else copyText(url).then(() => toast('تم نسخ رابط التجربة', 'check', true));
  }
  function restart() {
    T.clear(); Sim.stop(); Sim.subs.clear(); Call.reset(); Reveal.hide(); Coupon.close();
    $('#overlay').innerHTML = '';
    S.cart = []; S.couponApplied = false; S.order = null;
    S.callMissed = false; S.callTriggered = false; S.callFinished = false; S.filter = 'all';
    setRoot('home');
    $('#appScrollTop') && 0;
  }

  /* ---------- الإطار وشريط الحالة ---------- */
  function fit() {
    const vw = window.innerWidth, vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
    const root = document.documentElement;
    // على الجوال: التطبيق يملأ الشاشة كأنه تطبيق حقيقي بدون إطار الآيفون
    const phone = vw <= 600 && (window.matchMedia('(pointer: coarse)').matches || vw <= 480);
    document.body.classList.toggle('full', phone);
    if (phone) {
      const s = vw / 390;
      root.style.setProperty('--scale', s.toFixed(4));
      root.style.setProperty('--screen-h', Math.round(vh / s) + 'px');
      return;
    }
    root.style.setProperty('--screen-h', '844px');
    const H = 872 + 66;
    const s = Math.min((vw - 16) / 418, (vh - 16) / H, 1.12);
    root.style.setProperty('--scale', s.toFixed(4));
  }
  function clock() {
    const d = new Date();
    $('#sbTime').textContent = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function paintMute() {
    const b = $('#muteBtn');
    b.innerHTML = icon(SFX.isMuted() ? 'volumeX' : 'volume');
    b.setAttribute('aria-label', SFX.isMuted() ? 'تشغيل المؤثرات' : 'كتم المؤثرات');
    b.title = b.getAttribute('aria-label');
  }

  function init() {
    $('#sbIcons').innerHTML = statusIcons();
    fit(); clock(); paintMute();
    window.addEventListener('resize', fit);
    window.visualViewport && window.visualViewport.addEventListener('resize', fit);
    setInterval(clock, 10000);
    $('#muteBtn').addEventListener('click', () => {
      SFX.setMuted(!SFX.isMuted()); paintMute();
      $$('[data-snd] .switch').forEach(s => s.classList.toggle('on', !SFX.isMuted()));
      if (!SFX.isMuted()) SFX.tap();
    });
    document.addEventListener('pointerdown', () => SFX.unlock(), { once: true, capture: true });
    document.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && !b.hasAttribute('data-nosnd') && b.id !== 'muteBtn' && !b.closest('.reveal')) SFX.tap();
    }, true);
    const el = build('splash');
    appEl.appendChild(el);
    stack = [{ name: 'splash', el, how: 'root' }];
    chrome();
  }
  init();
})();
