import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// ---------------------------------------------------------------------------
// Room dimensions (metres). Floor spans x:[-W/2, W/2], z:[-D/2, D/2].
// ---------------------------------------------------------------------------
const W = 7.2;
const D = 5.4;
const H = 3;

// ---------------------------------------------------------------------------
// Renderer, scene, camera
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1714);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 100);
camera.position.set(-2.4, 4.1, 8.0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.1, 0.8, -0.3);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 1.5;
controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI * 0.49; // never go below the floor
controls.autoRotateSpeed = 0.6;
controls.update();

// ---------------------------------------------------------------------------
// Loading manager -> progress bar
// ---------------------------------------------------------------------------
const manager = new THREE.LoadingManager();
const barFill = document.getElementById('bar-fill');
const pct = document.getElementById('loader-pct');
manager.onProgress = (_url, loaded, total) => {
  const p = Math.round((loaded / total) * 100);
  barFill.style.width = p + '%';
  pct.textContent = p + '%';
};

const gltfLoader = new GLTFLoader(manager);
const texLoader = new THREE.TextureLoader(manager);
const anisotropy = renderer.capabilities.getMaxAnisotropy();

// ---------------------------------------------------------------------------
// Environment lighting (HDRI for soft reflections)
// ---------------------------------------------------------------------------
new HDRLoader(manager).load('/hdri/brown_photostudio_02.hdr', (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr;
});
scene.environmentIntensity = 0.35;

// ---------------------------------------------------------------------------
// PBR texture helper for the room shell (floor / walls)
// ---------------------------------------------------------------------------
function pbrMaterial(folder, tileSize, extra = {}, useColorMap = true, useRoughMap = true) {
  const load = (name, srgb) => {
    const t = texLoader.load(`/textures/${folder}/${name}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tileSize, 1 / tileSize); // UVs are in metres
    t.anisotropy = anisotropy;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: useColorMap ? load('Diffuse', true) : null,
    normalMap: load('nor_gl'),
    roughnessMap: useRoughMap ? load('Rough') : null,
    ...extra,
  });
}

// ---------------------------------------------------------------------------
// Room shell
// ---------------------------------------------------------------------------
const room = new THREE.Group();
scene.add(room);

// Floor – herringbone parquet
const floorMat = pbrMaterial('herringbone_parquet', 2.2, { color: 0xf0e0cc, roughness: 0.62, envMapIntensity: 0.5 }, true, false);
const floorGeo = new THREE.PlaneGeometry(W, D);
// make the UVs metric so the texture tiles at a real-world size
{
  const uv = floorGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D);
}
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
room.add(floor);

// Walls – painted plaster, warm tint. Each wall is a Shape (optionally with
// holes, e.g. the window) so UVs come out in metres automatically.
// (plaster relief from the normal/roughness maps, flat paint colour on top)
const wallMat = pbrMaterial('painted_plaster_wall', 2.5, {
  color: 0xeadccb,
  side: THREE.FrontSide,
  shadowSide: THREE.DoubleSide,
}, false);
const accentWallMat = pbrMaterial('painted_plaster_wall', 2.5, {
  color: 0x7d8c74, // sage-green accent wall behind the dining area
  side: THREE.FrontSide,
  shadowSide: THREE.DoubleSide,
}, false);

/** Walls with their outward-facing info so we can hide decor when viewed from outside. */
const walls = [];

function makeWall({ width, material, position, rotationY, holes = [] }) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, H);
  shape.lineTo(-width / 2, H);
  shape.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    p.moveTo(h.x0, h.y0);
    p.lineTo(h.x0, h.y1);
    p.lineTo(h.x1, h.y1);
    p.lineTo(h.x1, h.y0);
    p.closePath();
    shape.holes.push(p);
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;

  const group = new THREE.Group(); // wall + everything hung on it
  group.position.copy(position);
  group.rotation.y = rotationY;
  group.add(mesh);

  // Baseboard
  const skirting = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.11, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.55 })
  );
  skirting.position.set(0, 0.055, 0.01);
  skirting.receiveShadow = true;

  const decor = new THREE.Group(); // hidden when the camera is behind this wall
  decor.add(skirting);
  group.add(decor);
  room.add(group);

  // inward normal in world space
  const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  walls.push({ group, decor, normal, point: position.clone() });
  return { group, decor };
}

// Window on the right (+x) wall: local x runs along -z world, so a hole centred at 0
const WIN = { x0: -1.1, x1: 1.1, y0: 0.85, y1: 2.45 };

const backWall = makeWall({ width: W, material: wallMat, position: new THREE.Vector3(0, 0, -D / 2), rotationY: 0 });
const frontWall = makeWall({ width: W, material: wallMat, position: new THREE.Vector3(0, 0, D / 2), rotationY: Math.PI });
const leftWall = makeWall({ width: D, material: accentWallMat, position: new THREE.Vector3(-W / 2, 0, 0), rotationY: Math.PI / 2 });
const rightWall = makeWall({
  width: D,
  material: wallMat,
  position: new THREE.Vector3(W / 2, 0, 0),
  rotationY: -Math.PI / 2,
  holes: [WIN],
});

// Ceiling (faces down; invisible from above so we can look in)
const ceiling = new THREE.Mesh(
  new THREE.PlaneGeometry(W, D),
  new THREE.MeshStandardMaterial({ color: 0xf6f1ea, roughness: 0.9, shadowSide: THREE.DoubleSide })
);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = H;
ceiling.castShadow = true;
ceiling.receiveShadow = true;
room.add(ceiling);

// Window frame, mullions and glass (attached to the right wall's decor group)
{
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.45 });
  const t = 0.07; // frame thickness
  const depth = 0.16;
  const w = WIN.x1 - WIN.x0;
  const h = WIN.y1 - WIN.y0;
  const cx = (WIN.x0 + WIN.x1) / 2;
  const cy = (WIN.y0 + WIN.y1) / 2;
  const bars = [
    [w + t * 2, t, cx, WIN.y1 + t / 2], // top
    [w + t * 2, t, cx, WIN.y0 - t / 2], // bottom
    [t, h, WIN.x0 - t / 2, cy], // left
    [t, h, WIN.x1 + t / 2, cy], // right
    [0.04, h, cx, cy], // vertical mullion
    [w, 0.04, cx, WIN.y0 + h * 0.62], // transom
  ];
  for (const [bw, bh, x, y] of bars) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, depth), frameMat);
    m.position.set(x, y, 0);
    m.castShadow = true;
    rightWall.decor.add(m);
  }
  // sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.04, 0.26), frameMat);
  sill.position.set(cx, WIN.y0 - t - 0.02, 0.06);
  sill.castShadow = sill.receiveShadow = true;
  rightWall.decor.add(sill);

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshPhysicalMaterial({
      color: 0xdde9f0,
      transparent: true,
      opacity: 0.12,
      roughness: 0.05,
      metalness: 0,
      depthWrite: false,
    })
  );
  glass.position.set(cx, cy, 0);
  rightWall.decor.add(glass);
}

// Sky backdrop outside the window (a gradient, only visible through the window)
const skyCanvas = document.createElement('canvas');
skyCanvas.width = 4;
skyCanvas.height = 256;
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
function paintSky(top, bottom) {
  const ctx = skyCanvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  skyTex.needsUpdate = true;
}
paintSky('#9cc3e4', '#f4e6cf');
const sky = new THREE.Mesh(
  new THREE.PlaneGeometry(3.2, 2.4),
  new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.FrontSide, toneMapped: false })
);
sky.position.set(W / 2 + 0.25, (WIN.y0 + WIN.y1) / 2, 0);
sky.rotation.y = -Math.PI / 2;
rightWall.decor.attach(sky);

// ---------------------------------------------------------------------------
// Rugs (procedural canvas textures)
// ---------------------------------------------------------------------------
function rugTexture(draw, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function addNoise(ctx, s, alpha = 0.06) {
  const img = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * alpha;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// Round rug under the dining table
const roundRug = new THREE.Mesh(
  new THREE.CircleGeometry(1.55, 96),
  new THREE.MeshStandardMaterial({
    map: rugTexture((ctx, s) => {
      const r = s / 2;
      const rings = ['#b4643f', '#e9d9bf', '#c98a5a', '#e9d9bf', '#8e4a33', '#e9d9bf', '#d7b48c'];
      const radii = [1.0, 0.93, 0.9, 0.62, 0.58, 0.55, 0.24];
      rings.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(r, r, r * radii[i], 0, Math.PI * 2);
        ctx.fill();
      });
      // little diamond motifs between the rings
      ctx.fillStyle = '#8e4a33';
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * Math.PI * 2;
        const rr = r * 0.76;
        ctx.save();
        ctx.translate(r + Math.cos(ang) * rr, r + Math.sin(ang) * rr);
        ctx.rotate(ang + Math.PI / 4);
        ctx.fillRect(-10, -10, 20, 20);
        ctx.restore();
      }
      addNoise(ctx, s);
    }),
    roughness: 1,
  })
);
roundRug.rotation.x = -Math.PI / 2;
roundRug.position.set(-1.7, 0.004, 0.2);
roundRug.receiveShadow = true;
room.add(roundRug);

// Rectangular rug in the lounge
const loungeRug = new THREE.Mesh(
  new THREE.PlaneGeometry(2.9, 2.0),
  new THREE.MeshStandardMaterial({
    map: rugTexture((ctx, s) => {
      ctx.fillStyle = '#d9cbb5';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#4d5a4a';
      ctx.lineWidth = 18;
      ctx.strokeRect(40, 40, s - 80, s - 80);
      ctx.lineWidth = 4;
      ctx.strokeRect(80, 80, s - 160, s - 160);
      ctx.strokeStyle = 'rgba(77,90,74,0.35)';
      ctx.lineWidth = 3;
      for (let i = 140; i < s - 140; i += 36) {
        ctx.beginPath();
        ctx.moveTo(i, 120);
        ctx.lineTo(i, s - 120);
        ctx.stroke();
      }
      addNoise(ctx, s, 0.08);
    }),
    roughness: 1,
  })
);
loungeRug.rotation.x = -Math.PI / 2;
loungeRug.position.set(2.05, 0.004, -1.3);
loungeRug.receiveShadow = true;
room.add(loungeRug);

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------
const hemi = new THREE.HemisphereLight(0xfff4e6, 0x3b2c22, 0.55);
scene.add(hemi);

// Sun through the window
const sun = new THREE.DirectionalLight(0xffe2b8, 4.2);
sun.position.set(W / 2 + 6, 5.2, 2.5);
sun.target.position.set(0.5, 0, -0.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -7;
sun.shadow.camera.right = 7;
sun.shadow.camera.top = 6;
sun.shadow.camera.bottom = -6;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 25;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

// Warm pendant light over the dining table (positioned once the lamp loads)
const pendant = new THREE.PointLight(0xffc58a, 6, 9, 1.6);
pendant.castShadow = true;
pendant.shadow.mapSize.set(1024, 1024);
pendant.shadow.bias = -0.002;
pendant.shadow.radius = 5;
scene.add(pendant);

// Soft fill from the room interior, so the corners are not pitch black
const fill = new THREE.PointLight(0xffe7cf, 1.2, 12, 2);
fill.position.set(1.5, 2.6, 1.5);
scene.add(fill);

// Candle glow (switched on in evening mode)
const candle = new THREE.PointLight(0xff9a3c, 0, 3, 2);
scene.add(candle);

// ---------------------------------------------------------------------------
// Model loading + placement helpers
// ---------------------------------------------------------------------------
const modelPath = (id) => `/models/${id}/${id}_1k.gltf`;
const cache = new Map();

function loadModel(id) {
  if (!cache.has(id)) cache.set(id, gltfLoader.loadAsync(modelPath(id)));
  return cache.get(id);
}

/**
 * Places a copy of a Poly Haven model in the room.
 * The model is first normalised so its pivot sits at the centre of its
 * footprint, on the floor; then scale -> rotation -> position are applied.
 */
async function place(id, { position = [0, 0, 0], rotationY = 0, scale = 1, parent = room, name } = {}) {
  const gltf = await loadModel(id);
  const model = gltf.scene.clone(true);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map) m.map.anisotropy = anisotropy;
        if (m.transparent || m.alphaTest > 0) {
          m.alphaTest = Math.max(m.alphaTest, 0.5);
          m.transparent = false;
        }
      }
    }
  });

  // normalise pivot: bottom-centre of the bounding box
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));

  const holder = new THREE.Group();
  holder.name = name || id;
  holder.add(model);
  holder.scale.setScalar(scale);
  holder.rotation.y = rotationY;
  holder.position.set(...position);
  parent.add(holder);
  holder.userData.size = box.getSize(new THREE.Vector3()).multiplyScalar(scale);
  return holder;
}

// ---------------------------------------------------------------------------
// Furnishing
// ---------------------------------------------------------------------------
const deg = THREE.MathUtils.degToRad;
const TABLE_POS = new THREE.Vector3(-1.7, 0, 0.2);

const MODEL_IDS = [
  'round_wooden_table_01', 'dining_chair_02', 'modern_ceiling_lamp_01', 'ceramic_vase_01',
  'brass_candleholders', 'ClassicConsole_01', 'ornate_mirror_01', 'vintage_cabinet_01',
  'potted_plant_01', 'potted_plant_02', 'potted_plant_04', 'sofa_03', 'throw_pillows_01',
  'modern_coffee_table_01', 'mid_century_lounge_chair', 'side_table_01', 'hanging_picture_frame_01',
];

async function furnish() {
  // download everything in parallel, then place the pieces
  await Promise.all(MODEL_IDS.map(loadModel));

  // --- Dining area ---------------------------------------------------------
  const table = await place('round_wooden_table_01', {
    position: TABLE_POS.toArray(),
    rotationY: deg(15),
    scale: 0.8, // the source model is ~1 m tall: scale it down to a ~80 cm dining height
    name: 'Dining table',
  });
  const tableTop = table.userData.size.y;
  const tableRadius = Math.max(table.userData.size.x, table.userData.size.z) / 2;

  // Four chairs around the table. Each chair is scaled, moved onto a circle
  // around the table and rotated so it faces the table centre. Small angle and
  // distance offsets keep the arrangement from looking too mechanical.
  const chairs = [
    { angle: 0, offset: 0.0, tilt: 3 },
    { angle: 90, offset: 0.05, tilt: -4 },
    { angle: 180, offset: 0.12, tilt: 6 }, // pulled out a little
    { angle: 270, offset: 0.02, tilt: -2 },
  ];
  for (const [i, c] of chairs.entries()) {
    const a = deg(c.angle + 45);
    const r = tableRadius + 0.22 + c.offset;
    await place('dining_chair_02', {
      position: [TABLE_POS.x + Math.sin(a) * r, 0, TABLE_POS.z + Math.cos(a) * r],
      rotationY: a + Math.PI + deg(c.tilt), // chair front (+z) points at the table
      scale: 0.95,
      name: `Chair ${i + 1}`,
    });
  }

  // Pendant lamp above the table, hanging from the ceiling
  const lamp = await place('modern_ceiling_lamp_01', { position: [0, 0, 0], name: 'Pendant lamp' });
  lamp.position.set(TABLE_POS.x, H - lamp.userData.size.y, TABLE_POS.z);
  pendant.position.set(TABLE_POS.x, H - lamp.userData.size.y + 0.08, TABLE_POS.z);
  lamp.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = false; // the light sits inside the shade
    if (/glass|globe/.test(m.material.name)) {
      m.material = m.material.clone();
      m.material.emissive = new THREE.Color(0xffd29a);
      glowMaterials.push(m.material);
    }
  });
  applyMode();

  // Table-top decor
  await place('ceramic_vase_01', { position: [TABLE_POS.x - 0.12, tableTop, TABLE_POS.z + 0.05], scale: 0.6, name: 'Vase' });
  const candles = await place('brass_candleholders', {
    position: [TABLE_POS.x + 0.2, tableTop, TABLE_POS.z - 0.12],
    rotationY: deg(30),
    scale: 0.45,
    name: 'Candleholders',
  });
  candle.position.set(candles.position.x, tableTop + candles.userData.size.y + 0.05, candles.position.z);

  // Console table against the sage accent wall, mirror hung above it
  const sideboard = await place('ClassicConsole_01', {
    position: [-W / 2 + 0.25, 0, 0.2],
    rotationY: deg(90),
    name: 'Console table',
  });
  await place('ornate_mirror_01', {
    position: [-0.2, sideboard.userData.size.y + 0.25, 0.015], // left wall: local x == world -z
    scale: 1.6,
    parent: leftWall.decor,
    name: 'Mirror',
  });

  // Tall china cabinet on the back wall, behind the dining table
  await place('vintage_cabinet_01', {
    position: [-1.9, 0, -D / 2 + 0.36],
    rotationY: 0,
    scale: 0.9,
    name: 'China cabinet',
  });

  // Tall plant in the corner
  await place('potted_plant_01', { position: [-W / 2 + 0.45, 0, D / 2 - 0.5], rotationY: deg(40), scale: 1.15, name: 'Corner plant' });

  // --- Lounge area ---------------------------------------------------------
  const sofa = await place('sofa_03', { position: [2.1, 0, -D / 2 + 0.5], rotationY: 0, name: 'Sofa' });
  await place('throw_pillows_01', {
    position: [2.1, 0.42, -D / 2 + 0.52],
    rotationY: 0,
    name: 'Pillows',
  });
  await place('modern_coffee_table_01', { position: [2.05, 0, -1.3], rotationY: deg(90), name: 'Coffee table' });

  await place('mid_century_lounge_chair', {
    position: [2.85, 0, -0.15],
    rotationY: deg(-140),
    name: 'Lounge chair',
  });

  const side = await place('side_table_01', { position: [0.75, 0, -D / 2 + 0.4], name: 'Side table' });
  await place('potted_plant_04', { position: [0.75, side.userData.size.y, -D / 2 + 0.4], scale: 1.0, name: 'Succulent' });

  await place('potted_plant_02', { position: [W / 2 - 0.45, 0, 1.55], rotationY: deg(20), name: 'Floor plant' });

  // Picture above the sofa (on the back wall)
  await place('hanging_picture_frame_01', {
    position: [2.1, 1.3, 0.01], // back wall: local x == world x
    scale: 1.25,
    parent: backWall.decor,
    name: 'Picture frame',
  });

  Object.assign(window, { __room: room, __camera: camera, __controls: controls }); // handy for debugging in devtools
}

// ---------------------------------------------------------------------------
// Day / evening lighting modes
// ---------------------------------------------------------------------------
let evening = false;
const glowMaterials = []; // lamp glass that lights up in the evening
const modeBtn = document.getElementById('toggle-mode');
function applyMode() {
  if (evening) {
    sun.intensity = 0.25;
    sun.color.set(0x7d8fc4);
    hemi.intensity = 0.12;
    scene.environmentIntensity = 0.12;
    pendant.intensity = 14;
    fill.intensity = 0.5;
    candle.intensity = 1.4;
    paintSky('#141b33', '#3b2f4a');
    renderer.toneMappingExposure = 1.15;
    modeBtn.textContent = '☀️ Day';
    glowMaterials.forEach((m) => (m.emissiveIntensity = 1.6));
  } else {
    sun.intensity = 4.2;
    sun.color.set(0xffe2b8);
    hemi.intensity = 0.55;
    scene.environmentIntensity = 0.35;
    pendant.intensity = 3;
    fill.intensity = 1.2;
    candle.intensity = 0;
    paintSky('#9cc3e4', '#f4e6cf');
    renderer.toneMappingExposure = 1.0;
    modeBtn.textContent = '🌙 Evening';
    glowMaterials.forEach((m) => (m.emissiveIntensity = 0.15));
  }
}
modeBtn.addEventListener('click', () => {
  evening = !evening;
  applyMode();
});
applyMode();

const rotateBtn = document.getElementById('toggle-rotate');
rotateBtn.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  rotateBtn.classList.toggle('active', controls.autoRotate);
});

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
const tmp = new THREE.Vector3();
const timer = new THREE.Timer();

function updateWallVisibility() {
  // Hide decorations of walls the camera is behind (the wall itself is culled
  // by back-face culling but still casts shadows, so sunlight stays correct).
  for (const w of walls) {
    tmp.copy(camera.position).sub(w.point);
    w.decor.visible = tmp.dot(w.normal) > 0;
  }
}

function animate(time) {
  timer.update(time);
  const t = timer.getElapsed();
  controls.update();
  updateWallVisibility();
  if (evening) candle.intensity = 1.3 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23.7) * 0.08;
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

furnish()
  .catch((e) => console.error(e))
  .finally(() => {
    document.getElementById('loader').classList.add('done');
    renderer.setAnimationLoop(animate);
  });
