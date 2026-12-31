/* Auxora Market: 3D showroom, screenshots, tabs, compare, calculator, enquiries. */
(function () {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let tt; const toast = t => { const b = $('#toast'); b.textContent = t; clearTimeout(tt); tt = setTimeout(() => b.textContent = '', 3200); };
// 3D stage. Real slabs in WebGL, each with a product screen. Two layouts: a ring (home) and a deck (product page).
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let stage = null, threeReady = null;
const loadThree = () => threeReady ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/assets/three.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });

const LAYOUT = {
  ring: (d, n) => { const a = d * Math.PI * 2 / n, R = n > 6 ? 5.3 : 4; return { x: Math.sin(a) * R, z: Math.cos(a) * R - R, ry: a }; },
  deck: d => { const s = Math.sign(d), a = Math.abs(d), k = Math.min(a, 1); return { x: s * (k * 2.35 + Math.max(0, a - 1) * .8), z: -k * 1.5 - Math.max(0, a - 1) * .75, ry: -s * k * .75 }; }
};
function rounded(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s;
}
class Stage {
  // items: [{img, color}], mode: ring or deck, at: first index, onTurn(index), onPick(index)
  constructor(box, items, mode, at, onTurn, onPick) {
    Object.assign(this, { box, items, mode, onTurn, onPick, at, pos: at, to: at, mx: 0, my: 0, cx: 0, cy: 0, slabs: [], live: true, seen: true, sent: at });
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputEncoding = THREE.sRGBEncoding; box.append(r.domElement);
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
    s.add(new THREE.HemisphereLight(0xffffff, 0x333344, .75)); const k = new THREE.DirectionalLight(0xffffff, 1.1); k.position.set(-4, 6, 6); s.add(k);
    this.rim = new THREE.PointLight(0xffffff, 1.4, 14); this.rim.position.set(3, 2.4, 1.6); s.add(this.rim);
    const load = new THREE.TextureLoader();
    // The front slab loads first, then its neighbours
    items.map((_, i) => i).sort((a, b) => Math.abs(this.near(a)) - Math.abs(this.near(b))).forEach(i => load.load(items[i].img, t => this.live && this.add(i, t), undefined, () => { if (this.live && items[i].alt) load.load(items[i].alt, t => this.live && this.add(i, t)); }));
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(box);
    this.io = new IntersectionObserver(e => { this.seen = e[0].isIntersecting; this.wake(); }); this.io.observe(box);
    this.bind(); this.size();
  }
  near(i) { const n = this.items.length; let d = i - this.pos; if (this.mode === 'ring') d = ((d + n / 2) % n + n) % n - n / 2; return d; }
  add(i, tex) {
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = this.r.capabilities.getMaxAnisotropy(); tex.generateMipmaps = true;
    const ar = tex.image.width / tex.image.height || 1.6, W = ar >= 1.6 ? 3.3 : Math.max(.95, 2.07 * ar), H = Math.min(2.07, W / ar), g = new THREE.Group(), c = new THREE.Color(this.items[i].color).convertSRGBToLinear().lerp(new THREE.Color(0x0b0c10), .35);
    const body = new THREE.ExtrudeGeometry(rounded(W + .1, H + .1, .13), { depth: .1, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 4, curveSegments: 10 });
    const face = new THREE.ShapeGeometry(rounded(W, H, .09), 10), uv = face.attributes.uv, p = face.attributes.position;
    for (let n = 0; n < p.count; n++) uv.setXY(n, p.getX(n) / W + .5, p.getY(n) / H + .5);
    const metal = new THREE.MeshStandardMaterial({ color: c, roughness: .36, metalness: .45 }), screen = new THREE.MeshBasicMaterial({ map: tex });
    const b = new THREE.Mesh(body, metal); b.position.z = -.13; const f = new THREE.Mesh(face, screen); f.position.z = .002; g.add(b, f); f.userData.i = b.userData.i = i;
    // Reflection on the floor: the same slab upside down, fading out
    const fade = document.createElement('canvas'); fade.width = 2; fade.height = 128; const x = fade.getContext('2d'), gr = x.createLinearGradient(0, 128, 0, 40); gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 2, 128);
    const m = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: tex, alphaMap: new THREE.CanvasTexture(fade), transparent: true, depthWrite: false })); m.scale.y = -1; m.position.y = -H - .16; m.position.z = .002; g.add(m);
    g.position.y = H / 2 + .1; this.scene.add(g); this.slabs[i] = { g, f, b, m, H };
    if (i === this.at) this.box.classList.add('on'); this.wake();
  }
  size() { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.dist = Math.max(this.mode === 'ring' ? 5.7 : 5.5, 3.75 / (2 * Math.tan(Math.PI / 12) * w / h)); this.cam.updateProjectionMatrix(); this.wake(); }
  wake() { if (!this.raf && this.live && this.seen) this.raf = requestAnimationFrame(() => this.tick()); }
  tick() {
    this.raf = 0; const e = calm ? 1 : .11, n = this.items.length;
    this.pos += (this.to - this.pos) * e; this.cx += (this.mx - this.cx) * e; this.cy += (this.my - this.cy) * e;
    const moving = Math.abs(this.to - this.pos) > .0008 || Math.abs(this.mx - this.cx) + Math.abs(this.my - this.cy) > .002; if (!moving) this.pos = this.to;
    this.slabs.forEach((s, i) => { const d = this.near(i), a = Math.abs(d), l = LAYOUT[this.mode](d, n); s.g.position.x = l.x; s.g.position.z = l.z; s.g.rotation.y = l.ry; s.g.visible = this.mode === 'ring' || a < 4; const v = Math.max(.3, 1 - a * .34); s.f.material.color.setScalar(v); s.m.material.color.setScalar(v); });
    this.rim.color.set(this.items[this.idx()].color).lerp(new THREE.Color(0xffffff), .5);
    this.cam.position.set(this.cx * .9, 1.35 - this.cy * .45, this.dist); this.cam.lookAt(0, .92, -.2);
    try { this.r.render(this.scene, this.cam); } catch (err) { this.stop(); this.box.classList.remove('on'); return; }
    if (moving || this.held) this.wake();
  }
  idx() { const n = this.items.length; return ((Math.round(this.to) % n) + n) % n; }
  told() { const i = this.idx(); if (i !== this.sent) { this.sent = i; this.onTurn(i); } this.wake(); }
  turn(d) { this.go(Math.round(this.to) + d); }
  go(t) { const n = this.items.length; this.to = this.mode === 'deck' ? Math.max(0, Math.min(n - 1, t)) : t; this.told(); }
  show(i) { this.go(this.mode === 'deck' ? i : Math.round(this.to + (() => { const n = this.items.length; return (((i - this.to + n / 2) % n) + n) % n - n / 2; })())); }
  bind() {
    const b = this.box; let x0, t0, y0, moved = 0;
    b.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; t0 = this.to; moved = 0; this.held = true; auto = 0; };
    b.onpointermove = e => {
      const q = b.getBoundingClientRect(); if (!calm && e.pointerType === 'mouse') { this.mx = (e.clientX - q.left) / q.width * 2 - 1; this.my = (e.clientY - q.top) / q.height * 2 - 1; }
      if (this.held) { const dx = e.clientX - x0; if (Math.abs(dx) > 7 && !moved) { moved = 1; b.setPointerCapture(e.pointerId); } if (moved) { const t = t0 - dx / (q.width * .38); this.to = this.mode === 'deck' ? Math.max(-.3, Math.min(this.items.length - .7, t)) : t; } }
      this.wake();
    };
    const up = e => { if (!this.held) return; this.held = false; if (moved) return this.go(Math.round(this.to)); if (e.type === 'pointerup' && Math.abs(e.clientY - y0) < 9) { const h = this.hit(e); if (h != null) h === this.idx() ? this.onPick(h) : this.show(h); } };
    b.onpointerup = up; b.onpointercancel = up; b.onpointerleave = () => { this.mx = this.my = 0; this.wake(); };
  }
  hit(e) { const q = this.box.getBoundingClientRect(), r = new THREE.Raycaster(); r.setFromCamera({ x: (e.clientX - q.left) / q.width * 2 - 1, y: 1 - (e.clientY - q.top) / q.height * 2 }, this.cam); const h = r.intersectObjects(this.slabs.flatMap(s => s.g.visible ? [s.f, s.b] : []))[0]; return h ? h.object.userData.i : null; }
  stop() { this.live = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); this.slabs.forEach(s => { [s.f, s.b, s.m].forEach(m => { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); if (m.material.alphaMap) m.material.alphaMap.dispose(); m.material.dispose(); }); }); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove(); }
}
let auto = 0; // turns left before the ring rests; any touch stops it
setInterval(() => { if (auto > 0 && stage && stage.mode === 'ring' && stage.seen && !document.hidden && !calm) { auto--; stage.turn(1); } }, 4200);
async function mountStage(items, mode, at, onTurn, onPick) {
  if (stage) { stage.stop(); stage = null; }
  const box = document.querySelector('.stage'); if (!box) return;
  try { await loadThree(); if (!box.isConnected) return; stage = new Stage(box, items, mode, at, onTurn, onPick); } catch (e) { /* the plain picture stays */ }
}

window.Deep = { calm, loadThree, toast };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };

/* showroom and screenshot deck */
const box = $('.stage'), items = box ? JSON.parse(box.dataset.items) : []; let cur = 0;
const flat = i => { const im = $('img', box); if (!im) return; delete im.dataset.bad; im.src = items[i].img; im.alt = items[i].cap || items[i].name; };
function turned(i) {
  cur = i; const x = items[i]; flat(i);
  if (box.dataset.mode === 'deck') { $('#cap').textContent = x.cap; if ($('#cnt')) $('#cnt').textContent = `${i + 1} of ${items.length}`; return; }
  document.documentElement.style.setProperty('--c', x.color); const hb = $('#hb'); hb.textContent = '';
  const a = el('div', 'hn1'); a.append(el('h2', '', x.name), el('p', '', x.line)); const b = el('div', 'hn2 num'); b.innerHTML = '<div>' + x.rate + '</div>'; b.append(el('b', '', x.sales)); const p = el('div'); p.innerHTML = x.price;
  const r = el('div', 'row'); if (x.demo) { const d = el('a', 'btn g', 'Live demo'); d.href = x.url + '/demo'; d.target = '_blank'; d.rel = 'nofollow noopener'; r.append(d); } const m = el('a', 'btn p', 'See details'); m.href = x.url; r.append(m); hb.append(a, b, ...p.childNodes, r);
  $$('.pick button').forEach(q => q.setAttribute('aria-pressed', +q.dataset.show === i)); const k = $('.pick'), on = $('.pick [aria-pressed=true]'); if (on) k.scrollTo({ left: on.offsetLeft - k.offsetLeft - k.clientWidth / 2 + on.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' });
}
const step = d => { auto = 0; if (stage) return stage.turn(d); const n = items.length; turned(box.dataset.mode === 'deck' ? Math.max(0, Math.min(n - 1, cur + d)) : (cur + d + n) % n); };
if (box) { const ring = box.dataset.mode === 'ring'; if (ring) auto = items.length; mountStage(items, box.dataset.mode, 0, turned, i => ring ? location.href = items[i].url : open(items.map(x => [x.img, x.cap]), i)); }

/* large pictures */
let L = [], N = 0, dl = null; const seen = () => fetch('/_seen', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Market': '1' }, body: JSON.stringify({ kind: 'shots', p: document.body.dataset.id, page: location.pathname }) }).catch(() => {});
function open(l, n) {
  L = l; if (!dl) { dl = el('dialog', 'lbx'); dl.innerHTML = '<div class="row sb"><span></span><button type="button" class="btn s" data-close>Close</button></div><img alt=""><div class="row nx"><button type="button" class="btn s" data-lb="-1">Previous</button><button type="button" class="btn s" data-lb="1">Next</button></div>'; document.body.append(dl); dl.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(-1); if (e.key === 'ArrowRight') show(1); }); }
  N = n; show(0); $('.nx', dl).hidden = L.length < 2; dl.showModal(); seen();
}
function show(d) { N = (N + d + L.length) % L.length; const im = $('img', dl); delete im.dataset.bad; im.src = L[N][0]; im.alt = L[N][1]; $('span', dl).textContent = L[N][1]; }

/* a picture that fails to load is replaced, never left broken */
document.addEventListener('error', e => { const i = e.target; if (i.tagName !== 'IMG' || i.dataset.bad) return; i.dataset.bad = 1; i.removeAttribute('srcset'); i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><rect width="1280" height="800" fill="#4a5270"/></svg>'); }, true);

/* tabs of the product page; without this script all parts are simply below each other */
const tabs = $('.tabs');
if (tabs) {
  const A = $$('a', tabs), P = $$('.pan'); document.documentElement.classList.add('tabbed');
  const pick = (id, go) => { const p = P.find(x => x.id === id) || P[0]; P.forEach(x => x.classList.toggle('on', x === p)); A.forEach(a => a.getAttribute('href') === '#' + p.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); if (go) tabs.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); };
  pick(location.hash.slice(1), P.some(p => p.id === location.hash.slice(1)));
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a || !P.some(p => '#' + p.id === a.getAttribute('href'))) return; e.preventDefault(); history.replaceState(null, '', a.getAttribute('href')); pick(a.getAttribute('href').slice(1), !tabs.contains(a)); });
}
const fq = $('.fq'); if (fq) { fq.hidden = false; fq.addEventListener('input', () => { const w = fq.value.toLowerCase().trim(); $$('#fr li').forEach(l => l.hidden = !l.textContent.toLowerCase().includes(w)); }); }

/* compare */
let cmp = []; try { cmp = JSON.parse(localStorage.getItem('cmp')) || []; } catch (e) { /* no storage */ } if (!Array.isArray(cmp)) cmp = [];
const set = $('[data-cmpset]'); if (set) cmp = set.dataset.cmpset.split(',').filter(Boolean).map(Number);
const keep = () => { try { localStorage.setItem('cmp', JSON.stringify(cmp)); } catch (e) { /* no storage */ } $$('[data-cmplink]').forEach(a => { a.href = '/compare' + (cmp.length ? '?p=' + cmp.join(',') : ''); $('b', a).textContent = cmp.length || ''; }); $$('[data-cmp]').forEach(c => { c.checked = cmp.includes(+c.dataset.cmp); c.closest('.cmp').hidden = false; }); };
keep(); document.addEventListener('change', e => { const c = e.target; if (!c.dataset.cmp) return; const id = +c.dataset.cmp; if (c.checked && cmp.length > 2) { c.checked = false; return toast('You can compare 3 products. Remove one first.'); } cmp = c.checked ? [...cmp, id] : cmp.filter(x => x !== id); keep(); toast(c.checked ? 'Added. Open Compare at the top to see them side by side.' : 'Removed from compare'); });

/* rent or own, quotation */
const rs = n => '\u20b9' + Math.round(n).toLocaleString('en-IN'), ro = $('#ro');
function rent() {
  const s = $('#c-id'), p = +s.value, r = Math.max(0, +$('#c-rent').value || 0), h = Math.max(0, +$('#c-host').value || 0), own = y => p + h * y, max = Math.max(own(5), r * 60, 1), g = r - h / 12, m = g > 0 ? Math.ceil(p / g) : 0, ok = m && m <= 60, name = s.selectedOptions[0].textContent.replace(/, [^,]*\u20b9.*$/, '');
  ro.textContent = ''; ro.append(el('h3', '', ok ? `Owning ${name} costs less after ${m} months` : 'At this rent, owning does not pay back in 5 years'), el('p', 'mut', ok ? `Over 5 years you keep ${rs(r * 60 - own(5))}.` : 'It still gives you the code and the data on your own server.'));
  const y = el('div', 'yr num'); y.innerHTML = [1, 2, 3, 4, 5].map(n => `<div><b>Year ${n}</b><span><i style="width:${r * 12 * n / max * 100}%"></i><em>${rs(r * 12 * n)}</em></span><span class="own"><i style="width:${own(n) / max * 100}%"></i><em>${rs(own(n))}</em></span></div>`).join(''); const k = el('p', 'key2'); k.innerHTML = '<i></i>Rent paid so far <i class="o"></i>Price plus hosting'; ro.append(y, k);
}
if (ro && $('#c-id').options.length) { $('.rent').hidden = false; rent(); $('.rent').addEventListener('input', rent); }
const qf = $('#quote');
if (qf) { const q = () => { const s = $$('[name="soft[]"]:checked', qf), x = $$('[name="extra[]"]:checked', qf), o = $('#qo'); o.textContent = ''; o.append(el('h2', '', 'Your estimate')); const l = el('dl', 'num'); s.forEach(c => l.append(el('dt', '', c.dataset.name), el('dd', '', rs(+c.dataset.price)))); x.forEach(c => l.append(el('dt', '', c.value), el('dd', '', 'We quote'))); const t = el('div', 'row sb'); t.append(el('b', '', 'Software total'), el('span', 'pr num', rs(s.reduce((a, c) => a + +c.dataset.price, 0)))); o.append(l, t); }; q(); qf.addEventListener('change', q); }
$$('form[data-one]').forEach(f => f.addEventListener('submit', e => { if (!$(`[name="${f.dataset.one}[]"]:checked`, f)) { e.preventDefault(); toast(f.id === 'quote' ? 'Choose at least one product.' : 'Choose what you want to show.'); $(`[name="${f.dataset.one}[]"]`, f).focus(); } }));

/* clicks */
document.addEventListener('click', e => {
  const t = e.target, b = t.closest('button'); if (t.tagName === 'DIALOG') return t.close(); if (!b) return; const d = b.dataset;
  if (d.turn) step(+d.turn); else if (d.show) { auto = 0; stage ? stage.show(+d.show) : turned(+d.show); } else if ('zoom' in d) open(items.map(x => [x.img, x.cap]), cur); else if (b.classList.contains('zi')) open([[d.src, d.cap]], 0);
  else if (d.lb) show(+d.lb); else if ('close' in d) b.closest('dialog').close(); else if ('ask' in d) $('#ask').showModal();
  else if (d.layer) { const on = $(`.ly[data-n="${d.layer}"]`).classList.contains('up'); $$('.ly').forEach(l => l.classList.toggle('up', !on && l.dataset.n === d.layer)); $$('.lys button').forEach(x => x.setAttribute('aria-pressed', !on && x === b)); $('#iso').classList.toggle('sel', !on); }
});
if (matchMedia('(hover:hover)').matches && !calm) document.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.card'); if (!c) return; const q = c.getBoundingClientRect(); c.style.setProperty('--x', ((e.clientX - q.left) / q.width - .5).toFixed(3)); c.style.setProperty('--y', ((e.clientY - q.top) / q.height - .5).toFixed(3)); });
})();
