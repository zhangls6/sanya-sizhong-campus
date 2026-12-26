import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c, COMPLEX_STAIRS } from './sanya-sizhong-complex.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

// 三段廊道分别均分灯扇间距，避开收口梁；吊杆、棕边灯盘、四片扇叶共三批实例。
function buildCorridorFans(group, sections, ceiling, { wood, lamp }) {
  const fans = [], blades = [];
  for (const { left, right, fanZ } of sections) {
    const count = Math.max(1, Math.round((right - left) / 4.5));
    for (let i = 0; i < count; i++) {
      const position = [left + (i + 0.5) * (right - left) / count, ceiling, fanZ];
      fans.push({ position });
      for (let k = 0; k < 4; k++) {
        blades.push({ position, rotation: [0, Math.PI / 8 + k * Math.PI / 2, 0] });
      }
    }
  }
  // 以板底为原点，一条旋转剖面从白灯罩外沿向上收成短吊杆和顶托。
  const profile = [
    [0.19, -0.32], [0.22, -0.32], [0.22, -0.28], [0.09, -0.28],
    [0.09, -0.21], [0.018, -0.18], [0.018, -0.06], [0.07, -0.04], [0.07, 0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const shade = new THREE.CylinderGeometry(0.19, 0.17, 0.06, 24).translate(0, -0.35, 0);
  const outline = new THREE.Shape();
  outline.moveTo(0.12, -0.035);
  outline.lineTo(0.44, -0.065);
  outline.quadraticCurveTo(0.53, -0.06, 0.48, 0.055);
  outline.lineTo(0.12, 0.035);
  outline.closePath();
  const blade = new THREE.ExtrudeGeometry(outline, { depth: 0.025, bevelEnabled: false, curveSegments: 4 })
    .rotateX(-Math.PI / 2).translate(0, -0.28, 0);
  addInstancedBatch(group, 'Complex_CorridorFanMounts2F', new THREE.LatheGeometry(profile, 24), wood, fans);
  addInstancedBatch(group, 'Complex_CorridorFanLights2F', shade, lamp, fans);
  addInstancedBatch(group, 'Complex_CorridorFanBlades2F', blade, wood, blades);
}

// 沿墙坐标 u：南北墙为 X、东西墙为 Z。每个洞口只参与一次分段和碰撞登记。
export function buildComplexRooms(group, interior1F, mats, { addBlock1F, addBlock2F }, gatewaySign) {
  const { floorY, ceiling1FY: y2, ceiling2FY: y3, wallDepth, slabDepth, rooms, womensRestroom: annex } = c;
  const underside = y2 - slabDepth, half = wallDepth / 2;
  const { white, granite, blue, frame, grille, wood, steel, glass, frosted, lamp } = mats;
  const boxes = new Map(), panes = new Map(), lights = [];
  const batch = (map, mat, part) => {
    if (!map.has(mat)) map.set(mat, []);
    map.get(mat).push(part);
  };
  const box = (mat, x0, x1, y0, y1, z0, z1) => {
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return;
    batch(boxes, mat, {
      position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      scale: [x1 - x0, y1 - y0, z1 - z0],
    });
  };
  const panel = (mat, side, axis, a, b, low, high) => {
    const u = (a + b) / 2, y = (low + high) / 2;
    batch(panes, mat, {
      position: side ? [axis, y, u] : [u, y, axis],
      rotation: [0, side ? Math.PI / 2 : 0, 0], scale: [b - a, high - low, 1],
    });
  };

  function facade(side, start, end, axis, base, top, openings, block, depth = wallDepth) {
    const center = axis + depth / 2;
    const part = (mat, a, b, low, high, d0 = axis, d1 = axis + depth) => side
      ? box(mat, d0, d1, low, high, a, b)
      : box(mat, a, b, low, high, d0, d1);
    const solid = (a, b, low, high) => part(white, a, b, low, high);
    const stop = (a, b, d0 = axis, d1 = axis + depth) => {
      if (b <= a || !block) return;
      if (side) block(d0, d1, a, b);
      else block(a, b, d0, d1);
    };
    const window = ({ a, b, sill, head, count, mat, screened }) => {
      const rim = 0.065;
      const trim = (l, r, bottom, cap) => part(screened ? grille : frame, l, r, bottom, cap,
        center - 0.057, center + 0.057);
      trim(a, b, sill, sill + rim);
      trim(a, b, head - rim, head);
      trim(a, a + rim, sill + rim, head - rim);
      trim(b - rim, b, sill + rim, head - rim);
      const pitch = (b - a - 2 * rim) / count;
      const fanlight = head - sill > 1.35;
      const divider = head - 0.38;
      for (let i = 0; i < count; i++) {
        const u = a + rim + pitch * i;
        const l = u + (i ? 0.023 : 0), r = u + pitch - (i + 1 < count ? 0.023 : 0);
        if (i) trim(u - 0.023, u + 0.023, sill + rim, head - rim);
        if (fanlight) {
          trim(l, r, divider, divider + 0.045);
          panel(mat, side, center, l, r, divider + 0.045, head - rim);
        }
        panel(mat, side, center, l, r, sill + rim, fanlight ? divider : head - rim);
      }
      if (screened) {
        for (let i = 0; i <= 15; i++) {
          const u = a + 0.04 + (b - a - 0.08) * i / 15;
          part(grille, u - 0.014, u + 0.014, sill, head, axis - 0.034, axis + 0.004);
        }
        for (const y of [sill + 0.15, head - 0.15]) {
          part(grille, a, b, y - 0.023, y + 0.023, axis - 0.07, axis - 0.034);
        }
      }
    };

    function door({ a, b, head, rim, style, label }) {
      const left = a + rim, right = b - rim;
      const trim = style === 'blue' ? blue : style === 'dance' ? wood : frame;
      part(trim, a, left, base, head - rim);
      part(trim, right, b, base, head - rim);
      part(trim, a, b, head - rim, head);
      stop(a, left);
      stop(right, b);
      if (style === 'closed') {
        part(blue, left, right, base, head - rim, axis + 0.048, axis + 0.114);
        part(steel, right - 0.14, right - 0.10, base + 0.88, base + 1.22, axis - 0.03, axis + 0.048);
        stop(left, right);
        return;
      }
      const width = right - left;
      const double = style === 'dance' || style === 'library';
      if (double || style === 'blue') {
        // 向室内开足 90°，叶片及把手随门垛收边，正面净洞不再有碰撞盒。
        const back = axis + depth, tip = back + width / (double ? 2 : 1);
        const bottom = base + 0.045, cap = head - rim - 0.035;
        for (const hinge of double ? [left, right] : [left]) {
          const l = hinge === left ? hinge - 0.066 : hinge;
          const r = l + 0.066;
          if (double) {
            box(trim, l, r, bottom, bottom + 0.13, back, tip);
            box(trim, l, r, cap - 0.075, cap, back, tip);
            for (const z of [back, tip - 0.065]) box(trim, l, r, bottom + 0.13, cap - 0.075, z, z + 0.065);
            panel(glass, true, l + 0.033, back + 0.065, tip - 0.065, bottom + 0.13, cap - 0.075);
          } else {
            box(blue, l, r, bottom, cap, back, tip);
            for (const z of [back + 0.12, tip - 0.18]) {
              box(frame, l - 0.035, l, bottom + 0.14, cap - 0.14, z, z + 0.055);
            }
          }
          const handle = hinge === left ? r : l - 0.042;
          box(steel, handle, handle + 0.042, base + 0.86, base + 1.29, tip - 0.16, tip - 0.116);
          stop(l, r, back, tip);
        }
      }
      if (!label) return;
      const middle = (a + b) / 2;
      const w = double ? b - a + 0.28 : 1.10;
      const h = double ? 0.38 : 0.29;
      const y = head + 0.27;
      part(double ? wood : frame, middle - w / 2, middle + w / 2, y - h / 2, y + h / 2, axis - 0.10, axis);
      const sign = gatewaySign(640, 124, (ctx, width, height, text) => {
        ctx.fillStyle = double ? '#fff8e1' : '#18564e';
        ctx.fillRect(0, 0, width, height);
        text(label, width / 2, height / 2, 85, double ? '#75391c' : '#fffbed');
      }, double ? 0.65 : 0.12);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.048, h - 0.042), sign);
      face.name = 'Complex_RoomSign_' + label;
      face.position.set(side ? axis - 0.12 : middle, y, side ? middle : axis - 0.12);
      face.rotation.y = side ? -Math.PI / 2 : Math.PI;
      interior1F.add(face);
    }

    let last = start;
    for (const aperture of openings) {
      const { a, b, sill, head } = aperture;
      solid(last, a, base, top);
      stop(last, a);
      if (sill !== undefined) {
        solid(a, b, base, sill);
        stop(a, b);
        window(aperture);
      } else if (aperture.style) {
        door(aperture);
      }
      solid(a, b, head, top);
      last = b;
    }
    solid(last, end, base, top);
    stop(last, end);
  }

  const win = (a, b, sill, head, count = 2, mat = glass, screened = false) =>
    ({ a, b, sill, head, count, mat, screened });
  const entry = (a, b, style, label, rim = 0.075) =>
    ({ a, b, head: floorY + 2.40, style, label, rim });
  const northOpenings = new Map([
    [rooms.deyu, [
      entry(-38.8, -37.2, 'blue', rooms.deyu.label),
      win(-36.75, -34.15, 2.52, 4.18, 3, glass, true),
    ]],
    [rooms.peOffice, [
      entry(-33.05, -31.45, 'blue', rooms.peOffice.label),
      win(-31.0, -28.65, 2.56, 4.17),
    ]],
    [rooms.dance, [
      entry(-21.2, -19.2, 'dance', rooms.dance.label, 0.10),
      win(-18.65, -10.40, floorY + 0.12, 4.22, 5),
    ]],
    [rooms.library, [
      win(-9.25, -4.95, 2.03, 4.20, 3),
      entry(-4.5, -2.3, 'library', rooms.library.label, 0.10),
      win(-1.85, 2.45, 2.03, 4.20, 3),
    ]],
    [rooms.mensRestroom, [
      entry(8.8, 10.2, 'open', rooms.mensRestroom.label),
      win(11.0, 11.58, 3.47, 4.24, 1, frosted),
    ]],
  ]);
  const row = Object.values(rooms);
  const bays = (room, n, sill, head, mat = glass) => {
    const pitch = (room.maxX - room.minX - 0.60) / n;
    return Array.from({ length: n }, (_, i) => {
      const left = room.minX + 0.30 + pitch * i;
      return win(left + 0.21, left + pitch - 0.21, sill, head, 2, mat);
    });
  };
  const { maxZ: south, minX: west } = rooms.deyu;
  const east = rooms.mensRestroom.maxX;
  const north2 = c.corridor2F.maxZ;
  const upperLights = [];
  // 按室内净宽、净深均分灯位，窄厕一列、办公室两列、大开间四列。
  function lightGrid(target, a, b, front, back, ceiling) {
    const cols = Math.max(1, Math.round((b - a) / 3.2));
    const rows = Math.max(1, Math.round((back - front) / 3.6));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = a + (i + 0.5) * (b - a) / cols;
        const z = front + (j + 0.5) * (back - front) / rows;
        target.push({ position: [x, ceiling - 0.035, z], scale: [0.86, 0.07, 0.54] });
      }
    }
  }
  // 相邻房间只砌一道中心分隔墙，端头与整排前后墙在内皮处对接。
  for (const room of row.slice(1)) {
    const x = room.minX;
    box(white, x - half, x + half, floorY, underside, room.minZ + wallDepth, south);
    addBlock1F(x - half, x + half, room.minZ + wallDepth, south);
  }

  for (const room of row) {
    const stair = COMPLEX_STAIRS.includes(room);
    const { minX: a, maxX: b } = room, mid = (a + b) / 2;
    const stairEntry = y => [{ a: mid - 1.8, b: mid + 1.8, head: y + 2.70 }];
    const apertures = stair ? stairEntry(floorY) : northOpenings.get(room);
    facade(false, a, b, room.minZ, floorY, underside, apertures, addBlock1F);
    // 二层门扇保持关闭；梯间仍有 3.6m 净开口。窗洞按楼层抬升，保留门窗节奏。
    const upper = stair ? stairEntry(y2) : apertures.map(opening => opening.style
      ? { ...opening, style: 'closed', head: y2 + 2.40 }
      : { ...opening, sill: y2 + 0.92, head: y2 + 2.55, screened: false });
    facade(false, a, b, north2, y2, y3 - slabDepth, upper, addBlock2F);
    if (stair) continue;

    const high = room === rooms.deyu || room === rooms.mensRestroom;
    const spans = room === rooms.mensRestroom ? 1 : room === rooms.peOffice || room === rooms.deyu ? 2 : 4;
    const southWindows = bays(room, spans, high ? 3.40 : 2.65, 4.25,
      room === rooms.mensRestroom ? frosted : glass);
    facade(false, a, b, south, floorY, underside, southWindows, addBlock1F, c.maxZ - south);
    facade(false, a, b, south, y2, y3 - slabDepth, bays(room, spans, 5.94, 7.64), addBlock2F, c.maxZ - south);
    const right = b === east ? b : b - half;
    lightGrid(lights, a + half, right, room.minZ + wallDepth, south, underside);
    lightGrid(upperLights, a + half, right, north2 + wallDepth, south, y3 - slabDepth);
  }

  // 德育室紧接党建墙背侧；男厕东墙的北段与女厕入口墙共用。
  facade(true, rooms.deyu.minZ + wallDepth, south, west - half, floorY, underside, [], addBlock1F);
  facade(true, annex.maxZ, c.maxZ, east, floorY, underside,
    [win(10.0, 12.2, 3.47, 4.24, 2, frosted)], addBlock1F);
  for (const x of [west + 0.02, east]) {
    // 西侧靠近门厅柱帽，外表面退到 -39.38；南端不越过公告栏与空调背面。
    const slots = [win(3.28, 5.62, 5.98, 7.62), win(6.33, 8.84, 5.98, 7.62), win(9.65, 11.86, 5.98, 7.62)];
    facade(true, north2 + wallDepth, south, x, y2, y3 - slabDepth, slots, addBlock2F);
  }

  // 女厕西墙仅在走廊开门，门南至外伸段末端整段实砌。
  const { minZ, maxZ, minX, maxX } = annex;
  const highPane = (a, b) => win(a, b, 3.48, 4.27, 2, frosted);
  facade(true, minZ, maxZ, minX, floorY, underside,
    [entry(-1.60, 0.20, 'open', annex.label, 0.10)], addBlock1F);
  facade(true, minZ + wallDepth, maxZ - wallDepth, maxX - wallDepth, floorY, underside,
    [highPane(-1.4, 1.0), highPane(2.4, 4.8), highPane(6.2, 8.6)], addBlock1F);
  for (const z of [minZ, maxZ - wallDepth]) {
    facade(false, minX + wallDepth, maxX, z, floorY, underside, [highPane(minX + 0.65, maxX - 0.65)], addBlock1F);
  }
  const privacy = (a, b, z0, z1) => {
    box(white, a, b, floorY, floorY + 2.22, z0, z1);
    addBlock1F(a, b, z0, z1);
  };
  // 男厕入口内净深 1.42m，沿折墙东侧留 1.38m；女厕从挡墙西侧 1.42m 通道南行。
  privacy(rooms.mensRestroom.minX + half, 10.42, 3.60, 3.78);
  privacy(10.24, 10.42, 3.78, 4.56);
  privacy(13.40, 13.58, minZ + wallDepth, 0.42);
  lightGrid(lights, minX + wallDepth, maxX - wallDepth, minZ + wallDepth, maxZ - wallDepth, underside);

  // 整层板只铺到梯口；南端补窗台下的窄条，井中绝不铺贯通楼板。
  const slab = (x0, x1, z0, z1, top) => box(white, x0, x1, top - slabDepth, top, z0, z1);
  for (const top of [y2, y3]) {
    let start = c.minX;
    for (const s of COMPLEX_STAIRS) {
      const l = s.minX + half, r = s.maxX - half;
      slab(start, l, north2, c.maxZ, top);
      slab(l, r, north2, s.entryZ, top);
      slab(l, r, s.landingMaxZ, c.maxZ, top);
      start = r;
    }
    slab(start, east, north2, c.maxZ, top);
    // 二层东缘从女厕顶盖的南端接续，三层仍从走廊南缘起铺。
    slab(east, c.maxX, top === y2 ? annex.maxZ : north2, c.maxZ, top);
  }

  for (const s of COMPLEX_STAIRS) {
    const l = s.minX - half, r = s.maxX + half;
    for (let i = 0; i < 5; i++) {
      const y = c.floorYs[i], next = c.floorYs[i + 1];
      const cap = next - slabDepth;
      // 上层仅在蓝图裁出的梯井内补侧墙、南窗和整层平台。
      facade(false, i < 2 ? s.minX : l, i < 2 ? s.maxX : r, south, y, cap,
        [win(s.minX + 0.46, s.maxX - 0.46, y + 0.52, y + 2.79, 4)],
        i === 0 ? addBlock1F : i === 1 ? addBlock2F : null, c.maxZ - south);
      if (i === 0) continue;
      const front = i === 1 ? north2 + wallDepth : north2;
      for (const x of [s.minX, s.maxX]) {
        box(white, x - half, x + half, y, cap, front, south);
        if (i === 1) addBlock2F(x - half, x + half, front, south);
      }
      if (i < 2) continue;
      if (i === 4) {
        slab(l, r, north2, c.maxZ, next);
      } else {
        slab(l, r, north2, s.entryZ, next);
        slab(l, r, s.landingMaxZ, c.maxZ, next);
        slab(l, l + wallDepth, s.entryZ, s.landingMaxZ, next);
        slab(r - wallDepth, r, s.entryZ, s.landingMaxZ, next);
      }
    }
  }

  // 房间分界与舞台两端并不重合；横梁、每盏灯各自按所在廊段取北界与中线。
  const { podium, corridor1F } = c;
  const sections = [
    { left: corridor1F.minX, right: podium.minX, north: corridor1F.minZ, lightZ: -0.10, fanZ: 0 },
    { left: podium.minX, right: podium.maxX, north: podium.backWallZ, lightZ: 0.92, fanZ: 1.05 },
    { left: podium.maxX, right: corridor1F.maxX, north: corridor1F.minZ, lightZ: -0.10, fanZ: 0 },
  ];
  const sectionAt = x => sections.find(({ left, right }) => x >= left && x <= right);
  for (const room of row) {
    if (room !== rooms.deyu) {
      box(granite, room.minX - 0.13, room.minX + 0.13, underside - 0.26, underside,
        sectionAt(room.minX).north, corridor1F.maxZ);
    }
    const count = Math.max(1, Math.round((room.maxX - room.minX) / 3));
    const pitch = (room.maxX - room.minX) / count;
    for (let i = 0; i < count; i++) {
      const x = room.minX + pitch * (i + 0.5);
      const { left, right, lightZ } = sectionAt(x);
      // 整根灯槽留在本段，灯端到转角至少 4cm。
      const lightX = THREE.MathUtils.clamp(x, left + 0.96, right - 0.96);
      lights.push({ position: [lightX, underside - 0.036, lightZ], scale: [1.84, 0.072, 0.18] });
    }
  }
  const spots = [];
  for (let i = 0; i < 13; i++) {
    const x = -37.5 + i * 3.9;
    if (x + 0.14 >= podium.minX && x - 0.14 <= podium.maxX) continue;
    spots.push({ position: [x, y3 - slabDepth - 0.034, -3.76] });
  }
  addInstancedBatch(group, 'Complex_LoggiaDownlights', new THREE.CylinderGeometry(0.14, 0.12, 0.068, 20),
    lamp, spots);
  buildCorridorFans(group, sections, y3 - slabDepth, mats);
  const unit = new THREE.BoxGeometry();
  addInstancedBatch(interior1F, 'Complex_CeilingLights1F', unit, lamp, lights);
  addInstancedBatch(group, 'Complex_CeilingLights2F', unit, lamp, upperLights);
  for (const [mat, items] of boxes) {
    addInstancedBatch(group, 'Complex_WallsAndFrames_' + mat.id, unit, mat, items,
      { castShadow: true, receiveShadow: true });
  }
  const plane = new THREE.PlaneGeometry();
  for (const [mat, items] of panes) {
    addInstancedBatch(group, mat === frosted ? 'Complex_FrostedGlass' : 'Complex_ClearGlass', plane, mat, items);
  }
}
