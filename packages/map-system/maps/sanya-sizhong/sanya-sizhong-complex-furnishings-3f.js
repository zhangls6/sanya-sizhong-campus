import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c } from './sanya-sizhong-complex.js';
import { furnishRestrooms } from './sanya-sizhong-complex-furnishings.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

const north = Math.PI, east = Math.PI / 2, west = -east;
const alongX = [0, 0, east], alongZ = [east, 0, 0];
const ink = 0x232d37, iron = 0x45515a, steel = 0xb2c2ca, pearl = 0xd4ddde, white = 0xf6f5ed;
const oak = 0xe2b77c, walnut = 0x774635, mahogany = 0x8c4030, leather = 0x503936;
const teal = 0x227c77, red = 0xc43737, gold = 0xf6c451, blue = 0x559ed1;
const covers = [0x4e838a, 0xd37358, gold, 0x588564, 0x6077a1, 0xcc996d, 0xe1dad0];
const pad = 0.024, gap = 0.015;
const { rooms3F: rooms, wallDepth, gym3F: gym } = c;

// 同一幅图可以贴到多处。按高度排进一张图集，留出采样边距，所有图文面只提交一次。
function createArtwork(root, gatewaySign) {
  const tiles = [];
  function artwork(w, h, draw) {
    const faces = [];
    tiles.push({ w, h, draw, faces });
    return (x, y, z, width, height, yaw) => faces.push({ x, y, z, width, height, yaw });
  }
  function finish() {
    const width = 2048, pad = 8;
    const rows = [];
    let height = 0;
    const vertices = [], normals = [], uvs = [], indices = [];
    for (const tile of tiles.sort((a, b) => b.h - a.h)) {
      let row = rows.find(r => r.left + tile.w + pad <= width);
      if (!row) {
        row = { left: pad, top: height + pad };
        rows.push(row);
        height += tile.h + 2 * pad;
      }
      tile.u = row.left;
      tile.v = row.top;
      row.left += tile.w + 2 * pad;
    }
    const paint = gatewaySign(width, height, (ctx, w, h, text) => {
      for (const tile of tiles) {
        ctx.save();
        ctx.translate(tile.u, tile.v);
        ctx.beginPath();
        ctx.rect(0, 0, tile.w, tile.h);
        ctx.clip();
        tile.draw(ctx, tile.w, tile.h, text);
        ctx.restore();
      }
    }, 0.14);
    for (const tile of tiles) {
      for (const { x, y, z, width: w, height: h, yaw } of tile.faces) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw), i = vertices.length / 3;
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const dx = (a - 0.5) * w;
          vertices.push(x + dx * cos, y + (b - 0.5) * h, z - dx * sin);
          normals.push(sin, 0, cos);
          uvs.push((tile.u + 1 + a * (tile.w - 2)) / width, 1 - (tile.v + 1 + (1 - b) * (tile.h - 2)) / height);
        }
        indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    paint.userData._disposableCampusMat = true;
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.name = 'Complex_Artwork3F';
    root.add(mesh);
  }
  return { artwork, finish };
}

export function buildComplexThirdFloorFurnishings(parent, { addBlock3F, gatewaySign }) {
  const root = new THREE.Group();
  root.name = 'Complex_Furnishings3F';
  root.position.y = c.ceiling2FY + 0.004;
  parent.add(root);
  const { artwork, finish } = createArtwork(root, gatewaySign);
  const material = options => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...options });
    mat.userData._disposableCampusMat = true;
    return mat;
  };
  const paint = material(), satin = material({ roughness: 0.78 });
  const clear = material({ transparent: true, opacity: 0.32, depthWrite: false });
  clear.userData._isWindowGlass = true;
  const cube = new THREE.BoxGeometry(), round = new THREE.CylinderGeometry(1, 1, 1, 16);
  const batches = [];
  function batch(name, geometry = cube, mat = paint) {
    const parts = [];
    batches.push({ name, geometry, mat, parts });
    return (color, x, y, z, w, h, d, rotation) => {
      parts.push({ color, position: [x, y, z], scale: [w, h, d], rotation });
    };
  }
  const box = batch('Panels'), frame = batch('Steel', cube, satin);
  const pipe = batch('Pipes', round, satin), drum = batch('Cylinders', round);
  const glass = batch('CabinetGlass', cube, clear);
  const oval = batch('Ceramics', new THREE.SphereGeometry(1, 16, 10));
  const block = (x, z, w, d) => addBlock3F(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  const kit = { batch, box, frame, pipe, drum, glass, oval, block, artwork, satin };
  kit.plant = createPlants(kit);
  furnishTerraces(kit);
  furnishGym(kit);
  furnishCorridor(kit);
  furnishAcademic(kit);
  furnishPrinting(kit);
  furnishExecutive(kit, rooms.principal, true);
  furnishExecutive(kit, rooms.vicePrincipal, false);
  furnishMeeting(kit);
  furnishParty(kit);
  furnishLogistics(kit);
  furnishWashrooms(kit);
  finish();

  const tint = new THREE.Color();
  for (const { name, geometry, mat, parts } of batches) {
    const mesh = addInstancedBatch(root, 'Complex_3F_' + name, geometry, mat, parts, { receiveShadow: false });
    parts.forEach(({ color }, i) => mesh.setColorAt(i, tint.setHex(color)));
  }
}

// 共用洁具只借用绘图回调。旧镜面的高光参数留在描述对象上，实际镜片、门牌统一进三层图集。
function furnishWashrooms(kit) {
  const { artwork, box, frame, block, batch } = kit;
  const gatewaySign = (w, h, draw) => ({ face: artwork(w, h, draw) });
  function plaque(name, tile, x, y, z, w, h, yaw, rim) {
    const side = yaw === west;
    if (side) x = c.womensRestroom3F.minX - gap - 0.022;
    box(rim, x, y, z, w, h, 0.044, [0, yaw, 0]);
    tile.face(x + Math.sin(yaw) * 0.04, y, z + Math.cos(yaw) * 0.04, w - 0.042, h - 0.042, yaw);
    block(x, z, side ? 0.072 : w, side ? w : 0.072);
  }
  // 共用函数的镜框中心距墙 80mm，整套内移至 39mm，最厚的边框背面留 15mm。
  furnishRestrooms({
    ...kit, gatewaySign, plaque,
    batch(name, geometry, tile) {
      if (name !== 'RestroomMirrors') return batch(name, geometry, tile);
      const mirror = batch(name, geometry);
      return (color, x, y, z, d, h, w) => {
        mirror(0xd7e5e9, x - 0.041, y, z, d, h, w);
        tile.face(x - 0.041 + d / 2 + gap, y, z, w - 0.006, h - 0.006, east);
      };
    },
    frame(color, x, y, z, d, h, w) {
      frame(color, d === 0.048 ? x - 0.041 : x, y, z, d, h, w);
    },
  }, c.corridor3F.maxZ - gap - 0.022);
}

// 将细长椭球沿叶脉弯成拱形，共用一份几何体，靠旋转和长短错落形成多层叶轮。
function createPlants({ batch, drum, block }) {
  const pot = batch('Pots', new THREE.CylinderGeometry(1, 0.73, 1, 18));
  const crown = batch('Foliage', new THREE.IcosahedronGeometry(1, 1));
  const blade = new THREE.SphereGeometry(1, 10, 8);
  const p = blade.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) + 1) / 2;
    p.setXYZ(i, p.getX(i) * (1.2 - t), p.getY(i) * 0.08 + 3.6 * t * (1 - t) - 0.32 * t, t);
  }
  blade.computeVertexNormals();
  const leaf = batch('LeafBlades', blade);
  const greens = [0x286247, 0x47865a, 0x6ca14c, 0x30805b];
  return (x, z, kind, index = 0) => {
    const tall = kind === 'tree', r = tall ? 0.266 : 0.209, h = tall ? 0.48 : 0.35;
    const clay = index % 2 ? 0x29594f : 0xad6043;
    pot(clay, x, h / 2, z, r, h, r);
    drum(clay, x, h + 0.024, z, r + 0.018, 0.048, r + 0.018);
    drum(0x533b32, x, h + 0.06, z, r - 0.012, 0.024, r - 0.012);
    block(x, z, 2 * r, 2 * r);
    if (kind === 'palm') {
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + index, u = x + Math.sin(a) * 0.095, v = z + Math.cos(a) * 0.095;
        const len = 0.36 + k * 0.176;
        drum(0x836445, u, h + 0.072 + len / 2, v, 0.032, len, 0.032);
        for (let j = 0; j < 10; j++) {
          const l = 0.27 + j % 3 * 0.045;
          leaf(greens[(j + k) % 4], u, h + len + 0.072, v, 0.058, 0.16 + j % 2 * 0.09, l, [0, a + j * 0.628, 0]);
        }
      }
      return;
    }
    const trunk = tall ? 0.96 : 0.27;
    drum(0x765238, x, h + 0.072 + trunk / 2, z, tall ? 0.066 : 0.038, trunk, tall ? 0.066 : 0.038);
    const mid = h + trunk + 0.1, radius = tall ? 0.32 : 0.246;
    crown(greens[0], x, mid, z, radius, radius * 1.18, radius);
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4 + index, s = Math.sin(a), t = Math.cos(a);
      const u = x + s * radius * 0.62, v = z + t * radius * 0.62;
      const y = mid + (j % 3 - 0.8) * radius * 0.71;
      crown(greens[1 + j % 3], u, y, v, radius * 0.68, radius * 0.73, radius * 0.68);
      if (kind !== 'bloom') continue;
      for (let i = -1; i <= 1; i++) {
        crown(i ? 0xd33375 : 0xf16b99, u + s * 0.151 + t * i * 0.053,
          y + (i ? 0.06 : 0.115), v + t * 0.151 - s * i * 0.053, 0.058, 0.06, 0.058);
      }
    }
  };
}

function furnishTerraces({ plant, batch, drum, pipe, block }) {
  for (const [wing, count] of [[c.terrace3FWest, 14], [c.terrace3FEast, 16]]) {
    const pitch = (wing.maxX - wing.minX - 2) / (count - 1);
    for (let i = 0; i < count; i++) {
      plant(wing.minX + 1 + pitch * i, -6.12, ['palm', 'shrub', 'bloom'][i % 3], i);
    }
  }
  const hose = batch('WaterHoses', new THREE.TorusGeometry(0.246, 0.016, 8, 36));
  const handle = batch('PailHandles', new THREE.TorusGeometry(0.164, 0.009, 6, 18, Math.PI));
  const bucket = batch('Pails', new THREE.LatheGeometry([
    [0, 0], [0.12, 0], [0.16, 0.29], [0.15, 0.29], [0.11, 0.02], [0, 0.02],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 20));
  for (const x of [-30.2, -8.8]) {
    const z = -2.85;
    bucket(white, x, 0, z, 1, 1, 1);
    drum(0x95d0de, x, 0.172, z, 0.13, 0.024, 0.13);
    handle(steel, x, 0.256, z, 1, 1, 1);
    pipe(teal, x, 0.421, z, 0.016, 0.112, 0.016, alongX);
    for (let i = 0; i < 4; i++) hose(0x83c8e2, x, 0.016 + i * 0.033, z, 1, 1, 1, alongZ);
    block(x, z, 0.53, 0.53);
  }
}

// axis 为实际墙皮，u 为沿墙坐标；画框背面和画纸分别退开 15mm。
function wallArt({ box }, axis, u, yaw, y, w, h, face, rim = walnut, depth = 0.048) {
  const side = Math.abs(yaw) === east, dir = yaw === east || yaw === 0 ? 1 : -1;
  const mid = axis + dir * (gap + depth / 2), front = mid + dir * (depth / 2 + gap);
  box(rim, side ? mid : u, y, side ? u : mid, w, h, depth, [0, yaw, 0]);
  face(side ? front : u, y, side ? u : front, w - 0.058, h - 0.058, yaw);
}

function lettering({ artwork }, label, paper = '#166c69', color = '#fff9de', w = 544, h = 96) {
  return artwork(w, h, (ctx, width, height, text) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, width - 12, height - 12);
    text(label, width / 2, height / 2, Math.min(60, height * 0.56), color, width - 30);
  });
}

// 圆杆的两端由同一组坐标确定，供器材斜撑、车架和鹅颈话筒复用。
function rod({ pipe }, color, r, a, b) {
  const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const len = v.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
  const { x, y, z } = new THREE.Euler().setFromQuaternion(q);
  pipe(color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, len, r, [x, y, z]);
}

function cardio(kit) {
  const { box, frame, pipe, drum, block, batch } = kit;
  const deck = batch('TreadmillBelts');
  const z = -7.15;
  for (const x of [-25.2, -22.6, -20, -17.4, -14.8]) {
    frame(iron, x, pad + 0.063, z, 0.88, 0.126, 1.78);
    deck(ink, x, 0.182, z + 0.116, 0.654, 0.064, 1.548);
    box(iron, x, 0.22, z - 0.774, 0.88, 0.14, 0.232);
    for (const s of [-1, 1]) {
      const u = x + s * 0.384;
      frame(steel, u, 0.187, z + 0.116, 0.112, 0.074, 1.548);
      rod(kit, iron, 0.042, [u, 0.29, z - 0.746], [u, 1.23, z - 0.478]);
      pipe(steel, u, 1.037, z - 0.256, 0.035, 0.54, 0.035, alongZ);
      pipe(ink, u, 1.037, z + 0.104, 0.039, 0.18, 0.039, alongZ);
    }
    // 屏幕与指示条按同一倾角向使用者倾斜。
    const angle = -0.52;
    const consolePart = (color, dx, dy, dz, w, h, d) => {
      box(color, x + dx, 1.3 + dy * Math.cos(angle) - dz * Math.sin(angle),
        z - 0.53 + dy * Math.sin(angle) + dz * Math.cos(angle), w, h, d, [angle, 0, 0]);
    };
    consolePart(ink, 0, 0, 0, 0.86, 0.34, 0.106);
    consolePart(0x16485a, 0, 0.03, 0.066, 0.59, 0.18, 0.026);
    for (let i = 0; i < 9; i++) {
      const h = 0.032 + (i * 3 % 7) * 0.012;
      consolePart(i < 7 ? 0x70dbce : gold, (i - 4) * 0.053, h / 2 - 0.03, 0.084, 0.036, h, 0.01);
    }
    consolePart(red, 0, -0.112, 0.083, 0.11, 0.074, 0.06);
    block(x, z, 0.88, 1.78);
  }
  const wheel = batch('Flywheels', new THREE.TorusGeometry(0.225, 0.024, 8, 28));
  for (const x of [-27.2, -12.3]) {
    const v = -7;
    for (const s of [-1, 1]) {
      frame(ink, x, pad + 0.04, v + s * 0.55, 0.64, 0.08, 0.096);
      rod(kit, iron, 0.042, [x, 0.104, v + s * 0.55], [x, 0.473, v + 0.08]);
      const u = x + s * 0.088;
      rod(kit, red, 0.028, [u, 0.386, v - 0.375], [u, 0.782, v - 0.44]);
      const pedal = x + s * 0.15;
      rod(kit, steel, 0.018, [pedal, 0.446, v + 0.08], [pedal, 0.446 + s * 0.15, v + 0.08]);
      frame(ink, pedal, 0.446 + s * 0.15, v + 0.08, 0.126, 0.036, 0.107);
    }
    drum(steel, x, 0.386, v - 0.375, 0.201, 0.09, 0.201, alongX);
    wheel(red, x, 0.386, v - 0.375, 1, 1, 1, [0, east, 0]);
    pipe(iron, x, 0.446, v + 0.08, 0.04, 0.30, 0.04, alongX);
    rod(kit, iron, 0.046, [x, 0.473, v + 0.08], [x, 0.95, v + 0.32]);
    rod(kit, red, 0.045, [x, 0.59, v + 0.14], [x, 0.782, v - 0.44]);
    box(ink, x, 0.99, v + 0.32, 0.234, 0.08, 0.303);
    pipe(steel, x, 0.94, v - 0.44, 0.036, 0.316, 0.036);
    pipe(ink, x, 1.128, v - 0.44, 0.034, 0.64, 0.034, alongX);
    block(x, v, 0.64, 1.30);
  }
}

function strength({ frame, box, pipe, drum, block }) {
  const x = -27.02, z = -4.76;
  for (const s of [-1, 1]) {
    const u = x + s * 0.447;
    frame(iron, u, pad + 0.05, z, 0.12, 0.1, 1.02);
    frame(iron, u, 1.172, z - 0.27, 0.096, 2.096, 0.106);
    frame(iron, u, 2.27, z, 0.096, 0.1, 0.746);
    pipe(steel, x + s * 0.184, 1.15, z - 0.26, 0.018, 2.14, 0.018);
    pipe(ink, x + s * 0.374, 1.878, z + 0.298, 0.032, 0.234, 0.032, alongX);
  }
  frame(iron, x, 2.27, z + 0.30, 0.798, 0.1, 0.112);
  pipe(ink, x, 2.058, z + 0.298, 0.012, 0.324, 0.012);
  pipe(steel, x, 1.878, z + 0.298, 0.019, 0.514, 0.019, alongX);
  for (let i = 0; i < 10; i++) box(red, x, pad + 0.038 + i * 0.087, z - 0.26, 0.30, 0.076, 0.29);
  block(x, z, 1.04, 1.02);

  for (const u of [-25.2, -22.84]) {
    for (const s of [-1, 1]) {
      frame(iron, u + s * 0.51, pad + 0.56, -4.63, 0.084, 1.12, 0.11);
      frame(iron, u, pad + 0.048, -4.09 + s * 0.51, 0.62, 0.096, 0.128);
      frame(steel, u, 0.25, -4.09 + s * 0.51, 0.094, 0.26, 0.096);
      for (let j = 0; j < 3; j++) {
        const r = 0.196 - 0.026 * j;
        drum(j === 1 ? red : ink, u + s * (0.65 + j * 0.078), 1.171, -4.63, r, 0.068, r, alongX);
      }
    }
    pipe(steel, u, 1.171, -4.63, 0.027, 1.86, 0.027, alongX);
    frame(iron, u, 0.421, -4.09, 0.16, 0.082, 1.42);
    box(ink, u, 0.519, -3.578, 0.415, 0.114, 0.43);
    box(red, u, 0.607, -4.39, 0.412, 0.112, 1.13, [0.16, 0, 0]);
    block(u, -4.63, 1.86, 0.42);
    block(u, -4.10, 0.63, 1.74);
  }
  const v = -3.36;
  for (const s of [-1, 1]) frame(iron, x + s * 0.508, pad + 0.463, v, 0.06, 0.926, 0.44);
  for (const y of [0.324, 0.81]) {
    frame(iron, x, y, v, 0.956, 0.06, 0.41);
    for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * 0.23, r = y < 0.5 ? 0.096 : 0.077;
      pipe(steel, u, y + 0.03 + r, v, 0.022, 0.192, 0.022, alongZ);
      for (const s of [-1, 1]) drum(ink, u, y + 0.03 + r, v + s * 0.137, r, 0.082, r, alongZ);
    }
  }
  block(x, v, 1.08, 0.44);
}

function furnishGym(kit) {
  const { box, frame, batch, artwork, block } = kit;
  const mat = batch('FloorMats');
  mat(0x41494f, -19.5, pad / 2, -7.1, 17.26, pad, 2.02);
  mat(0x434a50, -24.6, pad / 2, -4.12, 6.14, pad, 2.48);
  cardio(kit);
  strength(kit);
  const ball = batch('YogaBalls', new THREE.SphereGeometry(0.31, 24, 16));
  [0x86c8e7, 0x82cdb5, 0xb096d0].forEach((color, i) => {
    mat(color, -17.08 + i * 1.24, pad / 2, -4.12, 0.77, pad, 1.91);
  });
  for (const [x, color] of [[-13.56, 0xe39583], [-12.72, 0x679bc2]]) {
    ball(color, x, 0.31, -4.94, 1, 1, 1);
    block(x, -4.94, 0.62, 0.62);
  }
  const z = -2.49, x = -13.06;
  frame(iron, x, 0.947, z, 2.22, 1.894, 0.462);
  for (let i = 0; i < 6; i++) {
    const u = x + (i - 2.5) * 0.37;
    box(i % 2 ? 0xb5d5d4 : pearl, u, 0.97, z - 0.25, 0.35, 1.798, 0.038);
    for (let j = 0; j < 3; j++) frame(iron, u, 1.62 + j * 0.046, z - 0.278, 0.201, 0.018, 0.018);
    frame(steel, u + 0.113, 0.98, z - 0.292, 0.028, 0.165, 0.046);
  }
  block(x, z - 0.042, 2.22, 0.546);
  cabinetAC(kit, -11.47, -2.55, -1);
  waterCooler(kit, -11.45, -3.38);
  // 侧窗到 Z=-3.60 截止。南窗上沿高 2.57m，利用窗上实墙，整段入口保持净空。
  const mirror = batch('GymMirrors', new THREE.BoxGeometry(), kit.satin);
  for (const s of [-1, 1]) {
    const axis = s < 0 ? gym.minX + wallDepth : gym.maxX - wallDepth;
    frame(iron, axis - s * (gap + 0.025), 1.46, -2.91, 0.05, 1.97, 1.23);
    mirror(0xbbd6e2, axis - s * 0.084, 1.46, -2.91, 0.038, 1.884, 1.148);
    const motto = s < 0 ? lettering(kit, '每天锻炼一小时') : lettering(kit, '健康工作五十年', '#be492e');
    wallArt(kit, gym.maxZ, -19.60 + s * 3.22, north, 2.795, 3.36, 0.355, motto, steel);
  }
}

function cabinetAC({ box, frame, block }, x, z, dir = -1) {
  box(white, x, 0.94, z, 0.54, 1.88, 0.414);
  frame(iron, x, 1.495, z + dir * 0.224, 0.448, 0.436, 0.034);
  for (let i = 0; i < 6; i++) box(pearl, x, 1.326 + i * 0.067, z + dir * 0.253, 0.415, 0.022, 0.024);
  box(teal, x, 1.17, z + dir * 0.222, 0.16, 0.074, 0.03);
  for (let i = 0; i < 5; i++) frame(steel, x, 0.21 + i * 0.04, z + dir * 0.216, 0.398, 0.016, 0.018);
  block(x, z + dir * 0.029, 0.54, 0.472);
}

function waterCooler({ box, drum, block }, x, z) {
  box(pearl, x, 0.33, z, 0.421, 0.66, 0.428);
  box(iron, x, 0.798, z + 0.08, 0.415, 0.276, 0.268);
  box(white, x, 1.015, z, 0.421, 0.158, 0.428);
  for (const s of [-1, 1]) box(s > 0 ? blue : red, x + s * 0.088, 0.896, z - 0.138, 0.064, 0.08, 0.09);
  drum(blue, x, 1.14, z, 0.083, 0.092, 0.083);
  drum(0x85c7db, x, 1.36, z, 0.182, 0.348, 0.182);
  block(x, z, 0.421, 0.428);
}

function landscape({ artwork }, label = '') {
  return artwork(624, label ? 128 : 272, (ctx, w, h) => {
    ctx.fillStyle = '#faf5e3';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e98b68';
    ctx.beginPath();
    ctx.arc(w * 0.83, h * 0.26, h * 0.115, 0, 2 * Math.PI);
    ctx.fill();
    ['#c7e1d7', '#9dcdc1', '#6eafa5', '#3c837f'].forEach((color, j) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= w; i += 4) {
        const ridge = Math.sin(i / 49 + j) * 0.137 + Math.cos(i / 21 + j * 2) * 0.058;
        const valley = Math.abs(i / w - 0.54) * (label ? 1.1 : 0.88);
        ctx.lineTo(i, h * (0.79 + j * 0.087 - (0.84 - ridge * 2) * valley));
      }
      ctx.lineTo(w, h);
      ctx.fill();
    });
    ctx.font = 'bold 49px KaiTi, STKaiti, serif';
    ctx.fillStyle = '#154d49';
    if (label) ctx.fillText(label, w / 2, h * 0.43, w * 0.74);
    ctx.fillStyle = '#b44732';
    ctx.fillRect(w * 0.82, h * 0.59, 17, 19);
  });
}

function bulletin({ artwork }, title, columns, plan = false) {
  return artwork(672, 242, (ctx, w, h, text) => {
    ctx.fillStyle = '#ebf6f6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#377e9c';
    ctx.fillRect(0, 0, w, 58);
    text(title, w / 2, 30, 32, '#ffffff', w - 32);
    const start = plan ? 221 : 12, step = (w - start - 12) / columns.length;
    if (plan) {
      ctx.fillStyle = '#b7d6b0';
      ctx.fillRect(12, 70, 195, 160);
      ctx.fillStyle = '#db8962';
      ctx.beginPath();
      ctx.ellipse(68, 146, 44, 67, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#87bc91';
      ctx.fillRect(43, 105, 50, 82);
      ctx.fillStyle = '#fef5dc';
      for (let i = 0; i < 4; i++) ctx.fillRect(127, 83 + i * 38, 67, 24);
    }
    columns.forEach((label, i) => {
      const x = start + i * step;
      ctx.fillStyle = '#c2e4ee';
      ctx.fillRect(x, 69, step - 4, 38);
      text(label, x + step / 2, 89, 22, '#175777', step - 12);
      for (let j = 0; j < 5; j++) {
        ctx.fillStyle = j % 2 ? '#dcecef' : '#ffffff';
        ctx.fillRect(x, 110 + j * 24, step - 4, 22);
        ctx.fillStyle = '#6c9da7';
        ctx.fillRect(x + 9, 119 + j * 24, (step - 24) * (0.53 + (i + j) % 4 * 0.135), 4);
      }
    });
  });
}

function furnishCorridor(kit) {
  const { box, frame, pipe, block, artwork } = kit;
  const water = lettering(kit, '校园直饮水', '#17668b', '#e6ffff', 264, 76);
  const recycle = lettering(kit, '可回收物', '#227855', '#ffffff', 176, 64);
  for (const x of [-29.4, 2.45]) {
    const z = -1.62;
    frame(steel, x, 0.408, z, 1.01, 0.816, 0.51);
    frame(iron, x, 0.839, z, 0.972, 0.046, 0.448);
    frame(pearl, x, 1.136, z - 0.178, 1.01, 0.548, 0.154);
    water(x, 1.29, z - 0.084, 0.648, 0.154, 0);
    for (const s of [-1, 1]) {
      const u = x + s * 0.24;
      pipe(steel, u, 1.13, z + 0.017, 0.026, 0.236, 0.026, alongZ);
      pipe(steel, u, 1.06, z + 0.112, 0.022, 0.088, 0.022);
      box(s > 0 ? blue : red, u, 1.17, z + 0.026, 0.078, 0.028, 0.1);
    }
    block(x, z, 1.01, 0.51);
    const u = x - 0.88;
    box(0x3f895e, u, 0.384, z, 0.48, 0.768, 0.465);
    box(0x256643, u, 0.819, z, 0.53, 0.102, 0.51);
    box(ink, u, 0.884, z, 0.36, 0.028, 0.203);
    recycle(u, 0.541, z + 0.25, 0.365, 0.119, 0);
    block(u, z, 0.53, 0.51);
  }
  const wall = c.corridor3F.maxZ;
  const fire = artwork(196, 256, (ctx, w, h, text) => {
    ctx.fillStyle = '#ba2928';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fff4dd';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    text('消火栓', 98, 42, 38, '#fff4dd');
    text('119', 98, 214, 44, '#fff4dd');
    for (const r of [16, 30, 44]) {
      ctx.beginPath();
      ctx.arc(98, 127, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  });
  for (const x of [rooms.westStair.minX + 0.44, rooms.eastStair.maxX - 0.44]) {
    wallArt(kit, wall, x, north, 1.22, 0.59, 0.80, fire, red, 0.19);
    frame(steel, x - 0.22, 1.22, wall - 0.249, 0.028, 0.16, 0.048);
    block(x, wall - 0.14, 0.59, 0.28);
  }
  // 窗下实墙高 92cm，展板上口收在窗台下 5cm。
  for (const [x, label, cols] of [
    [-37.32, '教研动态', ['集体备课', '公开课', '课题研究']],
    [-30.42, '教务公开栏', ['课程安排', '考务通知', '资料领取']],
    [-13.22, '行政工作简报', ['校务公开', '本周议程', '校园活动']],
  ]) wallArt(kit, wall, x, north, 0.536, 2.15, 0.66, bulletin(kit, label, cols), steel);
  for (const [x, motto] of [[-35.5, '潜心教研  匠心育人'], [-2.74, '阳光体育  书香四中']]) {
    const art = landscape(kit, motto);
    box(teal, x, 2.706, 0, 0.048, 0.68, 3.54);
    for (const s of [-1, 1]) {
      art(x + s * 0.04, 2.706, 0, 3.48, 0.624, s * east);
      pipe(steel, x, 3.084, s * 1.55, 0.014, 0.076, 0.014);
    }
  }
}

function wallAC({ box, frame }, room, z) {
  const x = room.maxX - wallDepth / 2;
  box(white, x - gap - 0.119, 2.571, z, 0.238, 0.376, 1.148);
  frame(iron, x - 0.267, 2.47, z, 0.028, 0.094, 1.036);
  frame(pearl, x - 0.297, 2.456, z, 0.032, 0.024, 1.012);
  box(teal, x - 0.263, 2.622, z + 0.393, 0.02, 0.06, 0.128);
}

function cup({ drum }, x, z, y = 0.76) {
  drum(white, x, y + 0.063, z, 0.049, 0.126, 0.049);
  drum(teal, x, y + 0.135, z, 0.052, 0.018, 0.052);
  drum(white, x, y + 0.154, z, 0.022, 0.02, 0.022);
}

// 书脊、资料盒与印刷耗材按层摆放，书柜与铁柜共用骨架，玻璃只装在档案柜上。
function storage(kit, room, z, kind, side = west) {
  const { box, glass, frame, block } = kit;
  const axis = side === west ? room.maxX - wallDepth / 2 : room.minX + wallDepth / 2;
  const x = axis + (side === west ? -0.26 : 0.26);
  const put = local(kit, x, z, side);
  const color = { books: walnut, rosewood: mahogany, papers: red, stock: iron }[kind] ?? pearl;
  const open = kind !== 'supplies', glazed = kind === 'files';
  const w = 0.93, h = 1.98;
  put(box, color, 0, h / 2, -0.206, w, h, 0.036);
  for (const s of [-1, 1]) put(box, color, s * 0.446, h / 2, 0, 0.038, h, 0.376);
  if (open) {
    for (let j = 0; j <= 5; j++) {
      const y = 0.022 + j * 0.387;
      put(box, color, 0, y, 0, 0.854, 0.044, 0.376);
      if (j === 5) break;
      if (kind === 'stock') {
        for (const s of [-1, 1]) {
          if (j % 2 === 0) {
            put(box, 0xc99861, s * 0.206, y + 0.165, 0, 0.384, 0.286, 0.335);
            put(box, white, s * 0.206, y + 0.171, 0.176, 0.235, 0.111, 0.017);
            put(kit.stockLabel, null, s * 0.206, y + 0.171, 0.20, 0.201, 0.093, 0);
          } else {
            put(box, ink, s * 0.206, y + 0.135, 0, 0.36, 0.226, 0.31);
            put(box, s < 0 ? teal : red, s * 0.206, y + 0.15, 0.166, 0.308, 0.065, 0.022);
          }
        }
      } else {
        const n = glazed ? 8 : 12;
        for (let i = 0; i < n; i++) {
          const t = (i + j * 3 + Math.floor(z * 5)) % covers.length;
          const height = glazed ? 0.311 : 0.231 + (i * 3 + j) % 5 * 0.023;
          const u = (i + 0.5 - n / 2) * 0.816 / n;
          const cover = kind === 'papers' ? [0xbb2e26, 0xe45337, 0xf4dcab][i % 3] : covers[t];
          put(box, cover, u, y + 0.022 + height / 2, 0, 0.816 / n - 0.006, height, 0.26);
          put(box, white, u, y + height - 0.048, 0.138, 0.816 / n - 0.02, 0.028, 0.016);
        }
      }
    }
  }
  if (glazed || !open) {
    for (const s of [-1, 1]) {
      put(glazed ? glass : box, glazed ? 0x99bfcd : pearl, s * 0.231, 0.988, 0.211, 0.446, 1.956, 0.038);
      put(frame, iron, s * 0.062, 1.015, 0.255, 0.027, 0.187, 0.05);
      if (!open) {
        put(frame, steel, s * 0.231, 1.66, 0.24, 0.24, 0.117, 0.02);
        for (let j = 0; j < 3; j++) put(frame, iron, s * 0.231, 0.22 + j * 0.05, 0.239, 0.292, 0.022, 0.018);
      }
    }
  }
  put(block, null, 0, 0, 0.028, w, 0, 0.504);
}

function furnishAcademic(kit) {
  const { jiaowu, jiaoyan } = rooms;
  for (const x of [-46.68, -44.12]) {
    for (const z of [5.01, 7.74, 10.47]) workstation(kit, x, z);
  }
  wallArt(kit, jiaowu.minX + wallDepth, 7.85, east, 1.596, 4.37, 1.51,
    bulletin(kit, '三亚四中全校课程表与考务安排', ['节次', '周一', '周二', '周三', '周四', '周五', '考务']), steel);
  waterCooler(kit, -42.13, 3.31);
  wallAC(kit, jiaowu, 10.86);
  for (let i = 0; i < 4; i++) {
    storage(kit, jiaowu, 5.36 + i * 1.03, 'files');
    storage(kit, jiaoyan, 6.12 + i * 0.994, 'books');
  }
  const x = -38.41;
  table(kit, x, 7.97, 1.66, 4.22);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = 6.42 + i * 1.03;
      chair(kit, x + s * 1.207, z, -s * east, false, teal);
      kit.box(covers[i], x + s * 0.52, 0.778, z, 0.382, 0.036, 0.28);
      kit.box(white, x + s * 0.52, 0.808, z, 0.356, 0.024, 0.256);
      cup(kit, x + s * 0.478, z + 0.302);
    }
  }
  const axis = jiaoyan.minX + wallDepth / 2;
  wallArt(kit, axis, 7.95, east, 1.465, 2.595, 1.436,
    lettering(kit, '学科教研  ·  集体备课', '#154569', '#e7f7ff', 480, 260), ink, 0.092);
  wallArt(kit, axis, 7.95, east, 2.552, 3.17, 0.461, lettering(kit, '集智教研  精益求精'));
  kit.plant(-35.61, 11.93, 'tree');
  wallAC(kit, jiaoyan, 4.62);
}

function furnishPrinting(kit) {
  const { box, frame, block } = kit;
  const x = -33.886;
  const screen = lettering(kit, '就绪   A4   100%', '#1c576d', '#d5fffa', 224, 78);
  for (const z of [5.25, 7.54]) {
    box(iron, x, 0.084, z, 0.824, 0.168, 1.046);
    box(pearl, x, 0.531, z, 0.919, 0.726, 1.18);
    for (let j = 0; j < 3; j++) {
      const y = 0.29 + j * 0.229;
      box(white, x + 0.486, y, z, 0.053, 0.208, 1.095);
      frame(iron, x + 0.531, y + 0.033, z, 0.037, 0.058, 0.372);
    }
    box(iron, x - 0.158, 1.029, z, 0.603, 0.27, 1.18);
    box(steel, x + 0.374, 0.92, z, 0.461, 0.052, 0.694);
    box(white, x + 0.386, 0.966, z, 0.387, 0.04, 0.491);
    box(white, x, 1.239, z, 0.927, 0.15, 1.209);
    box(pearl, x - 0.067, 1.383, z, 0.663, 0.138, 0.98);
    box(iron, x - 0.061, 1.49, z - 0.205, 0.53, 0.076, 0.475);
    box(ink, x + 0.522, 1.23, z + 0.181, 0.117, 0.202, 0.465);
    screen(x + 0.596, 1.23, z + 0.181, 0.391, 0.143, east);
    block(x + 0.073, z, 1.074, 1.212);
  }
  table(kit, -33.67, 10.79, 1.33, 1.7, steel, 0.86);
  box(iron, -33.67, 0.935, 10.79, 1.195, 0.15, 1.61);
  box(0x679b91, -33.67, 1.037, 10.79, 1.117, 0.054, 1.45);
  for (const s of [-1, 1]) frame(iron, -33.696, 1.33, 10.79 + s * 0.624, 0.17, 0.532, 0.108);
  frame(steel, -33.696, 1.388, 10.79, 0.084, 0.19, 1.14);
  box(red, -33.696, 1.667, 10.79, 0.26, 0.142, 1.47);
  for (let j = 0; j < 8; j++) frame(white, -33.329, 1.075, 10.3 + j * 0.14, 0.122, 0.022, 0.018);
  table(kit, -31.087, 8.01, 1.43, 4.82);
  for (let i = 0; i < 7; i++) {
    const z = 6.034 + i * 0.653;
    const h = 0.078 + 0.05 * (i % 3);
    box(white, -31.47, 0.76 + h / 2, z, 0.423, h, 0.31);
    box(steel, -31.47, 0.771 + h, z, 0.081, 0.022, 0.312);
    box(0xbd935e, -30.76, 0.81, z, 0.461, 0.10, 0.349);
    box(0xe1bd7c, -30.92, 0.874, z, 0.128, 0.028, 0.345);
  }
  kit.stockLabel = lettering(kit, 'A4  70g', '#fff9e9', '#28587b', 128, 64);
  for (let i = 0; i < 3; i++) storage(kit, rooms.printing, 6.57 + i * 1.09, 'stock');
}

function flags(kit, deskX, deskZ) {
  const { artwork, pipe, drum, block } = kit;
  const national = artwork(294, 196, ctx => {
    ctx.fillStyle = '#de2922';
    ctx.fillRect(0, 0, 294, 196);
    ctx.fillStyle = '#ffde00';
    for (const [u, v, r] of [[5, 5, 3], [10, 2, 1], [12, 4, 1], [12, 7, 1], [10, 9, 1]]) {
      const start = r === 3 ? -east : Math.atan2(5 - v, 5 - u);
      ctx.beginPath();
      for (let j = 0; j < 10; j++) {
        const a = start + j * Math.PI / 5, radius = r * (j % 2 ? 0.382 : 1);
        ctx.lineTo((u + radius * Math.cos(a)) * 9.8, (v + radius * Math.sin(a)) * 9.8);
      }
      ctx.closePath();
      ctx.fill();
    }
  });
  const school = lettering(kit, '三亚市第四中学', '#146c80', '#fffdf3', 294, 196);
  function flag(x, z, y, height, w, face) {
    const r = w * 0.155;
    drum(gold, x, y + 0.023, z, r, 0.046, r);
    pipe(gold, x, y + height / 2 + 0.023, z, r / 5, height - 0.046, r / 5);
    const u = x - w / 2 - r / 5, mid = y + height - w * 0.39;
    kit.box(face === school ? teal : red, u, mid, z, w, w / 1.5, 0.014);
    face(u, mid, z - 0.022, w, w / 1.5, north);
    if (!y) block(u, z, w + 2 * r, 2 * r);
  }
  flag(deskX - 0.616, deskZ - 0.048, 0.76, 0.45, 0.295, national);
  flag(-20.947, 12.484, 0, 2.38, 0.772, national);
  flag(-19.931, 12.484, 0, 2.38, 0.772, school);
}

function furnishExecutive(kit, room, principal) {
  const { box, drum, oval, block, plant } = kit;
  const left = room.minX + wallDepth / 2, right = room.maxX - wallDepth / 2;
  const x = (left + right) / 2 - 0.06, z = 9.626, sofa = left + 0.514;
  workstation(kit, x, z, principal ? 2.08 : 1.723, true);
  for (let i = 0; i < 3; i++) storage(kit, room, 10.06 + i * 1.009, 'rosewood');
  box(leather, sofa, 0.147, 5.862, 0.824, 0.294, 2.244);
  box(leather, sofa - 0.316, 0.647, 5.862, 0.192, 0.706, 2.244);
  for (const s of [-1, 1]) {
    box(0x694638, sofa + 0.096, 0.394, 5.862 + s * 0.482, 0.632, 0.20, 0.942);
    box(leather, sofa + 0.096, 0.504, 5.862 + s * 1.042, 0.632, 0.42, 0.16);
  }
  block(sofa, 5.862, 0.824, 2.244);
  const tea = sofa + 1.145;
  table(kit, tea, 5.86, 0.64, 1.364, walnut, 0.438);
  box(0xaa7749, tea, 0.456, 5.86, 0.433, 0.036, 0.841);
  oval(white, tea, 0.566, 5.851, 0.107, 0.092, 0.112);
  drum(teal, tea, 0.669, 5.851, 0.066, 0.022, 0.066);
  for (const s of [-1, 1]) cup(kit, tea, 5.86 + s * 0.265, 0.474);
  wallArt(kit, left, 5.86, east, 1.794, 2.36, 1.065, landscape(kit), mahogany);
  wallArt(kit, left, 9.92, east, 1.942, 2.687, 0.579,
    principal ? landscape(kit, '厚德博学  求实创新') : lettering(kit, '教学分管工作'), mahogany);
  plant(right - 0.687, 3.398, 'tree', 1);
  if (principal) {
    flags(kit, x, z);
    plant(left + 0.63, 8.029, 'tree');
    cabinetAC(kit, right - 0.366, 7.912);
  } else wallAC(kit, room, 7.81);
}

function honors({ artwork }) {
  return artwork(616, 266, (ctx, w, h, text) => {
    ctx.fillStyle = '#893431';
    ctx.fillRect(0, 0, w, h);
    text('三亚市第四中学荣誉墙', w / 2, 40, 36, '#ffdf91');
    for (let i = 0; i < 6; i++) {
      const x = 68 + i * 96;
      ctx.fillStyle = '#ecb856';
      ctx.fillRect(x - 40, 78, 80, 6);
      ctx.beginPath();
      ctx.moveTo(x - 35, 84);
      ctx.lineTo(x + 35, 84);
      ctx.lineTo(x + 35, 194);
      ctx.lineTo(x, 220);
      ctx.lineTo(x - 35, 194);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#ba332c' : '#c34833';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f8ce75';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, 123, 22, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffc766';
      ctx.fill();
      text('★', x, 123, 29, '#ad5224');
      text(['团结', '勤学', '笃行', '创新', '进取', '求实'][i], x, 174, 21, '#ffe193');
    }
  });
}

function furnishMeeting(kit) {
  const { box, drum, pipe, artwork } = kit;
  const { minX, maxX } = rooms.meeting;
  const x = (minX + maxX) / 2, z = 7.8;
  table(kit, x, z, 2.2, 5.6, mahogany);
  box(walnut, x, 0.777, z, 0.47, 0.034, 4.02);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const v = z + (i - 2.5) * 0.792, u = x + s * 0.628;
      chair(kit, x + s * 1.53, v, -s * east);
      cup(kit, x + s * 0.863, v + 0.207);
      box(ink, u, 0.786, v, 0.182, 0.052, 0.123);
      pipe(iron, u, 0.886, v, 0.012, 0.148, 0.012);
      rod(kit, iron, 0.012, [u, 0.96, v], [u + s * 0.152, 1.102, v]);
      rod(kit, ink, 0.027, [u + s * 0.152, 1.102, v], [u + s * 0.22, 1.146, v]);
    }
    for (const t of [-1, 1]) {
      chair(kit, x + 0.56 * t, z + s * 3.224, s > 0 ? north : 0);
      cup(kit, x + 0.64 * t, z + s * 2.49);
    }
    cabinetAC(kit, minX + 0.49, z + s * 3.13, -s);
    box(ink, minX + 0.244, 2.29, z + s * 2.618, 0.278, 0.568, 0.335);
    for (const [dy, r] of [[-0.086, 0.122], [0.15, 0.064]]) {
      drum(iron, minX + 0.402, 2.29 + dy, z + s * 2.618, r, 0.038, r, alongX);
    }
  }
  const led = artwork(804, 346, (ctx, w, h, text) => {
    const wash = ctx.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, '#10284e');
    wash.addColorStop(0.66, '#20588d');
    wash.addColorStop(1, '#288698');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7ebdd2';
    ctx.fillRect(63, 68, 117, 5);
    text('三亚市第四中学行政工作会议', w / 2, 160, 56, '#fff3d7', w - 96);
    text('SANYA  NO. 4  MIDDLE  SCHOOL', w / 2, 235, 24, '#aff3ef');
    ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = '#80cfdc77';
      ctx.beginPath();
      ctx.moveTo(0, 280 + i * 8);
      ctx.bezierCurveTo(270, 217 + i * 8, 549, 422, w, 245 + i * 6);
      ctx.stroke();
    }
  });
  const axis = minX + wallDepth / 2;
  wallArt(kit, axis, z, east, 1.389, 4.274, 1.798, led, ink, 0.116);
  wallArt(kit, axis, z, east, 2.621, 4.592, 0.46,
    lettering(kit, '三亚市第四中学行政会议室', '#b62025', '#ffdf82', 768, 96), red);
  wallArt(kit, maxX - wallDepth / 2, z, west, 1.58, 3.833, 1.717, honors(kit), mahogany);
}

function furnishParty(kit) {
  const { box, drum, block, artwork } = kit;
  const room = rooms.partyOffice;
  const theme = artwork(656, 296, (ctx, w, h, text) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#b7171d');
    bg.addColorStop(1, '#e13a29');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fed665';
    ctx.font = 'bold 106px "Segoe UI Symbol", "Noto Sans Symbols", sans-serif';
    ctx.fillText('☭', 99, 87);
    text('不忘初心  牢记使命', 385, 85, 51, '#ffe19a', 464);
    ['理论学习', '组织生活', '党员风采'].forEach((label, i) => {
      const x = 39 + i * 199;
      ctx.fillStyle = '#fff3ce';
      ctx.fillRect(x, 156, 181, 108);
      text(label, x + 90, 181, 22, '#aa2720');
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = '#d0986c';
        ctx.fillRect(x + 17, 206 + 12 * j, j === 3 ? 94 : 149, 4);
      }
    });
  });
  wallArt(kit, room.minX + wallDepth / 2, 6.932, east, 1.592, 3.318, 1.503, theme, red);
  for (const z of [5.186, 7.794]) workstation(kit, -2.854, z);
  storage(kit, room, 4.5, 'papers');
  for (const z of [10.207, 11.265]) storage(kit, room, z, 'supplies');
  const x = -3.37, z = 10.808;
  drum(mahogany, x, 0.724, z, 0.588, 0.072, 0.588);
  drum(iron, x, 0.032, z, 0.32, 0.064, 0.32);
  drum(steel, x, 0.376, z, 0.068, 0.624, 0.068);
  box(red, x, 0.782, z, 0.34, 0.044, 0.247);
  block(x, z, 1.176, 1.176);
  for (const s of [-1, 1]) chair(kit, x, z + 0.99 * s, s > 0 ? north : 0, false, leather);
  wallAC(kit, room, 7.513);
}

function furnishLogistics(kit) {
  const room = rooms.generalAffairs;
  for (const z of [5.35, 8.09, 10.83]) workstation(kit, 0.914, z);
  wallArt(kit, room.minX + wallDepth / 2, 7.959, east, 1.626, 3.695, 1.343,
    bulletin(kit, '校园总平面与后勤保障台账', ['物资清单', '维修记录', '巡检安排'], true), steel);
  for (const z of [6.17, 7.203, 8.236]) storage(kit, room, z, 'supplies');
  waterCooler(kit, 2.386, 3.038);
  wallAC(kit, room, 10.537);
}

// 桌椅和墙柜用同一个局部坐标系。正面为 +Z，转向时碰撞尺寸跟随实物交换。
function local(kit, x, z, yaw) {
  const s = Math.round(Math.sin(yaw)), t = Math.round(Math.cos(yaw));
  return (part, color, u, y, v, w, h, d) => {
    const px = x + u * t + v * s, pz = z + v * t - u * s;
    if (part === kit.block) part(px, pz, s ? d : w, s ? w : d);
    else if (part === kit.stockLabel) part(px, y, pz, w, h, yaw);
    else part(color, px, y, pz, w, h, d, [0, yaw, 0]);
  };
}

function table({ box, frame, block }, x, z, w, d, color = oak, h = 0.76) {
  box(color, x, h - 0.036, z, w, 0.072, d);
  for (const s of [-1, 1]) {
    if (color === walnut || color === mahogany) {
      box(color, x + s * w * 0.32, (h - 0.072) / 2, z, 0.126, h - 0.072, d * 0.81);
    } else {
      for (const t of [-1, 1]) {
        frame(iron, x + s * (w / 2 - 0.092), (h - 0.072) / 2, z + t * (d / 2 - 0.094),
          0.058, h - 0.072, 0.058);
      }
    }
  }
  block(x, z, w, d);
}

function chair(kit, x, z, yaw, swivel = false, color = ink) {
  const { box, frame, pipe, drum, block } = kit;
  const put = local(kit, x, z, yaw);
  put(box, color, 0, 0.452, 0, 0.49, 0.096, 0.456);
  put(box, color, 0, swivel ? 0.827 : 0.756, -0.195, 0.474, swivel ? 0.654 : 0.512, 0.066);
  if (swivel) {
    pipe(steel, x, 0.237, z, 0.047, 0.334, 0.047);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4, dx = Math.sin(a), dz = Math.cos(a);
      frame(iron, x + dx * 0.139, 0.086, z + dz * 0.139, 0.044, 0.032, 0.204, [0, a, 0]);
      drum(ink, x + dx * 0.227, 0.035, z + dz * 0.227, 0.032, 0.07, 0.032);
    }
  }
  for (const s of [-1, 1]) {
    if (!swivel) {
      for (const t of [-1, 1]) put(frame, iron, s * 0.206, 0.202, t * 0.179, 0.038, 0.404, 0.038);
    }
    put(frame, steel, s * 0.213, 0.58, 0.028, 0.034, 0.16, 0.04);
    put(box, color, s * 0.213, 0.681, 0.028, 0.062, 0.042, 0.273);
  }
  put(block, null, 0, 0, 0, 0.514, 0, 0.514);
}

function workstation(kit, x, z, w = 1.53, executive = false) {
  const { box, frame, artwork } = kit;
  const d = executive ? 0.94 : 0.746;
  table(kit, x, z, w, d, executive ? walnut : oak);
  chair(kit, x, z + d / 2 + 0.345, north, true);
  const u = x + (executive ? 0.15 : -0.09);
  frame(iron, u, 0.774, z - 0.122, 0.283, 0.028, 0.18);
  frame(steel, u, 0.858, z - 0.15, 0.074, 0.14, 0.062);
  box(ink, u, 1.12, z - 0.15, 0.638, 0.384, 0.054);
  box(0x245576, u, 1.12, z - 0.113, 0.592, 0.34, 0.02);
  box(iron, u, 0.774, z + 0.186, 0.434, 0.028, 0.14);
  for (let j = 0; j < 4; j++) box(steel, u, 0.792, z + 0.14 + j * 0.031, 0.39, 0.008, 0.014);
  box(ink, u + 0.311, 0.78, z + 0.153, 0.066, 0.04, 0.103);
  if (executive) {
    const label = w > 1.9 ? '校  长' : '副校长';
    box(mahogany, x - 0.40, 0.832, z - 0.36, 0.32, 0.144, 0.064);
    lettering({ artwork }, label, '#883228', '#ffe4a2', 168, 72)(x - 0.40, 0.835, z - 0.406, 0.30, 0.12, north);
    kit.drum(iron, x + w / 2 - 0.127, 0.833, z - 0.14, 0.068, 0.146, 0.068);
    for (let i = -1; i <= 1; i++) {
      kit.pipe(i ? teal : red, x + w / 2 - 0.127 + i * 0.032, 0.945, z - 0.14, 0.009, 0.078, 0.009);
    }
  } else {
    const v = x + w / 2 - 0.19;
    box(iron, v, 0.78, z - 0.159, 0.28, 0.04, 0.289);
    for (let j = 0; j < 5; j++) {
      box(covers[j], v + (j - 2) * 0.054, 0.962, z - 0.159, 0.046, 0.324, 0.26);
      box(white, v + (j - 2) * 0.054, 1.022, z - 0.019, 0.029, 0.074, 0.02);
    }
  }
}
