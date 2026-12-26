import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c } from './sanya-sizhong-complex.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

const oak = 0xd9a46c, maple = 0xeac18b, walnut = 0x915938, birch = 0xf0d7b1;
const iron = 0x374751, steel = 0xb3c2ca, enamel = 0xf5f5e9, teal = 0x33766f;
const gold = 0xecc271, navy = 0x25405a, ink = 0x23313d;
const north = Math.PI, east = Math.PI / 2, west = -east;
const alongX = [0, 0, east], alongZ = [east, 0, 0];
const deck = 0.024;

// 所有陈设的 Y 坐标从首层完成面量起；碰撞仍用校园的 X/Z 坐标。
export function buildComplexFirstFloorFurnishings(interior1F, { addBlock1F, gatewaySign, planterBay }) {
  const root = new THREE.Group();
  root.name = 'Complex_Furnishings1F';
  root.position.y = c.floorY;
  interior1F.add(root);

  const material = options => {
    const mat = new THREE.MeshStandardMaterial(options);
    mat.userData._disposableCampusMat = true;
    return mat;
  };
  const paint = material({ roughness: 0.77 });
  const metal = material({ roughness: 0.58, metalness: 0.32 });
  const warm = material({ roughness: 0.8, emissive: 0xffce80, emissiveIntensity: 0.78 });
  const cube = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 16);
  const sphere = new THREE.SphereGeometry(1, 16, 10);
  const batches = [];
  // 同类件共用几何与材质，书脊、坐板等通过实例色变化，不按颜色拆批。
  function batch(name, geometry = cube, mat = paint) {
    const parts = [];
    batches.push({ name, geometry, mat, parts });
    return (color, x, y, z, w, h, d, rotation) => {
      parts.push({ color, position: [x, y, z], scale: [w, h, d], rotation });
    };
  }
  const box = batch('Furniture');
  const frame = batch('MetalFrames', cube, metal);
  const pipe = batch('Fittings', tube, metal);
  const drum = batch('Cylinders', tube);
  const bulb = batch('WarmLights', cube, warm);
  const oval = batch('Ceramics', sphere);
  const block = (x, z, w, d) => addBlock1F(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  const face = (name, mat, x, y, z, w, h, yaw) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.name = 'Complex_' + name;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    root.add(mesh);
    return mesh;
  };

  // 画框以背板中心定位。画面比背板正面再向外 24mm，边框与画面不叠面。
  function plaque(name, mat, x, y, z, w, h, yaw, rim = walnut) {
    box(rim, x, y, z, w, h, 0.044, [0, yaw, 0]);
    const sign = face(name, mat, x + Math.sin(yaw) * 0.046, y, z + Math.cos(yaw) * 0.046, w - 0.042, h - 0.042, yaw);
    if (y - h / 2 < 2) {
      const side = yaw === east || yaw === west;
      block(x, z, side ? 0.10 : w, side ? w : 0.10);
    }
    return sign;
  }
  function lettering(label, paper, color, fontSize, width = 960) {
    return gatewaySign(width, 150, (ctx, w, h, text) => {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      text(label, w / 2, h / 2, fontSize, color, w - 64);
    });
  }

  const kit = { root, batch, box, frame, pipe, drum, bulb, oval, block, face, plaque, lettering, gatewaySign };
  furnishLoggia(kit, planterBay);
  furnishStudio(kit);
  furnishLibrary(kit);
  furnishOffices(kit);
  furnishRestrooms(kit);

  const tint = new THREE.Color();
  for (const { name, geometry, mat, parts } of batches) {
    const mesh = addInstancedBatch(root, 'Complex_' + name, geometry, mat, parts);
    parts.forEach(({ color }, index) => mesh.setColorAt(index, tint.setHex(color)));
  }
}

// 两层沿用各自的实例批次和碰撞层。白瓷盆带翻边，土面内收，叶从盆心向外弯垂。
export function furnishCorridorPlants({ batch, drum, oval, block }, pots) {
  const profile = [[0, 0], [0.68, 0], [0.73, 0.10], [0.94, 1.78], [1, 1.82],
    [1, 1.98], [0.88, 2], [0.84, 1.73], [0, 1.73]];
  const pot = batch('CorridorPots', new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 20));
  const blade = new THREE.SphereGeometry(1, 8, 8);
  const pos = blade.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    pos.setXYZ(i, t * t + pos.getX(i) * 0.065, t + 0.23 * Math.sin(Math.PI * t), pos.getZ(i) * (1.3 - t));
  }
  blade.computeVertexNormals();
  const leaf = batch('CorridorLeaves', blade);
  const green = [0x286349, 0x51834b, 0x709b50], red = [0x883e43, 0xbd5142, 0x476839];
  for (const [x, z, r, ruby, shape] of pots) {
    pot(0xfaf9f2, x, 0.005, z, r, r, r);
    drum(0x534437, x, 0.005 + r * 1.82, z, r * 0.85, 0.018, r * 0.85);
    block(x, z, r * 2, r * 2);
    if (shape) drum(0xd7d7d1, x, r * 0.89, z, r * 0.85, 0.025, r * 0.85);
    if (shape === 'shrub') {
      // 深色内冠上错开几团新叶，沿用陶瓷件的椭球批次。
      drum(0x685139, x, r * 2.64, z, r * 0.085, r * 1.7, r * 0.085);
      oval(0x365c37, x, r * 3.66, z, r * 1.14, r * 1.18, r * 1.14);
      for (let i = 0; i < 11; i++) {
        const angle = i * 2.4, offset = r * (i < 7 ? 0.95 : 0.61);
        oval(green[i % 3], x + Math.cos(angle) * offset, r * (3.14 + 0.14 * i),
          z + Math.sin(angle) * offset, r * 0.57, r * 0.52, r * 0.58);
      }
      continue;
    }
    const broad = shape === 'broad';
    for (let i = 0; i < 12; i++) {
      const reach = (i < 7 ? 1.23 : 0.73) * (broad ? 1.32 : 1);
      const height = (i < 7 ? 1.25 : 2.20) + 0.19 * (i % 4);
      const tilt = broad ? (i < 7 ? -0.48 : -0.20) : 0;
      leaf((ruby ? red : green)[i % 3], x, r * 1.80, z, r * reach, r * height, r * (broad ? 0.78 : 0.39),
        [0, x + i * 2.4, tilt]);
    }
  }
}

// 按梁底、门头和梯口分段。槽背离墙 25mm，吊接短管、音箱及前网都在通行净高以上。
export function furnishCorridorAudio({ batch }, wall, sections) {
  const part = batch('CorridorAudio');
  for (const { y, spans, speakers } of sections) {
    for (const [a, b] of spans) {
      part(0x202427, (a + b) / 2, y, wall - 0.052, b - a, 0.068, 0.054);
    }
    // 门厅低檐用扁箱，连同接管总下挂量不超过槽中心到 2m 净高线的距离。
    const scaleY = Math.min(1, (y - 2) / 0.40);
    for (const x of speakers) {
      const speaker = (color, drop, offset, w, h, d) =>
        part(color, x, y - drop * scaleY, wall - offset, w, h * scaleY, d);
      speaker(0x303439, 0.057, 0.066, 0.047, 0.084, 0.04);
      speaker(0x171a1d, 0.24, 0.12, 0.25, 0.32, 0.168);
      speaker(0x353a3d, 0.23, 0.208, 0.211, 0.257, 0.018);
      for (let i = -3; i <= 3; i++) {
        speaker(0x171a1d, 0.23 + i * 0.032, 0.219, 0.181, 0.012, 0.009);
      }
      speaker(0xc0bbb0, 0.38, 0.207, 0.046, 0.012, 0.012);
    }
  }
}

function furnishLoggia(kit, { x: pierX, faceZ }) {
  const { batch, box, frame, bulb, block, face, plaque, gatewaySign } = kit;
  // 陈设统一贴房间北墙。最靠北的垃圾桶前缘为 Z=1.52，距舞台背墙净宽 1.67m。
  const roomWallZ = c.corridor1F.maxZ;
  // 原木条长椅朝 +Z，分开的座板和靠背共用深灰钢架。
  const slat = batch('LoggiaBenchSlats');
  for (const x of [-34.53, -31.47]) {
    const z = -5.90, width = 2.54;
    block(x, z, width, 0.54);
    for (let i = 0; i < 4; i++) {
      slat(i % 2 ? oak : 0xe1ad76, x, 0.447, z - 0.139 + i * 0.114, width, 0.046, 0.103);
    }
    for (const y of [0.61, 0.755, 0.90]) slat(oak, x, y, z - 0.19, width, 0.128, 0.048);
    for (const dx of [-1.04, 0, 1.04]) {
      frame(iron, x + dx, 0.392, z, 0.065, 0.064, 0.525);
      frame(iron, x + dx, 0.678, z - 0.238, 0.05, 0.508, 0.048);
      for (const dz of [-0.18, 0.18]) {
        frame(iron, x + dx, 0.197, z + dz, 0.061, 0.326, 0.061);
        frame(ink, x + dx, 0.017, z + dz, 0.108, 0.034, 0.106);
      }
    }
  }

  // 靠背朝操场，座面朝走廊。花岗岩碎点烘在一张小贴图中，远处由 mipmap 收细。
  const granite = gatewaySign(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f0efeb';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1050; i++) {
      ctx.fillStyle = ['#c6c4be', '#fffefa', '#a5a5a2', '#d8d7d3'][i % 4];
      ctx.fillRect((i * 83 + i * i * 7) % w, (i * 61 + Math.floor(i / 13) * 17) % h, 1 + i % 2, 1);
    }
  });
  const stone = batch('LoggiaStoneBench', new THREE.BoxGeometry(), granite);
  const seatX = 4.32, seatZ = -6.08, width = 1.84;
  stone(0xc4c6c6, seatX, 0.418, seatZ, width, 0.084, 0.49);
  stone(0xb9bdc0, seatX, 0.71, seatZ - 0.225, width, 0.38, 0.082, [-0.085, 0, 0]);
  for (const dx of [-0.625, 0.625]) {
    stone(0xb5b6b3, seatX + dx, 0.19, seatZ, 0.205, 0.38, 0.394);
    stone(0xadafac, seatX + dx, 0.503, seatZ - 0.202, 0.114, 0.105, 0.07);
  }
  block(seatX, seatZ - 0.02, width, 0.535);
  // 三盆紧靠同一根石柱转角，灌木盆沿离柱面 2cm，右侧留给短栏。
  furnishCorridorPlants(kit, [
    [3.15, -5.93, 0.19, false, 'broad'],
    [pierX - 0.86, faceZ - 0.09, 0.21, false, 'broad'],
    [pierX - 0.56, faceZ + 0.25, 0.202, true, 'upright'],
    [pierX - 0.12, faceZ + 0.21, 0.19, false, 'shrub'],
  ]);

  // 墙顶走线穿过门牌上方的净带，在横梁两侧和两座梯口断开。
  furnishCorridorAudio(kit, roomWallZ, [{
    y: 3.0,
    spans: [[c.rooms.deyu.minX + 0.04, -33.75], [-33.45, -27.95], [-27.65, -27.04],
      [-23.36, -22.75], [-22.45, -9.95], [-9.65, 2.85], [3.15, 3.76],
      [7.44, 8.05], [8.35, c.corridor1F.maxX - 0.04]],
    speakers: [-36.98, -28.35, -18.85, -10.16, 2.62, 8.56],
  }]);
  for (const x of [-1.76, 0.32, 2.34, 3.59, 7.70, 9.77, 11.44]) {
    frame(iron, x, 3.045, roomWallZ - 0.067, 0.04, 0.15, 0.085);
  }

  // 图书馆末扇窗到东梯洞口之间的实墙，黄底双栏配红框。
  const drawNotice = (ctx, w, h, text) => {
    ctx.fillStyle = '#ffe69a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b43127';
    ctx.fillRect(0, 0, w, 58);
    text('校园公示栏', w / 2, 30, 38, '#fff5d3');
    for (const [i, title] of ['校园安全', '文明校园'].entries()) {
      const u = 24 + i * 304;
      text(title, u + 144, 109, 36, '#9a3021');
      ctx.fillStyle = '#88644a';
      for (let j = 0; j < 9; j++) ctx.fillRect(u + 23, 158 + 27 * j, j % 4 === 3 ? 158 : 239, 6);
      const x = u + (i ? 155 : 10), y = i ? 145 : 262;
      ctx.fillStyle = '#fff8d0';
      ctx.fillRect(x, y, 120, 113);
      ctx.fillStyle = i ? '#578879' : '#38677b';
      ctx.fillRect(x + 8, y + 8, 104, 97);
      text(i ? '✓' : '!', x + 60, y + 58, 74, '#fff8d0');
    }
  };

  // 西梯西侧、东梯东侧分别留出连续实墙，箱、桶避开门窗和梯口。
  const fire = gatewaySign(256, 320, (ctx, w, h, text) => {
    ctx.fillStyle = '#ad2828';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffebd3';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    text('消火栓', 128, 58, 48, '#fff8e7');
    text('119', 128, 266, 43, '#fff8e7');
    for (const r of [36, 47, 58]) {
      ctx.beginPath();
      ctx.arc(128, 160, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  });
  const waste = gatewaySign(384, 320, (ctx, w, h, text) => {
    for (const i of [0, 1]) {
      ctx.fillStyle = i ? '#36886c' : '#317dae';
      ctx.fillRect(i * 192, 0, 192, h);
      const u = 96 + i * 192;
      ctx.fillStyle = '#1e323c';
      ctx.fillRect(u - 68, 20, 136, 56);
      text(i ? '♧' : '♻', u, 160, 80, '#fffdf6');
      text(i ? '厨余垃圾' : '可回收物', u, 253, 33, '#fffdf6');
    }
  });
  for (const x of [-28.19, 7.74]) {
    box(0xc5362c, x, 1.26, roomWallZ - 0.125, 0.60, 0.80, 0.19);
    face('Hydrant', fire, x, 1.26, roomWallZ - 0.247, 0.54, 0.73, north);
    frame(steel, x - 0.219, 1.26, roomWallZ - 0.278, 0.028, 0.125, 0.06);
    block(x, roomWallZ - 0.165, 0.6, 0.29);
    const bx = x + 0.68;
    box(iron, bx, 0.365, roomWallZ - 0.24, 0.64, 0.73, 0.40);
    frame(steel, bx, 0.755, roomWallZ - 0.24, 0.68, 0.05, 0.44);
    face('SortingBins', waste, bx, 0.385, roomWallZ - 0.465, 0.60, 0.60, north);
    block(bx, roomWallZ - 0.25, 0.68, 0.46);
  }

  // 门洞西侧 1.4m 实墙：艺术团竖幅、舞者剪影与上照灯檐。
  const drawPoster = (ctx, w, h, text) => {
    ctx.fillStyle = '#fff0d7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5bd96';
    ctx.beginPath();
    ctx.arc(180, 325, 148, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#af424b';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(72, 120);
    ctx.bezierCurveTo(192, 190, 94, 299, 305, 248);
    ctx.moveTo(146, 230);
    ctx.bezierCurveTo(146, 365, 220, 357, 145, 526);
    ctx.moveTo(166, 364);
    ctx.quadraticCurveTo(245, 375, 312, 439);
    ctx.stroke();
    ctx.fillStyle = '#933144';
    ctx.beginPath();
    ctx.arc(176, 196, 23, 0, 2 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(153, 288);
    ctx.quadraticCurveTo(200, 339, 284, 340);
    ctx.quadraticCurveTo(163, 410, 60, 359);
    ctx.closePath();
    ctx.fill();
    text('校园艺术团', 180, 67, 51, '#813144');
    text('·', 180, 565, 50, '#bb724a');
    text('舞蹈排练室', 180, 631, 54, '#813144');
  };
  // 竖牌横绘在公示栏下方的图集空位，文字只作校园主题示意。
  const signs = gatewaySign(1024, 720, (ctx, w, h, text) => {
    drawPoster(ctx, 360, h, text);
    ctx.save();
    ctx.translate(376, 0);
    drawNotice(ctx, 640, 440, text);
    ctx.translate(0, 704);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#a32626';
    ctx.fillRect(0, 0, 248, 640);
    ctx.strokeStyle = '#f0c473';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 220, 612);
    Array.from('文明校园').forEach((ch, i) => text(ch, 124, 104 + i * 144, 108, '#ffedb3'));
    ctx.restore();
  });
  const poster = plaque('DancePoster', signs, -21.9, 1.41, roomWallZ - 0.07, 0.82, 1.60, north, gold);
  const notice = plaque('LoggiaNotice', signs, 2.97, 1.56, roomWallZ - 0.07, 0.95, 0.71, north, 0xb52b25);
  const badge = plaque('LoggiaBadge', signs, 3.61, 1.56, roomWallZ - 0.07, 0.244, 0.75, north, 0x8f3929);
  const badgeUv = badge.geometry.attributes.uv;
  for (let i = 0; i < badgeUv.count; i++) {
    badgeUv.setXY(i, (377 + (1 - badgeUv.getY(i)) * 638) / 1024, (17 + badgeUv.getX(i) * 246) / 720);
  }
  for (const [mesh, left, w, h] of [[poster, 0, 360, 720], [notice, 376, 640, 440]]) {
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (left + 1 + uv.getX(i) * (w - 2)) / 1024, 1 - (1 + (1 - uv.getY(i)) * (h - 2)) / 720);
    }
  }
  frame(walnut, -21.9, 2.42, roomWallZ - 0.155, 0.75, 0.08, 0.31);
  bulb(0xffe6ab, -21.9, 2.331, roomWallZ - 0.195, 0.63, 0.098, 0.18);
}

// 镜面用哑光渐变模拟高窗散射，不使用环境贴图。
function mirrorPanels({ batch, gatewaySign }, name) {
  const mat = gatewaySign(256, 256, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#b2cbd1');
    sky.addColorStop(0.44, '#e0eeee');
    sky.addColorStop(0.68, '#b3c9cb');
    sky.addColorStop(1, '#c6cfca');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.transform(1, 0, -0.42, 1, 0, 0);
    ctx.fillRect(128, 0, 44, h);
    ctx.fillRect(186, 0, 10, h);
  });
  mat.name = 'Complex_' + name;
  mat.roughness = 0.62;
  mat.metalness = 0.28;
  return batch(name, new THREE.BoxGeometry(), mat);
}

function furnishStudio(kit) {
  const { root, box, frame, pipe, drum, block, gatewaySign } = kit;
  // 错缝枫木纹理直接画在板上，板底开口，避免与旧地砖产生反向共面。
  const mapleFloor = gatewaySign(1024, 1280, (ctx, w, h) => {
    ctx.fillStyle = '#c99662';
    ctx.fillRect(0, 0, w, h);
    const tints = ['#edcb96', '#e7c38e', '#f0cf9d', '#eac793', '#efd09f'];
    for (let col = 0; col < 48; col++) {
      const x = col * w / 48;
      for (let row = -1; row < 6; row++) {
        const z = row * 232 + (col * 89) % 232;
        ctx.fillStyle = tints[(col * 17 + row * 7 + 10) % tints.length];
        ctx.fillRect(x, z, w / 48 - 0.95, 230.8);
        ctx.fillStyle = '#ab75351f';
        for (let j = 0; j < 4; j++) ctx.fillRect(x + 3 + j * 4, z + (j * 39 + col) % 84, 1, 108);
      }
    }
  });
  const boards = new THREE.BoxGeometry(12.5, deck, 10.63);
  boards.setIndex(Array.from(boards.index.array).filter(i => boards.attributes.normal.getY(i) >= 0));
  boards.clearGroups();
  const floor = new THREE.Mesh(boards, mapleFloor);
  floor.name = 'Complex_DanceFloor';
  floor.position.set(-16.2, deck / 2, 7.565);
  floor.receiveShadow = true;
  root.add(floor);

  const mirror = mirrorPanels(kit, 'DanceMirrors');
  for (let i = 0; i < 4; i++) {
    mirror(0xffffff, -22.42, deck + 1.145, 4.675 + 2.15 * i, 0.036, 2.15, 2.12);
  }
  for (let i = 0; i <= 4; i++) frame(steel, -22.42, deck + 1.145, 3.6 + 2.15 * i, 0.056, 2.15, 0.03);
  for (const y of [0.055, 2.235]) frame(steel, -22.42, deck + y, 7.90, 0.056, 0.03, 8.63);
  for (const y of [0.85, 1.08]) {
    drum(oak, -22.06, deck + y, 7.9, 0.026, 8.64, 0.026, alongZ);
    for (const z of [3.6, 5.75, 7.9, 10.05, 12.2]) {
      pipe(steel, -22.227, deck + y - 0.072, z, 0.014, 0.33, 0.014, alongX);
      pipe(iron, -22.06, deck + y - 0.048, z, 0.015, 0.044, 0.015);
    }
  }
  block(-22.25, 7.90, 0.50, 8.64);

  // 设备靠东，音箱面向练习区。桌面上是带推子和旋钮的便携调音台。
  for (const z of [3.88, 6.42]) {
    box(ink, -10.31, deck + 0.59, z, 0.52, 1.08, 0.50);
    box(iron, -10.31, deck + 0.025, z, 0.59, 0.05, 0.54);
    for (const [y, r] of [[0.41, 0.202], [0.86, 0.117]]) {
      pipe(iron, -10.59, deck + y, z, r, 0.04, r, alongX);
      drum(0x15202a, -10.624, deck + y, z, r * 0.83, 0.028, r * 0.83, alongX);
      drum(0x495662, -10.65, deck + y, z, r * 0.34, 0.024, r * 0.34, alongX);
    }
    block(-10.34, z, 0.66, 0.56);
  }
  table(kit, -10.40, 5.15, 0.74, 1.52, 0.77, deck);
  box(ink, -10.42, deck + 0.82, 5.15, 0.50, 0.10, 0.96);
  for (let i = 0; i < 8; i++) {
    const z = 4.80 + 0.10 * i;
    box(steel, -10.52 + 0.034 * (i % 4), deck + 0.885, z, 0.036, 0.03, 0.063);
    drum(i < 6 ? teal : 0xd45542, -10.30, deck + 0.89, z, 0.024, 0.04, 0.024);
  }
  const mats = [0x619d9d, 0x9994c4, 0xcb8077, 0xeec487];
  for (const dz of [-0.81, 0.81]) {
    for (const dx of [-0.33, 0.33]) frame(iron, -10.4 + dx, deck + 0.685, 8.38 + dz, 0.04, 1.37, 0.04);
  }
  for (let tier = 0; tier < 3; tier++) {
    const y = deck + 0.12 + tier * 0.46;
    frame(steel, -10.4, y, 8.38, 0.68, 0.04, 1.58);
    for (let i = 0; i < 4; i++) {
      box(mats[(tier + i) % 4], -10.4, y + 0.062 + i * 0.084, 8.38, 0.61, 0.084, 1.46);
    }
  }
  block(-10.4, 8.38, 0.70, 1.66);
  // 斜腿在竖直方向的投影包含管材自身厚度，端点分别贴木地板和座板下皮。
  const tiltAngle = 0.67, seatBottom = 0.435;
  const legLength = (seatBottom - 0.032 * Math.sin(tiltAngle)) / Math.cos(tiltAngle);
  for (const z of [10.50, 11.58]) {
    box(teal, -10.44, deck + 0.46, z, 0.45, 0.05, 0.45);
    box(teal, -10.195, deck + 0.79, z, 0.046, 0.20, 0.45);
    for (const side of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        frame(steel, -10.44, deck + seatBottom / 2, z + side * (0.18 + tilt * 0.021), 0.032, legLength, 0.032,
          [0, 0, tilt * tiltAngle]);
      }
      frame(iron, -10.199, deck + 0.56, z + side * 0.18, 0.032, 0.26, 0.032);
    }
    block(-10.42, z, 0.53, 0.46);
  }
}

function table({ box, frame, block }, x, z, w, d, height, base = 0) {
  box(maple, x, base + height - 0.034, z, w, 0.068, d);
  const leg = height - 0.068;
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      frame(iron, x + dx * (w / 2 - 0.08), base + leg / 2, z + dz * (d / 2 - 0.08), 0.057, leg, 0.057);
    }
  }
  block(x, z, w, d);
}

// 椅背所在一侧由 dir 指定，椅子和桌子分开登记，保留端头绕行空间。
function chair({ box, frame, block }, x, z, dir, color = oak) {
  box(color, x, 0.446, z, 0.45, 0.052, 0.44);
  box(color, x, 0.79, z + dir * 0.195, 0.44, 0.21, 0.05);
  for (const dx of [-0.175, 0.175]) {
    for (const dz of [-0.173, 0.173]) frame(iron, x + dx, 0.21, z + dz, 0.036, 0.42, 0.036);
    frame(iron, x + dx, 0.5785, z + dir * 0.195, 0.036, 0.213, 0.036);
  }
  block(x, z, 0.45, 0.44);
}

function monitor({ box, frame }, x, top, z, dir) {
  frame(iron, x, top + 0.014, z, 0.31, 0.028, 0.19);
  frame(steel, x, top + 0.081, z, 0.056, 0.106, 0.05);
  box(ink, x, top + 0.326, z, 0.62, 0.384, 0.062);
  box(0x598897, x, top + 0.326, z + dir * 0.046, 0.56, 0.324, 0.03);
  box(iron, x, top + 0.013, z + dir * 0.215, 0.40, 0.026, 0.127);
}

function furnishLibrary(kit) {
  const { batch, box, frame, pipe, bulb, block, plaque, lettering, gatewaySign } = kit;
  // 借阅台两翼在 Z=4.16 对接，东端至左门扇空出 0.914m，访客从中轴靠近。
  for (const [x, z, w, d] of [[-6.58, 3.88, 2.4, 0.56], [-7.50, 4.68, 0.56, 1.04]]) {
    box(walnut, x, 0.055, z, w - 0.12, 0.11, d - 0.12);
    box(oak, x, 0.48, z, w - 0.05, 0.74, d - 0.05);
    box(birch, x, 0.89, z, w, 0.08, d);
    block(x, z, w, d);
  }
  monitor(kit, -6.56, 0.93, 3.84, 1);
  chair(kit, -6.56, 4.66, 1, teal);
  box(iron, -5.95, 0.956, 3.96, 0.17, 0.052, 0.19);
  pipe(iron, -5.95, 1.047, 3.96, 0.026, 0.13, 0.026);
  box(ink, -5.95, 1.154, 3.96, 0.13, 0.084, 0.155);
  box(0xf05341, -5.87, 1.154, 3.96, 0.03, 0.032, 0.113);
  plaque('LibraryDesk', lettering('图书借阅处', '#175c58', '#fff0bf', 78, 448), -5.51, 1.025, 3.88,
    0.48, 0.19, east, gold);

  // 层板相距 45cm。书背的烫金线与索书号直接印在纹理上，每本只需一个实例。
  const spine = gatewaySign(48, 192, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a89377';
    for (const y of [13, 20, 169]) ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = '#d5c9b2';
    ctx.fillRect(9, 132, 30, 26);
    ctx.fillStyle = '#877768';
    for (const y of [137, 144, 151]) ctx.fillRect(14, y, 20, 3);
  });
  const book = batch('LibraryBooks', new THREE.BoxGeometry(), spine);
  const colors = [0x587b93, 0xdd765d, 0x619b88, 0xd3b05c, 0x405c70, 0xb76868,
    0x65a5ac, 0xb294b4, 0xeee0bb, 0x70886c, 0xe3975d, 0x8aabc5];
  for (const x of [-7.34, -3.40, 0.54]) {
    for (const z of [6.20, 8.58]) {
      const width = 2.34, pitch = (width - 0.10) / 36;
      box(walnut, x, 0.06, z, width - 0.12, 0.12, 0.49);
      for (const dx of [-1.145, 1.145]) box(oak, x + dx, 1.02, z, 0.05, 1.80, 0.60);
      for (let row = 0; row < 4; row++) {
        const y = 0.12 + row * 0.45;
        box(maple, x, y + 0.023, z, width - 0.10, 0.046, 0.60);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 36; i++) {
            const k = i * 17 + row * 13 + side * 3 + 8;
            const height = 0.258 + (k % 9) * 0.015;
            const depth = 0.204 + (k % 4) * 0.014;
            book(colors[(k + Math.floor(i / 4)) % colors.length], x + (i - 17.5) * pitch,
              y + 0.046 + height / 2, z + side * (0.026 + depth / 2), pitch - 0.004, height, depth);
          }
        }
      }
      box(oak, x, 1.95, z, width + 0.04, 0.06, 0.64);
      block(x, z, width + 0.04, 0.64);
    }

    table(kit, x, 11.39, 2.62, 0.94, 0.76);
    for (const dx of [-0.73, 0.73]) {
      for (const dir of [-1, 1]) chair(kit, x + dx, 11.39 + dir * 0.77, dir);
      frame(iron, x + dx, 0.778, 11.39, 0.22, 0.036, 0.15);
      pipe(gold, x + dx, 0.944, 11.39, 0.016, 0.296, 0.016);
      frame(teal, x + dx, 1.127, 11.39, 0.37, 0.07, 0.18);
      for (const sign of [-1, 1]) {
        bulb(0xffecc5, x + dx, 1.076, 11.39 + sign * 0.052, 0.33, 0.032, 0.064);
      }
    }
    // 摊开的双页读本，避开台灯底座。
    for (const side of [-1, 1]) {
      box(enamel, x + side * 0.097, 0.773, 11.16, 0.19, 0.026, 0.27);
    }
  }
  const scroll = gatewaySign(1280, 208, (ctx, w, h) => {
    ctx.fillStyle = '#f3e6c6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ae8050';
    ctx.lineWidth = 5;
    ctx.strokeRect(13, 13, w - 26, h - 26);
    ctx.font = 'bold 90px KaiTi, STKaiti, serif';
    ctx.fillStyle = '#353d39';
    ctx.fillText('书香校园 · 腹有诗书气自华', 606, 105, 1100);
    ctx.fillStyle = '#ba4034';
    ctx.fillRect(1182, 113, 47, 47);
  });
  plaque('LibraryScroll', scroll, 2.84, 2.42, 7.52, 4.60, 0.76, west);
}

// 两间办公室共用带抽屉、文件立架和搪瓷杯的工位。
function workstation(kit, x, z) {
  const { box, frame, drum, pipe } = kit;
  table(kit, x, z, 1.65, 0.81, 0.76);
  chair(kit, x, z + 0.77, 1, navy);
  monitor(kit, x, 0.76, z - 0.08, 1);
  box(oak, x - 0.52, 0.41, z, 0.36, 0.56, 0.55);
  for (const h of [0.23, 0.41, 0.59]) frame(steel, x - 0.52, h, z + 0.30, 0.16, 0.028, 0.05);
  box(iron, x + 0.54, 0.78, z - 0.12, 0.35, 0.04, 0.33);
  for (let i = 0; i <= 4; i++) {
    const u = x + 0.38 + i * 0.08;
    frame(steel, u, 0.90, z - 0.12, 0.012, 0.20, 0.31);
    if (i < 4) box([teal, navy, gold, 0x9b5d4b][i], u + 0.04, 0.955, z - 0.11, 0.055, 0.31, 0.235);
  }
  const cupX = x - 0.55, cupZ = z + 0.19;
  drum(enamel, cupX, 0.835, cupZ, 0.057, 0.15, 0.057);
  pipe(teal, cupX, 0.927, cupZ, 0.059, 0.034, 0.059);
  frame(teal, cupX - 0.073, 0.836, cupZ, 0.036, 0.078, 0.031);
}

function furnishOffices(kit) {
  const { box, frame, block, plaque, lettering, gatewaySign } = kit;
  for (const x of [-37.85, -35.15]) workstation(kit, x, 10.31);
  for (const z of [5.63, 8.26, 10.89]) workstation(kit, -32.18, z);
  // 德育档案柜开口向东，隔板内插分色档案盒和标签签条。
  for (const z of [5.98, 8.10]) {
    block(-39.00, z, 0.48, 1.86);
    box(walnut, -39.22, 1.02, z, 0.04, 2.04, 1.86);
    for (const dz of [-0.90, 0.90]) box(oak, -38.98, 1.02, z + dz, 0.44, 2.04, 0.06);
    for (let i = 0; i <= 4; i++) {
      const y = 0.075 + i * 0.48;
      box(maple, -38.98, y, z, 0.44, 0.05, 1.74);
      if (i === 4) break;
      for (let j = 0; j < 14; j++) {
        const u = z + (j - 6.5) * 0.122;
        box([navy, teal, 0x98784e][(i + Math.floor(j / 5)) % 3], -39, y + 0.209, u, 0.32, 0.368, 0.106);
        box(enamel, -38.827, y + 0.25, u, 0.026, 0.15, 0.068);
      }
    }
  }

  // 双人接待椅与矮桌面向室内；东墙展板在椅背以上。
  box(walnut, -34.14, 0.21, 6.7, 0.58, 0.42, 1.85);
  for (const dz of [-0.45, 0.45]) {
    box(0x67948c, -34.19, 0.48, 6.7 + dz, 0.54, 0.12, 0.88);
    box(0x52817e, -33.851, 0.69, 6.7 + dz, 0.138, 0.54, 0.88);
  }
  for (const dz of [-0.958, 0.958]) box(oak, -34.14, 0.35, 6.7 + dz, 0.60, 0.70, 0.066);
  block(-34.12, 6.70, 0.68, 1.99);
  table(kit, -35.15, 6.70, 0.56, 1.18, 0.45);
  box(teal, -35.13, 0.47, 6.48, 0.27, 0.04, 0.36);
  box(birch, -35.12, 0.506, 6.49, 0.26, 0.032, 0.35);
  plaque('DeyuMotto', lettering('立德树人 · 德育为先', '#a3282e', '#ffdf84', 94),
    -33.76, 1.87, 6.7, 3.20, 0.63, west, gold);
  // 南侧高窗下沿为相对高度 1.75m，旗杆和流苏均收在窗台以下。
  ['师德馨香', '春风化雨', '育人为本'].forEach((label, i) => {
    const x = -37.66 + i * 1.16;
    const banner = gatewaySign(256, 416, (ctx, w, h, text) => {
      ctx.fillStyle = '#ab1e27';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd372';
      ctx.lineWidth = 6;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      [...label].forEach((ch, k) => text(ch, 128, 76 + 88 * k, 73, '#ffde86'));
    });
    plaque('Honor_' + label, banner, x, 1.052, 12.925, 0.72, 1.126, north, gold);
    frame(gold, x, 1.64, 12.925, 0.83, 0.05, 0.055);
    for (let j = -8; j <= 8; j++) {
      const h = 0.07 + (8 - Math.abs(j)) * 0.014;
      box(gold, x + 0.04 * j, 0.489 - h / 2, 12.925, 0.032, h, 0.03);
    }
  });

  const schedule = gatewaySign(896, 398, (ctx, w, h, text) => {
    ctx.fillStyle = '#f5f7ec';
    ctx.fillRect(0, 0, w, h);
    text('体育教研组工作安排', w / 2, 53, 52, '#214d57');
    for (let i = 0; i < 5; i++) {
      const u = 112 + 168 * i;
      ctx.strokeStyle = '#84aca8';
      ctx.lineWidth = 3;
      ctx.strokeRect(u - 84, 108, 168, 256);
      text('周' + '一二三四五'[i], u, 146, 34, '#285662');
      text(['早操', '体测', '教研', '田径', '校队'][i], u, 227, 33, '#437994');
      text(['巡场', '跳绳', '备课', '接力', '训练'][i], u, 306, 33, '#ad5443');
    }
  });
  plaque('PESchedule', schedule, -33.44, 1.61, 6.11, 2.76, 1.21, east, steel);
  plaque('PEBanner', lettering('阳光体育 · 强健体魄', '#b92224', '#ffe384', 94),
    -33.44, 2.49, 9.81, 4.14, 0.62, east, gold);
  // 东墙双开铁柜。
  box(0x9fadb0, -28.25, 1.01, 4.34, 0.56, 2.02, 1.62);
  for (const dz of [-0.39, 0.39]) {
    frame(0xd3dddd, -28.55, 1.03, 4.34 + dz, 0.04, 1.90, 0.76);
    frame(iron, -28.60, 1.03, 4.34 + dz * 0.28, 0.06, 0.24, 0.032);
  }
  block(-28.31, 4.34, 0.69, 1.62);
  sportsEquipment(kit);
}

function sportsEquipment({ batch, frame, block, drum, gatewaySign }) {
  const geo = new THREE.SphereGeometry(1, 28, 18);
  const x = -28.38, z = 7.58;
  for (const dx of [-0.25, 0.25]) {
    for (const dz of [-1.25, 1.25]) frame(iron, x + dx, 0.805, z + dz, 0.045, 1.61, 0.045);
  }
  for (let row = 0; row < 3; row++) {
    const y = 0.215 + 0.55 * row;
    frame(steel, x, y, z, 0.50, 0.04, 2.455);
    for (const dx of [-0.25, 0.25]) frame(iron, x + dx, y + 0.112, z, 0.031, 0.035, 2.455);
    const mat = gatewaySign(384, 192, (ctx, w, h) => {
      ctx.fillStyle = ['#df742f', '#faf9ed', '#ffdf83'][row];
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = row === 0 ? '#552e22' : '#fffbed';
      ctx.lineWidth = row === 0 ? 5 : 8;
      if (row === 1) {
        ctx.fillStyle = '#24323c';
        for (let band = 0; band < 3; band++) {
          const cy = 36 + band * 60;
          for (let i = 0; i < 4; i++) {
            const cx = (band === 1 ? 24 : 72) + i * 96;
            ctx.beginPath();
            for (let k = 0; k < 5; k++) {
              const a = 2 * Math.PI * k / 5;
              ctx.lineTo(cx + Math.sin(a) * 22, cy + Math.cos(a) * 19);
            }
            ctx.closePath();
            ctx.fill();
          }
        }
      } else {
        for (let u = 0; u < w; u += 96) {
          ctx.beginPath();
          ctx.moveTo(u, 0);
          ctx.bezierCurveTo(u + 75, 50, u + 75, 142, u, h);
          ctx.stroke();
          if (!row) ctx.fillRect(u, 0, 5, h);
        }
        if (!row) ctx.fillRect(0, h / 2 - 2, w, 4);
      }
    });
    const ball = batch(['Basketballs', 'Footballs', 'Volleyballs'][row], geo, mat);
    const r = [0.122, 0.111, 0.106][row];
    for (let j = 0; j < 8; j++) {
      ball(0xffffff, x, y + 0.02 + r, z + (j - 3.5) * 0.30, r, r, r, [0, j * 0.87, j * 0.23]);
    }
  }
  block(x, z, 0.55, 2.55);
  // 网格筐与带盖球拍筒。
  frame(iron, x, 0.043, 10.42, 0.66, 0.086, 1.36);
  for (const dx of [-0.312, 0.312]) {
    for (let i = -5; i <= 5; i++) frame(steel, x + dx, 0.375, 10.42 + 0.127 * i, 0.018, 0.578, 0.018);
    frame(iron, x + dx, 0.683, 10.42, 0.034, 0.038, 1.32);
  }
  for (const dz of [-0.64, 0.64]) {
    for (let i = -2; i <= 2; i++) frame(steel, x + i * 0.116, 0.375, 10.42 + dz, 0.018, 0.578, 0.018);
    frame(iron, x, 0.683, 10.42 + dz, 0.59, 0.038, 0.033);
  }
  for (const dx of [-0.13, 0.13]) {
    for (let j = -2; j <= 2; j++) {
      const h = 0.75 + 0.08 * (j % 2), u = 10.42 + j * 0.24;
      drum(j % 2 ? teal : navy, x + dx, 0.086 + h / 2, u, 0.086, h, 0.086);
      drum(enamel, x + dx, 0.11 + h, u, 0.094, 0.048, 0.094);
    }
  }
  block(x, 10.42, 0.66, 1.36);
}

// 内凹瓷盆以同一条截面旋转成形；盆沿、内壁、排水口共用一套尺寸。
export function furnishRestrooms(kit, mensPlaqueZ = 1.93) {
  const { batch, box, frame, pipe, oval, block, plaque, gatewaySign } = kit;
  const mirror = mirrorPanels(kit, 'RestroomMirrors');
  const profile = [[0, 0.022], [0.18, 0.022], [0.53, 0.036], [0.77, 0.088], [0.85, 0.119],
    [0.97, 0.119], [1, 0.099], [0.91, 0.055], [0.70, 0], [0, 0]];
  const porcelain = batch('PorcelainBasins', new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 28));
  // 两组洗手台均靠西墙，u 沿 Z 排列，v 从墙内皮向东量。
  function vanity(axis, mid, length, depth, count) {
    const slab = (part, color, u, y, v, w, h, d) => {
      part(color, axis + v, y, u, d, h, w);
    };
    slab(box, 0xc4cccb, mid, 0.785, 0.035 + depth / 2, length, 0.10, depth);
    slab(box, 0x9fafaf, mid, 0.64, 0.035 + depth - 0.04, length, 0.19, 0.08);
    for (const sign of [-1, 1]) {
      slab(box, 0xb5c1c2, mid + sign * (length / 2 - 0.10), 0.3675, 0.035 + (depth - 0.08) / 2,
        0.084, 0.735, depth - 0.08);
    }
    const mh = 1.02, mw = length - 0.16;
    slab(mirror, 0xffffff, mid, 1.15 + mh / 2, 0.080, mw, mh, 0.032);
    for (const sign of [-1, 1]) {
      slab(frame, steel, mid + sign * (mw / 2 + 0.016), 1.15 + mh / 2, 0.08, 0.032, mh, 0.048);
      slab(frame, steel, mid, 1.15 + mh / 2 + sign * (mh / 2 + 0.016), 0.08, mw + 0.064, 0.032, 0.048);
    }
    for (let i = 0; i < count; i++) {
      const u = mid + length * ((i + 0.5) / count - 0.5);
      const v = 0.035 + depth * 0.62;
      slab(porcelain, enamel, u, 0.835, v, 0.33, 1, depth * 0.317);
      slab(pipe, steel, u, 0.863, v, 0.027, 0.012, 0.027);
      const back = 0.035 + depth * 0.17;
      slab(pipe, steel, u, 0.961, back, 0.024, 0.252, 0.024);
      const reach = v - back;
      pipe(steel, axis + back + reach / 2, 1.065, u, 0.022, reach, 0.022, alongX);
      slab(pipe, steel, u, 1.026, v, 0.019, 0.055, 0.019);
    }
    block(axis + 0.035 + depth / 2, mid, depth, length);
  }
  vanity(c.rooms.mensRestroom.minX + c.wallDepth / 2, 7.10, 2.36, 0.67, 2);
  vanity(c.womensRestroom.minX + c.wallDepth, 3.04, 2.64, 0.58, 3);

  // 三套壁挂洁具靠共墙的男厕一侧，北端避让入口折墙。
  for (let i = 0; i < 3; i++) {
    const z = 6.40 + 1.15 * i;
    box(enamel, 11.68, 0.805, z, 0.16, 0.87, 0.43);
    oval(enamel, 11.48, 0.474, z, 0.24, 0.167, 0.226);
    oval(0xc2d8db, 11.43, 0.61, z, 0.147, 0.043, 0.16);
    pipe(steel, 11.67, 1.327, z, 0.023, 0.174, 0.023);
    frame(steel, 11.65, 1.475, z, 0.13, 0.122, 0.14);
    if (i < 2) box(0xc1dcdd, 11.39, 0.98, z + 0.575, 0.73, 1.36, 0.048);
  }
  block(11.40, 7.55, 0.76, 3.45);

  // 沿墙坐标 u、进深坐标 v 同时用于实物和碰撞。东墙隔间朝西开门。
  function stalls(side, start, end, front, back, count) {
    const part = (draw, color, u, y, v, w, h, d) => {
      if (side) draw(color, v, y, u, d, h, w);
      else draw(color, u, y, v, w, h, d);
    };
    const pitch = (end - start - 0.054) / count;
    const depth = back - front;
    for (let i = 0; i <= count; i++) {
      const u = start + 0.027 + i * pitch;
      part(box, 0xb5cbcf, u, 1.04, front + depth / 2, 0.054, 1.82, depth);
      for (const v of [front + 0.10, back - 0.10]) part(pipe, steel, u, 0.065, v, 0.022, 0.13, 0.022);
      if (i === count) break;
      const mid = u + pitch / 2;
      const jamb = (pitch - 0.054 - 0.84) / 2;
      for (const sign of [-1, 1]) {
        part(box, 0xb5cbcf, mid + sign * (0.42 + jamb / 2), 1.04, front + 0.034, jamb, 1.82, 0.068);
      }
      part(box, 0xd2e3e5, mid, 1.04, front + 0.024, 0.80, 1.74, 0.048);
      if (side) pipe(steel, front - 0.04, 1.05, mid + 0.318, 0.056, 0.08, 0.056, alongX);
      else pipe(steel, mid + 0.318, 1.05, front - 0.04, 0.056, 0.08, 0.056, alongZ);
      const v = front + depth * 0.56;
      part(box, 0xc4c8c9, mid, 0.047, v, 0.72, 0.094, 0.78);
      part(oval, enamel, mid, 0.105, v, 0.22, 0.031, 0.316);
      part(oval, 0xa5bec2, mid, 0.133, v, 0.116, 0.017, 0.237);
      for (const du of [-0.268, 0.268]) part(box, enamel, mid + du, 0.112, v, 0.145, 0.036, 0.48);
    }
    const center = (start + end) / 2, midDepth = (front + back - 0.08) / 2;
    part(frame, steel, center, 1.98, front + 0.04, end - start, 0.06, 0.08);
    if (side) block(midDepth, center, depth + 0.08, end - start);
    else block(center, midDepth, end - start, depth + 0.08);
  }
  stalls(false, 8.39, 11.70, 10.52, 12.94, 3);
  // 门锁最西到 X=13.90，洗手台外沿 X=12.595，最窄处净宽 1.305m。
  stalls(true, 4.12, 9.15, 13.98, 15.28, 4);

  // 原有门头字牌保留，图标牌分别装在两个入口的实墙门垛上。
  for (const female of [false, true]) {
    const title = female ? '女卫生间' : '男卫生间';
    const wc = gatewaySign(288, 352, (ctx, w, h, text) => {
      ctx.fillStyle = female ? '#cb637f' : '#3278a9';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fffdf6';
      ctx.beginPath();
      ctx.arc(144, 57, 30, 0, 2 * Math.PI);
      ctx.fill();
      if (female) {
        ctx.beginPath();
        ctx.moveTo(119, 99);
        ctx.lineTo(169, 99);
        ctx.lineTo(207, 214);
        ctx.lineTo(81, 214);
        ctx.fill();
      } else {
        ctx.fillRect(86, 99, 116, 82);
        ctx.fillRect(105, 177, 78, 30);
      }
      for (const u of [105, 148]) ctx.fillRect(u, 203, 35, 56);
      text(title, 144, 305, 52, '#fffdf6');
    });
    if (female) {
      plaque(title, wc, 11.73, 1.63, 0.79, 0.55, 0.67, west, enamel);
    } else {
      plaque(title, wc, 10.60, 1.63, mensPlaqueZ, 0.55, 0.67, north, enamel);
    }
  }
}
