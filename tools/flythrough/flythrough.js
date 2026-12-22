// Maungarangi flythrough: a 24 second 3D film built from the project's own photos.
// Timeline: the house prints layer by layer on a build bed, the clay model turns into the
// real photographs, the camera flies past the entry, photo cards float through the garden,
// and it settles on the closing title.
// Open index.html for a live loop, or add ?render=1 and call window.setTime(seconds) for
// frame-accurate rendering (see render.cjs).
import * as THREE from 'three';

const DUR = 24;
const RENDER = new URLSearchParams(location.search).has('render');
const IMG = '../../assets/img/';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 900);

function resize() {
  const w = RENDER ? 1920 : window.innerWidth;
  const h = RENDER ? 1080 : window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

// ---------- helpers ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const easeOutBack = (u) => { u = clamp(u); const c = 1.4; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

function speckle(g, w, h, seed, base, dark, light, n) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rnd(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? dark : light;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

// ---------- photos (the site's own images) ----------
const loadingMgr = new THREE.LoadingManager();
loadingMgr.onLoad = () => { window.READY = true; };
const loader = new THREE.TextureLoader(loadingMgr);
function photo(name) {
  const t = loader.load(IMG + name);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const P = {
  dusk: photo('maungarangi-dusk.jpg'),
  kitchen: photo('maungarangi-after-08.jpg'),
  fire: photo('maungarangi-living-fire.jpg'),
  bath: photo('maungarangi-bath-shower.jpg'),
  porch: photo('maungarangi-porch-dusk.jpg'),
};

// The dusk photo is 1260x841 px. Map a world point (x metres, y metres) on the front
// elevation to photo UVs: 47 px per metre, x=0 at px 630, ground line at px 470.
const PX_PER_M = 47, PX_X0 = 630, PX_GROUND = 470, IMG_W = 1260, IMG_H = 841;
function photoUV(geom) {
  const p = geom.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    uv[2 * i] = (PX_X0 + PX_PER_M * x) / IMG_W;
    uv[2 * i + 1] = 1 - (PX_GROUND - PX_PER_M * y) / IMG_H;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geom;
}

// ---------- shared textures ----------
const lawnTex = canvasTex(512, 512, (g, w, h) => speckle(g, w, h, 7, '#6b8a45', 'rgba(40,70,30,0.35)', 'rgba(150,185,100,0.3)', 9000), 60);
const gravelTex = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, 3, '#b9b3a7', 'rgba(90,84,76,0.45)', 'rgba(255,255,250,0.35)', 3000), 1);
const hedgeTex = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, 11, '#2f4b30', 'rgba(15,30,15,0.6)', 'rgba(110,150,80,0.4)', 2500), 6);
const stoneTex = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, 5, '#8c8880', 'rgba(60,58,52,0.5)', 'rgba(220,216,205,0.35)', 2200), 1);
// Weatherboard cladding: pale blue-grey boards with a shadow line under each board.
const weatherTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8ea3b4'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    g.fillStyle = 'rgba(40,55,70,0.35)'; g.fillRect(0, y + 14, w, 2);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y, w, 3);
  }
}, 2);
const deckTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8a5232'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(60,30,15,0.35)'; g.fillRect(0, y, w, 2); }
}, 1);
const glowTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,200,130,1)');
  gr.addColorStop(0.25, 'rgba(255,150,70,0.55)');
  gr.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, 1);
const dotTex = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,240,215,1)'); gr.addColorStop(1, 'rgba(255,240,215,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, 1);
scene.background = canvasTex(4, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#5f7480');
  gr.addColorStop(0.42, '#a9b6b8');
  gr.addColorStop(0.7, '#ecdcc8');
  gr.addColorStop(1, '#f4c79a');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, 1);
scene.fog = new THREE.Fog(0xc9c4b6, 90, 420);

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x5a5447, 1.05));
const sun = new THREE.DirectionalLight(0xffe4c2, 2.5);
sun.position.set(-40, 22, 38);
sun.target.position.set(0, 0, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// Warm interior light fades up at dusk, so the windows glow.
const interiorLights = [-7, -1.5, 4.5].map((x) => {
  const l = new THREE.PointLight(0xffb070, 0, 12, 2);
  l.position.set(x, 1.7, 0);
  scene.add(l);
  return l;
});

// ---------- print bed ----------
const printPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); // keeps y < constant
const bed = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 }));
bed.rotation.x = -Math.PI / 2; bed.position.y = -0.03; bed.receiveShadow = true;
scene.add(bed);
const grid = new THREE.GridHelper(140, 70, 0x5a5a5a, 0x3a3a3a);
grid.position.y = 0.01;
scene.add(grid);

const nozzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb36b, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
nozzle.scale.setScalar(3.4);
scene.add(nozzle);
const heatRing = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
heatRing.rotation.x = -Math.PI / 2;
scene.add(heatRing);

// ---------- house (built twice: clay model for the print, then the real photos) ----------
const CLAY = 0xd8d2c6;
function buildHouse(real) {
  const g = new THREE.Group();
  const list = [];
  const mat = (opts) => {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, ...opts });
    if (!real) m.clippingPlanes = [printPlane];
    list.push(m);
    return m;
  };
  const clayMat = () => mat({ color: CLAY, roughness: 0.95 });
  const wall = real ? mat({ color: 0xffffff, roughness: 0.85, map: weatherTex }) : clayMat();
  const roof = real ? mat({ color: 0x59606a, roughness: 0.7, metalness: 0 }) : clayMat();
  const stone = real ? mat({ color: 0xa8a49a, roughness: 0.95, map: stoneTex }) : clayMat();
  const deck = real ? mat({ color: 0xffffff, roughness: 0.8, map: deckTex }) : clayMat();
  const glass = real
    ? mat({ color: 0x1d2a36, emissive: 0xffb466, emissiveIntensity: 1.2, roughness: 0.15, metalness: 0 })
    : clayMat();
  // Photo facades use an unlit basic material: the photograph is already lit by the dusk sky.
  const photoMat = real
    ? new THREE.MeshBasicMaterial({ map: P.dusk, color: 0xf0ece6, transparent: true, side: THREE.DoubleSide })
    : clayMat();
  if (real) list.push(photoMat);

  const add = (geom, m, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geom, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const box = (w, h, d, x, y, z, m) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);

  // Photo facade: a flat plane on the front elevation with UVs taken from the photo.
  const facade = (x0, x1, y0, y1, z) => {
    const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
    photoUV(geo);
    const mesh = new THREE.Mesh(geo, photoMat);
    g.add(mesh);
    return mesh;
  };

  // Prism for a gable roof or porch: profile is a 2D polygon in (a,b), extruded from e0 to e1.
  // Side faces use index 0, caps use index 1.
  const prism = (profile, mapFn, e0, e1, sideMat, capMat) => {
    const tris = THREE.ShapeUtils.triangulateShape(profile.map(([a, b]) => new THREE.Vector2(a, b)), []);
    const pos = [];
    // Push a triangle with its winding set so the normal points outward (reference: outward dir).
    const pushTri = (a, b, c, outward) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), C = new THREE.Vector3(...c);
      const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
      const flip = nrm.dot(outward) < 0;
      for (const v of (flip ? [a, c, b] : [a, b, c])) pos.push(v[0], v[1], v[2]);
    };
    const V = (p, e) => mapFn(p[0], p[1], e);
    const n = profile.length;
    // profile centroid (in 2D) to know which side is outward
    const cx = profile.reduce((s, p) => s + p[0], 0) / n, cy = profile.reduce((s, p) => s + p[1], 0) / n;
    const axisDir = new THREE.Vector3(...V([cx, cy], e1)).sub(new THREE.Vector3(...V([cx, cy], e0)));
    for (let i = 0; i < n; i++) {
      const p0 = profile[i], p1 = profile[(i + 1) % n];
      const em = (e0 + e1) / 2;
      const mid = V([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], em);
      const ctr = V([cx, cy], em);
      const outward = new THREE.Vector3(mid[0] - ctr[0], mid[1] - ctr[1], mid[2] - ctr[2]);
      pushTri(V(p0, e0), V(p1, e0), V(p1, e1), outward);
      pushTri(V(p0, e0), V(p1, e1), V(p0, e1), outward);
    }
    const sideCount = pos.length / 3;
    for (const [i, j, k] of tris) {
      for (const e of [e0, e1]) {
        const out = axisDir.clone().multiplyScalar(e === e1 ? 1 : -1);
        pushTri(V(profile[i], e), V(profile[j], e), V(profile[k], e), out);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.addGroup(0, sideCount, 0);
    geo.addGroup(sideCount, pos.length / 3 - sideCount, 1);
    geo.computeVertexNormals();
    photoUV(geo);
    const mesh = new THREE.Mesh(geo, [sideMat, capMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  // Main body and its gable roof (ridge runs along x).
  box(23.5, 2.7, 7.2, -0.45, 1.35, 0, wall);
  prism([[-4.4, 2.6], [0, 4.9], [4.4, 2.6]], (a, b, e) => [e, b, a], -12.6, 11.6, roof, roof);

  // Two covered outdoor rooms: gable ridges run front to back, gable ends face the garden.
  const porches = [
    { x0: -12.2, x1: -4.6, xc: -8.4 },
    { x0: 4.0, x1: 11.3, xc: 7.65 },
  ];
  const zb = 3.4, zf = 8.2;
  for (const p of porches) {
    prism([[p.x0, 2.9], [p.xc, 5.2], [p.x1, 2.9]], (a, b, e) => [a, b, e], zb, zf, roof, photoMat);
    box(p.x1 - p.x0, 2.9, zf - zb, p.xc, 1.45, (zf + zb) / 2, wall);
    facade(p.x0, p.x1, 0, 2.9, zf + 0.02);
    // stone columns at the front corners
    box(0.55, 2.9, 0.55, p.x0 + 0.25, 1.45, 8.0, stone);
    box(0.55, 2.9, 0.55, p.x1 - 0.25, 1.45, 8.0, stone);
    // timber deck
    box(p.x1 - p.x0, 0.3, zf + 1.2 - zb, p.xc, 0.15, (zf + 1.2 + zb) / 2, deck);
  }

  // Central entry gable.
  prism([[-3.0, 2.7], [-1.4, 3.9], [0.2, 2.7]], (a, b, e) => [a, b, e], zb, 4.9, roof, photoMat);
  box(3.2, 2.7, 1.5, -1.4, 1.35, 4.15, wall);
  facade(-3.0, 0.2, 0, 2.7, 4.92);
  box(3.2, 0.3, 1.0, -1.4, 0.15, 5.4, deck);

  // Front wall facade, behind the porches.
  facade(-12.2, 11.3, 0, 2.7, 3.62);

  // Chimneys and cap
  for (const cx of [-4.9, 4.3]) {
    box(0.8, 2.4, 0.8, cx, 4.9, -0.9, stone);
    box(1.0, 0.2, 1.0, cx, 6.15, -0.9, roof);
  }

  // Back and side glazing: warm glow at dusk.
  for (const x of [-9, -5.5, -2, 1.5, 5, 8.5]) box(1.4, 1.1, 0.05, x, 1.5, -3.63, glass);
  box(0.05, 1.1, 1.6, 11.33, 1.5, 0.6, glass);
  box(0.05, 1.1, 1.6, -12.23, 1.5, 0.6, glass);

  return { group: g, list };
}

const clayHouse = buildHouse(false);
const realHouse = buildHouse(true);
const clayGroup = clayHouse.group;
const realGroup = realHouse.group;
scene.add(clayGroup, realGroup);

function setOpacity(list, o) {
  for (const m of list) { m.opacity = o; }
}

// ---------- garden ----------
const garden = new THREE.Group();
scene.add(garden);

const lawn = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 1, side: THREE.DoubleSide }));
lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.02; lawn.receiveShadow = true;
garden.add(lawn);

const apronShape = new THREE.Shape();
apronShape.absellipse(0, -12, 13.5, 6.2, 0, Math.PI * 2, false, 0);
const apron = new THREE.Mesh(new THREE.ShapeGeometry(apronShape, 48), new THREE.MeshStandardMaterial({ map: gravelTex, color: 0xddd8cd, roughness: 1, side: THREE.DoubleSide }));
apron.rotation.x = -Math.PI / 2; apron.position.y = 0.02; apron.receiveShadow = true;
garden.add(apron);

function ribbon(pts, w) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z;
    const L = Math.hypot(dx, dz) || 1;
    const nx = (-dz / L) * w / 2, nz = (dx / L) * w / 2;
    const p = pts[i];
    pos.push(p.x + nx, 0.03, p.z + nz, p.x - nx, 0.03, p.z - nz);
    uv.push(0, i * 0.6, 1, i * 0.6);
    if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const driveCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(12, 0, 8), new THREE.Vector3(5, 0, 22), new THREE.Vector3(-2, 0, 40),
  new THREE.Vector3(-6, 0, 62), new THREE.Vector3(-7, 0, 95),
]);
const drive = new THREE.Mesh(ribbon(driveCurve.getPoints(80), 5.6), new THREE.MeshStandardMaterial({ map: gravelTex, color: 0xddd8cd, roughness: 1, side: THREE.DoubleSide }));
drive.receiveShadow = true;
garden.add(drive);

const hedgeMat = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 1 });
for (const [w, h, d, x, z] of [[1.4, 2.8, 80, -34, 8], [1.4, 2.8, 80, 32, 8], [80, 2.8, 1.4, 0, -40]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hedgeMat);
  m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true;
  garden.add(m);
}

const barkMat = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 1 });
function tree(x, z, r, col) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.4, 8), barkMat);
  trunk.position.set(x, 1.7, z); trunk.castShadow = true;
  garden.add(trunk);
  const geo = new THREE.IcosahedronGeometry(r, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i), y0 = p.getY(i), z0 = p.getZ(i);
    const k = 1 + 0.22 * Math.sin(x0 * 1.7 + y0 * 2.3) * Math.cos(z0 * 1.9 + x0 * 0.7) + 0.08 * Math.sin(y0 * 5.1 + z0 * 3.3);
    p.setXYZ(i, x0 * k, y0 * k, z0 * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, flatShading: true }));
  m.position.set(x, 3.4 + r * 0.6, z);
  m.castShadow = true; m.receiveShadow = true;
  garden.add(m);
}
tree(-24, 14, 4.2, 0x51704a);
tree(-28, -8, 3.6, 0x667f4f);
tree(22, -10, 3.8, 0x5a7a4c);
tree(27, 18, 4.5, 0x6d8a52);
tree(-16, -22, 4.8, 0x4d6b47);
tree(12, -26, 4.4, 0x5f7d4e);
tree(-22, 34, 3.0, 0x7d9a5c);

// orchard blocks and posts to the west
const orchard = new THREE.Mesh(new THREE.PlaneGeometry(40, 80), new THREE.MeshStandardMaterial({ color: 0x557a46, roughness: 1 }));
orchard.rotation.x = -Math.PI / 2; orchard.position.set(-58, 0.01, -40);
garden.add(orchard);
const postGeo = new THREE.BoxGeometry(0.08, 1.9, 0.08);
const postMat = new THREE.MeshStandardMaterial({ color: 0x3f3a32, roughness: 1 });
const posts = new THREE.InstancedMesh(postGeo, postMat, 13 * 32);
{
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (let i = 0; i < 13; i++) for (let j = 0; j < 32; j++) {
    m4.makeTranslation(-78 + i * 2.5, 0.95, -80 + j * 2.5);
    posts.setMatrixAt(k++, m4);
  }
}
garden.add(posts);

// road to the east and the Mauao mountain behind the site
const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 300), new THREE.MeshStandardMaterial({ color: 0x58585c, roughness: 0.95 }));
road.rotation.x = -Math.PI / 2; road.position.set(42, 0.03, -20);
garden.add(road);
const mauao = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4f6356, roughness: 1 }));
mauao.scale.set(1, 0.42, 1); mauao.position.set(-70, 0, -190);
scene.add(mauao);
const mauao2 = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5b6d61, roughness: 1 }));
mauao2.scale.set(1, 0.5, 1); mauao2.position.set(95, 0, -210);
scene.add(mauao2);

// ---------- photo cards floating through the garden ----------
function card(tex, w, x, y, z, rotY) {
  const h = w / 1.5;
  const grp = new THREE.Group();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.14, h + 0.14), new THREE.MeshBasicMaterial({ color: 0xf7f5f1, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  front.position.z = 0.01;
  grp.add(back, front);
  grp.position.set(x, y, z);
  grp.rotation.y = rotY;
  grp.userData = { base: y, mats: [back.material, front.material], scale: 0 };
  scene.add(grp);
  return grp;
}
const cards = [
  card(P.kitchen, 3.4, 15.5, 3.0, 14.5, -0.9),
  card(P.fire, 3.4, -14.5, 3.8, 9.5, 0.8),
  card(P.bath, 3.0, 7.5, 6.2, 22, -0.3),
  card(P.porch, 3.4, -16.5, 6.4, 18, 0.5),
];
const cardTimes = [[10.8, 18.6], [11.6, 18.6], [12.4, 18.6], [13.2, 18.6]];

// ---------- dust motes ----------
const moteGeo = new THREE.BufferGeometry();
{
  const r = rnd(42), arr = [];
  for (let i = 0; i < 700; i++) arr.push((r() - 0.5) * 60, r() * 12, (r() - 0.5) * 50);
  moteGeo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
}
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: dotTex, size: 0.14, color: 0xffe6c4, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
scene.add(motes);

// ---------- camera path ----------
const KEYS = [
  { t: 0, p: [0, 34, 30], l: [-0.5, 0, 3] },
  { t: 4, p: [4, 20, 27], l: [-0.5, 1.2, 3] },
  { t: 7, p: [20, 4.2, 24], l: [-0.5, 2.2, 3] },
  { t: 10, p: [-18, 3.4, 22], l: [-0.5, 2.4, 3] },
  { t: 12, p: [-6, 2.0, 20], l: [-1.2, 1.8, 5] },
  { t: 13.2, p: [1.6, 1.8, 12], l: [-0.5, 1.9, 6] },
  { t: 15, p: [12, 2.6, 16], l: [4, 2.1, 5] },
  { t: 17.5, p: [14, 18, 40], l: [-0.5, 1.8, 3] },
  { t: 20, p: [-36, 24, 46], l: [-0.5, 1.5, 3] },
  { t: 24, p: [-6, 4, 26], l: [-0.5, 2.2, 3] },
];
const cr = (p0, p1, p2, p3, u) => 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
function camAt(t) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const k0 = KEYS[Math.max(0, i - 1)], k1 = KEYS[i], k2 = KEYS[i + 1], k3 = KEYS[Math.min(KEYS.length - 1, i + 2)];
  const u = clamp((t - k1.t) / (k2.t - k1.t));
  const pos = [0, 1, 2].map((c) => cr(k0.p[c], k1.p[c], k2.p[c], k3.p[c], u));
  const look = [0, 1, 2].map((c) => cr(k0.l[c], k1.l[c], k2.l[c], k3.l[c], u));
  return { pos, look };
}

// ---------- overlays ----------
const $ = (id) => document.getElementById(id);
const ov = { brand: $('brand'), layer: $('layer'), t1: $('t1'), t2: $('t2'), t3: $('t3') };
function fade(t, a, b, d = 0.6) { return clamp(Math.min((t - a) / d, (b - t) / d, 1)); }
function setOv(el, k, dy = 0) {
  el.style.opacity = k.toFixed(3);
  el.style.transform = `${el.dataset.base || ''} translateY(${(dy * (1 - k)).toFixed(1)}px)`;
}
ov.t1.dataset.base = 'translate(-50%,-50%)';
ov.t3.dataset.base = '';

// ---------- timeline ----------
const PRINT_END = 4.0;
const LAYERS = 120;
function setTime(t) {
  t = clamp(t, 0, DUR);

  // Print build: the clipping plane rises through the clay model, the nozzle traces the outline.
  const pr = clamp((t - 0.3) / (PRINT_END - 0.3));
  const printing = t < PRINT_END;
  const h = printing ? 0.05 + pr * 5.9 : 99;
  printPlane.constant = h;
  bed.visible = grid.visible = t < 4.4;
  garden.visible = t >= 4.4;
  nozzle.visible = heatRing.visible = printing;
  if (printing) {
    nozzle.position.set(13 * Math.cos(t * 4), h, 8 * Math.sin(t * 4));
    heatRing.position.set(-0.5, h + 0.03, 3);
  }

  // Clay model dissolves into the real photographed house between 4.2s and 6.2s.
  const mix = smooth((t - 4.2) / 1.2);
  clayGroup.visible = t < 6.4;
  realGroup.visible = t > 4.1;
  setOpacity(clayHouse.list, 1 - mix);
  setOpacity(realHouse.list, mix);
  clayGroup.visible = mix < 0.999;

  // Dusk: interior lights come up.
  const warm = smooth((t - 6) / 3);
  for (const l of interiorLights) l.intensity = 26 * warm;

  // Photo cards pop into the garden and fold away at the end.
  cards.forEach((c, i) => {
    const [a, b] = cardTimes[i];
    const s = t < b ? easeOutBack((t - a) / 0.9) : 1 - smooth((t - b) / 0.5);
    c.scale.setScalar(Math.max(0.001, s));
    c.position.y = c.userData.base + 0.15 * Math.sin(t * 0.9 + i * 1.7);
    c.rotation.y += 0; // keep the authored angle
    const o = t < b ? clamp((t - a) / 0.5) : 1 - clamp((t - b) / 0.5);
    for (const m of c.userData.mats) m.opacity = o;
  });

  motes.rotation.y = t * 0.015;

  // Camera
  const cam = camAt(t);
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  camera.lookAt(cam.look[0], cam.look[1], cam.look[2]);

  // Overlays
  const layer = Math.round(pr * LAYERS);
  ov.layer.textContent = `LAYER ${String(layer).padStart(3, '0')} / ${LAYERS}`;
  setOv(ov.brand, fade(t, 0.2, 18.8, 0.6) * 0.85);
  setOv(ov.layer, fade(t, 0.2, PRINT_END + 0.2, 0.3));
  setOv(ov.t1, fade(t, 1.6, 4.0, 0.5), 16);
  setOv(ov.t2, fade(t, 10.8, 14.2, 0.5), 16);
  setOv(ov.t3, fade(t, 19.4, 24, 0.6), 16);

  renderer.render(scene, camera);
}

window.setTime = setTime;
window.DUR = DUR;
window.READY = false;

if (RENDER) {
  setTime(0);
} else {
  const start = performance.now();
  const loop = () => {
    setTime(((performance.now() - start) / 1000) % DUR);
    requestAnimationFrame(loop);
  };
  loop();
}
