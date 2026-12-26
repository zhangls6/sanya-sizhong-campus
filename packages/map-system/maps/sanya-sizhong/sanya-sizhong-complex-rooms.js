import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c, COMPLEX_STAIRS } from './sanya-sizhong-complex.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

// 各段廊道按各自的板底均分灯扇间距，避开收口梁。
export function buildCorridorFans(group, sections, ceiling, { wood, lamp }, floor = 2) {
  const fans = [], blades = [];
  for (const { left, right, fanZ, ceilingY = ceiling } of sections) {
    const count = Math.max(1, Math.round((right - left) / 4.5));
    for (let i = 0; i < count; i++) {
      const position = [left + (i + 0.5) * (right - left) / count, ceilingY, fanZ];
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
  addInstancedBatch(group, 'Complex_CorridorFanMounts' + floor + 'F', new THREE.LatheGeometry(profile, 24), wood, fans);
  addInstancedBatch(group, 'Complex_CorridorFanLights' + floor + 'F', shade, lamp, fans);
  addInstancedBatch(group, 'Complex_CorridorFanBlades' + floor + 'F', blade, wood, blades);
}

// 按室内净宽、净深均分灯位，窄厕一列、办公室两列、大开间四列。
export function lightGrid(target, a, b, front, back, ceiling) {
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

// 沿墙坐标 u：南北墙为 X、东西墙为 Z。各层共用洞口切分、窗框与批次，门扇由本层装配。
export function createComplexRoomParts({ white, frame, grille, steel, frosted }, door) {
  const boxes = new Map(), panes = new Map();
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

  function facade(side, start, end, axis, base, top, openings, block, depth = c.wallDepth, wall = white) {
    const center = axis + depth / 2;
    const part = (mat, a, b, low, high, d0 = axis, d1 = axis + depth) => side
      ? box(mat, d0, d1, low, high, a, b)
      : box(mat, a, b, low, high, d0, d1);
    const solid = (a, b, low, high) => part(wall, a, b, low, high);
    const stop = (a, b, d0 = axis, d1 = axis + depth) => {
      if (b <= a || !block) return;
      if (side) block(d0, d1, a, b);
      else block(a, b, d0, d1);
    };
    const window = ({ a, b, sill, head, count, mat, screened, sliding, horizontalBars, fanlight = head - sill > 1.35 }) => {
      const rim = 0.065;
      const trim = (l, r, bottom, cap) => part(sliding || horizontalBars ? steel : screened ? grille : frame, l, r, bottom, cap,
        center - 0.057, center + 0.057);
      trim(a, b, sill, sill + rim);
      trim(a, b, head - rim, head);
      trim(a, a + rim, sill + rim, head - rim);
      trim(b - rim, b, sill + rim, head - rim);
      const pitch = (b - a - 2 * rim) / count;
      const divider = head - 0.38;
      for (let i = 0; i < count; i++) {
        const u = a + rim + pitch * i;
        const l = u + (i ? 0.023 : 0), r = u + pitch - (i + 1 < count ? 0.023 : 0);
        if (i) trim(u - 0.023, u + 0.023, sill + rim, head - rim);
        if (fanlight) {
          trim(l, r, divider, divider + 0.045);
          panel(mat, side, center, l, r, divider + 0.045, head - rim);
        }
        const track = sliding ? center + (i ? 0.018 : -0.018) : center;
        panel(mat, side, track, l, r, sill + rim, fanlight ? divider : head - rim);
      }
      if (horizontalBars) {
        // 银色横栅在窗框外侧，竖档与推窗分格对齐，避免隔着玻璃看成两层网。
        const rows = Math.round((head - sill) / 0.155);
        for (let i = 0; i <= count * 2; i++) {
          const u = a + 0.018 + (b - a - 0.036) * i / (count * 2);
          part(steel, u - 0.018, u + 0.018, sill, head, axis - 0.048, axis + 0.006);
        }
        for (let i = 0; i <= rows; i++) {
          const y = sill + 0.025 + (head - sill - 0.05) * i / rows;
          part(steel, a, b, y - 0.012, y + 0.012, axis - 0.073, axis - 0.044);
        }
      } else if (screened) {
        for (let i = 0; i <= 15; i++) {
          const u = a + 0.04 + (b - a - 0.08) * i / 15;
          part(grille, u - 0.014, u + 0.014, sill, head, axis - 0.034, axis + 0.004);
        }
        for (const y of [sill + 0.15, head - 0.15]) {
          part(grille, a, b, y - 0.023, y + 0.023, axis - 0.07, axis - 0.034);
        }
      }
    };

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
        door(aperture, { side, axis, center, base, top, depth, part, stop });
      }
      solid(a, b, head, top);
      last = b;
    }
    solid(last, end, base, top);
    stop(last, end);
  }

  function flush(group, unit, prefix = 'Complex_') {
    for (const [mat, items] of boxes) {
      addInstancedBatch(group, prefix + 'WallsAndFrames_' + mat.id, unit, mat, items,
        { castShadow: true, receiveShadow: true });
    }
    const plane = new THREE.PlaneGeometry();
    for (const [mat, items] of panes) {
      addInstancedBatch(group, prefix + (mat === frosted ? 'FrostedGlass' : 'ClearGlass'), plane, mat, items);
    }
  }
  return { box, panel, facade, flush };
}

export function buildComplexRooms(group, interior1F, interior2F, mats, { addBlock1F, addBlock2F }, gatewaySign) {
  const { floorY, ceiling1FY: y2, ceiling2FY: y3, wallDepth, slabDepth, rooms, rooms2F, womensRestroom: annex } = c;
  const underside = y2 - slabDepth, half = wallDepth / 2;
  const upperCeiling = y3 - slabDepth, gatewayCeiling = c.gatewayCeiling2FY;
  const { white, granite, blue, frame, wood, steel, glass, frosted, lamp } = mats;
  const lights = [];
  const { box, panel, facade, flush } = createComplexRoomParts(mats, door);

  function classroomSigns(label, a, b, axis, clearHead, head, top) {
    const sign = gatewaySign(960, 180, (ctx, w, h, text) => {
      ctx.fillStyle = '#096467';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b2e5d8';
      ctx.lineWidth = 4;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      text(label, w / 2, h / 2, 122, '#ffffff', w - 58);
    }, 0.18);
    const mount = (name, geometry, mat, x, y, z, yaw = 0) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = 'Complex_' + name + '2F_' + label;
      mesh.position.set(x, y, z);
      mesh.rotation.y = yaw;
      interior2F.add(mesh);
    };
    // 门厅低檐只有 18cm 门楣，薄牌置于亮子外侧，底缘高于净洞。
    const low = head === top, mid = (a + b) / 2;
    const y = ((low ? clearHead : head) + top) / 2;
    const w = low ? 1.04 : 1.30, h = low ? 0.15 : 0.25;
    mount('RoomPlaque', new THREE.BoxGeometry(w, h, 0.055), frame, mid, y, axis - 0.0275);
    mount('RoomSign', new THREE.PlaneGeometry(w - 0.024, h - 0.016), sign, mid, y, axis - 0.067, Math.PI);

    // 两面各自朝外，沿走廊从任一方向走来都能正读。
    const x = b + 0.13, bladeY = Math.min(clearHead + 0.10, top - 0.15);
    mount('SignBracket', new THREE.BoxGeometry(0.09, 0.12, 0.10), steel, x, bladeY, axis - 0.05);
    mount('HangingBoard', new THREE.BoxGeometry(0.055, 0.22, 1.06), frame, x, bladeY, axis - 0.63);
    const face = new THREE.PlaneGeometry(1.036, 0.196);
    for (const direction of [-1, 1]) {
      mount('HangingSign', face, sign, x + direction * 0.04, bladeY, axis - 0.63, direction * Math.PI / 2);
    }
  }

  function door({ a, b, head, rim, style, label, clearHead, rear },
    { side, axis, center, base, top, depth, part, stop }) {
    const left = a + rim, right = b - rim;
    const restroom = base === floorY && style === 'open';
    const library = base === floorY && style === 'library';
    const trim = library ? steel : style === 'blue' ? blue : style === 'dance' ? wood : frame;
    part(trim, a, left, base, head - rim);
    part(trim, right, b, base, head - rim);
    part(trim, a, b, head - rim, head);
    stop(a, left);
    stop(right, b);
    if (restroom) {
      // 包边仅沿门垛向走廊突出，净洞与后面的隐私折墙原样保留。
      for (const u of [a, right]) {
        part(steel, u, u + rim, base, head - rim, axis - 0.052, axis);
        stop(u, u + rim, axis - 0.052, axis);
      }
      part(steel, a, b, head - rim, head, axis - 0.052, axis);
    }
    if (style === 'classroom') {
      // 横梃下皮即净高。前门向西、后门向东贴垛内开，门叶从墙内皮起算。
      part(frame, left, right, clearHead, clearHead + rim);
      panel(glass, false, center, left, right, clearHead + rim, head - rim);
      const back = axis + depth, tip = back + right - left;
      const x0 = rear ? right : left - rim, x1 = x0 + rim;
      const bottom = base + 0.035, belt = base + 1.04, cap = clearHead - 0.025;
      box(frame, x0, x1, bottom, belt, back, tip);
      box(frame, x0, x1, cap - 0.09, cap, back, tip);
      for (const z of [back, tip - 0.09]) box(frame, x0, x1, belt, cap - 0.09, z, z + 0.09);
      panel(glass, true, (x0 + x1) / 2, back + 0.09, tip - 0.09, belt, cap - 0.09);
      const handle = rear ? x1 : x0 - 0.04;
      box(steel, handle, handle + 0.04, base + 0.84, base + 0.99, tip - 0.24, tip - 0.08);
      stop(x0, x1, back, tip);
      if (!rear) classroomSigns(label, a, b, axis, clearHead, head, top);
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
        if (library) {
          box(mats.loggiaWhite, l, r, bottom, cap, back, tip);
          box(steel, l, r, bottom - 0.02, bottom, back, tip);
        } else if (double) {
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
    const h = double ? 0.38 : restroom ? 0.34 : 0.29;
    const y = head + 0.27;
    part(restroom ? steel : double ? wood : frame, middle - w / 2, middle + w / 2, y - h / 2, y + h / 2, axis - 0.10, axis);
    const sign = gatewaySign(640, 124, (ctx, width, height, text) => {
      ctx.fillStyle = restroom ? (side ? '#a03758' : '#1c608b') : double ? '#fff8e1' : '#18564e';
      ctx.fillRect(0, 0, width, height);
      if (restroom) {
        ctx.strokeStyle = '#fff3dc';
        ctx.lineWidth = 3;
        ctx.strokeRect(9, 7, width - 18, height - 14);
        text(label, 225, 62, 86, '#fffbed');
        ctx.fillRect(366, 26, 3, 72);
        text('WC', 480, 64, 60, '#fffbed');
        return;
      }
      text(label, width / 2, height / 2, 85, double ? '#75391c' : '#fffbed');
    }, double ? 0.65 : 0.12);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.048, h - 0.042), sign);
    face.name = 'Complex_RoomSign_' + label;
    face.position.set(side ? axis - 0.12 : middle, y, side ? middle : axis - 0.12);
    face.rotation.y = side ? -Math.PI / 2 : Math.PI;
    (base === y2 ? interior2F : interior1F).add(face);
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
      { ...win(-1.85, 2.45, floorY + 0.77, 4.20, 4, mats.libraryGlass), horizontalBars: true },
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
  // 相邻房间只砌一道中心分隔墙，端头与整排前后墙在内皮处对接。
  for (const room of row.slice(1)) {
    const x = room.minX;
    box(white, x - half, x + half, floorY, underside, room.minZ + wallDepth, south);
    addBlock1F(x - half, x + half, room.minZ + wallDepth, south);
  }

  const stairEntry = (mid, y) => [{ a: mid - 1.8, b: mid + 1.8, head: y + 2.70 }];
  for (const room of row) {
    const stair = COMPLEX_STAIRS.includes(room);
    const { minX: a, maxX: b } = room;
    const apertures = stair ? stairEntry((a + b) / 2, floorY) : northOpenings.get(room);
    const finish = a >= c.podium.maxX ? mats.loggiaWhite : white;
    facade(false, a, b, room.minZ, floorY, underside, apertures, addBlock1F, wallDepth, finish);
    if (stair) continue;

    const high = room === rooms.deyu || room === rooms.mensRestroom;
    const spans = room === rooms.mensRestroom ? 1 : room === rooms.peOffice || room === rooms.deyu ? 2 : 4;
    const southWindows = bays(room, spans, high ? 3.40 : 2.65, 4.25,
      room === rooms.mensRestroom ? frosted : glass);
    facade(false, a, b, south, floorY, underside, southWindows, addBlock1F, c.maxZ - south);
    const right = b === east ? b : b - half;
    lightGrid(lights, a + half, right, room.minZ + wallDepth, south, underside);
  }

  // 德育室紧接党建墙背侧；男厕东墙的北段与女厕入口墙共用。
  facade(true, rooms.deyu.minZ + wallDepth, south, west - half, floorY, underside, [], addBlock1F);
  facade(true, annex.maxZ, c.maxZ, east, floorY, underside,
    [win(10.0, 12.2, 3.47, 4.24, 2, frosted)], addBlock1F);

  // 女厕西墙仅在走廊开门，门南至外伸段末端整段实砌。
  const { minZ, maxZ, minX, maxX } = annex;
  const highPane = (a, b) => win(a, b, 3.48, 4.27, 2, frosted);
  facade(true, minZ, maxZ, minX, floorY, underside,
    [entry(-1.60, 0.20, 'open', annex.label, 0.10)], addBlock1F, wallDepth, mats.loggiaWhite);
  facade(true, minZ + wallDepth, maxZ - wallDepth, maxX - wallDepth, floorY, underside,
    [highPane(-1.4, 1.0), highPane(2.4, 4.8), highPane(6.2, 8.6)], addBlock1F);
  for (const z of [minZ, maxZ - wallDepth]) {
    facade(false, minX + wallDepth, maxX, z, floorY, underside, [highPane(minX + 0.65, maxX - 0.65)], addBlock1F);
  }
  // 两层挡墙垂直对齐，男厕绕折墙东侧、女厕从挡墙西侧进入。
  function privacyWalls(base, block) {
    const privacy = (a, b, z0, z1) => {
      box(white, a, b, base, base + 2.22, z0, z1);
      block(a, b, z0, z1);
    };
    privacy(rooms.mensRestroom.minX + half, 10.42, 3.60, 3.78);
    privacy(10.24, 10.42, 3.78, 4.56);
    privacy(13.40, 13.58, minZ + wallDepth, 0.42);
  }
  privacyWalls(floorY, addBlock1F);
  lightGrid(lights, minX + wallDepth, maxX - wallDepth, minZ + wallDepth, maxZ - wallDepth, underside);

  // 二层北、南墙各自连续分段，纵隔墙只占内皮之间的净深。
  const gateway = rooms2F.class202;
  const front2 = north2 + wallDepth, south2 = gateway.maxZ;
  function partition2F(x, top) {
    box(white, x, x + wallDepth, y2, top, front2, south2);
    addBlock2F(x, x + wallDepth, front2, south2);
  }
  partition2F(gateway.minX, gatewayCeiling);
  partition2F(gateway.maxX - half, gatewayCeiling);
  // 高差上段退至综合楼一侧，与门厅内檐端接，下面已有共墙碰撞。
  box(white, gateway.maxX, gateway.maxX + wallDepth, gatewayCeiling, upperCeiling, front2, south2);
  for (const room of [rooms2F.chemLab2, rooms2F.chemLab1]) partition2F(room.minX - half, upperCeiling);

  const upperEntry = (...args) => ({ ...entry(...args), head: y2 + 2.40 });
  const sliding = pane => ({ ...pane, sliding: true });
  for (const room of Object.values(rooms2F)) {
    const { minX: a, maxX: b, minZ: north, maxZ: back, inGateway, signLabel } = room;
    const mid = (a + b) / 2;
    if (room === rooms2F.westStair || room === rooms2F.eastStair) {
      // 原梯灯居中，只在平台两端补灯；侧墙、南窗及其碰撞由下方贯层梯井独占。
      facade(false, a, b, north, y2, upperCeiling, stairEntry(mid, y2), addBlock2F);
      for (const x of [mid - 1.50, mid + 1.50]) {
        upperLights.push({ position: [x, upperCeiling - 0.035, north + 0.32], scale: [0.84, 0.07, 0.22] });
      }
      continue;
    }
    const top = inGateway ? gatewayCeiling : upperCeiling;
    if (room === rooms2F.mensRestroom) {
      const high = (l, r, count = 2) => win(l, r, y2 + 1.82, y2 + 2.59, count, frosted);
      facade(false, a, b, north, y2, top, [upperEntry(8.8, 10.2, 'open', room.label), high(11, 11.58, 1)], addBlock2F);
      facade(false, a, b + wallDepth, back, y2, top, [high(a + 0.51, b - 0.51)], addBlock2F, c.maxZ - back);
      facade(true, annex.maxZ, back, b, y2, top, [high(10, 12.2)], addBlock2F);
    } else {
      // 门厅西端先让过柱墩；每洞 1.30m，扣掉两根 5cm 门框后净宽 1.20m。
      const width = 1.30;
      const frontDoor = a + (inGateway ? 1.55 : 0.55), rearDoor = b - 0.55 - width;
      const door = (x, rear) => ({
        a: x, b: x + width, style: 'classroom', rim: 0.05, label: signLabel, rear,
        clearHead: inGateway ? 7.12 : y2 + 2.40, head: inGateway ? top : y2 + 2.82,
      });
      const sill = inGateway ? 5.90 : y2 + 0.92, head = inGateway ? 7.10 : y2 + 2.55;
      const split = (frontDoor + width + rearDoor) / 2;
      facade(false, a, b, north, y2, top, [
        door(frontDoor, false),
        sliding(win(frontDoor + width + 0.35, split - 0.16, sill, head)),
        sliding(win(split + 0.16, rearDoor - 0.35, sill, head)),
        door(rearDoor, true),
      ], addBlock2F);
      const count = room === rooms2F.class201 ? 4 : 3;
      // 西南角给教学楼原有的收口墙（东皮 -48.41、北皮 13.16）让出 9×4cm。
      const start = inGateway ? -48.41 : a;
      if (inGateway) {
        box(white, a, start, y2, top, back, 13.16);
        addBlock2F(a, start, back, 13.16);
      }
      facade(false, start, b, back, y2, top, bays(room, count, sill, head).map(sliding), addBlock2F, c.maxZ - back);
    }
    lightGrid(upperLights, a + (inGateway ? wallDepth : half), b === east ? b : b - half, front2, back, top);
  }

  // 外伸女厕西墙兼作男厕东隔墙，三面高窗与首层上下对齐。
  const high2 = (a, b) => win(a, b, y2 + 1.83, y2 + 2.62, 2, frosted);
  facade(true, minZ, maxZ, minX, y2, upperCeiling,
    [upperEntry(-1.60, 0.20, 'open', c.womensRestroom2F.label, 0.10)], addBlock2F);
  facade(true, minZ + wallDepth, maxZ - wallDepth, maxX - wallDepth, y2, upperCeiling,
    [high2(-1.4, 1.0), high2(2.4, 4.8), high2(6.2, 8.6)], addBlock2F);
  for (const z of [minZ, maxZ - wallDepth]) {
    facade(false, minX + wallDepth, maxX, z, y2, upperCeiling, [high2(minX + 0.65, maxX - 0.65)], addBlock2F);
  }
  privacyWalls(y2, addBlock2F);
  lightGrid(upperLights, minX + wallDepth, maxX - wallDepth, minZ + wallDepth, maxZ - wallDepth, upperCeiling);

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
  const spots = [];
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
      if (left === podium.maxX) {
        spots.push({ position: [lightX, underside - 0.034, lightZ], scale: [1.45, 1, 1.45] });
      } else {
        lights.push({ position: [lightX, underside - 0.036, lightZ], scale: [1.84, 0.072, 0.18] });
      }
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = -37.5 + i * 3.9;
    if (x + 0.14 >= podium.minX && x - 0.14 <= podium.maxX) continue;
    spots.push({ position: [x, y3 - slabDepth - 0.034, -3.76] });
  }
  addInstancedBatch(group, 'Complex_LoggiaDownlights', new THREE.CylinderGeometry(0.14, 0.12, 0.068, 20),
    lamp, spots);
  buildCorridorFans(group, [
    { left: gateway.minX, right: gateway.maxX, fanZ: 0, ceilingY: gatewayCeiling },
    ...sections,
  ], upperCeiling, mats);
  const unit = new THREE.BoxGeometry();
  addInstancedBatch(interior1F, 'Complex_CeilingLights1F', unit, lamp, lights);
  addInstancedBatch(interior2F, 'Complex_CeilingLights2F', unit, lamp, upperLights);
  flush(group, unit);
}
