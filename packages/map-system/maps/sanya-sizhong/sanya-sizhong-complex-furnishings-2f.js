import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX as c } from './sanya-sizhong-complex.js';
import { furnishRestrooms } from './sanya-sizhong-complex-furnishings.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

const north = Math.PI, east = Math.PI / 2, west = -east;
const alongX = [0, 0, east], alongZ = [east, 0, 0];
const ink = 0x202c34, iron = 0x344851, steel = 0xb4c3cb, pine = 0x225649;
const oak = 0xe6b97f, honey = 0xc18a52, ivory = 0xf6f5e9, teal = 0x287c7d;
const cabinet = 0xd3dddc, slate = 0x343c41, yellow = 0xffc322, red = 0xcb3832;
const covers = [0x49869b, 0xe59572, 0x508b76, 0xe6ba60, 0x8274a0, 0x59709a];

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
    let left = pad, top = pad, row = 0;
    const vertices = [], normals = [], uvs = [], indices = [];
    for (const tile of tiles.sort((a, b) => b.h - a.h)) {
      if (left + tile.w + pad > width) {
        left = pad;
        top += row + 2 * pad;
        row = 0;
      }
      tile.u = left;
      tile.v = top;
      left += tile.w + 2 * pad;
      row = Math.max(row, tile.h);
    }
    const height = top + row + pad;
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
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.name = 'Complex_Artwork2F';
    root.add(mesh);
  }
  return { artwork, finish };
}

function oakGrain(ctx, w, h) {
  ctx.fillStyle = '#fff9ef';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 54; i++) {
    const x = i * w / 54;
    ctx.strokeStyle = i % 5 ? '#be83442b' : '#b37a383d';
    ctx.lineWidth = i % 3 + 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + i % 6, 80, x - 3, h - 60, x, h);
    ctx.stroke();
  }
}

export function buildComplexSecondFloorFurnishings(interior2F, { addBlock2F, gatewaySign }) {
  const root = new THREE.Group();
  root.name = 'Complex_Furnishings2F';
  root.position.y = c.ceiling1FY;
  interior2F.add(root);
  const material = options => {
    const mat = new THREE.MeshStandardMaterial(options);
    mat.userData._disposableCampusMat = true;
    return mat;
  };
  const paint = material({ roughness: 0.79 });
  const metal = material({ roughness: 0.56, metalness: 0.36 });
  const clear = material({ roughness: 0.68, transparent: true, opacity: 0.29, depthWrite: false });
  const cube = new THREE.BoxGeometry(), round = new THREE.CylinderGeometry(1, 1, 1, 16);
  const batches = [];
  function batch(name, geometry = cube, mat = paint) {
    const parts = [];
    batches.push({ name, geometry, mat, parts });
    return (color, x, y, z, w, h, d, rotation) => {
      parts.push({ color, position: [x, y, z], scale: [w, h, d], rotation });
    };
  }
  const box = batch('Panels'), frame = batch('Steel', cube, metal);
  const pipe = batch('Pipes', round, metal), drum = batch('Cylinders', round);
  const glass = batch('Glass', cube, clear);
  const oval = batch('Ceramics', new THREE.SphereGeometry(1, 16, 10));
  const wood = batch('Oak', cube, gatewaySign(256, 384, oakGrain));
  const block = (x, z, w, d) => addBlock2F(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  const { artwork, finish } = createArtwork(root, gatewaySign);

  // 洁具沿用首层接口，门垛图标沿各自墙面的法线向外偏移。
  function plaque(name, mat, x, y, z, w, h, yaw, rim) {
    box(rim, x, y, z, w, h, 0.044, [0, yaw, 0]);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.042, h - 0.042), mat);
    sign.name = 'Complex_2F_' + name;
    sign.position.set(x + Math.sin(yaw) * 0.046, y, z + Math.cos(yaw) * 0.046);
    sign.rotation.y = yaw;
    root.add(sign);
    block(x, z, yaw === north ? w : 0.10, yaw === north ? 0.10 : w);
  }
  const kit = { batch, box, frame, pipe, drum, glass, oval, wood, block, artwork, plaque, gatewaySign };
  const { class202, class201, class207, chemLab2, chemLab1 } = c.rooms2F;
  const classes = [class202, class201, class207], labs = [chemLab2, chemLab1];
  classes.forEach((room, i) => furnishClassroom(kit, room, i));
  furnishLabs(kit, labs);
  furnishCorridor(kit, classes, labs);
  furnishRestrooms(kit, 2.13);
  finish();

  const tint = new THREE.Color();
  for (const { name, geometry, mat, parts } of batches) {
    const mesh = addInstancedBatch(root, 'Complex_2F_' + name, geometry, mat, parts);
    parts.forEach(({ color }, i) => mesh.setColorAt(i, tint.setHex(color)));
  }
  // 所有落地件与完成面留 4mm 装配缝，图文和支架同时抬起。
  for (const child of root.children) child.position.y += 0.004;
}


// 左右绿板和中央一体机共用排版，按课程绘制板书、图解和重点色。
const lessons = [
  ['数学 · 椭圆', '焦点与长轴', 'a² = b² + c²', 'x²/a² + y²/b² = 1', '|PF₁| + |PF₂| = 2a'],
  ['物理 · 电场', '匀强电场', 'E = U / d', 'F = qE', 'W = qU'],
  ['语文 · 赤壁赋', '苏轼 · 北宋', '清风徐来', '寄蜉蝣于天地', '渺沧海之一粟'],
  ['化学 · 离子反应', '水溶液中的离子', '守恒 · 配平', 'H⁺ + OH⁻ = H₂O', 'NaCl → Na⁺ + Cl⁻'],
];
function lessonArt({ artwork }, subject) {
  const [title, topic, note, main, sub] = lessons[subject];
  const chalk = '#fffbea', mint = '#94ebdc', lemon = '#ffda82';
  return artwork(1000, 244, (ctx, w, h, text) => {
    ctx.fillStyle = '#154c40';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#131c24';
    ctx.fillRect(264, 0, 472, h);
    ctx.fillStyle = '#163447';
    ctx.fillRect(275, 10, 450, 224);
    ctx.fillStyle = '#285369';
    ctx.fillRect(275, 10, 450, 47);
    text(title, 500, 34, 27, chalk);
    text(main, 500, 112, 44, chalk, 410);
    text(sub, 500, 180, 32, mint, 402);
    text('01  /  课堂笔记', 132, 42, 25, lemon);
    ctx.fillStyle = mint;
    ctx.fillRect(31, 66, 201, 3);
    text(topic, 132, 113, 29, chalk, 234);
    text(note, 132, 178, 30, mint, 222);
    ctx.lineWidth = 4;
    ctx.strokeStyle = chalk;
    if (subject === 3) {
      ['H', 'He', 'Li', 'Be', 'B', 'C'].forEach((symbol, i) => {
        const x = 793 + i % 3 * 74, y = 71 + Math.floor(i / 3) * 101;
        ctx.strokeRect(x - 32, y - 43, 64, 86);
        text(String(i + 1), x - 16, y - 24, 19, mint);
        text(symbol, x, y + 11, 32, lemon);
      });
    } else if (subject === 0) {
      ctx.beginPath();
      ctx.ellipse(868, 124, 100, 64, 0, 0, 2 * Math.PI);
      ctx.moveTo(752, 124); ctx.lineTo(987, 124);
      ctx.moveTo(868, 30); ctx.lineTo(868, 211);
      ctx.stroke();
      text('F₁', 792, 149, 24, lemon);
      text('F₂', 944, 149, 24, lemon);
    } else if (subject === 1) {
      for (const x of [773, 966]) ctx.fillRect(x, 33, 6, 178);
      for (const y of [62, 124, 186]) text('⟶', 870, y, 72, lemon, 161);
      text('+', 774, 17, 26, chalk);
      text('−', 966, 17, 26, chalk);
    } else {
      text('明月 · 江水', 868, 50, 28, lemon);
      text('变与不变', 868, 120, 35, chalk);
      text('情  景  理', 868, 193, 30, mint);
    }
  });
}

// X 从西墙内皮量起。低顶教室黑板上口 1.82m，班训上口 2.14m。
function teachingBoard({ box, frame, block }, x, lesson, room, motto) {
  const low = room.inGateway;
  const y = low ? 1.265 : 1.56, h = low ? 1.05 : 1.32, z = 7.99;
  frame(steel, x + 0.06, y, z, 0.07, h + 0.06, 5.20);
  box(pine, x + 0.11, y, z, 0.03, h, 5.12);
  lesson(x + 0.146, y, z, 5.10, h - 0.014, east);
  for (const side of [-1, 1]) {
    frame(ink, x + 0.158, y, z + side * 1.21, 0.038, h + 0.012, 0.028);
    frame(steel, x + 0.143, y, z + side * 2.45, 0.03, 0.21, 0.03);
  }
  const rail = y - h / 2 - 0.052;
  frame(steel, x + 0.116, rail, z, 0.178, 0.04, 5.21);
  for (let i = 0; i < 3; i++) box([ivory, yellow, 0xf49b96][i], x + 0.16, rail + 0.03, z + 0.12 * i, 0.018, 0.02, 0.09);
  block(x + 0.11, z, 0.21, 5.22);
  if (!motto) return;
  const cy = low ? 2.01 : 2.60, ch = low ? 0.26 : 0.42;
  // 门厅高差处，(1) 班西墙在 7.30m 以上向室内多伸半个墙厚。
  const upperX = x + (room === c.rooms2F.class201 ? c.wallDepth / 2 : 0);
  box(0xb62a24, upperX + 0.054, cy, z, 0.046, ch, 4.86);
  motto(upperX + 0.096, cy, z, 4.82, ch - 0.018, east);
}

const themes = [
  ['逐梦青春', '心中有光    脚下有路', '#ffa58d', '追风少年', '向星辰出发'],
  ['奋楫笃行', '勤思善问    笃行致远', '#83e0ea', '书海拾贝', '同舟共济'],
  ['勤学致远', '博学慎思    明辨笃行', '#bfe482', '每日一读', '春华秋实'],
];

function classPaper({ artwork }, room, i) {
  const [theme, , accent, left, right] = themes[i];
  return artwork(1000, 260, (ctx, w, h, text) => {
    ctx.fillStyle = ['#204e4a', '#20465a', '#294e41'][i];
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.lineCap = 'round';
    // 水波、纸飞机与粉笔星芒。
    for (let j = 0; j < 3; j++) {
      ctx.beginPath();
      for (let u = 24; u < w - 22; u += 5) ctx.lineTo(u, 219 + j * 9 + Math.sin(u / 39 + j) * 7);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff0b2';
    ctx.beginPath();
    ctx.moveTo(393, 148); ctx.lineTo(590, 112); ctx.lineTo(533, 191); ctx.lineTo(482, 163);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(482, 163); ctx.lineTo(590, 112); ctx.lineTo(465, 194);
    ctx.closePath(); ctx.fill();
    text(room.label + ' · ' + theme, 500, 65, 49, '#ffdf87', 522);
    [left, right].forEach((title, side) => {
      const u = side ? 843 : 157;
      text(title, u, 64, 32, accent);
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k % 2 ? '#d4ebd4' : '#95bdb2';
        ctx.fillRect(u - 98, 102 + k * 19, 188 - (k * 37 + i * 13) % 68, 5);
      }
      text('✦', side ? 662 : 356, 143, 48, accent);
      text('✧', side ? 621 : 313, 183, 27, '#ffdb85');
    });
  });
}


// 桌斗朝东开口，学生面朝西。走廊用同一套钢架，转 90° 后开口朝北。
function schoolDesk({ wood, box, frame }, x, z, seed, corridor = false) {
  const part = (draw, color, dx, y, dz, w, h, d) => corridor
    ? draw(color, x + dz, y, z - dx, d, h, w)
    : draw(color, x + dx, y, z + dz, w, h, d);
  part(wood, oak, 0, 0.746, 0, 0.41, 0.044, 0.66);
  part(frame, pine, -0.166, 0.643, 0, 0.024, 0.162, 0.53);
  part(frame, 0x3c705d, 0.006, 0.547, 0, 0.37, 0.03, 0.53);
  for (const side of [-1, 1]) {
    const u = side * 0.284;
    part(frame, pine, 0, 0.634, u, 0.36, 0.18, 0.03);
    for (const dx of [-0.154, 0.154]) {
      part(frame, pine, dx, 0.289, u, 0.033, 0.51, 0.032);
      part(box, ink, dx, 0.017, u, 0.046, 0.034, 0.046);
    }
    part(frame, pine, 0, 0.154, u, 0.275, 0.024, 0.026);
  }
  if (corridor) return;
  // 收椅后靠背最东沿为桌心 + 0.375m，椅脚避开两侧桌腿。
  wood(oak, x + 0.182, 0.438, z, 0.336, 0.04, 0.392);
  wood(oak, x + 0.355, 0.742, z, 0.04, 0.153, 0.392);
  for (const dz of [-0.162, 0.162]) {
    for (const dx of [0.05, 0.32]) frame(pine, x + dx, 0.209, z + dz, 0.03, 0.418, 0.03);
    frame(pine, x + 0.324, 0.64, z + dz, 0.022, 0.364, 0.026);
  }
  for (let i = 0; i <= seed % 3; i++) {
    const bx = x - 0.06 + i * 0.012, bz = z + (seed % 2 ? 0.16 : -0.16) - i * 0.009;
    const y = 0.768 + i * 0.029, color = covers[(seed + 2 * i) % covers.length];
    box(ivory, bx, y + 0.011, bz, 0.193, 0.022, 0.247);
    box(color, bx, y + 0.0255, bz, 0.205, 0.007, 0.255);
    box(color, bx - 0.101, y + 0.011, bz, 0.009, 0.022, 0.25);
  }
}

function lectern({ wood, frame, box, pipe, oval, block }, westWall) {
  const x = westWall + 0.992, z = 8;
  wood(oak, westWall + 0.665, 0.075, z, 1.25, 0.15, 4.66);
  box(honey, westWall + 1.304, 0.072, z, 0.028, 0.121, 4.62);
  block(westWall + 0.679, z, 1.278, 4.66);
  wood(oak, x, 1.055, z, 0.55, 0.07, 1.66);
  frame(iron, x + 0.207, 0.585, z, 0.054, 0.87, 1.386);
  for (const dz of [-0.72, 0.72]) frame(cabinet, x, 0.585, z + dz, 0.48, 0.87, 0.054);
  wood(honey, x + 0.249, 0.7, z, 0.03, 0.48, 1.26);
  box(ink, x - 0.034, 0.41, z + 0.51, 0.39, 0.52, 0.222);
  for (let i = 0; i < 4; i++) frame(iron, x - 0.236, 0.29 + i * 0.041, z + 0.51, 0.014, 0.016, 0.154);
  pipe(teal, x - 0.24, 0.588, z + 0.51, 0.018, 0.022, 0.018, alongX);
  // 屏幕和键盘朝讲台内侧，话筒抬高后向教师一侧弯折。
  frame(ink, x + 0.085, 1.106, z - 0.21, 0.19, 0.032, 0.27);
  frame(iron, x + 0.085, 1.177, z - 0.21, 0.045, 0.11, 0.062);
  box(ink, x + 0.085, 1.394, z - 0.21, 0.054, 0.324, 0.55);
  box(0x528694, x + 0.048, 1.394, z - 0.21, 0.02, 0.281, 0.504);
  box(iron, x - 0.157, 1.107, z - 0.21, 0.152, 0.034, 0.446);
  pipe(ink, x, 1.11, z + 0.39, 0.068, 0.04, 0.068);
  pipe(iron, x, 1.22, z + 0.39, 0.011, 0.18, 0.011);
  pipe(iron, x - 0.065, 1.375, z + 0.39, 0.011, 0.184, 0.011, [0, 0, Math.PI / 4]);
  oval(ink, x - 0.141, 1.45, z + 0.39, 0.044, 0.032, 0.031);
}


function furnishClassroom(kit, room, i) {
  const { box, wood, frame, block, drum, pipe, artwork } = kit;
  const low = room.inGateway;
  const x0 = room.minX + (low ? c.wallDepth : c.wallDepth / 2);
  const x1 = room.maxX - c.wallDepth / 2;
  const motto = artwork(1000, 86, (ctx, w, h, text) => {
    ctx.fillStyle = '#ac2024';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#edb745';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    text(themes[i][1], w / 2, h / 2, 57, '#ffdf71', 935);
  });
  teachingBoard(kit, x0, lessonArt(kit, i), room, motto);
  lectern(kit, x0);

  // 以讲台包边和东侧柜前沿为界；每对桌椅独立登记，保留横穿各排的缝隙。
  const rows = room === c.rooms2F.class201 ? 5 : 4;
  const first = x0 + 2.95, last = x1 - 1.39 - 0.58;
  for (let row = 0; row < rows; row++) {
    const left = first + row * (last - first) / (rows - 1);
    for (const [group, z] of [5.28, 8.28, 11.28].entries()) {
      for (const side of [-1, 1]) {
        schoolDesk(kit, left + 0.205, z + side * 0.34, row * 7 + group * 3 + i + side + 1);
      }
      block(left + 0.29, z, 0.58, 1.34);
    }
  }


  const boardY = low ? 1.535 : 1.74, boardH = low ? 1.056 : 1.29;
  box(honey, x1 - 0.061, boardY, 7.96, 0.07, boardH, 4.53);
  classPaper(kit, room, i)(x1 - 0.114, boardY, 7.96, 4.44, boardH - 0.076, west);
  block(x1 - 0.074, 7.96, 0.126, 4.53);
  // 低书架一端是双开储物柜，另一端按高低错落排列两层读物。
  const cx = x1 - 0.226;
  wood(honey, cx, 0.053, 7.96, 0.344, 0.106, 3.36);
  for (const dz of [-1.7, -0.58, 0.56, 1.7]) wood(oak, cx, 0.483, 7.96 + dz, 0.36, 0.754, 0.044);
  for (const z of [6.82, 7.95, 9.09]) {
    const span = z === 6.82 ? 1.076 : 1.096;
    for (const y of [0.128, 0.493]) wood(oak, cx, y, z, 0.35, 0.044, span);
  }
  wood(oak, cx, 0.884, 7.96, 0.39, 0.048, 3.5);
  for (const side of [-1, 1]) {
    box(teal, cx - 0.194, 0.502, 6.82 + side * 0.265, 0.028, 0.697, 0.513);
    frame(steel, cx - 0.219, 0.53, 6.82 + side * 0.062, 0.022, 0.13, 0.02);
  }
  for (const z of [7.95, 9.09]) {
    for (let j = 0; j < 14; j++) {
      const height = 0.211 + 0.014 * ((j * 5 + i) % 7);
      for (const [level, base] of [0.15, 0.515].entries()) {
        box(covers[(j + level + i) % covers.length], cx - 0.03, base + height / 2,
          z + (j - 6.5) * 0.075, 0.236, height, 0.065);
      }
    }
  }
  block(cx - 0.014, 7.96, 0.426, 3.5);

  box(ivory, cx, 0.479, 5.16, 0.356, 0.958, 0.42);
  box(iron, cx - 0.19, 0.728, 5.16, 0.024, 0.283, 0.341);
  for (const s of [-1, 1]) box(s < 0 ? red : teal, cx - 0.213, 0.824, 5.16 + s * 0.086, 0.022, 0.052, 0.044);
  drum(teal, cx, 1.005, 5.16, 0.087, 0.094, 0.087);
  drum(0x9dd6e5, cx, 1.217, 5.16, 0.145, 0.33, 0.145);
  for (const y of [1.11, 1.31]) drum(0x75bcd4, cx, y, 5.16, 0.156, 0.028, 0.156);
  block(cx - 0.02, 5.16, 0.414, 0.43);

  // 洒扫工具架和空调均在东实墙，避开南侧推拉窗。
  frame(steel, cx + 0.095, 1.31, 11.11, 0.176, 0.06, 0.94);
  for (const dz of [-0.29, 0]) {
    pipe(teal, cx, 0.814, 11.11 + dz, 0.022, 1.36, 0.022);
    box(dz ? honey : cabinet, cx, 0.067, 11.11 + dz, 0.155, 0.134, 0.241);
  }
  drum(teal, cx, 0.152, 11.49, 0.167, 0.304, 0.167);
  drum(iron, cx, 0.308, 11.49, 0.145, 0.008, 0.145);
  block(cx, 11.17, 0.393, 1.012);
  const acY = low ? 1.947 : 2.55;
  box(ivory, x1 - 0.172, acY, 11.21, 0.264, 0.344, 1.33);
  box(iron, x1 - 0.32, acY - 0.1, 11.21, 0.032, 0.088, 1.175);
  for (const dy of [-0.124, -0.087]) frame(steel, x1 - 0.351, acY + dy, 11.21, 0.03, 0.012, 1.12);
  box(teal, x1 - 0.312, acY + 0.05, 10.72, 0.016, 0.032, 0.069);
}


// 旋转剖面直接表达瓶肩、细颈、杯口和内壁，同一种器皿只生成一份几何。
function labTools({ batch, pipe, drum }) {
  const lathe = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const bottle = batch('Reagents', lathe([[0, 0], [0.039, 0], [0.042, 0.012], [0.042, 0.109],
    [0.037, 0.121], [0.019, 0.136], [0.019, 0.153], [0, 0.153]]));
  const flask = batch('Flasks', lathe([[0, 0], [0.061, 0], [0.065, 0.01], [0.021, 0.12],
    [0.021, 0.184], [0.025, 0.192], [0.015, 0.192], [0.015, 0.145]]));
  const beaker = batch('Beakers', lathe([[0, 0], [0.051, 0], [0.051, 0.127], [0.046, 0.127],
    [0.046, 0.011], [0, 0.011]]));
  const colors = [0x955127, 0x65c8ea, 0x973c7f, 0xdceff1];

  function reagents(x, y, z, seed) {
    for (let j = 0; j < 4; j++) {
      const k = (j + seed) % 4, u = z + 0.125 * j;
      const scale = 1 + (k % 2) * 0.15;
      bottle(colors[k], x, y, u, 1, scale, 1);
      drum(ivory, x, y + 0.066 * scale, u, 0.0435, 0.045 * scale, 0.0435);
      drum(k % 2 ? ink : 0x943c32, x, y + 0.153 * scale + 0.014, u, 0.024, 0.028, 0.024);
    }
  }
  function vessels(x, y, z) {
    flask(0x9bd2d6, x, y, z, 1, 1, 1);
    beaker(0xc8e7ec, x, y, z + 0.163, 1, 1, 1);
    drum(0x70bccc, x, y + 0.043, z + 0.163, 0.044, 0.064, 0.044);
  }
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.21, 0], [0.03, 0.285, 0],
    [0.11, 0.313, 0], [0.19, 0.283, 0], [0.207, 0.206, 0]].map(p => new THREE.Vector3(...p)));
  const faucet = batch('Goosenecks', new THREE.TubeGeometry(curve, 16, 0.014, 8, false));
  function tap(x, y, z) {
    pipe(steel, x, y + 0.024, z, 0.036, 0.048, 0.036);
    faucet(steel, x, y + 0.048, z, 1, 1, 1);
    pipe(teal, x, y + 0.119, z - 0.034, 0.019, 0.06, 0.019, alongZ);
  }
  return { reagents, vessels, tap };
}

function labBench(kit, tools, x, z, demo, seed) {
  const { box, frame, pipe, glass, drum, block } = kit;
  const w = demo ? 0.64 : 0.74, d = demo ? 2.48 : 1.76;
  const surface = 0.89, sinkZ = z + d / 2 - 0.28;
  block(x, z, w, d);
  // 四块理化板围出 36cm 方孔，白瓷侧壁向下延伸至独立盆底。
  box(slate, x, 0.858, z - 0.23, w, 0.064, d - 0.46);
  box(slate, x, 0.858, sinkZ + 0.23, w, 0.064, 0.10);
  for (const s of [-1, 1]) {
    box(slate, x + s * (w / 4 + 0.09), 0.858, sinkZ, w / 2 - 0.18, 0.064, 0.36);
    box(ivory, x + s * 0.164, 0.826, sinkZ, 0.032, 0.16, 0.36);
    box(ivory, x, 0.826, sinkZ + s * 0.164, 0.296, 0.16, 0.032);
  }
  box(ivory, x, 0.731, sinkZ, 0.36, 0.03, 0.36);
  pipe(iron, x, 0.75, sinkZ, 0.026, 0.008, 0.026);
  tools.tap(x - 0.247, surface, sinkZ);

  // 水槽下柜与主柜分开；学生侧留净空收凳，演示台柜门朝西。
  const dir = demo ? -1 : 1;
  const depth = demo ? 0.51 : 0.299, mid = x - dir * (w / 2 - 0.048 - depth / 2);
  const length = d - 0.63;
  box(iron, mid, 0.046, z - 0.249, depth - 0.04, 0.092, length - 0.04);
  box(cabinet, mid, 0.459, z - 0.249, depth, 0.734, length);
  for (const s of [-1, 1]) {
    const u = z - 0.249 + s * length / 4;
    frame(0xe4eae6, mid + dir * (depth / 2 + 0.012), 0.449, u, 0.024, 0.657, length / 2 - 0.026);
    frame(teal, mid + dir * (depth / 2 + 0.041), 0.701, u, 0.034, 0.029, 0.164);
  }
  box(cabinet, x, 0.358, sinkZ, w - 0.076, 0.716, 0.454);
  for (const s of [-1, 1]) {
    frame(steel, x + s * (w / 2 - 0.073), 0.771, sinkZ, 0.042, 0.11, 0.394);
  }
  if (demo) {
    tools.reagents(x - 0.1, surface, z - 0.86, seed);
    tools.vessels(x + 0.10, surface, z + 0.16);
    return;
  }


  const rackZ = z - 0.232;
  for (const dz of [-0.547, 0.547]) {
    frame(steel, x, 1.214, rackZ + dz, 0.048, 0.648, 0.042);
  }
  for (const [tier, y] of [1.139, 1.448].entries()) {
    glass(0xa2dee3, x, y, rackZ, 0.174, 0.028, 1.052);
    for (const s of [-1, 1]) frame(steel, x + s * 0.099, y, rackZ, 0.024, 0.039, 1.052);
    tools.reagents(x, y + 0.014, rackZ - 0.437, seed + tier);
    tools.vessels(x, y + 0.014, rackZ + 0.154);
  }
  for (const dz of [-0.576, 0.093]) {
    const sx = x + 0.206;
    drum(iron, sx, 0.025, z + dz, 0.144, 0.05, 0.144);
    pipe(steel, sx, 0.252, z + dz, 0.033, 0.404, 0.033);
    drum(teal, sx, 0.483, z + dz, 0.155, 0.058, 0.155);
  }
}


function fumeHood({ frame, box, pipe, glass, block }, tools, wall, warning) {
  const x = wall + 0.48, z = 11.36;
  block(x, z, 0.9, 1.53);
  frame(iron, x, 0.048, z, 0.731, 0.096, 1.34);
  frame(cabinet, x - 0.027, 0.47, z, 0.756, 0.748, 1.456);
  box(slate, x, 0.888, z, 0.89, 0.088, 1.53);
  frame(0xd8e2e1, x - 0.392, 1.494, z, 0.064, 1.124, 1.476);
  for (const s of [-1, 1]) {
    frame(ivory, x + 0.372, 0.465, z + s * 0.35, 0.042, 0.694, 0.665);
    frame(iron, x + 0.41, 0.56, z + s * 0.087, 0.034, 0.183, 0.032);
    frame(cabinet, x + 0.032, 1.494, z + s * 0.702, 0.784, 1.124, 0.072);
    frame(steel, x + 0.367, 1.494, z + s * 0.638, 0.047, 1.124, 0.056);
  }
  glass(0x9cd7de, x + 0.367, 1.636, z, 0.019, 0.84, 1.22);
  frame(iron, x + 0.367, 1.192, z, 0.07, 0.048, 1.22);
  frame(steel, x + 0.421, 1.192, z, 0.038, 0.036, 0.395);
  tools.vessels(x + 0.068, 0.932, z - 0.11);
  frame(cabinet, x, 2.236, z, 0.86, 0.36, 1.5);
  warning(x + 0.448, 2.236, z, 0.79, 0.25, east);
  // 管口在灯列以西，收至板底下 21mm。
  pipe(steel, x, 2.7605, z, 0.196, 0.689, 0.196);
  for (const y of [2.464, 2.68, 3.041]) pipe(iron, x, y, z, 0.211, 0.043, 0.211);
}

function instrumentCabinet({ box, frame, glass, block }, tools, wall, z, index) {
  const x = wall - 0.265;
  block(wall - 0.301, z, 0.557, 1.34);
  frame(iron, x, 0.047, z, 0.412, 0.094, 1.236);
  frame(cabinet, x, 0.343, z, 0.448, 0.498, 1.312);
  frame(0x9eafb3, x + 0.204, 1.482, z, 0.04, 1.78, 1.31);
  for (const s of [-1, 1]) {
    frame(cabinet, x - 0.017, 1.482, z + s * 0.635, 0.402, 1.78, 0.04);
    frame(ivory, x - 0.239, 0.35, z + s * 0.317, 0.03, 0.443, 0.608);
    glass(0xadd9df, x - 0.24, 1.49, z + s * 0.32, 0.016, 1.658, 0.566);
    for (const dz of [0.019, 0.622]) frame(steel, x - 0.24, 1.482, z + s * dz, 0.043, 1.78, 0.036);
    frame(iron, x - 0.282, 1.407, z + s * 0.071, 0.068, 0.189, 0.024);
  }
  for (let level = 0; level < 4; level++) {
    const y = 0.643 + level * 0.436;
    frame(ivory, x - 0.012, y - 0.021, z, 0.386, 0.042, 1.23);
    tools.vessels(x - 0.072, y, z - 0.51);
    tools.reagents(x - 0.064, y, z - 0.169, level + index);
    for (const dz of [0.35, 0.514]) {
      box((level + index) % 2 ? teal : 0xc78d54, x, y + 0.132, z + dz, 0.272, 0.264, 0.15);
      box(ivory, x - 0.142, y + 0.179, z + dz, 0.012, 0.085, 0.111);
    }
  }
  frame(cabinet, x - 0.023, 2.403, z, 0.528, 0.062, 1.34);
}


function labSafety({ frame, box, pipe, drum, block }, wall, rules) {
  const x = wall - 0.301, z = 11.398;
  // 沿 Z 方向伸出喷头，使喷淋和洗眼盆都在同一条靠墙设备带内。
  block(x, z - 0.05, 0.537, 1.031);
  pipe(yellow, x, 0.033, z + 0.221, 0.192, 0.066, 0.192);
  pipe(yellow, x, 1.297, z + 0.221, 0.041, 2.462, 0.041);
  pipe(yellow, x, 2.503, z - 0.049, 0.035, 0.54, 0.035, alongZ);
  pipe(yellow, x, 2.434, z - 0.319, 0.034, 0.138, 0.034);
  drum(yellow, x, 2.326, z - 0.319, 0.187, 0.078, 0.187);
  drum(iron, x, 2.279, z - 0.319, 0.142, 0.016, 0.142);
  pipe(yellow, x, 0.918, z + 0.044, 0.039, 0.354, 0.039, alongZ);
  drum(yellow, x, 1.004, z - 0.133, 0.204, 0.105, 0.204);
  drum(ivory, x, 1.064, z - 0.133, 0.176, 0.015, 0.176);

  for (const dx of [-0.088, 0.088]) {
    pipe(steel, x + dx, 1.135, z - 0.133, 0.017, 0.127, 0.017);
    drum(teal, x + dx, 1.222, z - 0.133, 0.031, 0.047, 0.031);
  }
  pipe(steel, x - 0.129, 1.928, z + 0.221, 0.012, 1.004, 0.012);
  frame(yellow, x - 0.129, 1.401, z + 0.221, 0.046, 0.05, 0.19);
  frame(steel, x - 0.078, 2.441, z + 0.221, 0.158, 0.022, 0.023);

  const u = 5.343;
  frame(teal, wall - 0.055, 1.702, u, 0.046, 1.208, 1.338);
  rules(wall - 0.098, 1.702, u, 1.278, 1.147, west);
  drum(iron, x, 0.028, u, 0.14, 0.056, 0.14);
  drum(red, x, 0.359, u, 0.131, 0.606, 0.131);
  drum(ivory, x, 0.424, u, 0.135, 0.192, 0.135);
  drum(red, x, 0.704, u, 0.078, 0.084, 0.078);
  frame(ink, x, 0.772, u, 0.062, 0.052, 0.32);
  pipe(ink, x, 0.499, u + 0.164, 0.019, 0.547, 0.019);
  pipe(yellow, x - 0.084, 0.696, u, 0.036, 0.039, 0.036, alongX);
  block(wall - 0.062, u, 0.112, 1.338);
  block(x, u, 0.293, 0.382);
}

function furnishLabs(kit, labs) {
  const tools = labTools(kit), lesson = lessonArt(kit, 3);
  const warning = kit.artwork(480, 150, (ctx, w, h, text) => {
    ctx.fillStyle = '#ffcd2e';
    ctx.fillRect(0, 0, w, h);
    text('⚠  注意通风', w / 2, h / 2, 65, '#323433');
  });
  const rules = kit.artwork(512, 460, (ctx, w, h, text) => {
    ctx.fillStyle = '#fffdf1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#186369';
    ctx.fillRect(0, 0, w, 88);
    text('化学实验室安全守则', 256, 45, 43, '#ffffff');
    ['听从指导，佩戴护目镜', '核对标签，规范操作', '禁止饮食，保持通风', '发生意外，立即报告', '分类回收，洗手离室'].forEach((line, i) => {
      const v = 130 + 69 * i;
      text('0' + (i + 1), 45, v, 32, '#bd4935');
      text(line, 278, v, 34, '#24434b', 410);
      ctx.fillStyle = '#b3d0c9';
      ctx.fillRect(20, v + 30, 472, 2);
    });
  });
  for (const room of labs) {
    const a = room.minX + c.wallDepth / 2, b = room.maxX - c.wallDepth / 2;
    teachingBoard(kit, a, lesson, room);
    labBench(kit, tools, a + 1.44, 7.95, true, 0);
    fumeHood(kit, tools, a, warning);
    for (let i = 0; i < 3; i++) {
      for (const [j, z] of [5.41, 8.28, 11.15].entries()) {
        labBench(kit, tools, a + 3.05 + 1.68 * i, z, false, i + j);
      }
      instrumentCabinet(kit, tools, b, 6.835 + i * 1.43, i);
    }
    labSafety(kit, b, rules);
  }
}


// 走廊北向看牌，桌子落在东半窗下；小幅竖框只占两窗之间 32cm 的实墙。
function corridorDesks(kit, classes, labs) {
  const { frame, artwork, block } = kit;
  const wall = c.corridor2F.maxZ;
  const honor = artwork(182, 464, (ctx, w, h, text) => {
    ctx.fillStyle = '#ffefd1';
    ctx.fillRect(0, 0, w, h);
    text('★', 91, 67, 71, '#daa136');
    [...'光荣榜'].forEach((ch, i) => text(ch, 91, 163 + 108 * i, 84, '#b3312b'));
  });
  for (const room of [...classes, ...labs]) {
    const split = (room.minX + room.maxX + (room.inGateway ? 1 : 0)) / 2;
    const x = (split + 0.16 + room.maxX - 2.20) / 2;
    for (const dx of [-0.34, 0.34]) schoolDesk(kit, x + dx, wall - 0.28, 0, true);
    block(x, wall - 0.28, 1.34, 0.41);
    if (!classes.includes(room)) continue;
    frame(0xba8534, split, 1.567, wall - 0.052, 0.278, 0.701, 0.052);
    honor(split, 1.567, wall - 0.096, 0.25, 0.669, north);
    block(split, wall - 0.059, 0.278, 0.102);
  }
}


function corridorBins({ box, frame, artwork, block }) {
  const labels = ['厨余垃圾', '可回收物'].map(label => artwork(272, 128, (ctx, w, h, text) => {
    ctx.fillStyle = '#eef3dc';
    ctx.fillRect(0, 0, w, h);
    text(label, w / 2, h / 2, 55, '#24495a');
  }));
  // 西梯位于主席台背墙后，桶组移至西回墙以西的宽廊。
  const { class202, eastStair } = c.rooms2F;
  const z = c.corridor2F.minZ + 0.37;
  for (const x of [class202.maxX, c.podium.minX - 1.18, (eastStair.minX + eastStair.maxX) / 2]) {
    block(x, z, 1.03, 0.418);
    for (const [i, color] of [0x236148, 0x245680].entries()) {
      const u = x + (i ? 0.265 : -0.265);

      box(color, u, 0.302, z, 0.433, 0.604, 0.348);
      box(ink, u, 0.615, z, 0.421, 0.022, 0.296);
      for (const s of [-1, 1]) {
        box(color, u, 0.702, z + s * 0.161, 0.433, 0.196, 0.026);
        box(color, u + s * 0.2035, 0.713, z, 0.026, 0.174, 0.296);
        frame(color, u, 0.818, z + s * 0.175, 0.49, 0.036, 0.057);
        frame(color, u + s * 0.218, 0.818, z, 0.054, 0.036, 0.293);
      }
      labels[i](u, 0.412, z + 0.191, 0.357, 0.168, 0);
    }
  }
}

function furnishCorridor(kit, classes, labs) {
  const { box, frame, block, artwork } = kit;
  corridorDesks(kit, classes, labs);
  corridorBins(kit);
  const fire = artwork(300, 388, (ctx, w, h, text) => {
    ctx.fillStyle = '#bc2625';
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff8df';
    ctx.strokeRect(9, 9, w - 18, h - 18);
    text('消火栓', 150, 61, 57, '#fff8df');
    text('119', 150, 326, 63, '#fff8df');
    for (const r of [27, 47, 67]) {
      ctx.beginPath();
      ctx.arc(150, 191, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  const wall = c.corridor2F.maxZ;
  for (const x of [c.rooms2F.westStair.minX + 0.4, c.rooms2F.eastStair.maxX - 0.4]) {
    box(red, x, 1.264, wall - 0.129, 0.604, 0.805, 0.2);
    fire(x, 1.264, wall - 0.249, 0.55, 0.752, north);
    frame(steel, x - 0.225, 1.264, wall - 0.282, 0.024, 0.126, 0.064);
    block(x, wall - 0.166, 0.604, 0.302);
  }

  // 两段回墙过梁的下皮在 2.85m；画幅双面朝外，底缘高于 2.40m。
  const landscape = artwork(1000, 190, (ctx, w, h, text) => {
    ctx.fillStyle = '#f5f4e2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ea9375';
    ctx.beginPath();
    ctx.arc(827, 57, 32, 0, Math.PI * 2);
    ctx.fill();
    for (const [i, color] of ['#c4ddd3', '#96c7b9', '#62978c'].entries()) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let u = 0; u <= w; u += 4) {
        const ridge = (Math.cos(u / 53 + i) * 22 + Math.sin(u / 20 + i) * 9 - 93) * Math.abs(u / 500 - 1);
        ctx.lineTo(u, 130 + 23 * i + ridge);
      }
      ctx.lineTo(w, h);
      ctx.fill();
    }
    ctx.font = 'bold 70px KaiTi, STKaiti, serif';
    ctx.fillStyle = '#225551';
    ctx.fillText('书香校园  山海有约', 494, 83, 600);
    ctx.fillStyle = '#b74f3b';
    ctx.fillRect(805, 111, 28, 28);
  });
  for (const x of [c.podium.minX - 0.09, c.podium.maxX + 0.09]) {
    box(pine, x, 2.623, 1.018, 0.044, 0.395, 1.987);
    for (const s of [-1, 1]) {
      landscape(x + s * 0.041, 2.623, 1.018, 1.955, 0.362, s * east);
    }
  }
}
