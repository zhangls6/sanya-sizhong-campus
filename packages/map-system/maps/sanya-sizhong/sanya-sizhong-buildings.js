/**
 * Track A — 三亚市第四中学（解放四路主校区）建筑与标志性构筑物 (sanya-sizhong-buildings.js · v2.0 实景精修版)
 *
 * 严格对照 25 张实景照片与锁定卫星底图重构：
 *   1) 4 组 `campus-blueprint/v2` 等高连体校园建筑群（翡翠青绿窗 `green_teal` + 1–2 层浅灰花岗岩巨柱基座 + 齐平 6 层白檐）
 *   2) 综合楼西端底层南北贯通可穿行大门洞（3–6 层连体架空无接缝 + 洞内红色党建墙 + 双面金字「综合楼」+ 零中间碰撞阻挡！）
 *   3) 零穿模平滑低坡四坡砖红瓦顶 + 宽白平檐 + 翼段收缝石柱（彻底解决「五栋互撞」与山墙白条）
 *   4) 南侧宿舍楼：双楼梯塔、4 列弧形阳台、首层食堂和二至六层宿舍外廊
 *   5) 操场主席台（横条黑底红字 LED 屏 + 红框校名壁 + 圆形「4」校徽 + 12 盆圆盆绿植）、白色石护栏升旗台、东侧蓝白器材板房、内嵌高考倒计时大 LED 屏
 *   6) 教学楼南突翼、东口花架与公告栏、核心价值观牌、小门文化墙、围墙灯箱与空调外机阵列
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { buildBuildingFromBlueprint } from '../../../world-kits/src/campus-blueprint-builder.js';
import { createArchPalette, createArchKitBuilder } from '../../../world-kits/src/campus-arch-kit.js';
import { SANYA_SIZHONG_BLUEPRINTS } from './sanya-sizhong-blueprints.js';
import { SANYA_DORMITORY, dormitoryFloorAt } from './sanya-sizhong-dormitory.js';
import { SANYA_TEACHING, TEACHING_STAIRS, teachingFloorAt } from './sanya-sizhong-teaching.js';
import { COMPLEX_GATEWAY_SPEC, TEACHING_PAVILION_DECK } from './sanya-sizhong-surroundings.js';

const SMALL_GATE_X = -78.0;

function makeSignDataTexture(w, h, drawFn) {
  let data = new Uint8Array(w * h * 4);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      drawFn(ctx, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      data = new Uint8Array(img.data.buffer.slice(0));
    }
    cv.width = 0;
    cv.height = 0;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.userData._noUvCheck = true;
  tex.userData._disposableCampusTex = true;
  tex.needsUpdate = true;
  return tex;
}

function makeMat(opts) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.userData._disposableCampusMat = true;
  if (opts.map?.userData._disposableCampusTex) {
    m.userData._noUvCheck = true;
    m.userData._disposableCampusTex = true;
  }
  return m;
}

function addInstancedBatch(parent, name, geometry, material, transforms, { castShadow = false, receiveShadow = false } = {}) {
  if (!transforms.length) return null;
  const batch = new THREE.InstancedMesh(geometry, material, transforms.length);
  batch.name = name;
  batch.castShadow = castShadow;
  batch.receiveShadow = receiveShadow;
  batch.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const item = transforms[i];
    dummy.position.set(...item.position);
    dummy.rotation.set(...(item.rotation || [0, 0, 0]));
    dummy.scale.set(...(item.scale || [1, 1, 1]));
    dummy.updateMatrix();
    batch.setMatrixAt(i, dummy.matrix);
  }
  batch.instanceMatrix.needsUpdate = true;
  batch.computeBoundingBox();
  batch.computeBoundingSphere();
  parent.add(batch);
  return batch;
}

// 定制地标由各自的组控制显隐，只在同一地标内合并固定的原生方盒。
// 保留材质、投影、局部变换与分组边界；透明件、独立命名件和有子节点的构件仍单独绘制。
function batchLandmarkBoxes(group) {
  const buckets = new Map();
  for (const mesh of group.children) {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.name || mesh.children.length || !mesh.visible
      || mesh.geometry.type !== 'BoxGeometry' || Array.isArray(mesh.material) || mesh.material.transparent
      || mesh.renderOrder || Object.keys(mesh.userData).length) continue;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow].join(':');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  }
  const box = new THREE.BoxGeometry();
  for (const meshes of buckets.values()) {
    if (meshes.length < 3) continue;
    const first = meshes[0];
    const items = meshes.map((mesh) => {
      const { width, height, depth } = mesh.geometry.parameters;
      return {
        position: mesh.position.toArray(),
        rotation: mesh.rotation.toArray(),
        scale: [width * mesh.scale.x, height * mesh.scale.y, depth * mesh.scale.z],
      };
    });
    group.remove(...meshes);
    addInstancedBatch(group, group.name + '_Boxes_' + first.material.id, box, first.material, items, first);
  }
}

/**
 * 隐去蓝图编译器给宿舍生成的两层整块填充体，保留外立面、屋顶与柱梁。
 * 这样室内楼板和餐厅才能成为真实可走的空间。
 */
function openDormitoryBlueprintShell(blueprintGroup) {
  // 宿舍自行控制楼层显隐，避免静态合批或通用遮挡系统重新显示墙体。
  blueprintGroup.userData.dynamic = true;
  blueprintGroup.userData.noBuildingFade = true;
  blueprintGroup.traverse((node) => {
    if (!node.isInstancedMesh || node.parent?.name !== 'Arch_south_dorm' || node.geometry?.type !== 'BoxGeometry') return;
    const color = node.material?.color?.getHexString?.();
    const scaleMatrix = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let isPlinthFill = color === 'dce1e8' && node.count === 3;
    let isUpperCore = color === '3b444c' && node.count === 3;
    if (isPlinthFill || isUpperCore) {
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, scaleMatrix);
        scaleMatrix.decompose(p, q, s);
        if (isPlinthFill && (s.y < 3.0 || s.y > 3.8)) isPlinthFill = false;
        if (isUpperCore && s.y < 10.0) isUpperCore = false;
      }
    }
    if (isPlinthFill || isUpperCore) node.visible = false;
  });
}

// 把轴对齐构件扣除一个矩形，余下四边只共享边界。楼板、梁和蓝图沿用同一裁切规则。
function outsideOpening(x0, x1, z0, z1, hole, emit) {
  const west = Math.max(x0, hole.minX), east = Math.min(x1, hole.maxX);
  const north = Math.max(z0, hole.minZ), south = Math.min(z1, hole.maxZ);
  if (west >= east || north >= south) return emit(x0, x1, z0, z1);
  if (z0 < north) emit(x0, x1, z0, north);
  if (south < z1) emit(x0, x1, south, z1);
  if (x0 < west) emit(x0, west, north, south);
  if (east < x1) emit(east, x1, north, south);
}

/** 首层由实景门厅接管；上层裁开井内的梁柱、窗列和低于六层净高的屋面板。 */
function openTeachingBlueprintShell(blueprintGroup) {
  blueprintGroup.userData.dynamic = true;
  blueprintGroup.userData.noBuildingFade = true;
  blueprintGroup.updateWorldMatrix(true, true);
  const matrix = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  blueprintGroup.traverse((node) => {
    if (!node.isInstancedMesh || node.geometry?.type !== 'BoxGeometry') return;
    // 两翼均为正交单位盒实例；保留原批次，裁切后的构件仍在原局部坐标系中。
    node.geometry.computeBoundingBox();
    const inverse = node.matrixWorld.clone().invert();
    const kept = [];
    const colors = [];
    const keep = (transform, source) => {
      kept.push(transform);
      if (node.instanceColor) {
        const c = node.instanceColor;
        colors.push(c.getX(source), c.getY(source), c.getZ(source));
      }
    };
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i, matrix);
      bounds.copy(node.geometry.boundingBox).applyMatrix4(matrix).applyMatrix4(node.matrixWorld);
      const { min, max } = bounds;
      if ((min.y + max.y) / 2 < 6.34) continue;
      if (node.material.color.getHex() === 0x3b444c && max.y - min.y > 10) continue;
      const stair = TEACHING_STAIRS.find(s => min.x < s.maxX + 0.4 && max.x > s.landingMinX - 0.14
        && min.z < s.maxZ && max.z > s.minZ && min.y < SANYA_TEACHING.stairTopY);
      if (!stair) {
        keep(matrix.clone(), i);
        continue;
      }
      // 东侧一直开到外皮，防止旧窗格、东北角实心柱遮住新的采光窗。
      const hole = { ...stair, minX: stair.landingMinX - 0.14, maxX: stair.maxX + 0.4 };
      outsideOpening(min.x, max.x, min.z, max.z, hole, (x0, x1, z0, z1) => {
        keep(new THREE.Matrix4().makeScale(x1 - x0, max.y - min.y, z1 - z0)
          .setPosition((x0 + x1) / 2, (min.y + max.y) / 2, (z0 + z1) / 2).premultiply(inverse), i);
      });
    }
    node.count = kept.length;
    if (!node.count) {
      node.visible = false;
      return;
    }
    if (node.count > node.instanceMatrix.count) {
      node.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(node.count * 16), 16);
    }
    kept.forEach((m, i) => node.setMatrixAt(i, m));
    if (node.instanceColor) node.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3);
    node.instanceMatrix.needsUpdate = true;
    node.computeBoundingBox();
    node.computeBoundingSphere();
  });
}

/**
 * 构建零山墙穿模的平滑四坡庑殿瓦顶 + 宽白出挑檐板（对齐三亚四中实景宽白平檐 + 卫星图低缓红瓦坡顶）
 */
function addSmoothHipRoof(parent, { cx, cz, w, d, baseY, ridgeH = 2.2, overhang = 0.85, trimH = 0.28, trimWestInset = 0, roofMat, trimMat }) {
  // 1) 宽出挑白色平屋檐板（比女儿墙高 >= 0.08m，绝不共面）
  if (trimMat && trimH > 0) {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(w + overhang * 2 - trimWestInset, trimH, d + overhang * 2), trimMat);
    eave.position.set(cx + trimWestInset / 2, baseY + trimH * 0.5, cz);
    eave.castShadow = true;
    eave.receiveShadow = true;
    parent.add(eave);
  }

  // 2) 四坡庑殿瓦顶（单块干净封闭 6 面体几何：无重叠三角、无山墙穿插）
  const hw = w * 0.5 + overhang * 0.45;
  const hd = d * 0.5 + overhang * 0.45;
  const inset = Math.min(hw, hd) * 0.72;
  const tw = Math.max(0.45, hw - inset);
  const td = Math.max(0.45, hd - inset);
  const y0 = baseY + trimH + 0.02;
  const y1 = y0 + ridgeH;

  const verts = [
    // 底面 4 点 (0..3)
    -hw, y0, -hd,
     hw, y0, -hd,
     hw, y0,  hd,
    -hw, y0,  hd,
    // 顶脊 4 点 (4..7)
    -tw, y1, -td,
     tw, y1, -td,
     tw, y1,  td,
    -tw, y1,  td,
  ];
  const indices = [
    // 北坡 (-Z)
    0, 4, 5,  0, 5, 1,
    // 东坡 (+X)
    1, 5, 6,  1, 6, 2,
    // 南坡 (+Z)
    2, 6, 7,  2, 7, 3,
    // 西坡 (-X)
    3, 7, 4,  3, 4, 0,
    // 顶脊盖面 (+Y)
    4, 7, 6,  4, 6, 5,
  ];
  const pos = [];
  const uvs = [];
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3, ib = indices[i + 1] * 3, ic = indices[i + 2] * 3;
    const ax = verts[ia], ay = verts[ia + 1], az = verts[ia + 2];
    const bx = verts[ib], by = verts[ib + 1], bz = verts[ib + 2];
    const cx0 = verts[ic], cy0 = verts[ic + 1], cz0 = verts[ic + 2];
    pos.push(ax, ay, az, bx, by, bz, cx0, cy0, cz0);
    uvs.push(ax * 0.15, az * 0.15, bx * 0.15, bz * 0.15, cx0 * 0.15, cz0 * 0.15);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const roof = new THREE.Mesh(geo, roofMat);
  roof.position.set(cx, 0, cz);
  roof.castShadow = true;
  roof.receiveShadow = true;
  parent.add(roof);
}

/**
 * 为宿舍楼补出可进入的一层食堂、二至六层外廊与双楼梯。
 */
function buildDormitoryInterior(parent, { addCollider, dormRoofGroup, dormExteriorGroups = [] }) {
  const d = SANYA_DORMITORY;
  const grp = new THREE.Group();
  grp.name = 'Sanya4_DormitoryDiningAndInterior';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);
  // 同一层、同材质、同阴影标记的构件合批，楼板和梯段可独立剖切。
  const section = (name) => {
    const group = new THREE.Group();
    group.name = name;
    group.userData.dynamic = true;
    group.userData.noBuildingFade = true;
    grp.add(group);
    return group;
  };
  const floors = d.floorYs.map((_, i) => section('Dorm_F' + (i + 1)));
  const flights = d.floorYs.slice(1).map((_, i) => section('Dorm_FlightsFrom_' + (i + 1)));
  const tower = section('Dorm_OuterTowers');
  const groundShell = section('Dorm_GroundShell');
  const batches = new Map();
  const unitBox = new THREE.BoxGeometry();
  const stairPost = new THREE.CylinderGeometry(0.035, 0.035, 0.88, 6);
  let target = floors[0];

  const floorMat = makeMat({ color: 0xd8d4ca, roughness: 0.90 });
  const floorAltMat = makeMat({ color: 0xe7e2d7, roughness: 0.92 });
  const wallMat = makeMat({ color: 0xf0eee8, roughness: 0.88 });
  const trimMat = makeMat({ color: 0xcfd3d7, roughness: 0.75 });
  const railMat = makeMat({ color: 0xd4d9df, roughness: 0.48, metalness: 0.34 });
  const stairMat = makeMat({ color: 0xc9c8c2, roughness: 0.88 });
  const doorMat = makeMat({ color: 0x536878, roughness: 0.78 });
  const doorInsetMat = makeMat({ color: 0x758a98, roughness: 0.76 });
  const tableMat = makeMat({ color: 0x0e5a81, roughness: 0.64 });
  const benchMat = makeMat({ color: 0x15536f, roughness: 0.68 });
  const legMat = makeMat({ color: 0x8a9095, roughness: 0.58, metalness: 0.26 });
  const glassMat = makeMat({ color: 0xb9d5d6, roughness: 0.78, metalness: 0.0, transparent: true, opacity: 0.30, side: THREE.DoubleSide });
  glassMat.userData._isWindowGlass = true;

  const addBox = (name, material, x, y, z, width, height, depth, opts = {}) => {
    const geometry = opts.geometry || unitBox;
    const castShadow = opts.castShadow !== false;
    const receiveShadow = opts.receiveShadow !== false;
    const key = [target.id, geometry.id, material.id, castShadow, receiveShadow].join(':');
    let batch = batches.get(key);
    if (!batch) {
      batch = { target, geometry, material, castShadow, receiveShadow, items: [] };
      batches.set(key, batch);
    }
    batch.items.push({ position: [x, y, z], scale: [width, height, depth], rotation: opts.rotation, name });
  };

  // 每层楼板都为回转楼梯井留出贯通开口，北端保留同层转向平台。
  const subtractFloorCutout = (rect, cutout) => {
    const ix0 = Math.max(rect.x0, cutout.x0);
    const ix1 = Math.min(rect.x1, cutout.x1);
    const iz0 = Math.max(rect.z0, cutout.z0);
    const iz1 = Math.min(rect.z1, cutout.z1);
    if (ix0 >= ix1 || iz0 >= iz1) return [rect];
    return [
      { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: iz0 },
      { x0: rect.x0, x1: rect.x1, z0: iz1, z1: rect.z1 },
      { x0: rect.x0, x1: ix0, z0: iz0, z1: iz1 },
      { x0: ix1, x1: rect.x1, z0: iz0, z1: iz1 },
    ].filter((piece) => piece.x1 - piece.x0 > 0.12 && piece.z1 - piece.z0 > 0.12);
  };
  for (let floorIndex = 1; floorIndex < d.floorYs.length; floorIndex++) {
    const floorY = d.floorYs[floorIndex];
    target = floors[floorIndex];
    let floorPieces = [{ x0: d.minX + 0.15, x1: d.maxX - 0.15, z0: d.minZ + 0.14, z1: d.maxZ - 0.14 }];
    for (const stairX of d.stairXs) {
      const topStepOpening = {
        x0: stairX - d.stairOpeningHalfWidthX,
        x1: stairX + d.stairOpeningHalfWidthX,
        z0: d.stairNorthZ + d.stairOpeningNorthMarginZ,
        z1: d.stairLandingZ + d.stairOpeningSouthMarginZ,
      };
      floorPieces = floorPieces.flatMap((piece) => subtractFloorCutout(piece, topStepOpening));
    }
    for (let sectionIndex = 0; sectionIndex < floorPieces.length; sectionIndex++) {
      const piece = floorPieces[sectionIndex];
      addBox(
        `Dorm_F${floorIndex + 1}_FloorSection_${sectionIndex + 1}`,
        (floorIndex + sectionIndex) % 2 ? floorAltMat : floorMat,
        (piece.x0 + piece.x1) * 0.5, floorY - 0.085, (piece.z0 + piece.z1) * 0.5,
        piece.x1 - piece.x0, 0.17, piece.z1 - piece.z0,
        { castShadow: false },
      );
    }
  }

  // 两座楼梯井左右对称，每层由两跑踏步和中间平台连接。
  const addStairFlight = (stairX, laneX, z0, z1, y0, y1, floorIndex, flightIndex) => {
    const stepCount = d.stairFlightSteps;
    const run = Math.abs(z1 - z0);
    const tread = run / stepCount;
    const rise = (y1 - y0) / stepCount;
    const treadHeight = Math.min(0.14, rise * 0.78);
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      const stepTopY = y0 + rise * (stepIndex + 1);
      const stepEndZ = THREE.MathUtils.lerp(z0, z1, (stepIndex + 1) / stepCount);
      addBox(
        `DormStairTread_${stairX}_${floorIndex + 1}_${flightIndex}_${stepIndex + 1}`,
        stairMat,
        laneX, stepTopY - treadHeight * 0.5, THREE.MathUtils.lerp(z0, z1, (stepIndex + 0.5) / stepCount),
        1.42, treadHeight, tread * 0.96,
      );
      addBox(
        `DormStairRiser_${stairX}_${floorIndex + 1}_${flightIndex}_${stepIndex + 1}`,
        stairMat,
        laneX, stepTopY - rise * 0.5, stepEndZ,
        1.42, rise, 0.08,
        { castShadow: false },
      );
    }
    const railRun = Math.hypot(run, y1 - y0) + 0.12;
    const railAngle = -Math.atan2(y1 - y0, z1 - z0);
    for (const side of [-1, 1]) {
      const railX = laneX + side * 0.79;
      addBox(
        `DormStairRail_${stairX}_${floorIndex + 1}_${flightIndex}_${side}`,
        railMat,
        railX, (y0 + y1) * 0.5 + 0.88, (z0 + z1) * 0.5,
        0.075, 0.075, railRun,
        { castShadow: false, rotation: [railAngle, 0, 0] },
      );
      for (const postT of [0.08, 0.30, 0.52, 0.74, 0.96]) {
        const postY = THREE.MathUtils.lerp(y0, y1, postT) + 0.44;
        const postZ = THREE.MathUtils.lerp(z0, z1, postT);
        addBox('DormStairPost', railMat, railX, postY, postZ, 1, 1, 1,
          { geometry: stairPost, castShadow: false, receiveShadow: false });
      }
    }
  };

  for (const stairX of d.stairXs) {
    for (let floorIndex = 0; floorIndex < d.floorYs.length - 1; floorIndex++) {
      target = flights[floorIndex];
      const lowerY = d.floorYs[floorIndex];
      const upperY = d.floorYs[floorIndex + 1];
      const landingY = (lowerY + upperY) * 0.5;
      const lowerLaneX = stairX - d.stairLaneOffsetX;
      const upperLaneX = stairX + d.stairLaneOffsetX;
      const landingEdge = d.stairLandingZ - d.stairLandingDepth / 2;
      addStairFlight(stairX, lowerLaneX, d.stairNorthZ, landingEdge, lowerY, landingY, floorIndex, 1);
      addBox(`DormStairLanding_${stairX}_${floorIndex + 1}`, floorAltMat, stairX, landingY - 0.085, d.stairLandingZ, 3.35, 0.17, d.stairLandingDepth, { castShadow: false });
      // 第二跑反向回到北侧平台，形成可以逐层连续往返的 U 形楼梯。
      addStairFlight(stairX, upperLaneX, landingEdge, d.stairNorthZ, landingY, upperY, floorIndex, 2);
    }

    // 面向北侧的双层楼梯塔只保留立柱、横梁和开放栏杆，楼梯从外观上可见。
    target = tower;
    for (const dx of [-2.75, 2.75]) {
      const height = 21.22 - d.floorYs[1];
      addBox(`DormStairTowerPier_${stairX}_${dx}`, wallMat, stairX + dx, d.floorYs[1] + height / 2, 32.50, 0.48, height, 0.58);
    }
    for (let floorIndex = 1; floorIndex < d.floorYs.length; floorIndex++) {
      const y = d.floorYs[floorIndex] + 0.14;
      addBox(`DormStairTowerBeam_${stairX}_${floorIndex}`, trimMat, stairX, y, 32.53, 5.88, 0.26, 0.62, { castShadow: false });
      if (floorIndex > 1) {
        for (const dx of [-1.72, -0.86, 0, 0.86, 1.72]) {
          addBox(`DormStairTowerBar_${stairX}_${floorIndex}_${dx}`, railMat, stairX + dx, y - 0.63, 32.56, 0.075, 0.98, 0.08, { castShadow: false });
        }
      }
    }
    const pavilionY = d.floorYs[d.floorYs.length - 1] + 4.9;
    for (const dx of [-2.15, 2.15]) {
      for (const dz of [-0.55, 0.55]) {
        addBox(`DormStairPavilionPost_${stairX}_${dx}_${dz}`, wallMat, stairX + dx, pavilionY, 32.52 + dz, 0.42, 2.0, 0.42);
      }
    }
    addBox(`DormStairPavilionCap_${stairX}`, wallMat, stairX, pavilionY + 1.08, 32.52, 6.55, 0.32, 2.80);
  }

  // 二至六层走廊朝北，18 扇带编号的房门分列双楼梯之间与两侧翼段。
  // 门心按原开间排列，只把两端墙面延伸到侧墙或梯井边缘。
  const [westStair, eastStair] = d.stairXs;
  const opening = d.stairOpeningHalfWidthX;
  const roomSegments = [
    { x0: -50.45, x1: -43.35, count: 3, wallStart: d.minX + 0.27, wallEnd: westStair - opening },
    { x0: -36.75, x1: -10.25, count: 12, wallStart: westStair + opening, wallEnd: eastStair - opening },
    { x0: -3.65, x1: 3.45, count: 3, wallStart: eastStair + opening, wallEnd: d.maxX - 0.27 },
  ];
  const roomWallZ = d.roomWallZ;
  const roomWallHeight = 2.98;
  const roomDoorWidth = 0.98;
  // 201–218 到 601–618 共用一张图集，每层独立取两行纹理，只需一次绘制。
  const roomsPerFloor = roomSegments.reduce((sum, segment) => sum + segment.count, 0);
  const roomId = (floorIndex, index) => (floorIndex + 1) * 100 + index + 1;
  const atlasColumns = 9;
  const atlasRows = (d.floorYs.length - 1) * roomsPerFloor / atlasColumns;
  const labelAtlas = makeSignDataTexture(128 * atlasColumns, 64 * atlasRows, (ctx) => {
    for (let i = 0; i < roomsPerFloor * (d.floorYs.length - 1); i++) {
      const floor = 1 + Math.floor(i / roomsPerFloor);
      ctx.save();
      ctx.translate((i % atlasColumns) * 128, Math.floor(i / atlasColumns) * 64);
      ctx.fillStyle = '#fcf8eb';
      ctx.fillRect(0, 0, 128, 64);
      ctx.strokeStyle = '#315468';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, 120, 56);
      ctx.fillStyle = '#152e43';
      ctx.font = 'bold 47px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(roomId(floor, i % roomsPerFloor)), 64, 33);
      ctx.restore();
    }
  });
  const labelMat = makeMat({ map: labelAtlas, roughness: 0.76 });
  labelMat.userData._noUvCheck = true;

  for (let floorIndex = 1; floorIndex < d.floorYs.length; floorIndex++) {
    const floorY = d.floorYs[floorIndex];
    target = floors[floorIndex];
    const vertices = [], uvs = [], indices = [];
    const addLabel = (x, i) => {
      const z = roomWallZ - 0.212;
      vertices.push(x + 0.34, 1.81, z, x - 0.34, 1.81, z, x - 0.34, 2.15, z, x + 0.34, 2.15, z);
      const tile = (floorIndex - 1) * roomsPerFloor + i;
      const u = tile % atlasColumns / atlasColumns, v = 1 - Math.floor(tile / atlasColumns) / atlasRows;
      const u1 = u + 1 / atlasColumns, v0 = v - 1 / atlasRows;
      uvs.push(u, v0, u1, v0, u1, v, u, v);
      const n = 4 * i;
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    let roomNumber = 0;
    for (const segment of roomSegments) {
      const cellWidth = (segment.x1 - segment.x0) / segment.count;
      for (let cell = 0; cell < segment.count; cell++) {
        const doorX = segment.x0 + (cell + 0.5) * cellWidth;
        const cellX0 = cell === 0 ? segment.wallStart : doorX - cellWidth / 2;
        const cellX1 = cell === segment.count - 1 ? segment.wallEnd : doorX + cellWidth / 2;
        const doorHalf = roomDoorWidth * 0.5;
        const leftWidth = doorX - doorHalf - cellX0;
        const rightWidth = cellX1 - (doorX + doorHalf);
        const wallY = floorY + roomWallHeight * 0.5;
        if (leftWidth > 0.08) addBox(`Dorm_F${floorIndex + 1}_RoomWallL_${roomNumber + 1}`, wallMat, cellX0 + leftWidth * 0.5, wallY, roomWallZ, leftWidth, roomWallHeight, 0.16);
        if (rightWidth > 0.08) addBox(`Dorm_F${floorIndex + 1}_RoomWallR_${roomNumber + 1}`, wallMat, doorX + doorHalf + rightWidth * 0.5, wallY, roomWallZ, rightWidth, roomWallHeight, 0.16);
        addBox('Dorm_DoorLintel', wallMat, doorX, floorY + 2.62, roomWallZ, roomDoorWidth, 0.72, 0.16);
        addBox('Dorm_DoorFrame', trimMat, doorX, floorY + 1.13, roomWallZ, roomDoorWidth, 2.26, 0.065, { castShadow: false });
        addBox(`Dorm_F${floorIndex + 1}_RoomDoor_${roomId(floorIndex, roomNumber)}`, doorMat, doorX, floorY + 1.14, roomWallZ - 0.10, roomDoorWidth - 0.08, 2.22, 0.12);
        addBox(`Dorm_F${floorIndex + 1}_RoomDoorInset_${roomNumber + 1}`, doorInsetMat, doorX, floorY + 1.01, roomWallZ - 0.17, 0.68, 1.40, 0.035, { castShadow: false });
        addBox('Dorm_DoorHandle', trimMat, doorX + 0.31, floorY + 1.01, roomWallZ - 0.22, 0.16, 0.055, 0.09, { castShadow: false });
        addLabel(doorX, roomNumber);
        roomNumber++;
      }
      // 房间分隔墙伸向南侧外墙，形成连续的宿舍门廊节奏。
      for (let cell = 1; cell < segment.count; cell++) {
        const dividerX = segment.x0 + cell * cellWidth;
        addBox(`Dorm_F${floorIndex + 1}_RoomDivider_${dividerX.toFixed(2)}`, wallMat, dividerX, floorY + 1.42, (roomWallZ + d.maxZ - 0.60) * 0.5, 0.12, 2.84, d.maxZ - roomWallZ - 0.60);
      }
    }
    const labelGeo = new THREE.BufferGeometry();
    labelGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    labelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    labelGeo.setIndex(indices);
    labelGeo.computeVertexNormals();
    const signs = new THREE.Mesh(labelGeo, labelMat);
    signs.name = 'Dorm_F' + (floorIndex + 1) + '_RoomNumbers_' + roomId(floorIndex, 0) + '_' + roomId(floorIndex, roomsPerFloor - 1);
    signs.position.y = floorY;
    target.add(signs);
    for (const endX of [d.minX + 0.18, d.maxX - 0.18]) {
      addBox('Dorm_CorridorEndWall', wallMat, endX, floorY + roomWallHeight / 2, (roomWallZ + d.minZ) / 2, 0.18, roomWallHeight, roomWallZ - d.minZ);
    }
    // 外廊采用照片里的白色矮墙、通透竖栏和连续扶手。
    for (const y of [0.22, 0.99]) {
      addBox('Dorm_CorridorRail', trimMat, -23.5, floorY + y, d.minZ + 0.18, 55.35, y < 0.5 ? 0.44 : 0.13, 0.16, { castShadow: false });
    }
    for (let i = 0; i <= 172; i++) {
      addBox('Dorm_CorridorBaluster', trimMat, -51 + i * 55 / 172, floorY + 0.68, d.minZ + 0.18, 0.065, 0.50, 0.07, { castShadow: false });
    }
  }

  // 首层基座本身就是地板，避免再叠一层同高楼板。顶面按约 60cm 分缝。
  const [west, east] = d.entrances;
  const diningY = d.baseY;
  const ceilingY = d.floorYs[1] - 0.20;
  const width = d.maxX - d.minX;
  const depth = d.maxZ - d.minZ;
  const midX = (d.maxX + d.minX) / 2;
  const dim = { castShadow: false, receiveShadow: false };
  const tileMat = makeMat({ color: 0xf6f5ee, roughness: 0.42 });
  const lampMat = makeMat({ color: 0xfffdf3, emissive: 0xfff6df, emissiveIntensity: 0.65 });
  const unitPlane = new THREE.PlaneGeometry();
  const pipe = new THREE.CylinderGeometry(1, 1, 1, 10);
  const grout = makeSignDataTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e6d6ba';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#bcab92';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
  });
  grout.wrapS = grout.wrapT = THREE.RepeatWrapping;
  grout.repeat.set(Math.round(width / 0.6), Math.round(depth / 0.6));
  const floorTile = makeMat({ map: grout, roughness: 0.32 });
  floorTile.userData._noUvCheck = true;
  target = groundShell;
  const baseHeight = diningY - d.groundY;
  addBox('Dorm_Plinth', stairMat, midX, d.groundY + (baseHeight - 0.04) / 2,
    d.minZ + depth / 2, width, baseHeight - 0.04, depth, { castShadow: false });
  addBox('Dorm_TiledFloor', floorTile, midX, diningY - 0.02, d.minZ + depth / 2,
    width, 0.04, depth, { castShadow: false });

  // 扶手沿台阶内侧爬升，圆管的局部 Y 轴指向坡顶。
  for (const e of d.entrances) {
    const run = e.stepEndZ - e.stepStartZ;
    const railX = e === west ? e.maxX - 0.08 : e.minX + 0.08;
    for (let i = 0; i < 5; i++) {
      const h = baseHeight * (i + 1) / 5;
      const t = (i + 0.5) / 5;
      const z = e.stepStartZ + run * t;
      addBox('Dorm_EntryStep_' + e.id, stairMat, (e.minX + e.maxX) / 2,
        d.groundY + h / 2, z, e.maxX - e.minX, h, run / 5 - 0.004);
      addBox('Dorm_EntryPost', railMat, railX, d.groundY + h + 0.44, z,
        0.025, 0.88, 0.025, { ...dim, geometry: pipe });
    }
    for (const lift of [0.42, 0.95]) {
      const radius = lift > 0.5 ? 0.035 : 0.022;
      addBox('Dorm_EntryRail', railMat, railX, d.groundY + baseHeight / 2 + lift,
        e.stepStartZ + run / 2, radius, Math.hypot(run, baseHeight), radius,
        { ...dim, geometry: pipe, rotation: [Math.atan2(run, baseHeight), 0, 0] });
    }
    addCollider?.(railX - 0.04, railX + 0.04, e.stepStartZ, e.stepEndZ);
  }
  for (const [i, color] of [0x286f99, 0x327459].entries()) {
    const z = 31.55 + i * 0.34;
    const y = d.groundY + baseHeight * (i + 3) / 5;
    const bin = makeMat({ color, roughness: 0.72 });
    addBox('Dorm_SortingBin', bin, -47.18, y + 0.36, z, 0.44, 0.72, 0.30);
    addBox('Dorm_BinLid', bin, -47.18, y + 0.76, z, 0.49, 0.08, 0.32);
    addBox('Dorm_BinLabel', tileMat, -47.43, y + 0.50, z, 0.02, 0.12, 0.22, dim);
  }
  addCollider?.(-47.44, -46.93, 31.39, 32.05);

  // 北侧半墙：通风槽真实贯通，叶片与铁网共用一张双面镂空贴图。
  const leaves = makeSignDataTexture(768, 320, (ctx, w, h) => {
    ctx.fillStyle = '#35483b';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 3, h);
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 3);
    const greens = ['#42732b', '#528a32', '#75a839', '#97b84b', '#38662e'];
    for (let i = 0; i < 960; i++) {
      const x = (i * 197 + (i % 7) * 23) % w;
      const y = (i * 89 + Math.floor(i / 11) * 37) % h;
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.ellipse(x, y, 9 + i % 6, 16, Math.sin(i * 7), 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  const leafMat = makeMat({ map: leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  leafMat.userData._noUvCheck = true;
  const wallZ = 32.55;
  const wallMid = (west.maxX + east.minX) / 2;
  const span = east.minX - west.maxX;
  const pitch = (span - 0.36) / 8;
  addBox('Dorm_TileDado', tileMat, wallMid, 1.11, wallZ, span, 0.52, 0.25);
  addBox('Dorm_WindowSill', tileMat, wallMid, 1.845, wallZ, span, 0.15, 0.36);
  for (let i = 0; i <= 8; i++) {
    const x = west.maxX + 0.18 + i * pitch;
    addBox('Dorm_VentPier', tileMat, x, 1.57, wallZ, 0.36, 0.40, 0.25);
    addBox('Dorm_TilePier', tileMat, x, 2.82, wallZ, 0.36, 1.80, 0.34);
    if (i === 8) continue;
    for (let j = 1; j <= 23; j++) {
      addBox('Dorm_VentBar', railMat, x + 0.18 + j * (pitch - 0.36) / 24,
        1.57, wallZ, 0.022, 0.40, 0.022, { ...dim, geometry: pipe });
    }
    for (const offset of [0.21, pitch - 0.21]) {
      addBox('Dorm_GreenFrame', legMat, x + offset, 2.82, wallZ, 0.06, 1.80, 0.07, dim);
    }
    for (const y of [1.95, 3.69]) {
      addBox('Dorm_GreenFrame', legMat, x + pitch / 2, y, wallZ, pitch - 0.48, 0.06, 0.07, dim);
    }
    addBox('Dorm_GreenScreen', leafMat, x + pitch / 2, 2.82, wallZ, pitch - 0.48, 1.68, 1,
      { ...dim, geometry: unitPlane });
  }
  // 东端墙兼作末端柱，三跨的矮墙仅填充柱间净宽。
  const eastEnd = d.maxX - 0.36;
  const eastPitch = (eastEnd - east.maxX) / 3;
  for (let i = 0; i < 3; i++) {
    const start = east.maxX + i * eastPitch;
    const x = start + (eastPitch + 0.38) / 2;
    addBox('Dorm_EastPorchPier', tileMat, start + 0.19, (diningY + 3.72) / 2, wallZ, 0.38, 3.72 - diningY, 0.34);
    addBox('Dorm_EastPorchDado', tileMat, x, diningY + 0.24, wallZ, eastPitch - 0.38, 0.48, 0.25);
    addBox('Dorm_EastPorchSill', tileMat, x, diningY + 0.52, wallZ, eastPitch - 0.38, 0.08, 0.32);
  }
  addBox('Dorm_EntryPier', tileMat, (d.minX + west.minX) / 2, (diningY + 3.72) / 2, wallZ,
    west.minX - d.minX, 3.72 - diningY, 0.34);
  // 东端墙从 Z=32.45 起，柱头仅补北面，避免重复砌墙。
  addBox('Dorm_EntryPier', tileMat, d.maxX - 0.18, (diningY + 3.72) / 2, 32.41, 0.36, 3.72 - diningY, 0.08);
  addBox('Dorm_NorthBeam', tileMat, midX, 3.835, wallZ, width, 0.23, 0.43);
  // 顶板从室内仰视可见，俯视剖切时不会遮住玩家。
  addBox('Dorm_CorridorCeiling', wallMat, midX, ceilingY, 34.04, width, 2.55, 1,
    { ...dim, geometry: unitPlane, rotation: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) {
    addBox('Dorm_CeilingLamp', lampMat, -48.9 + i * 4.65, ceilingY - 0.05, 34,
      0.19, 0.10, 0.19, { ...dim, geometry: pipe });
  }

  target = floors[0];
  const diningBlocks = [];
  const frontZ = 35.30;
  const clearH = ceilingY - diningY;
  const centerY = diningY + clearH / 2;
  const black = makeMat({ color: 0x202327, roughness: 0.38, metalness: 0.18 });
  // 一楼实体和碰撞用同一个包围盒；门洞、灯具和过梁不占地面。
  const solid = (name, mat, x, z, w, h, depth) => {
    addBox(name, mat, x, diningY + h / 2, z, w, h, depth);
    diningBlocks.push([x - w / 2, x + w / 2, z - depth / 2, z + depth / 2]);
  };
  const panel = (name, mat, x, y, z, w, h, yaw = Math.PI) => {
    addBox(name, mat, x, y, z, w, h, 1, { ...dim, geometry: unitPlane, rotation: [0, yaw, 0] });
  };
  const sign = (label, bg, fg, lit = false) => {
    const map = makeSignDataTexture(1024, 96, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = fg;
      ctx.font = 'bold 68px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2, w - 32);
    });
    const mat = makeMat({ map, roughness: 0.65, ...(lit && { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.58 }) });
    mat.userData._noUvCheck = true;
    return mat;
  };
  const notice = (title, color, cols) => {
    const map = makeSignDataTexture(512, 384, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fffdf5';
      ctx.fillRect(8, 62, w - 16, h - 70);
      ctx.font = 'bold 36px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, w / 2, 44);
      const colW = (w - 24) / cols;
      for (let c = 0; c < cols; c++) {
        const x = 20 + c * colW;
        ctx.fillStyle = color;
        ctx.fillRect(x, 78, colW - 16, 10);
        ctx.fillStyle = '#686862';
        for (let row = 0; row < 17; row++) {
          ctx.fillRect(x, 103 + row * 15, colW * (0.55 + ((row + c) % 4) * 0.07), 4);
        }
      }
    });
    const mat = makeMat({ map, roughness: 0.72 });
    mat.userData._noUvCheck = true;
    return mat;
  };

  // 蓝圈：玻璃隔断西侧贴告示，东半透视机柜，卷帘下保留三米净开口。
  for (const x of [-48.2, -41.4]) solid('Dorm_StationSide', tileMat, x, 39.25, 0.16, clearH, 7.90);
  solid('Dorm_StationBack', tileMat, -44.8, 43.20, 6.64, clearH, 0.16);
  solid('Dorm_StationReturn', tileMat, -41.74, frontZ, 0.52, clearH, 0.16);
  solid('Dorm_StationGlass', glassMat, -46.56, frontZ, 3.12, clearH, 0.04);
  for (const x of [-48.08, -47.32, -46.56, -45.8, -45.04]) {
    addBox('Dorm_StationMullion', railMat, x, centerY, frontZ, 0.08, clearH, 0.10, dim);
  }
  for (const y of [0.90, 2.98, 3.70]) {
    addBox('Dorm_StationTransom', railMat, -46.56, y, frontZ, 3.12, 0.08, 0.15, dim);
  }
  for (const [i, title] of ['中学生行为规范', '公告告示栏'].entries()) {
    panel('Dorm_StationNotice', notice(title, '#922934', 2), -47.70 + i * 0.76, 2.33, 35.19, 0.66, 0.86);
  }
  addBox('Dorm_ShutterCase', trimMat, -43.50, 3.55, frontZ, 3, 0.40, 0.34);
  for (let i = 0; i < 4; i++) {
    addBox('Dorm_ShutterSlat', railMat, -43.50, 3.30 - i * 0.075, frontZ, 2.98, 0.064, 0.09, dim);
  }
  addBox('Dorm_StationAC', tileMat, -44.8, 3.63, 37.2, 1.10, 0.24, 1.10, dim);
  for (let i = -5; i <= 5; i++) {
    addBox('Dorm_ACGrille', legMat, -44.8, 3.50, 37.2 + i * 0.07, 0.74, 0.02, 0.035, dim);
  }
  for (const z of [38.6, 41.5]) addBox('Dorm_StationLight', lampMat, -44.5, 3.70, z, 1.38, 0.10, 0.14, dim);

  const vendingFaceTexture = makeSignDataTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0d684c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4f5ee';
    ctx.fillRect(25, 42, 206, 362);
    ctx.fillStyle = '#18372f';
    ctx.fillRect(34, 50, 188, 344);
    const goodsColors = ['#f0c64c', '#d85650', '#68b7d7', '#e6e1d1', '#79b77c', '#e49345'];
    for (let row = 0; row < 5; row++) {
      const y = 78 + row * 61;
      ctx.fillStyle = '#aab8b1';
      ctx.fillRect(42, y + 48, 171, 5);
      for (let item = 0; item < 6; item++) {
        const x = 48 + item * 27;
        const color = goodsColors[(row * 2 + item) % goodsColors.length];
        ctx.fillStyle = color;
        ctx.fillRect(x, y + (item % 2 ? 7 : 0), 18, 38);
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(x + 3, y + (item % 2 ? 11 : 4), 4, 28);
      }
    }
    ctx.fillStyle = '#d6eee4';
    ctx.fillRect(34, 412, 105, 54);
    ctx.fillStyle = '#174539';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText('取货口', 48, 448);
    ctx.fillStyle = '#172c26';
    ctx.fillRect(153, 410, 69, 60);
    ctx.fillStyle = '#7ff0b7';
    ctx.fillRect(165, 422, 45, 20);
  });
  const vendingFaceMat = makeMat({ map: vendingFaceTexture, roughness: 0.46, metalness: 0.08 });
  vendingFaceMat.userData._noUvCheck = true;
  const cabinet = makeMat({ color: 0x0d5840, roughness: 0.55, metalness: 0.10 });
  for (let i = 0; i < 5; i++) {
    const z = 36.2 + i * 1.30;
    solid('Canteen_VendingMachineBody', cabinet, -42.1, z, 1.16, 2.14, 1.24);
    panel('Canteen_VendingMachineDisplay', vendingFaceMat, -42.71, 1.93, z, 1.16, 2.02, -Math.PI / 2);
  }
  const header = sign('凤凰教育 · 自助营养站', '#19bf94', '#ffffff', true);
  addBox('Dorm_StationLightBox', cabinet, -42.12, 3.25, 38.8, 1.18, 0.52, 6.46, dim);
  panel('Dorm_StationHeader', header, -42.74, 3.25, 38.8, 6.40, 0.46, -Math.PI / 2);

  // 红圈：门洞略向首跑偏移，使左跑中心线加上角色半径也能穿过门框。
  const fireRed = makeMat({ color: 0xc62d29, roughness: 0.54 });
  for (const sx of d.stairXs) {
    const doorX = sx - 0.35;
    const hingeX = doorX + 1.10;
    for (const [a, b] of [[sx - opening, doorX - 1.10], [hingeX, sx + opening]]) {
      solid('Dorm_FireJamb', tileMat, (a + b) / 2, frontZ, b - a, clearH, 0.20);
    }
    addBox('Dorm_FireLintel', tileMat, doorX, 3.45, frontZ, 2.20, 0.60, 0.20);
    if (sx === eastStair) {
      // 门扇和碰撞共用世界平面方向，Three.js 的 Y 轴旋转与平面角符号相反。
      const hingeZ = frontZ - 0.12;
      for (const [pivot, degrees] of [[doorX - 1.10, -125], [hingeX, -62]]) {
        const angle = degrees * Math.PI / 180;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const rotation = [0, -angle, 0];
        addBox('Dorm_EastFireDoorLeaf', wallMat, pivot + dx * 0.52, diningY + 1.15, hingeZ + dz * 0.52,
          1.04, 2.24, 0.065, { rotation });
        for (let i = 0; i < 8; i++) {
          const t = (i + 0.5) * 0.13;
          const x = pivot + dx * t, z = hingeZ + dz * t;
          const rx = Math.abs(dx) * 0.065 + Math.abs(dz) * 0.0325;
          const rz = Math.abs(dz) * 0.065 + Math.abs(dx) * 0.0325;
          diningBlocks.push([x - rx, x + rx, z - rz, z + rz]);
        }
        for (const y of [0.30, 1.12, 1.94]) {
          addBox('Dorm_EastFireHinge', railMat, pivot, diningY + y, hingeZ, 0.038, 0.16, 0.038, { ...dim, geometry: pipe });
        }
        addBox('Dorm_EastFireHandle', railMat, pivot + dx * 0.87, diningY + 1.06, hingeZ + dz * 0.87,
          0.15, 0.05, 0.20, { ...dim, rotation });
      }
    } else {
      // 右扇朝走廊半开，沿门扇分段碰撞，避开上行跑。
      const angle = -Math.PI * 0.36;
      const hingeZ = frontZ - 0.12;
      const dx = -Math.cos(angle);
      const dz = Math.sin(angle);
      addBox('Dorm_FireDoor', wallMat, hingeX + dx * 0.51, 2.0, hingeZ + dz * 0.51,
        1.02, 2.24, 0.07, { rotation: [0, angle, 0] });
      for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) * 0.17;
        const x = hingeX + dx * t;
        const z = hingeZ + dz * t;
        diningBlocks.push([x - 0.075, x + 0.075, z - 0.10, z + 0.10]);
      }
      for (const y of [1.12, 2.0, 2.88]) {
        addBox('Dorm_FireHinge', railMat, hingeX, y, hingeZ, 0.045, 0.16, 0.045, { ...dim, geometry: pipe });
      }
      addBox('Dorm_FireHandle', railMat, hingeX + dx * 0.88, 1.90, hingeZ + dz * 0.88,
        0.075, 0.06, 0.24, { ...dim, rotation: [0, angle, 0] });
      for (const offset of [1.18, 1.48]) {
        addBox('Dorm_Extinguisher', fireRed, sx + offset, 1.16, 35.05, 0.115, 0.62, 0.115, { ...dim, geometry: pipe });
        addBox('Dorm_ExtinguisherGrip', black, sx + offset, 1.52, 35.05, 0.18, 0.10, 0.065, dim);
      }
      diningBlocks.push([sx + 1.06, sx + 1.60, 34.93, 35.17]);
    }
    for (const side of [-1, 1]) {
      solid('Dorm_StairSide', wallMat, sx + side * (opening + 0.05), 38.35, 0.10, clearH, 6.10);
    }
    solid('Dorm_StairBack', wallMat, sx, 41.48, opening * 2, clearH, 0.16);
  }

  // 首层食堂：以下高度以瓷砖完成面为零点。台面、桌凳和护栏按各自的实际外沿占地。
  const westYaw = -Math.PI / 2;
  const steel = makeMat({ color: 0xe2e6e9, roughness: 0.24, metalness: 0.68 });
  const enamel = makeMat({ color: 0x1261a3, roughness: 0.52 });
  const green = makeMat({ color: 0x21734f, roughness: 0.61 });
  const windowTrim = makeMat({ color: 0x28754d, roughness: 0.65 });
  const wood = makeMat({ color: 0x592b23, roughness: 0.70 });
  const doorFrameMat = makeMat({ color: 0x362623, roughness: 0.71 });
  const tray = makeMat({ color: 0xe2581e, roughness: 0.48 });
  const hallBacker = makeMat({ color: 0x8ea3ad, roughness: 0.78 });
  const part = (name, mat, x, y, z, w, h, depth, opts = dim) =>
    addBox('Canteen_' + name, mat, x, diningY + y, z, w, h, depth, opts);
  const block = (x, z, w, depth) =>
    diningBlocks.push([x - w / 2, x + w / 2, z - depth / 2, z + depth / 2]);
  // westPanel(name, mat, x, y, z, wAlongZ, hAlongY)：旋转 -90° 后局部 X 沿世界 Z，局部 Y 沿世界 Y。
  const westPanel = (name, mat, x, y, z, w, h) =>
    panel('Canteen_' + name, mat, x, diningY + y, z, w, h, westYaw);
  const decal = (name, mat, x, y, z, w, h, angle = 0) =>
    part(name, mat, x, y, z, w, h, 1, { ...dim, geometry: unitPlane, rotation: [-Math.PI / 2, 0, angle] });
  const artwork = (w, h, draw, glow = 0) => {
    const map = makeSignDataTexture(w, h, draw);
    return makeMat({ map, roughness: 0.70, alphaTest: 0.4,
      ...(glow && { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow }) });
  };
  const lettering = (ctx, text, x, y, size, color, maxWidth) => {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, maxWidth);
  };

  // 东入口：桶盖、桶身和轮子共用首层占地，柱上的告示朝走廊。
  const eastPanel = (name, mat, x, y, z, w, h) =>
    panel('Canteen_' + name, mat, x, diningY + y, z, w, h, Math.PI / 2);
  const binX = -4.85, binZ = 33.01;
  part('EastSortingBin', green, binX, 0.43, binZ, 0.46, 0.68, 0.44);
  part('EastSortingBinLid', green, binX, 0.805, binZ, 0.50, 0.07, 0.48);
  for (const dx of [-0.20, 0.20]) {
    part('EastBinWheel', black, binX + dx, 0.07, binZ - 0.17, 0.07, 0.065, 0.07,
      { ...dim, geometry: pipe, rotation: [0, 0, Math.PI / 2] });
  }
  block(binX, binZ, 0.50, 0.48);
  panel('Dorm_BinLabel', sign('可回收物', '#f4f8ed', '#17724b'), binX, diningY + 0.54, binZ + 0.245, 0.34, 0.13, 0);
  panel('Dorm_PierNotice', notice('宿舍管理须知', '#246ca3', 1), east.maxX + 0.19, diningY + 1.65, wallZ + 0.195, 0.32, 0.46, 0);

  const stairPlaque = artwork(480, 160, (ctx, w, h) => {
    ctx.fillStyle = '#20558d'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff9d6'; ctx.fillRect(10, 10, w - 20, h - 20);
    lettering(ctx, '男生宿舍', w / 2, h / 2, 100, '#143c74', w - 30);
  });
  const fireMap = artwork(396, 480, (ctx, w, h) => {
    ctx.fillStyle = '#bf2d31'; ctx.fillRect(0, 0, w, h);
    lettering(ctx, '消防疏散示意图', w / 2, 47, 44, '#fff', w - 28);
    ctx.fillStyle = '#fff9eb'; ctx.fillRect(20, 90, w - 40, 276);
    ctx.strokeStyle = '#566574'; ctx.lineWidth = 5;
    for (let i = 0; i < 5; i++) ctx.strokeRect(37 + i * 64, 112, 64, 126);
    lettering(ctx, '←   安全出口   →', w / 2, 296, 36, '#19844e', w - 66);
    lettering(ctx, '保持通道畅通  ·  火警 119', w / 2, 420, 30, '#fff', w - 30);
  });
  panel('Dorm_EastStairPlaque', stairPlaque, eastStair - 0.35, diningY + 2.48, frontZ - 0.12, 1.08, 0.36);
  addBox('Dorm_EastSafetyFrame', steel, eastStair + 1.38, diningY + 1.65, frontZ - 0.14, 1.01, 1.21, 0.04, dim);
  panel('Dorm_EastSafetyBoard', fireMap, eastStair + 1.38, diningY + 1.65, frontZ - 0.185, 0.95, 1.15);
  const warning = artwork(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.moveTo(128, 10); ctx.lineTo(246, 235); ctx.lineTo(10, 235); ctx.closePath();
    ctx.fillStyle = '#ffda25'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#171916'; ctx.stroke();
    lettering(ctx, '!', 128, 123, 106, '#151718', 65);
    lettering(ctx, '注意安全', 128, 201, 36, '#151718', 180);
  });
  const boxX = eastStair - opening + 0.12;
  part('StairPowerBox', trimMat, boxX, 1.60, 36.10, 0.16, 0.50, 0.40);
  eastPanel('StairPowerWarning', warning, boxX + 0.105, 1.60, 36.10, 0.31, 0.31);
  block(boxX, 36.10, 0.16, 0.40);

  // 图 5：凳腿与桌下横梁连成两个侧架，斜撑的两端分别落在凳架和桌底。
  const cleanPlate = sign('光 盘 行 动', '#258049', '#fffbdc');
  const diningSet = (x, z, w) => {
    const seatOffset = 0.75;
    const seatDepth = 0.32;
    part('BlueTable', enamel, x, 0.74, z, w, 0.08, 0.84, {});
    decal('CleanPlate', cleanPlate, x + w / 2 - 0.23, 0.788, z - 0.30, 0.35, 0.115);
    for (const side of [-1, 1]) {
      const seatZ = z + side * seatOffset;
      const frameX = x + side * (w / 2 - 0.27);
      part('BlueBench', benchMat, x, 0.43, seatZ, w - 0.06, 0.075, seatDepth, {});
      part('BenchTie', black, frameX, 0.35, z, 0.075, 0.085, 1.64);
      part('TableTie', black, frameX, 0.664, z, 0.085, 0.072, 0.74);
      for (const s of [-1, 1]) {
        part('BenchFoot', black, frameX, 0.155, z + s * 0.74, 0.068, 0.31, 0.068);
        part('TableBrace', black, frameX, 0.51, z + s * 0.42, 0.065, Math.hypot(0.31, 0.55), 0.065,
          { ...dim, rotation: [-s * Math.atan2(0.55, 0.31), 0, 0] });
      }
    }
    block(x, z, w, seatOffset * 2 + seatDepth);
  };
  for (const x of [-34.5, -29.2]) {
    for (const z of [37.5, 40.8, 44.1]) diningSet(x, z, 3.45);
  }
  for (const x of [-3.45, -0.45, 2.55]) {
    for (const z of [37.3, 40.9, 44.5]) {
      if (x === 2.55 && z === 37.3) continue;
      diningSet(x, z, 1.95);
    }
  }

  // 厨房两面共用推拉窗截面。北面沿 X 展开，西面沿 +Z 依次排 1–4 号窗。
  const kitchenX = -21.20;
  const slidingCounter = (facesWest, start, end, panes) => {
    const length = end - start;
    const mid = (start + end) / 2;
    const bay = length / panes;
    const piece = (name, mat, u, y, offset, w, h, depth) => {
      if (facesWest) part(name, mat, kitchenX + offset, y, u, depth, h, w);
      else part(name, mat, u, y, frontZ + offset, w, h, depth);
    };
    piece('CounterBase', tileMat, mid, 0.46, 0, length, 0.92, 0.26);
    // 北台面全宽留在 Z≥35.17，西侧黑石外沿到 X=-21.52。
    piece('Granite', black, mid, 0.97, facesWest ? 0 : 0.18, length, 0.10, facesWest ? 0.64 : 0.62);
    if (facesWest) block(kitchenX, mid, 0.64, length);
    else block(mid, frontZ + 0.18, length, 0.62);
    piece('Track', black, mid, 1.05, 0, length, 0.06, 0.19);
    piece('Track', black, mid, 1.91, 0, length, 0.14, 0.19);
    for (let i = 0; i <= panes; i++) {
      const u = start + i * bay;
      const edge = i === 0 || i === panes;
      piece('Sash', black, u + (i === 0 ? 0.017 : i === panes ? -0.017 : 0),
        1.46, 0, edge ? 0.034 : 0.068, 0.76, 0.15);
      if (i < panes) piece('SlidingGlass', glassMat, u + bay / 2, 1.46, i % 2 ? 0.035 : -0.035,
        bay - 0.068, 0.76, 0.024);
    }
    piece('CounterHeader', tileMat, mid, (1.98 + clearH) / 2, 0.04, length, clearH - 1.98, 0.16);
  };

  // 东隔墙在售饭区留真洞口，避免整面实墙穿过玻璃。
  const kitchenEast = -13.60;
  for (const [a, b] of [[frontZ, 36.2], [43.4, 46.26]]) {
    solid('Canteen_KitchenEast', tileMat, kitchenEast, (a + b) / 2, 0.16, clearH, b - a);
  }
  solid('Canteen_CornerPier', tileMat, kitchenX, 35.56, 0.56, clearH, 0.56);
  solid('Canteen_MonitorPier', tileMat, kitchenX, 44.20, 0.50, clearH, 0.50);
  for (const [a, b] of [[35.84, 35.95], [44.45, 44.60], [46.10, 46.25]]) {
    solid('Canteen_Jamb', tileMat, kitchenX, (a + b) / 2, 0.26, clearH, b - a);
  }
  slidingCounter(false, -20.92, -13.70, 8);
  slidingCounter(true, 35.95, 43.95, 8);
  slidingCounter(true, 44.60, 46.10, 2);

  const menu = notice('菜单 · 菜价公示', '#22659a', 5);
  // 备餐台收在西窗备餐架和东窗背板之间，灯具与菜单仍对齐北窗。
  for (const [x, prepX, prepWidth] of [[-19.1, -18.62, 2.20], [-15.4, -15.65, 2.48]]) {
    part('MenuBoard', trimMat, x, 2.43, 35.21, 3.36, 0.76, 0.05);
    panel('Canteen_Menu', menu, x, diningY + 2.43, 35.16, 3.30, 0.70);
    solid('Canteen_PrepTable', railMat, prepX, 36.22, prepWidth, 0.90, 0.68);
    part('PrepLight', lampMat, x, clearH - 0.06, 36.55, 2.45, 0.085, 0.14);
  }
  const swipe = makeMat({ color: 0x508de1, emissive: 0x276dff, emissiveIntensity: 0.52 });
  for (let i = 0; i < 4; i++) {
    const z = 36.95 + i * 2;
    const number = artwork(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#eaf5fa';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2788bf';
      ctx.fillRect(3, 3, 60, h - 6);
      lettering(ctx, String(i + 1), 33, 34, 52, '#fff', 52);
      lettering(ctx, '学生窗口', 159, 33, 40, '#1e73a8', 174);
    });
    westPanel('StudentNumber', number, -21.34, 1.91, z, 0.55, 0.145);
    for (let k = 0; k < 6; k++) {
      part('TrayStack', tray, -21.31, 1.035 + k * 0.028, z + 0.52, 0.36, 0.023, 0.49);
    }
    part('CardPost', black, -21.05, 1.18, z - 0.58, 0.065, 0.32, 0.065);
    part('CardReader', black, -21.04, 1.39, z - 0.58, 0.14, 0.22, 0.20);
    part('CardScreen', swipe, -21.123, 1.40, z - 0.58, 0.026, 0.135, 0.145);
    solid('Canteen_ServingBench', railMat, -20.25, z, 0.88, 0.91, 1.88);
    part('ServingTop', steel, -20.25, 0.94, z, 0.94, 0.06, 1.92);
    for (const dz of [-0.56, 0, 0.56]) {
      part('ServingPan', trimMat, -20.29, 1.02, z + dz, 0.60, 0.10, 0.46);
      part('PanRim', steel, -20.29, 1.085, z + dz, 0.64, 0.03, 0.50);
    }
    solid('Canteen_SteelCabinet', railMat, -15.68, z + 0.65, 0.98, 1.94, 1.80);
    for (const side of [-1, 1]) {
      part('CabinetDoor', trimMat, -16.20, 1.04, z + 0.65 + side * 0.44, 0.06, 1.70, 0.86);
      part('CabinetGrip', black, -16.255, 1.12, z + 0.65 + side * 0.09, 0.05, 0.34, 0.04);
    }
    part('KitchenLight', lampMat, -19.2, clearH - 0.06, z + 0.7, 0.14, 0.085, 1.50);
  }

  // 原梯井侧墙止于 Z=41.40，接到南墙内表面，覆盖梯井后墙侧边。
  const passageWallX = eastStair - opening - 0.05;
  solid('Dorm_EastPassageWall', tileMat, passageWallX, 43.83, 0.10, clearH, 4.86);

  // 两组窗口共用黑石台面和错轨推拉窗。局部正向分别朝东、朝北。
  const passageCounter = (eastFacing, start, end, count) => {
    const mid = (start + end) / 2, length = end - start;
    const bay = length / count;
    const piece = (name, mat, u, y, offset, w, h, depth) => {
      if (eastFacing) part(name, mat, kitchenEast + offset, y, u, depth, h, w);
      else part(name, mat, u, y, 45.35 - offset, w, h, depth);
    };
    piece('PassageBase', tileMat, mid, 0.46, 0, length, 0.92, 0.20);
    piece('PassageGranite', black, mid, 0.97, 0.06, length, 0.10, 0.52);
    if (eastFacing) block(kitchenEast + 0.06, mid, 0.52, length);
    else block(mid, 45.29, length, 0.52);
    for (const y of [1.05, 1.93]) piece('PassageRail', black, mid, y, 0, length, 0.06, 0.16);
    for (let i = 0; i <= count; i++) {
      const edge = i === 0 || i === count;
      const u = start + i * bay;
      const post = u + (i === 0 ? 0.02 : i === count ? -0.02 : 0);
      piece('PassagePost', black, post, 1.49, 0, edge ? 0.04 : 0.08, 0.82, 0.14);
      if (i === count) continue;
      for (const side of [-1, 1]) {
        const sash = u + bay / 2 + side * (bay / 4 - 0.02);
        piece('PassageSlidingGlass', glassMat, sash, 1.49, side * 0.035, bay / 2 - 0.04, 0.82, 0.022);
      }
      piece('PassageGrip', black, u + bay / 2, 1.49, 0.085, 0.045, 0.82, 0.03);
    }
    if (eastFacing) {
      piece('PassageHeader', tileMat, mid, (1.96 + clearH) / 2, 0, length, clearH - 1.96, 0.16);
    } else {
      piece('PassageTransom', doorMat, mid, 2.22, 0, length, 0.52, 0.06);
      for (const x of [start + 0.04, mid, end - 0.04]) piece('TransomBar', black, x, 2.22, 0.075, 0.06, 0.52, 0.04);
      piece('PassageLintel', tileMat, mid, (2.48 + clearH) / 2, 0, length, clearH - 2.48, 0.16);
    }
  };
  passageCounter(true, 36.2, 43.4, 4);
  passageCounter(false, -12.02, -9.02, 2);
  part('PassagePrepBacking', hallBacker, -14.30, 1.49, 39.80, 0.06, 1.32, 7.20);
  block(-14.30, 39.80, 0.06, 7.20);
  const passageLed = artwork(1024, 96, (ctx, w, h) => {
    ctx.fillStyle = '#180f14'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#562326';
    for (let x = 2; x < w; x += 7) {
      for (let y = 2; y < h; y += 7) ctx.fillRect(x, y, 4, 4);
    }
  });
  part('EastPassageLedFrame', black, -13.465, 2.25, 39.80, 0.06, 0.50, 7.12);
  eastPanel('EastPassageLED', passageLed, -13.41, 2.25, 39.80, 7.04, 0.44);
  eastPanel('EastPassageSlogan', sign('文明就餐  礼貌待人', '#fffdf5', '#b5212c'), -13.49, 2.70, 39.80, 7.10, 0.32);
  const publicBoard = artwork(1536, 420, (ctx, w, h) => {
    ctx.fillStyle = '#15679e'; ctx.fillRect(0, 0, w, h);
    lettering(ctx, '三亚市第四中学食堂信息公示', w / 2, 44, 58, '#fff', w - 60);
    const titles = ['管理制度', '从业人员健康证', '营业执照', '投诉举报电话'];
    titles.forEach((title, i) => {
      const x = i * 380 + 14;
      ctx.fillStyle = '#eff8ff'; ctx.fillRect(x, 86, 368, 320);
      lettering(ctx, title, x + 184, 128, 34, '#125a91', 342);
      if (i === 3) {
        lettering(ctx, '12345 · 12315', x + 184, 265, 48, '#b02933', 334);
      } else if (i === 1) {
        for (let j = 0; j < 6; j++) {
          const u = x + 12 + (j % 3) * 116, v = 174 + Math.floor(j / 3) * 110;
          ctx.fillStyle = '#c4e1ee'; ctx.fillRect(u, v, 108, 86);
          ctx.fillStyle = '#7b9aac'; ctx.fillRect(u + 8, v + 15, 30, 48);
          for (let k = 0; k < 3; k++) ctx.fillRect(u + 48, v + 20 + k * 14, 48, 5);
        }
      } else {
        ctx.fillStyle = '#708ca0';
        for (let j = 0; j < 10; j++) ctx.fillRect(x + 20, 178 + j * 21, 310 - (j % 3) * 32, 6);
      }
    });
  });
  part('EastPassagePublicBoardFrame', steel, -8.92, 1.82, 40.20, 0.05, 1.50, 5.30);
  westPanel('EastPassagePublicBoard', publicBoard, -8.97, 1.82, 40.20, 5.20, 1.42);
  const pennant = artwork(240, 440, (ctx, w, h) => {
    ctx.fillStyle = '#901d29'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8cc59'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
    [...'文明服务'].forEach((c, i) => lettering(ctx, c, w / 2, 73 + i * 98, 72, '#ffda6c', 96));
  });
  const gold = makeMat({ color: 0xedba45, roughness: 0.65 });
  for (const z of [36.6, 43.5]) {
    westPanel('EastPassageBanner', pennant, -8.93, 1.91, z, 0.78, 1.43);
    part('BannerRod', gold, -8.93, 2.66, z, 0.05, 0.05, 0.88);
    for (let i = -9; i <= 9; i++) {
      part('BannerFringe', gold, -8.93, 1.14, z + i * 0.04, 0.03, 0.11, 0.025);
    }
  }
  westPanel('EastPassageNotice', notice('食品安全 十不准 / 十必须', '#15679e', 2), -8.91, 1.66, 35.75, 0.64, 0.87);
  part('EastPassageSpeaker', wallMat, -8.99, 2.55, 35.56, 0.18, 0.38, 0.31);
  for (let i = -3; i <= 3; i++) part('SpeakerSlot', legMat, -9.105, 2.55 + i * 0.04, 35.56, 0.01, 0.015, 0.24);
  part('EastPassagePowerBox', trimMat, -8.97, 2.55, 35.97, 0.14, 0.36, 0.34);

  // 南端尽头严格还原图三：左（东）为横向售饭窗与不锈钢矮凳，右（西）为通向西侧后厨的微开深色门。
  for (const [a, b] of [[-13.52, -13.18], [-12.14, -12.02], [-9.02, -8.87]]) {
    solid('Canteen_PassageReturn', tileMat, (a + b) / 2, 45.35, b - a, clearH, 0.16);
  }
  for (const x of [-13.14, -12.18]) part('KitchenDoorJamb', black, x, 1.12, 45.35, 0.08, 2.24, 0.14);
  part('KitchenDoorLintel', black, -12.66, (clearH + 2.24) / 2, 45.35, 1.04, clearH - 2.24, 0.14);
  part('KitchenDoorRecess', doorFrameMat, -12.66, 1.12, 45.95, 1.04, 2.24, 0.06);
  const ajar = 0.30;
  part('EastPassageKitchenDoor', wood, -12.24 - 0.43 * Math.cos(ajar), 1.12, 45.38 + 0.43 * Math.sin(ajar),
    0.86, 2.18, 0.06, { ...dim, rotation: [0, ajar, 0] });
  part('KitchenDoorHandle', steel, -12.98, 1.04, 45.55, 0.13, 0.045, 0.11);
  block(-12.66, 45.54, 1.04, 0.52);
  panel('Canteen_KitchenNotice', sign('厨房重地', '#fffdf5', '#b5212c'), -13.35, diningY + 1.55, 45.24, 0.30, 0.16);

  // 矮凳置于东侧售饭窗脚下，北缘 Z=44.65 避开主要通行带。
  const stoolZ = 44.86;
  part('PassageStoolSeat', steel, -9.45, 0.355, stoolZ, 0.55, 0.05, 0.42);
  for (const x of [-9.67, -9.23]) {
    for (const dz of [-0.15, 0.15]) part('StoolLeg', steel, x, 0.165, stoolZ + dz, 0.04, 0.33, 0.04);
  }
  block(-9.45, stoolZ, 0.55, 0.42);
  for (const z of [38.0, 42.2]) part('EastPassageCeilingLamp', lampMat, -11.25, clearH - 0.06, z, 2.10, 0.06, 0.12);

  // 图 3 拐角柱：禁止吸烟 + 蓝白用餐区指示牌 + 红白立体 AED 自动体外除颤器箱。
  const cornerSign = artwork(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#fffefa'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a93034'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, w - 16, h - 16);
    lettering(ctx, '禁止吸烟', w / 2, h * 0.43, 64, '#a31f2d', w - 30);
    lettering(ctx, 'NO SMOKING', w / 2, h * 0.78, 31, '#a31f2d', w - 30);
  });
  westPanel('NoSmokingNorth', cornerSign, -21.52, 2.66, 35.56, 0.48, 0.18);
  const directionSign = artwork(768, 288, (ctx, w, h) => {
    ctx.fillStyle = '#0e659f'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f3f8fa'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, w - 12, h - 12);
    lettering(ctx, '教师用餐区（分餐窗口4就餐处） ←', w / 2, h * 0.30, 38, '#fff', w - 24);
    lettering(ctx, '学生用餐区（分餐窗口1、2、3就餐处） →', w / 2, h * 0.72, 38, '#fff', w - 24);
  });
  westPanel('DiningDirection', directionSign, -21.52, 2.28, 35.56, 0.52, 0.32);
  const aedFace = artwork(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f8f7f2'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8242b'; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f7f7f4'; ctx.fillRect(24, 24, w - 48, 76);
    lettering(ctx, 'AED', w / 2, 64, 58, '#c8242b', w - 60);
    ctx.fillStyle = '#1b2028'; ctx.fillRect(34, 114, w - 68, 122);
    ctx.fillStyle = '#e73a3f'; ctx.fillRect(54, 134, w - 108, 82);
    lettering(ctx, '⚡', w / 2, 176, 62, '#fff', 80);
    lettering(ctx, '自动体外除颤器', w / 2, 274, 26, '#fff', w - 36);
  });
  part('AedBox', wallMat, -21.56, 1.66, 35.56, 0.16, 0.48, 0.42);
  westPanel('AedFace', aedFace, -21.66, 1.66, 35.56, 0.38, 0.45);

  // 图 2 / 图 3：窗口上方黑色点阵 LED 大屏 + 顶部「讲究卫生 自觉排队」红字横梁。
  const firstSign = sign('讲 究 卫 生     自 觉 排 队', '#fffdf5', '#a61e2b');
  westPanel('StudentWindowSlogan', firstSign, -21.30, 2.71, 39.95, 7.90, 0.32);
  const dotScreen = artwork(768, 128, (ctx, w, h) => {
    ctx.fillStyle = '#14181d'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 10) {
      for (let y = 0; y < h; y += 10) {
        ctx.fillStyle = ((x + y) / 10) % 2 ? '#293036' : '#1d2228';
        ctx.fillRect(x + 1, y + 1, 7, 7);
      }
    }
    ctx.strokeStyle = '#0c0f13'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
  });
  part('LedBacking', black, -21.25, 2.26, 39.95, 0.08, 0.56, 7.92);
  westPanel('KitchenDotMatrix', dotScreen, -21.31, 2.26, 39.95, 7.86, 0.52);

  // 图 2 / 图 3：5 组不锈钢 U 形排队护栏精确分隔 4 个学生窗口队列，地面贴红底一米线与蓝防滑地垫。
  const red = makeMat({ color: 0xb92d37, roughness: 0.68 });
  const oneMeter = sign('请 保 持 一 米 距 离', '#b62c33', '#fff');
  const arrow = artwork(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f6f3ea'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c1282f'; ctx.lineWidth = 18;
    for (const ox of [44, 102]) {
      ctx.beginPath(); ctx.moveTo(ox, 20); ctx.lineTo(ox + 44, h / 2); ctx.lineTo(ox, h - 20); ctx.stroke();
    }
  });
  decal('EastPassageFloorArrow', arrow, -12.35, 0.025, 39.2, 0.56, 0.36, -Math.PI * 0.75);
  for (const railZ of [36.05, 37.95, 39.85, 41.75, 43.65]) {
    const railX = -22.68;
    for (const x of [-23.32, -22.04]) {
      part('QueuePost', steel, x, 0.45, railZ, 0.06, 0.90, 0.06);
      part('QueueBase', steel, x, 0.025, railZ, 0.18, 0.05, 0.18);
    }
    part('QueueTop', steel, railX, 0.90, railZ, 1.34, 0.055, 0.06);
    part('QueueMid', steel, railX, 0.56, railZ, 1.28, 0.032, 0.036);
    part('QueueLow', steel, railX, 0.28, railZ, 1.28, 0.032, 0.036);
    // 碰撞只占栏杆沿 Z 的 14 厘米，4 条主队列通道保持完全畅通。
    block(railX, railZ, 1.38, 0.14);
  }
  for (const laneZ of [37.00, 38.90, 40.80, 42.70]) {
    for (const markX of [-24.08, -23.16]) {
      decal('OneMeterMark', oneMeter, markX, 0.016, laneZ, 0.96, 0.12, Math.PI / 2);
    }
    decal('QueueArrow', arrow, -22.25, 0.018, laneZ, 0.34, 0.24);
  }
  const nonslip = makeMat({ color: 0x166ba0, roughness: 0.92 });
  part('NonslipMat', nonslip, -25.05, 0.008, 39.95, 1.05, 0.016, 8.20);
  const diningEthic = sign('文明用餐  杜绝浪费', '#267048', '#fffdf5');
  decal('DiningEthicDecal', diningEthic, -24.55, 0.020, 44.32, 0.72, 0.22, Math.PI / 2);

  // 外层大厅门楣横梁（图 2 顶部红字「富强民主文明和谐 自由平等公正法治」）+ 吸顶摇头风扇与灯管。
  part('EntryBeam', tileMat, -24.65, 2.71, 40.80, 0.24, 0.36, 10.80, dim);
  const civic = sign('富强民主文明和谐   自由平等公正法治', '#fffdf5', '#b81622');
  westPanel('EntryBeamMotto', civic, -24.80, 2.71, 40.80, 10.60, 0.32);
  const fan = makeMat({ color: 0xf4f5ef, roughness: 0.74, metalness: 0.05 });
  const addCeilingFan = (fx, fz) => {
    part('CeilingFanHousing', fan, fx, clearH - 0.07, fz, 0.30, 0.09, 0.30);
    part('CeilingFanMotor', steel, fx, clearH - 0.17, fz, 0.10, 0.11, 0.10);
    for (let s = 0; s < 3; s++) {
      const a = s * Math.PI * 2 / 3;
      part('CeilingFanBlade', fan, fx + Math.cos(a) * 0.30, clearH - 0.15, fz + Math.sin(a) * 0.30,
        0.44, 0.03, 0.12, { ...dim, rotation: [0, -a, 0] });
    }
  };
  for (const z of [37.2, 41.4]) addCeilingFan(-11.25, z);
  for (const z of [37.05, 40.80, 44.55]) {
    addCeilingFan(-23.45, z);
    part('CeilingLamp', lampMat, -22.95, clearH - 0.06, z + 0.90, 0.10, 0.06, 1.55);
  }
  for (const z of [37.5, 42.5]) {
    addCeilingFan(-31.8, z);
    part('WestCeilingLamp', lampMat, -31.8, clearH - 0.06, z + 1.45, 1.65, 0.06, 0.10);
  }

  // 图 2 右侧监控柱（明厨亮灶 16 宫格监控屏 + 禁止吸烟 + 营养海报）与南墙不锈钢餐具回收架及牌匾。
  const cross = artwork(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#141a23'; ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const sx = c * w / 4, sy = r * h / 4;
      const tint = ['#5c6971', '#526d5f', '#758178', '#414c58'][(r + c) % 4];
      ctx.fillStyle = tint; ctx.fillRect(sx + 3, sy + 3, w / 4 - 6, h / 4 - 6);
      ctx.fillStyle = '#a4b3b9';
      ctx.fillRect(sx + 7, sy + 8, w / 4 - 14, h / 4 * 0.38);
      ctx.fillStyle = '#262d34';
      ctx.fillRect(sx + 7, sy + h / 4 * 0.50, w / 4 - 14, h / 4 * 0.32);
      ctx.fillStyle = '#d8cab1';
      for (let px = 12; px < w / 4 - 12; px += 25) {
        ctx.fillRect(sx + px, sy + h / 4 * 0.69, 5, h / 4 * 0.18);
      }
    }
    ctx.fillStyle = 'rgba(200,32,36,0.88)';
    ctx.fillRect(w * 0.28, h * 0.32, w * 0.44, h * 0.12);
    lettering(ctx, '明厨亮灶监控', w / 2, h * 0.38, 30, '#ffffff', w * 0.42);
    ctx.strokeStyle = '#e2e6e4'; ctx.lineWidth = 9; ctx.strokeRect(2, 2, w - 4, h - 4);
  }, 0.45);
  part('MonitorFrame', black, -21.48, 2.38, 44.65, 0.08, 0.80, 1.32);
  westPanel('SafetyMonitor', cross, -21.54, 2.38, 44.65, 1.24, 0.72);
  westPanel('MonitorSmoke', cornerSign, -21.49, 1.88, 44.20, 0.42, 0.16);
  const nutrition = notice('平衡膳食 · 营养成分', '#358253', 3);
  westPanel('NutritionNotice', nutrition, -21.49, 1.40, 44.20, 0.42, 0.56);

  // 不锈钢残食/餐具回收架紧贴南墙角，上方挂「健康食堂」「文明学校食堂」牌匾。
  for (const y of [0.48, 1.06, 1.64]) {
    part('DishRackShelf', steel, -22.85, y, 45.82, 1.88, 0.045, 0.60);
    for (const x of [-23.70, -22.85, -22.00]) part('DishRackLeg', steel, x, y - 0.27, 45.82, 0.042, 0.54, 0.042);
    for (let i = 0; i < 4; i++) part('DishSlot', steel, -23.46 + i * 0.42, y + 0.055, 45.82, 0.025, 0.15, 0.56);
  }
  block(-22.85, 45.82, 1.90, 0.62);
  const makePlaque = (title, bg, border, fg) => artwork(512, 192, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border; ctx.lineWidth = 14; ctx.strokeRect(10, 10, w - 20, h - 20);
    lettering(ctx, title, w / 2, h / 2, 68, fg, w - 48);
  });
  const plaque = makePlaque('健康食堂', '#f7f1de', '#b08a3e', '#5d3e1e');
  const schoolPlaque = makePlaque('文明学校食堂', '#f3dfb0', '#b88628', '#8d241a');
  panel('Canteen_HealthPlaque', plaque, -23.45, diningY + 2.26, 46.20, 1.05, 0.42);
  panel('Canteen_CivilizedPlaque', schoolPlaque, -22.25, diningY + 2.26, 46.20, 1.15, 0.42);

  // 连续实体南墙为整个首层唯一背墙（北表面在 Z = 46.26）。
  addBox('Canteen_BackWall', wallMat, midX, centerY, d.maxZ - 0.18, width, clearH, 0.32);

  // 西中段南墙：白瓷砖壁柱（配镜面腰带）+ 带横向防盗栅栏窗户 + 绿色花格装饰框与文明标语。
  const southSlats = sign('明亮餐厅 · 文明用餐 · 杜绝浪费', '#1d694c', '#fffdf4');
  for (const px of [-36.4, -31.35, -26.3]) {
    part('SouthWallPier', tileMat, px, clearH / 2, 46.16, 0.46, clearH, 0.30, {});
    part('SouthMirrorBelt', steel, px, 1.15, 46.15, 0.48, 0.68, 0.32, {});
  }
  for (const x of [-33.85, -28.85]) {
    part('SouthWindowRecess', hallBacker, x, 1.85, 46.19, 2.75, 1.18, 0.08);
    part('SouthWindowSill', tileMat, x, 1.22, 46.14, 2.90, 0.10, 0.16);
    for (const y of [1.45, 1.72, 1.99, 2.26]) part('SouthWindowCrossbar', steel, x, y, 46.115, 2.72, 0.028, 0.03);
    for (const dx of [-1.20, -0.60, 0, 0.60, 1.20]) part('SouthWindowBar', steel, x + dx, 1.85, 46.115, 0.024, 1.14, 0.03);
    for (const dx of [-1.42, 1.42]) part('SouthWindowFrame', green, x + dx, 1.85, 46.10, 0.065, 1.28, 0.05);
    for (const y of [1.24, 2.46]) part('SouthWindowFrame', green, x, y, 46.10, 2.90, 0.065, 0.05);
  }
  panel('Canteen_SouthHallSlogan', southSlats, -31.35, diningY + 2.62, 46.02, 4.40, 0.40);

  // 图 5 东段主就餐大厅：走廊南侧白瓷砖方柱列（镜面腰带 + 绿色雕花板 + 柱脚双瓶灭火器）。
  const lattice = artwork(384, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#197447'; ctx.lineWidth = 10;
    for (let x = 12; x < w; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x + h * 0.72, h - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, h - 8); ctx.lineTo(x + h * 0.72, 8); ctx.stroke();
    }
    ctx.strokeStyle = '#2d8b57'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
  });
  const diningVertical = artwork(128, 384, (ctx, w, h) => {
    ctx.fillStyle = '#f8f8f0'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#23744b'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
    const chars = ['文', '明', '用', '餐', '·', '杜', '绝', '浪', '费'];
    for (let i = 0; i < chars.length; i++) {
      lettering(ctx, chars[i], w / 2, 32 + i * 40, 32, '#1f6f47', w - 20);
    }
  });
  for (const x of [-4.45, -1.50, 1.45]) {
    solid('EastHallTilePier', tileMat, x, 35.43, 0.52, clearH, 0.52);
    part('EastPillarMirrorBelt', steel, x, 1.08, 35.43, 0.54, 0.68, 0.54);
    part('EastPillarLaceBacking', green, x, 1.98, 35.72, 0.38, 1.02, 0.04);
    panel('Canteen_EastPillarLace', lattice, x, diningY + 1.98, 35.755, 0.36, 0.98, 0);
    westPanel('EastDiningVertical', diningVertical, x - 0.285, 1.98, 35.43, 0.34, 1.02);
  }
  for (const x of [-4.95, -2.00]) {
    part('TwinExtinguisherBracket', black, x, 0.14, 35.88, 0.44, 0.06, 0.24);
    for (const dx of [-0.11, 0.11]) {
      part('TwinExtinguisherBody', fireRed, x + dx, 0.34, 35.88, 0.14, 0.58, 0.14);
      part('TwinExtinguisherHead', steel, x + dx, 0.66, 35.88, 0.09, 0.09, 0.09);
    }
    block(x, 35.88, 0.46, 0.26);
  }

  // 图 5 东大厅南墙：2 扇深红棕实木门 + 2 扇横向防盗栅栏窗 + 绿色花格与标语（零重叠排布）。
  for (const x of [-1.65, 2.45]) {
    part('EastSouthWindowRecess', hallBacker, x, 1.82, 46.19, 2.05, 1.16, 0.08);
    for (let dx = -0.88; dx <= 0.89; dx += 0.44) {
      part('EastSouthWindowBar', steel, x + dx, 1.82, 46.115, 0.024, 1.12, 0.03);
    }
    for (const y of [1.40, 1.68, 1.96, 2.24]) {
      part('EastSouthWindowRail', steel, x, y, 46.115, 2.02, 0.026, 0.03);
    }
    for (const dx of [-1.06, 1.06]) part('EastWindowLaceFrame', windowTrim, x + dx, 1.82, 46.10, 0.065, 1.26, 0.05);
    for (const y of [1.21, 2.43]) part('EastWindowLaceFrame', windowTrim, x, y, 46.10, 2.18, 0.065, 0.05);
  }
  const unityPlaques = [
    makePlaque('团结互助', '#ecf3e6', '#21734f', '#1c6343'),
    makePlaque('团队协作', '#ecf3e6', '#21734f', '#1c6343'),
  ];
  for (const [i, doorX] of [-3.65, 0.35].entries()) {
    const widthDoor = 1.15;
    part('RedBrownDoorFrame', black, doorX, 1.14, 46.18, widthDoor + 0.18, 2.28, 0.08);
    part('DeepBrownWoodDoor', wood, doorX, 1.12, 46.13, widthDoor, 2.20, 0.045);
    for (const panelY of [0.55, 1.15, 1.75]) {
      part('WoodDoorPanel', doorFrameMat, doorX, panelY, 46.095, widthDoor - 0.24, 0.34, 0.026);
    }
    part('WoodDoorHandle', steel, doorX + widthDoor * 0.35, 1.05, 46.06, 0.045, 0.18, 0.04);
    part('HallCarvedMottoFrame', green, doorX, 2.58, 46.16, widthDoor + 0.42, 0.44, 0.06);
    panel('Canteen_HallUnityPlaque', unityPlaques[i], doorX, diningY + 2.58, 46.10, widthDoor + 0.34, 0.34);
  }

  // 西端保留原透明侧玻璃，东端整面改为实体白墙（贯通走廊尽头与大厅东墙，Z ∈ [32.45, 46.55]）。
  for (const z of [35, 39, 43]) {
    addBox('Canteen_WestSideGlass', glassMat, d.minX + 0.18, centerY, z, 0.10, 2.70, 3.55, dim);
  }
  solid('Canteen_EastEndWall', wallMat, d.maxX - 0.18, (d.minZ + d.maxZ) / 2, 0.36, clearH, depth - 0.10);

  // 图 3 / 图 5 走廊最东端尽头：大幅蓝色壁画「水是生命之源」+ 银色立式直饮水机 + 绿色垃圾桶。
  const mural = artwork(768, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#135fa8'); sky.addColorStop(1, '#7fc6e4');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.65);
    ctx.fillStyle = '#c8aa74'; ctx.fillRect(0, h * 0.65, w, h * 0.35);
    ctx.fillStyle = '#4e3f2f'; ctx.fillRect(w * 0.62, h * 0.30, 18, h * 0.40);
    ctx.strokeStyle = '#5a432d'; ctx.lineWidth = 10;
    for (const [dx, dy] of [[-75, -80], [-40, -105], [50, -90], [88, -60]]) {
      ctx.beginPath(); ctx.moveTo(w * 0.63, h * 0.38); ctx.lineTo(w * 0.63 + dx, h * 0.38 + dy); ctx.stroke();
    }
    lettering(ctx, '水 是 生 命 之 源', w * 0.44, h * 0.22, 62, '#eef9ff', w * 0.80);
  });
  westPanel('WaterMural', mural, 4.015, 1.85, 33.98, 2.46, 1.62);
  const waterSteel = makeMat({ color: 0xb8c4c9, roughness: 0.38, metalness: 0.58 });
  // 机背与壁画分离，接水托盘单独计入首层碰撞。
  solid('Canteen_WaterDispenser', waterSteel, 3.86, 33.42, 0.24, 1.32, 0.54);
  part('WaterDispenserTop', steel, 3.86, 1.35, 33.42, 0.26, 0.06, 0.58);
  part('WaterDispenserPanel', black, 3.705, 1.09, 33.42, 0.03, 0.30, 0.44);
  for (const dz of [-0.11, 0.11]) {
    part('WaterSwitch', dz < 0 ? enamel : fireRed, 3.65, 1.15, 33.42 + dz, 0.025, 0.06, 0.06);
    part('WaterTap', steel, 3.645, 0.95, 33.42 + dz, 0.09, 0.055, 0.06);
  }
  part('WaterDripTray', steel, 3.655, 0.72, 33.42, 0.17, 0.06, 0.48);
  block(3.655, 33.42, 0.17, 0.48);
  solid('Canteen_EastGreenBin', green, 3.86, 34.95, 0.28, 0.70, 0.30);
  part('EastBinLid', green, 3.86, 0.73, 34.95, 0.30, 0.06, 0.34);

  // 图 5 东墙：大幅绿色边框食品安全营养展板 + 靠墙不锈钢备餐小台。
  const foodBoard = notice('食品安全 · 营养健康宣传栏', '#2b7f4e', 4);
  part('EastFoodBoardFrame', green, 3.99, 1.84, 41.35, 0.05, 1.56, 3.32);
  westPanel('EastFoodBoard', foodBoard, 3.94, 1.84, 41.35, 3.20, 1.44);
  part('EastSteelPrepTable', steel, 3.80, 0.40, 44.20, 0.36, 0.80, 1.15, {});
  part('EastSteelPrepTop', steel, 3.80, 0.83, 44.20, 0.40, 0.06, 1.20);
  block(3.80, 44.20, 0.40, 1.20);

  // 生服部借用原东端实墙。北窗从第三根镜面柱东沿起，西侧门窗止于南隔墙内侧。
  const officeX = 1.72, officeZ = 35.42, officeEnd = 4.02, officeSouth = 38.75;
  const officeMid = (officeX + officeEnd) / 2;
  const officeWidth = officeEnd - officeX;
  const officeFrame = makeMat({ color: 0x97a5ae, roughness: 0.36, metalness: 0.55 });
  const officeBay = (north, start, end, door = false) => {
    const mid = (start + end) / 2, span = end - start;
    const piece = (name, mat, u, y, w, h, depth) => {
      if (north) part(name, mat, u, y, officeZ + 0.06, w, h, depth);
      else part(name, mat, officeX + 0.06, y, u, depth, h, w);
    };
    const bottom = door ? 0.03 : 1.13;
    const top = 2.25;
    if (!door) {
      piece('LifeOfficeDado', tileMat, mid, 0.525, span, 1.05, 0.12);
      piece('LifeOfficeSill', wallMat, mid, 1.09, span - 0.12, 0.08, 0.18);
    }
    piece('LifeOfficeHeader', tileMat, mid, (top + clearH) / 2, span, clearH - top, 0.12);
    for (const y of [bottom + 0.03, top - 0.03]) piece('LifeOfficeRail', officeFrame, mid, y, span, 0.06, 0.10);
    const panes = north ? 2 : 1;
    const paneWidth = (span - (panes + 1) * 0.06) / panes;
    for (let i = 0; i <= panes; i++) {
      const u = start + 0.03 + i * (paneWidth + 0.06);
      piece('LifeOfficeJamb', officeFrame, u, (bottom + top) / 2, 0.06, top - bottom - 0.12, 0.085);
      if (i < panes) piece(door ? 'LifeOfficeGlassDoor' : 'LifeOfficeWindow', glassMat,
        u + 0.03 + paneWidth / 2, (bottom + top) / 2, paneWidth, top - bottom - 0.12, 0.024);
    }
  };
  officeBay(true, officeX, officeEnd);
  officeBay(false, officeZ + 0.12, 37.12);
  officeBay(false, 37.12, officeSouth - 0.08, true);
  part('LifeOfficeDoorPull', steel, 1.68, 1.09, 37.28, 0.04, 0.42, 0.04);
  for (const y of [0.91, 1.27]) part('LifeOfficePullMount', steel, 1.734, y, 37.28, 0.068, 0.03, 0.03);
  part('LifeOfficeSouthWall', tileMat, officeMid, clearH / 2, officeSouth, officeWidth, clearH, 0.16);
  part('LifeOfficePlaqueFrame', officeFrame, 2.85, 2.42, 35.385, 1.32, 0.40, 0.02);
  const officePlaque = sign('生服部办公室', '#2868a5', '#f9fcff');
  panel('Canteen_LifeOfficePlaque', officePlaque, 2.85, diningY + 2.42, 35.35, 1.24, 0.32);
  block(officeMid, (officeZ + officeSouth + 0.08) / 2, officeWidth, officeSouth + 0.08 - officeZ);

  const officeWood = makeMat({ color: 0xdab685, roughness: 0.72 });
  part('LifeOfficeDesk', officeWood, 3.12, 0.78, 36.18, 1.18, 0.08, 0.62);
  for (const x of [2.62, 3.62]) part('LifeOfficeDeskLeg', officeWood, x, 0.37, 36.18, 0.07, 0.74, 0.54);
  part('LifeOfficeMonitorStand', officeFrame, 3.12, 0.925, 36.18, 0.09, 0.21, 0.08);
  part('LifeOfficeMonitor', black, 3.12, 1.20, 36.18, 0.54, 0.34, 0.08);
  part('LifeOfficeScreen', doorMat, 3.12, 1.20, 36.11, 0.48, 0.28, 0.016);
  part('LifeOfficeCabinet', trimMat, 3.75, 0.98, 37.86, 0.46, 1.96, 1.08);
  for (const z of [37.60, 38.12]) {
    part('LifeOfficeFileDoor', wallMat, 3.48, 1.00, z, 0.03, 1.84, 0.49);
    part('LifeOfficeFilePull', steel, 3.43, 1.00, z, 0.03, 0.20, 0.04);
  }
  part('LifeOfficeCeilingLamp', lampMat, 2.88, clearH - 0.06, 37.00, 1.12, 0.06, 0.12);
  for (const z of [36.67, 36.95]) {
    part('LifeOfficeExtinguisher', fireRed, 1.54, 0.31, z, 0.11, 0.62, 0.11, { ...dim, geometry: pipe });
    part('LifeOfficeExtinguisherHead', steel, 1.54, 0.67, z, 0.08, 0.10, 0.16);
  }
  block(1.54, 36.81, 0.22, 0.50);

  // 图 5 东厅天花板成排日光灯管与白色吸顶摇头电风扇。
  for (const fx of [-2.10, 1.25]) {
    for (const z of [37.4, 41.2, 44.6]) {
      const lightX = fx === 1.25 && z === 37.4 ? 1.00 : fx;
      addCeilingFan(lightX, z);
      part('EastCeilingLED', lampMat, lightX, clearH - 0.06, z - 0.95, 0.10, 0.06, 1.60);
    }
  }

  // 仅留两个入口；看台和北隔墙之间不再有穿入食堂的中门。
  addCollider?.(d.minX - 0.2, d.minX + 0.25, d.minZ, d.maxZ);
  addCollider?.(d.maxX - 0.25, d.maxX + 0.2, d.minZ, d.maxZ);
  addCollider?.(d.minX, d.maxX, d.maxZ - 0.35, d.maxZ + 0.15);
  addCollider?.(d.minX, west.minX, 32.35, 32.80);
  addCollider?.(west.maxX, east.minX, 32.35, 32.80);
  addCollider?.(east.maxX, d.maxX, 32.35, 32.80);

  for (const batch of batches.values()) {
    const { target, geometry, material, items } = batch;
    const mesh = addInstancedBatch(target, items[0].name, geometry, material, items, batch);
    mesh.userData.partNames = items.map((item) => item.name);
  }
  batches.clear();

  // 普通碰撞盒纵向贯穿整栋楼。桌椅、售货机与宿舍门墙只在所在楼层生效。
  const isBlocked = (x, z, r, y) => {
    if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) return false;
    const upstairs = y > d.floorYs[1] - 0.85;
    if (upstairs && z - r < d.minZ + 0.24) return true;
    if (!upstairs) {
      for (const [x0, x1, z0, z1] of diningBlocks) {
        if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) return true;
      }
    }
    // 梯井只有北端和南端平台能横向换道，防止从栏杆侧面跳到另一跑。
    for (const sx of d.stairXs) {
      const dx = Math.abs(x - sx);
      if (dx > d.stairOpeningHalfWidthX + r) continue;
      if (z > d.stairNorthZ && z < d.stairLandingZ - d.stairLandingDepth / 2) {
        if (dx < r + 0.08 || dx + r > d.stairOpeningHalfWidthX) return true;
        // 一楼没有下行跑，六楼没有上行跑，避免角色踏进没有台阶的井口。
        if (z < d.stairNorthZ + 0.4 && ((x > sx && y < d.baseY + 1.1)
          || (x < sx && y > d.floorYs.at(-1) - 1.1))) return true;
      }
      if (z >= d.stairLandingZ - d.stairLandingDepth / 2 && z < d.stairLandingZ + d.stairLandingDepth / 2) {
        return dx + r > d.stairOpeningHalfWidthX;
      }
      if (z >= d.stairLandingZ + d.stairLandingDepth / 2 && z < d.stairLandingZ + 0.9) return true;
      if (z <= d.stairLandingZ) return false;
    }
    return upstairs && z + r > roomWallZ - 0.2;
  };

  let visibleFloor = null;
  const update = (p) => {
    const floor = p ? dormitoryFloorAt(p.x, p.z, p.y) : -1;
    // 楼外及首层始终保留北墙、基座和入口，仅室内陈设与梯段按距离加载。
    const nearDoor = p && p.z >= d.minZ - 12 && p.z <= d.maxZ + 3
      && p.x >= d.minX - 5 && p.x <= d.maxX + 5;
    const view = floor < 0 && !nearDoor ? -2 : floor;
    if (view === visibleFloor) return false;
    visibleFloor = view;
    const outside = floor < 0;
    groundShell.visible = floor <= 0;
    floors.forEach((g, i) => { g.visible = outside ? nearDoor && i === 0 : i === floor || i === floor - 1; });
    flights.forEach((g, i) => { g.visible = outside ? nearDoor && i === 0 : i === floor || i === floor - 1; });
    tower.visible = outside;
    for (const shell of dormExteriorGroups) shell.visible = outside;
    dormRoofGroup.visible = outside;
    return true;
  };
  return { update, isBlocked };
}

// 梯段采用单位剖面，局部 +X 上行。首尾各半级高，首踏面避开地砖且脚底误差不超过半级。
function teachingFlightGeometry(steps) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.10);
  for (let i = 0; i < steps; i++) {
    const height = (i + 0.5) / steps;
    shape.lineTo(i / steps, height);
    shape.lineTo((i + 1) / steps, height);
  }
  shape.lineTo(1, 0.90);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geometry.translate(0, 0, -0.5);
  // 直接给实体朝下的连续斜面分配白漆，避免另铺重合的薄板。
  const normal = geometry.getAttribute('normal');
  geometry.clearGroups();
  let start = 0, material = 0;
  for (let i = 0; i < normal.count; i += 3) {
    const face = normal.getY(i) < -0.5 ? 1 : 0;
    if (face === material) continue;
    geometry.addGroup(start, i - start, material);
    start = i;
    material = face;
  }
  geometry.addGroup(start, normal.count - start, material);
  return geometry;
}

function buildTeachingStairs(parent, { wall, ceiling, steel, granite, red, floorTex }) {
  const t = SANYA_TEACHING;
  const grp = new THREE.Group();
  grp.name = 'Teaching_Stairs_1F_6F';
  parent.add(grp);
  const flights = [], posts = [], rails = [], pipes = [], lamps = [];
  const boxes = new Map();
  const block = (mat, x0, x1, y0, y1, z0, z1, alignEast = false) => {
    if (!boxes.has(mat)) boxes.set(mat, []);
    // 实例矩阵存为 Float32。先取实际中心再反算宽度，使半平台东沿和整层平台西沿紧接梯段。
    const cx = Math.fround((x0 + x1) / 2);
    const width = 2 * (alignEast ? x1 - cx : cx - x0);
    boxes.get(mat).push({
      position: [cx, (y0 + y1) / 2, (z0 + z1) / 2],
      scale: [width, y1 - y0, z1 - z0],
    });
  };
  // 同一根单位圆管按端点方向旋转、缩放，立柱和横杆在坡顶与坡脚精确相交。
  const rod = (items, x, y, z, dx, dy, dz, radius) => {
    const dir = new THREE.Vector3(dx, dy, dz);
    const length = dir.length();
    const rotation = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, dir.normalize());
    items.push({ position: [x + dx / 2, y + dy / 2, z + dz / 2],
      rotation: new THREE.Euler().setFromQuaternion(rotation).toArray(), scale: [radius, length, radius] });
  };
  const guard = (x, y, z, dx, dy, dz, count) => {
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      rod(posts, x + dx * u, y + dy * u - 0.08, z + dz * u, 0, 1.03, 0, 0.023);
    }
    for (const h of [0.26, 0.48, 0.70, 0.95]) {
      rod(rails, x, y + h, z, dx, dy, dz, h === 0.95 ? 0.034 : 0.013);
    }
  };
  const flight = (x, y, lane, dx, dy) => {
    const [z0, z1] = lane;
    flights.push({ position: [x, y, (z0 + z1) / 2], rotation: [0, dx < 0 ? Math.PI : 0, 0],
      scale: [Math.abs(dx), dy, z1 - z0] });
    for (const z of [z0 + 0.055, z1 - 0.055]) guard(x, y, z, dx, dy, 0, 6);
  };
  const landingSign = makeCampusNotice('文明校园', '楼梯安全', [
    ['上下楼梯靠右行', '慢步轻声', '礼让同行'], ['注意脚下', '不追逐', '不拥挤'],
  ], '#428e83');
  const signs = t.floorYs.slice(1).map((_, i) => makeMat({
    map: makeSignDataTexture(512, 168, (ctx, w, h) => {
      ctx.fillStyle = '#175a66'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9e6d9'; ctx.lineWidth = 4; ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 98px Arial'; ctx.fillText((i + 2) + 'F', 94, 86);
      ctx.font = 'bold 39px "Microsoft YaHei", sans-serif';
      ctx.fillText('楼上教室待施工', 330, 84);
    }), roughness: 0.78,
  }));
  for (const s of TEACHING_STAIRS) {
    const { entryX, upperX, landingMinX, maxX, minZ, maxZ, northRunZ, southRunZ } = s;
    const run = entryX - upperX, midZ = (minZ + maxZ) / 2;
    const innerNorth = minZ + 0.07, innerSouth = maxZ - 0.07;
    const top = t.stairTopY - 0.04;
    const tile = floorTex.clone();
    tile.repeat.set((maxX - entryX) / 0.72, (maxZ - minZ) / 0.72);
    tile.needsUpdate = true;
    const tileMat = makeMat({ map: tile, roughness: 0.32 });
    block(wall, landingMinX - 0.14, landingMinX, t.ceilingY, top, innerNorth, innerSouth);
    block(ceiling, landingMinX - 0.14, maxX, top, t.stairTopY, minZ - 0.07, maxZ + 0.07);
    rod(pipes, landingMinX + 0.10, t.floorY, minZ + 0.24, 0, top - t.floorY, 0, 0.065);
    // 一楼没有下行梯，六楼没有上行梯；只封不存在的那一跑。
    guard(entryX, t.floorY, southRunZ[0], 0, 0, southRunZ[1] - southRunZ[0], 3);
    guard(entryX, t.floorYs.at(-1), northRunZ[0], 0, 0, northRunZ[1] - northRunZ[0], 3);
    for (const [k, y] of t.floorYs.entries()) {
      const next = t.floorYs[k + 1];
      const underside = next === undefined ? top : next - 0.12;
      lamps.push({ position: [(entryX + maxX) / 2, underside - 0.012, midZ] });
      if (next !== undefined) {
        const halfY = (y + next) / 2;
        flight(entryX, y, northRunZ, -run, halfY - y);
        flight(upperX, halfY, southRunZ, run, next - halfY);
        block(granite, landingMinX, upperX, halfY - 0.17, halfY, innerNorth, innerSouth, true);
        block(steel, landingMinX, landingMinX + 0.04, halfY + 1.01, halfY + 1.99, midZ - 1.06, midZ + 1.06);
        addNoticeFace(grp, landingSign, landingMinX + 0.055, halfY + 1.5, midZ, 2.04, 0.90, Math.PI / 2);
      }
      if (!k) continue;
      block(ceiling, entryX, maxX, y - 0.12, y - 0.035, minZ, maxZ);
      block(tileMat, entryX, maxX, y - 0.035, y, minZ, maxZ);
      // 南北两侧留出走廊门洞，栏杆横跨门洞，标识正面朝向平台。
      const left = entryX + 0.36, right = maxX - 0.36;
      for (const side of [-1, 1]) {
        const z = side < 0 ? minZ : maxZ;
        block(wall, landingMinX - 0.14, entryX, y, next ?? top, z - 0.07, z + 0.07);
        block(wall, entryX, left, y, underside, z - 0.07, z + 0.07);
        block(wall, right, maxX, y, underside, z - 0.07, z + 0.07);
        if (underside > y + 2.36) block(wall, left, right, y + 2.36, underside, z - 0.07, z + 0.07);
        guard(left, y, z, right - left, 0, 0, 4);
        addNoticeFace(grp, signs[k - 1], (left + right) / 2, y + 0.72, z - side * 0.048,
          Math.min(right - left - 0.08, 1.46), 0.42, side < 0 ? 0 : Math.PI);
      }
    }
  }
  const tube = new THREE.CylinderGeometry(1, 1, 1, 12);
  addInstancedBatch(grp, 'Teaching_Flights', teachingFlightGeometry(t.stairSteps), [granite, ceiling], flights);
  addInstancedBatch(grp, 'Teaching_RailPosts', tube, steel, posts);
  addInstancedBatch(grp, 'Teaching_Handrails', tube, steel, rails);
  addInstancedBatch(grp, 'Teaching_FireRisers', tube, red, pipes);
  addInstancedBatch(grp, 'Teaching_CeilingLamps', new THREE.CylinderGeometry(0.20, 0.20, 0.024, 24),
    makeMat({ color: 0xffffff, emissive: 0xfffbea, emissiveIntensity: 0.65 }), lamps);
  const unitBox = new THREE.BoxGeometry();
  for (const [mat, items] of boxes) addInstancedBatch(grp, 'Teaching_StairStructure', unitBox, mat, items);
}

/** 首层西、北外墙独立于室内显隐；沿墙坐标在西面为 Z，在北面为 X。 */
function buildTeachingExterior(grp, wall, collider) {
  const { floorY, ceilingY, middleStair, northStair } = SANYA_TEACHING;
  const bottom = 1.615, shoulder = 6.26, top = 6.32;
  const frame = makeMat({ color: 0x536268, roughness: 0.84, metalness: 0 });
  const trim = makeMat({ color: 0xe3e7eb, roughness: 0.83 });
  const glass = makeMat({
    color: 0x6f9d95, roughness: 0.78, metalness: 0, transparent: true,
    opacity: 0.52, side: THREE.DoubleSide, depthWrite: false,
  });
  glass.userData._isWindowGlass = true;
  glass.forceSinglePass = true;

  const walls = [], frames = [], trims = [], panes = [];
  const strip = (items, west, axis, depth, a, b, low, high) => {
    const mid = (a + b) / 2, y = (low + high) / 2;
    items.push({
      position: west ? [axis, y, mid] : [mid, y, axis],
      scale: west ? [depth, high - low, b - a] : [b - a, high - low, depth],
    });
  };

  const facade = (west, axis, start, end, openings) => {
    const solid = (a, b, low, high) => strip(walls, west, axis, 0.18, a, b, low, high);
    let cursor = start;
    for (const [a, b, highWindow] of openings) {
      const sill = floorY + (highWindow ? 1.60 : 1.12);
      const head = floorY + (highWindow ? 2.65 : 2.76);
      solid(cursor, a, bottom, shoulder);
      solid(a, b, bottom, sill);
      solid(a, b, head, shoulder);
      cursor = b;

      const mid = (a + b) / 2, y = (sill + head) / 2;
      const rim = 0.08, left = a + rim, right = b - rim;
      const rail = (u0, u1, y0, y1, depth = 0.12) =>
        strip(frames, west, axis, depth, u0, u1, y0, y1);
      rail(a, left, sill, head);
      rail(right, b, sill, head);
      rail(left, right, sill, sill + rim);
      rail(left, right, head - rim, head);
      const lights = b - a < 2.6 ? 2 : 3;
      for (let i = 1; i < lights; i++) {
        const u = left + (right - left) * i / lights;
        rail(u - 0.025, u + 0.025, sill + rim, head - rim, 0.08);
      }
      rail(left, right, head - 0.36, head - 0.31);
      strip(trims, west, axis - 0.115, 0.09, a - 0.07, b + 0.07, sill - 0.10, sill - 0.025);

      // 单层双面玻璃嵌入框内 2cm，避免透明盒前后表面叠色。
      panes.push({
        position: west ? [axis, y, mid] : [mid, y, axis],
        rotation: [0, west ? -Math.PI / 2 : Math.PI, 0],
        scale: [b - a - 0.12, head - sill - 0.12, 1],
      });
    }
    solid(cursor, end, bottom, shoulder);
    // 碰撞覆盖整排窗，退台的两段在接头处各多留 1cm。
    if (west) collider(axis - 0.09, axis + 0.09, start - 0.01, end + 0.01);
    else collider(SANYA_TEACHING.northWing.minX, SANYA_TEACHING.northWing.maxX, axis - 0.09, axis + 0.09);
  };

  // 西排从北向南依次是高一（4、3、2、1、7）班和女厕，最后一项为高窗。
  facade(true, -69.33, -27.70, 16.54, [
    [-26.5, -23.8], [-22.8, -20.2],
    [-18.6, -15.9], [-14.9, -12.2],
    [-10.6, -7.9], [-6.9, -4.2],
    [-2.6, 0.1], [1.1, 3.8],
    [5.4, 8.1], [9.1, 11.8],
    [13.7, 15.3, true],
  ]);
  // 两段西墙的端面搭接 10cm，余下 8cm 形成退台封口。
  facade(true, -69.41, -45.96, -27.70, [
    [-44.5, -42.0, true], [-40.4, -37.9, true],
    [-35.8, -32.9], [-30.9, -28.2],
  ]);
  // 北面西端用 4cm 角块包住西墙端头，东端最后 1cm 与校训墙共用。
  strip(walls, false, -45.98, 0.04, -69.50, -69.32, bottom, shoulder);
  facade(false, -45.91, -69.32, -44.51, [
    [-67.8, -65.2, true], [-62.6, -60.0, true], [-57.4, -54.8, true],
    [-51.6, -48.8], [-47.8, -45.4],
  ]);

  // 西南角从首层端墙回接南突翼。墙顶 6cm 在腰线后退入 4cm，与蓝图咬合 2cm。
  strip(walls, true, -69.33, 0.18, 16.54, 17.08, bottom, top);
  strip(walls, true, -69.31, 0.14, -27.66, 16.54, shoulder, top);
  strip(walls, true, -69.39, 0.14, -45.82, -27.66, shoulder, top);
  strip(walls, false, -45.89, 0.14, -69.46, -44.47, shoulder, top);

  // 浅灰腰线外挑 6cm，端头与墙体、蓝图角柱错缝。东北翼南侧仅加线脚。
  strip(trims, true, -69.43, 0.10, -27.68, 17.105, 6.18, 6.34);
  strip(trims, true, -69.51, 0.10, -45.98, -27.68, 6.18, 6.34);
  strip(trims, false, -46.02, 0.08, -69.56, -44.45, 6.18, 6.34);
  strip(trims, false, -27.69, 0.10, -48.61, -44.45, 6.18, 6.34);

  // 门楼两端接上南北墙；梯间窗两侧只补顶板与原有外皮间的 5cm 高差。
  const closeEast = (x, z0, z1, high) =>
    strip(walls, true, x, 0.22, z0, z1, ceilingY - 0.04, high);
  closeEast(-48.52, -7.20, -6.76, top);
  closeEast(-48.52, 13.16, 13.34, top);
  closeEast(-48.58, -27.77, middleStair.minZ + 0.03, 5.08);
  closeEast(-48.58, middleStair.maxZ - 0.03, -7.17, 5.08);
  closeEast(-44.48, -37.20, northStair.minZ + 0.03, 5.08);
  closeEast(-44.48, northStair.maxZ - 0.03, -28.04, 5.08);

  const unit = new THREE.BoxGeometry();
  const batch = (name, mat, items, geometry = unit) => {
    const mesh = addInstancedBatch(grp, 'Teaching_1F_Exterior' + name, geometry, mat, items,
      { castShadow: true, receiveShadow: true });
    mesh.userData.noBuildingFade = true;
  };
  batch('Walls', wall, walls);
  batch('Frames', frame, frames);
  batch('Trim', trim, trims);
  batch('Glass', glass, panes, new THREE.PlaneGeometry());
}

/** 播音桌局部 +X 朝向操作员，显示器和桌麦均收在西窗台以下。 */
function buildTeachingBroadcastDesk(interior, { steel, black, red, blue, collider }) {
  const desk = new THREE.Group();
  desk.name = 'Teaching_1F_BroadcastDesk';
  desk.position.set(-68.4, SANYA_TEACHING.floorY, -29.6);
  interior.add(desk);
  const wood = makeMat({ color: 0xb88b60, roughness: 0.76 });
  const screen = makeMat({
    map: makeSignDataTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#142938'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 38; i++) {
        const level = 4 + 30 * Math.abs(Math.sin(i * 0.43) * Math.cos(i * 0.86));
        ctx.fillStyle = '#58d8bb'; ctx.fillRect(15 + i * 6, 54 - level, 4, level * 2);
      }
      ctx.fillStyle = '#7ac2e1'; ctx.fillRect(15, 103, 226, 5);
      ctx.fillStyle = '#ffc469'; ctx.fillRect(15, 103, 96, 5);
    }), roughness: 0.82,
  });
  landmarkBox(desk, wood, 0, 0.73, 0, 0.96, 0.06, 2.16);
  const neck = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.21, 0), new THREE.Vector3(0.18, 0.25, 0),
  ), 10, 0.009, 8, false);
  const foam = new THREE.SphereGeometry(0.035, 12, 8);
  for (const side of [-1, 1]) {
    landmarkBox(desk, wood, 0, 0.35, side * 0.97, 0.84, 0.70, 0.06);
    const z = side * 0.31;
    landmarkBox(desk, steel, -0.24, 0.81, z, 0.08, 0.10, 0.10);
    landmarkBox(desk, black, -0.24, 0.975, z, 0.055, 0.27, 0.50);
    addNoticeFace(desk, screen, -0.198, 0.975, z, 0.46, 0.23, Math.PI / 2);

    const micZ = side * 0.60;
    landmarkBox(desk, black, 0.17, 0.78, micZ, 0.16, 0.04, 0.12);
    const stem = new THREE.Mesh(neck, steel);
    stem.position.set(0.17, 0.80, micZ);
    const mic = new THREE.Mesh(foam, black);
    mic.position.set(0.35, 1.05, micZ);
    mic.scale.x = 1.7;
    mic.rotation.z = 0.22;
    desk.add(stem, mic);
  }
  // 八路推子和两色按键按材质合批。
  landmarkBox(desk, black, 0.19, 0.79, 0, 0.36, 0.06, 0.74);
  for (let i = 0; i < 8; i++) {
    const z = (i - 3.5) * 0.085;
    landmarkBox(desk, steel, 0.22, 0.824, z, 0.22, 0.008, 0.012);
    landmarkBox(desk, steel, 0.15 + (i * 3 % 5) * 0.035, 0.84, z, 0.026, 0.024, 0.056);
    landmarkBox(desk, i < 4 ? blue : red, 0.065, 0.83, z, 0.035, 0.02, 0.045);
  }
  batchLandmarkBoxes(desk);
  const { x, z } = desk.position;
  collider(x - 0.48, x + 0.48, z - 1.08, z + 1.08);
}

/** 北翼西窗下的直饮水机。以机背为 X 原点，柜门朝东。 */
function buildTeachingWaterDispenser(interior, { steel, black, red, blue, collider }) {
  const unit = new THREE.Group();
  unit.name = 'Teaching_1F_WaterDispenser';
  unit.position.set(-61.91, SANYA_TEACHING.floorY, -34.1);
  interior.add(unit);
  const brushed = makeMat({
    map: makeSignDataTexture(256, 128, (ctx, w, h) => {
      const shine = ctx.createLinearGradient(0, 0, w, 0);
      shine.addColorStop(0, '#a3b0b7'); shine.addColorStop(0.35, '#e1e9ec'); shine.addColorStop(1, '#aebbc3');
      ctx.fillStyle = shine; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let y = 0; y < h; y += 2) ctx.fillRect(32 * Math.sin(y), y, w, 1);
    }), roughness: 0.46, metalness: 0.52,
  });
  landmarkBox(unit, black, 0.23, 0.03, 0, 0.40, 0.06, 1.72);
  landmarkBox(unit, steel, 0.2175, 0.31, 0, 0.435, 0.50, 1.80);
  for (const side of [-1, 1]) {
    landmarkBox(unit, brushed, 0.455, 0.31, side * 0.445, 0.04, 0.46, 0.86);
    landmarkBox(unit, black, 0.4875, 0.35, side * 0.065, 0.025, 0.14, 0.024);
  }

  // 四边围出真实凹槽，黑色格栅低于前沿，龙头出水口对准槽内。
  landmarkBox(unit, steel, 0.24, 0.58, 0, 0.48, 0.04, 1.80);
  landmarkBox(unit, brushed, 0.075, 0.67, 0, 0.15, 0.14, 1.80);
  landmarkBox(unit, brushed, 0.4575, 0.67, 0, 0.045, 0.14, 1.80);
  for (const z of [-0.87, 0.87]) landmarkBox(unit, brushed, 0.2925, 0.67, z, 0.285, 0.14, 0.06);
  addInstancedBatch(unit, 'Teaching_WaterDrain', new THREE.BoxGeometry(0.285, 0.024, 0.036), black,
    Array.from({ length: 29 }, (_, i) => ({ position: [0.2925, 0.635, (i - 14) * 0.058] })));
  const label = makeSignDataTexture(768, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1267a5'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillText('校园直饮水 · 节约用水', w / 2, h / 2, w - 24);
  });
  addNoticeFace(unit, makeMat({ map: label, roughness: 0.78 }), 0.495, 0.67, 0, 1.56, 0.13, Math.PI / 2);

  // 半圆管最高点 = 0.919 + 0.105 + 0.016 = 1.04m，距窗台 8cm。
  const taps = [-0.56, 0, 0.56];
  addInstancedBatch(unit, 'Teaching_WaterNecks', new THREE.TorusGeometry(0.105, 0.016, 10, 20, Math.PI),
    steel, taps.map(z => ({ position: [0.21, 0.919, z] })));
  addInstancedBatch(unit, 'Teaching_WaterTaps', new THREE.CylinderGeometry(1, 1, 1, 12), steel,
    taps.flatMap(z => [
      { position: [0.105, 0.8295, z], scale: [0.016, 0.179, 0.016] },
      { position: [0.315, 0.889, z], scale: [0.019, 0.06, 0.019] },
      { position: [0.136, 0.80, z], scale: [0.032, 0.062, 0.032], rotation: [0, 0, Math.PI / 2] },
    ]));
  const dot = new THREE.CylinderGeometry(0.021, 0.021, 0.012, 16);
  for (const z of taps) {
    const indicator = new THREE.Mesh(dot, z > 0 ? red : blue);
    indicator.rotation.z = Math.PI / 2;
    indicator.position.set(0.173, 0.80, z);
    unit.add(indicator);
  }
  batchLandmarkBoxes(unit);
  collider(-61.95, -61.37, -35.05, -33.15);
}

/** 教学楼首层与双跑梯间，室内碰撞按玩家脚下高度分层。 */
function buildTeachingFirstFloor(parent) {
  const t = SANYA_TEACHING;
  const floorY = t.floorY;
  const ceilingY = t.ceilingY;
  const grp = new THREE.Group();
  grp.name = 'Sanya4_Teaching_FirstFloor';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const interior = new THREE.Group();
  interior.name = 'Teaching_1F_Interior';
  interior.userData.dynamic = true;
  interior.userData.noBuildingFade = true;
  grp.add(interior);

  const wall = makeMat({ color: 0xf6f7f4, roughness: 0.88 });
  const ceiling = makeMat({ color: 0xffffff, roughness: 0.82 });
  const halfTile = makeMat({ color: 0xe9f0ec, roughness: 0.70 });
  const beam = makeMat({ color: 0xffffff, roughness: 0.70 });
  const granite = makeMat({ color: 0xc9ced2, roughness: 0.86 });
  const mint = makeMat({ color: 0x8dbdb0, roughness: 0.58, metalness: 0.22 });
  const mintDark = makeMat({ color: 0x4d8c7c, roughness: 0.66, metalness: 0.12 });
  const darkGreen = makeMat({ color: 0x163f37, roughness: 0.66, metalness: 0.08 });
  const red = makeMat({ color: 0xb9282c, roughness: 0.62 });
  const steel = makeMat({ color: 0xb8c1c5, roughness: 0.42, metalness: 0.56 });
  const black = makeMat({ color: 0x20262b, roughness: 0.70 });
  const blue = makeMat({ color: 0x2d78b7, roughness: 0.56, metalness: 0.12 });
  const doorWood = makeMat({ color: 0x24564a, roughness: 0.78 });
  const glass = makeMat({ color: 0x9bd2d1, roughness: 0.78, metalness: 0.0, transparent: true, opacity: 0.34, side: THREE.DoubleSide });
  glass.userData._isWindowGlass = true;

  const floorTex = makeSignDataTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9c9ad';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b7a58d';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(8, 8, w - 16, h - 16);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(28, 54);
  const floorMat = makeMat({ map: floorTex, roughness: 0.32 });
  floorMat.userData._noUvCheck = true;

  const blocks = [];
  const box = (mat, x, y, z, w, h, d, cast = false, target = interior) => {
    const mesh = landmarkBox(target, mat, x, y, z, w, h, d, cast);
    mesh.userData.noBuildingFade = true;
    return mesh;
  };
  const illustratedFace = (x, y, z, w, h, draw, yaw = 0, density = 320, alphaTest = 0) => {
    const map = makeSignDataTexture(Math.round(w * density), Math.round(h * density), draw);
    addNoticeFace(interior, makeMat({ map, roughness: 0.82,
      ...(alphaTest > 0 ? { transparent: true, alphaTest } : {}) }), x, floorY + y, z, w, h, yaw);
  };
  const collider = (x0, x1, z0, z1) => {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    if (maxX - minX < 0.03 || maxZ - minZ < 0.03) return;
    // 世界静态碰撞没有 Y 轴；首层隔断只交给分层 isBlocked。
    blocks.push([minX, maxX, minZ, maxZ]);
  };
  const wallX = (x, z0, z1, y0 = floorY, y1 = ceilingY, mat = wall, register = true) => {
    box(mat, x, (y0 + y1) * 0.5, (z0 + z1) * 0.5, 0.14, y1 - y0, z1 - z0);
    if (register) collider(x - 0.08, x + 0.08, z0, z1);
  };
  const wallZ = (z, x0, x1, y0 = floorY, y1 = ceilingY, mat = wall, register = true) => {
    box(mat, (x0 + x1) * 0.5, (y0 + y1) * 0.5, z, x1 - x0, y1 - y0, 0.14);
    if (register) collider(x0, x1, z - 0.08, z + 0.08);
  };

  // 1F 地坪和顶板按两翼并集分块，接缝处只共享边线，不叠出共面板。
  // 楼板和梁在西墙内面止步，北边收进墙内，避免切面露在窗墙表面。
  const eastWing = { ...t.eastWing, minX: -69.24 };
  const northWing = {
    ...t.northWing, minX: -69.32, minZ: t.northWing.minZ + 0.04,
    maxX: t.northWing.maxX - 0.04,
  };
  box(floorMat, (eastWing.minX + eastWing.maxX) * 0.5, floorY - 0.035,
    (eastWing.minZ + eastWing.maxZ) * 0.5, eastWing.maxX - eastWing.minX,
    0.07, eastWing.maxZ - eastWing.minZ, false);
  box(floorMat, (northWing.minX + northWing.maxX) * 0.5, floorY - 0.035,
    (northWing.minZ + northWing.maxZ) * 0.5, northWing.maxX - northWing.minX,
    0.07, northWing.maxZ - northWing.minZ, false);
  // 西阶梯顶平台止于 X=-48.5，补齐与教学楼地坪之间的 10cm 接缝。
  const landing = t.westLanding;
  box(floorMat, (eastWing.maxX + landing.outerX) / 2, floorY - 0.035, (landing.minZ + landing.maxZ) / 2,
    landing.outerX - eastWing.maxX, 0.07, landing.maxZ - landing.minZ);
  // 井口向两端各多留 10cm。东端由二层平台收边；纵横梁也必须裁开。
  const addCeiling = (wing, stair, postXs, zs) => {
    const hole = { ...stair, minX: stair.landingMinX - 0.10, maxX: stair.entryX + 0.10 };
    const split = (mat, x0, x1, z0, z1, y, height) => {
      // 洞口东侧的白色板底和地砖由平台一次生成，避免楼面叠板。
      const cut = mat === ceiling ? { ...hole, maxX: wing.maxX } : hole;
      outsideOpening(x0, x1, z0, z1, cut, (a, b, c, d) => {
        box(mat, (a + b) / 2, y, (c + d) / 2, b - a, height, d - c);
      });
    };
    split(ceiling, wing.minX, wing.maxX, wing.minZ, wing.maxZ, ceilingY - 0.06, 0.12);
    let cursor = wing.minX;
    for (const x of postXs) {
      split(beam, x - 0.09, x + 0.09, wing.minZ + 0.16, wing.maxZ - 0.16, ceilingY - 0.21, 0.18);
      for (const z of zs) split(beam, cursor, x - 0.09, z - 0.09, z + 0.09, ceilingY - 0.21, 0.18);
      cursor = x + 0.09;
    }
    for (const z of zs) split(beam, cursor, wing.maxX, z - 0.09, z + 0.09, ceilingY - 0.21, 0.18);
  };
  addCeiling(eastWing, t.middleStair, [-68.9, -64.8, -60.4, -56.0, -51.4], [-24, -16, -8, 0, 8]);
  addCeiling(northWing, t.northStair, [-68.9, -64.8, -60.4, -56.0, -51.4, -46.0], [-43, -39, -35, -31]);

  // 两翼实心石材台基常显，边界留缝避开台阶背面、南端接缝和首层地坪。
  const plinthMat = makeMat({ color: 0xcbd1d6, roughness: 0.88 });
  const eastPlinth = box(plinthMat, -59.01, 0.831, -5.41, 20.78, 1.562, 44.58, true, grp);
  eastPlinth.name = 'Teaching_EastWing_SolidPlinth';
  const northPlinth = box(plinthMat, -57.01, 0.831, -36.86, 24.98, 1.562, 18.28, true, grp);
  northPlinth.name = 'Teaching_NorthWing_SolidPlinth';

  // 东北翼南露面封至上层蓝图底部内，保留北梯净空并避开值班室北墙。
  const neSouthWall = box(wall, -46.53, 3.9675, -27.91, 4.10, 4.705, 0.42, true, grp);
  neSouthWall.name = 'Teaching_NorthEast_SouthFacadeWall';
  collider(-48.60, -44.45, -28.15, -27.68);

  buildTeachingExterior(grp, wall, collider);

  // 高一(4)班与广播室共用隔墙，西端咬入退台 8cm，接到北翼西墙内面。
  wallZ(t.rooms.west.minZ - 0.07, northWing.minX, t.rooms.west.maxX - 0.07);
  wallZ(16.47, eastWing.minX, -48.61);
  wallX(-44.50, -45.93, -37.20, floorY, 5.05);
  // 两翼瓷砖随西墙退台，背面离墙 2cm，顶边低于窗台 4cm。
  for (const [x, z0, z1] of [[-69.21, -27.30, 16.25], [-69.29, -45.70, -27.50]]) {
    box(halfTile, x, floorY + 0.56, (z0 + z1) / 2, 0.02, 1.04, z1 - z0);
  }

  const redSign = (label, vertical = false) => {
    const chars = [...label];
    const map = makeSignDataTexture(vertical ? 96 : 96 * chars.length, vertical ? 96 * chars.length : 96, (ctx, w, h) => {
      ctx.fillStyle = '#b32127'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 72px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      chars.forEach((ch, i) => ctx.fillText(ch, vertical ? 48 : 48 + i * 96, vertical ? 48 + i * 96 : 48));
    });
    return makeMat({ map, roughness: 0.78 });
  };
  const makePlaque = (label, color = '#e2bd59') => {
    const tex = makeSignDataTexture(384, 96, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.font = '700 46px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, w * 0.5, h * 0.53, w - 18);
    });
    const mat = makeMat({ map: tex, transparent: true, alphaTest: 0.02, roughness: 0.46, metalness: 0.18 });
    mat.userData._noUvCheck = true;
    return mat;
  };
  const makeClassTexture = (label) => makeSignDataTexture(384, 96, (ctx, w, h) => {
    const n = label.match(/\((\d+)\)/)?.[1] ?? label.replace(/\D/g, '');
    ctx.fillStyle = '#263b4a'; ctx.fillRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(6, 6, w - 6, h - 6);
    gradient.addColorStop(0, '#d6f2ff'); gradient.addColorStop(0.52, '#f4fbff'); gradient.addColorStop(1, '#9ed5f3');
    ctx.fillStyle = gradient; ctx.fillRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#246eaa'; ctx.font = '700 29px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`高一年级(${n})班`, w * 0.5, 31, w - 14);
    ctx.font = '500 19px Arial'; ctx.fillText(`Class ${n}, Senior 1`, w * 0.5, 68, w - 16);
  });

  // 红纸与金字共用一张贴花，贴在全开的门扇朝门洞的一面。
  const blessing = makeMat({
    map: makeSignDataTexture(192, 192, (ctx, w, h) => {
      ctx.fillStyle = '#b9282c';
      ctx.beginPath();
      ctx.moveTo(96, 0); ctx.lineTo(w, 96); ctx.lineTo(96, h); ctx.lineTo(0, 96);
      ctx.fill();
      ctx.fillStyle = '#f3d66d';
      ctx.font = 'bold 88px KaiTi, STKaiti, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('福', 96, 98);
    }),
    alphaTest: 0.4, roughness: 0.82,
  });
  // 亮窗菱格只绘制格条，透空处保留室内视线。
  const grille = makeMat({
    map: makeSignDataTexture(288, 192, (ctx, w, h) => {
      ctx.strokeStyle = '#b8c1c5'; ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = -h; i <= w + h; i += 72) {
        ctx.moveTo(i, 0); ctx.lineTo(i + h, h);
        ctx.moveTo(i, 0); ctx.lineTo(i - h, h);
      }
      ctx.stroke();
    }),
    alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78,
  });
  const motto = redSign('勤学善思');
  const couplets = [redSign('书山有路勤为径', true), redSign('学海无涯苦作舟', true)];
  const classroomFacade = ({ x, z0, z1, label, roomSide }) => {
    const corridorDir = roomSide === 'west' ? 1 : -1;
    const roomDir = -corridorDir;
    const doorWidth = 0.94;
    const doorHalf = doorWidth * 0.5;
    const doorCenters = roomSide === 'east' ? [z0 + 0.76, z1 - 0.76] : [z0 + 0.78, z1 - 0.78];
    const gapCenter = (z0 + z1) * 0.5;
    // 短开间两侧各让出 14cm 门垛，窗宽只取两门之间的实际余量。
    const windowWidth = Math.min(3.80, doorCenters[1] - doorCenters[0] - doorWidth - 0.28);
    const windowHalf = windowWidth * 0.5;
    const windowZ0 = gapCenter - windowHalf;
    const windowZ1 = gapCenter + windowHalf;
    const roomMotto = label === '高一(7)班' ? redSign('勤学笃行') : motto;
    const openingRuns = [
      ...doorCenters.map((center) => ({ z0: center - doorHalf, z1: center + doorHalf, kind: 'door', center })),
      { z0: windowZ0, z1: windowZ1, kind: 'window', center: gapCenter },
    ].sort((a, b) => a.z0 - b.z0);
    let cursor = z0;
    for (const opening of openingRuns) {
      if (opening.z0 > cursor + 0.04) wallX(x, cursor, opening.z0, floorY, ceilingY, wall, true);
      if (opening.kind === 'door') {
        const doorTop = floorY + 2.25;
        const grilleTop = floorY + 2.92;
        wallX(x, opening.z0, opening.z1, grilleTop + 0.08, ceilingY, wall, false);
        for (const edge of [-1, 1]) {
          box(darkGreen, x + corridorDir * 0.025, floorY + 1.16, opening.center + edge * doorHalf,
            0.10, 2.28, 0.07);
        }
        box(darkGreen, x, grilleTop + 0.04, opening.center, 0.15, 0.08, doorWidth);
        // 亮窗只由细框分格，不在可通行的 0.94m 门洞内放实心门板。
        const grilleMidY = (doorTop + grilleTop) * 0.5;
        for (const edge of [-1, 1]) box(steel, x + corridorDir * 0.035, grilleMidY,
          opening.center + edge * (doorHalf - 0.025), 0.045, grilleTop - doorTop, 0.035, false);
        for (const y of [doorTop + 0.03, grilleMidY, grilleTop - 0.03]) {
          box(steel, x + corridorDir * 0.035, y, opening.center, 0.045, 0.035, doorWidth - 0.085, false);
        }
        const yaw = corridorDir * Math.PI / 2;
        addNoticeFace(interior, grille, x, grilleMidY, opening.center, doorWidth - 0.09, grilleTop - doorTop - 0.08, yaw);
        if (roomSide === 'west') {
          addNoticeFace(interior, roomMotto, x + 0.085, floorY + 3.13, opening.center, 0.94, 0.22, yaw);
          for (const side of [-1, 1]) addNoticeFace(interior, couplets[(side + 1) / 2],
            x + 0.085, floorY + 1.20, opening.center + side * 0.61, 0.15, 1.82, yaw);
        }
        // 每间教室的前后两扇门均向室内开足 90°，门宽直接沿 X 布置。
        const doorLeafWidth = doorWidth - 0.10;
        const leaf = box(doorWood, x + roomDir * (doorLeafWidth * 0.5), floorY + 1.13,
          opening.z0 + 0.035, doorLeafWidth, 2.16, 0.06);
        addNoticeFace(leaf, blessing, 0, 0.49, 0.033, 0.38, 0.38);
      } else {
        const sillY = floorY + 1.50;
        const headY = floorY + 2.78;
        // 西排矮柜嵌入窗台，柜门朝走廊，通道一侧不突出墙面。
        const sillX = roomSide === 'west' ? x - 0.36 : x;
        wallX(sillX, opening.z0, opening.z1, floorY, sillY);
        if (roomSide === 'west') {
          collider(x - 0.30, x + 0.07, opening.z0, opening.z1);
          box(mint, x - 0.12, floorY + 0.53, gapCenter, 0.33, 1.04, windowWidth);
          box(wall, x - 0.11, floorY + 1.275, gapCenter, 0.36, 0.45, windowWidth);
          for (let i = 0; i < 8; i++) {
            const z = windowZ0 + (i + 0.5) * windowWidth / 8;
            box(mintDark, x + 0.055, floorY + 0.52, z, 0.018, 0.97, windowWidth / 8 - 0.02);
            box(steel, x + 0.075, floorY + 0.78, z, 0.02, 0.035, 0.12);
          }
          const binZ = windowZ0 - 0.29;
          box(doorWood, x + 0.27, floorY + 0.32, binZ, 0.36, 0.64, 0.36);
          box(doorWood, x + 0.27, floorY + 0.68, binZ, 0.39, 0.08, 0.39);
          collider(x + 0.08, x + 0.46, binZ - 0.19, binZ + 0.19);
        }
        wallX(x, opening.z0, opening.z1, headY, ceilingY, wall, false);
        box(glass, x + corridorDir * 0.012, (sillY + headY) * 0.5, opening.center,
          0.035, headY - sillY - 0.10, opening.z1 - opening.z0 - 0.10, false);
        for (const edge of [-1, 1]) box(steel, x + corridorDir * 0.04, (sillY + headY) * 0.5,
          opening.center + edge * (windowHalf - 0.03), 0.055, headY - sillY, 0.055, false);
        for (const y of [sillY + 0.03, headY - 0.03]) {
          box(steel, x + corridorDir * 0.04, y, opening.center, 0.055, 0.055, windowWidth - 0.115, false);
        }
        box(steel, x + corridorDir * 0.04, (sillY + headY) * 0.5, opening.center,
          0.055, headY - sillY - 0.115, 0.045, false);
      }
      cursor = opening.z1;
    }
    if (z1 > cursor + 0.04) wallX(x, cursor, z1, floorY, ceilingY, wall, true);

    // 班牌两面共享正常 UV，朝向相反，不再二次镜像。
    const boardX = x + corridorDir * 0.28;
    const boardY = floorY + 2.34;
    const boardZ = windowZ1 + 0.07;
    box(black, boardX, boardY, boardZ, 0.42, 0.42, 0.10);
    const faceMat = makeMat({ map: makeClassTexture(label), roughness: 0.62 });
    faceMat.userData._noUvCheck = true;
    addNoticeFace(interior, faceMat, boardX, boardY, boardZ + 0.058, 0.38, 0.34, 0);
    addNoticeFace(interior, faceMat, boardX, boardY, boardZ - 0.058, 0.38, 0.34, Math.PI);
  };

  // 两排均按南至北列出；相邻教室共用隔墙。
  const westRooms = [
    ['高一(7)班', 4.6, 12.6], ['高一(1)班', -3.4, 4.6], ['高一(2)班', -11.4, -3.4],
    ['高一(3)班', -19.4, -11.4], ['高一(4)班', -27.3, -19.4],
  ];
  const eastRooms = [
    ['高一(5)班', -21.4, -16.55], ['高一(6)班', -27.0, -21.4],
  ];
  const westX = t.rooms.west.maxX, eastX = t.rooms.east.minX;
  const eastX0 = eastX + 0.07, eastX1 = -48.75;
  const blackboard = makeMat({ color: 0x263e39, roughness: 0.75 });
  for (const [roomSide, x, rooms] of [['west', westX, westRooms], ['east', eastX, eastRooms]]) {
    for (const [label, z0, z1] of rooms) {
      classroomFacade({ x, z0, z1, label, roomSide });
      const west = roomSide === 'west';
      wallZ(z1, west ? eastWing.minX : eastX0, west ? westX - 0.07 : eastX1);
      box(blackboard, west ? -65.6 : -53.8, floorY + 1.90, z1 - 0.10, 2.35, 1.42, 0.05);
    }
  }
  // 循环只建各班南墙；高一(6)班北墙接到走廊和东窗间墙的内面。
  wallZ(-27.0, eastX0, eastX1);

  // 广播室：西墙沿用常显窗墙，东墙从北到南依次为观察窗和内开门。
  {
    const window0 = -30.80, window1 = -29.10, windowZ = (window0 + window1) / 2;
    const door0 = -28.72, door1 = -27.78, doorZ = (door0 + door1) / 2;
    const doorWidth = door1 - door0, jamb = 0.06, eastYaw = Math.PI / 2;
    const sillY = floorY + 1.25, headY = floorY + 2.65;
    wallZ(-31.4, northWing.minX, westX - 0.07);
    wallX(westX, -31.4, window0);
    wallX(westX, window0, window1, floorY, sillY);
    wallX(westX, window0, window1, headY, ceilingY, wall, false);
    wallX(westX, window1, door0 - jamb);
    wallX(westX, door1 + jamb, t.rooms.west.minZ);
    for (const z of [window0 + 0.03, window1 - 0.03]) {
      box(steel, westX, (sillY + headY) / 2, z, 0.10, headY - sillY, 0.06);
    }
    for (const y of [sillY + 0.03, headY - 0.03]) {
      box(steel, westX, y, windowZ, 0.10, 0.06, window1 - window0 - 0.12);
    }
    addNoticeFace(interior, glass, westX, (sillY + headY) / 2, windowZ,
      window1 - window0 - 0.10, headY - sillY - 0.10, eastYaw);

    // 门框和向西开足 90° 的木门均在净宽之外；亮窗与过梁不注册地面碰撞。
    const frameTop = floorY + 2.82;
    wallX(westX, door0 - jamb, door0, floorY, frameTop, darkGreen);
    wallX(westX, door1, door1 + jamb, floorY, frameTop, darkGreen);
    wallX(westX, door0 - jamb, door1 + jamb, frameTop, ceilingY, wall, false);
    for (const y of [floorY + 2.24, frameTop - 0.03]) {
      box(darkGreen, westX, y, doorZ, 0.14, 0.06, doorWidth);
    }
    addNoticeFace(interior, glass, westX - 0.025, floorY + 2.515, doorZ, doorWidth, 0.49, eastYaw);
    addNoticeFace(interior, grille, westX + 0.025, floorY + 2.515, doorZ, doorWidth, 0.49, eastYaw);
    const hingeX = westX - 0.07;
    box(doorWood, hingeX - doorWidth / 2, floorY + 1.12, door0 - jamb / 2, doorWidth, 2.18, jamb);
    collider(hingeX - doorWidth, hingeX, door0 - jamb, door0);
    box(darkGreen, westX + 0.09, floorY + 3.01, doorZ, 0.04, 0.32, 0.88);
    addNoticeFace(interior, redSign('广播室'), westX + 0.125, floorY + 3.01, doorZ, 0.84, 0.28, eastYaw);
  }
  buildTeachingBroadcastDesk(interior, { steel, black, red, blue, collider });
  buildTeachingWaterDispenser(interior, { steel, black, red, blue, collider });
  // 广播室北侧至男厕南墙之间拉平成一条 X=-62.0 的无窗西墙。
  wallX(westX, -36.73, -31.40);

  // 独立卫生间：门扇贴室内侧，遮挡墙在入口后方，留出侧向绕行空间。
  const restroom = (label, x, z0, z1, dir) => {
    const z = (z0 + z1) / 2, half = 0.48;
    wallX(x, z0, z - half);
    wallX(x, z + half, z1);
    wallX(x, z - half, z + half, floorY + 2.30, ceilingY, wall, false);
    for (const edge of [-1, 1]) box(darkGreen, x + dir * 0.05, floorY + 1.16,
      z + edge * half, 0.10, 2.28, 0.07);
    box(darkGreen, x - dir * 0.45, floorY + 1.12, z - half + 0.035, 0.84, 2.14, 0.055);
    addNoticeFace(interior, redSign(label), x + dir * 0.10, floorY + 2.62, z, 0.42, 0.42, dir * Math.PI / 2);
    // 男厕净深较小，隔断靠北收口，在南端留出 0.83m 绕行净宽。
    wallX(x - dir * 1.60, z0 + 0.07, z + 0.10, floorY, floorY + 2.20);
  };
  restroom('女', westX, 12.6, 16.4, 1);

  // 办公室北面开门，西侧与走廊分隔，后区保留内部通道。
  const officeZ = -1.6;
  wallX(eastX, officeZ, 16.4);
  wallZ(6.5, eastX0, -53.0);
  wallZ(6.5, -51.6, eastX1);
  // 办公室北墙按实拍顺序分成双单门、双大窗和连续墙垛。
  const officeWindows = [
    { x0: -56.43, x1: -54.85 },
    { x0: -54.15, x1: -51.85 },
  ];
  const officeDoors = [
    { x0: -57.65, x1: -56.65, hingeX: -57.61 },
    { x0: -50.70, x1: -49.70, hingeX: -49.74 },
  ];
  for (const [x0, x1] of [
    [eastX0, -57.65], [-56.65, -56.43], [-54.85, -54.15],
    [-51.85, -50.70], [-49.70, eastX1],
  ]) wallZ(officeZ, x0, x1);

  const officeSillY = floorY + 1.15;
  const officeHeadY = floorY + 2.68;
  for (const { x0, x1 } of officeWindows) {
    wallZ(officeZ, x0, x1, floorY, officeSillY, wall, true);
    wallZ(officeZ, x0, x1, officeHeadY, ceilingY, wall, false);
    const midX = (x0 + x1) * 0.5;
    const transomY = officeHeadY - 0.48;
    const outerFrameZ = officeZ - 0.12;
    const crossbarZ = officeZ - 0.08;
    const centerBarZ = officeZ - 0.04;
    const paneZ = officeZ;
    // 外框、横挺、竖挺、玻璃四层错开，玻璃均沿用低反射 glass 材质。
    for (const x of [x0 + 0.03, x1 - 0.03]) {
      box(steel, x, (officeSillY + officeHeadY) * 0.5, outerFrameZ,
        0.06, officeHeadY - officeSillY, 0.04, false);
    }
    for (const y of [officeSillY + 0.03, officeHeadY - 0.03]) {
      box(steel, midX, y, crossbarZ, x1 - x0, 0.06, 0.04, false);
    }
    box(steel, midX, transomY, crossbarZ, x1 - x0 - 0.06, 0.04, 0.04, false);
    box(steel, midX, (officeSillY + officeHeadY) * 0.5, centerBarZ,
      0.032, officeHeadY - officeSillY - 0.12, 0.04, false);
    const left0 = x0 + 0.09, left1 = midX - 0.035;
    const right0 = midX + 0.035, right1 = x1 - 0.09;
    const lower0 = officeSillY + 0.09, lower1 = transomY - 0.04;
    const upper0 = transomY + 0.04, upper1 = officeHeadY - 0.09;
    for (const [paneX0, paneX1] of [[left0, left1], [right0, right1]]) {
      for (const [paneY0, paneY1] of [[lower0, lower1], [upper0, upper1]]) {
        box(glass, (paneX0 + paneX1) * 0.5, (paneY0 + paneY1) * 0.5, paneZ,
          paneX1 - paneX0, paneY1 - paneY0, 0.025, false);
      }
    }
  }

  const officeDoorCarve = makeMat({
    map: makeSignDataTexture(256, 384, (ctx, w, h) => {
      ctx.fillStyle = '#1f4b40'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c5a66e'; ctx.lineWidth = 9; ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = '#6c8d78'; ctx.lineWidth = 5;
      ctx.strokeRect(w * 0.18, h * 0.08, w * 0.64, h * 0.38);
      ctx.strokeRect(w * 0.18, h * 0.54, w * 0.64, h * 0.36);
      ctx.beginPath(); ctx.moveTo(w * 0.50, h * 0.08); ctx.lineTo(w * 0.50, h * 0.46);
      ctx.moveTo(w * 0.50, h * 0.54); ctx.lineTo(w * 0.50, h * 0.90); ctx.stroke();
    }), roughness: 0.86,
  });
  for (const { x0, x1, hingeX } of officeDoors) {
    const transomLowY = floorY + 2.25;
    const transomHighY = floorY + 2.92;
    // 侧框压在洞口外缘，不缩小 1.00m 净门宽；上方过梁不注册地面碰撞。
    for (const x of [x0 - 0.03, x1 + 0.03]) {
      box(darkGreen, x, floorY + 1.14, officeZ - 0.12, 0.06, 2.28, 0.06);
    }
    box(darkGreen, (x0 + x1) * 0.5, floorY + 2.94, officeZ,
      x1 - x0, 0.04, 0.05, false);
    wallZ(officeZ, x0, x1, floorY + 2.96, ceilingY, wall, false);
    for (const x of [x0 + 0.035, x1 - 0.035, (x0 + x1) * 0.5]) {
      box(steel, x, (transomLowY + transomHighY) * 0.5, officeZ - 0.12,
        0.035, transomHighY - transomLowY, 0.04, false);
    }
    for (const y of [transomLowY + 0.025, transomHighY - 0.025,
      (transomLowY + transomHighY) * 0.5]) {
      box(steel, (x0 + x1) * 0.5, y, officeZ - 0.105,
        x1 - x0 - 0.07, 0.035, 0.025, false);
    }
    addNoticeFace(interior, grille, (x0 + x1) * 0.5, floorY + 2.585,
      officeZ - 0.16, x1 - x0 - 0.10, 0.59, Math.PI);

    // 木门扇沿 +Z 完全打开，净通行宽度不被门扇占用。
    const leafZ = officeZ + 0.48;
    box(doorWood, hingeX, floorY + 1.08, leafZ, 0.06, 2.16, 0.88);
    const faceSide = hingeX < -55 ? 1 : -1;
    addNoticeFace(interior, officeDoorCarve, hingeX + faceSide * 0.055,
      floorY + 1.08, leafZ, 0.70, 1.82, faceSide > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  for (const x of [-57.15, -50.20]) {
    illustratedFace(x, 3.16, officeZ - 0.12, 0.62, 0.20, (ctx, w, h) => {
      ctx.fillStyle = '#fbfaf4'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#24564a'; ctx.lineWidth = Math.max(2, Math.round(h * 0.06));
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#24564a';
      ctx.font = 'bold ' + Math.floor(h * 0.48) + 'px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('办公室', w * 0.5, h * 0.52);
    }, Math.PI);
  }
  // 中楼梯两侧各留 2m 净开口，过梁不注册地面碰撞。
  const middle = t.middleStair;
  for (const z of [middle.minZ, middle.maxZ]) {
    wallZ(z, eastX0, -51.2);
    wallZ(z, -49.2, middle.maxX - 0.15);
    wallZ(z, -51.2, -49.2, floorY + 2.45, ceilingY, wall, false);
  }
  // 北梯首层东侧通向区域③，西侧梯段与过厅隔开。
  const north = t.northStair;
  for (const z of [north.minZ, north.maxZ]) wallZ(z, north.landingMinX - 0.12, north.entryX);
  for (const s of TEACHING_STAIRS) {
    wallX(s.landingMinX - 0.07, s.minZ + 0.07, s.maxZ - 0.07);
  }
  // 封平高一(6)班北墙与北楼梯南墙之间的 1.2m 夹道，不触碰楼梯内部或东侧入口。
  wallX(-52.87, -28.13, -27.07);

  const eastOpenings = [
    ...eastRooms.slice(0, 2).map(([, z0, z1]) => ({ z0: z0 + 0.28, z1: z1 - 0.28, kind: 'window' })),
    { z0: -16.3, z1: -12.1, kind: 'main' },
    { z0: -11.1, z1: -8.3, kind: 'stair' },
    { z0: landing.minZ, z1: landing.maxZ, kind: 'open' },
  ].sort((a, b) => a.z0 - b.z0);
  let eastCursor = -28.12;
  for (const opening of eastOpenings) {
    if (opening.z0 > eastCursor + 0.04) wallX(-48.68, eastCursor, opening.z0, floorY, ceilingY, wall, true);
    if (opening.kind === 'main') {
      // 金字直接落在门洞上方的白墙，不另加标牌底板。
      wallX(-48.68, opening.z0, opening.z1, floorY + 2.38, ceilingY, wall, false);
    } else if (opening.kind === 'stair') {
      wallX(-48.68, opening.z0, opening.z1, floorY + 2.82, ceilingY, wall, false);
      for (const edge of [opening.z0, opening.z1]) box(steel, -48.60, floorY + 1.40, edge,
        0.055, 2.80, 0.055, false);
      box(steel, -48.60, floorY + 2.82, (opening.z0 + opening.z1) * 0.5,
        0.055, 0.055, opening.z1 - opening.z0, false);
    } else if (opening.kind === 'door') {
      const lintelBottom = floorY + 2.60;
      wallX(-48.68, opening.z0, opening.z1, lintelBottom, ceilingY, wall, false);
      for (const edge of [opening.z0 - 0.045, opening.z1 + 0.045]) {
        box(wall, -48.56, floorY + 1.30, edge, 0.10, 2.60, 0.09);
      }
      box(wall, -48.60, floorY + 2.55, (opening.z0 + opening.z1) * 0.5, 0.16, 0.10, opening.z1 - opening.z0, false);
    } else if (opening.kind === 'window') {
      const sillY = floorY + 1.05, headY = floorY + 2.62;
      wallX(-48.68, opening.z0, opening.z1, floorY, sillY, wall, true);
      wallX(-48.68, opening.z0, opening.z1, headY, ceilingY, wall, true);
      const paneW = opening.z1 - opening.z0 - 0.12;
      box(glass, -48.59, (sillY + headY) * 0.5, (opening.z0 + opening.z1) * 0.5,
        0.035, headY - sillY - 0.10, paneW, false);
      for (const edge of [-1, 1]) box(wall, -48.59, (sillY + headY) * 0.5,
        (opening.z0 + opening.z1) * 0.5 + edge * (paneW * 0.5), 0.08, headY - sillY, 0.08, false);
      for (const y of [sillY + 0.02, headY - 0.02]) box(wall, -48.59, y,
        (opening.z0 + opening.z1) * 0.5, 0.08, 0.06, paneW - 0.08, false);
    }
    eastCursor = opening.z1;
  }
  if (eastCursor < 16.4) wallX(-48.68, eastCursor, 16.4, floorY, ceilingY, wall, true);
  // 东外墙与东北翼南露面之间补角封块，端部离 -28.12/-27.70 各留 1cm。
  box(wall, -48.595, (floorY + ceilingY) * 0.5, -27.91, 0.05, ceilingY - floorY, 0.40);

  // 东北翼外墙分段形成两扇真实门洞；门洞上口保留 2F 楼板与外立面。
  const neFaceInnerX = -44.50;
  const neWallRuns = [
    [-37.20, -36.20], [-33.40, -31.40], [-28.60, -28.10],
  ];
  // 南端短墙嵌入新南墙 2cm，消除原 Z=-27.70 的重叠端面。
  for (const [z0, z1] of neWallRuns) wallX(neFaceInnerX, z0, z1, floorY, 5.05);
  for (const [z0, z1] of [[-36.20, -33.40], [-31.40, -28.60]]) {
    wallX(neFaceInnerX, z0, z1, 4.94, 5.05, wall, false);
  }
  // 门洞立边只占柱侧余量，两个净开口分别为 2.8m；碰撞由外侧花岗岩柱单独注册。
  for (const z of [-36.20, -33.40, -31.40, -28.60]) {
    box(granite, neFaceInnerX - 0.08, floorY + 1.65, z, 0.24, 3.30, 0.16, true);
  }
  addNoticeFace(interior, grille, neFaceInnerX - 0.07, floorY + 2.85, -34.80,
    2.50, 0.68, Math.PI / 2);

  // 男厕与高一(8)班共用一道隔墙，两个房间均朝区域③过厅开门。
  const northInnerZ = t.northWing.minZ + 0.18;
  wallX(-52.8, northInnerZ, -36.8);
  wallZ(-36.8, -69.25, -56.05);
  wallZ(-36.8, -56.05, -54.75, floorY + 2.36, ceilingY, wall, false);
  wallZ(-36.8, -54.75, -52.87);
  addNoticeFace(interior, redSign('男'), -55.40, floorY + 2.58, -36.70, 0.36, 0.36, 0);
  const wetSign = makeMat({
    map: makeSignDataTexture(864, 480, (ctx, w, h) => {
      ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b9282c'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#f2c84b';
      ctx.beginPath(); ctx.moveTo(w * 0.18, h * 0.20); ctx.lineTo(w * 0.04, h * 0.78);
      ctx.lineTo(w * 0.32, h * 0.78); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b9282c'; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = '#b9282c'; ctx.lineWidth = 14; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.18, h * 0.39); ctx.lineTo(w * 0.18, h * 0.57); ctx.stroke();
      ctx.fillStyle = '#b9282c'; ctx.beginPath(); ctx.arc(w * 0.18, h * 0.67, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9282c'; ctx.font = 'bold 78px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('\u5730\u9762\u6e7f\u6ed1', w * 0.64, h * 0.38, w * 0.60);
      ctx.fillText('\u6ce8\u610f\u5b89\u5168', w * 0.64, h * 0.64, w * 0.60);
    }), roughness: 0.82,
  });
  addNoticeFace(interior, wetSign, -56.40, floorY + 2.08, -36.70, 0.54, 0.30, 0);
  // 门洞后的三段折形挡墙保留侧向绕行空间。
  wallX(-54.75, -39.50, -36.87, floorY, ceilingY);
  wallZ(-39.50, -57.80, -54.75, floorY, ceilingY);
  wallX(-56.05, -38.10, -36.87, floorY, ceilingY);
  const restroomDivider = makeMat({ color: 0xd8dde0, roughness: 0.84 });
  const dividerY = floorY + 2.05 / 2;
  box(restroomDivider, -67.25, dividerY, -45.78, 1.90, 2.05, 0.03);
  box(restroomDivider, -68.20, dividerY, -44.795, 0.05, 2.05, 1.89);
  box(restroomDivider, -66.30, dividerY, -44.795, 0.05, 2.05, 1.89);

  // 高一(8)班南墙从西向东为后门、长窗、前门。
  const northClass = t.rooms.northClass;
  wallX(northClass.maxX, northInnerZ, northClass.maxZ);
  const classWallZ = -36.8;
  const rearDoor = { x0: -52.32, x1: -51.38 };
  const frontDoor = { x0: -46.62, x1: -45.68 };
  const windowX0 = -50.85, windowX1 = -47.15, windowX = -49.00;
  wallZ(classWallZ, -52.73, rearDoor.x0);
  wallZ(classWallZ, rearDoor.x1, windowX0);
  wallZ(classWallZ, windowX1, frontDoor.x0);
  wallZ(classWallZ, frontDoor.x1, -44.57);

  const sillY = floorY + 1.45, headY = floorY + 2.78;
  wallZ(classWallZ, windowX0, windowX1, floorY, sillY);
  wallZ(classWallZ, windowX0, windowX1, headY, ceilingY, wall, false);
  const windowY = (sillY + headY) * 0.5, windowZ = -36.78;
  const frameBar = 0.05, mullionWidth = 0.045;
  const clearW = windowX1 - windowX0 - 2 * frameBar;
  const clearH = headY - sillY - 2 * frameBar;
  const paneW = (clearW - mullionWidth) * 0.5;
  for (const x of [windowX0 + frameBar / 2, windowX1 - frameBar / 2]) {
    box(steel, x, windowY, windowZ, frameBar, headY - sillY, 0.07, false);
  }
  for (const y of [sillY + frameBar / 2, headY - frameBar / 2]) {
    box(steel, windowX, y, windowZ, clearW, frameBar, 0.07, false);
  }
  for (const side of [-1, 1]) {
    box(glass, windowX + side * (paneW + mullionWidth) * 0.5, windowY, windowZ,
      paneW, clearH, 0.035, false);
  }
  // 居中竖挺比外框薄，窗内外两面均不共面。
  box(steel, windowX, windowY, windowZ, mullionWidth, clearH, 0.05, false);

  const doorTop = floorY + 2.25, grilleTop = floorY + 2.92;
  const grilleMidY = (doorTop + grilleTop) * 0.5;
  const leafZ = -37.25;
  for (const { x0, x1 } of [rearDoor, frontDoor]) {
    const center = (x0 + x1) * 0.5, doorWidth = x1 - x0;
    wallZ(classWallZ, x0, x1, floorY + 2.96, ceilingY, wall, false);
    for (const x of [x0, x1]) {
      box(darkGreen, x, floorY + 1.14, classWallZ + 0.025, 0.07, 2.28, 0.10);
    }
    box(darkGreen, center, floorY + 2.94, classWallZ, doorWidth, 0.04, 0.15);
    for (const x of [x0 + 0.025, x1 - 0.025]) {
      box(steel, x, grilleMidY, classWallZ + 0.035, 0.035, grilleTop - doorTop, 0.045, false);
    }
    for (const y of [doorTop + 0.03, grilleMidY, grilleTop - 0.03]) {
      box(steel, center, y, classWallZ + 0.035, doorWidth - 0.085, 0.035, 0.045, false);
    }
    addNoticeFace(interior, grille, center, grilleMidY, classWallZ,
      doorWidth - 0.09, grilleTop - doorTop - 0.08, 0);
    const hingeX = x0 + 0.04;
    const leaf = box(doorWood, hingeX, floorY + 1.13, leafZ, 0.06, 2.16, 0.84);
    addNoticeFace(leaf, blessing, 0.033, 0.49, 0, 0.38, 0.38, Math.PI / 2);
    addNoticeFace(interior, motto, center, floorY + 3.13, -36.70, 0.90, 0.20, 0);
  }
  const classBoard = makeMat({ map: makeClassTexture('高一(8)班'), roughness: 0.62 });
  classBoard.userData._noUvCheck = true;
  box(black, -51.12, floorY + 2.34, -36.60, 0.48, 0.48, 0.10);
  addNoticeFace(interior, classBoard, -51.12, floorY + 2.34, -36.54, 0.44, 0.42, 0);
  addNoticeFace(interior, classBoard, -51.12, floorY + 2.34, -36.66, 0.44, 0.42, Math.PI);
  addNoticeFace(interior, makePlaque('厚德博学 求实创新'), windowX,
    floorY + 3.04, -36.68, 2.40, 0.30, 0);
  box(blackboard, -44.90, floorY + 1.90, -41.3, 0.05, 1.42, 2.35);

  const addApproachFlight = (name, { outerX, innerX, minZ: z0, maxZ: z1, steps: count }) => {
    const span = outerX - innerX;
    const run = span / count;
    const rise = floorY - t.groundY;
    const micro = Math.min(0.04, run * 0.12);
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(micro, 0);
    profile.lineTo(micro * 2, rise / count);
    profile.lineTo(run - micro * 0.5, rise / count);
    for (let step = 1; step < count; step++) {
      profile.lineTo(step * run - micro * 0.5, rise * step / count);
      profile.lineTo(step * run + micro * 0.5, rise * (step + 1) / count);
      if (step < count - 1) profile.lineTo((step + 1) * run - micro * 0.5, rise * (step + 1) / count);
    }
    profile.lineTo(span, rise);
    profile.lineTo(span, 0);
    profile.closePath();
    const geometry = new THREE.ExtrudeGeometry(profile, { depth: z1 - z0, bevelEnabled: false });
    geometry.translate(0, 0, -(z1 - z0) * 0.5);
    const mesh = new THREE.Mesh(geometry, granite);
    mesh.name = name;
    mesh.rotation.y = Math.PI;
    mesh.position.set(outerX, t.groundY, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
  };
  addApproachFlight('Teaching_EastNineSteps', t.eastGrandSteps);
  addApproachFlight('Teaching_NorthEastSevenSteps', t.northEastGrandSteps);
  addApproachFlight('Teaching_PavilionTransitionSteps', t.pavilionTransition);
  // 九级主台阶北缘的斜扶手，四柱与双横杆顺台阶坡度布置。
  const stairRailPosts = [];
  const stairRailZ = -18.18;
  for (const u of [0, 1 / 3, 2 / 3, 1]) {
    stairRailPosts.push({ position: [-48.6 + 3.1 * u, 1.65 - 1.55 * u + 0.43, stairRailZ] });
  }
  addInstancedBatch(grp, 'Teaching_EastNineSteps_NorthRailPosts',
    new THREE.CylinderGeometry(0.035, 0.035, 0.86, 10), steel, stairRailPosts);
  for (const yOffset of [0.80, 0.48]) {
    const rail = box(steel, -47.05, 1.65 - 1.55 * 0.5 + yOffset, stairRailZ,
      Math.hypot(3.1, 1.55), 0.055, 0.055, false);
    rail.rotation.z = -Math.atan2(1.55, 3.1);
  }

  // 南北贯通走廊保持整段净空；线槽与风扇灯只占顶部。
  box(steel, -60.40, ceilingY - 0.28, -5.35, 0.12, 0.12, 41.0, false);
  box(steel, -60.40, ceilingY - 0.28, -31.35, 0.12, 0.12, 9.0, false);
  const fanMat = makeMat({ color: 0xf7f7f2, emissive: 0xfff0cc, emissiveIntensity: 0.35, roughness: 0.52 });
  const ceilingFan = (x, z) => {
    const fan = new THREE.Group();
    fan.name = 'Teaching_1F_CeilingFan';
    fan.position.set(x, ceilingY - 0.16, z);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.06, 18), fanMat);
    fan.add(hub);
    for (let bladeIndex = 0; bladeIndex < 3; bladeIndex++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.035, 0.68), fanMat);
      blade.position.set(0, -0.015, -0.37);
      blade.rotation.y = bladeIndex * Math.PI * 2 / 3;
      fan.add(blade);
    }
    interior.add(fan);
  };
  for (const z of [-41.0, -32.5, -23.5, -14.2, -4.8, 4.6, 13.2]) {
    ceilingFan(-60.35, z);
  }
  ceilingFan(-53.8, -5.2);
  ceilingFan(-53.8, -13.7);
  ceilingFan(-55.2, -30.2);
  const workBoardTex = makeSignDataTexture(640, 240, (ctx, w, h) => {
    ctx.fillStyle = '#b9282c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff9ed'; ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#b9282c'; ctx.font = '700 42px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('学生优秀作品展示', w * 0.5, h * 0.52);
  });
  const workBoardMat = makeMat({ map: workBoardTex, roughness: 0.64 });
  workBoardMat.userData._noUvCheck = true;
  addNoticeFace(interior, workBoardMat, middle.landingMinX - 0.155, floorY + 1.84,
    (middle.minZ + middle.maxZ) / 2, 2.04, 0.96, -Math.PI / 2);

  const wallLabel = (label, x, y, z, w, h, yaw = 0) => {
    addNoticeFace(interior, makePlaque(label), x, y, z, w, h, yaw);
  };
  // 画布按实物宽高取样；所有正面使用原始 UV，仅旋转平面调整朝向。
  const print = (ctx, text, x, y, size, color, font = '"Microsoft YaHei", "Noto Sans SC", sans-serif') => {
    ctx.font = 'bold ' + size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  };
  const oval = (ctx, x, y, rx, ry, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  };
  const cylinder = (mat, x, y, z, radius, height, baseRadius = radius) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, baseRadius, height, 16), mat);
    mesh.position.set(x, floorY + y, z);
    interior.add(mesh);
    return mesh;
  };

  // 从东门望向梯段，右手北墙是绿色出口灯与两块校园公示栏。
  const exitMap = makeSignDataTexture(512, 132, (ctx, w, h) => {
    ctx.fillStyle = '#008351'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e0fff0'; ctx.lineWidth = 5; ctx.strokeRect(7, 7, w - 14, h - 14);
    print(ctx, '安全出口', w / 2, 48, 65, '#ffffff');
    print(ctx, 'EXIT', w / 2, 100, 34, '#ffffff', 'Arial');
  });
  const exitMat = makeMat({ map: exitMap, emissive: 0xffffff, emissiveMap: exitMap, emissiveIntensity: 0.85 });
  box(steel, -50.2, floorY + 2.69, middle.minZ + 0.12, 1.24, 0.34, 0.10);
  addNoticeFace(interior, exitMat, -50.2, floorY + 2.69, middle.minZ + 0.18, 1.18, 0.30);
  for (const [x, title, tint] of [[-53.80, '校园公示栏', '#529e86'], [-52.13, '安全教育', '#468db4']]) {
    const notice = makeCampusNotice(title, '教学楼', [
      ['校园文明', '礼貌待人', '爱护公物'], ['课间安全', '轻声慢步', '有序通行'],
    ], tint);
    box(steel, x, floorY + 2.12, middle.minZ + 0.095, 1.54, 0.76, 0.05);
    addNoticeFace(interior, notice, x, floorY + 2.12, middle.minZ + 0.13, 1.48, 0.70);
  }
  // 南门西侧内壁向东，牌面与门洞净宽分离。
  wallX(-51.27, middle.maxZ - 0.85, middle.maxZ - 0.07, floorY, floorY + 2.45);
  illustratedFace(-51.19, 1.53, middle.maxZ - 0.46, 0.68, 0.94, (ctx, w, h) => {
    ctx.fillStyle = '#ad2028'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd978'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12);
    print(ctx, '入党誓词', w / 2, 44, 34, '#ffdf91');
    const lines = ['我志愿加入中国共产党，', '拥护党的纲领，遵守党的章程，', '履行党员义务，执行党的决定，',
      '严守党的纪律，保守党的秘密，', '对党忠诚，积极工作，', '为共产主义奋斗终身，', '随时准备为党和人民牺牲一切，', '永不叛党。'];
    lines.forEach((line, i) => print(ctx, line, w / 2, 89 + i * 25, 14, '#fff3d4'));
  }, Math.PI / 2);

  // 区域①北墙西段：梦想字、2×5 头像荣誉榜与墙脚灭火器。
  wallLabel('点燃梦想', -55.65, floorY + 2.66, -7.45, 1.96, 0.44, 0);
  box(red, -55.65, floorY + 1.68, -7.45, 2.18, 1.32, 0.06);
  illustratedFace(-55.65, 1.68, -7.405, 2.10, 1.24, (ctx, w, h) => {
    ctx.fillStyle = '#a62128'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f4c770'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, w - 12, h - 12);
    print(ctx, '荣誉榜 / 学习之星', w / 2, 48, 42, '#ffdf85');
    ctx.fillStyle = '#fff5de'; ctx.fillRect(20, 84, w - 40, 264);
    for (let i = 0; i < 10; i++) {
      const x = 88 + (i % 5) * 116, y = 150 + Math.floor(i / 5) * 132;
      ctx.fillStyle = '#b9dbe9'; ctx.fillRect(x - 46, y - 53, 92, 106);
      oval(ctx, x, y + 34, 39, 19, i % 2 ? '#446497' : '#347e89');
      oval(ctx, x, y - 13, 29, i % 3 ? 31 : 39, '#342b2a');
      oval(ctx, x, y - 5, 23, 25, '#f6c7a3');
      oval(ctx, x - 4, y - 26, 21, 8, '#342b2a');
      for (const dx of [-9, 9]) oval(ctx, x + dx, y - 7, 2.4, 3, '#352c28');
      print(ctx, '★', x, y + 36, 19, '#ffdd83');
    }
    print(ctx, '勤学善思  ·  追逐梦想', w / 2, 376, 26, '#fff0c3');
  }, 0);
  for (const x of [-56.70, -56.35]) {
    cylinder(red, x, 0.32, -7.39, 0.098, 0.64);
    cylinder(steel, x, 0.68, -7.39, 0.045, 0.08);
    box(black, x + 0.03, floorY + 0.735, -7.39, 0.17, 0.03, 0.055);
    box(wall, x, floorY + 0.36, -7.289, 0.11, 0.18, 0.012);
  }
  collider(-56.74, -54.56, -7.50, -7.40);
  collider(-56.80, -56.25, -7.50, -7.28);

  const hydrant = (x, z, dir = 1, width = 0.66) => {
    const depth = dir > 0 ? 0.20 : 0.16;
    box(red, x, floorY + 1.19, z, width, 0.92, depth);
    addNoticeFace(interior, redSign('消防栓'), x, floorY + 1.19, z + dir * (depth / 2 + 0.01),
      width - 0.10, 0.18, dir > 0 ? 0 : Math.PI);
    collider(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2);
  };
  // 将柱脚和消防箱收至门洞东侧，南行直线不再撞柱。
  box(wall, -48.97, floorY + t.clearH / 2, -6.79, 0.44, t.clearH, 0.34);
  collider(-49.19, -48.75, -6.96, -6.62);
  addNoticeFace(interior, redSign('奉献友爱互助进步', true), -48.97, floorY + 1.67, -6.605, 0.26, 2.10, 0);
  hydrant(-48.97, -6.49, 1, 0.44);

  // 区域②北墙向南展示，南墙西段的双排柜与栓箱朝北，门洞和大厅中央留空。
  addNoticeFace(interior, makePlaque('妙笔生花  翰墨含香', '#bc2528'), -56.84, floorY + 2.40,
    -16.46, 3.10, 0.46);
  box(wall, -52.0, floorY + 2.08, -16.43, 2.30, 1.50, 0.10);
  box(blue, -52.0, floorY + 2.08, -16.35, 2.12, 1.32, 0.06);
  box(glass, -52.0, floorY + 2.08, -16.30, 1.94, 1.14, 0.025);
  box(wall, -52.0, floorY + 2.08, -16.27, 0.06, 1.12, 0.035);
  collider(-53.15, -50.85, -16.48, -16.25);
  box(mint, -56.94, floorY + 0.48, -16.37, 2.80, 0.94, 0.22);
  collider(-58.34, -55.54, -16.48, -16.26);
  for (const y of [0.40, 1.20]) box(mint, -55.8, floorY + y, -11.66, 5.20, 0.78, 0.16);
  collider(-58.40, -53.20, -11.74, -11.58);
  hydrant(-52.62, -11.66, -1);

  // 区域③北墙朝南：五圣国学文化墙、2×6储物柜与两块法墨竖牌严格按西向东归位。
  const inkFont = 'KaiTi, STKaiti, "Noto Serif SC", serif';
  const cultureBackZ = -36.69;
  const cultureFaceZ = -36.65;
  const cultureStripZ = -36.70;
  const drawPanelBase = (ctx, w, h) => {
    ctx.fillStyle = '#f7efd9'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#534638'; ctx.lineWidth = Math.max(2, Math.round(w * 0.012));
    ctx.strokeRect(6, 6, w - 12, h - 12);
  };
  const culturePortrait = (label) => (ctx, w, h) => {
    const ink = '#292d28';
    drawPanelBase(ctx, w, h);
    const left = w * 0.18, right = w * 0.82, top = h * 0.08, bottom = h * 0.84;
    const radius = (right - left) * 0.18;
    ctx.fillStyle = '#e7d9bb';
    ctx.beginPath();
    ctx.moveTo(left, bottom); ctx.lineTo(left, top + radius);
    ctx.quadraticCurveTo(left, top, left + radius, top);
    ctx.lineTo(right - radius, top); ctx.quadraticCurveTo(right, top, right, top + radius);
    ctx.lineTo(right, bottom); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b79b78'; ctx.lineWidth = 3; ctx.stroke();
    oval(ctx, w * 0.50, h * 0.40, w * 0.18, h * 0.18, ink);
    oval(ctx, w * 0.50, h * 0.49, w * 0.14, h * 0.11, '#dec6a2');
    oval(ctx, w * 0.50, h * 0.66, w * 0.29, h * 0.12, '#52564c');
    ctx.fillStyle = ink; ctx.fillRect(w * 0.28, h * 0.16, w * 0.44, h * 0.08);
    ctx.fillRect(w * 0.23, h * 0.23, w * 0.54, h * 0.025);
    print(ctx, label, w * 0.50, h * 0.92, Math.max(18, Math.floor(h * 0.12)), ink, inkFont);
    ctx.strokeStyle = '#b43327'; ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.78, h * 0.76, w * 0.12, h * 0.14);
    print(ctx, '印', w * 0.84, h * 0.83, Math.max(12, Math.floor(h * 0.08)), '#b43327', inkFont);
  };
  const culturePanel = (x, y, width, height, draw) => {
    box(darkGreen, x, floorY + y, cultureBackZ, width + 0.04, height + 0.04, 0.04);
    illustratedFace(x, y, cultureFaceZ, width, height, draw, 0, 320);
  };
  culturePanel(-60.27, 1.56, 0.56, 1.06, culturePortrait('老子'));
  culturePanel(-59.57, 1.56, 0.56, 1.06, culturePortrait('墨子'));
  culturePanel(-58.75, 1.54, 0.82, 0.88, (ctx, w, h) => {
    drawPanelBase(ctx, w, h);
    print(ctx, '思', w * 0.50, h * 0.54, Math.floor(h * 0.68), '#282b2a', inkFont);
    ctx.strokeStyle = '#b43327'; ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.78, h * 0.72, w * 0.12, h * 0.16);
    print(ctx, '印', w * 0.84, h * 0.80, Math.max(12, Math.floor(h * 0.09)), '#b43327', inkFont);
  });
  culturePanel(-57.93, 1.56, 0.56, 1.06, culturePortrait('孟子'));
  culturePanel(-57.23, 1.56, 0.56, 1.06, culturePortrait('孔子'));
  const drawMeanderStrip = (ctx, w, h) => {
    ctx.strokeStyle = '#756b83'; ctx.lineWidth = Math.max(2, Math.round(h * 0.18));
    ctx.lineJoin = 'miter'; ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(w * 0.03, h * 0.50); ctx.lineTo(w * 0.15, h * 0.50);
    ctx.lineTo(w * 0.15, h * 0.18); ctx.lineTo(w * 0.35, h * 0.18);
    ctx.lineTo(w * 0.35, h * 0.82); ctx.lineTo(w * 0.57, h * 0.82);
    ctx.lineTo(w * 0.57, h * 0.18); ctx.lineTo(w * 0.82, h * 0.18);
    ctx.lineTo(w * 0.82, h * 0.50); ctx.lineTo(w * 0.97, h * 0.50); ctx.stroke();
  };
  // 「思」上方用透明窗格眉框；墙体两端的回纹分作错高短条。
  illustratedFace(-58.75, 2.18, -36.66, 0.86, 0.34, (ctx, w, h) => {
    ctx.fillStyle = '#756b83';
    ctx.beginPath();
    ctx.moveTo(w * 0.04, h * 0.94); ctx.lineTo(w * 0.09, h * 0.48);
    ctx.quadraticCurveTo(w * 0.50, -h * 0.06, w * 0.91, h * 0.48);
    ctx.lineTo(w * 0.96, h * 0.94); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.87); ctx.lineTo(w * 0.27, h * 0.51);
    ctx.quadraticCurveTo(w * 0.50, h * 0.17, w * 0.73, h * 0.51);
    ctx.lineTo(w * 0.76, h * 0.87); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#8f859b'; ctx.lineWidth = Math.max(2, Math.round(h * 0.035));
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.53); ctx.lineTo(w * 0.34, h * 0.85);
    ctx.moveTo(w * 0.50, h * 0.36); ctx.lineTo(w * 0.50, h * 0.85);
    ctx.moveTo(w * 0.66, h * 0.53); ctx.lineTo(w * 0.66, h * 0.85);
    ctx.moveTo(w * 0.28, h * 0.69); ctx.lineTo(w * 0.72, h * 0.69); ctx.stroke();
  }, 0, 320, 0.3);
  for (const [x, lowY] of [[-60.72, 2.06], [-56.78, 2.11]]) {
    for (const y of [lowY, lowY + 0.10]) {
      illustratedFace(x, y, cultureStripZ, 0.20, 0.045, drawMeanderStrip, 0, 640, 0.3);
    }
  }

  // 男厕门洞西侧的灰色设备门与2×6薄荷绿金属储物柜。
  const deviceFrame = makeMat({ color: 0x5e686f, roughness: 0.72, metalness: 0.18 });
  const devicePanel = makeMat({ color: 0xcbd1d3, roughness: 0.82, metalness: 0.06 });
  box(deviceFrame, -61.40, floorY + 1.09, -36.705, 0.90, 2.18, 0.03);
  box(devicePanel, -61.40, floorY + 1.09, -36.675, 0.78, 2.06, 0.02);
  box(steel, -61.76, floorY + 1.12, -36.65, 0.025, 0.18, 0.035);
  box(mint, -58.75, floorY + 0.47, -36.52, 4.00, 0.94, 0.38, false);
  illustratedFace(-58.75, 0.47, -36.31, 3.84, 0.78, (ctx, w, h) => {
    ctx.fillStyle = '#9ed8c5'; ctx.fillRect(0, 0, w, h);
    const gapX = w * 0.018, gapY = h * 0.055;
    const cellW = (w - gapX * 7) / 6, cellH = (h - gapY * 3) / 2;
    ctx.strokeStyle = '#47555b'; ctx.lineWidth = Math.max(2, Math.round(w * 0.006));
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 6; col++) {
        const x = gapX + col * (cellW + gapX), y = gapY + row * (cellH + gapY);
        ctx.fillStyle = row % 2 ? '#8ccab6' : '#a9dfca'; ctx.fillRect(x, y, cellW, cellH);
        ctx.strokeRect(x, y, cellW, cellH);
        ctx.fillStyle = '#c4cdd0'; ctx.fillRect(x + cellW * 0.79, y + cellH * 0.44, cellW * 0.06, cellH * 0.12);
        ctx.fillStyle = '#fffdf4'; ctx.fillRect(x + cellW * 0.10, y + cellH * 0.13, cellW * 0.25, cellH * 0.20);
        print(ctx, String(row * 6 + col + 1), x + cellW * 0.225, y + cellH * 0.23,
          Math.max(10, Math.floor(cellH * 0.18)), '#46545a');
      }
    }
  }, 0, 260);
  collider(-60.77, -56.73, -36.73, -36.32);

  // 男厕门洞东侧两块椭圆形顶底浅米咖国学大竖牌，法在西、墨在东。
  const lawPanel = (x, label) => {
    illustratedFace(x, 1.48, -36.66, 0.54, 1.22, (ctx, w, h) => {
      ctx.fillStyle = '#f4ead2';
      ctx.strokeStyle = '#7b6652'; ctx.lineWidth = Math.max(2, Math.round(w * 0.012));
      ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w * 0.43, h * 0.47, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#a38b70'; ctx.lineWidth = Math.max(1, Math.round(w * 0.006));
      ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w * 0.39, h * 0.435, 0, 0, Math.PI * 2); ctx.stroke();
      const sx = w * 0.23, sy = h * 0.09, sw = w * 0.54, sh = h * 0.20, r = Math.min(sw, sh) * 0.13;
      ctx.fillStyle = '#65412d'; ctx.beginPath();
      ctx.moveTo(sx + r, sy); ctx.lineTo(sx + sw - r, sy); ctx.quadraticCurveTo(sx + sw, sy, sx + sw, sy + r);
      ctx.lineTo(sx + sw, sy + sh - r); ctx.quadraticCurveTo(sx + sw, sy + sh, sx + sw - r, sy + sh);
      ctx.lineTo(sx + r, sy + sh); ctx.quadraticCurveTo(sx, sy + sh, sx, sy + sh - r);
      ctx.lineTo(sx, sy + r); ctx.quadraticCurveTo(sx, sy, sx + r, sy); ctx.closePath(); ctx.fill();
      print(ctx, label, w / 2, h * 0.19, Math.max(18, Math.floor(h * 0.14)), '#fffdf4', inkFont);
      const smallSize = Math.max(11, Math.floor(h * 0.055));
      for (const [i, char] of ['经', '典', '录'].entries()) print(ctx, char, w * 0.46, h * (0.39 + i * 0.085), smallSize, '#5b4635', inkFont);
      for (const [i, char] of ['修', '身', '立', '德'].entries()) print(ctx, char, w * 0.64, h * (0.36 + i * 0.075), smallSize, '#5b4635', inkFont);
      ctx.fillStyle = '#b43327'; ctx.fillRect(w * 0.39, h * 0.77, w * 0.22, h * 0.12);
      print(ctx, '印', w / 2, h * 0.83, Math.max(11, Math.floor(h * 0.075)), '#fff6e6', inkFont);
    }, 0, 320, 0.35);
    for (const side of [-1, 1]) {
      illustratedFace(x + side * 0.29, 1.48, cultureStripZ, 0.06, 0.06,
        drawMeanderStrip, 0, 640, 0.3);
    }
  };
  lawPanel(-54.12, '法');
  lawPanel(-53.40, '墨');

  // 落地画作展柜贴北楼梯北墙，玻璃朝北，白色背板靠南。
  const cabinetX = -50.80, cabinetZ = -32.11;
  box(steel, cabinetX, floorY + 0.05, cabinetZ, 2.20, 0.10, 0.44, false);
  box(steel, cabinetX, floorY + 2.05, cabinetZ, 2.20, 0.10, 0.44, false);
  box(wall, cabinetX, floorY + 1.05, -31.91, 2.08, 1.89, 0.03, false);
  for (const x of [cabinetX - 1.02, cabinetX + 1.02]) {
    for (const z of [-32.28, -31.96]) box(steel, x, floorY + 1.05, z, 0.06, 1.89, 0.06, false);
  }
  for (const y of [0.35, 0.98, 1.61]) {
    box(steel, cabinetX, floorY + y, cabinetZ, 1.96, 0.04, 0.36, false);
  }
  const watercolor = (index) => (ctx, w, h) => {
    ctx.fillStyle = '#fffdf8'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ['#6d4b3a', '#3b5967', '#78513f', '#4c6e55', '#674968', '#8a5b35'][index];
    ctx.lineWidth = Math.max(3, Math.round(w * 0.018)); ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.globalAlpha = 0.60;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = ['#d8a06e', '#86b7b0', '#e8c56d', '#97a9d2', '#d48788'][((index + i) % 5)];
      ctx.beginPath();
      ctx.arc(w * (0.18 + i * 0.17), h * (0.38 + 0.12 * Math.sin(index + i)), w * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    print(ctx, '学生水彩', w / 2, h * 0.84, Math.max(10, Math.floor(h * 0.12)), '#33424a');
  };
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      illustratedFace(-51.33 + col * 1.06, 0.56 + row * 0.63, -32.09, 0.94, 0.36,
        watercolor(row * 2 + col), Math.PI, 240);
    }
  }
  box(glass, cabinetX, floorY + 1.05, -32.325, 2.10, 1.89, 0.01, false);
  collider(-51.92, -49.68, -32.35, -31.87);

  // 东门西侧柜门朝东，室内后排柜门朝北，两排均避开门洞。
  for (const z of [0.20, 1.15, 2.10, 3.05]) {
    box(granite, -51.15, floorY + 1.01, z, 0.54, 2.02, 0.90);
    for (const side of [-1, 1]) {
      box(wall, -50.86, floorY + 1.04, z + side * 0.22, 0.04, 1.88, 0.42);
      box(steel, -50.82, floorY + 1.04, z + side * 0.06, 0.04, 0.19, 0.035);
      box(steel, -50.83, floorY + 1.77, z + side * 0.22, 0.02, 0.075, 0.19);
    }
  }
  collider(-51.45, -50.85, -0.28, 3.53);
  for (const x of [-56.40, -55.20, -54.00]) {
    box(granite, x, floorY + 1.01, 4.20, 0.92, 2.02, 0.54);
    for (const side of [-1, 1]) {
      box(wall, x + side * 0.22, floorY + 1.04, 3.91, 0.42, 1.88, 0.04);
      box(steel, x + side * 0.06, floorY + 1.04, 3.87, 0.035, 0.19, 0.04);
      box(steel, x + side * 0.22, floorY + 1.77, 3.88, 0.19, 0.075, 0.02);
    }
  }
  collider(-56.90, -53.50, 3.90, 4.50);

  // 西端柱角：双头应急灯、标语和公用电话共用一条中线。
  const phoneX = -58.22;
  box(wall, phoneX, floorY + 2.26, -1.72, 0.36, 0.14, 0.06);
  for (const side of [-1, 1]) {
    const x = phoneX + side * 0.13;
    box(steel, x, floorY + 2.36, -1.72, 0.025, 0.06, 0.025);
    box(wall, x, floorY + 2.44, -1.75, 0.12, 0.10, 0.10).rotation.y = -side * 0.25;
  }
  illustratedFace(phoneX, 1.96, -1.70, 0.68, 0.14, (ctx, w, h) => {
    ctx.fillStyle = '#17814c'; ctx.fillRect(0, 0, w, h);
    print(ctx, '大力推广和规范使用国家通用语言文字', w / 2, h / 2, w / 19, '#ffffff');
  }, Math.PI);
  const phoneGreen = makeMat({ color: 0x3ba84b, roughness: 0.62 });
  box(phoneGreen, phoneX, floorY + 1.56, -1.78, 0.28, 0.42, 0.18);
  box(black, phoneX + 0.095, floorY + 1.56, -1.90, 0.044, 0.28, 0.06);
  for (const y of [1.42, 1.70]) box(black, phoneX + 0.095, floorY + y, -1.91, 0.078, 0.07, 0.08);
  illustratedFace(phoneX - 0.04, 1.56, -1.885, 0.16, 0.34, (ctx, w, h) => {
    ctx.fillStyle = '#187842'; ctx.fillRect(0, 0, w, h);
    print(ctx, '公用电话', w / 2, h * 0.11, w / 5, '#ffffff');
    ctx.fillStyle = '#cadacc'; ctx.fillRect(w * 0.08, h * 0.22, w * 0.84, h * 0.14);
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(w * (0.09 + i % 3 * 0.29), h * (0.44 + Math.floor(i / 3) * 0.13), w * 0.23, h * 0.09);
    }
  }, Math.PI);
  box(black, phoneX, floorY + 0.59, -1.92, 0.46, 1.18, 0.08);
  illustratedFace(phoneX, 1.115, -1.98, 0.44, 0.10, (ctx, w, h) => {
    ctx.fillStyle = '#bd2230'; ctx.fillRect(0, 0, w, h);
    print(ctx, '共育健康好生活', w / 2, h / 2, w / 8, '#ffffff');
  }, Math.PI);
  const brochures = [blue, wall, red, phoneGreen];
  for (let row = 0; row < 4; row++) {
    const y = floorY + 0.06 + row * 0.25;
    box(black, phoneX, y, -2.04, 0.46, 0.025, 0.16).rotation.x = 0.32;
    box(black, phoneX, y + 0.065, -2.11, 0.46, 0.09, 0.02).rotation.x = 0.32;
    for (let i = 0; i < 3; i++) {
      const mat = brochures[(i + row) % brochures.length];
      box(mat, phoneX + (i - 1) * 0.14, y + 0.12, -2.03, 0.13, 0.21, 0.035).rotation.x = 0.32;
    }
  }
  collider(-58.50, -57.94, -2.16, -1.70);

  const kioskX = -52.65;
  box(steel, kioskX, floorY + 0.045, -7.29, 0.62, 0.09, 0.42);
  box(wall, kioskX, floorY + 0.43, -7.43, 0.34, 0.68, 0.17);
  box(black, kioskX, floorY + 1.34, -7.43, 0.58, 1.14, 0.14);
  illustratedFace(kioskX, 1.34, -7.345, 0.52, 1.06, (ctx, w, h) => {
    ctx.fillStyle = '#e4f6fa'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1267a3'; ctx.fillRect(0, 0, w, 94);
    print(ctx, '社区e站', w / 2, 42, 34, '#ffffff');
    print(ctx, '海南省科学技术协会', w / 2, 76, 16, '#ffffff');
    for (const [i, title] of ['科普阅读', '科技资讯', '互动查询'].entries()) {
      ctx.fillStyle = ['#38aab0', '#4686cb', '#286398'][i];
      ctx.fillRect(14, 118 + i * 64, w - 28, 48);
      print(ctx, title, w / 2, 142 + i * 64, 21, '#ffffff');
    }
  }, 0);
  collider(kioskX - 0.31, kioskX + 0.31, -7.52, -7.08);

  // 东门以东的消防、排水立管，使用说明贴在转角侧墙。
  cylinder(red, -49.18, t.clearH / 2, -1.78, 0.055, t.clearH);
  cylinder(granite, -48.96, t.clearH / 2, -1.78, 0.05, t.clearH);
  collider(-49.30, -48.86, -1.90, -1.68);
  illustratedFace(-48.77, 1.65, -2.35, 0.70, 0.56, (ctx, w, h) => {
    ctx.fillStyle = '#c9232e'; ctx.fillRect(0, 0, w, h);
    print(ctx, '消火栓使用说明示意图', w / 2, h * 0.13, w / 12, '#ffffff');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(w * 0.025, h * 0.26, w * 0.95, h * 0.71);
    ctx.strokeStyle = '#c9232e'; ctx.lineWidth = w * 0.018;
    ctx.strokeRect(w * 0.09, h * 0.38, w * 0.22, h * 0.34);
    ctx.beginPath(); ctx.arc(w * 0.20, h * 0.56, w * 0.072, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.38, h * 0.64);
    ctx.bezierCurveTo(w * 0.43, h * 0.24, w * 0.56, h * 0.83, w * 0.62, h * 0.44);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(w * 0.80, h * 0.55, w * 0.10, 0, Math.PI * 2); ctx.stroke();
    for (const [i, label] of ['开箱', '接水带', '开阀'].entries()) {
      print(ctx, label, w * (0.20 + i * 0.30), h * 0.85, w * 0.065, '#bd202b');
    }
  }, -Math.PI / 2);

  // 东门西侧：两只回收桶和海南禁塑宣传图。
  const propZ = -1.92;
  const binGreen = makeMat({ color: 0x2d8a4e, roughness: 0.62 });
  for (const [x, mat] of [[-51.02, binGreen], [-51.44, blue]]) {
    box(mat, x, floorY + 0.34, propZ, 0.34, 0.68, 0.36);
    box(mat, x, floorY + 0.72, propZ, 0.38, 0.08, 0.40);
    box(black, x, floorY + 0.57, -2.11, 0.23, 0.075, 0.02);
    addNoticeFace(interior, makePlaque('可回收物', '#ffffff'), x, floorY + 0.37, -2.12, 0.30, 0.08, Math.PI);
  }
  collider(-51.66, -50.80, -2.14, -1.70);
  illustratedFace(-51.23, 1.46, -1.70, 0.82, 0.92, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#198658'; ctx.fillRect(0, 0, w, h * 0.17);
    print(ctx, '海南禁塑环保宣传图', w / 2, h * 0.085, w / 10, '#ffffff');
    ctx.fillStyle = '#d9f3fc'; ctx.beginPath();
    ctx.arc(w / 2, h * 0.48, w * 0.30, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.24, h * 0.51);
    for (const [u, v] of [[0.32, 0.42], [0.39, 0.40], [0.43, 0.34], [0.57, 0.30],
      [0.65, 0.32], [0.73, 0.31], [0.76, 0.40], [0.70, 0.45], [0.67, 0.54],
      [0.61, 0.56], [0.56, 0.63], [0.47, 0.65], [0.41, 0.68], [0.31, 0.63], [0.25, 0.59]]) {
      ctx.lineTo(u * w, v * h);
    }
    ctx.closePath(); ctx.fillStyle = '#65bb69'; ctx.fill();
    ctx.strokeStyle = '#1384b5'; ctx.lineWidth = w * 0.014; ctx.stroke();
    print(ctx, '绿色海南', w / 2, h * 0.49, w * 0.078, '#ffffff');
    print(ctx, '少用一次性塑料制品', w / 2, h * 0.83, w * 0.082, '#16824d');
    print(ctx, '守护碧海蓝天', w / 2, h * 0.93, w * 0.065, '#137ba6');
  }, Math.PI);

  // 东窗两盆和西窗展板旁一盆共用叶片，按盆高和整株高度缩放。
  const plantMat = makeMat({ color: 0x478357, roughness: 0.86 });
  const foliage = new THREE.SphereGeometry(0.11, 8, 6);
  for (const [x, z, potH, totalH] of [[-52.45, -1.92, 0.30, 0.75], [-53.20, -1.94, 0.42, 1.35], [-55.28, -1.94, 0.30, 0.75]]) {
    const radius = potH * 0.5;
    cylinder(wall, x, potH / 2, z, radius, potH, radius * 0.75);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(foliage, plantMat);
      const a = i * Math.PI / 3;
      const offset = i === 0 ? 0 : radius * 0.58;
      const leafH = (totalH - potH) * (i === 0 ? 1 : i % 2 ? 0.72 : 0.86);
      leaf.scale.set(radius * 4, leafH / 0.22, radius * 4);
      leaf.position.set(x + Math.cos(a) * offset, floorY + potH + leafH / 2, z + Math.sin(a) * offset);
      interior.add(leaf);
    }
  }
  collider(-53.52, -52.20, -2.18, -1.70);
  collider(-55.46, -55.10, -2.12, -1.76);

  // 中间墙垛：白壳书柜下设四只滚轮，北面左侧为玻璃书格，右侧为触控区。
  const bookX = -54.25;
  const wheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12);
  for (const dx of [-0.38, 0.38]) {
    for (const dz of [-0.12, 0.12]) {
      const wheel = new THREE.Mesh(wheelGeo, black);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(bookX + dx, floorY + 0.045, propZ + dz);
      interior.add(wheel);
    }
  }
  box(wall, bookX, floorY + 0.97, propZ, 0.94, 1.76, 0.34);
  illustratedFace(bookX, 0.97, -2.11, 0.90, 1.72, (ctx, w, h) => {
    ctx.fillStyle = '#47b9e8'; ctx.fillRect(0, 0, w, h);
    print(ctx, '欢迎使用诺图智能书柜 24H', w / 2, h * 0.055, w * 0.072, '#ffffff');
    ctx.fillStyle = '#f6fcff'; ctx.fillRect(w * 0.025, h * 0.11, w * 0.95, h * 0.80);
    const colors = ['#edb54c', '#cf5040', '#54a37e', '#638acb', '#efe1b8', '#a26980'];
    for (let row = 0; row < 4; row++) {
      const top = h * (0.13 + row * 0.195);
      ctx.fillStyle = '#294663'; ctx.fillRect(w * 0.045, top, w * 0.60, h * 0.18);
      for (let i = 0; i < 13; i++) {
        const left = w * (0.06 + i * 0.044);
        const height = h * (0.12 + (row * 7 + i * 13) % 21 * 0.0025);
        ctx.fillStyle = colors[(i + row * 2) % colors.length];
        ctx.fillRect(left, top + h * 0.18 - height, w * 0.039, height);
        ctx.fillStyle = '#fff6d5'; ctx.fillRect(left, top + h * 0.195 - height, w * 0.039, h * 0.008);
      }
      ctx.fillStyle = 'rgba(184, 229, 255, 0.24)';
      ctx.beginPath(); ctx.moveTo(w * 0.16, top); ctx.lineTo(w * 0.32, top);
      ctx.lineTo(w * 0.22, top + h * 0.18); ctx.lineTo(w * 0.06, top + h * 0.18); ctx.fill();
    }
    ctx.fillStyle = '#235675'; ctx.fillRect(w * 0.68, h * 0.31, w * 0.26, h * 0.22);
    ctx.fillStyle = '#68ccf6'; ctx.fillRect(w * 0.695, h * 0.32, w * 0.23, h * 0.20);
    print(ctx, '点击借阅', w * 0.81, h * 0.42, w * 0.048, '#134776');
    print(ctx, '诺图', w * 0.81, h * 0.61, w * 0.10, '#148bc1');
    print(ctx, '品质悦读 · 书香校园', w / 2, h * 0.955, w * 0.075, '#ffffff');
  }, Math.PI);
  collider(-54.76, -53.74, -2.14, -1.70);
  illustratedFace(-54.48, 2.08, -1.70, 0.62, 0.36, (ctx, w, h) => {
    ctx.fillStyle = '#105638'; ctx.fillRect(0, 0, w, h);
    print(ctx, '感恩之心', w / 2, h / 2, w * 0.19, '#ffffff');
  }, Math.PI);

  // 西窗前的红丝带展板，底座和画布均止于西门东侧。
  const rollX = -56.00;
  box(steel, rollX, floorY + 0.04, -1.96, 0.88, 0.08, 0.30);
  box(wall, rollX, floorY + 1.04, -1.96, 0.86, 1.92, 0.05);
  illustratedFace(rollX, 1.04, -2.00, 0.84, 1.88, (ctx, w, h) => {
    ctx.fillStyle = '#fffdf9'; ctx.fillRect(0, 0, w, h);
    print(ctx, '健康优先', w / 2, h * 0.09, w * 0.16, '#ba2434');
    print(ctx, '共建共享', w / 2, h * 0.18, w * 0.16, '#ba2434');
    ctx.lineWidth = w * 0.115; ctx.strokeStyle = '#cf2437';
    ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.69);
    ctx.bezierCurveTo(w * 0.43, h * 0.57, w * 0.91, h * 0.29, w * 0.50, h * 0.29);
    ctx.bezierCurveTo(w * 0.09, h * 0.29, w * 0.57, h * 0.57, w * 0.78, h * 0.69);
    ctx.stroke();
    print(ctx, '终结艾滋', w / 2, h * 0.81, w * 0.20, '#ba2434');
    ctx.fillStyle = '#cf2437'; ctx.fillRect(0, h * 0.90, w, h * 0.10);
    print(ctx, '2026年12月1日·世界艾滋病日', w / 2, h * 0.95, w * 0.062, '#ffffff');
  }, Math.PI);
  collider(-56.46, -55.54, -2.14, -1.72);

  buildTeachingStairs(interior, { wall, ceiling, steel, granite, red, floorTex });
  for (const z of [-25.2, -20.2, -14.8, -2.0, 4.8, 12.8]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 18), makeMat({ color: 0xfff7dc, emissive: 0xffe6a8, emissiveIntensity: 0.45 }));
    lamp.position.set(-55.5, ceilingY - 0.16, z);
    lamp.userData.noBuildingFade = true;
    interior.add(lamp);
  }

  const isBlocked = (x, z, r = 0, y = floorY) => {
    if (x + r < t.minX || x - r > t.maxX + 0.5 || z + r < t.minZ || z - r > t.maxZ) return false;
    // 整面台基只挡室外地面层，登上台阶后仍可自由进入首层。
    if (y < 1.30 && (
      (x + r > -69.40 && x - r < -48.62 && z + r > -27.70 && z - r < 16.88)
      || (x + r > -69.50 && x - r < -44.52 && z + r > -46.00 && z - r < -27.70)
    )) return true;
    const upstairs = y >= 4.6;
    if (!upstairs) {
      for (const [x0, x1, z0, z1] of blocks) {
        if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) return true;
      }
    }
    for (const s of TEACHING_STAIRS) {
      const { minZ, maxZ, landingMinX, upperX, entryX, maxX, northRunZ, southRunZ } = s;
      // 要在出界前拦下下一步，不能先用 teachingFloorAt 过滤墙外的目标点。
      const margin = upstairs ? 0.5 : 0;
      if (x < s.minX - margin || x > maxX + margin || z < minZ - margin || z > maxZ + margin) continue;
      if (upstairs && (x - r <= landingMinX || x + r >= maxX - 0.14
        || z - r <= minZ + 0.07 || z + r >= maxZ - 0.07)) return true;
      if (x - r < landingMinX + 0.165 && x + r > landingMinX && z - r < minZ + 0.305) return true;
      // 扶手端部给角色半径留出转弯量。西平台、东平台内部均可横向换跑。
      if (x + r <= upperX || x - r >= entryX) continue;
      const inNorth = z - r >= northRunZ[0] + 0.09 && z + r <= northRunZ[1] - 0.09;
      const inSouth = z - r >= southRunZ[0] + 0.09 && z + r <= southRunZ[1] - 0.09;
      if (!inNorth && !inSouth) return true;
      if (x + r > entryX - 0.25 && ((inSouth && y < floorY + 1.1)
        || (inNorth && y > t.floorYs.at(-1) - 1.1))) return true;
    }
    return false;
  };
  let lastInside = null;
  const update = (player) => {
    const inside = !!player && teachingFloorAt(player.x, player.z, player.y) >= 0;
    const nearestDistance = player
      ? [t.eastWing, t.northWing].reduce((best, wing) => {
          const x = Math.max(wing.minX, Math.min(wing.maxX, player.x));
          const z = Math.max(wing.minZ, Math.min(wing.maxZ, player.z));
          return Math.min(best, Math.hypot(player.x - x, player.z - z));
        }, Infinity)
      : Infinity;
    const near = nearestDistance <= 55;
    const desiredVisible = inside || near;
    if (lastInside === inside && interior.visible === desiredVisible) return false;
    lastInside = inside;
    interior.visible = desiredVisible;
    return true;
  };
  update(null);
  return { group: grp, update, isBlocked };
}

function gatewayFlight(grp, name, mat, x, z, yaw, width, run, rise, y, steps) {
  const profile = new THREE.Shape();
  profile.moveTo(0, 0);
  if (steps) {
    for (let i = 1; i <= steps; i++) {
      const h = rise * i / steps;
      profile.lineTo(run * (i - 1) / steps, h);
      profile.lineTo(run * i / steps, h);
    }
  } else {
    profile.lineTo(run, rise);
  }
  profile.lineTo(run, 0);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  mesh.rotation.y = yaw;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  grp.add(mesh);
}

function gatewayTileMaterial() {
  const map = makeSignDataTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#998f83';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = i % 2 * 256, y = Math.floor(i / 2) * 256;
      ctx.fillStyle = ['#dfdad0', '#dad6ce', '#dcd7cd', '#e2ded5'][i];
      ctx.fillRect(x + 1, y + 1, 254, 254);
      ctx.strokeStyle = '#f2ede2';
      ctx.strokeRect(x + 2, y + 2, 252, 252);
      ctx.fillStyle = 'rgba(116,105,91,0.12)';
      for (let u = 8; u < 256; u += 12) {
        for (let v = 8; v < 256; v += 12) ctx.fillRect(x + u, y + v, 4, 4);
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return makeMat({ map, roughness: 0.94 });
}

function buildGatewayFloor(grp, palette, rail, addCollider) {
  const g = COMPLEX_GATEWAY_SPEC;
  const { cx, baseY, hallY, northZ, southZ, wallStartZ, sideStartZ, sideEndZ } = g;
  const stone = palette.stoneLightGray;
  const tiles = gatewayTileMaterial();
  const westPorchTiles = makeMat({ map: tiles.map, color: 0xffefd5, roughness: 0.94 });
  const slab = (x0, x1, z0, z1, y0, y1, mat = tiles) => {
    const box = landmarkBox(grp, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    // 按世界坐标连续铺 0.80m 方砖，保留定制 UV，不参与单位盒合批。
    box.name = 'Gateway_TileDeck';
    const { position, uv, normal } = box.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + box.position.x - cx;
      const y = position.getY(i) + box.position.y - baseY;
      const z = position.getZ(i) + box.position.z - northZ;
      uv.setXY(i, (normal.getX(i) ? z : x) / 1.6, (normal.getY(i) ? z : y) / 1.6);
    }
  };
  slab(g.westX, g.eastX, northZ, wallStartZ, baseY, hallY);
  slab(g.southWestX, g.southEastX, wallStartZ, southZ, baseY, hallY);
  gatewayFlight(grp, 'Gateway_NorthSteps', stone, (g.northWestX + g.northEastX) / 2, g.northToeZ, -Math.PI / 2,
    g.northEastX - g.northWestX, northZ - g.northToeZ, hallY - baseY, baseY, g.endSteps);
  const caution = gatewaySign(768, 128, (ctx, w, h, text) => {
    ctx.fillStyle = '#2c9b57';
    ctx.fillRect(0, 0, w, h);
    text('小心台阶', w * 0.5, h * 0.52, 70, '#fffde8');
  });
  const northStepRun = (northZ - g.northToeZ) / g.endSteps;
  const cautionZ = g.northToeZ + northStepRun * 2.5;
  const cautionY = baseY + (hallY - baseY) * 2.5 / g.endSteps;
  landmarkBox(grp, makeMat({ color: 0x2c9b57, roughness: 0.72 }),
    (g.northWestX + g.northEastX) * 0.5, cautionY, cautionZ - 0.035, 2.55, 0.22, 0.06);
  addNoticeFace(grp, caution, (g.northWestX + g.northEastX) * 0.5, cautionY, cautionZ - 0.071,
    2.45, 0.16, Math.PI);

  const run = g.southToeZ - southZ, rise = hallY - baseY;
  gatewayFlight(grp, 'Gateway_SouthSteps', stone, (g.southWestX + g.rampX) / 2, g.southToeZ, Math.PI / 2,
    g.rampX - g.southWestX, run, rise, baseY, g.endSteps);
  gatewayFlight(grp, 'Gateway_SouthRamp', palette.stoneWarm, (g.rampX + g.southEastX) / 2, g.southToeZ, Math.PI / 2,
    g.southEastX - g.rampX, run, rise, baseY, 0);
  const posts = [], rails = [];
  for (const x of [g.rampX + 0.04, g.southEastX - 0.04]) {
    for (const t of [0.06, 0.5, 0.94]) {
      posts.push({ position: [x, hallY - t * rise + 0.45, southZ + run * t] });
    }
    for (const h of [0.62, 0.90]) {
      rails.push({ position: [x, hallY - rise / 2 + h, southZ + run / 2],
        rotation: [Math.PI / 2 + Math.atan2(rise, run), 0, 0] });
    }
    addCollider?.(x - 0.035, x + 0.035, southZ, g.southToeZ);
  }
  addInstancedBatch(grp, 'Gateway_RailPosts', new THREE.CylinderGeometry(0.029, 0.029, 0.90, 10), rail, posts);
  addInstancedBatch(grp, 'Gateway_SlopedRails', new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(run, rise), 12), rail, rails);

  for (const side of [-1, 1]) {
    const toe = cx + side * g.pathHalf;
    const top = toe + side * g.sideRun;
    const edge = side > 0 ? g.eastX : g.westX;
    gatewayFlight(grp, side > 0 ? 'Gateway_EastSteps' : 'Gateway_WestSteps', stone, toe,
      (sideStartZ + sideEndZ) / 2, side > 0 ? 0 : Math.PI,
      sideEndZ - sideStartZ, g.sideRun, g.sideRise, hallY, g.sideSteps);
    slab(Math.min(top, edge), Math.max(top, edge), sideStartZ, sideEndZ, hallY, hallY + g.sideRise, side < 0 ? westPorchTiles : tiles);
    // 两端挡墙只占踏步之外的收边带，角色不会从台阶侧面跌回门厅。
    for (const [a, b] of [[northZ, sideStartZ], [sideEndZ, wallStartZ]]) {
      landmarkBox(grp, stone, (edge + toe) / 2, hallY + g.sideRise / 2, (a + b) / 2, Math.abs(edge - toe), g.sideRise, b - a);
      addCollider?.(Math.min(edge, toe), Math.max(edge, toe), a, b);
    }
  }
}

function gatewaySign(w, h, draw, glow = 0) {
  const map = makeSignDataTexture(w, h, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = (label, x, y, size, color, max = w) => {
      ctx.font = 'bold ' + size + 'px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(label, x, y, max);
    };
    draw(ctx, w, h, text);
  });
  return makeMat({ map, roughness: 0.82, ...(glow ? { emissiveMap: map, emissive: 0xffeee0, emissiveIntensity: glow } : {}) });
}

function buildGatewayPorches(grp, palette, metal, addCollider) {
  const g = COMPLEX_GATEWAY_SPEC;
  const y = g.hallY + g.sideRise;
  const white = palette.stoneWhite;
  const dark = palette.stoneDarkTrim;
  const green = makeMat({ color: 0x347364, roughness: 0.68 });
  const red = makeMat({ color: 0xca2623, roughness: 0.64 });
  const box = (mat, x, h, z, w, height, d) => landmarkBox(grp, mat, x, y + h, z, w, height, d);
  const z = (g.sideStartZ + g.sideEndZ) / 2, depth = g.sideEndZ - g.sideStartZ;
  // 东侧门窗退进白色洞口，最深处止于 X=-39.50；窗后以透视明暗表示廊深。
  const recess = gatewaySign(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#162732';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const d = 1 / (1 + i * 0.55);
      ctx.strokeStyle = ['#738982', '#546764', '#405357', '#2f434c', '#273b44'][i];
      ctx.lineWidth = 20 * d;
      ctx.strokeRect(w * (0.62 - 0.60 * d), h * (0.50 - 0.48 * d), w * d, h * 0.96 * d);
      ctx.fillStyle = '#b8c7bc';
      ctx.fillRect(w * 0.62 - 55 * d, h * (0.5 - 0.39 * d), 110 * d, 7 * d);
    }
  });
  box(dark, -39.52, 1.16, z, 0.04, 2.32, depth);
  const door = makeMat({ color: 0x193b59, roughness: 0.74 });
  box(door, -39.565, 1.03, -5.32, 0.05, 2.06, 1.62);
  for (const pz of [-6.19, -4.45, -2.31]) box(white, -39.595, 1.03, pz, 0.11, 2.06, 0.12);
  box(white, -39.595, 2.19, z, 0.11, 0.26, depth);
  box(white, -39.595, 0.34, -3.38, 0.11, 0.68, 2.02);
  addNoticeFace(grp, recess, -39.57, y + 1.37, -3.38, 2.02, 1.38, -Math.PI / 2);
  for (const h of [0.715, 2.025]) box(green, -39.615, h, -3.38, 0.075, 0.07, 2.02);
  for (let i = 0; i < 10; i++) box(green, -39.615, 1.37, -4.35 + i * 1.94 / 9, 0.055, 1.24, 0.035);
  for (const h of [0.78, 1.86]) box(metal, -39.61, h, -5.32, 0.04, 0.04, 1.54);
  for (let i = 0; i < 9; i++) box(metal, -39.61, 1.32, -6.04 + i * 0.18, 0.04, 1.04, 0.032);
  box(metal, -39.63, 0.98, -4.65, 0.06, 0.25, 0.04);
  addCollider?.(-39.65, g.eastX, g.sideStartZ, g.sideEndZ);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.32, 16), white);
  pot.position.set(-39.84, y + 0.16, -2.47);
  grp.add(pot);
  const leaves = [];
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    leaves.push({ position: [-39.84 + Math.sin(a) * 0.09, y + 0.49, -2.47 + Math.cos(a) * 0.09],
      rotation: [0, a, -0.48], scale: [0.05, 0.24 + i % 3 * 0.03, 0.07] });
  }
  addInstancedBatch(grp, 'Gateway_PorchLeaves', new THREE.IcosahedronGeometry(1, 1), green, leaves);
}

function buildGatewayBins(grp, palette, metal, addCollider) {
  // 顶檐 Z=-7.99..-7.31，东端 X=-37.72，给球场及绿篱分别留出 11、22cm。
  const { baseY } = COMPLEX_GATEWAY_SPEC;
  const x = -38.92, z = -7.55;
  const colors = ['#367fbd', '#459158', '#dc6688', '#858c94'];
  const face = gatewaySign(1024, 384, (ctx, w, h, text) => {
    ctx.fillStyle = '#424851';
    ctx.fillRect(0, 0, w, h);
    colors.forEach((color, i) => {
      const u = i * 256 + 128;
      ctx.fillStyle = color;
      ctx.fillRect(u - 122, 0, 244, h);
      ctx.fillStyle = '#232e33';
      ctx.fillRect(u - 85, 38, 170, 66);
      text(['♻', '♧', '!', '●'][i], u, 191, 85, '#ffffff');
      text(['可回收物', '厨余垃圾', '有害垃圾', '其他垃圾'][i], u, 293, 42, '#ffffff');
    });
  });
  for (let i = 0; i < 4; i++) {
    const px = x + (1.5 - i) * 0.42;
    landmarkBox(grp, makeMat({ color: colors[i], roughness: 0.79 }), px, baseY + 0.43, z, 0.40, 0.86, 0.48);
  }
  addNoticeFace(grp, face, x, baseY + 0.43, z - 0.27, 1.68, 0.82, Math.PI);
  for (const dx of [-0.88, 0.88]) landmarkBox(grp, metal, x + dx, baseY + 0.59, z, 0.06, 1.18, 0.08);
  landmarkBox(grp, palette.stoneDarkTrim, x, baseY + 1.22, z, 1.88, 0.08, 0.68, true);
  addCollider?.(x - 0.94, x + 0.94, z - 0.34, z + 0.34);
}

function gatewayHistoryPanel(east) {
  const columns = east ? [
    ['1921', '开天辟地', '中国共产党成立'], ['1949', '当家作主', '新中国成立'],
    ['1978', '改革开放', '开启现代化建设新时期'], ['2012', '继往开来', '迈进新时代'],
    ['2021', '百年华诞', '全面建成小康社会'],
  ] : [
    ['师德', '为人师表', '以身作则  言传身教'], ['教风', '敬业爱生', '因材施教  启智润心'],
    ['校风', '厚德博学', '求实创新  知行合一'], ['学风', '勤学善思', '明辨笃行  乐学善问'],
    ['实践', '服务社会', '团结互助  志愿同行'],
  ];
  return gatewaySign(2560, 512, (ctx, w, h, text) => {
    const red = east ? '#cd1c23' : '#ab1722', gold = '#ffe1a1';
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffcf6';
    ctx.fillRect(0, 0, w, 118);
    text(east ? '不忘初心  牢记使命' : '为党育人  为国育才', w / 2, 60, 87, red);
    ctx.fillStyle = gold;
    ctx.fillRect(65, 155, w - 130, 4);
    ctx.fillStyle = red;
    ctx.fillRect(w / 2 - 176, 124, 352, 66);
    text(east ? '百年历程' : '立德树人', w / 2, 158, 48, gold);
    columns.forEach(([year, title, caption], i) => {
      const x = 300 + 490 * i;
      ctx.fillStyle = '#fff7e7';
      ctx.fillRect(x - 228, 202, 456, 219);
      ctx.fillStyle = '#edce96';
      ctx.fillRect(x - 228, 202, 456, 8);
      text(year, x, 252, 49, red);
      text(title, x, 318, 45, '#982629');
      text(caption, x, 382, 30, '#76453d', 415);
      // 每栏配一组金色书页，画在同一张贴图内。
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 120, 252);
        ctx.lineTo(x + side * 150, 232);
        ctx.lineTo(x + side * 196, 232);
        ctx.lineTo(x + side * 196, 264);
        ctx.lineTo(x + side * 150, 264);
        ctx.closePath();
        ctx.fill();
      }
    });
  }, 0.18);
}

function buildGatewayDisplays(grp, palette, red, addCollider) {
  const { cx, hallY, aisleHalf } = COMPLEX_GATEWAY_SPEC;
  const warm = makeMat({ color: 0xfffaf0, emissive: 0xffead6, emissiveIntensity: 0.48, roughness: 0.58 });
  const w = 13.0, h = 2.55, midZ = 5.90;
  for (const side of [-1, 1]) {
    const east = side === 1;
    const x = cx + side * aisleHalf;
    const yaw = -side * Math.PI / 2;
    const boardY = hallY + 1.91;
    landmarkBox(grp, red, x - side * 0.04, boardY, midZ, 0.08, h + 0.08, w + 0.08);
    addNoticeFace(grp, gatewayHistoryPanel(east), x - side * 0.11, boardY, midZ, w, h, yaw);
    const motto = gatewaySign(256, 768, (ctx, width, height, text) => {
      ctx.fillStyle = '#b51e21';
      ctx.fillRect(0, 0, width, height);
      const lines = east ? ['中国特色社会主义最本质的特征', '中国共产党领导是']
        : ['坚持社会主义办学方向', '落实立德树人根本任务'];
      lines.forEach((line, i) => {
        const pitch = Math.min(63, 702 / line.length);
        [...line].forEach((c, j) => text(c, i ? 72 : 184, 42 + pitch * (j + 0.5), pitch * 0.88, '#ffdc81'));
      });
    }, 0.22);
    landmarkBox(grp, red, x - side * 0.07, hallY + 1.70, -1.27, 0.14, 3.24, 1.05);
    addNoticeFace(grp, motto, x - side * 0.17, hallY + 1.70, -1.27, 0.95, 3.08, yaw);
    if (!east) continue;
    // 白色波浪用独立带状几何，沿横向起伏，三层沿法线逐级外挑。
    for (let k = 0; k < 3; k++) {
      const curve = u => 0.048 * Math.sin(u * 4 * Math.PI + k * 0.52);
      const band = new THREE.Shape();
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        if (i) band.lineTo((u - 0.5) * w, curve(u));
        else band.moveTo(-w / 2, curve(0));
      }
      for (let i = 80; i >= 0; i--) band.lineTo((i / 80 - 0.5) * w, curve(i / 80) + 0.065);
      const wave = new THREE.Mesh(new THREE.ExtrudeGeometry(band, { depth: 0.04 + k * 0.035, bevelEnabled: false }), warm);
      wave.rotation.y = yaw;
      wave.position.set(x - 0.11, hallY + 0.70 + k * 0.12, midZ);
      grp.add(wave);
    }
  }
  const seatX = cx - aisleHalf + 0.24;
  landmarkBox(grp, red, seatX, hallY + 0.38, midZ, 0.48, 0.12, w);
  landmarkBox(grp, palette.stoneWhite, seatX - 0.05, hallY + 0.16, midZ, 0.32, 0.32, w - 0.14);
  addCollider?.(seatX - 0.24, seatX + 0.24, midZ - w / 2, midZ + w / 2);
}

function buildGatewayCeiling(grp, palette) {
  const g = COMPLEX_GATEWAY_SPEC;
  const y = g.ceilingY;
  const wood = makeMat({ color: 0xa7754c, roughness: 0.88 });
  const back = palette.stoneDarkTrim;
  const white = palette.stoneWhite;
  const led = makeMat({ color: 0xfff9ed, emissive: 0xffe3bb, emissiveIntensity: 0.72, roughness: 0.36 });
  const fields = [[-6.56, -2.24, 4.80], [-1.16, 12.38, 5.66]];
  const beams = [], strips = [], downlights = [];
  const borderStart = -6.78, borderEnd = 13.17;
  const frameDepth = 0.14;
  const outerWidth = g.aisleHalf * 2;
  for (const [z0, z1, width] of fields) {
    const innerZ0 = z0 + frameDepth;
    const innerZ1 = z1 - frameDepth;
    const innerDepth = innerZ1 - innerZ0;
    const sideW = (outerWidth - width) * 0.5;
    landmarkBox(grp, back, g.cx, y - 0.03, (innerZ0 + innerZ1) / 2, width, 0.06, innerDepth);
    const count = Math.floor(innerDepth / 0.36);
    const pitch = innerDepth / count;
    for (let i = 0; i < count; i++) {
      const z = innerZ0 + pitch * (i + 0.5);
      beams.push({ position: [g.cx, y - 0.113, z], scale: [width, 0.106, 0.116] });
    }
    const n = Math.max(1, Math.floor(innerDepth / 2.08));
    for (const x of [g.cx - 1.37, g.cx + 1.37]) {
      for (let i = 0; i < n; i++) {
        strips.push({ position: [x, y - 0.184, innerZ0 + (i + 0.5) * innerDepth / n], scale: [0.065, 0.036, 1.54] });
      }
    }
    for (const side of [-1, 1]) {
      const x = g.cx + side * (width * 0.5 + sideW * 0.5);
      landmarkBox(grp, white, x, y - 0.061, (innerZ0 + innerZ1) / 2, sideW, 0.122, innerDepth);
      for (const z of [-5.94, -3.67, -1.7, 1.42, 4.82, 8.04, 11.22, 12.77]) {
        if (z > innerZ0 && z < innerZ1) downlights.push({ position: [x, y - 0.138, z] });
      }
    }
    for (const z of [z0 + frameDepth * 0.5, z1 - frameDepth * 0.5]) {
      landmarkBox(grp, white, g.cx, y - 0.061, z, outerWidth, 0.122, frameDepth);
    }
  }
  for (const [z0, z1] of [[borderStart, fields[0][0]], [fields[0][1], fields[1][0]], [fields[1][1], borderEnd]]) {
    const inset = frameDepth * 0.5;
    const a = z0 + inset, b = z1 - inset;
    if (b > a) landmarkBox(grp, white, g.cx, y - 0.061, (a + b) * 0.5, outerWidth, 0.122, b - a);
    downlights.push({ position: [g.cx - 1.40, y - 0.138, (z0 + z1) / 2] });
    downlights.push({ position: [g.cx + 1.40, y - 0.138, (z0 + z1) / 2] });
  }
  addInstancedBatch(grp, 'Gateway_WoodGrille', new THREE.BoxGeometry(), wood, beams);
  addInstancedBatch(grp, 'Gateway_LED_Strips', new THREE.BoxGeometry(), led, strips);
  addInstancedBatch(grp, 'Gateway_WarmDownlights', new THREE.CylinderGeometry(0.083, 0.076, 0.032, 16), led, downlights);

  for (const [z, north] of [[1.9, true], [8.4, false]]) {
    const art = gatewaySign(256, 256, (ctx, w, h, text) => {
      ctx.fillStyle = '#fff7ea';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ca2028';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, north ? 104 : 116, 0, 2 * Math.PI);
      ctx.fill();
      if (north) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 33 : 77;
          const x = w / 2 + r * Math.cos(a), v = h / 2 + r * Math.sin(a);
          if (i) ctx.lineTo(x, v);
          else ctx.moveTo(x, v);
        }
        ctx.closePath();
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#fff4e6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 91, 0, 2 * Math.PI);
        ctx.stroke();
        text('立德', w / 2, 96, 44, '#fff8ee');
        text('树人', w / 2, 156, 44, '#fff8ee');
      }
    }, 0.58);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.67, 0.076, 40, 1, true), white);
    rim.position.set(g.cx, y - 0.225, z);
    grp.add(rim);
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 10), white);
    hanger.position.set(g.cx, y - 0.16, z);
    grp.add(hanger);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.67, 40), art);
    face.name = north ? 'Gateway_NorthBadge' : 'Gateway_SouthBadge';
    face.rotation.x = Math.PI / 2;
    face.position.set(g.cx, y - 0.263, z);
    grp.add(face);
  }
}

/**
 * 综合楼西端穿楼厅、二层连廊及各楼屋顶。
 */
function buildComplexGatewayAndUnifiedRoofs(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_ComplexGatewayAndRoofs';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);
  const dormRoofGroup = new THREE.Group();
  dormRoofGroup.name = 'Sanya4_DormitoryRoofs';
  dormRoofGroup.userData.dynamic = true;
  dormRoofGroup.userData.noBuildingFade = true;
  grp.add(dormRoofGroup);

  const baseY = COMPLEX_GATEWAY_SPEC.baseY;
  const graniteMat = palette.stoneWarm;
  const whiteMat = palette.stoneWhite;
  const redPillarMat = makeMat({ color: 0xd52022, roughness: 0.72 });
  const redRoofMat = makeMat({ color: 0xb5533d, roughness: 0.84, metalness: 0.02 });
  const slateRoofMat = makeMat({ color: 0x4f5662, roughness: 0.86, metalness: 0.04 });
  const railMat = makeMat({ color: 0xdfe4ea, roughness: 0.45, metalness: 0.4 });

  // --- A. 综合楼西端穿楼大门洞（X: -48.5 .. -39.5，宽 9.0m；Z: -6.8 .. +13.2，深 20.0m） ---
  const g = COMPLEX_GATEWAY_SPEC;
  const { cx: gwCx, northZ, southZ, wallStartZ, ceilingY: level2FloorY } = g;
  const gwCz = (northZ + southZ) / 2;
  const gwD = southZ - northZ;
  const plinthTop = baseY + 7.25;
  const innerW = g.aisleHalf * 2;
  const endReveal = 0.04;
  const northPierZ = northZ + endReveal, southPierZ = southZ - endReveal;
  const pierW = g.eastX - gwCx - g.aisleHalf;
  buildGatewayFloor(grp, palette, railMat, addCollider);
  for (const side of [-1, 1]) {
    const x = gwCx + side * (g.aisleHalf + pierW / 2);
    landmarkBox(grp, graniteMat, x, (baseY + plinthTop) / 2, (wallStartZ + southPierZ) / 2,
      pierW, plinthTop - baseY, southPierZ - wallStartZ, true).name = 'Gateway_SouthPier';
    addCollider?.(x - pierW / 2, x + pierW / 2, wallStartZ, southZ);
    // 一层让出左右楼梯间，二层仍保留原来的侧墙与柱头。
    landmarkBox(grp, graniteMat, x, (level2FloorY + plinthTop) / 2, (northPierZ + wallStartZ) / 2,
      pierW, plinthTop - level2FloorY, wallStartZ - northPierZ, true).name = 'Gateway_UpperNorthPier';
    for (const endZ of [-6.55, 12.95]) {
      landmarkBox(grp, graniteMat, x, plinthTop - 0.16, endZ, 1.42, 0.42, 1.42).name = 'Gateway_PierCap';
    }
    const px = gwCx + side * 4.16;
    const topY = g.hallY + g.sideRise;
    const pierMat = side === 1 ? redPillarMat : whiteMat;
    landmarkBox(grp, pierMat, px, (topY + level2FloorY) / 2, -6.60, 0.40, level2FloorY - topY, 0.40, true);
    addCollider?.(px - 0.20, px + 0.20, northZ, g.sideStartZ);
  }
  // 一层过梁与二层走廊楼板共用一块，底面 Y=4.35。
  landmarkBox(grp, whiteMat, gwCx, level2FloorY + 0.45, gwCz, innerW, 0.90, gwD, true);

  // 二层开放连廊的南北两面共用一组竖格和横杆。
  const galleryRails = [];
  for (const side of [-1, 1]) {
    const zRail = gwCz + side * (gwD * 0.5 - 0.35);
    galleryRails.push(
      { position: [gwCx, level2FloorY + 1.82, zRail], scale: [6.45, 0.10, 0.12] },
      { position: [gwCx, level2FloorY + 0.96, zRail], scale: [6.45, 0.12, 0.12] },
    );
    for (let bx = -46.8; bx <= -41.2; bx += 0.55) {
      galleryRails.push({ position: [bx, level2FloorY + 1.39, zRail], scale: [0.06, 0.86, 0.06] });
    }
  }
  addInstancedBatch(grp, 'ComplexGateway_GalleryRails', new THREE.BoxGeometry(), whiteMat, galleryRails);
  // 二层顶通高浅灰花岗岩叠级主过梁（y = 6.75 .. 7.55，与综合楼北立面灰石巨柱框架浑然一体！）
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(9.05, 0.80, gwD + 0.24), graniteMat);
  topCornice.position.set(gwCx, plinthTop - 0.10, gwCz);
  topCornice.castShadow = true;
  grp.add(topCornice);
  const fanWhite = makeMat({ color: 0xf8faf7, roughness: 0.48, metalness: 0.08 });
  for (const fanZ of [-3.9, 8.1]) {
    const fan = new THREE.Group();
    fan.name = 'ComplexGateway_Level2_CeilingFan';
    fan.position.set(gwCx, plinthTop - 0.62, fanZ);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 18), fanWhite);
    fan.add(hub);
    for (let bladeIndex = 0; bladeIndex < 3; bladeIndex++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.72), fanWhite);
      blade.position.set(0, -0.006, -0.37);
      blade.rotation.y = bladeIndex * Math.PI * 2 / 3;
      fan.add(blade);
    }
    grp.add(fan);
  }

  buildGatewayPorches(grp, palette, railMat, addCollider);
  buildGatewayDisplays(grp, palette, redPillarMat, addCollider);
  buildGatewayCeiling(grp, palette);
  buildGatewayBins(grp, palette, railMat, addCollider);

  // 3–6 层（y = 7.35 .. 19.70）架空连体楼体：与两侧综合楼、教学楼无缝平齐一体！
  const upperH = 19.70 - plinthTop;
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(8.92, upperH, gwD), whiteMat);
  upperBody.position.set(gwCx, plinthTop + upperH * 0.5, gwCz);
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  grp.add(upperBody);
  const gwParapet = new THREE.Mesh(new THREE.BoxGeometry(8.96, 0.72, gwD + 0.04), whiteMat);
  gwParapet.position.set(gwCx, 19.70 + 0.36, gwCz);
  grp.add(gwParapet);

  // 3–6 层南北两立面：翡翠青绿教室窗 + 白色外廊栏杆
  const upperStep = upperH / 4;
  for (let fl = 0; fl < 4; fl++) {
    const fy = plinthTop + fl * upperStep;
    for (const side of [-1, 1]) {
      const zFace = gwCz + side * (gwD * 0.5);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(8.92, 0.22, 0.50), whiteMat);
      slab.position.set(gwCx, fy + 0.11, zFace + side * 0.24);
      grp.add(slab);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.88, 0.10), whiteMat);
      rail.position.set(gwCx, fy + 0.66, zFace + side * 0.42);
      grp.add(rail);
      for (const wx of [-46.4, -44.0, -41.6]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.72, 0.12), palette.glassMatte);
        win.position.set(wx, fy + 1.72, zFace + side * 0.06);
        grp.add(win);
      }
    }
  }
  // 一层穿楼门洞南北两面额枋金色立体牌匾「综 合 楼」（位于 1 层门洞顶、2 层镂空连廊下方，100% 对齐图 2 & 图 3！）
  const makeComplexSign = (zPos, rotY) => {
    const tex = makeSignDataTexture(320, 88, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#9e762c';
      ctx.font = '700 50px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('综  合  楼', w * 0.5, h * 0.52);
    });
    const m = makeMat({ map: tex, transparent: true, alphaTest: 0.02, roughness: 0.55, metalness: 0.25 });
    m.userData._noUvCheck = true;
    addNoticeFace(grp, m, gwCx, level2FloorY + 0.46, zPos + Math.cos(rotY) * 0.08, 4.32, 0.78, rotY);
  };
  makeComplexSign(-6.90, Math.PI); // 北口朝操场（-Z）
  makeComplexSign(13.30, 0);       // 南口朝小门/篮球场（+Z）

  // --- B. 两翼接缝与综合楼退台 ---
  const seamJoints = [
    // 北翼与东翼连接带 (z = -27.85, x = -69.4..-48.6)
    { x: -59.0, z: -27.85, w: 20.6, d: 0.68, y0: 5.05, h: 15.37 },
    // 综合楼主楼与东退台附楼连接缝 (x = -4.45, z = 3.1)
    { x: -4.45, z: 3.1, w: 0.56, d: 18.8, h: 16.95 },
  ];
  // 西翼基座至南突翼之间的 14cm 旧缝由背衬封住，外侧五道壁柱保持原位。
  const westSill = landmarkBox(grp, graniteMat, -58.94, 3.135, 17.005, 20.86, 6.23, 0.21, true);
  westSill.name = 'WestTeaching_SouthBaseJoint';
  for (const j of seamJoints) {
    const jm = new THREE.Mesh(new THREE.BoxGeometry(j.w, j.h, j.d), whiteMat);
    jm.position.set(j.x, (j.y0 ?? baseY) + j.h * 0.5, j.z);
    jm.castShadow = true;
    jm.receiveShadow = true;
    grp.add(jm);
  }

  // --- C. 全校平滑四坡砖红瓦顶 + 宽白平屋檐（零山墙、零互撞、1:1 对齐卫星图与实景仰拍！） ---
  const mainRoofBaseY = 20.48; // 高出 20.42m 女儿墙顶部 6cm，彻底杜绝 coplanarH
  // 1) 综合楼主楼（横跨穿楼大门洞与主楼，一整块大气四坡红瓦顶 + 宽出挑白檐，图 10/12！）
  addSmoothHipRoof(grp, {
    cx: -26.5, cz: 3.2, w: 43.4, d: 19.6,
    baseY: mainRoofBaseY, ridgeH: 2.55, overhang: 1.05, trimH: 0.30, trimWestInset: 0.11,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  // 综合楼东退台 5 层附楼宽白檐
  const eastEave = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.28, 20.4), whiteMat);
  eastEave.position.set(-0.4, 17.24, 3.1);
  grp.add(eastEave);

  // 2) 西教学楼仅保留西北和南端两段红瓦顶。
  // 西北红瓦坡顶
  addSmoothHipRoof(grp, {
    cx: -62.4, cz: -37.0, w: 13.0, d: 17.2,
    baseY: mainRoofBaseY, ridgeH: 2.15, overhang: 0.85, trimH: 0.28,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  // 东北端头楼 7 层加高退进檐廊 + 超大出挑白色平檐冠（1:1 还原小张红框「厚德博学 求实创新」7 层端头楼！）
  const neTowerCx = -50.1;
  const neTowerCz = -37.0;
  const ne7Body = new THREE.Mesh(new THREE.BoxGeometry(11.0, 2.55, 17.8), whiteMat);
  ne7Body.position.set(neTowerCx, mainRoofBaseY + 1.28, neTowerCz);
  ne7Body.castShadow = true;
  ne7Body.receiveShadow = true;
  grp.add(ne7Body);
  // 7 层超大出挑白色大挑檐板（东/北/南三面宽出挑 1.25m，还原红框顶层极具辨识度的斜切白挑檐！）
  const neEave = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.34, 20.4), whiteMat);
  neEave.position.set(neTowerCx + 0.35, mainRoofBaseY + 2.72, neTowerCz);
  neEave.castShadow = true;
  neEave.receiveShadow = true;
  grp.add(neEave);
  const neTopCap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.24, 19.0), graniteMat);
  neTopCap.position.set(neTowerCx + 0.25, mainRoofBaseY + 3.02, neTowerCz);
  grp.add(neTopCap);
  // 南檐止于 Z=17.35，距五道柱冠最近 4cm。东边在综合楼挑檐上方退一级，
  // 与 X=-49.14 的综合楼挑檐相接，且避开 X=-48.6725 的瓦面。
  landmarkBox(grp, whiteMat, -59.32, 20.725, 12.2, 20.36, 0.11, 10.3, true);
  addSmoothHipRoof(grp, {
    cx: -59.14, cz: 12.2, w: 20.16, d: 9.74,
    baseY: 20.78, ridgeH: 1.95, overhang: 0.28, trimH: 0.18,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  // 中庭东翼平屋面宽白檐
  const midEave = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.28, 33.4), whiteMat);
  midEave.position.set(-58.8, mainRoofBaseY + 0.14, -10.6);
  grp.add(midEave);

  // 3) 宿舍楼东西两座塔楼四坡红瓦顶 + 顶檐（图 13 左上角可见红瓦顶！）
  const dormRoofBaseY = 20.18;
  addSmoothHipRoof(dormRoofGroup, {
    cx: -45.8, cz: 39.5, w: 10.8, d: 13.8,
    baseY: dormRoofBaseY, ridgeH: 2.15, overhang: 0.80, trimH: 0.26,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  addSmoothHipRoof(dormRoofGroup, {
    cx: -1.2, cz: 39.5, w: 10.8, d: 13.8,
    baseY: dormRoofBaseY, ridgeH: 2.15, overhang: 0.80, trimH: 0.26,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  const dormCenterEave = new THREE.Mesh(new THREE.BoxGeometry(33.4, 0.26, 15.2), whiteMat);
  dormCenterEave.position.set(-23.5, dormRoofBaseY + 0.13, 39.5);
  dormRoofGroup.add(dormCenterEave);

  // 4) 小门西侧附楼深灰四坡顶
  addSmoothHipRoof(grp, {
    cx: -64.0, cz: 42.0, w: 17.2, d: 15.2,
    baseY: 14.38, ridgeH: 2.35, overhang: 0.78, trimH: 0.26,
    roofMat: slateRoofMat, trimMat: whiteMat,
  });
  return dormRoofGroup;
}

/**
 * 1) 南侧宿舍楼实景北立面（4 列弧形阳台与篮球海报框）
 */
function buildDormitoryNorthFacade(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_DormitorySignatureFacade';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const { floorYs } = SANYA_DORMITORY;
  const wallZ = 32.55;
  const whiteMat = palette.stoneWhite;
  const steelMat = makeMat({ color: 0xcfd6de, roughness: 0.35, metalness: 0.65 });
  const goldFrameMat = makeMat({ color: 0xb08b46, roughness: 0.55, metalness: 0.35 });
  const shirtWhiteMat = makeMat({ color: 0xf4f6f9, roughness: 0.85 });
  const pantsNavyMat = makeMat({ color: 0x1b1d22, roughness: 0.85 });

  // A/B. 两座楼梯塔的开放立面、踏步、平台和防护栏统一由 buildDormitoryInterior 生成。
  // 原中轴实体塔会堵住楼层通道，因此这里只保留四列弧形阳台和外墙装饰。

  // C. 4 列对称外挑半圆形弧阳台柱列（每列 2–6 层共 5 层半圆阳台 + 不锈钢栏杆 + 校服晾衣点缀，图 13！）
  const balconyXs = [-37.0, -29.2, -17.8, -10.0];
  const balR = 1.68;
  const semiSlabGeo = new THREE.CylinderGeometry(balR, balR, 0.24, 14, 1, false, Math.PI * 0.5, Math.PI);
  const semiRailGeo = new THREE.CylinderGeometry(balR - 0.06, balR - 0.06, 0.92, 14, 1, true, Math.PI * 0.5, Math.PI);
  const railCageMat = makeMat({ color: 0xdbe2ea, roughness: 0.42, metalness: 0.45, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const balconySlabs = [];
  const balconyTopCaps = [];
  const balconyRails = [];
  const balconyPosts = [];
  for (const bx of balconyXs) {
    for (let fl = 1; fl < floorYs.length; fl++) {
      const fy = floorYs[fl];
      balconySlabs.push({ position: [bx, fy - 0.12, wallZ - 0.02] });
      balconyRails.push({ position: [bx, fy + 0.46, wallZ] });

      // 弧形顶部不锈钢扶手细柱（5 根竖杆）
      for (let k = 0; k <= 4; k++) {
        const ang = Math.PI * (0.6 + k * 0.2);
        const px = bx + Math.sin(ang) * (balR - 0.08);
        const pz = wallZ + Math.cos(ang) * (balR - 0.08);
        balconyPosts.push({ position: [px, fy + 0.50, pz] });
      }

      // 晾晒的白短袖和黑色校裤。
      if ((fl + Math.abs(Math.round(bx))) % 2 === 0) {
        const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.08), shirtWhiteMat);
        shirt.position.set(bx - 0.35, fy + 1.45, wallZ - 0.95);
        const pants = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, 0.08), pantsNavyMat);
        pants.position.set(bx + 0.32, fy + 1.38, wallZ - 0.95);
        grp.add(shirt, pants);
      }
    }
    // 顶层阳台雨罩板
    balconyTopCaps.push({ position: [bx, floorYs.at(-1) + 3.10 + 0.12, wallZ] });
  }
  addInstancedBatch(grp, 'Dorm_BalconySlabs', semiSlabGeo, whiteMat, balconySlabs, { castShadow: true, receiveShadow: true });
  addInstancedBatch(grp, 'Dorm_BalconyTopCaps', semiSlabGeo, whiteMat, balconyTopCaps);
  addInstancedBatch(grp, 'Dorm_BalconyRailCages', semiRailGeo, railCageMat, balconyRails);
  addInstancedBatch(grp, 'Dorm_BalconyRailPosts', new THREE.CylinderGeometry(0.028, 0.028, 1.0, 5), steelMat, balconyPosts);

  // 从西向东取第 3、6 跨中心，跟随首层入口间的八跨柱网。
  const [west, east] = SANYA_DORMITORY.entrances;
  const pitch = (east.minX - west.maxX - 0.36) / 8;
  const bayCenter = (n) => west.maxX + 0.18 + (n - 0.5) * pitch;
  const posterSpecs = [
    { x: bayCenter(3), bg: '#2b4478', num: '24', tag: 'HOOPS' },
    { x: bayCenter(6), bg: '#9e2624', num: '23', tag: 'DREAM' },
  ];
  for (const ps of posterSpecs) {
    const pTex = makeSignDataTexture(160, 224, (ctx, w, h) => {
      ctx.fillStyle = ps.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d8b468';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      // 极简运动球衣剪影 + 背号
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.34, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5e0';
      ctx.font = '800 68px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ps.num, w * 0.5, h * 0.44);
      ctx.font = '700 22px sans-serif';
      ctx.fillText(ps.tag, w * 0.5, h * 0.78);
    });
    const pMat = makeMat({ map: pTex, roughness: 0.72 });
    pMat.userData._noUvCheck = true;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.64, 0.08), goldFrameMat);
    frame.position.set(ps.x, 2.82, wallZ - 0.12);
    const poster = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.52, 0.06), pMat);
    poster.position.set(ps.x, 2.82, wallZ - 0.22);
    grp.add(frame, poster);
  }
  return grp;
}

/**
 * 2) 操场主席台（横条 LED 屏 + 红框校名壁 + 12 盆圆盆绿植）+ 白色石护栏升旗台 + 东侧蓝白器材板房 + 内嵌大 LED 屏
 */
function buildGrandPodiumAndFlags(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_GrandPodiumAndFlags';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const cx = -19.5;
  const cz = -10.3;
  const baseY = 0.10;
  const deckH = 1.05;

  const arch = createArchKitBuilder(grp, {
    name: 'Arch_GrandPodium',
    originX: cx,
    originZ: cz,
    palette,
    addCollider,
  });

  const stageRedMat = makeMat({ color: 0x9b4638, roughness: 0.86, metalness: 0.0 });
  const crimsonFrameMat = makeMat({ color: 0xaf2622, roughness: 0.76 });
  const graniteMat = palette.stoneWarm;
  const whiteWallMat = palette.stoneWhite;
  const darkMetalMat = makeMat({ color: 0x262c34, roughness: 0.55, metalness: 0.3 });
  const redRoofMat = makeMat({ color: 0xb5533d, roughness: 0.84 });

  // 主席台砖红舞台台座（18m x 6.8m，高 1.05m）
  arch.addBox(0, baseY + deckH * 0.5, 0, 18.0, deckH, 6.8, stageRedMat);
  arch.addBox(0, baseY + deckH - 0.08, -3.45, 18.2, 0.18, 0.28, graniteMat);

  // 东西两侧 5 级混凝土踏步
  for (let s = 0; s < 5; s++) {
    const sh = (s + 1) * (deckH / 5);
    const stepOff = 9.0 + (4 - s) * 0.42 + 0.21;
    arch.addBox(-stepOff, baseY + sh * 0.5, -1.6, 0.42, sh, 2.8, graniteMat);
    arch.addBox( stepOff, baseY + sh * 0.5, -1.6, 0.42, sh, 2.8, graniteMat);
  }

  // 四根粗壮花岗岩方柱
  const colY0 = baseY + deckH;
  const colH = 5.05;
  for (const colX of [-7.4, -4.8, 4.8, 7.4]) {
    arch.addBox(colX, colY0 + 0.25, -2.55, 1.22, 0.50, 1.22, graniteMat);
    arch.addBox(colX, colY0 + colH * 0.5, -2.55, 1.00, colH, 1.00, graniteMat);
    arch.addBox(colX, colY0 + colH - 0.20, -2.55, 1.28, 0.42, 1.28, whiteWallMat);
  }

  // 经典多层叠级花岗岩檐口横梁
  const beamY = colY0 + colH;
  arch.addBox(0, beamY + 0.58, -0.3, 18.6, 1.16, 6.6, graniteMat);
  arch.addBox(0, beamY + 1.24, -0.3, 19.1, 0.24, 7.0, whiteWallMat);

  // 二层播音室（黑框观景窗 + 简洁四坡红瓦顶）
  const boothY = beamY + 1.36;
  const boothH = 2.55;
  arch.addBox(0, boothY + boothH * 0.5, 0.2, 14.8, boothH, 5.2, whiteWallMat);
  arch.addBox(0, boothY + boothH * 0.55, -2.44, 11.4, 1.38, 0.14, palette.glassMatte);
  arch.addBox(0, boothY + boothH * 0.55 + 0.70, -2.50, 11.7, 0.10, 0.16, darkMetalMat);
  arch.addBox(0, boothY + boothH * 0.55 - 0.70, -2.50, 11.7, 0.10, 0.16, darkMetalMat);
  for (const mx of [-3.8, 0, 3.8]) {
    arch.addBox(mx, boothY + boothH * 0.55, -2.50, 0.12, 1.44, 0.16, darkMetalMat);
  }

  // 舞台背墙 + 标志性深红立体门框（图 8 & 图 12 实拍！）
  arch.addBox(0, colY0 + colH * 0.5, 2.75, 16.0, colH, 0.5, whiteWallMat);
  arch.addBox(-5.6, colY0 + colH * 0.5, 2.38, 1.1, colH, 0.28, crimsonFrameMat);
  arch.addBox( 5.6, colY0 + colH * 0.5, 2.38, 1.1, colH, 0.28, crimsonFrameMat);
  arch.addBox(0, colY0 + colH - 0.35, 2.38, 12.3, 0.72, 0.28, crimsonFrameMat);
  arch.addLocalCollider(-9.2, 9.2, -3.5, 3.4);
  arch.flush();

  // 播音亭平滑低坡砖红四坡瓦顶（零山墙穿模！）
  addSmoothHipRoof(grp, {
    cx, cz: cz + 0.2, w: 15.0, d: 5.5,
    baseY: boothY + boothH + 0.04, ridgeH: 1.55, overhang: 0.65, trimH: 0.22,
    roofMat: redRoofMat, trimMat: whiteWallMat,
  });

  // 主席台正梁宽幅黑色底红字 LED 滚动条屏（图 7 / 图 10 / 图 12 标志横屏！）
  const stripTex = makeSignDataTexture(768, 96, (ctx, w, h) => {
    ctx.fillStyle = '#181a20';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff3b30';
    ctx.font = '700 44px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('三亚市第四中学  ·  厚德博学  求实创新', w * 0.5, h * 0.52);
  });
  const stripMat = makeMat({ map: stripTex, emissive: 0x3c0c0a, emissiveIntensity: 0.55, roughness: 0.35 });
  stripMat.userData._noUvCheck = true;
  const stripLed = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.88, 0.16), stripMat);
  stripLed.position.set(cx, colY0 + colH - 0.45, cz - 3.68);
  grp.add(stripLed);

  // 舞台背墙暖白校名大牌
  const boardTex = makeSignDataTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2ede6';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(w * 0.5, 62, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#2c7ec8'; ctx.stroke();
    ctx.fillStyle = '#c82b24'; ctx.font = '800 30px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('4', w * 0.5, 64);
    ctx.fillStyle = '#9e2622';
    ctx.font = '700 46px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillText('三亚市第四中学', w * 0.5, h * 0.56);
    ctx.fillStyle = '#5a4e46';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('SANYA NO.4 MIDDLE SCHOOL', w * 0.5, h * 0.78);
  });
  const boardMat = makeMat({ map: boardTex, roughness: 0.85 });
  boardMat.userData._noUvCheck = true;
  const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 0.12), boardMat);
  boardMesh.position.set(cx, colY0 + 2.25, cz + 2.38);
  grp.add(boardMesh);

  // 主席台正中檐口圆形校徽（白底天蓝环 + 红「4」）
  const badgeTex = makeSignDataTexture(160, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 74, 0, Math.PI * 2);
    ctx.fillStyle = '#f4f7fa'; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = '#2c7ec8'; ctx.stroke();
    ctx.fillStyle = '#c82b24';
    ctx.font = '800 76px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('4', w * 0.5, h * 0.54);
  });
  const badgeMat = makeMat({ map: badgeTex, transparent: true, roughness: 0.65 });
  badgeMat.userData._noUvCheck = true;
  const badgeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 20), [graniteMat, badgeMat, badgeMat]);
  badgeMesh.rotation.x = Math.PI * 0.5;
  badgeMesh.position.set(cx, beamY + 0.62, cz - 3.68);
  grp.add(badgeMesh);

  // 主席台前沿一整排圆盆灌木绿植（12 盆浅青圆盆 + 翠绿球冠，零自阴影，100% 还原图 8 实拍！）
  const potMat = makeMat({ color: 0x7cb2a2, roughness: 0.82 });
  const shrubMat = makeMat({ color: 0x458b3a, roughness: 0.90 });
  const potInstances = [];
  const shrubInstances = [];
  for (let i = 0; i < 12; i++) {
    const px = cx - 8.2 + i * 1.49;
    const pz = cz - 3.92;
    potInstances.push({ position: [px, baseY + 0.18, pz] });
    shrubInstances.push({ position: [px, baseY + 0.58, pz], scale: [1.0, 1.25, 1.0] });
  }
  addInstancedBatch(grp, 'Podium_PlanterPots', new THREE.CylinderGeometry(0.26, 0.20, 0.36, 10), potMat, potInstances);
  addInstancedBatch(grp, 'Podium_PlanterShrubs', new THREE.DodecahedronGeometry(0.38, 0), shrubMat, shrubInstances);

  // 主席台西侧内嵌于综合楼灰石柱框内的大型发光 LED 屏（高考/中考倒计时，图 6 & 图 9 实拍！）
  const ledX = -33.2;
  const ledZ = -7.02;
  const ledTex = makeSignDataTexture(512, 280, (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#dc221c');
    grd.addColorStop(0.55, '#f03e22');
    grd.addColorStop(1, '#c81c18');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    // 底部暖金光带
    ctx.fillStyle = 'rgba(255, 206, 92, 0.32)';
    ctx.fillRect(0, h - 42, w, 42);
    ctx.fillStyle = '#ffe863';
    ctx.font = '700 46px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('高考倒计时', w * 0.48, h * 0.24);
    ctx.fillStyle = '#3b6ef6';
    ctx.font = '800 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('9 天', w * 0.48, h * 0.44);
    ctx.fillStyle = '#ffe863';
    ctx.font = '700 44px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillText('中考倒计时', w * 0.48, h * 0.66);
    ctx.fillStyle = '#3b6ef6';
    ctx.font = '800 40px "Microsoft YaHei", sans-serif';
    ctx.fillText('27 天', w * 0.48, h * 0.84);
  });
  const ledFrame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 0.26), whiteWallMat);
  ledFrame.position.set(ledX, baseY + 3.65, ledZ + 0.08);
  const ledMat = makeMat({ map: ledTex, emissive: 0x6b1812, emissiveIntensity: 0.48, roughness: 0.35 });
  ledMat.userData._noUvCheck = true;
  const ledScreen = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 0.08), ledMat);
  ledScreen.position.set(ledX, baseY + 3.65, ledZ - 0.08);
  const bannerTex = makeSignDataTexture(512, 72, (ctx, w, h) => {
    ctx.fillStyle = '#f2f4f7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b92622';
    ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = '#b42520';
    ctx.font = '700 38px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('学 高 为 师    身 正 为 范', w * 0.5, h * 0.46);
  });
  const bannerMat = makeMat({ map: bannerTex, roughness: 0.85 });
  bannerMat.userData._noUvCheck = true;
  const bannerMesh = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.78, 0.10), bannerMat);
  bannerMesh.position.set(ledX, baseY + 1.38, ledZ - 0.04);
  grp.add(ledFrame, ledScreen, bannerMesh);

  // 主席台东侧白色石护栏两级升旗台 + 红毯踏步 + 3 根不锈钢旗杆（100% 还原图 7！）
  const flagX0 = -6.8;
  const flagZ0 = -11.4;
  const marbleMat = makeMat({ color: 0xf0f2f5, roughness: 0.78 });
  const carpetMat = makeMat({ color: 0xc22b26, roughness: 0.88 });
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.32, 3.2), marbleMat);
  base1.position.set(flagX0, baseY + 0.16, flagZ0);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.30, 2.5), marbleMat);
  base2.position.set(flagX0, baseY + 0.47, flagZ0);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.64, 0.85), carpetMat);
  carpet.position.set(flagX0, baseY + 0.32, flagZ0 - 1.55);
  grp.add(base1, base2, carpet);
  // 白色石护栏
  for (const bx of [-2.7, -1.3, 1.3, 2.7]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.18), marbleMat);
    post.position.set(flagX0 + bx, baseY + 0.98, flagZ0 - 1.15);
    grp.add(post);
  }
  for (const side of [-2.0, 2.0]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.12), marbleMat);
    rail.position.set(flagX0 + side, baseY + 1.28, flagZ0 - 1.15);
    grp.add(rail);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 0.14), marbleMat);
  backRail.position.set(flagX0, baseY + 0.88, flagZ0 + 1.15);
  grp.add(backRail);
  addCollider?.(flagX0 - 3.3, flagX0 + 3.3, flagZ0 - 1.6, flagZ0 + 1.6);

  const poleMat = makeMat({ color: 0xeef2f6, roughness: 0.32, metalness: 0.55 });
  const redFlagMat = makeMat({ color: 0xd6332c, roughness: 0.72, side: THREE.DoubleSide });
  const flagHeights = [10.6, 12.8, 10.6];
  [-1.9, 0, 1.9].forEach((dx, idx) => {
    const h = flagHeights[idx];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, h, 8), poleMat);
    pole.position.set(flagX0 + dx, baseY + 0.62 + h * 0.5, flagZ0);
    pole.castShadow = true;
    grp.add(pole);
    if (idx === 1) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.28), redFlagMat);
      flag.position.set(flagX0 + dx + 0.98, baseY + 0.62 + h - 0.82, flagZ0);
      grp.add(flag);
    }
  });

  // 升旗台最东侧蓝白集装箱体育器材室 + 红色文化展板（还原图 7 最左侧蓝白板房！）
  const cabinX = 1.4;
  const cabinZ = -9.6;
  const cabinWhiteMat = makeMat({ color: 0xeff3f7, roughness: 0.72 });
  const cabinBlueMat = makeMat({ color: 0x2665b8, roughness: 0.55 });
  const cabinBody = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.75, 2.9), cabinWhiteMat);
  cabinBody.position.set(cabinX, baseY + 1.375, cabinZ);
  cabinBody.castShadow = true;
  const cabinTop = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.16, 3.1), cabinBlueMat);
  cabinTop.position.set(cabinX, baseY + 2.80, cabinZ);
  const cabinBot = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 3.1), cabinBlueMat);
  cabinBot.position.set(cabinX, baseY + 0.07, cabinZ);
  grp.add(cabinBody, cabinTop, cabinBot);
  for (const cxOff of [-2.85, 2.85]) {
    for (const czOff of [-1.42, 1.42]) {
      const cPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), cabinBlueMat);
      cPost.position.set(cabinX + cxOff, baseY + 1.375, cabinZ + czOff);
      grp.add(cPost);
    }
  }
  const cabinSignTex = makeSignDataTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b92622';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe288';
    ctx.font = '700 32px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('校园风采 · 签名墙', w * 0.5, h * 0.48);
  });
  const cabinSignMat = makeMat({ map: cabinSignTex, roughness: 0.8 });
  cabinSignMat.userData._noUvCheck = true;
  const cabinPoster = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.1, 0.06), cabinSignMat);
  cabinPoster.position.set(cabinX, baseY + 1.42, cabinZ - 1.50);
  grp.add(cabinPoster);
  addCollider?.(cabinX - 3.0, cabinX + 3.0, cabinZ - 1.6, cabinZ + 1.6);
}

/**
 * 3) 正门（大门，1:1 真实宏伟比例总宽 24m！）：
 *    - 东侧浑厚巨型哑光青灰石材校名景墙（宽 6.2m × 高 5.2m，竖排金色「三亚市第四中学」「省一级学校」+ 浅金刻线 + 红花灌木）
 *    - 中央 10.6m 超宽宝蓝色电动伸缩门 + 16m 宽 4 级迎宾石材大台阶（正对远方「综合楼」穿楼大门洞轴线！）
 *    - 西侧巨型深灰青绿双层斜抛物拱门雕塑（跨度 9.2m × 高 9.2m × 粗厚 0.9m 拱肋 + 中间厚实弧形连梁）+ 门卫室 + 10.4m 宽深炭灰入口雨棚
 */
function buildMainGate(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_MainGate';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const baseY = 0.10;
  const gx = -43.5; // 宝蓝伸缩门中心对准综合楼穿楼大门洞轴线（还原图 2 门外透视！）
  const gz = -58.5;

  const deepArchMat = makeMat({ color: 0x475952, roughness: 0.78, metalness: 0.12 }); // 图 2 标志性深灰青绿巨型拱门
  const canopyMat = makeMat({ color: 0x262c34, roughness: 0.62, metalness: 0.28 });
  const glassMat = palette.glassMatte;
  const stepMat = palette.stoneLightGray;

  // A. 西侧巨型深灰青绿双层抛物拱门雕塑（跨度 9.2m × 高 9.2m × 粗壮厚实双拱肋 + 中间弧形连梁，100% 还原图 2 右下宏伟气势！）
  const buildMassiveArch = (cx, cz, span, height, thickness, depth) => {
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const x0 = (t0 - 0.5) * span;
      const x1 = (t1 - 0.5) * span;
      const y0 = 4 * height * t0 * (1 - t0);
      const y1 = 4 * height * t1 * (1 - t1);
      const len = Math.hypot(x1 - x0, y1 - y0) + 0.12;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      // 拱脚更厚重、拱顶收劲（还原图 2 雕塑张力！）
      const taper = 1.25 - 0.35 * Math.sin(Math.PI * (t0 + t1) * 0.5);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, thickness * taper, depth), deepArchMat);
      seg.position.set(cx + (x0 + x1) * 0.5, baseY + (y0 + y1) * 0.5, cz);
      seg.rotation.z = ang;
      seg.castShadow = true;
      seg.receiveShadow = true;
      grp.add(seg);
    }
  };
  const archCx = gx - 9.8; // x = -53.3，紧贴蓝门西端与校训楼东北角！
  buildMassiveArch(archCx, gz - 0.85, 9.2, 9.2, 0.88, 1.05);
  buildMassiveArch(archCx, gz + 1.85, 9.2, 9.2, 0.88, 1.05);
  // 双巨拱之间的粗厚弧形拉结横梁（图 2 右下角拱腹横梁结构！）
  const archTie1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.72, 2.8), deepArchMat);
  archTie1.position.set(archCx, baseY + 3.65, gz + 0.5);
  archTie1.castShadow = true;
  const archTie2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.52, 2.8), deepArchMat);
  archTie2.position.set(archCx, baseY + 7.25, gz + 0.5);
  grp.add(archTie1, archTie2);

  // 巨拱内侧门卫室
  const guardHouse = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.4, 5.2), palette.stoneWhite);
  guardHouse.position.set(archCx - 1.2, baseY + 1.7, gz + 0.8);
  guardHouse.castShadow = true;
  guardHouse.receiveShadow = true;
  grp.add(guardHouse);
  const guardRoof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.35, 5.7), canopyMat);
  guardRoof.position.set(archCx - 1.2, baseY + 3.55, gz + 0.8);
  grp.add(guardRoof);
  const guardWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 3.2), glassMat);
  guardWin.position.set(archCx + 1.05, baseY + 1.95, gz + 0.8);
  grp.add(guardWin);
  addCollider?.(archCx - 3.6, archCx + 1.2, gz - 1.8, gz + 3.6);

  // B. 东侧浑厚巨型哑光青灰石材校名景墙（宽 6.2m × 高 5.2m × 厚 0.95m，还原图 2 左下巨墙！）
  const wallCx = gx + 8.6; // x = -34.9
  const monoWallMat = makeMat({ color: 0x7f8885, roughness: 0.88, metalness: 0.04 });
  const monoWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 0.96), monoWallMat);
  monoWall.position.set(wallCx, baseY + 2.6, gz);
  monoWall.castShadow = true;
  monoWall.receiveShadow = true;
  grp.add(monoWall);
  const signTex = makeSignDataTexture(512, 440, (ctx, w, h) => {
    ctx.fillStyle = '#828b88';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(214, 198, 152, 0.52)';
    ctx.lineWidth = 3;
    for (let c = 1; c <= 4; c++) {
      const x = Math.round(w * (0.09 * c));
      ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 12); ctx.stroke();
      for (let r = 1; r <= 6; r++) {
        const y = Math.round(h * (r / 7));
        ctx.beginPath(); ctx.moveTo(x - Math.round(w * 0.09), y); ctx.lineTo(x, y); ctx.stroke();
      }
    }
    ctx.fillStyle = '#d0aa48';
    ctx.font = '700 48px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['三', '亚', '市', '第', '四', '中', '学'].forEach((ch, idx) => {
      ctx.fillText(ch, w * 0.72, 44 + idx * 58);
    });
    ctx.fillStyle = '#ba9642';
    ctx.font = '600 24px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ['海', '南', '省', '一', '级', '学', '校'].forEach((ch, idx) => {
      ctx.fillText(ch, w * 0.52, 174 + idx * 33);
    });
  });
  const signMat = makeMat({ map: signTex, roughness: 0.78 });
  signMat.userData._noUvCheck = true;
  const signPlate = new THREE.Mesh(new THREE.BoxGeometry(6.1, 5.1, 0.08), signMat);
  signPlate.position.set(wallCx, baseY + 2.6, gz - 0.54);
  grp.add(signPlate);

  // 校名巨墙前红橙开花灌木花坛带
  const bloomBushMat = makeMat({ color: 0x3b7b3c, roughness: 0.9 });
  const bloomFlowerMat = makeMat({ color: 0xd9482b, roughness: 0.85 });
  const bushStrip = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.76, 0.96), bloomBushMat);
  bushStrip.position.set(wallCx, baseY + 0.38, gz - 1.05);
  bushStrip.receiveShadow = false;
  grp.add(bushStrip);
  for (let i = 0; i < 7; i++) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.30), bloomFlowerMat);
    fl.position.set(wallCx - 2.7 + i * 0.90, baseY + 0.78, gz - 1.05);
    fl.receiveShadow = false;
    grp.add(fl);
  }
  addCollider?.(wallCx - 3.2, wallCx + 3.2, gz - 1.5, gz + 0.6);

  // C. 16m 超宽 4 级迎宾浅灰石材大台阶（错位前推零重叠，还原图 2 底沿长台阶！）
  for (let s = 0; s < 4; s++) {
    const sh = 0.08 + (3 - s) * 0.06;
    const st = new THREE.Mesh(new THREE.BoxGeometry(15.6, sh, 0.44), stepMat);
    st.position.set(gx - 0.8, baseY + sh * 0.5, gz - 0.70 - s * 0.45);
    st.receiveShadow = true;
    grp.add(st);
  }

  // D. 10.6m 超宽宝蓝色竖杆金属电动伸缩门（6 组主立柱 + 亮银顶帽 + 细竖杆，彻底放大至真实尺度！）
  const blueGateMat = makeMat({ color: 0x1c46a8, roughness: 0.42, metalness: 0.45 });
  const steelMat = makeMat({ color: 0xdce2ea, roughness: 0.32, metalness: 0.68 });
  const gateW = 10.4;
  const gateStartX = gx - 5.2; // x = -48.7 .. -38.3
  const majorGateBars = [];
  const minorGateBars = [];
  const gateCaps = [];
  for (let i = 0; i < 14; i++) {
    const isMajor = (i === 0 || i === 3 || i === 6 || i === 9 || i === 13);
    const barH = isMajor ? 2.12 : 1.92;
    const bx = gateStartX + i * (gateW / 13);
    (isMajor ? majorGateBars : minorGateBars).push({ position: [bx, baseY + barH * 0.5 + 0.14, gz] });
    if (isMajor) {
      gateCaps.push({ position: [bx, baseY + barH + 0.20, gz] });
    }
  }
  addInstancedBatch(grp, 'MainGate_MajorBars', new THREE.BoxGeometry(0.22, 2.12, 0.22), blueGateMat, majorGateBars, { castShadow: true });
  addInstancedBatch(grp, 'MainGate_MinorBars', new THREE.BoxGeometry(0.12, 1.92, 0.12), blueGateMat, minorGateBars, { castShadow: true });
  addInstancedBatch(grp, 'MainGate_BarCaps', new THREE.BoxGeometry(0.28, 0.16, 0.28), steelMat, gateCaps);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.3, 0.15, 0.24), steelMat);
  topRail.position.set(gx, baseY + 2.08, gz);
  const midRail = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.3, 0.10, 0.20), steelMat);
  midRail.position.set(gx, baseY + 1.12, gz);
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.3, 0.16, 0.28), steelMat);
  botRail.position.set(gx, baseY + 0.20, gz);
  grp.add(topRail, midRail, botRail);

  // E. 大门内侧加宽深炭灰入口雨棚（10.4m × 6.8m，与宏伟正门比例完全协调！）
  const canopyX = gx - 1.5;
  const canopyZ = gz + 4.8;
  const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.34, 6.8), canopyMat);
  canopyTop.position.set(canopyX, baseY + 3.85, canopyZ);
  canopyTop.castShadow = true;
  grp.add(canopyTop);
  for (const sx of [-4.8, 4.8]) {
    for (const sz of [-2.9, 2.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.75, 8), canopyMat);
      post.position.set(canopyX + sx, baseY + 1.875, canopyZ + sz);
      post.castShadow = true;
      grp.add(post);
    }
  }
}

// 直接挂在标志物组下，沿用 batchLandmarkBoxes 的材质与阴影分批。
function landmarkBox(grp, mat, x, y, z, w, h, d, castShadow = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  grp.add(mesh);
  return mesh;
}

// 窗的局部坐标：沿墙、标高、出墙。深色框四边围合，玻璃退在白色横梃和框口之后。
function addTeachingWindows(grp, palette, baseY, frame, white) {
  const mist = makeMat({ color: 0x9dbeb7, roughness: 0.78, metalness: 0.0 });
  mist.userData._isWindowGlass = true;
  function windowAt(east, center, y, w, h, louvers = 0) {
    const part = (mat, u, v, out, width, height, depth) => east
      ? landmarkBox(grp, mat, -48.27 + out, y + v, center + u, depth, height, width)
      : landmarkBox(grp, mat, center + u, y + v, 17.28 + out, width, height, depth);
    const rim = louvers ? 0.065 : 0.09;
    const innerW = w - rim * 2;
    const innerH = h - rim * 2;
    const depth = louvers ? 0.14 : 0.20;
    for (const s of [-1, 1]) {
      part(frame, s * (w - rim) / 2, 0, depth / 2 - 0.03, rim, h, depth);
      part(frame, 0, s * (h - rim) / 2, depth / 2, innerW, rim, depth + 0.06);
    }
    part(louvers ? mist : palette.glassMatte, 0, 0, 0.035, innerW, innerH, 0.01);
    if (louvers) {
      for (let i = 1; i <= louvers; i++) {
        const v = innerH * (i / (louvers + 1) - 0.5);
        part(white, 0, v, 0.105, innerW, 0.044, 0.07);
      }
    } else {
      part(white, 0, 0, 0.095, 0.052, innerH, 0.05);
      part(white, 0, innerH * 0.20, 0.165, innerW, 0.055, 0.03);
      part(white, 0, -h / 2 - 0.075, 0.105, w + 0.18, 0.09, 0.28);
    }
  }
  for (let fl = 0; fl < 5; fl++) {
    const y = baseY + 4.35 + fl * 3.18;
    for (const x of [-52.05, -50.45]) windowAt(false, x, y, 0.78, 0.96, 5);
    // -58.45 与 -53.85 两柱之间整跨留白。
    windowAt(false, -61.10, y, 1.65, 1.62);
    windowAt(false, -66.35, y, 1.06, 1.20);
    for (const z of [15.25 - 0.63, 15.25 + 0.63]) windowAt(true, z, y, 0.72, 0.92, 5);
  }
  windowAt(false, -51.25, baseY + 1.66, 0.74, 0.48, 3);
}

function buildSouthTeachingWing(grp, palette, baseY, white, frame, addCollider) {
  const trim = makeMat({ color: 0xe3e7eb, roughness: 0.83 });
  const box = (...args) => landmarkBox(grp, ...args);
  box(white, -58.77, baseY + 10.09, 17.16, 20.96, 20.18, 0.24);

  // 东墙以 (-48.38, 15.31) 为轴，净厚 0.22。南端由南墙及角柱包角，
  // 北端在原门墩柱头与四层廊板处退到 Z=13.73，保留结构缝。
  const edge = new THREE.Shape();
  edge.moveTo(-1.70, 0);
  edge.lineTo(1.97, 0);
  const galleryStep = (19.70 - 7.35) / 4;
  for (let i = 0; i < 4; i++) {
    const slab = 7.35 + i * galleryStep;
    const low = (i ? slab : 6.93) - baseY - 0.03;
    const high = slab + 0.25 - baseY;
    edge.lineTo(1.97, low);
    edge.lineTo(1.58, low);
    edge.lineTo(1.58, high);
    edge.lineTo(1.97, high);
  }
  edge.lineTo(1.97, 20.18);
  edge.lineTo(-1.70, 20.18);
  edge.closePath();
  const east = new THREE.Mesh(new THREE.ExtrudeGeometry(edge, { depth: 0.22, bevelEnabled: false }), white);
  east.rotation.y = Math.PI / 2;
  east.position.set(-48.49, baseY, 15.31);
  east.receiveShadow = true;
  grp.add(east);
  box(white, -48.32, baseY + 10.08, 17.06, 0.26, 20.10, 0.36);

  const beltY = baseY + 6.35;
  box(trim, -58.77, beltY, 17.34, 21.10, 0.24, 0.20, true);
  box(trim, -48.21, beltY, 15.24, 0.20, 0.24, 3.8, true);
  box(trim, -48.20, 20.28, 15.60, 0.42, 0.18, 3.44, true);
  // 两级柱冠均收在西南坡屋檐外侧，最近处仍有 4cm 净距。
  for (const x of [-68.90, -63.80, -58.45, -53.85, -48.62]) {
    const w = x === -68.90 || x === -48.62 ? 1.05 : 0.92;
    const foot = baseY - 0.03;
    box(trim, x, (foot + 20.41) / 2, 17.36, w, 20.41 - foot, 0.36, true);
    box(trim, x, 20.48, 17.53, w + 0.12, 0.18, 0.22, true);
    box(white, x, 20.61, 17.56, w + 0.24, 0.14, 0.34, true);
    addCollider?.(x - w / 2, x + w / 2, 17.18, 17.54);
  }
  addTeachingWindows(grp, palette, baseY, frame, white);
  addCollider?.(-69.3, -48.2, 16.85, 17.35);
  addCollider?.(-48.6, -48.27, 13.34, 16.85);
}

// 墙面长栏与独立双面栏共用排版，文字只绘制在正反面，窄边保留金属原色。
function makeCampusNotice(title, subtitle, columns, accent, wide = false) {
  const map = makeSignDataTexture(wide ? 2048 : 1024, wide ? 320 : 448, (ctx, w, h) => {
    const header = wide ? 82 : 100;
    const font = '"Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillStyle = '#f8faf2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, header);
    ctx.fillStyle = '#e7bf72';
    ctx.fillRect(0, header, w, 6);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 43px ' + font;
    ctx.fillText('三亚市第四中学 · ' + title, 30, header / 2, w * 0.65);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff0bd';
    ctx.font = '700 34px ' + font;
    ctx.fillText(subtitle, w - 32, header / 2, w * 0.27);

    const step = (w - 24) / columns.length;
    ctx.textAlign = 'left';
    columns.forEach(([label, ...lines], i) => {
      const x = 12 + step * i;
      const top = header + 24;
      ctx.fillStyle = '#d7e5df';
      ctx.fillRect(x + 6, top, step - 12, h - top - 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 9, top + 3, step - 18, h - top - 24);
      ctx.fillStyle = accent;
      ctx.fillRect(x + 9, top + 3, 10, 52);
      ctx.font = '700 30px ' + font;
      ctx.fillText(label, x + 34, top + 30);
      const row = (h - top - 84) / lines.length;
      lines.forEach((line, j) => {
        const y = top + 62 + j * row;
        ctx.fillStyle = '#d8e4de';
        ctx.fillRect(x + 26, y, step - 52, 2);
        ctx.fillStyle = '#355056';
        ctx.font = '500 24px ' + font;
        ctx.fillText(line, x + 32, y + row / 2, step - 64);
      });
    });
  });
  return makeMat({ map, roughness: 0.78 });
}

function addNoticeFace(grp, mat, x, y, z, width, height, yaw = 0) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  face.position.set(x, y, z);
  face.rotation.y = yaw;
  grp.add(face);
}

function buildSouthHallNotices(grp, baseY, addCollider) {
  const gold = makeMat({ color: 0xc89b4d, roughness: 0.54, metalness: 0.32 });
  const bulletin = makeCampusNotice('校园风采', '校园公告栏', [
    ['书香校园', '阅读分享 · 好书推荐', '经典诵读 · 读书笔记'],
    ['课堂内外', '学科实践 · 科学探究', '交流展示 · 合作学习'],
    ['社团风采', '美术作品 · 校园摄影', '合唱排练 · 器乐交流'],
    ['阳光体育', '课间锻炼 · 班级联赛', '文明观赛 · 安全运动'],
    ['志愿服务', '校园清洁 · 垃圾分类', '爱护绿植 · 节约用水'],
    ['温馨提示', '上下楼梯 · 靠右通行', '文明礼让 · 有序排队'],
  ], '#31796f', true);
  const y = baseY + 1.88;
  landmarkBox(grp, gold, -33.6, y, 13.32, 6.4, 1.15, 0.16, true);
  addNoticeFace(grp, bulletin, -33.6, y, 13.43, 6.26, 1.02);

  // 看台最前一级占 Z=14.415..14.885，至球场只有 0.315m。西端一盆落地，
  // 其余三盆坐在最低一级上，球冠外沿不超过 Z=15.16。
  const pots = [], leaves = [];
  for (const [x, z, rise] of [[-38.68, 14.88, 0], [-37.88, 14.68, 0.34], [-37.08, 14.61, 0.34], [-36.28, 14.68, 0.34]]) {
    pots.push({ position: [x, baseY + rise + 0.18, z] });
    leaves.push({ position: [x, baseY + rise + 0.62, z] });
    if (!rise) addCollider?.(x - 0.2, x + 0.2, z - 0.2, z + 0.2);
  }
  addInstancedBatch(grp, 'SouthHall_Pots', new THREE.CylinderGeometry(0.19, 0.145, 0.36, 16),
    makeMat({ color: 0xac6550, roughness: 0.86 }), pots, { castShadow: true });
  addInstancedBatch(grp, 'SouthHall_Shrubs', new THREE.IcosahedronGeometry(0.28, 1),
    makeMat({ color: 0x508b40, roughness: 0.94, flatShading: true }), leaves, { castShadow: true });
}

function buildTeachingPavilion(grp, palette, baseY, addCollider) {
  const { x: cx, z: cz, width, height, depth } = TEACHING_PAVILION_DECK;
  const stone = palette.stoneLightGray;
  const wood = makeMat({ color: 0x99452b, roughness: 0.81 });
  const cedar = makeMat({ color: 0xbf6035, roughness: 0.79 });
  const box = (mat, x, dy, z, w, h, d) => landmarkBox(grp, mat, x, baseY + dy, z, w, h, d, true);
  box(stone, cx, height / 2, cz, width, height, depth);
  const postsX = [-47.65, -44.15];
  const postsZ = [-25.1, -22.0, -18.9];
  for (const x of postsX) {
    for (const z of postsZ) {
      box(stone, x, height + 0.09, z, 0.28, 0.24, 0.28);
      box(wood, x, 1.565, z, 0.18, 2.57, 0.18);
      addCollider?.(x - 0.12, x + 0.12, z - 0.12, z + 0.12);
    }
  }

  // 每跨十个完整菱格，透明区域直接透景；六个跨间共用一张纹理。
  const latticeMap = makeSignDataTexture(1200, 120, (ctx, w, h) => {
    ctx.beginPath();
    for (let u = -h; u <= w; u += h) {
      ctx.moveTo(u, h);
      ctx.lineTo(u + h, 0);
      ctx.moveTo(u, 0);
      ctx.lineTo(u + h, h);
    }
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#913c20';
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#d8713c';
    ctx.stroke();
  });
  const lattice = makeMat({ map: latticeMap, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
  const panels = [];
  function bay(x, z, span, alongZ) {
    const length = span - 0.12;
    for (const [dy, h] of [[2.39, 0.08], [2.77, 0.10]]) {
      box(wood, x, dy, z, alongZ ? 0.12 : length, h, alongZ ? length : 0.12);
    }
    panels.push({
      position: [x, baseY + 2.575, z],
      rotation: [0, alongZ ? Math.PI / 2 : 0, 0],
      scale: [span - 0.18, 0.29, 1],
    });
  }
  for (const x of postsX) {
    for (const z of [-23.55, -20.45]) bay(x, z, 3.1, true);
    box(wood, x, 2.86, cz, 0.24, 0.14, 6.80);
  }
  for (const z of [postsZ[0], postsZ[2]]) bay(cx, z, 3.5, false);
  addInstancedBatch(grp, 'TeachingPavilion_Lattice', new THREE.PlaneGeometry(), lattice, panels);

  // 九根横檩向两侧各挑出柱轴 0.38m。雨板向东微落，最高点低于文化牌下沿 3.125m。
  for (let i = -4; i <= 4; i++) box(cedar, cx, 2.94, cz + i * 0.75, 4.26, 0.08, 0.15);
  const rain = makeMat({
    color: 0xcce3e1, roughness: 0.78, metalness: 0.0, transparent: true, opacity: 0.28,
    side: THREE.DoubleSide, depthWrite: false,
  });
  rain.userData._isSkylightGlass = true;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.30, 6.80), rain);
  pane.rotation.set(-Math.PI / 2, 0, -0.003, 'ZXY');
  pane.position.set(cx, baseY + 3.017, cz);
  grp.add(pane);

  const lamp = makeMat({ color: 0xfff8e1, emissive: 0xffe4a8, emissiveIntensity: 0.72, roughness: 0.65 });
  for (const z of [-23.5, -20.5]) {
    box(wood, cx, 2.87, z, 0.46, 0.12, 0.34);
    box(lamp, cx, 2.79, z, 0.39, 0.10, 0.27);
  }
  // 南跨长凳沿南沿横放，避开区域③两个门洞到操场的直行线。
  for (const [x, z, alongX] of [[-47.25, -23.55, false], [cx, -18.80, true]]) {
    const benchPart = (mat, along, across, y, length, h, width) => {
      if (alongX) box(mat, x + along, y, z + across, length, h, width);
      else box(mat, x + across, y, z + along, width, h, length);
    };
    for (const offset of [-0.78, 0.78]) benchPart(stone, offset, 0, height + 0.185, 0.18, 0.43, 0.34);
    for (const offset of [-0.15, 0, 0.15]) benchPart(cedar, 0, offset, height + 0.405, 2.20, 0.09, 0.12);
    const dx = alongX ? 1.1 : 0.21, dz = alongX ? 0.21 : 1.1;
    addCollider?.(x - dx, x + dx, z - dz, z + dz);
  }
}

function buildTeachingNoticeRow(grp, baseY, addCollider) {
  const alloy = makeMat({ color: 0xd6e2e2, roughness: 0.48, metalness: 0.45 });
  const mint = makeMat({ color: 0x8dbdb0, roughness: 0.60, metalness: 0.23 });
  function board(x, z, span, alongZ, notice) {
    const box = (mat, u, dy, w, h, d) => alongZ
      ? landmarkBox(grp, mat, x, baseY + dy, z + u, d, h, w, true)
      : landmarkBox(grp, mat, x + u, baseY + dy, z, w, h, d, true);
    box(alloy, 0, 1.26, span, 1.14, 0.16);
    box(mint, 0, 1.86, span - 0.06, 0.12, 0.40);
    for (const s of [-1, 1]) {
      const post = s * (span / 2 - 0.17);
      box(alloy, post, 0.41, 0.11, 0.62, 0.11);
      box(mint, post, 0.065, 0.21, 0.29, 0.24);
      // 反面另转 180°，背向操场阅读时不镜像。
      addNoticeFace(grp, notice, x + (alongZ ? s * 0.11 : 0), baseY + 1.26,
        z + (alongZ ? 0 : s * 0.11), span - 0.14, 1.0,
        alongZ ? s * Math.PI / 2 : (s === 1 ? 0 : Math.PI));
    }
    const dx = alongZ ? 0.14 : span / 2;
    const dz = alongZ ? span / 2 : 0.14;
    addCollider?.(x - dx, x + dx, z - dz, z + dz);
  }
  // 树池东侧留出 Z=-23.6..-21.0 的豁口，南端不做横栏。
  board(-40.75, -19.7, 2.6, true, makeCampusNotice('校园公告栏', '通知与活动', [
    ['校园通知', '课间有序通行', '雨天注意防滑', '爱护公共设施'],
    ['社团活动', '校园阅读分享', '美术作品展示', '体育社团交流'],
    ['活动提示', '提前了解安排', '按时参加活动', '离场清理场地'],
  ], '#28786e'));
  board(-40.75, -24.9, 2.6, true, makeCampusNotice('德育光荣榜', '值班公布栏', [
    ['文明班级', '礼貌待人', '团结互助', '诚实守信'],
    ['校园之星', '热心公益', '勤奋好学', '尊师友爱'],
    ['值班安排', '早读 · 教学区', '课间 · 楼道口', '放学 · 校门口'],
  ], '#ae4838'));
  board(-43.0, -26.8, 1.38, false, makeCampusNotice('校园生活', '文明倡议', [
    ['绿色校园', '节约水电', '爱护花木'],
    ['文明休憩', '轻声交流', '保持整洁'],
  ], '#367b57'));
}

function buildTeachingDutyRoom(grp, palette, baseY, addCollider) {
  const tile = makeSignDataTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d2d9d9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7f8f4';
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) ctx.fillRect(x + 1, y + 1, 62, 30);
    }
  });
  const wall = makeMat({ map: tile, roughness: 0.72 });
  const sash = makeMat({ color: 0xb9c5c8, metalness: 0.40, roughness: 0.52 });
  const box = (mat, x, dy, z, w, h, d) => landmarkBox(grp, mat, x, baseY + dy, z, w, h, d, true);
  const z = -26.65;
  box(wall, -46.52, 1.26, z, 2.32, 2.52, 1.64);
  box(palette.stoneLightGray, -46.50, 2.57, z, 2.60, 0.16, 1.90);
  // 东向服务窗：整圈银色边框、两扇玻璃、外挑窗台。
  box(sash, -45.35, 1.51, z, 0.10, 1.14, 1.36);
  for (const s of [-1, 1]) box(palette.glassMatte, -45.26, 1.51, z + s * 0.32, 0.02, 1.00, 0.58);
  box(palette.stoneLightGray, -45.285, 0.93, z, 0.17, 0.10, 1.46);
  // 门与把手均在南檐投影以内，亭房和花架分别计算碰撞。
  box(sash, -46.55, 1.07, -25.82, 1.04, 2.08, 0.08);
  box(palette.stoneDarkTrim, -46.55, 1.04, -25.74, 0.92, 2.02, 0.02);
  box(sash, -46.20, 1.01, -25.715, 0.045, 0.30, 0.03);
  addCollider?.(-47.80, -45.20, -27.60, -25.70);
}

/**
 * 4) 教学楼南翼、东口花架与公告栏、校训标牌、核心价值观牌与空调外机阵列。
 */
// 梯间内外共用一堵开窗墙，窗格直接落在洞内；旧外皮不得从玻璃背后封住视线。
function addTeachingStairWindows(grp, stair, faceX, z0, z1, top, wall, glass, frame) {
  const { floorYs } = SANYA_TEACHING;
  const { windowZ, maxX } = stair;
  const a = windowZ - 0.775, b = windowZ + 0.775;
  const depth = faceX + 0.09 - (maxX - 0.14);
  const pier = (left, right, bottom, head) => {
    landmarkBox(grp, wall, faceX + 0.09 - depth / 2, (bottom + head) / 2,
      (left + right) / 2, depth, head - bottom, right - left);
  };
  // 原有外皮在两侧按原厚度延续，楼梯间范围才加深窗洞。
  for (const [left, right] of [[z0, stair.minZ], [stair.maxZ, z1]]) {
    landmarkBox(grp, wall, faceX, (5.05 + top) / 2, (left + right) / 2, 0.18, top - 5.05, right - left);
  }
  pier(stair.minZ, a, floorYs[1], top);
  pier(b, stair.maxZ, floorYs[1], top);
  let cursor = floorYs[1];
  for (const y of floorYs.slice(1)) {
    const half = Math.min(0.875, SANYA_TEACHING.stairTopY - y - 1.16);
    const center = y + 1;
    pier(a, b, cursor, center - half);
    landmarkBox(grp, glass, faceX + 0.05, center, windowZ, 0.04, half * 2 - 0.08, b - a - 0.08);
    for (const z of [a + 0.02, windowZ, b - 0.02]) {
      landmarkBox(grp, frame, faceX + 0.05, center, z, 0.11, half * 2 - 0.08, 0.04);
    }
    for (const h of [center - half + 0.02, center + half - 0.02]) {
      landmarkBox(grp, frame, faceX + 0.05, h, windowZ, 0.11, 0.04, b - a);
    }
    cursor = center + half;
  }
  pier(a, b, cursor, top);
}

function buildCampusSignageAndAC(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_CampusSignageAndAC';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const baseY = 0.10;

  // A. 西侧教学楼东北端 7 层标志性立面（x = -44.5, z ∈ [-46.0, -28.0]，1:1 复刻小张红框实拍！）
  //   三段式非对称构图（自南向北 / 图中自左向右）：
  //   - 左列 (z = -30.0): 纯白实墙 + 1F 敞开口 + 2F–7F 竖直单列方形浅青绿窗
  //   - 中段 (z = -34.8): 1–2F 浅灰花岗岩门楼（1F 门洞 + 金字「教学楼」+ 2F 弧顶拱窗 + 叠级灰石门楣）+ 3–6F 贯通双浅灰花岗岩大竖柱夹深凹白栏杆格栅走廊 + 7F 开放退进檐廊
  //   - 右段 (z ∈ [-46.0, -37.6]): 整片无窗雪白大实墙 + 竖排暗红大字「厚德博学  求实创新」
  const pureWhiteWallMat = makeMat({ color: 0xf5f7fa, roughness: 0.84 });
  const graniteColumnMat = makeMat({ color: 0xc2c8d0, roughness: 0.86 });
  const darkEntryMat = makeMat({ color: 0x262c34, roughness: 0.90 });
  const grilleMat = makeMat({ color: 0x3b444c, roughness: 0.65, metalness: 0.3 });

  // 2–7F 保留整面纯白底墙；1F 只保留北段校训墙，下方门楼区让出真实门洞。
  const neFaceX = -44.42;
  addTeachingStairWindows(grp, SANYA_TEACHING.northStair, neFaceX, -46.0, -28.0, 20.30,
    pureWhiteWallMat, palette.glassMatte, grilleMat);
  const neNorthLowerFace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.95, 8.8), pureWhiteWallMat);
  neNorthLowerFace.position.set(neFaceX, 2.575, -41.6);
  neNorthLowerFace.receiveShadow = true;
  grp.add(neNorthLowerFace);

  // 右段大白墙上的水平装饰腰线（2F 顶与 6F 顶两条极简灰白线脚，还原红框右侧层次）
  for (const ly of [baseY + 6.95, baseY + 20.15]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 8.3), graniteColumnMat);
    band.position.set(neFaceX + 0.10, ly, -41.8);
    grp.add(band);
  }

  // 右段竖排暗红校训「厚德博学  求实创新」（贴于纯白无窗大墙中央，z = -41.8！）
  const mottoTex = makeSignDataTexture(180, 768, (ctx, w, h) => {
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8f1f1b';
    ctx.font = '700 76px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['厚', '德', '博', '学', '', '求', '实', '创', '新'].forEach((ch, idx) => {
      if (ch) ctx.fillText(ch, w * 0.5, 62 + idx * 78);
    });
  });
  const mottoMat = makeMat({ map: mottoTex, roughness: 0.84 });
  mottoMat.userData._noUvCheck = true;
  const mottoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 12.6, 2.8), mottoMat);
  mottoMesh.position.set(neFaceX + 0.14, baseY + 13.6, -41.8);
  grp.add(mottoMesh);


  // 中段（巨柱拱门核心段 z = -34.8）：1–2F 浅灰花岗岩门楼 + 2F 弧顶拱窗 + 3–6F 双花岗岩大竖柱夹格栅走廊！
  const coreZ = -34.8;
  // 两侧贯通 1–6F 粗壮浅灰花岗岩大竖柱（底部 1–2F 更粗厚，3–6F 挺拔直冲 6F 顶！）
  for (const dz of [-2.35, 2.35]) {
    const basePil = new THREE.Mesh(new THREE.BoxGeometry(0.58, 5.55, 1.48), graniteColumnMat);
    basePil.position.set(neFaceX + 0.28, (SANYA_TEACHING.floorY + 7.20) * 0.5, coreZ + dz);
    basePil.castShadow = true;
    const upperPil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 13.30, 1.18), graniteColumnMat);
    upperPil.position.set(neFaceX + 0.24, baseY + 7.14 + 6.65, coreZ + dz);
    upperPil.castShadow = true;
    grp.add(basePil, upperPil);
  }
  // 2F 顶厚重凸出浅灰花岗岩叠级门楣檐口（y = 6.95m）
  const portalCornice = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 6.60), graniteColumnMat);
  portalCornice.position.set(neFaceX + 0.36, baseY + 7.05, coreZ);
  portalCornice.castShadow = true;
  const portalSubBeam = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.45, 5.80), graniteColumnMat);
  portalSubBeam.position.set(neFaceX + 0.26, baseY + 6.50, coreZ);
  grp.add(portalCornice, portalSubBeam);

  // 两扇 1F 门洞上方保留金字与 2F 微拱顶黑格栅窗，不放实心假门板。
  const neArchWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.10, 3.10), darkEntryMat);
  neArchWin.position.set(neFaceX + 0.12, 5.83, coreZ);
  // 微拱窗拱顶弧线框
  const archTopBar = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.16, 14, 1, false, 0, Math.PI), graniteColumnMat);
  archTopBar.rotation.z = -Math.PI * 0.5;
  archTopBar.scale.set(0.32, 1.0, 1.0);
  archTopBar.position.set(neFaceX + 0.16, 6.28, coreZ);
  grp.add(neArchWin, archTopBar);
  for (let gx = -1.1; gx <= 1.1; gx += 0.55) {
    const vbar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 0.06), pureWhiteWallMat);
    vbar.position.set(neFaceX + 0.22, 5.83, coreZ + gx);
    grp.add(vbar);
  }
  // 两处教学楼共用透明金字。深金侧边与高光表现字厚，单面朝东，不生成背板。
  const teachingGold = makeSignDataTexture(576, 128, (ctx, w, h) => {
    ctx.font = '700 92px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const gold = ctx.createLinearGradient(0, 16, 0, h - 16);
    gold.addColorStop(0, '#ffe18a');
    gold.addColorStop(0.50, '#d6a742');
    gold.addColorStop(1, '#aa7527');
    for (const [i, ch] of [...'教学楼'].entries()) {
      const x = w / 2 + (i - 1) * 158;
      ctx.fillStyle = '#85591e';
      for (let d = 5; d > 0; d--) ctx.fillText(ch, x + d, h / 2 + d);
      ctx.fillStyle = gold;
      ctx.fillText(ch, x, h / 2);
    }
  });
  const teachingSign = makeMat({ map: teachingGold, transparent: true, alphaTest: 0.02,
    side: THREE.FrontSide, roughness: 0.55, metalness: 0.25 });
  addNoticeFace(grp, teachingSign, neFaceX + 0.098, 4.86, coreZ, 3.15, 0.36, Math.PI / 2);

  // 两根门楼柱的首层柱脚落在 1.65m 门厅平台，并注册窄幅柱碰撞。
  for (const dz of [-2.35, 2.35]) {
    const pillarZ = coreZ + dz;
    addCollider?.(neFaceX + 0.28 - 0.29, neFaceX + 0.28 + 0.29,
      pillarZ - 0.74, pillarZ + 0.74);
  }

  // 3–6F 双柱之间的 4 层深凹白栏杆格栅走廊洞
  for (let fl = 0; fl < 4; fl++) {
    const cy = baseY + 8.65 + fl * 3.15;
    const cav = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.28, 3.30), darkEntryMat);
    cav.position.set(neFaceX + 0.12, cy, coreZ);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.82, 3.34), pureWhiteWallMat);
    rail.position.set(neFaceX + 0.16, cy - 0.75, coreZ);
    grp.add(cav, rail);
    for (let bar = 0; bar < 2; bar++) {
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 3.24), grilleMat);
      hbar.position.set(neFaceX + 0.22, cy + 0.10 + bar * 0.48, coreZ);
      grp.add(hbar);
    }
  }
  // 7F 顶层双柱上方退进开放檐廊凹口 + 北侧横长顶窗（还原红框最顶部 7 层！）
  const ne7Loggia = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.95, 4.4), darkEntryMat);
  ne7Loggia.position.set(neFaceX + 0.05, baseY + 21.65, coreZ);
  const ne7NorthWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 6.2), palette.glassMatte);
  ne7NorthWin.position.set(neFaceX + 0.08, baseY + 21.75, -41.8);
  grp.add(ne7Loggia, ne7NorthWin);

  // B. 教学楼东立面（含拐角与大树背后段）1:1 实景纯白立体造型（精准还原小张红圈 1 & 红圈 2 & 红框左侧！）
  //   - 通体纯白平滑外墙面覆盖整个操场侧东立面 (x = -48.46, z = -27.8 .. -7.2)
  //   - 大树背后段 (z = -27.2 .. -19.2): 2–6F 整齐明亮浅青绿教室窗列
  //   - 南跨：区域②敞口上方透明金字，二层以上保留方形绿窗
  //   - 北跨：首层教室窗，二层以上保留白护栏与防护格栅
  addTeachingStairWindows(grp, SANYA_TEACHING.middleStair, -48.46, -27.8, -7.2, 20.20,
    pureWhiteWallMat, palette.glassMatte, grilleMat);

  // 二楼窗中心原在 5.55m，靠牌的两扇只抬窗台，避免牌顶穿入玻璃。
  const cvY = 4.72, cvHeight = 1.05, cvZ = -21.6, cvWidth = 4.2;
  const cvTop = cvY + cvHeight / 2;
  for (let fl = 0; fl < 5; fl++) {
    const wy = SANYA_TEACHING.floorYs[fl + 1] + 1.0;
    for (const wz of [-20.4, -23.4, -26.2]) {
      const aboveBoard = Math.abs(wz - cvZ) < (cvWidth + 1.72) / 2;
      const sill = aboveBoard ? Math.max(wy - 0.84, cvTop + 0.055) : wy - 0.84;
      const head = Math.min(wy + 0.84, SANYA_TEACHING.stairTopY - 0.04);
      const bwin = new THREE.Mesh(new THREE.BoxGeometry(0.14, head - sill, 1.72), palette.glassMatte);
      bwin.position.set(-48.32, (head + sill) / 2, wz);
      grp.add(bwin);
    }
  }

  // 中楼梯钢门框上方的无底板金字。
  addNoticeFace(grp, teachingSign, -48.345, 4.78, -9.8, 3.42, 0.72, Math.PI / 2);

  // 北跨：楼上宽幅横向防护网走廊大洞。
  for (let fl = 0; fl < 4; fl++) {
    const cy = baseY + 5.75 + fl * 3.35;
    const cav = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 4.40), darkEntryMat);
    cav.position.set(-48.32, cy, -14.8);
    // 下部白栏杆 + 上部横竖金属防护格栅条
    const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 4.44), pureWhiteWallMat);
    lowerRail.position.set(-48.28, cy - 0.78, -14.8);
    grp.add(cav, lowerRail);
    for (let bar = 0; bar < 3; bar++) {
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 4.36), grilleMat);
      hbar.position.set(-48.24, cy - 0.15 + bar * 0.48, -14.8);
      grp.add(hbar);
    }
  }

  // 宿舍楼保留原有实体底板。
  const makeLabelBoard = (text, w, h, x, y, z, rotY = 0) => {
    const tex = makeSignDataTexture(256, 80, (ctx, cw, ch) => {
      ctx.fillStyle = '#f4f6f9';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#a47d34';
      ctx.font = '700 46px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cw * 0.5, ch * 0.52);
    });
    const m = makeMat({ map: tex, roughness: 0.60, metalness: 0.25 });
    m.userData._noUvCheck = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.10), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    grp.add(mesh);
  };
  makeLabelBoard('宿  舍  楼', 4.6, 1.02, -46.0,  4.45, 32.26, Math.PI);

  // C. 教学楼东口北侧红黄社会主义核心价值观文化牌（还原图 2/8/9！）
  const cvTex = makeSignDataTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d42c24';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4d36a';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#b9221d';
    ctx.font = '700 32px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('富强  民主  文明  和谐', w * 0.5, h * 0.36);
    ctx.fillText('自由  平等  公正  法治', w * 0.5, h * 0.70);
  });
  const cvMat = makeMat({ map: cvTex, roughness: 0.78 });
  cvMat.userData._noUvCheck = true;
  const cvBoard = new THREE.Mesh(new THREE.BoxGeometry(0.10, cvHeight, cvWidth), cvMat);
  cvBoard.position.set(-48.30, cvY, cvZ);
  grp.add(cvBoard);

  // D. 南突翼及综合楼南口、教学楼东广场。
  buildSouthTeachingWing(grp, palette, baseY, pureWhiteWallMat, grilleMat, addCollider);
  buildSouthHallNotices(grp, baseY, addCollider);
  buildTeachingPavilion(grp, palette, baseY, addCollider);
  buildTeachingNoticeRow(grp, baseY, addCollider);
  buildTeachingDutyRoom(grp, palette, baseY, addCollider);

  // E. 教学楼 / 综合楼 / 宿舍楼白色空调外机轻量化 InstancedMesh 阵列（零性能负担，海南校园实景灵魂！）
  const acSpecs = [];
  // 综合楼北/南窗下
  for (let fl = 0; fl < 4; fl++) {
    const y = 6.95 + fl * 3.35;
    for (let x = -36; x <= -8; x += 4.6) {
      acSpecs.push({ x, y, z: 13.42, rotY: 0 });
    }
    // 穿楼门洞南侧绿窗旁空调机（图 3 实拍！）
    for (const x of [-46.4, -44.0, -41.6]) {
      acSpecs.push({ x, y, z: 13.42, rotY: 0 });
    }
  }
  // 西侧教学楼东立面（朝操场与大树）
  for (let fl = 0; fl < 4; fl++) {
    const y = 6.95 + fl * 3.35;
    for (let z = -25; z <= -10; z += 4.8) {
      acSpecs.push({ x: -48.32, y, z, rotY: Math.PI * 0.5 });
    }
  }
  const dormACStart = acSpecs.length;
  // 宿舍楼北立面阳台下（图 13 密布白空调！）
  for (let fl = 0; fl < 5; fl++) {
    const y = 4.15 + fl * 3.15;
    for (const x of [-47.5, -43.0, -34.2, -32.2, -26.5, -20.5, -14.8, -12.8, -4.5, -0.5]) {
      acSpecs.push({ x, y, z: 32.26, rotY: Math.PI });
    }
  }
  const acMat = makeMat({ color: 0xeef1f5, roughness: 0.72 });
  const acFanMat = makeMat({ color: 0x3b424b, roughness: 0.85 });
  const acInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.76, 0.52, 0.28), acMat, acSpecs.length);
  const fanInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10), acFanMat, acSpecs.length);
  const dummy = new THREE.Object3D();
  acSpecs.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.updateMatrix();
    acInst.setMatrixAt(i, dummy.matrix);

    const dx = Math.sin(s.rotY) * 0.15;
    const dz = Math.cos(s.rotY) * 0.15;
    dummy.position.set(s.x + dx - Math.cos(s.rotY) * 0.12, s.y, s.z + dz + Math.sin(s.rotY) * 0.12);
    dummy.rotation.set(Math.PI * 0.5, 0, -s.rotY);
    dummy.updateMatrix();
    fanInst.setMatrixAt(i, dummy.matrix);
  });
  acInst.instanceMatrix.needsUpdate = true;
  fanInst.instanceMatrix.needsUpdate = true;
  grp.add(acInst, fanInst);
  return (showDorm) => {
    acInst.count = fanInst.count = showDorm ? acSpecs.length : dormACStart;
  };
}

/**
 * 5) 小门（后门）+ 「书」字传统文化墙 + 3 石方凳 + 玻璃宣传栏 + 黑红黄移动铁马护栏（还原图 4 实拍！）
 */
function buildSmallGateAndCultureWall(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_SmallGateAndCultureWall';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const baseY = 0.10;
  const darkTileMat = makeMat({ color: 0x323840, roughness: 0.82 });
  const warmStoneMat = palette.stoneWarm;
  const frameMat = makeMat({ color: 0x5c5349, roughness: 0.72 });
  const greenWallMat = makeMat({ color: 0x3f8f38, roughness: 0.90 });

  // 后门（小门，x = -78.0, z = 19.6 .. 34.4，1:1 复刻实拍图 1「四支金尖铅笔雕塑墙 + 红白道闸 + 深灰弧形门卫室」！）
  const pencilWallMat = makeMat({ color: 0x6f7d72, roughness: 0.86, metalness: 0.04 });
  const goldTipMat = makeMat({ color: 0xdca92e, roughness: 0.35, metalness: 0.58 });
  const redBrickApronMat = makeMat({ color: 0xb64b44, roughness: 0.88 });
  const gateBoxMat = makeMat({ color: 0x454b52, roughness: 0.65, metalness: 0.25 });
  const darkArchMat = makeMat({ color: 0x4f5856, roughness: 0.78 });
  const gateX = SMALL_GATE_X;

  // A. 北侧（图 1 左侧）四支由低到高阶梯式绿灰石「金尖铅笔雕塑墙」+ 竖排金色「三亚市第四中学」
  const pencilZs = [19.8, 21.15, 22.50, 23.85];
  const pencilHs = [4.05, 4.35, 4.65, 5.05];
  pencilZs.forEach((pz, idx) => {
    const h = pencilHs[idx];
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, h, 14), pencilWallMat);
    shaft.position.set(gateX, baseY + h * 0.5, pz);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.92, 14), goldTipMat);
    tip.position.set(gateX, baseY + h + 0.46, pz);
    tip.castShadow = true;
    grp.add(shaft, tip);
  });
  // 铅笔柱之间的连体绿灰景墙实体 + 朝西竖排金色「三亚市第四中学」
  const pencilBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 3.95, 4.15), pencilWallMat);
  pencilBody.position.set(gateX + 0.08, baseY + 1.975, 21.85);
  pencilBody.castShadow = true;
  pencilBody.receiveShadow = true;
  grp.add(pencilBody);

  const backSignTex = makeSignDataTexture(128, 384, (ctx, w, h) => {
    ctx.fillStyle = '#6f7d72';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c89e3c';
    ctx.font = '700 42px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['三', '亚', '市', '第', '四', '中', '学'].forEach((ch, i) => {
      ctx.fillText(ch, w * 0.5, 34 + i * 52);
    });
  });
  const backSignMat = makeMat({ map: backSignTex, roughness: 0.72 });
  backSignMat.userData._noUvCheck = true;
  const backSignPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.2, 0.82), backSignMat);
  backSignPlate.position.set(gateX - 0.50, baseY + 2.05, 23.18);
  grp.add(backSignPlate);

  // 铅笔墙脚斜切红砖饰面 + 电动道闸机箱与车牌识别相机柱
  const redApron = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.04, 4.6), redBrickApronMat);
  redApron.position.set(gateX - 0.78, baseY + 0.095, 21.85);
  redApron.receiveShadow = true;
  const barrierBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.38, 0.44), gateBoxMat);
  barrierBox.position.set(gateX, baseY + 0.69, 24.55);
  const camPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.72, 0.24), darkTileMat);
  camPost.position.set(gateX - 0.42, baseY + 0.86, 24.55);
  grp.add(redApron, barrierBox, camPost);
  addCollider?.(gateX - 0.75, gateX + 0.75, 19.3, 24.85);

  // B. 中央红白相间双层栅栏式电动道闸（半幅遮挡车辆、右侧留 2.2m 人行道不堵玩家自由穿行！）
  const redBarTex = makeSignDataTexture(256, 32, (ctx, w, h) => {
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#cc2c26';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 16, h);
  });
  const redBarMat = makeMat({ map: redBarTex, roughness: 0.55 });
  redBarMat.userData._noUvCheck = true;
  const whitePicketMat = makeMat({ color: 0xf4f6f9, roughness: 0.65 });
  const boomLen = 4.6;
  const boomCz = 27.1;
  const boomTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, boomLen), redBarMat);
  boomTop.position.set(gateX, baseY + 1.12, boomCz);
  const boomBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, boomLen), redBarMat);
  boomBot.position.set(gateX, baseY + 0.36, boomCz);
  grp.add(boomTop, boomBot);
  for (let i = 0; i <= 10; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.76, 0.06), whitePicketMat);
    p.position.set(gateX, baseY + 0.74, boomCz - boomLen * 0.5 + i * (boomLen / 10));
    grp.add(p);
  }

  // C. 南侧（图 1 右侧）深青灰弧形飞檐门架 + 绿框玻璃门卫保安室
  const southArchBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.85, 0.65), darkArchMat);
  southArchBase.position.set(gateX, baseY + 1.425, 31.35);
  southArchBase.rotation.x = 0.18;
  const southEave = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.32, 2.85), darkArchMat);
  southEave.position.set(gateX - 0.15, baseY + 3.18, 32.15);
  southEave.rotation.x = -0.14;
  const southGuard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.95, 2.8), palette.stoneWhite);
  southGuard.position.set(gateX + 1.1, baseY + 1.475, 32.85);
  southGuard.castShadow = true;
  const southGuardWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 1.9), palette.glassMatte);
  southGuardWin.position.set(gateX - 0.24, baseY + 1.65, 32.85);
  grp.add(southArchBase, southEave, southGuard, southGuardWin);
  addCollider?.(gateX - 0.5, gateX + 2.5, 31.1, 34.4);

  // 宿舍楼西角绿植墙 + 「书」字黑瓦传统文化宣传墙 + 3 个灰石方凳（图 4 左侧！）
  // 书法名家展示与书法长卷
  const cultureBaseY = 0.10;
  const tileTex = makeSignDataTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a94f3e'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#7f382f'; ctx.lineWidth = 5;
    for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  });
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(3.1, 1.2);
  const deckMat = makeMat({ map: tileTex, roughness: 0.78 }); deckMat.userData._noUvCheck = true;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 2.4), deckMat);
  deck.name = 'CultureCorner_RedBrickDeck'; deck.position.set(-55.3, cultureBaseY + 0.07, 30.6); grp.add(deck);
  const brick = makeMat({ color: 0x35413f, roughness: 0.91 });
  const stone = makeMat({ color: 0xb9bec0, roughness: 0.88 });
  const cream = makeMat({ color: 0xd4c8aa, roughness: 0.9 });
  const roof = makeMat({ color: 0x454b4d, roughness: 0.88 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.08, 0.30), brick);
  back.name = 'CultureCorner_NorthFacingBrickWall'; back.position.set(-55.25, 1.28, 31.62); back.castShadow = true; grp.add(back);
  const eastReturn = new THREE.Mesh(new THREE.BoxGeometry(0.30, 2.08, 2.15), brick);
  eastReturn.position.set(-52.10, 1.28, 30.50); eastReturn.castShadow = true; grp.add(eastReturn);
  for (const [w,h,d,x,y,z,mat] of [[6.62,.24,.38,-55.25,.35,31.60,stone],[.38,.24,2.22,-52.10,.35,30.50,stone],[6.75,.20,.48,-55.25,2.46,31.60,cream],[6.92,.16,.68,-55.25,2.34,31.34,roof]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); grp.add(m);
  }
  for (let x=-58.48; x<=-52.05; x+=.24) { const rib=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.70,8),roof); rib.rotation.x=Math.PI/2; rib.position.set(x,2.44,31.32); grp.add(rib); }
  const scrollTex = makeSignDataTexture(1024,512,(ctx,w,h)=>{
    ctx.fillStyle='#e7d9b8';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#6b5841';ctx.lineWidth=9;ctx.strokeRect(10,10,w-20,h-20);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.beginPath();ctx.arc(w*.52,h*.51,148,0,Math.PI*2);ctx.fillStyle='#282722';ctx.fill();
    ctx.fillStyle='#d0ad5e';ctx.font='700 130px "Microsoft YaHei", "SimHei", sans-serif';ctx.fillText('书',w*.52,h*.51);
    ctx.fillStyle='#302d27';ctx.font='bold 30px "Microsoft YaHei", "SimHei", sans-serif';const cs=[...'书法名家临池习字翰墨飘香'];
    for(let i=0;i<cs.length;i++){ctx.fillText(cs[i],55+Math.floor(i/14)*36,55+(i%14)*29);ctx.fillText(cs[i],w-55-Math.floor(i/14)*36,55+(i%14)*29);}
  });
  const scrollMat=makeMat({map:scrollTex,roughness:.88,side:THREE.DoubleSide});scrollMat.userData._noUvCheck=true;
  const scrollFrame=new THREE.Mesh(new THREE.BoxGeometry(3.34,1.58,.08),stone);scrollFrame.position.set(-56.65,1.45,31.43);grp.add(scrollFrame);
  addNoticeFace(grp,scrollMat,-56.65,1.45,31.385,3.22,1.46,Math.PI);
  const names=['赵孟頫','米芾','苏轼','颜真卿','王羲之'],works=['胆巴碑','蜀素帖','寒食帖','多宝塔','兰亭序'];
  names.forEach((name,i)=>{
    const tex=makeSignDataTexture(256,384,(ctx,w,h)=>{ctx.fillStyle='#e8dabc';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#736148';ctx.lineWidth=5;ctx.strokeRect(5,5,w-10,h-10);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#c7b38f';ctx.beginPath();ctx.arc(50,60,30,0,Math.PI*2);ctx.fill();ctx.fillStyle='#302d27';ctx.font='bold 24px "Microsoft YaHei", "SimHei", sans-serif';ctx.fillText(name,165,58);ctx.font='16px "Microsoft YaHei", "SimHei", sans-serif';ctx.fillText('书法名家',165,88);
      ctx.strokeRect(18,115,w-36,250);ctx.font='bold 28px "Microsoft YaHei", "SimHei", sans-serif';[...works[i]+'笔意风流'].forEach((c,j)=>ctx.fillText(c,78+(j%2)*74,140+Math.floor(j/2)*30));});
    const mat=makeMat({map:tex,roughness:.88,side:THREE.DoubleSide});mat.userData._noUvCheck=true;const x=-52.50-i*.48;
    const frame=new THREE.Mesh(new THREE.BoxGeometry(.43,1.34,.055),stone);frame.position.set(x,1.45,31.425);grp.add(frame);addNoticeFace(grp,mat,x,1.45,31.39,.37,1.27,Math.PI);
  });
  addCollider?.(-58.55,-51.92,31.42,31.85); addCollider?.(-52.28,-51.92,29.40,31.60);
  const basinMat=makeMat({color:0xb9b9b2,roughness:.92});
  const basin=new THREE.Mesh(new THREE.CylinderGeometry(.68,.72,.48,32,1,true),basinMat);basin.name='CultureCorner_CircularConcreteTreeBasin';basin.position.set(-54.85,.48,30.45);basin.castShadow=true;grp.add(basin);
  const soilMat=makeMat({color:0x514437,roughness:1});const soil=new THREE.Mesh(new THREE.CylinderGeometry(.58,.58,.05,24),soilMat);soil.position.set(-54.85,.66,30.45);grp.add(soil);
  const bark=makeMat({color:0x49372b,roughness:.98});const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.29,4.45,10),bark);trunk.position.set(-55.02,2.88,30.48);trunk.rotation.z=-.085;trunk.castShadow=true;grp.add(trunk);
  const leafMats=[makeMat({color:0x477447,roughness:.92}),makeMat({color:0x5b8549,roughness:.94}),makeMat({color:0x315f3d,roughness:.94})];
  for(let i=0;i<16;i++){const a=i*2.399,r=.55+(i%4)*.21;const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(.56+(i%3)*.10,1),leafMats[i%3]);leaf.position.set(-55.02+Math.cos(a)*r,4.75+(i%5)*.32,30.48+Math.sin(a)*r*.70);leaf.scale.set(1.35,.75,1);leaf.castShadow=true;leaf.receiveShadow=false;grp.add(leaf);}
  addCollider?.(-55.60,-54.10,29.70,31.20);
  const tableMat=makeMat({color:0xc9c9c2,roughness:.84});
  const stoneSet=(x)=>{const top=new THREE.Mesh(new THREE.BoxGeometry(1.05,.14,.46),tableMat);top.position.set(x,.94,30.95);grp.add(top);
    for(const dx of [-.36,.36]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.16,.68,.32),tableMat);leg.position.set(x+dx,.56,30.95);grp.add(leg);}
    for(const dz of [-.46,.46]){const stool=new THREE.Mesh(new THREE.CylinderGeometry(.20,.22,.38,16),tableMat);stool.position.set(x,.43,30.95+dz);grp.add(stool);}addCollider?.(x-.68,x+.68,30.25,31.65);};
  stoneSet(-53.20);stoneSet(-56.60);
  const white=makeMat({color:0xf0f1ed,roughness:.70}),grout=makeMat({color:0xc6cdca,roughness:.82}),metal=makeMat({color:0x9ca8a5,roughness:.56,metalness:.48});
  const low=new THREE.Mesh(new THREE.BoxGeometry(.16,1,1.8),white);low.position.set(-51.68,.60,31.08);grp.add(low);
  for(let z=30.22;z<=31.94;z+=.28){const m=new THREE.Mesh(new THREE.BoxGeometry(.018,1,.018),grout);m.position.set(-51.585,.60,z);grp.add(m);}
  const trellis=new THREE.Mesh(new THREE.PlaneGeometry(1.82,1.42),metal);trellis.rotation.y=Math.PI/2;trellis.position.set(-51.57,1.82,31.08);grp.add(trellis);
  const vine=[makeMat({color:0x4b8b4f,roughness:.94}),makeMat({color:0x6a9c55,roughness:.94})];
  for(let i=0;i<36;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(.12+(i%3)*.025,8,6),vine[i%2]);leaf.position.set(-51.53,1.28+((i*7)%13)*.105,30.24+((i*11)%17)*.10);leaf.scale.set(.35,1,.75);leaf.receiveShadow=false;leaf.castShadow=true;grp.add(leaf);}
  addCollider?.(-51.82,-51.48,30.15,32.02);
  const barrier=new THREE.Group();barrier.name='CultureCorner_GreenRollingBarricade';barrier.position.set(-55.82,.10,29.72);barrier.rotation.y=-.14;grp.add(barrier);
  const iron=makeMat({color:0x183c34,roughness:.62,metalness:.34});const stripeTex=makeSignDataTexture(256,32,(ctx,w,h)=>{ctx.fillStyle='#f3f3ed';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#c93630';ctx.lineWidth=12;for(let x=-h;x<w+h;x+=46){ctx.beginPath();ctx.moveTo(x,h);ctx.lineTo(x+h,0);ctx.stroke();}});
  const stripe=makeMat({map:stripeTex,roughness:.55});stripe.userData._noUvCheck=true;
  for(const [y,r] of [[.98,.055],[.54,.045]]){const tube=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1.55,10),iron);tube.rotation.z=Math.PI/2;tube.position.set(0,y,0);barrier.add(tube);}
  for(const x of [-.72,0,.72]){const m=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.90,8),iron);m.position.set(x,.76,0);barrier.add(m);}
  for(const x of [-.45,.45]){const m=new THREE.Mesh(new THREE.BoxGeometry(.28,.11,.035),stripe);m.position.set(x,.98,-.015);barrier.add(m);}
  for(const x of [-.62,.62]){const foot=new THREE.Mesh(new THREE.BoxGeometry(.34,.07,.22),iron);foot.position.set(x,.12,0);barrier.add(foot);const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.045,12),stone);wheel.rotation.x=Math.PI/2;wheel.position.set(x,.06,0);barrier.add(wheel);}
  addCollider?.(-56.65,-55.00,29.12,29.62);

  for (const bx of [-69.5, -63.0]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.1, 0.28), frameMat);
    board.position.set(bx, baseY + 1.15, 31.6);
    board.castShadow = true;
    grp.add(board);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.5, 0.34), palette.glassMatte);
    glass.position.set(bx, baseY + 1.25, 31.6);
    grp.add(glass);
  }
  addCollider?.(-73.0, -51.4, 31.2, 32.1);

  // 小门通道恢复两组黑红黄警示移动铁马，中间保留 2.0m 人行通口。
  const barTex = makeSignDataTexture(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#20242a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e5b82e';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 14, h);
    ctx.fillStyle = '#d43028';
    for (let x = 14; x < w; x += 32) ctx.fillRect(x, 0, 6, h);
  });
  const barMat = makeMat({ map: barTex, roughness: 0.65 });
  barMat.userData._noUvCheck = true;
  const barFrameMat = makeMat({ color: 0x252a32, roughness: 0.65 });
  for (const bz of [22.2, 27.4]) {
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 3.2), barMat);
    bTop.position.set(-54.8, baseY + 0.96, bz);
    const bMid = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 3.2), barMat);
    bMid.position.set(-54.8, baseY + 0.48, bz);
    grp.add(bTop, bMid);
    for (const dz of [-1.45, 0, 1.45]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 0.08), barFrameMat);
      leg.position.set(-54.8, baseY + 0.525, bz + dz);
      grp.add(leg);
    }
  }

}

/**
 * 6) 校园围墙（北侧运动灯箱文化墙 + 西侧科普浮雕壁画墙 + 东隔离墙）与东南侧校外建筑中性灰体块（“不是四中的建筑”）
 */
function buildPerimeterAndOffcampusMassing(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_PerimeterAndOffcampus';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const baseY = 0.10;
  const wallMat = palette.stoneWarm;
  const pierMat = makeMat({ color: 0x9aa0a8, roughness: 0.86 });

  // A. 北侧操场文化石柱围墙 + 宣传展板 + 红蓝运动海报灯箱牌（还原图 5 & 图 11！）
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(92.0, 1.75, 0.36), wallMat);
  northWall.position.set(14.0, baseY + 0.875, -64.0);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  grp.add(northWall);

  const sportPosterTex = makeSignDataTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#eef4fa';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8342c';
    ctx.fillRect(0, h - 42, w, 42);
    ctx.fillStyle = '#2e7d5e';
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.38, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff5e0';
    ctx.font = '700 26px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('拼 搏', w * 0.5, h - 20);
  });
  const sportPosterMat = makeMat({ map: sportPosterTex, roughness: 0.72 });
  sportPosterMat.userData._noUvCheck = true;
  const boardWhiteMat = makeMat({ color: 0xeef1f4, roughness: 0.84 });

  const northWallPiers = [];
  for (let x = -30; x <= 58; x += 8.0) {
    northWallPiers.push({ position: [x, baseY + 1.025, -64.0] });
    if (x < 54) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.15, 0.08), boardWhiteMat);
      panel.position.set(x + 4.0, baseY + 1.02, -63.76);
      grp.add(panel);
    }
    if (x >= -22 && x <= 42 && ((x + 30) % 16 === 0)) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.65, 0.12), sportPosterMat);
      sign.position.set(x, baseY + 2.95, -63.82);
      grp.add(sign);
    }
  }
  addInstancedBatch(grp, 'NorthPerimeter_StonePiers', new THREE.BoxGeometry(0.58, 2.05, 0.58), pierMat, northWallPiers);
  addCollider?.(-32.0, 60.5, -64.4, -63.6);

  // B. 科普浮雕围墙北段与小门共轴，以首支铅笔的圆柱外沿收尾。
  const reliefTex = makeSignDataTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c8ccd0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#484e56';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    // 科普/原子/书本/植物极简浮雕线条图案
    ctx.beginPath(); ctx.arc(w * 0.28, h * 0.5, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(w * 0.28, h * 0.5, 42, 14, 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(w * 0.28, h * 0.5, 42, 14, -0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#3c424a';
    ctx.font = '700 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('崇尚科学 · 笃学明理', w * 0.68, h * 0.52);
  });
  const reliefMat = makeMat({ map: reliefTex, roughness: 0.88 });
  reliefMat.userData._noUvCheck = true;

  const wallStart = -46, wallEnd = 19.4;
  const footY = baseY - 0.08;
  const wallH = 2.15 + baseY - footY;
  const pierH = 2.38 + baseY - footY;
  const bays = 11, pitch = (wallEnd - wallStart - 0.62) / bays;
  const piers = [], panels = [], walls = [];
  for (let i = 0; i <= bays; i++) {
    const z = wallStart + 0.31 + pitch * i;
    piers.push({ position: [SMALL_GATE_X, footY + pierH / 2, z] });
    if (i === bays) break;
    walls.push({ position: [SMALL_GATE_X, footY + wallH / 2, z + pitch / 2] });
    panels.push({ position: [SMALL_GATE_X - 0.23, baseY + 1.12, z + pitch / 2], rotation: [0, -Math.PI / 2, 0] });
  }
  addInstancedBatch(grp, 'WestPerimeter_StonePiers', new THREE.BoxGeometry(0.62, pierH, 0.62), pierMat, piers);
  addInstancedBatch(grp, 'WestPerimeter_Walls', new THREE.BoxGeometry(0.38, wallH, pitch - 0.62), pierMat, walls, { castShadow: true });
  addInstancedBatch(grp, 'WestPerimeter_Reliefs', new THREE.PlaneGeometry(5.0, 1.55), reliefMat, panels);
  addCollider?.(SMALL_GATE_X - 0.31, SMALL_GATE_X + 0.31, wallStart, wallEnd);

  // C. 校园与东南校外建筑之间的隔离围墙（确保玩家不会误入“不是四中的建筑”）
  const eastDivWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.4, 54.0), wallMat);
  eastDivWall.position.set(9.2, baseY + 1.2, 11.0);
  eastDivWall.castShadow = true;
  grp.add(eastDivWall);
  addCollider?.(8.8, 9.6, -16.0, 38.0);

  const trackSouthWall = new THREE.Mesh(new THREE.BoxGeometry(52.0, 2.2, 0.42), wallMat);
  trackSouthWall.position.set(35.0, baseY + 1.1, -17.0);
  trackSouthWall.castShadow = true;
  grp.add(trackSouthWall);
  addCollider?.(9.0, 61.0, -17.4, -16.6);

  // D. 东南侧校外建筑（严格遵循 Workflow v4.2 Redline #5：校外仅作极简中性灰体块封边，零装饰零植被）
  const offcampusMat = makeMat({ color: 0xd0d4da, roughness: 0.92, metalness: 0.0 });
  const offcampusTopMat = makeMat({ color: 0xbfc5cd, roughness: 0.94, metalness: 0.0 });
  const offMain = new THREE.Mesh(new THREE.BoxGeometry(46.0, 28.0, 49.0), offcampusMat);
  offMain.name = 'Offcampus_SE_NeutralMassing';
  offMain.position.set(34.0, baseY + 14.0, 11.5);
  offMain.castShadow = true;
  offMain.receiveShadow = true;
  grp.add(offMain);
  const offCrown = new THREE.Mesh(new THREE.BoxGeometry(46.4, 0.8, 49.4), offcampusTopMat);
  offCrown.position.set(34.0, baseY + 28.4, 11.5);
  grp.add(offCrown);
  addCollider?.(10.5, 57.5, -13.5, 36.5);
}

export function buildSanyaSizhongBuildings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'SanyaSizhong_TrackA_Buildings';
  parent.add(group);

  let totalMeshes = 0;
  const audits = [];
  let dormBlueprintGroup = null;

  for (const bp of SANYA_SIZHONG_BLUEPRINTS) {
    const built = buildBuildingFromBlueprint(group, bp, {
      // 宿舍对应各楼层单独管理碰撞，其余建筑保留蓝图边界。
      addCollider: bp.id === 'south_dorm' || bp.id === 'west_teaching' ? null : addCollider,
    });
    if (bp.id === 'south_dorm') {
      dormBlueprintGroup = built.group;
      openDormitoryBlueprintShell(built.group);
    }
    if (bp.id === 'west_teaching') {
      openTeachingBlueprintShell(built.group);
    }
    totalMeshes += built.stats?.meshes || 0;
    audits.push({ id: bp.id, stats: built.stats, validation: built.validation });
  }

  const sharedPalette = createArchPalette({
    disposable: true,
    glassPreset: 'green_teal',
    overrides: {
      stoneWhite: 0xf4f6f8,
      stoneWarm: 0xd4d9df,
      stoneAshlar: 0xcbd1d8,
      stoneLightGray: 0xdde1e6,
      stoneDarkTrim: 0x3b444c,
      roofTileGray: 0xb5533d,
    },
  });
  for (const glassMat of [sharedPalette.glassMatte, sharedPalette.glassMatteAlt,
    sharedPalette.glassDark, sharedPalette.skylightGlass, sharedPalette.railGlass]) {
    glassMat.roughness = 0.78;
    glassMat.metalness = 0.0;
    glassMat.needsUpdate = true;
  }

  const dormRoofGroup = buildComplexGatewayAndUnifiedRoofs(group, sharedPalette, { addCollider });
  const dormFacadeGroup = buildDormitoryNorthFacade(group, sharedPalette, { addCollider });
  const dormitory = buildDormitoryInterior(group, {
    addCollider,
    dormRoofGroup,
    dormExteriorGroups: [dormBlueprintGroup, dormFacadeGroup].filter(Boolean),
  });
  const teaching = buildTeachingFirstFloor(group);
  buildGrandPodiumAndFlags(group, sharedPalette, { addCollider });
  buildMainGate(group, sharedPalette, { addCollider });
  const showDormAC = buildCampusSignageAndAC(group, sharedPalette, { addCollider });
  buildSmallGateAndCultureWall(group, sharedPalette, { addCollider });
  buildPerimeterAndOffcampusMassing(group, sharedPalette, { addCollider });
  for (const landmark of group.children) {
    if (landmark.userData.dynamic && landmark.userData.noBuildingFade) batchLandmarkBoxes(landmark);
  }

  return {
    group,
    stats: {
      meshes: totalMeshes,
      buildings: SANYA_SIZHONG_BLUEPRINTS.length + 3,
    },
    audit: audits,
    update: (player) => {
      const dormChanged = dormitory.update(player);
      const teachingChanged = teaching.update(player);
      showDormAC(dormFacadeGroup.visible);
      return dormChanged || teachingChanged;
    },
    isBlocked: (...args) => dormitory.isBlocked(...args) || teaching.isBlocked(...args),
  };
}
