(function () {
if (!window.Deep) return; const { calm, loadThree, toast } = window.Deep;
// Real estate 3D demos, drawn live in the page: a tower, the inside of a flat, and a plotted township. All project facts are samples.
const EST = [['tower', 'Apartment tower'], ['flat', 'Inside a flat'], ['plots', 'Plots and villas']];
const E = { at: 'tower', time: .3, floor: 0, room: 'all', wood: 0, sofa: 0, plot: 0, only: false, built: {} };
let world = null;
const G = {}; // shared shapes, made once three.js is here
const col = h => new THREE.Color(h).convertSRGBToLinear();
const mat = (h, o = {}) => new THREE.MeshStandardMaterial({ color: col(h), roughness: .82, ...o });
const mix = (a, b, t) => a + (b - a) * t, ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function box3(p, m, w, h, d, x, y, z, ry = 0) { const b = new THREE.Mesh(G.box, m); b.scale.set(w, h, d); b.position.set(x, y + h / 2, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; p.add(b); return b; }
function soft(p, m, w, h, d, x, y, z, ry = 0, r = .09) { // rounded block, for furniture
  const q = Math.min(r, w / 2.1, d / 2.1), s = new THREE.Shape(), a = w / 2 - q, c = d / 2 - q; s.absarc(a, c, q * .5, 0, Math.PI / 2); s.absarc(-a, c, q * .5, Math.PI / 2, Math.PI); s.absarc(-a, -c, q * .5, Math.PI, Math.PI * 1.5); s.absarc(a, -c, q * .5, Math.PI * 1.5, Math.PI * 2);
  const v = Math.min(q * .5, h / 2.2), g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, h - 2 * v), bevelEnabled: true, bevelSize: q * .5, bevelThickness: v, bevelSegments: 3, curveSegments: 4 }); g.rotateX(-Math.PI / 2); g.translate(0, v, 0);
  const b = new THREE.Mesh(g, m); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; p.add(b); return b;
}
function cyl(p, m, r, h, x, y, z, r2) { const b = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, h, 20), m); b.position.set(x, y + h / 2, z); b.castShadow = b.receiveShadow = true; p.add(b); return b; }
function many(p, geo, m, list, shadow = true) { // list of [x,y,z,sx,sy,sz,ry]
  const i = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D(); list.forEach((a, n) => { o.position.set(a[0], a[1], a[2]); o.scale.set(a[3], a[4], a[5]); o.rotation.y = a[6] || 0; o.updateMatrix(); i.setMatrixAt(n, o.matrix); }); i.castShadow = shadow; i.receiveShadow = true; p.add(i); return i;
}
function trees(p, spots, s = 1) {
  many(p, G.trunk, mat('#6b4c35'), spots.map(([x, z, k = 1]) => [x, .28 * s * k, z, .05 * s * k, .56 * s * k, .05 * s * k]));
  const leaf = []; spots.forEach(([x, z, k = 1]) => { const q = s * k; leaf.push([x, .85 * q, z, .42 * q, .46 * q, .42 * q, rnd() * 6], [x + .17 * q, 1.12 * q, z + .08 * q, .3 * q, .32 * q, .3 * q, rnd() * 6], [x - .18 * q, 1.02 * q, z - .1 * q, .28 * q, .28 * q, .28 * q, rnd() * 6]); });
  const m = many(p, G.leaf, mat('#ffffff', { roughness: .95, flatShading: true }), leaf); leaf.forEach((_, n) => m.setColorAt(n, col(['#4f7f43', '#628f4c', '#3f6f3f'][n % 3]))); return m;
}
function grain(a, b, kind) { // floor finishes drawn on a canvas
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 512, 512);
  if (kind === 'plank') for (let r = 0; r < 8; r++) for (let k = -1; k < 3; k++) { x.globalAlpha = .1 + rnd() * .35; x.fillStyle = b; x.fillRect(k * 256 + (r % 2) * 128, r * 64, 254, 62); x.globalAlpha = .18; for (let n = 0; n < 5; n++) x.fillRect(k * 256 + (r % 2) * 128, r * 64 + rnd() * 60, 254, 1); }
  else { x.strokeStyle = b; for (let n = 0; n < 14; n++) { x.globalAlpha = .1 + rnd() * .25; x.lineWidth = .6 + rnd() * 2; x.beginPath(); let u = rnd() * 512, v = 0; x.moveTo(u, v); while (v < 512) { u += (rnd() - .4) * 60; v += 30 + rnd() * 40; x.lineTo(u, v); } x.stroke(); } x.globalAlpha = .5; x.lineWidth = 1.5; x.strokeRect(0, 0, 256, 256); x.strokeRect(256, 256, 256, 256); x.strokeRect(0, 0, 512, 512); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const WOODS = [['Oak', '#c9a377', '#8d6238', 'plank'], ['Walnut', '#7c553b', '#3d2517', 'plank'], ['Marble', '#ece9e4', '#9a948c', 'stone']];
const SOFAS = [['Sage', '#7d8f78'], ['Terracotta', '#b8674a'], ['Navy', '#2f4263']];

// Sky by hour: top, horizon, sun colour, sun power, sky power, sun angle, sun height
const SKY = [[0, '#7fa3cf', '#f6dcc6', '#ffcb9c', 2.3, .42, -1.1, .28], [.3, '#4f94d8', '#d6e9f5', '#fff1da', 2.9, .5, -.55, .95], [.68, '#4f69a8', '#f2bd9b', '#ffb077', 2.5, .4, 1.0, .25], [1, '#0b1430', '#2b3f6b', '#8fa8e6', .55, .22, .7, .7]];

class World {
  constructor(box) {
    this.box = box; this.live = true; this.seen = true; this.spin = !calm; this.t = 0;
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 760 ? 1.5 : 1.75)); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; box.append(r.domElement);
    G.box ||= new THREE.BoxGeometry(1, 1, 1); G.leaf ||= new THREE.IcosahedronGeometry(1, 1); G.trunk ||= new THREE.CylinderGeometry(1, 1.3, 1, 6);
    this.cam = new THREE.PerspectiveCamera(32, 1, .5, 220); this.v = {}; this.w = {};
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(box); this.io = new IntersectionObserver(e => { this.seen = e[0].isIntersecting; this.wake(); }); this.io.observe(box);
    this.bind(); this.load(E.at);
  }
  load(kind) {
    this.kind = kind; if (this.scene) this.free(); const s = this.scene = new THREE.Scene(); this.labels = []; this.box.querySelectorAll('.lb3').forEach(x => x.remove()); this.picks = []; this.anim = null; this.auto = null;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.55,h)),1.);}' })); s.add(this.sky);
    s.fog = new THREE.Fog(0xffffff, 48, 105); this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8071, .7); s.add(this.hemi); const u = this.sun = new THREE.DirectionalLight(0xffffff, 2.6), n = { tower: 17, flat: 9, plots: 19 }[kind]; u.castShadow = true; u.shadow.mapSize.set(2048, 2048); Object.assign(u.shadow.camera, { left: -n, right: n, top: n, bottom: -n, near: 1, far: 90 }); u.shadow.bias = -.0006; u.shadow.normalBias = .03; s.add(u, u.target);
    this.env(); this[kind](); Object.assign(this.w, this.home); if (kind === 'tower' && E.floor) Object.assign(this.w, { y: 1.3 + E.floor * .62, r: 21, ph: 1.28 }); Object.assign(this.v, this.home, calm ? {} : { th: this.home.th - .7, r: this.home.r * 1.35 }); this.born = performance.now(); this.hour(E.time); this.size(); this.wake();
  }
  env() { // soft room for reflections
    if (this.envT) { this.scene.environment = this.envT; return; }
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(20, 16, 12), c = [], p = g.attributes.position, a = col('#cfe3f2'), b = col('#8f8a80'), t = col('#5c93c9'); for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 20, q = h < 0 ? b.clone() : a.clone().lerp(t, h); c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(this.r); this.envR = pm.fromScene(s, .04); this.envT = this.envR.texture; pm.dispose(); this.scene.environment = this.envT;
  }
  hour(k) {
    let i = 0; while (i < SKY.length - 2 && k > SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], t = Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0]))), hx = n => new THREE.Color(a[n]).lerp(new THREE.Color(b[n]), t), nu = n => mix(a[n], b[n], t);
    this.sky.material.uniforms.a.value.copy(hx(1)); this.sky.material.uniforms.b.value.copy(hx(2)); this.scene.fog.color.copy(hx(2)); this.sun.color.copy(hx(3).convertSRGBToLinear()); this.sun.intensity = nu(4); this.hemi.intensity = nu(5); const an = nu(6), hi = nu(7); this.sun.position.set(Math.sin(an) * 34, 9 + hi * 30, Math.cos(an) * 30); this.r.toneMappingExposure = mix(.7, .86, k); this.night = Math.max(0, (k - .55) / .45);
    this.scene.traverse(o => { if (o.isMesh && o.material.envMapIntensity !== undefined) o.material.envMapIntensity = mix(.38, .1, this.night); }); if (this.onNight) this.onNight(this.night); this.wake();
  }
  label(text, x, y, z) { const d = document.createElement('span'); d.className = 'lb3'; d.textContent = text; this.box.append(d); this.labels.push({ d, p: new THREE.Vector3(x, y, z) }); }
  ground(m, r = 105) { const g = new THREE.Mesh(new THREE.CircleGeometry(r, 48), m); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g); return g; }
  car(p, c) { const g = new THREE.Group(), b = mat(c, { roughness: .3, metalness: .5 }), k = mat('#16191d', { roughness: .15, metalness: .6 }); soft(g, b, .84, .17, .38, 0, .06, 0); soft(g, k, .46, .14, .33, -.03, .22, 0); [[-.27, .17], [.27, .17], [-.27, -.17], [.27, -.17]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .06, 12), k); w.rotation.x = Math.PI / 2; w.position.set(x, .075, z); g.add(w); }); p.add(g); return g; }

  /* ---- 1. Tower ---- */
  tower() {
    const s = this.scene, N = this.N = 20, H = .62, B = 1.3; this.home = { th: .62, ph: 1.4, r: 31, x: 0, y: 7, z: 0 }; this.lim = [16, 44, .9, 1.5];
    const stone = mat('#e9e4db'), dark = mat('#3a3d42', { roughness: .5 }), wood = mat('#a87649'), glass = mat('#6f97a8', { roughness: .08, metalness: .75 }), rail = mat('#bcd4dc', { roughness: .1, metalness: .3, transparent: true, opacity: .45 }), grass = mat('#7f9f62', { roughness: 1 }), road = mat('#55585c'), pave = mat('#cfc8bc');
    this.ground(mat('#a9b48f', { roughness: 1 })); box3(s, grass, 21, .06, 17, 0, 0, 0); box3(s, pave, 15, .05, 12.5, 0, .05, 0); box3(s, road, 90, .05, 3, 0, .01, 11.2); box3(s, road, 3, .045, 90, 13.6, .01, 0); many(s, G.box, mat('#f2efe8'), Array.from({ length: 30 }, (_, i) => [-29 + i * 2, .075, 11.2, .9, .01, .07]), false);
    box3(s, stone, 10.6, .95, 7.4, 0, .08, -.2); box3(s, glass, 9.6, .62, .1, 0, .2, 3.52); box3(s, wood, 2.6, .1, 1.7, 0, .84, 4.2); box3(s, dark, .1, .8, .1, -1.15, .08, 4.9); box3(s, dark, .1, .8, .1, 1.15, .08, 4.9); box3(s, grass, 10.2, .05, 7, 0, 1.03, -.2); box3(s, stone, 7.9, .24, 5.6, 0, 1.06, 0);
    // One floor = these parts; every floor is an instance, so it can rise or slide out alone
    const part = { slab: [stone, [[0, 0, 0, 7.6, .1, 5.3]]], glass: [glass, [[0, .1, 0, 6.9, .52, 4.6]]], fin: [wood, []], bal: [stone, []], rail: [rail, []], div: [dark, []] };
    [-3.45, -1.15, 1.15, 3.45].forEach(x => [2.42, -2.42].forEach(z => part.fin[1].push([x, .1, z, .1, .52, .34]))); [-2.3, 2.3].forEach(x => [1, -1].forEach(q => { part.bal[1].push([x, 0, q * 2.95, 2, .08, .85]); part.rail[1].push([x, .08, q * 3.35, 2, .26, .04]); })); for (let i = -4; i <= 4; i++) if (i % 2) [2.31, -2.31].forEach(z => part.div[1].push([i * .57, .1, z, .035, .52, .04])); [-1.4, 0, 1.4].forEach(z => [3.46, -3.46].forEach(x => part.div[1].push([x, .1, z, .04, .52, .04])));
    this.parts = Object.values(part).map(([m, l]) => ({ l, m: many(s, G.box, m, Array(N * l.length).fill([0, -5, 0, .001, .001, .001])) }));
    const win = []; for (let x = -2.85; x < 3; x += 1.14) [1, -1].forEach(z => win.push([x, .33, z * 2.312, 0])); [-2, -.7, .7, 2].forEach(z => [1, -1].forEach(x => win.push([x * 3.462, .33, z * .98, 1]))); this.win = win; this.lit = []; for (let i = 0; i < N * win.length; i++) this.lit.push(rnd() < .55);
    this.lamp = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, toneMapped: false }); this.glow = new THREE.InstancedMesh(G.box, this.lamp, N * win.length); s.add(this.glow);
    const top = this.top = new THREE.Group(); s.add(top); box3(top, stone, 7.8, .16, 5.5, 0, 0, 0); box3(top, glass, 4.2, .75, 3, -.7, .16, 0); box3(top, stone, 4.8, .12, 3.6, -.7, .91, 0); box3(top, mat('#4db4c9', { roughness: .08, metalness: .2 }), 1.7, .05, 3.4, 2.7, .16, 0); for (let i = 0; i < 7; i++) box3(top, wood, .07, .07, 3.6, 1.2 + i * .1, .95, 0); box3(top, dark, 1.4, .6, 1.2, -1.4, 1.03, 0); [[-3.86, 0, .05, 5.5], [3.86, 0, .05, 5.5], [0, 2.72, 7.7, .05], [0, -2.72, 7.7, .05]].forEach(([x, z, w, d]) => box3(top, rail, w, .32, d, x, .16, z));
    const pick = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ visible: false })); pick.scale.set(7.7, N * H, 6.8); pick.position.set(0, B + N * H / 2, 0); pick.userData.hit = p => floorPick(Math.max(1, Math.min(N, Math.ceil((p.y - B) / H)))); s.add(pick); this.picks.push(pick);
    // Garden, pool, neighbours, street
    box3(s, mat('#e4ddd0'), 4.2, .1, 3.2, -8.2, .06, 3.6); box3(s, mat('#3fa9c4', { roughness: .06, metalness: .15 }), 3.5, .03, 2.4, -8.2, .15, 3.6); for (let i = 0; i < 4; i++) soft(s, mat('#ffffff'), .32, .1, .8, -9.4 + i * .8, .16, 1.75);
    const t = []; for (let x = -10; x <= 10; x += 1.55) { t.push([x, 8, .9 + rnd() * .5]); if (Math.abs(x) > 6.4) t.push([x, -7.4, 1 + rnd() * .5]); } for (let z = -6; z < 7; z += 1.7) t.push([10, z, 1 + rnd() * .4], [-10.2, z - .6, 1 + rnd() * .5]); [[-6.5, -1.5], [-7.3, -3], [6.7, 2], [7.6, .2], [6.6, -3], [-6.6, 5.9], [7.7, 5.4]].forEach(a => t.push([...a, 1.2])); for (let i = 0; i < 130; i++) { const a = rnd() * 6.28, r = 21 + rnd() * 44, zz = Math.sin(a) * r, xx = Math.cos(a) * r; if (Math.abs(zz - 11.2) > 2.6 && Math.abs(xx - 13.6) > 2.6) t.push([Math.cos(a) * r, Math.sin(a) * r, 1.6 + rnd()]); } trees(s, t);
    const nb = []; for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, r = 25 + rnd() * 45, h = 1.5 + rnd() * 5; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(z - 11.2) > 4 && Math.abs(x - 13.6) > 4) nb.push([x, h / 2, z, 3 + rnd() * 3, h, 3 + rnd() * 3]); } many(s, G.box, mat('#d9d8d2'), nb);
    this.cars = ['#d9dde0', '#a8332c', '#28486b', '#f0f0ee'].map((c, i) => { const g = this.car(s, c); g.userData = { o: i * 17, d: i % 2 ? 1 : -1 }; g.position.set(0, .06, 11.2 + (i % 2 ? .72 : -.72)); return g; });
    const posts = []; for (let x = -10; x <= 10; x += 4) posts.push([x, .8, 9.3, .04, 1.6, .04]); many(s, G.box, dark, posts); this.bulb = many(s, G.leaf, new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false }), posts.map(p => [p[0], 1.65, 9.3, .1, .1, .1]), false); this.spots = [-6, 2, 8].map(x => { const l = new THREE.PointLight(0xffc885, 0, 9, 2); l.position.set(x, 1.8, 8.6); s.add(l); return l; });
    this.out = Array(N).fill(0); const o = new THREE.Object3D();
    const place = q => { for (let f = 0; f < N; f++) { const e = ease(q * (N + 5) - f), y = B + f * H + (1 - e) * 5, k = e > .001 ? 1 : .0001, dx = this.out[f] * 1.5; this.parts.forEach(({ l, m }) => l.forEach((a, n) => { o.position.set(a[0], y + a[1] + a[4] / 2, a[2] + dx); o.scale.set(a[3] * k, a[4] * k, a[5] * k); o.rotation.y = 0; o.updateMatrix(); m.setMatrixAt(f * l.length + n, o.matrix); })); this.win.forEach((a, n) => { const i = f * this.win.length + n, on = this.lit[i] ? k : .0001; o.position.set(a[0], y + a[1], a[2] + dx); o.scale.set((a[3] ? .012 : .98) * on, .42 * on, (a[3] ? 1.15 : .012) * on); o.updateMatrix(); this.glow.setMatrixAt(i, o.matrix); }); } this.parts.forEach(p => p.m.instanceMatrix.needsUpdate = true); this.glow.instanceMatrix.needsUpdate = true; const e = ease(q * (N + 5) - N); top.visible = e > 0; top.position.y = B + N * H + (1 - e) * 5; };
    this.parts.forEach(p => p.m.frustumCulled = false); this.glow.frustumCulled = false; this.grow = calm ? 1 : 0; place(this.grow);
    this.rise = () => { this.grow = 0; this.wake(); };
    this.onNight = n => { this.lamp.opacity = n; this.glow.visible = n > .02; this.bulb.visible = n > .05; this.spots.forEach(l => l.intensity = n * 2.2); };
    this.anim = dt => { let go = false; if (this.grow < 1) { this.grow = Math.min(1, this.grow + dt / 3.4); go = true; } this.out.forEach((v, f) => { const w = E.floor === f + 1 ? 1 : 0; if (Math.abs(w - v) > .002) { this.out[f] = calm ? w : v + (w - v) * Math.min(1, dt * 7); go = true; } else this.out[f] = w; }); if (go) place(this.grow); this.cars.forEach(c => { c.position.x = c.userData.d * (((this.t * 3 + c.userData.o) % 70) - 35); }); return true; };
  }

  /* ---- 2. Inside a flat ---- */
  flat() {
    const s = this.scene; this.home = { th: .55, ph: .82, r: 24, x: 0, y: .2, z: .5 }; this.lim = [6, 32, .25, 1.35]; this.ground(mat('#cfc6b8', { roughness: 1 }));
    const wall = mat('#f4f0e9'), cap = mat('#3c3f45'), white = mat('#fbfaf7', { roughness: .5 }), dark = mat('#2b2d31', { roughness: .4 }), wd = mat('#a9774b', { roughness: .6 }), wd2 = mat('#7b5337', { roughness: .6 }), linen = mat('#efe8dc'), brass = mat('#c69a55', { roughness: .3, metalness: .8 }), tile = mat('#d7dbd9', { roughness: .35 }), glass = mat('#bcd8e2', { roughness: .05, metalness: .2, transparent: true, opacity: .35 }), green = mat('#5c8553', { flatShading: true }), clay = mat('#b46b4c'), steel = mat('#b7bcc0', { roughness: .25, metalness: .8 }), blue = mat('#7a93ad'), stone = mat('#d9d3c9', { roughness: .3 });
    box3(s, cap, 12.5, .3, 9.5, 0, 0, 0); box3(s, cap, 5.3, .3, 1.6, -3, 0, 5.4);
    this.woodM = mat('#ffffff', { roughness: .45 }); this.woodT = WOODS.map(w => grain(w[1], w[2], w[3])); this.sofaM = mat('#ffffff', { roughness: .95 });
    const floor = (m, x0, x1, z0, z1, t) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); if (t) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (x1 - x0) / 3, u.getY(i) * (z1 - z0) / 3); } const f = new THREE.Mesh(g, m); f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, .305, (z0 + z1) / 2); f.receiveShadow = true; s.add(f); };
    floor(this.woodM, -6, 6, -4.5, 4.5, 1); [[tile, 0, 2, -4.5, -2], [tile, 0, 2, 2.2, 4.5], [stone, -6, -2.6, -4.5, -.8]].forEach(([m, a, b, c, d]) => { const f = box3(s, m, b - a, .02, d - c, (a + b) / 2, .3, (c + d) / 2); f.castShadow = false; }); box3(s, mat('#b79b7c'), 5, .02, 1.3, -3, .3, 5.35);
    const Y = .3, T = .14, WH = 1.35, seg = (x0, z0, x1, z1, h = WH, m = wall) => { const L = Math.hypot(x1 - x0, z1 - z0), hz = z0 === z1; box3(s, m, hz ? L + T : T, h, hz ? T : L + T, (x0 + x1) / 2, Y, (z0 + z1) / 2); if (m === wall) box3(s, cap, hz ? L + T : T, .035, hz ? T : L + T, (x0 + x1) / 2, Y + h, (z0 + z1) / 2); };
    [[-6, -4.5, 6, -4.5], [-6, -4.5, -6, 4.5], [6, -4.5, 6, 4.5], [-6, 4.5, -5.4, 4.5], [-.6, 4.5, 6, 4.5], [-2.6, -4.5, -2.6, -.8], [0, -4.5, 0, -1.9], [0, -1, 0, -.8], [-2.6, -.8, -2.1, -.8], [-1.1, -.8, 0, -.8], [2, -4.5, 2, -1.7], [2, -.7, 2, .9], [2, -.3, 6, -.3], [2, 1.9, 2, 4.5], [0, -2, .5, -2], [1.4, -2, 2, -2], [0, 2.2, .5, 2.2], [1.4, 2.2, 2, 2.2], [0, 2.2, 0, 4.5]].forEach(a => seg(...a));
    for (let i = 0; i < 4; i++) box3(s, i % 2 ? dark : glass, i % 2 ? .05 : 2.3, 1.35, .05, [-4.2, -5.35, -1.8, -.65][i], Y, 4.5); box3(s, glass, 5, .6, .04, -3, Y, 6.05); box3(s, dark, 5, .04, .07, -3, Y + .6, 6.05);
    // Living
    soft(s, mat('#e6ddcd', { roughness: 1 }), 3.3, .03, 2.4, -3.7, Y, 2.5); const so = this.sofaM; soft(s, so, .95, .3, 2.7, -5.3, Y + .06, 2.4); soft(s, so, .28, .62, 2.7, -5.7, Y + .06, 2.4); soft(s, so, 1.5, .3, .95, -4.35, Y + .06, 3.6); [1.35, 2.35, 3.3].forEach(z => soft(s, so, .72, .15, .92, -5.18, Y + .36, z)); soft(s, linen, .22, .36, .42, -5.42, Y + .5, 1.5, .25); soft(s, clay, .22, .36, .42, -5.42, Y + .5, 3.2, -.2); soft(s, wd2, 1, .09, .8, -3.6, Y + .28, 2.3); box3(s, dark, .7, .28, .5, -3.6, Y, 2.3); cyl(s, brass, .09, .16, -3.4, Y + .37, 2.2); box3(s, wd, .38, .32, 2.4, -.32, Y, 2.5); box3(s, dark, .05, .75, 1.6, -.11, Y + .5, 2.5); soft(s, linen, .8, .3, .8, -2.1, Y + .05, 3.75, .5); soft(s, linen, .8, .55, .22, -1.94, Y + .05, 4.05, .5);
    cyl(s, brass, .02, 1.25, -5.65, Y, .75); cyl(s, linen, .2, .25, -5.65, Y + 1.2, .75, .13); this.lampL = [[-5.4, 1.7, .9, 5], [-4.4, 1.5, -2.5, 5], [4, 1.5, 3.4, 5], [4, 1.5, -3.4, 5]].map(([x, y, z, d]) => { const l = new THREE.PointLight(0xffc98a, 0, d + 2, 2); l.position.set(x, y + .4, z); s.add(l); return l; });
    const plant = (x, z, k = 1) => { cyl(s, clay, .15 * k, .3 * k, x, Y, z, .19 * k); many(s, G.leaf, green, [[x, Y + .62 * k, z, .26 * k, .34 * k, .26 * k], [x + .13 * k, Y + .86 * k, z, .2 * k, .26 * k, .2 * k], [x - .14 * k, Y + .8 * k, z + .06, .18 * k, .24 * k, .18 * k]]); }; plant(-.45, 4.05, 1.1); plant(-5.2, 5.6); plant(-.9, 5.6, .9); plant(1.65, .3, .8); soft(s, wd, .7, .3, .7, -3.6, Y, 5.4); soft(s, linen, .6, .3, .6, -4.6, Y, 5.4); soft(s, linen, .6, .3, .6, -2.6, Y, 5.4);
    // Dining
    soft(s, wd, 2, .08, 1, -2.9, Y + .5, .25); box3(s, wd2, .1, .5, .7, -3.6, Y, .25); box3(s, wd2, .1, .5, .7, -2.2, Y, .25); [-3.5, -2.9, -2.3].forEach(x => [-.55, 1.05].forEach(z => { soft(s, blue, .42, .08, .42, x, Y + .3, z); box3(s, dark, .32, .3, .32, x, Y, z); soft(s, blue, .42, .4, .07, x, Y + .38, z + (z < 0 ? -.19 : .19)); })); cyl(s, white, .16, .1, -2.9, Y + .58, .25, .22);
    // Kitchen
    [[-5.68, -2.7, .6, 3.4], [-4.3, -4.18, 2.1, .6]].forEach(([x, z, w, d]) => { box3(s, white, w, .55, d, x, Y, z); box3(s, dark, w + .04, .05, d + .04, x, Y + .55, z); }); box3(s, steel, .65, 1.25, .65, -2.98, Y, -4.1); soft(s, wd, .95, .56, 1.5, -4.1, Y, -2.4); soft(s, stone, 1.1, .06, 1.7, -4.1, Y + .56, -2.4); box3(s, mat('#0f1114', { roughness: .1 }), .42, .02, .62, -5.66, Y + .6, -2.4); box3(s, steel, .4, .03, .55, -5.66, Y + .59, -3.5); [-2.85, -1.95].forEach(z => { cyl(s, dark, .03, .4, -3.3, Y, z); cyl(s, blue, .17, .06, -3.3, Y + .4, z); });
    // Study
    box3(s, wd, 1.9, .06, .62, -1.3, Y + .45, -4.08); box3(s, dark, .06, .45, .55, -2.15, Y, -4.08); box3(s, dark, .06, .45, .55, -.45, Y, -4.08); box3(s, dark, .7, .42, .04, -1.3, Y + .55, -4.28); soft(s, blue, .5, .12, .5, -1.3, Y + .28, -3.35); soft(s, blue, .5, .5, .1, -1.3, Y + .38, -3.12); soft(s, so, .8, .38, 1.7, -2.12, Y, -1.95);
    // Bedrooms
    const bed = (x, z, m, w = 2) => { soft(s, wd2, 2.35, .22, w + .15, x, Y, z); soft(s, white, 2.2, .24, w, x, Y + .2, z); soft(s, m, 1.45, .08, w + .06, x - .4, Y + .41, z); soft(s, wd, .12, .85, w + .5, x + 1.2, Y, z); [-w / 4, w / 4].forEach(o => soft(s, linen, .42, .16, w / 2 - .14, x + .82, Y + .43, z + o)); [-w / 2 - .42, w / 2 + .42].forEach(o => { soft(s, wd, .42, .36, .45, x + .95, Y, z + o); cyl(s, linen, .11, .2, x + .95, Y + .46, z + o, .07); }); };
    bed(4.65, 2.1, this.sofaM); bed(4.65, -2.3, blue, 1.7); soft(s, mat('#ddd3c3', { roughness: 1 }), 2.6, .03, 2.9, 4.1, Y, 2.1); box3(s, wd, 2.5, 1.2, .5, 3.6, Y, 4.17); box3(s, dark, .03, 1, .03, 3.6, Y + .1, 3.9); box3(s, white, 2.4, 1.2, .5, 3.5, Y, -4.18); box3(s, dark, .02, 1, .02, 3.5, Y + .1, -3.91); plant(2.45, -.75, .8);
    // Bathrooms
    [[-3.1, -1], [3.4, 1]].forEach(([z, q]) => { box3(s, glass, .04, 1.1, .9, 1.05, Y, z + q * .75); soft(s, white, .4, .3, .55, .45, Y, z + q * .85); box3(s, white, .4, .32, .18, .45, Y + .1, z + q * 1.08); box3(s, wd, .42, .45, .75, 1.72, Y, z - q * .25); soft(s, white, .38, .1, .55, 1.72, Y + .45, z - q * .25); });
    [['Living', -3.6, 2.9], ['Dining', -2.9, .2], ['Kitchen', -4.6, -3], ['Study', -1.3, -2.6], ['Bedroom', 4.1, -2.4], ['Master bedroom', 4.1, 2.1], ['Balcony', -3, 5.5]].forEach(([n, x, z]) => this.label(n, x, 1.75, z));
    this.finish = () => { this.woodM.map = this.woodT[E.wood]; this.woodM.needsUpdate = true; this.sofaM.color.copy(col(SOFAS[E.sofa][1])); this.wake(); }; this.finish(); this.onNight = n => this.lampL.forEach(l => l.intensity = n * 2);
    this.rooms = { all: this.home, living: { th: .75, ph: .98, r: 11, x: -3.2, y: .5, z: 2.4 }, kitchen: { th: .8, ph: .85, r: 9, x: -4.3, y: .5, z: -2.6 }, master: { th: -.75, ph: .92, r: 9.5, x: 4.1, y: .5, z: 2 }, bedroom: { th: -.7, ph: .8, r: 9.5, x: 4, y: .5, z: -2.5 }, balcony: { th: .5, ph: 1.05, r: 9.5, x: -3, y: .5, z: 4.6 } }; this.anim = () => false;
  }

  /* ---- 3. Plots ---- */
  plots() {
    const s = this.scene; this.home = { th: .6, ph: 1.0, r: 37, x: 0, y: .5, z: 0 }; this.lim = [13, 48, .3, 1.42]; this.ground(mat('#a6b183', { roughness: 1 }));
    const road = mat('#5a5d61'), kerb = mat('#d8d3c8'), grass = mat('#86a565', { roughness: 1 }), white = mat('#f1ede5'), dark = mat('#3c3f45', { roughness: .5 }), wood = mat('#a06c43'), glass = mat('#6d95a6', { roughness: .08, metalness: .75 }), water = mat('#3fa9c4', { roughness: .06, metalness: .15 }); this.vm = { white, dark, wood, glass, grass };
    box3(s, grass, 27, .08, 20, 0, 0, 0); [[0, 0, 27, 1.7], [0, 6.6, 27, 1.2], [0, -6.6, 27, 1.2]].forEach(([x, z, w, d]) => { box3(s, kerb, w, .05, d + .3, x, .07, z); box3(s, road, w, .06, d, x, .08, z); }); [-12.4, 12.4].forEach(x => { box3(s, kerb, 1.5, .05, 14.4, x, .07, 0); box3(s, road, 1.2, .061, 14.3, x, .08, 0); }); box3(s, road, 40, .055, 1.7, 33, .02, 0); many(s, G.box, mat('#f5f2ea'), Array.from({ length: 14 }, (_, i) => [-11 + i * 1.7, .145, 0, .7, .01, .06]), false);
    [-1.25, 1.25].forEach(z => box3(s, white, .5, 1.7, .5, 13.6, .06, z)); box3(s, wood, .6, .3, 3.4, 13.6, 1.76, 0);
    this.plot = PLOTS.map((p, i) => { const m = mat('#ffffff', { roughness: .9 }), b = box3(s, m, 2.62, .1, 3.5, p.x, .08, p.z); b.userData.hit = () => plotPick(i + 1); this.picks.push(b); many(s, G.box, white, [[p.x - 1.31, .2, p.z, .05, .1, 3.5], [p.x + 1.31, .2, p.z, .05, .1, 3.5], [p.x, .2, p.z - 1.75, 2.62, .1, .05], [p.x, .2, p.z + 1.75, 2.62, .1, .05]], false); return { b, m, villa: null, k: 1 }; });
    PLOTS.forEach((p, i) => { if (p.v || E.built[i + 1]) this.villa(i, true); });
    // Park with clubhouse
    box3(s, mat('#79a05a', { roughness: 1 }), 8, .06, 4.5, 0, .07, 3.55); box3(s, kerb, 7.4, .02, .35, 0, .13, 3.5); box3(s, white, 2.6, .7, 1.6, -2, .1, 4.5); box3(s, glass, 2.3, .5, .05, -2, .16, 3.69); box3(s, wood, 3, .1, 2.1, -2, .8, 4.45); box3(s, kerb, 2.6, .05, 1.5, 1.7, .11, 4.6); box3(s, water, 2.2, .03, 1.1, 1.7, .15, 4.6);
    const t = []; for (let x = -11; x < 12; x += 1.5) t.push([x, 8.1, .9 + rnd() * .4], [x, -8.1, .9 + rnd() * .4]); [[-3.6, 2.2], [-2.4, 2.1], [3.4, 2.4], [2.4, 2.2], [3.5, 5.3], [.1, 5.2], [-3.7, 5.4], [.2, 2.2]].forEach(a => t.push([...a, .9])); for (let i = 0; i < 190; i++) { const a = rnd() * 6.28, r = 19 + rnd() * 36, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(z) > 2.4 || x < 0) t.push([x, z, 1.3 + rnd() * .9]); } trees(s, t);
    const hills = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; hills.push([Math.cos(a) * 80, -2, Math.sin(a) * 80, 17 + rnd() * 9, 9 + rnd() * 7, 17]); } many(s, G.leaf, mat('#8fa083', { flatShading: true }), hills, false);
    this.cars = ['#e8eaec', '#a8332c'].map((c, i) => { const g = this.car(s, c); g.userData.o = i * 18; return g; }); const post = []; for (let x = -10.5; x < 12; x += 3.5) post.push([x, .65, 1.15, .035, 1.2, .035]); many(s, G.box, dark, post); this.bulb = many(s, G.leaf, new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false }), post.map(p => [p[0], 1.28, 1.15, .08, .08, .08]), false); this.spots = [-7, 0, 7].map(x => { const l = new THREE.PointLight(0xffc885, 0, 9, 2); l.position.set(x, 1.7, 1); s.add(l); return l; });
    this.paintPlots = () => { PLOTS.forEach((p, i) => { const st = p.s, on = E.plot === i + 1, dim = E.only && st !== 'Available'; this.plot[i].m.color.copy(col(dim ? '#b9b7ae' : on ? '#ff7a1a' : { Available: '#4fae6b', Booked: '#e9b949', Sold: '#c9655a' }[st])); }); this.wake(); }; this.paintPlots(); this.onNight = n => { this.bulb.visible = n > .05; this.spots.forEach(l => l.intensity = n * 2.4); this.plot.forEach(p => { if (p.villa) p.villa.userData.w.emissiveIntensity = n * .9; }); };
    this.anim = dt => { this.plot.forEach(p => { if (p.villa && p.k < 1) { p.k = Math.min(1, p.k + dt / 1.1); const e = ease(p.k); p.villa.scale.set(1, Math.max(.01, e), 1); } }); this.cars.forEach(c => { const L = 50.2, d = (this.t * 2.2 + c.userData.o * 1.4) % L, z = 6.6; if (d < 12.4 * 2) { c.position.set(-12.4 + d, .15, 0); c.rotation.y = 0; } else { const q = d - 24.8; c.visible = true; c.position.set(12.4 - q, .15, 6.6); c.rotation.y = Math.PI; } }); return true; };
  }
  villa(i, now) {
    const { white, dark, wood, glass } = this.vm, p = PLOTS[i], g = new THREE.Group(), f = p.z > 0 ? (p.z > 5 ? 1 : -1) : (p.z < -5 ? -1 : 1), warm = mat('#6d95a6', { roughness: .1, metalness: .6, emissive: col('#ffb35c'), emissiveIntensity: (this.night || 0) * .9 }); g.position.set(p.x, .18, p.z); g.rotation.y = f > 0 ? 0 : Math.PI; g.userData.w = warm;
    box3(g, white, 1.9, .62, 1.9, 0, 0, -.35); box3(g, warm, 1.0, .42, .04, -.3, .08, .61); box3(g, wood, .3, .46, .05, .55, .03, .62); box3(g, dark, 2.06, .07, 2.1, 0, .62, -.3); box3(g, white, 1.35, .56, 1.6, -.25, .69, -.45); box3(g, warm, .95, .36, .04, -.25, .79, .36); box3(g, wood, .06, .56, .5, .46, .69, .1); box3(g, dark, 1.55, .06, 1.85, -.25, 1.25, -.4); box3(g, glass, .6, .2, .03, .68, .69, .62); box3(g, dark, .8, .04, 1, .55, .01, 1.15); trees(g, [[-1, 1.25, .55], [-1.05, -1.3, .5]]);
    this.scene.add(g); this.plot[i].villa = g; this.plot[i].k = now || calm ? 1 : 0; if (!now && !calm) g.scale.y = .01; g.traverse(o => { if (o.isMesh) o.userData.hit = () => plotPick(i + 1); }); this.picks.push(...g.children); this.wake();
  }

  /* ---- camera and loop ---- */
  size() { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.far = Math.max(1, 1.3 / (w / h)); if (w > 900) this.cam.setViewOffset(w, h, -w * .11, 0, w, h); else this.cam.setViewOffset(w, h, 0, h * .06, w, h); this.cam.updateProjectionMatrix(); this.wake(); }
  wake() { if (!this.raf && this.live && this.seen && !document.hidden) { this.last = 0; this.raf = requestAnimationFrame(t => this.tick(t)); } }
  fly(o) { Object.assign(this.w, o); const T = Math.PI * 2; this.v.th = this.w.th + (((this.v.th - this.w.th + Math.PI) % T) + T) % T - Math.PI; if (o !== this.home) this.spin = false; spinUi(); this.wake(); }
  zoom(k) { this.w.r = Math.max(this.lim[0], Math.min(this.lim[1], this.w.r * k)); this.wake(); }
  tick(now) {
    this.raf = 0; const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016; this.last = now; this.t += calm ? 0 : dt; if (this.spin && !this.held) this.w.th += dt * .07; const k = calm ? 1 : 1 - Math.exp(-dt * 4.2); let far = 0; for (const n of ['th', 'ph', 'r', 'x', 'y', 'z']) { const d = this.w[n] - this.v[n]; this.v[n] += d * k; far = Math.max(far, Math.abs(d)); }
    const v = this.v, r = v.r * this.far, c = this.cam; c.position.set(v.x + r * Math.sin(v.ph) * Math.sin(v.th), Math.max(.6, v.y + r * Math.cos(v.ph)), v.z + r * Math.sin(v.ph) * Math.cos(v.th)); c.lookAt(v.x, v.y, v.z); const busy = this.anim(dt);
    try { this.r.render(this.scene, c); } catch (e) { return stopWorld(); } if (!this.shown) { this.shown = 1; this.box.classList.add('on'); }
    const W = this.box.clientWidth, H = this.box.clientHeight; this.labels.forEach(l => { const q = l.p.clone().project(c); l.d.style.transform = `translate(${((q.x + 1) / 2 * W).toFixed(1)}px,${((1 - q.y) / 2 * H).toFixed(1)}px) translate(-50%,-50%)`; });
    if ((busy && !calm) || this.spin || far > .003 || this.held) { this.raf = this.seen && this.live && !document.hidden ? requestAnimationFrame(t => this.tick(t)) : 0; }
  }
  bind() {
    const b = this.r.domElement; let x, y, x0, y0, moved; b.onpointerdown = e => { x = x0 = e.clientX; y = y0 = e.clientY; moved = false; this.held = true; };
    b.onpointermove = e => { if (this.held) { if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) { moved = true; b.setPointerCapture(e.pointerId); if (this.spin) { this.spin = false; spinUi(); } } if (moved) { this.w.th -= (e.clientX - x) * .006; this.w.ph = Math.max(this.lim[2], Math.min(this.lim[3], this.w.ph - (e.clientY - y) * .004)); x = e.clientX; y = e.clientY; this.wake(); } } else if (e.pointerType === 'mouse') b.style.cursor = this.hit(e) ? 'pointer' : 'grab'; };
    b.onpointerup = e => { this.held = false; if (!moved) { const h = this.hit(e); if (h) h.object.userData.hit(h.point); } this.wake(); }; b.onpointercancel = () => { this.held = false; this.wake(); };
  }
  hit(e) { if (!this.picks.length) return null; const q = this.box.getBoundingClientRect(), r = new THREE.Raycaster(), p = { x: (e.clientX - q.left) / q.width * 2 - 1, y: 1 - (e.clientY - q.top) / q.height * 2 }; r.setFromCamera(p, this.cam); return r.intersectObjects(this.picks.filter(o => o.userData.hit))[0] || null; }
  free() { const keep = new Set(Object.values(G)); this.scene.traverse(o => { if (o.isMesh) { if (!keep.has(o.geometry)) o.geometry.dispose(); if (o.dispose && o.isInstancedMesh) o.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); if (this.sun.shadow.map) this.sun.shadow.map.dispose(); }
  stop() { this.live = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); this.free(); if (this.envR) this.envR.dispose(); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove(); this.box.classList.remove('on'); for (const k in G) delete G[k]; }
}
// Sample township
const PLOTS = [];
[-3.55, 3.55].forEach((z, r) => { for (let i = 0; i < 8; i++) { const x = -10.1 + i * 2.885; if (r === 1 && Math.abs(x) < 4.6) continue; const n = PLOTS.length; PLOTS.push({ x, z, s: ['Available', 'Sold', 'Available', 'Booked', 'Available', 'Sold', 'Available', 'Available', 'Sold', 'Available', 'Booked', 'Available'][n % 12], v: [1, 5, 8].includes(n), size: [1500, 1800, 2000][n % 3], face: z < 0 ? 'North' : 'South' }); } });
const flatInfo = f => ({ type: f > 17 ? '4 BHK sky home' : f % 3 ? '3 BHK' : '2 BHK', area: f > 17 ? 2350 : f % 3 ? 1480 : 1060, left: f % 4 === 0 ? 0 : 1 + f % 3 });
const lakh = n => n >= 1e7 ? '₹' + (n / 1e7).toFixed(2) + ' crore' : '₹' + Math.round(n / 1e5) + ' lakh';

function estPanel() {
  const chips = (k, l) => `<div class="chs">${l.map(([v, t, c]) => `<button data-e3 data-k="${k}" data-v="${v}" aria-pressed="${String(E[k]) === String(v)}">${c ? `<i style="background:${c}"></i>` : ''}${t}</button>`).join('')}</div>`;
  const time = `<label class="tm">Time of day<input type="range" id="e-time" min="0" max="1" step=".01" value="${E.time}"></label>`;
  if (E.at === 'tower') { const f = E.floor, q = flatInfo(f), pr = q.area * (7200 + f * 60); return `<h3>${f ? 'Floor ' + f : 'Pick a floor'}</h3>${f ? `<dl class="num"><dt>Home</dt><dd>${q.type}</dd><dt>Carpet area</dt><dd>${q.area.toLocaleString('en-IN')} sq ft</dd><dt>Price</dt><dd>${lakh(pr)}</dd><dt>Available</dt><dd>${q.left ? q.left + (q.left > 1 ? ' flats' : ' flat') : 'Sold out'}</dd></dl><button class="btn k s" data-e3 data-k="at" data-v="flat">See the flat inside</button>` : '<p>Click the tower, or use the slider. The floor slides out with its details.</p>'}<label class="tm">Floor<input type="range" id="e-floor" min="0" max="20" value="${f}"></label>${time}<button class="lk" data-e3 data-k="rise" data-v="1">Play the construction again</button>`; }
  if (E.at === 'flat') return `<h3>3 BHK, 1,480 sq ft</h3><p>Walk to a room, then change the finish.</p>${chips('room', [['all', 'Whole flat'], ['living', 'Living'], ['kitchen', 'Kitchen'], ['master', 'Master'], ['bedroom', 'Bedroom'], ['balcony', 'Balcony']])}<b>Floor</b>${chips('wood', WOODS.map((w, i) => [i, w[0], w[1]]))}<b>Fabric</b>${chips('sofa', SOFAS.map((w, i) => [i, w[0], w[1]]))}${time}`;
  const n = E.plot, p = PLOTS[n - 1], c = s => PLOTS.filter(x => x.s === s).length; return `<h3>${p ? 'Plot ' + n : 'Pick a plot'}</h3>${p ? `<dl class="num"><dt>Status</dt><dd>${p.s}</dd><dt>Size</dt><dd>${p.size.toLocaleString('en-IN')} sq ft</dd><dt>Facing</dt><dd>${p.face}</dd><dt>Price</dt><dd>${lakh(p.size * 3400)}</dd></dl>${p.v || E.built[n] ? '' : '<button class="btn k s" data-e3 data-k="build" data-v="1">Build a villa here</button>'}` : '<p>Click any plot to see its size, facing and price.</p>'}<ul class="lg num"><li><i style="background:#4fae6b"></i>Available ${c('Available')}</li><li><i style="background:#e9b949"></i>Booked ${c('Booked')}</li><li><i style="background:#c9655a"></i>Sold ${c('Sold')}</li></ul><label class="cmp"><input type="checkbox" id="e-only" ${E.only ? 'checked' : ''}>Show only available plots</label>${time}`;
}
function estViewer() {
  return `<div class="est"><div class="etb" role="tablist" aria-label="3D demos">${EST.map(([k, t]) => `<button role="tab" data-e3 data-k="at" data-v="${k}" aria-selected="${E.at === k}">${t}</button>`).join('')}</div><div class="ew" id="ew"><div class="e3" id="e3"><img src="/assets/estate-${E.at}.webp" alt="3D view of a sample property project"></div><div class="ep" id="ep">${estPanel()}</div><div class="ec"><button class="ar" data-e3 data-k="zoom" data-v=".82" aria-label="Zoom in">+</button><button class="ar" data-e3 data-k="zoom" data-v="1.22" aria-label="Zoom out">−</button><button class="ar" data-e3 data-k="spin" data-v="1" id="espin" aria-label="Turn by itself" aria-pressed="true"><svg class="i" viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.5-5.8M20 3v5h-5"/></svg></button><button class="ar" data-e3 data-k="full" data-v="1" aria-label="Full screen"><svg class="i" viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button></div></div><p class="enote">Drag to look around. Sample project: the names, prices and availability are made up for this demo.</p></div>`;
}
const spinUi = () => { const b = document.getElementById('espin'); if (b) b.setAttribute('aria-pressed', !!(world && world.spin)); };
const panelUi = () => { const p = document.getElementById('ep'); if (p) p.innerHTML = estPanel(); };
function floorPick(f, quiet) { E.floor = f; if (quiet) { const p = document.getElementById('ep'), r = document.getElementById('e-floor'); const had = document.activeElement === r; p.innerHTML = estPanel(); if (had) document.getElementById('e-floor').focus({ preventScroll: true }); } else panelUi(); if (world) world.fly(f ? { y: 1.3 + f * .62, r: 21, ph: 1.28 } : world.home); }
function plotPick(n) { E.plot = n; panelUi(); if (world) { world.paintPlots(); const p = PLOTS[n - 1]; world.fly({ x: p.x * .8, z: p.z * .8, r: 20, ph: .95 }); } }
function est3(d) {
  const { k, v } = d;
  if (k === 'at') { E.at = v; document.querySelectorAll('.etb button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); document.querySelector('#e3 img').src = `/assets/estate-${v}.webp`; panelUi(); if (world) { world.spin = !calm; world.load(v); spinUi(); } else mountEstate(true); }
  else if (k === 'room') { E.room = v; panelUi(); if (world) world.fly(world.rooms[v]); } else if (k === 'wood' || k === 'sofa') { E[k] = +v; panelUi(); if (world) world.finish(); }
  else if (k === 'zoom') world && world.zoom(+v); else if (k === 'spin') { if (world) { world.spin = !world.spin; spinUi(); world.wake(); } } else if (k === 'rise') { E.floor = 0; panelUi(); if (world) { world.fly(world.home); world.rise(); } }
  else if (k === 'build') { E.built[E.plot] = 1; if (world) world.villa(E.plot - 1); panelUi(); } else if (k === 'full') { const w = document.getElementById('ew'); if (document.fullscreenElement) document.exitFullscreen(); else if (w.requestFullscreen) w.requestFullscreen().catch(() => toast('Full screen is not available here.')); }
}
function stopWorld() { if (world) { world.stop(); world = null; } }
let estIo = null;
function mountEstate(now) {
  if (!now) { stopWorld(); if (estIo) estIo.disconnect(); } const b = document.getElementById('e3'); if (!b) return;
  const go = async () => { try { await loadThree(); if (b.isConnected && !world) world = new World(b); } catch (e) { stopWorld(); /* the still picture stays */ } };
  if (now) return go(); estIo = new IntersectionObserver(e => { if (e[0].isIntersecting) { estIo.disconnect(); go(); } }, { rootMargin: '300px' }); estIo.observe(b);
}
document.addEventListener('visibilitychange', () => { if (world) world.wake(); });

const spot = document.querySelector('[data-est]'); if (spot) { spot.outerHTML = estViewer(); mountEstate(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-e3]'); if (b) est3(b.dataset); });
document.addEventListener('input', e => { const t = e.target; if (t.id === 'e-time') { E.time = +t.value; if (world) world.hour(E.time); } if (t.id === 'e-floor') floorPick(+t.value, true); });
document.addEventListener('change', e => { if (e.target.id === 'e-only') { E.only = e.target.checked; panelUi(); if (world) world.paintPlots(); } });
})();
