import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c } from './sanya-sizhong-complex.js';
import { buildCorridorFans, createComplexRoomParts, lightGrid } from './sanya-sizhong-complex-rooms.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

const { ceiling2FY: floor, ceiling3FY: fourth, corridor3F: hall, rooms3F: rooms,
  gym3F: gym, womensRestroom3F: annex, wallDepth: depth } = c;
const ceiling = fourth - c.slabDepth, half = depth / 2;
const canopy = fourth - 0.28;
const stairs = [rooms.westStair, rooms.eastStair];

function buildTerraces(group, { box }, mats, block) {
  const { white, granite, steel, columnTile } = mats;
  const wires = [], pipes = [], bands = [];
  const rail = (side, start, end, axis, corner = false) => {
    const tube = (a, b, low, high) => side
      ? box(white, axis - 0.03, axis + 0.03, low, high, a, b)
      : box(white, a, b, low, high, axis - 0.03, axis + 0.03);
    // 东端上框在连梁外皮处收住；角柱归北段，回转段不重复立柱。
    const upperEnd = side ? -2.47 : end;
    tube(start, end, 9.30, 9.35);
    tube(start, upperEnd, 11.36, 11.40);
    const spans = Math.round((end - start) / 2.4);
    const first = start + (corner ? -0.03 : 0.03);
    const last = end - 0.03;
    for (let i = 0; i <= spans; i++) {
      const u = first + (last - first) * i / spans;
      if (i || !corner) tube(u - 0.03, u + 0.03, 9.35, u > upperEnd ? 11.24 : 11.36);
      if (i === spans) break;
      const pitch = (last - first) / spans;
      const count = Math.round(pitch / 0.10);
      for (let j = 1; j < count; j++) {
        const p = u + pitch * j / count;
        const top = p > upperEnd ? 11.24 : 11.36;
        const y = (9.35 + top) / 2;
        wires.push({ position: side ? [axis, y, p] : [p, y, axis], scale: [0.008, top - 9.35, 0.008] });
      }
    }
  };

  function wing({ minX, maxX, minZ, maxZ }, columns, west) {
    // 西北角已有教学楼收口柱；东侧压顶在转角对接，不做两块相交的 L 形板。
    const start = west ? -48.41 : minX;
    const end = west ? maxX : maxX + 0.025;
    if (west) {
      box(granite, minX, start, floor, 9.22, -6.76, minZ + depth);
      box(white, minX, start, 9.22, 9.30, -6.76, minZ + depth + 0.025);
    }
    box(granite, start, maxX, floor, 9.22, minZ, minZ + depth);
    box(white, start, end, 9.22, 9.30, minZ - 0.025, minZ + depth + 0.025);
    block(minX, maxX, minZ, minZ + depth);
    rail(false, minX, west ? maxX : maxX - 0.06, minZ + half);
    if (!west) {
      box(granite, maxX - depth, maxX, floor, 9.22, minZ + depth, maxZ);
      box(white, maxX - depth - 0.025, end, 9.22, 9.30, minZ + depth + 0.025, maxZ);
      block(maxX - depth, maxX, minZ + depth, maxZ);
      rail(true, minZ + half + 0.03, maxZ, maxX - half, true);
    }

    const front = maxZ - 0.27, back = maxZ + 0.27, beam = ceiling - 0.24;
    // 挑板比健身房两侧各宽 68cm，梁端北半截只接到挑板底。
    // 东端南半截由女厕西墙与北墙承接，墙角以内只补余下的 2cm。
    box(white, minX, west ? maxX : annex.minX, beam, ceiling, maxZ, back);
    if (!west) box(white, annex.minX + depth, maxX, beam, ceiling, maxZ + depth, back);
    const split = west ? maxX - 0.68 : minX + 0.68;
    box(white, minX, split, beam, west ? ceiling : canopy, front, maxZ);
    box(white, split, maxX, beam, west ? canopy : ceiling, front, maxZ);
    for (const x of columns) {
      box(granite, x - 0.27, x + 0.27, floor, floor + 0.16, front, back);
      box(columnTile, x - 0.27, x + 0.27, floor + 0.16, beam, front, back);
      block(x - 0.27, x + 0.27, front, back);
    }
  }
  wing(c.terrace3FWest, [-47.20, -42.80, -38.40, -34.00, -29.40], true);
  wing(c.terrace3FEast, [-9.60, -5.75, -1.60, 2.45, 6.40, 11.45], false);
  for (const x of [-38.40, -29.40, -9.60, 2.45]) {
    const z = hall.minZ - 0.27 - 0.075;
    pipes.push({ position: [x, (floor + ceiling) / 2, z] });
    block(x - 0.065, x + 0.065, z - 0.065, hall.minZ - 0.27);
    for (const y of [8.70, 9.91, 11.12]) {
      bands.push({ position: [x, y, z] });
      box(steel, x - 0.022, x + 0.022, y - 0.018, y + 0.018, z + 0.055, hall.minZ - 0.27);
    }
  }
  addInstancedBatch(group, 'Complex_3F_SafetyWires', new THREE.BoxGeometry(), steel, wires);
  addInstancedBatch(group, 'Complex_3F_Downpipes', new THREE.CylinderGeometry(0.055, 0.055, ceiling - floor, 16), white, pipes);
  addInstancedBatch(group, 'Complex_3F_PipeBands', new THREE.CylinderGeometry(0.065, 0.065, 0.052, 16, 1, true), steel, bands);
}

// 外机两侧镜像，背面离墙 4cm。支架用挖空的三角截面，风扇格栅按圆口逐条缩短。
function buildCondensers(group, { box }, { white, steel, frame }, block) {
  const fans = [], rims = [], braces = [];
  const triangle = new THREE.Shape();
  triangle.moveTo(0, 0);
  triangle.lineTo(0.43, 0);
  triangle.lineTo(0, -0.31);
  triangle.closePath();
  const hole = new THREE.Path();
  hole.moveTo(0.04, -0.04);
  hole.lineTo(0.04, -0.23);
  hole.lineTo(0.31, -0.04);
  hole.closePath();
  triangle.holes.push(hole);
  const y = 8.85, z = -4.20;
  for (const dir of [-1, 1]) {
    const x = dir < 0 ? gym.minX : gym.maxX;
    const at = d => x + dir * d;
    const range = (a, b) => dir < 0 ? [at(b), at(a)] : [at(a), at(b)];
    box(white, ...range(0.04, 0.39), y - 0.30, y + 0.30, z - 0.48, z + 0.48);
    block(...range(0, 0.46), z - 0.48, z + 0.48);
    for (const s of [-1, 1]) {
      braces.push({ position: [x, y - 0.30, z + s * 0.33], rotation: [0, dir < 0 ? Math.PI : 0, 0] });
    }
    fans.push({ position: [at(0.405), y, z - 0.105], rotation: [0, 0, Math.PI / 2] });
    rims.push({ position: [at(0.428), y, z - 0.105], rotation: [0, Math.PI / 2, 0] });
    for (let i = -5; i <= 5; i++) {
      const h = i * 0.04;
      const w = Math.sqrt(0.227 ** 2 - h ** 2);
      box(steel, ...range(0.42, 0.444), y + h - 0.01, y + h + 0.01, z - 0.105 - w, z - 0.105 + w);
    }
    for (let i = 0; i < 6; i++) {
      const h = y + 0.025 + i * 0.04;
      box(steel, ...range(0.39, 0.416), h, h + 0.02, z + 0.21, z + 0.405);
    }
  }
  addInstancedBatch(group, 'Complex_3F_ACFans', new THREE.CylinderGeometry(0.235, 0.235, 0.03, 28), frame, fans);
  addInstancedBatch(group, 'Complex_3F_ACRims', new THREE.TorusGeometry(0.241, 0.012, 8, 28), white, rims);
  addInstancedBatch(group, 'Complex_3F_ACBrackets',
    new THREE.ExtrudeGeometry(triangle, { depth: 0.045, bevelEnabled: false }).translate(0, 0, -0.0225), steel, braces);
}

// 局部 u 沿墙、v 从墙面指向走廊。正面和两片侧牌各自朝外，文字始终正读。
function roomSigns(interior, gatewaySign, { frame, steel }, { label, a, b, head, style }, { side, axis }) {
  const south = style === 'gym';
  const dir = south ? 1 : -1;
  const face = south ? axis + depth : axis;
  const sign = gatewaySign(768, 152, (ctx, w, h, text) => {
    ctx.fillStyle = south ? '#18563f' : '#096467';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b2e5d8';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    text(label, w / 2, h / 2, 104, '#ffffff', w - 52);
  }, 0.18);
  const mount = (name, geometry, mat, u, y, v, yaw = 0) => {
    const m = new THREE.Mesh(geometry, mat);
    m.name = 'Complex_3F_' + name + '_' + label;
    const d = face + dir * v;
    m.position.set(side ? d : u, y, side ? u : d);
    m.rotation.y = yaw;
    interior.add(m);
  };
  const mid = (a + b) / 2, y = (head + ceiling) / 2;
  const width = label.length >= 5 ? 1.38 : 1.08;
  mount('Plaque', new THREE.BoxGeometry(side ? 0.05 : width, 0.24, side ? width : 0.05), frame, mid, y, 0.025);
  mount('RoomSign', new THREE.PlaneGeometry(width - 0.03, 0.216), sign, mid, y, 0.072,
    side ? -Math.PI / 2 : south ? 0 : Math.PI);
  const u = b + 0.16, level = floor + 2.49;
  mount('Bracket', new THREE.BoxGeometry(0.10, 0.12, 0.10), steel, u, level, 0.05);
  mount('Blade', new THREE.BoxGeometry(side ? 1.02 : 0.06, 0.225, side ? 0.06 : 1.02), frame, u, level, 0.61);
  const plane = new THREE.PlaneGeometry(0.99, 0.20);
  for (const s of [-1, 1]) {
    mount('HangingSign', plane, sign, u + s * 0.052, level, 0.61, side ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2);
  }
}

/** 三层只接管已有楼面以上的围护与四层板；梯井、北窗和外伸段顶板仍由原模块独占。 */
export function buildComplexThirdFloor(group, interior3F, mats, { addBlock3F }, gatewaySign) {
  const { white, glass, frosted, frame, wood, steel, lamp } = mats;
  const parts = createComplexRoomParts(mats, door);
  const { box, panel, facade, flush } = parts;
  const lights = [];
  const unit = new THREE.BoxGeometry();

  function door(opening, wall) {
    const { a, b, head, style, label, rear, rim = 0.05 } = opening;
    const { axis, center, part, stop } = wall;
    const left = a + rim, right = b - rim;
    const double = style === 'gym' || style === 'meeting';
    const clear = style === 'office' || style === 'meeting' ? floor + 2.40 : head - rim;
    part(frame, a, left, floor, head - rim);
    part(frame, right, b, floor, head - rim);
    part(frame, a, b, head - rim, head);
    stop(a, left);
    stop(right, b);
    if (clear < head - rim) {
      part(frame, left, right, clear, clear + rim);
      panel(glass, false, center, left, right, clear + rim, head - rim);
    }
    if (label) roomSigns(interior3F, gatewaySign, mats, opening, wall);
    if (style === 'open') return;

    // 扇面开足 90° 后与门框同宽，把手也收在净洞以外。健身房向北开，其余向南开。
    const north = style === 'gym';
    const span = (right - left) / (double ? 2 : 1);
    const z0 = north ? axis - span : axis + depth, z1 = z0 + span;
    const bottom = floor + 0.035, cap = clear - 0.03;
    const belt = double ? bottom + 0.14 : floor + 1.04;
    const leaf = style === 'meeting' ? wood : frame;
    for (const east of double ? [false, true] : [!!rear]) {
      const x0 = east ? right : a, x1 = x0 + rim;
      box(leaf, x0, x1, bottom, belt, z0, z1);
      box(leaf, x0, x1, cap - 0.08, cap, z0, z1);
      for (const z of [z0, z1 - 0.08]) box(leaf, x0, x1, belt, cap - 0.08, z, z + 0.08);
      panel(glass, true, (x0 + x1) / 2, z0 + 0.08, z1 - 0.08, belt, cap - 0.08);
      const x = east ? x1 : x0 - 0.04, z = north ? z0 + 0.14 : z1 - 0.14;
      box(steel, x, x + 0.04, floor + 0.85, floor + (double ? 1.27 : 1.0), z - 0.025, z + 0.025);
      stop(x0, x1, z0, z1);
    }
  }

  const entrance = (a, width, style, label, rear = false) =>
    ({ a, b: a + width, head: floor + 2.80, style, label, rear });
  const slider = (a, b, count = 2) =>
    ({ a, b, count, sill: floor + 0.92, head: floor + 2.55, mat: glass, sliding: true });
  const wall = (a, b, z0, z1, top = ceiling) => {
    box(white, a, b, floor, top, z0, z1);
    addBlock3F(a, b, z0, z1);
  };

  buildTerraces(group, parts, mats, addBlock3F);
  buildCondensers(group, parts, mats, addBlock3F);
  const gymWindow = (a, b, count, sill, head) => ({ a, b, count, sill, head, mat: glass, fanlight: false });
  for (const x of [gym.minX, gym.maxX - depth]) {
    facade(true, gym.minZ + 0.34, gym.maxZ, x, floor, canopy, [
      gymWindow(-7.40, -3.60, 3, 9.38, 10.96),
    ], addBlock3F);
  }
  facade(false, gym.minX, gym.maxX, gym.maxZ, floor, ceiling, [
    gymWindow(-27.50, -21.20, 4, 9.25, 10.92),
    { a: -20.40, b: -18.80, style: 'gym', label: gym.signLabel, head: 10.75 },
    gymWindow(-18.00, -11.50, 4, 9.25, 10.92),
  ], addBlock3F);
  for (let i = 0; i < 4; i++) {
    const x = gym.minX + (i + 0.5) * (gym.maxX - gym.minX) / 4;
    for (const z of [-6.70, -3.70]) {
      lights.push({ position: [x, canopy - 0.035, z], scale: [0.86, 0.07, 0.54] });
    }
  }

  const front = hall.maxZ + depth, south = rooms.jiaowu.maxZ;
  // 贯层梯墙从 Z=2.20 开始，前墙与南窗都须让出两侧各半个墙厚。
  const frontWall = (a, b, openings) => facade(false, a, b, hall.maxZ, floor, ceiling, openings, addBlock3F);
  const backWall = (a, b, openings) => facade(false, a, b, south, floor, ceiling, openings, addBlock3F, c.maxZ - south);
  for (const stair of stairs) {
    const mid = (stair.minX + stair.maxX) / 2;
    frontWall(stair.minX + half, stair.maxX - half, [{ a: mid - 1.80, b: mid + 1.80, head: floor + 2.70 }]);
    for (const x of [mid - 1.50, mid + 1.50]) {
      lights.push({ position: [x, ceiling - 0.035, hall.maxZ + 0.32], scale: [0.84, 0.07, 0.22] });
    }
  }

  const wideRooms = [rooms.jiaowu, rooms.jiaoyan, rooms.printing];
  for (const room of Object.values(rooms)) {
    if (stairs.includes(room) || room === rooms.mensRestroom) continue;
    const { minX, maxX, signLabel, inGateway } = room;
    const afterStair = stairs.some(s => s.maxX === minX);
    const a = minX + (afterStair ? half : 0);
    const b = maxX - (stairs.some(s => s.minX === maxX) ? half : 0);
    if (!afterStair) {
      const x = inGateway ? minX : minX - half;
      wall(x, x + depth, front, south);
    }
    const wide = wideRooms.includes(room), meeting = room === rooms.meeting;
    const main = entrance(minX + 0.50, meeting ? 1.64 : wide ? 1.24 : 1.16, meeting ? 'meeting' : 'office', signLabel);
    if (meeting) {
      const rear = entrance(maxX - 1.70, 1.20, 'office', null, true);
      const split = (main.b + rear.a) / 2;
      frontWall(a, b, [main, slider(main.b + 0.32, split - 0.16), slider(split + 0.16, rear.a - 0.32), rear]);
    } else {
      frontWall(a, b, [main, slider(main.b + 0.36, maxX - 0.48, wide ? 3 : 2)]);
    }

    const bays = meeting ? 3 : wide ? 2 : 1;
    const pitch = (maxX - minX - 0.60) / bays;
    const windows = Array.from({ length: bays }, (_, i) => {
      const x = minX + 0.30 + pitch * i;
      return slider(x + 0.21, x + pitch - 0.21);
    });
    // 教务室与四层板均绕过教学楼收口墙西南角的 9×4cm。
    if (inGateway) wall(a, -48.41, south, 13.16);
    backWall(inGateway ? -48.41 : a, b, windows);
    lightGrid(lights, minX + (inGateway ? depth : half), maxX - half, front, south, ceiling);
  }

  // 男厕与外伸女厕沿用楼下的入口、高窗与共墙位置。
  const men = rooms.mensRestroom;
  const high = (a, b, count = 2) => ({ a, b, sill: floor + 1.82, head: floor + 2.59, count, mat: frosted });
  const opening = (a, b, label, rim) => ({ a, b, style: 'open', label, head: floor + 2.40, rim });
  frontWall(men.minX + half, men.maxX, [opening(8.80, 10.20, men.label, 0.075), high(11, 11.58, 1)]);
  backWall(men.minX + half, men.maxX + depth, [high(men.minX + 0.51, men.maxX - 0.51)]);
  facade(true, annex.maxZ, south, men.maxX, floor, ceiling, [high(10, 12.20)], addBlock3F);
  const { minX, maxX, minZ, maxZ } = annex;
  const transom = (a, b) => ({ ...high(a, b), sill: floor + 1.83, head: floor + 2.62 });
  facade(true, minZ, maxZ, minX, floor, ceiling, [opening(-1.60, 0.20, annex.label, 0.10)], addBlock3F);
  facade(true, minZ + depth, maxZ - depth, maxX - depth, floor, ceiling, [
    transom(-1.40, 1), transom(2.40, 4.80), transom(6.20, 8.60),
  ], addBlock3F);
  for (const z of [minZ, maxZ - depth]) {
    facade(false, minX + depth, maxX, z, floor, ceiling, [transom(minX + 0.65, maxX - 0.65)], addBlock3F);
  }
  const privacyTop = floor + 2.22;
  wall(men.minX + half, 10.42, 3.60, 3.78, privacyTop);
  wall(10.24, 10.42, 3.78, 4.56, privacyTop);
  wall(13.40, 13.58, minZ + depth, 0.42, privacyTop);
  wall(13.58, 14.30, 0.24, 0.42, privacyTop);
  lightGrid(lights, men.minX + half, men.maxX, front, south, ceiling);
  lightGrid(lights, minX + depth, maxX - depth, minZ + depth, maxZ - depth, ceiling);

  // 只铺走廊和南排，北接挑板，东接外伸顶盖。整座梯井（含墙下板带）由原模块承接。
  const slab = (x0, x1, z0, z1) => box(white, x0, x1, ceiling, fourth, z0, z1);
  slab(hall.minX, c.maxX, hall.minZ, hall.maxZ);
  slab(hall.minX, -48.41, hall.maxZ, 13.16);
  let start = -48.41;
  for (const stair of stairs) {
    slab(start, stair.minX - half, hall.maxZ, c.maxZ);
    start = stair.maxX + half;
  }
  slab(start, c.maxX, hall.maxZ, c.maxZ);
  flush(group, unit, 'Complex_3F_');
  addInstancedBatch(interior3F, 'Complex_3F_CeilingLights', unit, lamp, lights);
  buildCorridorFans(interior3F, [{ left: hall.minX, right: hall.maxX, fanZ: 0 }], ceiling, mats, 3);
}
