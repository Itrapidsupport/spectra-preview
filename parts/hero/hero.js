/*!
 * Spectra hero: interactive acoustic-ceiling field (WebGL2, three.js r170 pinned).
 * A field of perforated acoustic ceiling tiles that ripples like sound waves.
 * Reacts to pointer, touch, scroll (tiles fold into baffles) and device tilt.
 * No-WebGL / prefers-reduced-motion: static poster from hero.css, nothing loads.
 *
 * Usage:
 *   <section class="sh" data-spectra-hero> ... </section>   (auto-mounts on import)
 *   or: import { mountSpectraHero } from './hero.js'; mountSpectraHero(el, {...})
 */
export const THREE_URL = new URL('./three.module.min.js', import.meta.url).href;
const MAXR = 10;

const VERT = /* glsl */ `
precision highp float;
attribute vec2 aCell;
attribute float aSeed;
uniform float uTime;
uniform float uAmp;
uniform float uMorph;
uniform float uTiltGain;
uniform float uSpeed;
uniform vec4 uRipples[MAXR];
uniform vec3 uPointer;
varying vec3 vN;
varying vec3 vObjN;
varying vec3 vWorld;
varying vec2 vFaceUV;
varying float vH;
varying float vMorph;

float field(vec2 p){
  // room modes: slow standing-wave shimmer so the ceiling is never dead still
  float h = 0.11 * sin(p.x * 0.42 + uTime * 0.7) * sin(p.y * 0.33 - uTime * 0.45);
  h += 0.06 * sin(dot(p, vec2(0.21, 0.37)) * 2.0 - uTime * 1.3);
  // travelling sound-wave packets
  for (int i = 0; i < MAXR; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 7.0) continue;
    float d = distance(p, r.xy);
    float x = d - age * uSpeed;
    h += r.w * sin(x * 1.9) * exp(-x * x * 0.16) * exp(-age * 0.55) / (1.0 + d * 0.09);
  }
  // pressure bump under the cursor
  vec2 dp = p - uPointer.xy;
  h += uPointer.z * 0.42 * exp(-dot(dp, dp) * 0.22);
  h *= uAmp;
  return h / (1.0 + abs(h) * 0.85);     // soft-limit so stacked waves stay elegant
}

mat3 alignUp(vec3 n){
  vec3 v = vec3(n.z, 0.0, -n.x);
  float k = 1.0 / (1.0 + n.y);
  mat3 vx = mat3(0.0, v.z, -v.y,  -v.z, 0.0, v.x,  v.y, -v.x, 0.0);
  return mat3(1.0) + vx + vx * vx * k;
}

void main(){
  vec2 p = aCell;
  float e = 0.5;
  float h  = field(p);
  float hx = field(p + vec2(e, 0.0));
  float hz = field(p + vec2(0.0, e));
  vec2 g = vec2(hx - h, hz - h) / e;

  float m = clamp(uMorph * 1.8 - aSeed * 0.8, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  vec3 n = normalize(vec3(g.x * uTiltGain, 1.0, g.y * uTiltGain * (1.0 - 0.7 * m)));

  vec3 size = mix(vec3(0.94, 0.07, 0.94), vec3(0.14, 1.25, 0.985), m);
  vec3 local = position * size;
  local.y -= size.y * 0.5;              // hang from the ceiling plane
  mat3 R = alignUp(n);
  local = R * local;
  vec3 world = vec3(p.x, -h * (1.0 - 0.35 * m), p.y) + local;

  vN = R * normal;
  vObjN = normal;
  vec3 ps = position * size;
  vFaceUV = abs(normal.y) > 0.5 ? ps.xz : (abs(normal.x) > 0.5 ? ps.zy : ps.xy);
  vH = h;
  vMorph = m;
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uTile;
uniform vec3 uCrest;
uniform vec3 uTrough;
uniform vec3 uFog;
uniform vec3 uSpecCol;
uniform vec3 uPlenum;
uniform vec3 uLight;
uniform float uLightK;
uniform vec2 uFogRange;
uniform float uPerf;
uniform vec3 uScreenFade;   // x,y: fade band (fraction of height from bottom), z: strength
uniform vec2 uRes;
varying vec3 vN;
varying vec3 vObjN;
varying vec3 vWorld;
varying vec2 vFaceUV;
varying float vH;
varying float vMorph;

void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  float t = clamp(vH * 1.6, -1.0, 1.0);
  vec3 base = t > 0.0 ? mix(uTile, uCrest, t) : mix(uTile, uTrough, -t * 0.7);

  // micro-perforation: the acoustic face of the panel
  float bottom = step(0.5, -vObjN.y);
  float sideX = step(0.5, abs(vObjN.x));
  vec2 uv = vFaceUV * 9.0;
  float d = length(fract(uv) - 0.5);
  float w = fwidth(d);
  float hole = 1.0 - smoothstep(0.17 - w, 0.17 + w, d);
  float vis = 1.0 - smoothstep(0.07, 0.2, w);
  float perfMask = bottom * (1.0 - vMorph) + sideX * vMorph;
  base = mix(base, base * 0.55 + uPlenum * 0.12, hole * vis * perfMask * uPerf);

  // edges read as facets, shaded toward the leaf's blues rather than grey
  float edge = 1.0 - max(bottom * (1.0 - vMorph), sideX * vMorph);
  base = mix(base, mix(uTrough, uPlenum, 0.35), 0.55 * edge);

  vec3 Ld = normalize(vec3(-0.25, -1.0, 0.55));
  float nl = dot(N, Ld);
  float diff = max(nl, 0.0);
  float hl = 0.5 + 0.5 * nl;          // wrap light keeps baffle faces from going grey
  vec3 Lp = uLight - vWorld;
  float ld = length(Lp);
  Lp /= ld;
  float pd = max(dot(N, Lp), 0.0) * uLightK / (1.0 + ld * ld * 0.035);
  vec3 H = normalize(Lp + V);
  float spec = pow(max(dot(N, H), 0.0), 56.0) * uLightK * 0.55;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 col = base * (0.46 + 0.3 * hl + 0.25 * diff + 0.45 * pd) + uSpecCol * (spec + fres * 0.06);
  float f = smoothstep(uFogRange.x, uFogRange.y, distance(cameraPosition, vWorld));
  float sy = gl_FragCoord.y / uRes.y;
  f = max(f, (1.0 - smoothstep(uScreenFade.x, uScreenFade.y, sy)) * uScreenFade.z);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

const PLENUM_VERT = /* glsl */ `
varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PLENUM_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uPlenum;
uniform vec3 uFog;
uniform vec2 uFogRange;
uniform vec3 uLight;
uniform float uLightK;
uniform vec3 uScreenFade;
uniform vec2 uRes;
varying vec3 vWorld;
void main(){
  vec3 Lp = uLight - vWorld;
  float glow = uLightK * 0.35 / (1.0 + dot(Lp, Lp) * 0.06);
  vec3 col = uPlenum * (1.0 + glow);
  float f = smoothstep(uFogRange.x, uFogRange.y, distance(cameraPosition, vWorld));
  f = max(f, (1.0 - smoothstep(uScreenFade.x, uScreenFade.y, gl_FragCoord.y / uRes.y)) * uScreenFade.z);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

const DEFAULTS = {
  threeUrl: THREE_URL,
  lazy: true,            // wait until the hero is near the viewport and the main thread is idle
  rootMargin: '300px',
  maxDpr: 2,             // desktop pixel-ratio cap
  mobileMaxDpr: 1.5,     // coarse-pointer pixel-ratio cap
  autoRipples: true,     // ambient waves when nobody is interacting
  morphOnScroll: true,   // tiles fold into baffles as the hero scrolls away
  tilt: true,            // device-orientation parallax on touch devices (asks iOS permission on first tap)
  adaptive: true,        // drop pixel ratio, then far rows, if the device can't hold ~50fps
  intro: true,           // one opening wave on first frame
  screenFade: [0.44, 0.66], // fade the far ceiling into --sh-bg below this band (fraction of height from bottom) so the headline sits on calm ground; null to disable
  onReady: null,
  onFallback: null,
};

function hexToRgb(hex, fallback) {
  let h = String(hex || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return hexToRgb(fallback, '#000000');
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function readTheme(root) {
  const cs = getComputedStyle(root);
  const g = (name, fb) => hexToRgb(cs.getPropertyValue(name), fb);
  return {
    bg: g('--sh-bg', '#E3E8EE'),
    tile: g('--sh-tile', '#F3F5F7'),
    crest: g('--sh-crest', '#1F4278'),
    trough: g('--sh-trough', '#6C849E'),
    plenum: g('--sh-plenum', '#0A2C45'),
    spec: g('--sh-spec', '#FFFFFF'),
  };
}

export function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch (e) {
    return false;
  }
}

export function mountSpectraHero(root, options = {}) {
  if (!root) return null;
  if (root.__spectraHero) return root.__spectraHero;
  const o = Object.assign({}, DEFAULTS, options);
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const stage = root.querySelector('.sh__stage') || root;

  let THREE = null, renderer = null, scene = null, camera = null, mesh = null, plenum = null, mat = null, pmat = null;
  let raf = 0, running = false, visible = false, started = false, destroyed = false, staticMode = false;
  let io = null, ro = null, idleHandle = 0;
  let W = 1, H = 1, dpr = 1, dprCap = coarse ? o.mobileMaxDpr : o.maxDpr;
  let cols = 0, rows = 0, rowsKept = 0;
  let tSim = 0, last = 0, lastInput = -10, nextAuto = 1.2, rippleIdx = 0;
  let scrollP = 0, scrollS = 0;
  const ptr = { nx: 0, ny: 0.2, inside: false, sx: 0, sz: 0, has: false, lastX: 0, lastZ: 0, lastT: 0, strength: 0 };
  const tilt = { x: 0, y: 0, sx: 0, sy: 0, beta0: null, on: false };
  const perf = { frames: 0, acc: 0, fps: 0, windowStart: 0, sampleFrames: 0, cpuMs: 0, downgrades: 0 };
  const CAM = { y: -3.4, z: 9, fov: 48, pitch0: 9, pitch1: 24 };
  const listeners = [];
  const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); };

  function goStatic(reason) {
    staticMode = true;
    root.classList.remove('sh--live', 'sh--loading');
    root.classList.add('sh--static');
    root.dataset.shReason = reason;
    stop();
    if (typeof o.onFallback === 'function') o.onFallback(reason);
  }

  const api = {
    get state() { return staticMode ? 'static' : started ? (running ? 'running' : 'paused') : 'idle'; },
    stats() {
      return { fps: Math.round(perf.fps * 10) / 10, cpuMsPerFrame: Math.round(perf.cpuMs * 100) / 100, dpr, instances: cols * rowsKept, cols, rows: rowsKept, downgrades: perf.downgrades, state: api.state };
    },
    ripple(x, z, amp = 1) { addRipple(x, z, amp); },
    rippleAtScreen(nx, ny, amp = 1) { const p = screenToCeiling(nx, ny); if (p) addRipple(p.x, p.z, amp); },
    pause() { stop(); },
    /** Synchronous frame-cost benchmark (forces GPU completion each frame). Returns ms per frame. */
    bench(n = 120) {
      if (!renderer) return null;
      const gl = renderer.getContext(), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      renderFrame(1 / 60); sync();
      const t0 = performance.now();
      for (let i = 0; i < n; i++) { renderFrame(1 / 60); sync(); }
      return (performance.now() - t0) / n;
    },
    resume() { if (visible && !staticMode) startLoop(); },
    destroy,
  };
  root.__spectraHero = api;

  if (mqReduce.matches) { goStatic('reduced-motion'); return api; }
  if (!hasWebGL2()) { goStatic('no-webgl'); return api; }

  on(mqReduce, 'change', (e) => { if (e.matches) { destroyScene(); goStatic('reduced-motion'); } });

  // Lazy initialisation: observe, then load three when near the viewport and idle.
  io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      visible = en.isIntersecting;
      if (visible && !started && !staticMode) scheduleStart();
      if (started && !staticMode) (visible ? startLoop() : stop());
    }
  }, { rootMargin: o.lazy ? o.rootMargin : '100000px' });
  io.observe(root);
  on(document, 'visibilitychange', () => {
    if (document.hidden) stop(); else if (visible && started && !staticMode) startLoop();
  });

  function scheduleStart() {
    if (idleHandle) return;
    root.classList.add('sh--loading');
    const go = () => { idleHandle = 0; start().catch((err) => { console.warn('[spectra-hero]', err); goStatic('load-error'); }); };
    if (!o.lazy) return go();
    idleHandle = 'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 900 }) : setTimeout(go, 120);
  }

  async function start() {
    if (started || destroyed) return;
    started = true;
    THREE = await import(/* @vite-ignore */ /* webpackIgnore: true */ o.threeUrl);
    if (destroyed || staticMode) return;
    THREE.ColorManagement.enabled = false;
    const theme = readTheme(root);

    const canvas = document.createElement('canvas');
    canvas.className = 'sh__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('role', 'presentation');
    stage.prepend(canvas);
    on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); destroyScene(); goStatic('context-lost'); });

    measure();
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 1.75, alpha: false, stencil: false, depth: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    renderer.setClearColor(new THREE.Color().fromArray(theme.bg), 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(CAM.fov, W / H, 0.1, 90);

    const fogRange = new THREE.Vector2(coarse ? 9 : 11, coarse ? 26 : 33);
    const light = new THREE.Vector3(0, -2.6, 0);
    const ripples = Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, -100, 0));
    mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: { MAXR },
      uniforms: {
        uTime: { value: 0 }, uAmp: { value: 1 }, uMorph: { value: 0 }, uTiltGain: { value: 0.62 }, uSpeed: { value: 7 },
        uRipples: { value: ripples }, uPointer: { value: new THREE.Vector3(0, 0, 0) },
        uTile: { value: new THREE.Vector3(...theme.tile) }, uCrest: { value: new THREE.Vector3(...theme.crest) },
        uTrough: { value: new THREE.Vector3(...theme.trough) }, uFog: { value: new THREE.Vector3(...theme.bg) },
        uSpecCol: { value: new THREE.Vector3(...theme.spec) }, uPlenum: { value: new THREE.Vector3(...theme.plenum) },
        uLight: { value: light }, uLightK: { value: 0.9 }, uFogRange: { value: fogRange }, uPerf: { value: 1 },
        uScreenFade: { value: new THREE.Vector3(...(o.screenFade || [0, 0]), o.screenFade ? 1 : 0) }, uRes: { value: new THREE.Vector2(1, 1) },
      },
    });
    pmat = new THREE.ShaderMaterial({
      vertexShader: PLENUM_VERT,
      fragmentShader: PLENUM_FRAG,
      uniforms: {
        uPlenum: mat.uniforms.uPlenum, uFog: mat.uniforms.uFog, uFogRange: mat.uniforms.uFogRange,
        uLight: mat.uniforms.uLight, uLightK: mat.uniforms.uLightK,
        uScreenFade: mat.uniforms.uScreenFade, uRes: mat.uniforms.uRes,
      },
    });

    buildGrid();
    plenum = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), pmat);
    plenum.rotation.x = Math.PI / 2;  // faces down toward the camera
    plenum.position.set(0, 0.55, -20);
    scene.add(plenum);

    bindInput();
    ro = new ResizeObserver(() => onResize());
    ro.observe(root);
    if (o.intro) { addRipple(-1.5, CAM.z - 8, 1.15, 0.25); addRipple(4.5, CAM.z - 15, 0.7, 1.1); }

    updateCamera(0);
    mat.uniforms.uRes.value.set(canvas.width, canvas.height);
    renderer.render(scene, camera);   // first frame before fade-in
    root.classList.remove('sh--loading');
    requestAnimationFrame(() => root.classList.add('sh--live'));
    if (typeof o.onReady === 'function') o.onReady(api);
    if (visible) startLoop();
  }

  function measure() {
    const r = root.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
  }

  function buildGrid() {
    const aspect = W / H;
    const depth = coarse ? 28 : 36;
    const tanH = Math.tan((CAM.fov * Math.PI) / 360) * aspect;
    cols = Math.min(80, Math.max(14, 2 * Math.ceil(depth * tanH * 1.12) + 4));
    rows = depth + 6;
    const n = cols * rows;
    const cells = new Float32Array(n * 2);
    const seeds = new Float32Array(n);
    const zNear = CAM.z + 3;
    let i = 0;
    for (let r = 0; r < rows; r++) {               // near rows first, so trimming instanceCount drops the far ones
      for (let c = 0; c < cols; c++, i++) {
        cells[i * 2] = c - (cols - 1) / 2;
        cells[i * 2 + 1] = zNear - r;
        const rnd = Math.sin((c * 12.9898 + r * 78.233)) * 43758.5453;
        seeds[i] = (r / rows) * 0.85 + (rnd - Math.floor(rnd)) * 0.15;
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', box.getAttribute('position'));
    geo.setAttribute('normal', box.getAttribute('normal'));
    const idx = box.index.array, keep = [];
    box.groups.forEach((gr, gi) => { if (gi !== 2) for (let k = gr.start; k < gr.start + gr.count; k++) keep.push(idx[k]); }); // drop the hidden top face
    geo.setIndex(keep);
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    rowsKept = rowsKept ? Math.min(rowsKept, rows) : rows;
    geo.instanceCount = cols * rowsKept;
    box.dispose();
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  let resizeT = 0, lastAspect = 0;
  function onResize() {
    if (!renderer) return;
    measure();
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      const a = W / H;
      if (Math.abs(a - lastAspect) / Math.max(a, 0.01) > 0.08) { lastAspect = a; buildGrid(); }
    }, 150);
    if (!running) renderFrame(0);
  }

  function addRipple(x, z, amp, delay = 0) {
    const r = mat.uniforms.uRipples.value[rippleIdx];
    r.set(x, z, tSim + delay, amp);
    rippleIdx = (rippleIdx + 1) % MAXR;
  }

  const _v = { x: 0, y: 0, z: 0 };
  function screenToCeiling(nx, ny) {
    if (!camera) return null;
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    const dy = Math.max(v.y, 0.09);          // below the horizon: project onto the far ceiling
    const t = (0 - camera.position.y) / dy;
    _v.x = camera.position.x + v.x * t;
    _v.z = camera.position.z + v.z * t;
    return _v;
  }

  function bindInput() {
    const toNdc = (e) => {
      const r = root.getBoundingClientRect();
      ptr.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ptr.ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    on(root, 'pointermove', (e) => { toNdc(e); ptr.inside = true; ptr.has = true; lastInput = tSim; }, { passive: true });
    on(root, 'pointerleave', () => { ptr.inside = false; }, { passive: true });
    on(root, 'pointerdown', (e) => {
      if (e.target.closest('a,button,input,select,textarea,[data-sh-ignore]')) return;
      toNdc(e); ptr.has = true; ptr.inside = e.pointerType === 'mouse'; lastInput = tSim;
      const p = screenToCeiling(ptr.nx, ptr.ny);
      if (p) addRipple(p.x, p.z, 1.0);
    }, { passive: true });
    on(window, 'scroll', readScroll, { passive: true });
    readScroll();
    if (o.tilt && coarse && 'DeviceOrientationEvent' in window) {
      const attach = () => { if (!tilt.on) { tilt.on = true; on(window, 'deviceorientation', onOrient, { passive: true }); } };
      const DOE = window.DeviceOrientationEvent;
      if (typeof DOE.requestPermission === 'function') {
        const ask = () => { DOE.requestPermission().then((s) => { if (s === 'granted') attach(); }).catch(() => {}); };
        root.addEventListener('pointerup', ask, { once: true });
      } else attach();
    }
  }

  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    if (tilt.beta0 == null) tilt.beta0 = e.beta;
    tilt.x = Math.max(-1, Math.min(1, e.gamma / 28));
    tilt.y = Math.max(-1, Math.min(1, (e.beta - tilt.beta0) / 28));
  }

  function readScroll() {
    const r = root.getBoundingClientRect();
    scrollP = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
  }

  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 3.2);
    scrollS += (scrollP - scrollS) * (dt ? k : 1);
    tilt.sx += (tilt.x - tilt.sx) * (dt ? k : 1);
    tilt.sy += (tilt.y - tilt.sy) * (dt ? k : 1);
    const pxo = ptr.inside ? ptr.nx : 0, pyo = ptr.inside ? ptr.ny : 0;
    const pitch = (CAM.pitch0 + (CAM.pitch1 - CAM.pitch0) * scrollS + pyo * 1.6 + tilt.sy * 4) * (Math.PI / 180);
    const x = pxo * 0.7 + tilt.sx * 1.4;
    camera.position.set(x, CAM.y + scrollS * 0.6, CAM.z - scrollS * 2.5);
    camera.rotation.set(pitch, -pxo * 0.035 - tilt.sx * 0.06, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  function renderFrame(dt) {
    tSim += dt;
    const u = mat.uniforms;
    u.uTime.value = tSim;
    updateCamera(dt);

    // pointer: pressure bump + cursor light + wake ripples
    const target = ptr.has && ptr.inside ? 1 : 0;
    ptr.strength += (target - ptr.strength) * (1 - Math.exp(-dt * 4));
    let lx, lz;
    if (ptr.has) {
      const p = screenToCeiling(ptr.nx, ptr.ny);
      ptr.sx += (p.x - ptr.sx) * (1 - Math.exp(-dt * 9));
      ptr.sz += (p.z - ptr.sz) * (1 - Math.exp(-dt * 9));
      const dx = p.x - ptr.lastX, dz = p.z - ptr.lastZ, dist = Math.hypot(dx, dz);
      if (ptr.inside && dist > 1.4 && tSim - ptr.lastT > 0.14) {
        addRipple(p.x, p.z, Math.min(0.45, 0.16 + dist * 0.06));
        ptr.lastX = p.x; ptr.lastZ = p.z; ptr.lastT = tSim;
      }
    }
    if (!ptr.has || !ptr.inside) {          // idle light drifts slowly across the ceiling
      lx = Math.sin(tSim * 0.23) * 5 + tilt.sx * 5;
      lz = CAM.z - 9 + Math.sin(tSim * 0.17) * 3 - tilt.sy * 3;
      const w = ptr.has ? ptr.strength : 0;
      lx = lx * (1 - w) + ptr.sx * w; lz = lz * (1 - w) + ptr.sz * w;
    } else { lx = ptr.sx; lz = ptr.sz; }
    u.uLight.value.set(lx, -2.4, lz);
    u.uPointer.value.set(ptr.sx, ptr.sz, ptr.strength);

    if (o.autoRipples && tSim - lastInput > 2.5 && tSim > nextAuto) {
      addRipple((Math.random() - 0.5) * 12, camera.position.z - 7 - Math.random() * 12, 0.55 + Math.random() * 0.35);
      nextAuto = tSim + 1.7 + Math.random() * 1.4;
    }

    const intro = o.intro ? Math.min(1, tSim / 1.2) : 1;
    u.uAmp.value = (1 - scrollS * 0.6) * (0.35 + 0.65 * intro * intro * (3 - 2 * intro));
    u.uRes.value.set(renderer.domElement.width, renderer.domElement.height);
    if (o.screenFade) u.uScreenFade.value.z = 1 - Math.min(1, scrollS * 2.2);
    u.uMorph.value = o.morphOnScroll ? Math.max(0, Math.min(1, (scrollS - 0.08) / 0.6)) : 0;
    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const t0 = performance.now();
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
    last = now;
    renderFrame(dt);
    const cpu = performance.now() - t0;
    perf.cpuMs = perf.cpuMs ? perf.cpuMs * 0.95 + cpu * 0.05 : cpu;
    sampleFps(now);
  }

  function sampleFps(now) {
    if (!perf.windowStart) { perf.windowStart = now; perf.sampleFrames = 0; return; }
    perf.sampleFrames++;
    const span = now - perf.windowStart;
    if (span < 2000) return;
    perf.fps = (perf.sampleFrames * 1000) / span;
    perf.windowStart = now; perf.sampleFrames = 0;
    root.dataset.shFps = String(Math.round(perf.fps));
    if (!o.adaptive || tSim < 1.5 || perf.fps >= 50) return;
    perf.downgrades++;
    if (dpr > 1) {
      dpr = Math.max(1, dpr - 0.25);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
    } else if (rowsKept > 18) {
      rowsKept = Math.max(18, Math.round(rowsKept * 0.8));
      mesh.geometry.instanceCount = cols * rowsKept;
      mat.uniforms.uFogRange.value.y = Math.min(mat.uniforms.uFogRange.value.y, rowsKept - 4);
      mat.uniforms.uFogRange.value.x = Math.min(mat.uniforms.uFogRange.value.x, mat.uniforms.uFogRange.value.y * 0.4);
    } else {
      mat.uniforms.uPerf.value = 0;   // last resort: drop perforation detail
    }
  }

  function startLoop() {
    if (running || !renderer || staticMode) return;
    running = true;
    last = 0;
    perf.windowStart = 0;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function destroyScene() {
    stop();
    if (ro) { ro.disconnect(); ro = null; }
    if (mesh) { mesh.geometry.dispose(); mesh = null; }
    if (plenum) { plenum.geometry.dispose(); plenum = null; }
    if (mat) { mat.dispose(); mat = null; }
    if (pmat) { pmat.dispose(); pmat = null; }
    if (renderer) {
      const c = renderer.domElement;
      renderer.dispose();
      c.remove();
      renderer = null;
    }
  }

  function destroy() {
    destroyed = true;
    destroyScene();
    if (io) io.disconnect();
    if (idleHandle && 'cancelIdleCallback' in window) cancelIdleCallback(idleHandle);
    for (const [t, ev, fn, opt] of listeners) t.removeEventListener(ev, fn, opt);
    listeners.length = 0;
    root.classList.remove('sh--live', 'sh--loading');
    delete root.__spectraHero;
  }

  return api;
}

function autoMount() {
  document.querySelectorAll('[data-spectra-hero]').forEach((el) => mountSpectraHero(el));
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount, { once: true });
  else autoMount();
}
