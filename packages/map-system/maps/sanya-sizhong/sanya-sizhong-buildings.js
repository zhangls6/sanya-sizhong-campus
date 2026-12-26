/**
 * Track A — 三亚市第四中学（解放四路主校区）建筑与标志性构筑物 (sanya-sizhong-buildings.js · v2.0 实景精修版)
 *
 * 严格对照 25 张实景照片与锁定卫星底图重构：
 *   1) 4 组 `campus-blueprint/v2` 等高连体校园建筑群（翡翠青绿窗 `green_teal` + 1–2 层浅灰花岗岩巨柱基座 + 齐平 6 层白檐）
 *   2) 综合楼西端底层南北贯通可穿行大门洞（3–6 层连体架空无接缝 + 洞内红色党建墙 + 双面金字「综合楼」+ 零中间碰撞阻挡！）
 *   3) 零穿模平滑低坡四坡砖红瓦顶 + 宽白平檐 + 翼段收缝石柱（彻底解决「五栋互撞」与山墙白条）
 *   4) 南侧宿舍楼：双楼梯塔、4 列弧形阳台、首层食堂和二至六层宿舍外廊
 *   5) 操场主席台（横条 LED 屏 + 红框校名壁 + 双环「4中」校徽 + 12 盆圆盆绿植）、四向白石护栏升旗台、东侧蓝白器材板房、内嵌高考倒计时大 LED 屏
 *   6) 教学楼南突翼、东口花架与公告栏、核心价值观牌、小门文化墙、围墙灯箱与空调外机阵列
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { buildBuildingFromBlueprint } from '../../../world-kits/src/campus-blueprint-builder.js';
import { createArchPalette, createArchKitBuilder } from '../../../world-kits/src/campus-arch-kit.js';
import { CAMPUS_HEDGE_MAT, createCampusPixelCanopyGeometry } from '../../../world-kits/src/campus-materials.js';
import { addSportsChainlinkSegment } from '../../../world-kits/src/campus-sports-kit.js';
import { SANYA_SIZHONG_BLUEPRINTS } from './sanya-sizhong-blueprints.js';
import { SANYA_DORMITORY, dormitoryFloorAt } from './sanya-sizhong-dormitory.js';
import { SANYA_TEACHING, TEACHING_STAIRS, teachingFloorAt } from './sanya-sizhong-teaching.js';
import { SANYA_COMPLEX, COMPLEX_STAIRS } from './sanya-sizhong-complex.js';
import { buildComplexStairwell } from './sanya-sizhong-complex-stairs.js';
import { buildComplexRooms } from './sanya-sizhong-complex-rooms.js';
import { buildComplexThirdFloor } from './sanya-sizhong-complex-3f.js';
import { buildComplexFirstFloorFurnishings } from './sanya-sizhong-complex-furnishings.js';
import { buildComplexSecondFloorFurnishings } from './sanya-sizhong-complex-furnishings-2f.js';
import { buildComplexThirdFloorFurnishings } from './sanya-sizhong-complex-furnishings-3f.js';
import { buildComplexRetreatSign } from './sanya-sizhong-complex-sign.js';
import {
  addInstancedBatch, MAIN_GATE_SPEC, COMPLEX_GATEWAY_SPEC, PODIUM_AND_FLAG_SPEC,
  TEACHING_PAVILION_DECK, CULTURE_CORNER_DECK,
} from './sanya-sizhong-surroundings.js';

const SMALL_GATE_X = -78.0;
const COMPLEX_NORTH_OPENING = Object.freeze({ minX: -29.2, maxX: -9.8, minZ: -Infinity, maxZ: -2.18, topY: 20.38 });
// 二、三层东窗的内墙、外皮按同一组洞口收边。
const TEACHING_HALL_WINDOW = Object.freeze({ minZ: -16.05, maxZ: -11.85, sill: 5.48, head: 8.04 });
const TEACHING_EAST_WINDOWS_2F = Object.freeze([
  { minZ: -26.72, maxZ: -21.68, sill: 6.05, head: 7.62 },
  { minZ: -21.12, maxZ: -16.83, sill: 6.05, head: 7.62 },
]);
const TEACHING_HALL_WINDOW_3F = Object.freeze({ minZ: -16.05, maxZ: -11.85, sill: 8.83, head: 11.39 });
const TEACHING_EAST_WINDOWS_3F = Object.freeze(TEACHING_EAST_WINDOWS_2F.map(({ minZ, maxZ, sill, head }) =>
  ({ minZ, maxZ, sill: sill + 3.35, head: head + 3.35 })));
const TEACHING_BRIDGE_ENTRY = Object.freeze({ minZ: -2.00, maxZ: SANYA_COMPLEX.corridor2F.maxZ, head: SANYA_COMPLEX.gatewayCeiling2FY });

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

/** 前三层由实景外墙接管；上层裁开井内的梁柱、窗列和低于六层净高的屋面板。 */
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
      if ((min.y + max.y) / 2 < 13.03) continue;
      if (node.material.color.getHex() === 0x3b444c && max.y - min.y > 10) continue;
      // 跨层角柱和窗间柱的柱脚仍始于 6.30m，一并裁到四层蓝图底。
      const base = Math.max(min.y, 13.00);
      const keepBox = (x0, x1, z0, z1) => {
        keep(new THREE.Matrix4().makeScale(x1 - x0, max.y - base, z1 - z0)
          .setPosition((x0 + x1) / 2, (base + max.y) / 2, (z0 + z1) / 2).premultiply(inverse), i);
      };
      const stair = TEACHING_STAIRS.find(s => min.x < s.maxX + 0.4 && max.x > s.landingMinX - 0.14
        && min.z < s.maxZ && max.z > s.minZ && min.y < SANYA_TEACHING.stairTopY);
      if (!stair) {
        if (min.y < base) keepBox(min.x, max.x, min.z, max.z);
        else keep(matrix.clone(), i);
        continue;
      }
      // 东侧一直开到外皮，防止旧窗格、东北角实心柱遮住新的采光窗。
      const hole = { ...stair, minX: stair.landingMinX - 0.14, maxX: stair.maxX + 0.4 };
      outsideOpening(min.x, max.x, min.z, max.z, hole, keepBox);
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

/** 综合楼前三层交给实景模型，中央北立面与两个楼梯井按世界坐标留空。 */
function openComplexBlueprintShell(blueprintGroup) {
  blueprintGroup.userData.dynamic = true;
  blueprintGroup.userData.noBuildingFade = true;
  blueprintGroup.updateWorldMatrix(true, true);

  const { ceiling3FY, floorYs, wallDepth, corridor3F } = SANYA_COMPLEX;
  // 按已占用的体积分割后续构件：柱、层带、玻璃只保留各自外露部分。
  const openings = [
    COMPLEX_NORTH_OPENING,
    // 仅在梯间宽度内由实窗接管南墙，侧隔墙、平台和顶板随梯井一次让位。
    ...COMPLEX_STAIRS.map(({ minX, maxX }) => ({
      minX: minX - wallDepth / 2, maxX: maxX + wallDepth / 2,
      minZ: corridor3F.maxZ, maxZ: Infinity, topY: floorYs.at(-1),
    })),
  ];

  const matrix = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  blueprintGroup.traverse((node) => {
    if (!node.isInstancedMesh || node.geometry?.type !== 'BoxGeometry') return;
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
      if ((min.y + max.y) / 2 < ceiling3FY + 0.03 || max.y <= ceiling3FY) continue;
      if (node.material.color.getHex() === 0x3b444c && max.y - min.y > 10) continue;

      const base = Math.max(min.y, ceiling3FY);
      const west = Math.max(min.x, SANYA_COMPLEX.minX);
      const eps = 1e-5;
      let pieces = [[west, max.x, min.z, max.z, base, max.y]];
      for (const opening of openings) {
        const { minX, maxX, minZ, maxZ, bottomY = -Infinity, topY } = opening;
        if (west >= maxX - eps || max.x <= minX + eps || min.z >= maxZ - eps || max.z <= minZ + eps
          || base >= topY - eps || max.y <= bottomY + eps) continue;
        const next = [];
        for (const [x0, x1, z0, z1, y0, y1] of pieces) {
          const a = Math.max(x0, minX), b = Math.min(x1, maxX);
          const c = Math.max(z0, minZ), d = Math.min(z1, maxZ);
          if (y0 >= topY - eps || y1 <= bottomY + eps || b - a < eps || d - c < eps) {
            next.push([x0, x1, z0, z1, y0, y1]);
            continue;
          }
          // 洞外保留全高，洞内仅保留超出上下界的部分。
          outsideOpening(x0, x1, z0, z1, opening, (u, v, s, t) => next.push([u, v, s, t, y0, y1]));
          if (y0 < bottomY) next.push([a, b, c, d, y0, bottomY]);
          if (y1 > topY) next.push([a, b, c, d, topY, y1]);
        }
        pieces = next;
        if (!pieces.length) break;
      }
      openings.push({ minX: west, maxX: max.x, minZ: min.z, maxZ: max.z, bottomY: base, topY: max.y });
      for (const [x0, x1, z0, z1, y0, y1] of pieces) {
        if (x1 - x0 < eps || z1 - z0 < eps || y1 - y0 < eps) continue;
        const transform = new THREE.Matrix4().makeScale(x1 - x0, y1 - y0, z1 - z0)
          .setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).premultiply(inverse);
        keep(transform, i);
      }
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
function addSmoothHipRoof(parent, { cx, cz, w, d, baseY, ridgeH = 2.2, overhang = 0.85, trimH = 0.28, trimWestInset = 0, trimCutout, trimNorthCutout, roofMat, trimMat }) {
  // 1) 宽出挑白色平屋檐板（比女儿墙高 >= 0.08m，绝不共面）
  if (trimMat && trimH > 0) {
    const y = baseY + trimH * 0.5;
    if (trimCutout) {
      const panel = (x0, x1, z0, z1) =>
        landmarkBox(parent, trimMat, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, trimH, z1 - z0, true);
      outsideOpening(cx - w / 2 - overhang + trimWestInset, cx + w / 2 + overhang,
        cz - d / 2 - overhang, cz + d / 2 + overhang, trimCutout,
        trimNorthCutout ? (...bounds) => outsideOpening(...bounds, trimNorthCutout, panel) : panel);
    } else {
      landmarkBox(parent, trimMat, cx + trimWestInset / 2, y, cz,
        w + overhang * 2 - trimWestInset, trimH, d + overhang * 2, true);
    }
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
  // 室内构件沿用原局部坐标；仅根组和两类碰撞在各自出口转换一次。
  const shiftX = SANYA_DORMITORY.shiftX;
  const d = {
    ...SANYA_DORMITORY,
    minX: SANYA_DORMITORY.minX - shiftX,
    maxX: SANYA_DORMITORY.maxX - shiftX,
    stairXs: SANYA_DORMITORY.stairXs.map(x => x - shiftX),
    entrances: SANYA_DORMITORY.entrances.map(e => ({ ...e, minX: e.minX - shiftX, maxX: e.maxX - shiftX })),
  };
  const addLocalCollider = (x0, x1, z0, z1) => addCollider?.(x0 + shiftX, x1 + shiftX, z0, z1);
  const grp = new THREE.Group();
  grp.name = 'Sanya4_DormitoryDiningAndInterior';
  grp.position.x = shiftX;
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
    addLocalCollider(railX - 0.04, railX + 0.04, e.stepStartZ, e.stepEndZ);
  }
  for (const [i, color] of [0x286f99, 0x327459].entries()) {
    const z = 31.55 + i * 0.34;
    const y = d.groundY + baseHeight * (i + 3) / 5;
    const bin = makeMat({ color, roughness: 0.72 });
    addBox('Dorm_SortingBin', bin, -47.18, y + 0.36, z, 0.44, 0.72, 0.30);
    addBox('Dorm_BinLid', bin, -47.18, y + 0.76, z, 0.49, 0.08, 0.32);
    addBox('Dorm_BinLabel', tileMat, -47.43, y + 0.50, z, 0.02, 0.12, 0.22, dim);
  }
  addLocalCollider(-47.44, -46.93, 31.39, 32.05);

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
  const block = (x, z, w, depth) =>
    diningBlocks.push([x + shiftX - w / 2, x + shiftX + w / 2, z - depth / 2, z + depth / 2]);
  const frontZ = 35.30;
  const clearH = ceilingY - diningY;
  const centerY = diningY + clearH / 2;
  const black = makeMat({ color: 0x202327, roughness: 0.38, metalness: 0.18 });
  // 一楼实体和碰撞用同一个包围盒；门洞、灯具和过梁不占地面。
  const solid = (name, mat, x, z, w, h, depth) => {
    addBox(name, mat, x, diningY + h / 2, z, w, h, depth);
    block(x, z, w, depth);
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
          block(x, z, 2 * rx, 2 * rz);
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
        block(x, z, 0.15, 0.20);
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
      block(sx + 1.33, 35.05, 0.54, 0.24);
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
  addLocalCollider(d.minX - 0.2, d.minX + 0.25, d.minZ, d.maxZ);
  addLocalCollider(d.maxX - 0.25, d.maxX + 0.2, d.minZ, d.maxZ);
  addLocalCollider(d.minX, d.maxX, d.maxZ - 0.35, d.maxZ + 0.15);
  addLocalCollider(d.minX, west.minX, 32.35, 32.80);
  addLocalCollider(west.maxX, east.minX, 32.35, 32.80);
  addLocalCollider(east.maxX, d.maxX, 32.35, 32.80);

  for (const batch of batches.values()) {
    const { target, geometry, material, items } = batch;
    const mesh = addInstancedBatch(target, items[0].name, geometry, material, items, batch);
    mesh.userData.partNames = items.map((item) => item.name);
  }
  batches.clear();

  // 普通碰撞盒纵向贯穿整栋楼。桌椅、售货机与宿舍门墙只在所在楼层生效。
  const world = SANYA_DORMITORY;
  const isBlocked = (x, z, r, y) => {
    if (x < world.minX || x > world.maxX || z < world.minZ || z > world.maxZ) return false;
    const upstairs = y > world.floorYs[1] - 0.85;
    if (upstairs && z - r < world.minZ + 0.24) return true;
    if (!upstairs) {
      for (const [x0, x1, z0, z1] of diningBlocks) {
        if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) return true;
      }
    }
    // 梯井只有北端和南端平台能横向换道，防止从栏杆侧面跳到另一跑。
    for (const sx of world.stairXs) {
      const dx = Math.abs(x - sx);
      if (dx > world.stairOpeningHalfWidthX + r) continue;
      if (z > world.stairNorthZ && z < world.stairLandingZ - world.stairLandingDepth / 2) {
        if (dx < r + 0.08 || dx + r > world.stairOpeningHalfWidthX) return true;
        // 一楼没有下行跑，六楼没有上行跑，避免角色踏进没有台阶的井口。
        if (z < world.stairNorthZ + 0.4 && ((x > sx && y < world.baseY + 1.1)
          || (x < sx && y > world.floorYs.at(-1) - 1.1))) return true;
      }
      if (z >= world.stairLandingZ - world.stairLandingDepth / 2 && z < world.stairLandingZ + world.stairLandingDepth / 2) {
        return dx + r > world.stairOpeningHalfWidthX;
      }
      if (z >= world.stairLandingZ + world.stairLandingDepth / 2 && z < world.stairLandingZ + 0.9) return true;
      if (z <= world.stairLandingZ) return false;
    }
    return upstairs && z + r > world.roomWallZ - 0.2;
  };

  let visibleFloor = null;
  const update = (p) => {
    const floor = p ? dormitoryFloorAt(p.x, p.z, p.y) : -1;
    // 楼外及首层始终保留北墙、基座和入口，仅室内陈设与梯段按距离加载。
    const nearDoor = p && p.z >= world.minZ - 12 && p.z <= world.maxZ + 3
      && p.x >= world.minX - 5 && p.x <= world.maxX + 5;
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

function buildTeachingStairs(parent, { wall, ceiling, steel, granite, red, floorTex, blocks2F, blocks3F }) {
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
  const signs = t.floorYs.slice(3).map((_, i) => makeMat({
    map: makeSignDataTexture(512, 168, (ctx, w, h) => {
      ctx.fillStyle = '#175a66'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9e6d9'; ctx.lineWidth = 4; ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 98px Arial'; ctx.fillText((i + 4) + 'F', 94, 86);
      ctx.font = 'bold 39px "Microsoft YaHei", sans-serif';
      ctx.fillText('暂未开放', 330, 84);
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
    for (const blocks of [blocks2F, blocks3F]) {
      blocks.push([landingMinX - 0.14, landingMinX, minZ, maxZ], [maxX - 0.14, maxX, minZ, maxZ]);
    }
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
      // 门垛与碰撞共用净开口；北梯南面临空，二、三层均从东平台北侧进出。
      const blocks = k === 1 ? blocks2F : k === 2 ? blocks3F : null;
      const left = entryX + 0.36, right = maxX - 0.36;
      for (const side of [-1, 1]) {
        const z = side < 0 ? minZ : maxZ;
        block(wall, landingMinX - 0.14, entryX, y, next ?? top, z - 0.07, z + 0.07);
        if (blocks) {
          if (s === t.northStair && side > 0) {
            block(wall, entryX, maxX, y, underside, z - 0.07, z + 0.07);
            blocks.push([landingMinX - 0.14, maxX, z - 0.07, z + 0.07]);
            continue;
          }
          blocks.push([landingMinX - 0.14, left, z - 0.07, z + 0.07], [right, maxX, z - 0.07, z + 0.07]);
        }
        block(wall, entryX, left, y, underside, z - 0.07, z + 0.07);
        block(wall, right, maxX, y, underside, z - 0.07, z + 0.07);
        const head = y + (blocks ? 2.38 : 2.36);
        if (underside > head) block(wall, left, right, head, underside, z - 0.07, z + 0.07);
        if (k === 1 || k === 2) continue;
        guard(left, y, z, right - left, 0, 0, 4);
        addNoticeFace(grp, signs[k - 3], (left + right) / 2, y + 0.72, z - side * 0.048,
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

/** 前三层外墙独立于室内显隐；沿墙坐标在西面为 Z，在北面为 X。 */
function buildTeachingExterior(grp, wall, collider) {
  const { floorYs, ceilingY, middleStair, northStair } = SANYA_TEACHING;
  const bottom = 1.615, shoulder = 12.94, top = 13.00;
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
    const windowAt = (a, b, sill, head) => {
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
    };
    let cursor = start;
    for (const [a, b, highWindow] of openings) {
      solid(cursor, a, bottom, shoulder);
      // 同一列相邻上下窗共用一段窗间墙。
      let low = bottom;
      for (const floorY of [floorYs[0], floorYs[1], floorYs[2]]) {
        const sill = floorY + (highWindow ? 1.60 : 1.12);
        const head = floorY + (highWindow ? 2.65 : 2.76);
        solid(a, b, low, sill);
        windowAt(a, b, sill, head);
        low = head;
      }
      solid(a, b, low, shoulder);
      cursor = b;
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

  // 西南角回接南突翼，南端接续原首层墙；墙顶 6cm 在腰线后退入 4cm。
  strip(walls, true, -69.33, 0.18, 16.54, 17.08, bottom, top);
  strip(walls, false, 16.47, 0.14, -69.24, -48.61, floorYs[1], top);
  strip(walls, true, -69.31, 0.14, -27.66, 16.54, shoulder, top);
  strip(walls, true, -69.39, 0.14, -45.82, -27.66, shoulder, top);
  strip(walls, false, -45.89, 0.14, -69.46, -44.47, shoulder, top);

  // 浅灰腰线分别收住二、三层顶板和四层蓝图底沿。
  for (const [low, high] of [[8.28, 8.44], [11.63, 11.79], [12.86, 13.02]]) {
    strip(trims, true, -69.43, 0.10, -27.68, 17.105, low, high);
    strip(trims, true, -69.51, 0.10, -45.98, -27.68, low, high);
    strip(trims, false, -46.02, 0.08, -69.56, -44.45, low, high);
    strip(trims, false, -27.69, 0.10, -48.61, -44.45, low, high);
  }

  // 门楼两端接上南北墙；梯间窗两侧只补顶板与原有外皮间的 5cm 高差。
  const closeEast = (x, z0, z1, high) =>
    strip(walls, true, x, 0.22, z0, z1, ceilingY - 0.04, high);
  // 收口柱在三层板底变截面：西皮齐教学楼板端，南柱上段还要避开门厅 9×4cm 的转角。
  const slabBottom = floorYs[3] - SANYA_COMPLEX.slabDepth;
  const slabEdge = SANYA_TEACHING.eastWing.maxX;
  for (const [z0, z1] of [[-7.20, -6.76], [13.16, 13.34]]) {
    closeEast(-48.52, z0, z1, slabBottom);
    strip(walls, true, (slabEdge - 48.41) / 2, -48.41 - slabEdge, z0, z1, slabBottom, floorYs[3]);
    const { westX, southZ } = COMPLEX_GATEWAY_SPEC;
    if (z0 < southZ && z1 > southZ) {
      strip(walls, true, (-48.61 + westX) / 2, westX + 48.61, z0, southZ, floorYs[3], top);
      strip(walls, true, -48.51, 0.20, southZ, z1, floorYs[3], top);
    } else {
      strip(walls, true, -48.51, 0.20, z0, z1, floorYs[3], top);
    }
  }
  strip(walls, true, -48.68, 0.14, -7.20, 16.40, floorYs[3], top);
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
function buildTeachingWaterDispenser(interior, {
  steel, black, red, blue, collider, floorY = SANYA_TEACHING.floorY, name = 'Teaching_1F_WaterDispenser',
}) {
  const unit = new THREE.Group();
  unit.name = name;
  unit.position.set(-61.91, floorY, -34.1);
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

// 区域②两面展墙的证件照和活动合影共用画笔，直接绘入展板，避免为每张照片增加网格。
function drawTeachingPortrait(ctx, x, y, size, index) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  const oval = (cx, cy, rx, ry, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const skin = ['#edb18e', '#f7cfaf', '#edbd96'][index % 3];
  const hair = index % 2 ? '#2c2324' : '#201e23';
  oval(0, -0.09, 0.27, index % 3 ? 0.32 : 0.44, hair);
  oval(0, 0.45, 0.48, 0.28, index % 5 ? '#fbfaf4' : '#284983');
  oval(0, 0.21, 0.11, 0.10, skin);
  oval(0, -0.065, 0.215, 0.26, skin);
  oval(index % 2 ? -0.045 : 0.045, -0.28, 0.19, 0.078, hair);
  for (const dx of [-0.086, 0.086]) oval(dx, -0.09, 0.019, 0.022, hair);
  oval(0, 0.078, 0.048, 0.012, '#9b4e43');
  ctx.strokeStyle = index % 5 ? '#335c8b' : '#d7edf8';
  ctx.lineWidth = 0.045;
  ctx.beginPath(); ctx.moveTo(-0.17, 0.22); ctx.lineTo(0, 0.36); ctx.lineTo(0.17, 0.22); ctx.stroke();
  ctx.restore();
}

function drawTeachingGroupPhoto(ctx, x, y, w, h, scene) {
  ctx.save();
  ctx.fillStyle = '#fffdf4'; ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  const assembly = scene === 0;
  ctx.fillStyle = assembly ? '#8e1f27' : '#95cce3'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = assembly ? '#f1be6d' : '#efe4c9'; ctx.fillRect(0, h * 0.13, w, h * 0.36);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = assembly ? '#b22628' : '#3e7377';
    ctx.fillRect(i * w / 16, h * 0.19, w * 0.046, h * 0.22);
  }
  ctx.fillStyle = assembly ? '#633b37' : scene % 2 ? '#648762' : '#b47458';
  ctx.fillRect(0, h * 0.49, w, h);
  ctx.fillStyle = '#c91f28'; ctx.fillRect(0.10 * w, h * 0.07, w * 0.80, h * 0.21);
  ctx.font = 'bold ' + Math.floor(h * 0.14) + 'px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#fff8e1';
  ctx.fillText(['百日誓师大会', '树立标杆  砥砺共进', '校园运动会', '青春风采', '社团活动', '师生合影'][scene],
    w / 2, h * 0.18, w * 0.76);
  const rows = assembly ? 5 : scene === 1 ? 3 : 2;
  for (let row = 0; row < rows; row++) {
    const size = h * (assembly ? 0.12 + row * 0.017 : 0.68 / rows);
    const count = Math.floor(w * 0.94 / size);
    for (let i = 0; i < count; i++) {
      drawTeachingPortrait(ctx, w / 2 + (i - (count - 1) / 2) * size, h * (0.46 + 0.45 * row / (rows - 1)),
        size, i + row * 3 + scene);
    }
  }
  ctx.restore();
}

function makeTeachingExhibits(north, third) {
  if (north) return gatewaySign(2880, 380, (ctx, w, h, text) => {
    ctx.fillStyle = '#b31823'; ctx.fillRect(0, 0, w, h);
    text(third ? '高三风采 · 追光少年' : '砺志笃行 · 使命担当', 666, 35, 51, '#fff7ea');
    ctx.fillStyle = '#fff5df'; ctx.fillRect(14, 67, 1304, 300);
    for (let i = 0; i < 21; i++) {
      const cx = 108 + (i % 7) * 186, cy = 116 + Math.floor(i / 7) * 100;
      ctx.fillStyle = '#3078c3'; ctx.fillRect(cx - 76, cy - 43, 72, 86);
      drawTeachingPortrait(ctx, cx - 40, cy - 10, 71, i);
      ctx.fillStyle = '#b31823'; ctx.fillRect(cx + 5, cy - 28, 44, 7);
      ctx.fillStyle = '#9a8f81';
      for (let row = 0; row < 4; row++) ctx.fillRect(cx + 5, cy - 11 + row * 11, 58 - (row % 2) * 13, 3);
    }
    ctx.fillStyle = '#eb2926'; ctx.fillRect(1336, 0, 128, h);
    [...'时光剪影'].forEach((ch, i) => text(ch, 1400, 55 + i * 90, 69, '#ffffff'));
    for (let i = 0; i < 4; i++) {
      drawTeachingGroupPhoto(ctx, 1485 + (i % 2) * 696, 14 + Math.floor(i / 2) * 184, 678, 168, i + 2);
    }
  });
  return gatewaySign(2400, 408, (ctx, w, h, text) => {
    ctx.fillStyle = '#b61924'; ctx.fillRect(0, 0, w, h);
    text(third ? '三亚市第四中学 · 高三年级  奋战每一天' : '三亚市第四中学 · 笔耕二百七十夜 金榜题名',
      w / 2, 43, 60, '#fffdf6');
    for (let i = 0; i < 3; i++) {
      const x = 12 + i * 796;
      ctx.fillStyle = '#fff6e3'; ctx.fillRect(x, 86, 784, 310);
      ctx.strokeStyle = '#c02626'; ctx.lineWidth = 4; ctx.strokeRect(x + 7, 93, 770, 296);
      if (i < 2) {
        drawTeachingGroupPhoto(ctx, x + 20, 106, 744, 270, i);
      } else {
        ['目标引领', '策略备考', '青春宣言'].forEach((label, j) => {
          const cx = x + 146 + j * 246;
          text(label, cx, 149, 42, '#ae1723');
          drawTeachingGroupPhoto(ctx, cx - 113, 187, 226, 156, j + 3);
          ctx.fillStyle = '#eab44d'; ctx.fillRect(cx - 114, 355, 228, 7);
        });
      }
    }
  });
}

function makeTeachingExhibitTitle(north, third) {
  const title = third ? (north ? '拼搏 逐梦高三 奋斗 成就未来' : '高考倒计时')
    : (north ? '领悟 文化天地 启迪 智慧人生' : '师生优秀作品展');
  const mat = gatewaySign(north ? 1840 : 1440, north ? 192 : 168, (ctx, w, h, text) => {
    const letters = [...title.replaceAll(' ', '')];
    const step = w / (letters.length + 0.3);
    const size = north ? 122 : 145;
    letters.forEach((ch, i) => {
      const x = step * (i + 0.65), y = north ? 74 : h / 2;
      const red = !north || i % 6 < 2;
      text(ch, x + 4, y + 6, size, red ? '#65211c' : '#172620');
      text(ch, x, y, size, red ? (north ? '#ce2527' : '#9e171f') : '#193c31');
    });
    if (north) {
      ctx.font = '300 34px Arial, sans-serif';
      ctx.fillStyle = '#293f39';
      const pinyin = third ? 'PIN BO ZHU MENG GAO SAN FEN DOU CHENG JIU WEI LAI'
        : 'LING WU WEN HUA TIAN DI QI DI ZHI HUI REN SHENG';
      pinyin.split(' ').forEach((word, i) => ctx.fillText(word, step * (i + 0.65), 166));
    }
  });
  mat.alphaTest = 0.2;
  return mat;
}

function makeTeachingExitLight() {
  return gatewaySign(720, 180, (ctx, w, h, text) => {
    ctx.fillStyle = '#00864e'; ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 5; ctx.strokeStyle = '#eefff4'; ctx.strokeRect(7, 7, w - 14, h - 14);
    text('安全出口', 371, 92, 94, '#ffffff');
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(39, 139); ctx.lineTo(39, 35); ctx.lineTo(81, 35);
    ctx.moveTo(65, 82); ctx.lineTo(82, 64); ctx.lineTo(107, 66); ctx.lineTo(132, 85); ctx.lineTo(148, 85);
    ctx.moveTo(107, 66); ctx.lineTo(88, 103); ctx.lineTo(121, 109); ctx.lineTo(133, 142);
    ctx.moveTo(88, 103); ctx.lineTo(73, 139); ctx.lineTo(56, 139);
    ctx.moveTo(596, 90); ctx.lineTo(675, 90); ctx.moveTo(638, 52); ctx.lineTo(675, 90); ctx.lineTo(638, 128);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(119, 41, 14, 0, Math.PI * 2); ctx.fill();
  }, 0.84);
}

function buildTeachingHallDisplays({ interior, floorY, ceilingY, prefix, third }) {
  const grp = new THREE.Group();
  grp.name = prefix + 'Exhibits';
  interior.add(grp);
  const northFace = -16.55 + 0.07, southFace = SANYA_TEACHING.middleStair.minZ - 0.07;
  // 墙裙离墙面 25mm，南墙按门洞左右分段；两角在落水管后收口。
  const skirt = (x0, x1, north) => {
    const width = x1 - x0;
    const map = makeSignDataTexture(64, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f0ebdc'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d0c9b8'; ctx.fillRect(0, 0, 2, h); ctx.fillRect(0, 0, w, 3);
      ctx.fillStyle = '#fffcf1'; ctx.fillRect(2, 0, 2, h);
    });
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = width / 0.15;
    addNoticeFace(grp, makeMat({ map, roughness: 0.72 }), (x0 + x1) / 2, floorY + 0.59,
      north ? northFace + 0.025 : southFace - 0.025, width, 1.18, north ? 0 : Math.PI);
  };
  skirt(-58.8, -48.68, true);
  skirt(-58.8, -51.14, false);
  skirt(-48.96, -48.68, false);

  const aluminum = makeMat({ color: 0xbec6cc, roughness: 0.59, metalness: 0.34 });
  const wood = makeMat({ roughness: 0.73, map: makeSignDataTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#701e1c'; ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < h; j += 3) {
      ctx.strokeStyle = j % 2 ? '#8f3325' : '#5d1a18';
      ctx.beginPath(); ctx.moveTo(0, j); ctx.quadraticCurveTo(w / 2, j + 4 * Math.sin(j), w, j); ctx.stroke();
    }
  }) });
  const glass = makeMat({ color: 0xd5efea, transparent: true, opacity: 0.12, side: THREE.DoubleSide,
    roughness: 0.84, metalness: 0, depthWrite: false });
  glass.userData._isWindowGlass = true;
  // 画报、玻璃与框背避开墙裙，依次向室内错开 20mm。
  const hangBoard = (north, x, y, w, h) => {
    const wallZ = north ? northFace : southFace, dir = north ? 1 : -1;
    const yaw = north ? 0 : Math.PI, mat = north ? aluminum : wood;
    const rim = north ? 0.038 : 0.052;
    const width = w - 2 * rim, height = h - 2 * rim;
    const frameParts = [];
    for (const side of [-1, 1]) {
      frameParts.push(
        { position: [x, y + side * (h - rim) / 2, wallZ + dir * 0.095], scale: [w, rim, 0.10] },
        { position: [x + side * (w - rim) / 2, y, wallZ + dir * 0.095], scale: [rim, height, 0.10] },
      );
    }
    frameParts.push({ position: [x, y, wallZ + dir * 0.065], scale: [width, height, 0.04] });
    addInstancedBatch(grp, prefix + (north ? 'AluminumFrame' : 'WoodFrame'),
      new THREE.BoxGeometry(), mat, frameParts);
    addNoticeFace(grp, makeTeachingExhibits(north, third), x, y, wallZ + dir * 0.105, width, height, yaw);
    if (north) addNoticeFace(grp, glass, x, y, wallZ + 0.125, width, height);
  };
  hangBoard(true, -53.8, floorY + 1.66, 7.4, 1.04);
  hangBoard(false, -54.8, floorY + 1.72, 6.2, 1.12);
  addNoticeFace(grp, makeTeachingExhibitTitle(true, third), -53.8, floorY + 2.48, northFace + 0.025, 4.6, 0.48);
  addNoticeFace(grp, makeTeachingExhibitTitle(false, third), -54.8, floorY + 2.62, southFace - 0.025, 3.6, 0.42, Math.PI);

  const exitY = floorY + 2.66;
  landmarkBox(grp, aluminum, -50.05, exitY, -11.495, 1.26, 0.34, 0.02);
  addNoticeFace(grp, makeTeachingExitLight(), -50.05, exitY, -11.525, 1.21, 0.30, Math.PI);
  addInstancedBatch(grp, prefix + 'ExhibitLamps', new THREE.CylinderGeometry(0.21, 0.21, 0.04, 32),
    makeMat({ color: 0xfffefa, emissive: 0xfff7df, emissiveIntensity: 0.75, roughness: 0.82 }),
    [-55.0, -51.2].map(x => ({ position: [x, ceilingY - 0.14, -14.0] })));
}

// 两翼的板底和面砖必须挖同一个洞，东平台由楼梯模块单独铺设。
function teachingSlabOpening(wing, stair) {
  return { ...stair, minX: stair.landingMinX - 0.10, maxX: wing.maxX };
}

/** 区域②东窗：矮墙之上只放栏杆、网格和内窗框，不加背板。 */
function buildTeachingHallGrille({ interior: parent, wall: white, prefix, floorY, ceilingY }, hallWindow) {
  const { minZ, maxZ, sill, head } = hallWindow;
  const soffit = ceilingY - 0.12;
  const x = -48.58, width = maxZ - minZ, z = (minZ + maxZ) / 2;
  const silver = makeMat({ color: 0xc9d1d4, roughness: 0.57, metalness: 0.32 });
  const tile = makeSignDataTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f7f7f1'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d5d9d4'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h);
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(9, 2);
  const ceramic = makeMat({ map: tile, roughness: 0.78 });
  landmarkBox(parent, ceramic, -48.65, (floorY + sill) / 2, z, 0.20, sill - floorY, width);
  const bars = [], grille = [], frame = [];
  const railTop = floorY + 1.26, postTop = railTop - 0.02;
  bars.push({ position: [x, railTop - 0.03, z], scale: [0.22, 0.06, width] });
  for (let i = 1; i <= 15; i++) {
    bars.push({ position: [x, (sill + postTop) / 2, minZ + width * i / 16], scale: [0.062, postTop - sill, 0.062] });
  }
  const midY = (railTop + head) / 2;
  for (let i = 1; i <= 11; i++) {
    grille.push({ position: [x + 0.037, railTop + (head - railTop) * i / 12, z], scale: [0.024, 0.024, width] });
  }
  for (let i = 1; i <= 4; i++) {
    grille.push({ position: [x + 0.012, midY, minZ + width * i / 5], scale: [0.026, head - railTop, 0.028] });
  }
  // 从室内朝东看，左边为北侧；内框比防盗网向内退 9cm。
  const frameX = x - 0.09, span = width / 3;
  for (const edge of [minZ + 0.025, minZ + span - 0.025]) {
    frame.push({ position: [frameX, midY, edge], scale: [0.06, head - railTop, 0.05] });
  }
  for (const y of [railTop + 0.025, head - 0.025]) {
    frame.push({ position: [frameX, y, minZ + span / 2], scale: [0.06, 0.05, span - 0.10] });
  }
  const unit = new THREE.BoxGeometry();
  addInstancedBatch(parent, prefix + 'Balustrade', unit, white, bars);
  addInstancedBatch(parent, prefix + 'SecurityGrille', unit, silver, [...grille, ...frame]);

  const pipes = [];
  for (const [pz, radius] of [[-16.45, 0.04], [-11.55, 0.06]]) {
    pipes.push({ position: [-48.80, (floorY + soffit) / 2, pz], scale: [radius, soffit - floorY, radius] });
    for (const h of [0.32, 2.69]) {
      pipes.push({ position: [-48.80, floorY + h, pz], scale: [radius + 0.012, 0.055, radius + 0.012] });
    }
  }
  addInstancedBatch(parent, prefix + 'Downpipes', new THREE.CylinderGeometry(1, 1, 1, 16), white, pipes);
  landmarkBox(parent, white, -49.00, floorY + 2.82, -16.36, 0.24, 0.18, 0.19);
  landmarkBox(parent, silver, -49.00, floorY + 2.82, -16.24, 0.14, 0.075, 0.018);
}

// 各层共用门窗做法，所有网格和碰撞都交给调用楼层的构造器。
function makeTeachingIllustrator(interior, floorY) {
  return (x, y, z, w, h, draw, yaw = 0, density = 320, alphaTest = 0) => {
    const map = makeSignDataTexture(Math.round(w * density), Math.round(h * density), draw);
    addNoticeFace(interior, makeMat({ map, roughness: 0.82,
      ...(alphaTest > 0 ? { transparent: true, alphaTest } : {}) }), x, floorY + y, z, w, h, yaw);
  };
}

function buildTeachingWestTiles(box, halfTile, floorY) {
  // 两翼瓷砖随西墙退台，背面离墙 2cm，顶边低于窗台 4cm。
  for (const [x, z0, z1] of [[-69.21, -27.30, 16.25], [-69.29, -45.70, -27.50]]) {
    box(halfTile, x, floorY + 0.56, (z0 + z1) / 2, 0.02, 1.04, z1 - z0);
  }
}

function buildTeachingClassroomFront({
  interior, floorY, ceilingY, box, wallX, collider, second, third, wall, steel, glass, mint, mintDark,
  darkGreen, doorWood, black, grille, blessing, redSign, motto, couplets, makeClassTexture,
}, { x, z0, z1, label, subLabel, roomSide }) {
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
  const roomMotto = (label === '高一(7)班' || label === '高二年级(6)班') ? redSign('勤学笃行') : motto;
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
        box(darkGreen, x + corridorDir * 0.025, floorY + 1.16, opening.center + edge * (doorHalf + (second ? 0.035 : 0)),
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
      if (label && (roomSide === 'west' || third)) {
        addNoticeFace(interior, roomMotto, x + corridorDir * 0.085, floorY + 3.13, opening.center, 0.94, 0.22, yaw);
      }
      if (roomSide === 'west' && label) {
        for (const side of [-1, 1]) addNoticeFace(interior, couplets[(side + 1) / 2],
          x + 0.085, floorY + 1.20, opening.center + side * 0.61, 0.15, 1.82, yaw);
      }
      // 每间教室的前后两扇门均向室内开足 90°，门宽直接沿 X 布置。
      const doorLeafWidth = doorWidth - 0.10;
      const leafX = x + roomDir * (doorLeafWidth / 2 + (second ? 0.07 : 0));
      const leafZ = opening.z0 + (second ? -0.035 : 0.035);
      const leaf = box(doorWood, leafX, floorY + 1.13, leafZ, doorLeafWidth, 2.16, 0.06);
      if (second) collider(leafX - doorLeafWidth / 2, leafX + doorLeafWidth / 2, leafZ - 0.03, leafZ + 0.03);
      if (label && label !== '党建办公室') addNoticeFace(leaf, blessing, 0, 0.49, 0.033, 0.38, 0.38);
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

  if (!label) return;
  // 班牌两面共享正常 UV，朝向相反，不再二次镜像。
  const boardX = x + corridorDir * 0.28;
  const boardY = floorY + 2.34;
  const boardZ = windowZ1 + 0.07;
  box(black, boardX, boardY, boardZ, 0.42, 0.42, 0.10);
  const faceMat = makeMat({ map: makeClassTexture(label, subLabel), roughness: 0.62 });
  faceMat.userData._noUvCheck = true;
  addNoticeFace(interior, faceMat, boardX, boardY, boardZ + 0.058, 0.38, 0.34, 0);
  addNoticeFace(interior, faceMat, boardX, boardY, boardZ - 0.058, 0.38, 0.34, Math.PI);
}

// 广播室、监控室和资料室共用观察窗与内开门，设备按房间单独布置。
function buildTeachingControlRoomFront({
  interior, floorY, ceilingY, wallX, wallZ, box, collider, northWing, westX,
  wall, steel, darkGreen, doorWood, glass, grille, redSign,
}, label) {
  const window0 = -30.80, window1 = -29.10, windowZ = (window0 + window1) / 2;
  const door0 = -28.72, door1 = -27.78, doorZ = (door0 + door1) / 2;
  const doorWidth = door1 - door0, jamb = 0.06, eastYaw = Math.PI / 2;
  const sillY = floorY + 1.25, headY = floorY + 2.65;
  wallZ(-31.4, northWing.minX, westX - 0.07);
  wallX(westX, -31.4, window0);
  wallX(westX, window0, window1, floorY, sillY);
  wallX(westX, window0, window1, headY, ceilingY, wall, false);
  wallX(westX, window1, door0 - jamb);
  wallX(westX, door1 + jamb, SANYA_TEACHING.rooms.west.minZ);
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
  addNoticeFace(interior, redSign(label), westX + 0.125, floorY + 3.01, doorZ, 0.84, 0.28, eastYaw);
}

function buildTeachingGirlsRestroom({
  interior, floorY, ceilingY, wallX, box, collider, second, westX: x, wall, darkGreen, redSign,
}) {
  const z0 = 12.6, z1 = 16.4;
  const z = (z0 + z1) / 2, half = 0.48;
  wallX(x, z0, z - half);
  wallX(x, z + half, z1);
  wallX(x, z - half, z + half, floorY + 2.30, ceilingY, wall, false);
  for (const edge of [-1, 1]) box(darkGreen, x + 0.05, floorY + 1.16,
    z + edge * (half + (second ? 0.035 : 0)), 0.10, 2.28, 0.07);
  box(darkGreen, x - 0.45, floorY + 1.12, z - half + (second ? -0.035 : 0.035), 0.84, 2.14, 0.055);
  addNoticeFace(interior, redSign('女'), x + 0.10, floorY + 2.62, z, 0.42, 0.42, Math.PI / 2);
  if (second) collider(x - 0.87, x - 0.03, z - half - 0.065, z - half);
  // 入口后方的短墙只遮挡视线，南侧留出绕行空间。
  wallX(x - 1.60, z0 + 0.07, z + 0.10, floorY, floorY + 2.20);
}

function buildTeachingOffice({
  interior, floorY, ceilingY, wallX, wallZ, box, collider, illustratedFace, second, eastX, eastX0, eastX1,
  wall, glass, steel, darkGreen, grille, doorWood, officeDoorCarve,
}, beamGrid) {
  // 二、三层北墙外皮与综合楼南排齐平，墙中心向室内偏半个墙厚。
  const officeZ = second ? SANYA_COMPLEX.corridor2F.maxZ + 0.07 : -1.6;
  const wallHead = second ? ceilingY - 0.30 : ceilingY;
  wallX(eastX, officeZ, 16.4, floorY, wallHead);
  if (second) {
    // 两面墙先砌到梁底，梁间按东翼柱网补到板底，避免墙顶露出上层地砖。
    const fillBetweenBeams = (build, axis, start, end, centers) => {
      for (const center of centers) {
        if (center <= start || center >= end) continue;
        build(axis, start, center - 0.09, wallHead, ceilingY - 0.12, wall, false);
        start = center + 0.09;
      }
      build(axis, start, end, wallHead, ceilingY - 0.12, wall, false);
    };
    fillBetweenBeams(wallX, eastX, officeZ, 16.4, beamGrid.zs);
    fillBetweenBeams(wallZ, officeZ, eastX0, eastX1, beamGrid.postXs);
  }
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
  ]) wallZ(officeZ, x0, x1, floorY, wallHead);

  const officeSillY = floorY + 1.15;
  const officeHeadY = floorY + 2.68;
  for (const { x0, x1 } of officeWindows) {
    wallZ(officeZ, x0, x1, floorY, officeSillY, wall, true);
    wallZ(officeZ, x0, x1, officeHeadY, wallHead, wall, false);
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

  for (const { x0, x1, hingeX } of officeDoors) {
    const transomLowY = floorY + 2.25;
    const transomHighY = floorY + 2.92;
    // 侧框压在洞口外缘，不缩小 1.00m 净门宽；上方过梁不注册地面碰撞。
    for (const x of [x0 - 0.03, x1 + 0.03]) {
      box(darkGreen, x, floorY + 1.14, officeZ - 0.12, 0.06, 2.28, 0.06);
    }
    box(darkGreen, (x0 + x1) * 0.5, floorY + 2.94, officeZ,
      x1 - x0, 0.04, 0.05, false);
    wallZ(officeZ, x0, x1, floorY + 2.96, wallHead, wall, false);
    for (const x of [x0 + 0.035, x1 - 0.035, (x0 + x1) * 0.5]) {
      box(steel, x, (transomLowY + transomHighY) * 0.5, officeZ - 0.12,
        0.035, transomHighY - transomLowY, 0.04, false);
    }
    // 上层横杆贴在竖杆内侧，两层钢件只在接头相接。
    const barZ = officeZ - (second ? 0.0875 : 0.105);
    for (const y of [transomLowY + 0.025, transomHighY - 0.025,
      (transomLowY + transomHighY) * 0.5]) {
      box(steel, (x0 + x1) * 0.5, y, barZ,
        x1 - x0 - 0.07, 0.035, 0.025, false);
    }
    addNoticeFace(interior, grille, (x0 + x1) * 0.5, floorY + 2.585,
      officeZ - 0.16, x1 - x0 - 0.10, 0.59, Math.PI);

    // 木门扇沿 +Z 完全打开，净通行宽度不被门扇占用。
    const faceSide = hingeX < -55 ? 1 : -1;
    const leafX = second ? hingeX - faceSide * 0.075 : hingeX;
    const leafZ = officeZ + (second ? 0.51 : 0.48);
    box(doorWood, leafX, floorY + 1.08, leafZ, 0.06, 2.16, 0.88);
    if (second) collider(leafX - 0.03, leafX + 0.03, leafZ - 0.44, leafZ + 0.44);
    addNoticeFace(interior, officeDoorCarve, leafX + faceSide * 0.055,
      floorY + 1.08, leafZ, 0.70, 1.82, faceSide > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  for (const x of [-57.15, -50.20]) {
    illustratedFace(x, second ? 3.10 : 3.16, officeZ - 0.12, 0.62, 0.20, (ctx, w, h) => {
      ctx.fillStyle = '#fbfaf4'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#24564a'; ctx.lineWidth = Math.max(2, Math.round(h * 0.06));
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#24564a';
      ctx.font = 'bold ' + Math.floor(h * 0.48) + 'px "Microsoft YaHei", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('办公室', w * 0.5, h * 0.52);
    }, Math.PI);
  }
}

function buildTeachingEastWindow({ floorY, ceilingY, wallX, box, wall, glass, second }, z0, z1,
  sillY = floorY + 1.05, headY = floorY + 2.62) {
  wallX(-48.68, z0, z1, floorY, sillY, wall, true);
  wallX(-48.68, z0, z1, headY, ceilingY, wall, !second);
  const paneW = z1 - z0 - 0.12;
  box(glass, -48.59, (sillY + headY) * 0.5, (z0 + z1) * 0.5,
    0.035, headY - sillY - 0.10, paneW, false);
  for (const edge of [-1, 1]) box(wall, -48.59, (sillY + headY) * 0.5,
    (z0 + z1) * 0.5 + edge * (paneW * 0.5), 0.08, headY - sillY, 0.08, false);
  for (const y of [sillY + 0.02, headY - 0.02]) box(wall, -48.59, y,
    (z0 + z1) * 0.5, 0.08, 0.06, paneW - 0.08, false);
}

// 东北翼只共用一面 X=-52.8 隔墙；二、三层东端直接接既有外墙。
function buildTeachingNorthRooms({
  interior, floorY, ceilingY, box, wallX, wallZ, collider, second, third, wall, steel, glass, doorWood,
  darkGreen, black, blackboard, grille, blessing, motto, redSign, wetSign, restroomDivider, makeClassTexture, makePlaque,
}) {
  const t = SANYA_TEACHING;
  const northInnerZ = t.northWing.minZ + 0.18;
  wallX(-52.8, northInnerZ, -36.8);
  wallZ(-36.8, second ? -69.32 : -69.25, -56.05);
  wallZ(-36.8, -56.05, -54.75, floorY + 2.36, ceilingY, wall, false);
  wallZ(-36.8, -54.75, -52.87);
  addNoticeFace(interior, redSign('男'), -55.40, floorY + 2.58, -36.70, 0.36, 0.36, 0);
  addNoticeFace(interior, wetSign, -56.40, floorY + 2.08, -36.70, 0.54, 0.30, 0);
  // 门洞后的三段折形挡墙保留侧向绕行空间。
  wallX(-54.75, -39.50, -36.87, floorY, ceilingY);
  wallZ(-39.50, -57.80, -54.75, floorY, ceilingY);
  wallX(-56.05, -38.10, -36.87, floorY, ceilingY);
  const dividerY = floorY + 2.05 / 2;
  box(restroomDivider, -67.25, dividerY, -45.78, 1.90, 2.05, 0.03);
  box(restroomDivider, -68.20, dividerY, -44.795, 0.05, 2.05, 1.89);
  box(restroomDivider, -66.30, dividerY, -44.795, 0.05, 2.05, 1.89);
  if (second) {
    collider(-68.20, -66.30, -45.795, -45.765);
    for (const x of [-68.20, -66.30]) collider(x - 0.025, x + 0.025, -45.74, -43.85);
  }

  // 南墙从西向东为后门、长窗、前门。
  const doorMotto = second && !third ? redSign('以美育人') : motto;
  const northClass = t.rooms.northClass;
  if (!second) wallX(northClass.maxX, northInnerZ, northClass.maxZ);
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
  const frameZ = second ? -36.70 : windowZ, barZ = second ? -36.74 : windowZ;
  const paneZ = second ? -36.82 : windowZ;
  const frameBar = 0.05, mullionWidth = 0.045;
  const clearW = windowX1 - windowX0 - 2 * frameBar;
  const clearH = headY - sillY - 2 * frameBar;
  const paneW = (clearW - mullionWidth) * 0.5;
  for (const x of [windowX0 + frameBar / 2, windowX1 - frameBar / 2]) {
    box(steel, x, windowY, frameZ, frameBar, headY - sillY, 0.07, false);
  }
  for (const y of [sillY + frameBar / 2, headY - frameBar / 2]) {
    box(steel, windowX, y, barZ, clearW, frameBar, 0.07, false);
  }
  for (const side of [-1, 1]) {
    box(glass, windowX + side * (paneW + mullionWidth) * 0.5, windowY, paneZ,
      paneW, clearH, 0.035, false);
  }
  // 居中竖挺比外框薄，窗内外两面均不共面。
  box(steel, windowX, windowY, windowZ, mullionWidth, clearH, 0.05, false);

  const doorTop = floorY + 2.25, grilleTop = floorY + 2.92;
  const grilleMidY = (doorTop + grilleTop) * 0.5;
  const leafZ = second ? -37.29 : -37.25;
  for (const { x0, x1 } of [rearDoor, frontDoor]) {
    const center = (x0 + x1) * 0.5, doorWidth = x1 - x0;
    wallZ(classWallZ, x0, x1, floorY + 2.96, ceilingY, wall, false);
    for (const x of second ? [x0 - 0.035, x1 + 0.035] : [x0, x1]) {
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
    const hingeX = x0 + (second ? -0.035 : 0.04);
    const leaf = box(doorWood, hingeX, floorY + 1.13, leafZ, 0.06, 2.16, 0.84);
    if (second) collider(hingeX - 0.03, hingeX + 0.03, leafZ - 0.42, leafZ + 0.42);
    if (!second || third) addNoticeFace(leaf, blessing, 0.033, 0.49, 0, 0.38, 0.38, Math.PI / 2);
    addNoticeFace(interior, doorMotto, center, floorY + 3.13, -36.70, 0.90, 0.20, 0);
  }
  const classMap = third ? makeClassTexture('高三年级(8)班', 'Class 8, Senior 3')
    : second ? makeClassTexture('美术室', 'Art Room') : makeClassTexture('高一(8)班');
  const classBoard = makeMat({ map: classMap, roughness: 0.62 });
  classBoard.userData._noUvCheck = true;
  box(black, -51.12, floorY + 2.34, -36.60, 0.48, 0.48, 0.10);
  addNoticeFace(interior, classBoard, -51.12, floorY + 2.34, -36.54, 0.44, 0.42, 0);
  addNoticeFace(interior, classBoard, -51.12, floorY + 2.34, -36.66, 0.44, 0.42, Math.PI);
  const plaque = third ? '天道酬勤 功不唐捐' : second ? '艺海拾贝  妙笔丹青' : '厚德博学 求实创新';
  addNoticeFace(interior, makePlaque(plaque), windowX,
    floorY + 3.04, -36.68, 2.40, 0.30, 0);
  box(blackboard, -44.90, floorY + 1.90, -41.3, 0.05, 1.42, 2.35);
  if (second) collider(-44.925, -44.875, -42.475, -40.125);
}

function buildTeachingUtilityRow({ floorY, box, collider, illustratedFace, print, steel, mint, second }) {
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
  if (second) collider(-61.85, -60.95, -36.72, -36.63);
}

// 同一种桌腿、柜门按材质合批，碰撞只取单件家具的实际占地。
function buildTeachingUpperFurniture({ interior, floorY, collider, steel, granite, wall, black, mintDark, prefix, third }, desks) {
  const oak = makeMat({ color: 0xd5ab71, roughness: 0.79 });
  const walnut = makeMat({ color: 0x684131, roughness: 0.81 });
  const group = new THREE.Group();
  group.name = prefix + 'Furniture';
  interior.add(group);
  const piece = (mat, x, y, z, w, h, d) => landmarkBox(group, mat, x, floorY + y, z, w, h, d);
  const table = (x, z, w, d, top, legs, post) => {
    piece(top, x, 0.735, z, w, 0.06, d);
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        piece(legs, x + dx * (w / 2 - 0.09), 0.355, z + dz * (d / 2 - 0.09), post, 0.70, post);
      }
    }
    collider(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  };
  for (const [x, z, faceEast] of desks) {
    // 北翼黑板在东墙，整套桌椅和碰撞同步转向；其他教室朝南。
    const part = (mat, dx, y, dz, w, h, d) => faceEast
      ? piece(mat, x + dz, y, z - dx, d, h, w)
      : piece(mat, x + dx, y, z + dz, w, h, d);
    table(x, z, faceEast ? 0.52 : 0.90, faceEast ? 0.90 : 0.52, oak, steel, 0.04);
    part(mintDark, 0, 0.61, 0.205, 0.68, 0.17, 0.035);
    part(granite, 0, 0.535, 0, 0.68, 0.03, 0.37);
    if (!third) continue;
    part(oak, 0, 0.44, -0.53, 0.42, 0.04, 0.38);
    part(oak, 0, 0.74, -0.74, 0.42, 0.18, 0.04);
    for (const side of [-0.17, 0.17]) {
      for (const dz of [-0.68, -0.38]) part(steel, side, 0.21, dz, 0.032, 0.42, 0.032);
      part(steel, side, 0.64, -0.70, 0.032, 0.36, 0.032);
    }
    if (faceEast) collider(x - 0.76, x - 0.34, z - 0.21, z + 0.21);
    else collider(x - 0.21, x + 0.21, z - 0.76, z - 0.34);
  }

  // 双门档案柜按背墙转向：侧排朝中间，后排朝北，党建室靠北墙朝南。
  const cabinet = (x, z, yaw) => {
    const unit = new THREE.Group();
    unit.position.set(x, floorY, z);
    unit.rotation.y = yaw;
    group.add(unit);
    landmarkBox(unit, granite, 0, 0.97, 0, 1.12, 1.94, 0.46);
    for (const side of [-1, 1]) {
      landmarkBox(unit, wall, side * 0.275, 0.99, 0.25, 0.53, 1.82, 0.04);
      landmarkBox(unit, black, side * 0.06, 1.02, 0.29, 0.025, 0.17, 0.04);
      landmarkBox(unit, steel, side * 0.275, 1.66, 0.282, 0.23, 0.08, 0.024);
    }
    const sideWall = Math.abs(yaw) === Math.PI / 2;
    const hx = sideWall ? 0.31 : 0.56, hz = sideWall ? 0.56 : 0.31;
    collider(x - hx, x + hx, z - hz, z + hz);
  };
  for (const side of [-1, 1]) {
    const x = side < 0 ? -58.43 : -49.05;
    for (const z of [3.60, 4.80, 8.30, 9.50, 10.70]) cabinet(x, z, -side * Math.PI / 2);
    for (const z of [4.55, 8.55, 11.35, 14.00]) {
      const deskX = -53.75 + side * 2.45;
      table(deskX, z, 1.65, 0.80, oak, walnut, 0.085);
      piece(walnut, deskX + side * 0.44, 0.36, z, 0.42, 0.69, 0.51);
      piece(wall, deskX - side * 0.30, 0.785, z - 0.07, 0.32, 0.04, 0.25);
    }
  }
  for (const x of [-57.70, -56.50, -55.30, -52.10, -50.90, -49.70]) cabinet(x, 16.06, Math.PI);
  if (third) {
    table(-65.80, -29.18, 3.08, 0.80, oak, steel, 0.075);
  } else {
    for (const x of [-55.50, -54.30, -53.10, -51.90]) cabinet(x, -21.02, 0);
    table(-53.64, -18.76, 4.10, 1.18, walnut, walnut, 0.13);
    piece(walnut, -53.64, 0.55, -18.76, 3.64, 0.31, 0.12);
  }
  batchLandmarkBoxes(group);
}

// 北墙高架、沿西窗的低架均朝室内开口；整理桌与架间保留一圈通道。
function buildTeachingArchive({ interior, floorY, collider, steel, granite, blue, mintDark, wall, black }) {
  const room = new THREE.Group();
  room.name = 'Teaching_3F_Archive';
  room.position.y = floorY;
  interior.add(room);
  const kraft = makeMat({ color: 0xc99f6a, roughness: 0.86 });
  const folders = [kraft, blue, mintDark];
  const shelf = (x, z, west, bays) => {
    const height = 0.12 + bays * 0.425;
    const part = (mat, dx, y, dz, w, h, d) => west
      ? landmarkBox(room, mat, x + dz, y, z - dx, d, h, w)
      : landmarkBox(room, mat, x + dx, y, z + dz, w, h, d);
    part(granite, 0, height / 2, -0.195, 1.08, height, 0.03);
    for (const dx of [-0.56, 0.56]) part(steel, dx, height / 2, 0, 0.04, height, 0.42);
    for (let row = 0; row <= bays; row++) {
      const base = 0.12 + row * 0.425;
      part(steel, 0, base - 0.015, 0.015, 1.08, 0.03, 0.39);
      if (row === bays) break;
      for (let i = 0; i < 7; i++) {
        const dx = (i - 3) * 0.144;
        part(folders[(row + Math.floor(i / 3)) % 3], dx, base + 0.17, 0.01, 0.133, 0.34, 0.32);
        part(wall, dx, base + 0.245, 0.176, 0.095, 0.085, 0.012);
        part(black, dx, base + 0.09, 0.177, 0.036, 0.018, 0.014);
      }
    }
    const hx = west ? 0.21 : 0.58, hz = west ? 0.58 : 0.21;
    collider(x - hx, x + hx, z - hz, z + hz);
  };
  for (const x of [-67.80, -66.58, -65.36, -64.14, -62.92]) shelf(x, -31.06, false, 5);
  // 两格低架顶高 0.97m，低于西窗台 0.15m。
  for (const z of [-30.62, -29.40, -28.18]) shelf(-68.91, z, true, 2);
  for (const [i, mat] of folders.entries()) {
    const x = -66.96 + i * 0.34;
    landmarkBox(room, mat, x, 0.845, -29.22, 0.31, 0.16, 0.42);
    landmarkBox(room, wall, x, 0.85, -29.004, 0.17, 0.06, 0.012);
  }
  batchLandmarkBoxes(room);
}

// 八路画面绘入同一张低反光贴图，分格、编号与时间码不会和屏幕表面重叠。
function makeTeachingMonitorWall(print) {
  const feeds = ['校门', '操场', '教学楼', '宿舍楼', '食堂', '综合楼', '篮球场', '北门'];
  const map = makeSignDataTexture(1600, 480, (ctx, w, h) => {
    ctx.fillStyle = '#171d23'; ctx.fillRect(0, 0, w, h);
    feeds.forEach((label, i) => {
      ctx.save();
      ctx.translate(400 * (i % 4) + 6, 240 * Math.floor(i / 4) + 6);
      ctx.beginPath(); ctx.rect(0, 0, 388, 228); ctx.clip();
      ctx.fillStyle = '#a3c6d3'; ctx.fillRect(0, 0, 388, 228);
      ctx.fillStyle = '#647d68'; ctx.fillRect(0, 90, 388, 138);
      ctx.fillStyle = '#929c9f';
      ctx.beginPath(); ctx.moveTo(160, 90); ctx.lineTo(220, 90);
      ctx.lineTo(360, 228); ctx.lineTo(12, 228); ctx.fill();
      if (i === 1 || i === 6) {
        ctx.fillStyle = '#b36951'; ctx.fillRect(22, 104, 344, 110);
        ctx.strokeStyle = '#e9e9cc'; ctx.lineWidth = 3;
        if (i === 1) {
          ctx.fillStyle = '#598458';
          ctx.beginPath(); ctx.ellipse(194, 159, 144, 39, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        } else {
          ctx.strokeRect(40, 113, 308, 89); ctx.fillRect(193, 113, 3, 89);
          ctx.beginPath(); ctx.ellipse(194, 157, 36, 21, 0, 0, 2 * Math.PI); ctx.stroke();
          for (const x of [40, 297]) ctx.strokeRect(x, 134, 51, 46);
        }
      } else if (i === 0 || i === 7) {
        ctx.fillStyle = i === 0 ? '#d9dacf' : '#966756';
        for (const x of [67, 286]) ctx.fillRect(x, 54, 35, 95);
        ctx.fillRect(52, 48, 284, 28);
        ctx.fillStyle = '#3e5362';
        for (let x = 106; x < (i ? 277 : 166); x += 8) ctx.fillRect(x, 102, 4, 45);
      } else {
        const floors = [0, 0, 4, 5, 2, 3][i];
        ctx.fillStyle = i === 4 ? '#dcc6a6' : '#e1e2d9'; ctx.fillRect(41, 143 - floors * 21, 302, floors * 21);
        ctx.fillStyle = '#435f69';
        for (let j = 0; j < floors; j++) {
          for (let x = 51; x < 334; x += 29) ctx.fillRect(x, 126 - j * 21, 19, 13);
        }
        ctx.fillStyle = '#8f5643'; ctx.fillRect(32, 137 - floors * 21, 320, 6);
      }
      for (const x of [13, 45, 349, 384]) {
        ctx.fillStyle = '#375f53'; ctx.beginPath(); ctx.arc(x, 93 + x % 27, 21, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,20,22,0.12)';
      for (let y = 0; y < 228; y += 4) ctx.fillRect(0, y, 388, 1);
      ctx.fillStyle = 'rgba(6,23,29,0.82)'; ctx.fillRect(0, 0, 388, 34); ctx.fillRect(250, 196, 138, 32);
      print(ctx, 'CAM-0' + (i + 1), 59, 18, 24, '#8affab', 'monospace');
      print(ctx, label, 314, 18, 24, '#e8ffff');
      print(ctx, '08:26:15', 319, 212, 24, '#8affab', 'monospace');
      ctx.restore();
    });
  });
  return makeMat({ map, roughness: 0.78, metalness: 0 });
}

function buildTeachingMonitoringRoom({ interior, floorY, collider, steel, black, print }) {
  const room = new THREE.Group();
  room.name = 'Teaching_2F_MonitoringRoom';
  room.position.y = floorY;
  interior.add(room);
  const graphite = makeMat({ color: 0x39464e, metalness: 0.26, roughness: 0.80 });
  const lamp = makeMat({ color: 0x82ff9b, emissive: 0x258c53, roughness: 0.84 });
  const part = (mat, ...args) => landmarkBox(room, mat, ...args);
  const feed = makeTeachingMonitorWall(print);
  part(graphite, -66, 1.94, -31.24, 3.60, 1.44, 0.12);
  addNoticeFace(room, feed, -66, 1.94, -31.164, 3.54, 1.38);
  collider(-67.80, -64.20, -31.30, -31.16);

  // 值班台连同屏幕低于 1.12m 窗台；南侧通道直达门洞。
  part(graphite, -66, 0.705, -29.75, 3, 0.07, 0.76);
  for (const x of [-67.20, -64.80]) part(black, x, 0.34, -29.75, 0.46, 0.66, 0.63);
  for (const x of [-66.76, -65.24]) {
    part(steel, x, 0.775, -29.90, 0.09, 0.07, 0.08);
    part(black, x, 0.96, -29.90, 0.66, 0.30, 0.055);
    addNoticeFace(room, feed, x, 0.96, -29.86, 0.62, 0.26);
    part(black, x, 0.757, -29.55, 0.46, 0.034, 0.145);
    for (let k = 0; k < 4; k++) part(steel, x, 0.778, -29.60 + k * 0.031, 0.42, 0.008, 0.017);
    part(black, x + 0.335, 0.763, -29.55, 0.065, 0.046, 0.105);
  }
  part(black, -66, 0.80, -29.68, 0.36, 0.12, 0.26);
  part(steel, -66.06, 0.884, -29.68, 0.13, 0.048, 0.22);
  part(lamp, -65.90, 0.81, -29.54, 0.07, 0.03, 0.02);
  part(graphite, -65.87, 0.97, -29.76, 0.02, 0.22, 0.02);
  collider(-67.5, -64.5, -30.13, -29.37);

  // 机柜背面贴北墙，前方的面板与指示灯逐层向南错开。
  part(black, -63.10, 0.98, -30.90, 0.82, 1.96, 0.80);
  for (let i = 0; i < 10; i++) {
    const y = 0.19 + i * 0.175;
    part(graphite, -63.10, y, -30.48, 0.72, 0.14, 0.04);
    part(black, -63.19, y, -30.45, 0.45, 0.045, 0.02);
    part(lamp, -62.87, y, -30.45, 0.09, 0.021, 0.02);
  }
  collider(-63.51, -62.69, -31.30, -30.44);
  batchLandmarkBoxes(room);
}

// 三幅水彩采用不同冷暖色调，第四幅用交叉排线画素描。
function makeTeachingStillLife(index) {
  const tones = [
    ['#f9e7c4', '#cd904a', '#206968', '#ce4d38'],
    ['#e5e2ef', '#9994bb', '#435794', '#e59936'],
    ['#dce7d2', '#729989', '#ac5947', '#e5c34c'],
    ['#eeeae1', '#ada9a3', '#5a5854', '#817d79'],
  ];
  const [paper, cloth, vase, fruit] = tones[index];
  const map = makeSignDataTexture(384, 448, (ctx, w, h) => {
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, w, h);
    ctx.translate(16, 16);
    ctx.beginPath(); ctx.rect(0, 0, 352, 416); ctx.clip();
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = cloth; ctx.fillRect(0, 260, w, 170);
    if (index % 2) { ctx.translate(352, 0); ctx.scale(-1, 1); }
    const oval = (x, y, rx, ry, color) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); ctx.fill();
    };
    oval(184, 317, 117, 18, 'rgba(40,36,55,0.28)');
    ctx.fillStyle = vase;
    ctx.beginPath(); ctx.moveTo(101, 101); ctx.lineTo(155, 101);
    ctx.bezierCurveTo(127, 185, 241, 177, 174, 305);
    ctx.lineTo(82, 305); ctx.bezierCurveTo(16, 177, 130, 185, 101, 101); ctx.fill();
    oval(128, 101, 28, 8, '#454044');
    oval(91, 225, 15, 42, 'rgba(255,255,255,0.38)');
    for (const [x, y, r] of [[238, 275, 48], [185, 320, 38], [278, 328, 27]]) {
      const shade = ctx.createRadialGradient(x - r / 3, y - r / 3, 1, x, y, r);
      shade.addColorStop(0, paper); shade.addColorStop(0.52, fruit); shade.addColorStop(1, vase);
      oval(x, y, r, r * 0.94, shade);
    }
    ctx.strokeStyle = index === 3 ? 'rgba(55,49,44,0.32)' : 'rgba(255,255,255,0.09)';
    ctx.lineWidth = index === 3 ? 1 : 6;
    for (let x = -410; x < w; x += index === 3 ? 6 : 13) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 410, 416); ctx.stroke();
      if (index === 3) { ctx.beginPath(); ctx.moveTo(x, 416); ctx.lineTo(x + 188, 261); ctx.stroke(); }
    }
  });
  return makeMat({ map, roughness: 0.93 });
}

function buildTeachingArtStudio({ interior, floorY, collider, granite }) {
  const wood = makeMat({ color: 0xb77b46, roughness: 0.83 });
  const board = makeMat({ color: 0xe7be87, roughness: 0.86 });
  const plaster = makeMat({ color: 0xfaf8f1, roughness: 0.97, metalness: 0 });
  let index = 0;
  for (const x of [-50.04, -47.64]) {
    for (const z of [-43.04, -40.16]) {
      const easel = new THREE.Group();
      easel.name = 'Teaching_2F_Easel_' + (index + 1);
      easel.position.set(x, floorY, z);
      easel.rotation.y = -Math.PI / 2;
      interior.add(easel);
      // 两根前腿上端内收、后腿向东撑开。画面相对木板局部正面再前移 14mm。
      for (const side of [-1, 1]) {
        const leg = landmarkBox(easel, wood, side * 0.225, 0.88, 0.08, 0.055, 1.80, 0.055);
        leg.rotation.set(-0.15, 0, side * 0.17);
      }
      landmarkBox(easel, wood, 0, 0.85, -0.24, 0.055, 1.74, 0.06).rotation.x = 0.21;
      landmarkBox(easel, wood, 0, 0.50, 0.14, 0.67, 0.065, 0.085);
      landmarkBox(easel, wood, 0, 0.735, 0.185, 0.91, 0.05, 0.17);
      const panel = landmarkBox(easel, board, 0, 1.22, 0.14, 0.81, 0.92, 0.04);
      panel.rotation.x = -0.15;
      addNoticeFace(panel, makeTeachingStillLife(index++), 0, 0, 0.034, 0.74, 0.855);
      collider(x - 0.29, x + 0.46, z - 0.46, z + 0.46);
    }
  }

  const still = new THREE.Group();
  still.name = 'Teaching_2F_StillLife';
  still.position.set(-45.89, floorY, -41.60);
  interior.add(still);
  landmarkBox(still, granite, 0, 0.38, 0, 0.56, 0.76, 1.02);
  landmarkBox(still, granite, 0, 0.80, 0, 0.82, 0.08, 1.52);
  landmarkBox(still, plaster, 0.04, 1.03, -0.32, 0.38, 0.38, 0.38).rotation.y = 0.35;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.225, 24, 16), plaster);
  ball.position.set(-0.05, 1.065, 0.31);
  still.add(ball);
  collider(-46.30, -45.48, -42.36, -40.84);
}

function buildTeachingUpperSigns({ interior, floorY, box, collider, illustratedFace, print, wall, red, steel, prefix, third }) {
  const cream = '#fff6db', gold = '#ffdb77', crimson = '#b52229';
  const frame = (ctx, w, h, fill) => {
    ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = gold; ctx.lineWidth = 6; ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.lineWidth = 2; ctx.strokeRect(15, 15, w - 30, h - 30);
  };
  // 立牌和两只白盆靠办公室窗下摆放，避开两侧门洞和连廊通行带。
  box(steel, -53.20, floorY + 0.04, 1.82, 0.78, 0.08, 0.32);
  box(red, -53.20, floorY + 0.90, 1.82, 0.78, 1.64, 0.055);
  illustratedFace(-53.20, 0.90, 1.776, 0.76, 1.62, (ctx, w, h) => {
    frame(ctx, w, h, crimson);
    print(ctx, '三亚市第四中学', w / 2, h * 0.12, 24, cream);
    const lines = third ? ['高三冲刺', '逐梦高考'] : ['心怀梦想', '笃行致远'];
    for (const [i, line] of lines.entries()) {
      print(ctx, line, w / 2, h * (0.36 + i * 0.15), 46, gold);
    }
    ctx.fillStyle = gold; ctx.fillRect(w * 0.25, h * 0.66, w * 0.50, 3);
    print(ctx, '欢迎同学们', w / 2, h * 0.79, 32, cream);
  }, Math.PI);
  collider(-53.59, -52.81, 1.66, 1.98);
  const leaves = [];
  for (const x of [-54.30, -52.10]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.39, 20), wall);
    pot.position.set(x, floorY + 0.195, 1.85);
    interior.add(pot);
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI / 4, r = i ? 0.10 : 0, h = i ? 0.29 + 0.04 * (i % 2) : 0.41;
      leaves.push({
        position: [x + r * Math.cos(a), floorY + 0.36 + h, 1.85 + r * Math.sin(a)],
        scale: [0.075, h, 0.058], rotation: [0, -a, i ? -0.29 : 0],
      });
    }
    collider(x - 0.19, x + 0.19, 1.66, 2.04);
  }
  addInstancedBatch(interior, prefix + 'PottedLeaves', new THREE.SphereGeometry(1, 10, 7),
    makeMat({ color: 0x42865c, roughness: 0.89 }), leaves, { receiveShadow: false });

  const stair = SANYA_TEACHING.middleStair;
  illustratedFace(stair.landingMinX - 0.155, 1.84, (stair.minZ + stair.maxZ) / 2, 2.04, 0.96, (ctx, w, h) => {
    frame(ctx, w, h, crimson);
    ctx.fillStyle = cream; ctx.fillRect(22, 22, w - 44, h - 44);
    print(ctx, third ? '高三年级光荣榜' : '高二年级光荣榜', w / 2, h * 0.36, 61, crimson);
    ctx.fillStyle = '#d7a24a'; ctx.fillRect(84, h * 0.54, w - 168, 4);
    print(ctx, third ? '拼搏高三  决胜高考' : '砥砺奋进  筑梦高二', w / 2, h * 0.71, 38, '#914c27');
  }, -Math.PI / 2);
  illustratedFace(-58.75, 1.86, -36.70, 3.84, 0.54, (ctx, w, h) => {
    frame(ctx, w, h, crimson);
    print(ctx, third ? '志存高远 · 决胜高考' : '崇德尚美 · 笃学致远', w / 2, h / 2, 85, cream);
  });
  if (third) return;

  // 党建文化墙朝北；用矢量路径绘出金色镰刀、锤头，避免依赖符号字体。
  illustratedFace(-53.66, 1.87, -16.70, 5.12, 1.50, (ctx, w, h) => {
    frame(ctx, w, h, '#b51625');
    ctx.save(); ctx.translate(230, h / 2);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-44, -141);
    ctx.bezierCurveTo(158, -99, 69, 129, -64, 51);
    ctx.lineTo(-86, 73);
    ctx.bezierCurveTo(97, 227, 247, -87, -44, -141);
    ctx.fill();
    ctx.strokeStyle = gold; ctx.lineWidth = 28;
    ctx.beginPath(); ctx.moveTo(-48, -47); ctx.lineTo(99, 103); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-99, -32); ctx.lineTo(-39, -92); ctx.lineTo(5, -92);
    ctx.lineTo(-69, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-51, 51); ctx.lineTo(-102, 102); ctx.stroke();
    ctx.beginPath(); ctx.arc(-104, 104, 20, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    print(ctx, '不忘初心  牢记使命', w * 0.60, h * 0.50, 124, gold);
  }, Math.PI);
}

// 二、三层共用柱网、门窗和办公室；各自创建楼板、室内组与碰撞表。
function buildTeachingUpperFloor(grp, level, blocks, { floorTex, wings, addCeiling, fittings }) {
  const { wall } = fittings;
  const t = SANYA_TEACHING;
  const third = level === 3, prefix = 'Teaching_' + level + 'F_';
  const floorY = t.floorYs[level - 1], ceilingY = t.floorYs[level];
  const wallTop = third ? ceilingY - 0.12 : ceilingY;
  const interior = new THREE.Group();
  interior.name = prefix + 'Interior';
  interior.userData.dynamic = true;
  interior.userData.noBuildingFade = true;
  grp.add(interior);

  const box = (mat, x, y, z, w, h, d, cast = false) => {
    const mesh = landmarkBox(interior, mat, x, y, z, w, h, d, cast);
    mesh.userData.noBuildingFade = true;
    return mesh;
  };
  const collider = (x0, x1, z0, z1) => {
    blocks.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]);
  };
  const wallX = (x, z0, z1, y0 = floorY, y1 = ceilingY, mat = wall, register = true) => {
    y1 = Math.min(y1, wallTop);
    box(mat, x, (y0 + y1) / 2, (z0 + z1) / 2, 0.14, y1 - y0, z1 - z0);
    if (register) collider(x - 0.08, x + 0.08, z0, z1);
  };
  const wallZ = (z, x0, x1, y0 = floorY, y1 = ceilingY, mat = wall, register = true) => {
    // 门厅相邻隔墙只砌到顶板底，不穿进上层地砖。
    const atBridge = x1 === fittings.eastX1 && z >= t.middleStair.maxZ;
    y1 = Math.min(y1, atBridge ? ceilingY - 0.12 : wallTop);
    box(mat, (x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, 0.14);
    if (register) collider(x0, x1, z - 0.08, z + 0.08);
  };

  const floorMat = makeMat({ map: floorTex, roughness: 0.32 });
  floorMat.userData._noUvCheck = true;
  for (const { wing, stair } of wings) {
    outsideOpening(wing.minX, wing.maxX, wing.minZ, wing.maxZ, teachingSlabOpening(wing, stair),
      (a, b, c, d) => box(floorMat, (a + b) / 2, floorY - 0.0175, (c + d) / 2,
        b - a, 0.035, d - c));
  }
  const entry = TEACHING_BRIDGE_ENTRY;
  const seamEndX = COMPLEX_GATEWAY_SPEC.westX;
  // 三层铺至两端收口柱，连门槛和西露台靠墙的 10cm 板缝一起补齐。
  const seamNorth = third ? -6.76 : entry.minZ, seamSouth = third ? 13.16 : entry.maxZ;
  box(floorMat, (t.eastWing.maxX + seamEndX) / 2, floorY - 0.0175,
    (seamNorth + seamSouth) / 2, seamEndX - t.eastWing.maxX, 0.035, seamSouth - seamNorth);

  for (const section of wings) addCeiling(interior, section, level);

  const { westX, eastX, eastX0, eastX1, eastWing, northWing, blackboard, halfTile, steel, black, red, blue } = fittings;
  const upper = {
    ...fittings, second: true, third, prefix, interior, floorY, ceilingY, box, collider, wallX, wallZ,
    illustratedFace: makeTeachingIllustrator(interior, floorY),
  };

  // 二楼党建办公室、三楼五班各自的南墙同时作为区域②北展墙。
  if (!third) wallZ(-16.55, -58.80, -48.75);
  buildTeachingOffice(upper, wings.find(({ wing }) => wing === eastWing));
  const eastWindows = third ? TEACHING_EAST_WINDOWS_3F : TEACHING_EAST_WINDOWS_2F;
  const hallWindow = third ? TEACHING_HALL_WINDOW_3F : TEACHING_HALL_WINDOW;
  let eastCursor = -27.80;
  for (const { minZ, maxZ, sill, head } of eastWindows) {
    wallX(-48.68, eastCursor, minZ);
    buildTeachingEastWindow(upper, minZ, maxZ, sill, head);
    eastCursor = maxZ;
  }
  wallX(-48.68, eastCursor, hallWindow.minZ);
  wallX(-48.68, hallWindow.minZ, hallWindow.maxZ, hallWindow.head, ceilingY, wall, false);
  collider(-48.78, -48.42, hallWindow.minZ, hallWindow.maxZ);
  wallX(-48.68, hallWindow.maxZ, t.middleStair.minZ);
  // 二层北端避开退台防坠网，三层按连廊全宽开洞。梯井端墙已盖到 -7.53。
  const openMinZ = third ? SANYA_COMPLEX.corridor3F.minZ : entry.minZ;
  const openMaxZ = third ? SANYA_COMPLEX.corridor3F.maxZ : entry.maxZ;
  const lintelTop = ceilingY - 0.12;
  wallX(-48.68, t.middleStair.maxZ + 0.07, openMinZ, floorY, lintelTop, wall, false);
  collider(-48.76, -48.60, t.middleStair.maxZ, openMinZ);
  wallX(-48.68, openMinZ, openMaxZ, third ? floorY + 2.65 : entry.head, lintelTop, wall, false);
  wallX(-48.68, openMaxZ, 16.40, floorY, lintelTop);
  box(wall, -48.595, (floorY + wallTop) / 2, -27.91, 0.05, wallTop - floorY, 0.40);
  wallX(-44.50, -45.82, t.northStair.minZ);
  wallX(-44.50, t.northStair.maxZ, -27.95);

  // 西排自南向北。空教室只有门窗、柜桶和黑板，不生成任何门饰或班牌。
  buildTeachingWestTiles(box, halfTile, floorY);
  buildTeachingGirlsRestroom(upper);
  const desks = [];
  const classroom = (number, z0, z1, west) => {
    const x = west ? westX : eastX;
    buildTeachingClassroomFront(upper, {
      x, z0, z1, roomSide: west ? 'west' : 'east',
      label: third ? `高三年级(${number})班` : number ? `高二年级(${number})班` : null,
      subLabel: third ? `Class ${number}, Senior 3` : number ? `Class ${number}, Senior 2` : null,
    });
    const centerX = west ? -65.6 : -53.8;
    wallZ(z1, west ? eastWing.minX : eastX0, west ? westX - 0.07 : eastX1);
    box(blackboard, centerX, floorY + 1.90, z1 - 0.10, 2.35, 1.42, 0.05);
    if (!number) return;
    // 高三东排按桌椅整体居中；五班进深仅 4.85m，留出前后门通道。
    const centerZ = (z0 + z1) / 2 + (third && !west ? 0.25 : -0.30);
    const spacing = west ? 1.62 : 1.25;
    const rows = third && !west && number === 5 ? [-0.93, 0.93] : [-spacing, 0, spacing];
    for (const dx of [-1.25, 1.25]) {
      for (const dz of rows) desks.push([centerX + dx, centerZ + dz]);
    }
  };
  const westRooms = third
    ? [[7, 4.6, 12.6], [1, -3.4, 4.6], [2, -11.4, -3.4], [3, -19.4, -11.4], [4, -27.3, -19.4]]
    : [[null, 4.6, 12.6], [3, -3.4, 4.6], [4, -11.4, -3.4], [5, -19.4, -11.4], [6, -27.3, -19.4]];
  for (const [number, z0, z1] of westRooms) classroom(number, z0, z1, true);
  wallZ(t.rooms.west.minZ - 0.07, northWing.minX, westX - 0.07);
  buildTeachingControlRoomFront(upper, third ? '资料室' : '监控室');
  wallX(westX, -36.73, -31.40);
  buildTeachingWaterDispenser(interior, { steel, black, red, blue, collider, floorY, name: prefix + 'WaterDispenser' });

  if (third) {
    classroom(5, -21.4, -16.55, false);
    classroom(6, -27.0, -21.4, false);
    // 东北翼八班面向东墙黑板，南侧留出两扇内开门的通道。
    for (const x of [-49.8, -47.4]) {
      for (const z of [-43.3, -41.3, -39.3]) desks.push([x, z, true]);
    }
  } else {
    buildTeachingClassroomFront(upper, {
      x: eastX, z0: -21.4, z1: -16.55, label: '党建办公室', subLabel: 'Party Office', roomSide: 'east',
    });
    classroom(7, -27.0, -21.4, false);
  }
  wallZ(-27.0, eastX0, eastX1);
  wallX(-52.87, -28.13, -27.07);
  buildTeachingNorthRooms(upper);
  buildTeachingUtilityRow(upper);
  buildTeachingUpperFurniture(upper, desks);
  if (third) {
    buildTeachingArchive(upper);
  } else {
    buildTeachingMonitoringRoom(upper);
    buildTeachingArtStudio(upper);
  }
  buildTeachingUpperSigns(upper);

  const lampPositions = [
    ...[-41.0, -32.5, -23.5, -14.2, -4.8, 4.6, 13.2].map(z => [-60.35, z]),
    [-53.8, -4.6], [-55.2, -33.8],
  ];
  const lamps = addInstancedBatch(interior, prefix + 'CorridorLamps',
    new THREE.CylinderGeometry(0.21, 0.21, 0.04, 32),
    makeMat({ color: 0xfff7dc, emissive: 0xffe6a8, emissiveIntensity: 0.62, roughness: 0.70 }),
    lampPositions.map(([x, z]) => ({ position: [x, ceilingY - 0.16, z] })));
  if (lamps) lamps.userData.noBuildingFade = true;

  buildTeachingHallGrille(upper, hallWindow);
  buildTeachingHallDisplays(upper);

  collider(-69.42, -69.24, -27.71, 16.55);
  collider(-69.50, -69.32, -45.97, -27.69);
  collider(-69.50, -44.50, -46.00, -45.82);
  collider(-69.40, -48.60, 16.39, 16.56);
  collider(-48.60, -44.45, -28.15, -27.68);
  if (!third) collider(-48.60, -39.50, -2.25, -2.03);
  return interior;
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

  const blocks1F = [], blocks2F = [], blocks3F = [];
  const box = (mat, x, y, z, w, h, d, cast = false, target = interior) => {
    const mesh = landmarkBox(target, mat, x, y, z, w, h, d, cast);
    mesh.userData.noBuildingFade = true;
    return mesh;
  };
  const illustratedFace = makeTeachingIllustrator(interior, floorY);
  const collider = (x0, x1, z0, z1) => {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    if (maxX - minX < 0.03 || maxZ - minZ < 0.03) return;
    // 世界静态碰撞没有 Y 轴；首层隔断只交给分层 isBlocked。
    blocks1F.push([minX, maxX, minZ, maxZ]);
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
  // 三层共用柱网和井口。平台自带结构板与面砖，上层梁退到井口外。
  const wings = [
    { wing: eastWing, stair: t.middleStair, postXs: [-68.9, -64.8, -60.4, -56.0, -51.4], zs: [-24, -16, -8, 0, 8] },
    { wing: northWing, stair: t.northStair, postXs: [-68.9, -64.8, -60.4, -56.0, -51.4, -46.0], zs: [-43, -39, -35, -31] },
  ];
  const addCeiling = (target, { wing, stair, postXs, zs }, level) => {
    const top = t.floorYs[level];
    const hole = teachingSlabOpening(wing, stair);
    const split = (mat, x0, x1, z0, z1, y, height) => {
      const cut = level === 1 && mat === beam ? { ...hole, maxX: stair.entryX + 0.10 } : hole;
      outsideOpening(x0, x1, z0, z1, cut, (a, b, c, d) => {
        box(mat, (a + b) / 2, y, (c + d) / 2, b - a, height, d - c, false, target);
      });
    };
    // 一、二层板底固定在 4.88 / 8.23m，向上各留 35mm 铺砖；三层顶板满厚。
    const thickness = level === 1 || level === 2 ? 0.085 : 0.12;
    split(ceiling, wing.minX, wing.maxX, wing.minZ, wing.maxZ, top - 0.12 + thickness / 2, thickness);
    let cursor = wing.minX;
    for (const x of postXs) {
      split(beam, x - 0.09, x + 0.09, wing.minZ + 0.16, wing.maxZ - 0.16, top - 0.21, 0.18);
      for (const z of zs) split(beam, cursor, x - 0.09, z - 0.09, z + 0.09, top - 0.21, 0.18);
      cursor = x + 0.09;
    }
    for (const z of zs) {
      // 东端横梁接到门洞过梁及边墙内侧，避免穿进墙体。
      const atBridge = level >= 2 && wing === eastWing && z >= t.middleStair.maxZ;
      split(beam, cursor, atBridge ? -48.75 : wing.maxX, z - 0.09, z + 0.09, top - 0.21, 0.18);
    }
  };
  for (const section of wings) addCeiling(interior, section, 1);

  // 两翼实心石材台基常显，边界留缝避开台阶背面、南端接缝和首层地坪。
  const plinthMat = makeMat({ color: 0xcbd1d6, roughness: 0.88 });
  const eastPlinth = box(plinthMat, -59.01, 0.831, -5.41, 20.78, 1.562, 44.58, true, grp);
  eastPlinth.name = 'Teaching_EastWing_SolidPlinth';
  const northPlinth = box(plinthMat, -57.01, 0.831, -36.86, 24.98, 1.562, 18.28, true, grp);
  northPlinth.name = 'Teaching_NorthWing_SolidPlinth';

  // 东北翼南露面封至上层蓝图底部内，保留北梯净空并避开值班室北墙。
  const neSouthWall = box(wall, -46.53, (1.615 + 13.00) / 2, -27.91, 4.10, 13.00 - 1.615, 0.42, true, grp);
  neSouthWall.name = 'Teaching_NorthEast_SouthFacadeWall';
  collider(-48.60, -44.45, -28.15, -27.68);

  buildTeachingExterior(grp, wall, collider);

  // 高一(4)班与广播室共用隔墙，西端咬入退台 8cm，接到北翼西墙内面。
  wallZ(t.rooms.west.minZ - 0.07, northWing.minX, t.rooms.west.maxX - 0.07);
  wallZ(16.47, eastWing.minX, -48.61);
  wallX(-44.50, -45.93, -37.20, floorY, 5.05);
  buildTeachingWestTiles(box, halfTile, floorY);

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
  const makeClassTexture = (label, subLabel) => {
    const custom = subLabel !== undefined, party = label === '党建办公室';
    return makeSignDataTexture(custom ? 512 : 384, custom ? 384 : 96, (ctx, w, h) => {
      const n = label.match(/\((\d+)\)/)?.[1] ?? label.replace(/\D/g, '');
      ctx.fillStyle = party ? '#f5cb66' : '#263b4a'; ctx.fillRect(0, 0, w, h);
      const gradient = ctx.createLinearGradient(6, 6, w - 6, h - 6);
      const colors = party ? ['#9b121a', '#d72f29', '#a0141e'] : ['#d6f2ff', '#f4fbff', '#9ed5f3'];
      gradient.addColorStop(0, colors[0]); gradient.addColorStop(0.52, colors[1]); gradient.addColorStop(1, colors[2]);
      ctx.fillStyle = gradient; ctx.fillRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = party ? '#ffeb98' : '#246eaa';
      ctx.font = custom ? '700 68px "Microsoft YaHei", sans-serif' : '700 29px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(custom ? label : `高一年级(${n})班`, w * 0.5, custom ? 143 : 31, w - 14);
      ctx.font = custom ? '600 45px Arial' : '500 19px Arial';
      ctx.fillText(custom ? subLabel : `Class ${n}, Senior 1`, w * 0.5, custom ? 261 : 68, w - 16);
    });
  };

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
  const restroomDivider = makeMat({ color: 0xd8dde0, roughness: 0.84 });
  // 画布按实物宽高取样；所有正面使用原始 UV，仅旋转平面调整朝向。
  const print = (ctx, text, x, y, size, color, font = '"Microsoft YaHei", "Noto Sans SC", sans-serif') => {
    ctx.font = 'bold ' + size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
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
  // 仅共享材质、贴图和固定尺寸，不共享楼层容器与碰撞回调。
  const fittings = {
    wall, halfTile, granite, mint, mintDark, darkGreen, red, steel, black, blue, doorWood, glass, blackboard,
    redSign, makePlaque, makeClassTexture, blessing, grille, motto, couplets, wetSign, officeDoorCarve,
    restroomDivider, print, westX, eastX, eastX0, eastX1, eastWing, northWing,
  };
  const first = { ...fittings, second: false, interior, floorY, ceilingY, box, collider, wallX, wallZ, illustratedFace };
  for (const [roomSide, x, rooms] of [['west', westX, westRooms], ['east', eastX, eastRooms]]) {
    for (const [label, z0, z1] of rooms) {
      buildTeachingClassroomFront(first, { x, z0, z1, label, roomSide });
      const west = roomSide === 'west';
      wallZ(z1, west ? eastWing.minX : eastX0, west ? westX - 0.07 : eastX1);
      box(blackboard, west ? -65.6 : -53.8, floorY + 1.90, z1 - 0.10, 2.35, 1.42, 0.05);
    }
  }
  // 循环只建各班南墙；高一(6)班北墙接到走廊和东窗间墙的内面。
  wallZ(-27.0, eastX0, eastX1);

  // 广播室：西墙沿用常显窗墙，东墙从北到南依次为观察窗和内开门。
  buildTeachingControlRoomFront(first, '广播室');
  buildTeachingBroadcastDesk(interior, { steel, black, red, blue, collider });
  buildTeachingWaterDispenser(interior, { steel, black, red, blue, collider });
  // 广播室北侧至男厕南墙之间拉平成一条 X=-62.0 的无窗西墙。
  wallX(westX, -36.73, -31.40);

  buildTeachingGirlsRestroom(first);
  buildTeachingOffice(first);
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
      buildTeachingEastWindow(first, opening.z0, opening.z1);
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

  buildTeachingNorthRooms(first);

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
  const underSlabH = 3.21; // 顶面 4.86m，距首层板底 2cm。
  box(wall, -48.97, floorY + underSlabH / 2, -6.79, 0.44, underSlabH, 0.34);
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

  buildTeachingUtilityRow(first);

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
  cylinder(red, -49.18, underSlabH / 2, -1.78, 0.055, underSlabH);
  cylinder(granite, -48.96, underSlabH / 2, -1.78, 0.05, underSlabH);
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

  buildTeachingStairs(interior, { wall, ceiling, steel, granite, red, floorTex, blocks2F, blocks3F });
  const interior2F = buildTeachingUpperFloor(grp, 2, blocks2F, { floorTex, wings, addCeiling, fittings });
  const interior3F = buildTeachingUpperFloor(grp, 3, blocks3F, { floorTex, wings, addCeiling, fittings });
  for (const z of [-25.2, -20.2, -14.8, -2.0, 4.8, 12.8]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 18), makeMat({ color: 0xfff7dc, emissive: 0xffe6a8, emissiveIntensity: 0.45 }));
    lamp.position.set(-55.5, ceilingY - 0.16, z);
    lamp.userData.noBuildingFade = true;
    interior.add(lamp);
  }

  const isBlocked = (x, z, r = 0, y = floorY) => {
    const second = y >= 4.5 && y < 7.8;
    const third = y >= 7.8 && y < 11.15;
    const upstairs = y >= 11.15;
    const eastLimit = third ? t.complexBridge3F.maxX : second ? t.complexBridge2F.maxX : t.maxX;
    if (x + r < t.minX || x - r > eastLimit + 0.5 || z + r < t.minZ || z - r > t.maxZ) return false;
    // 整面台基只挡室外地面层，登上台阶后仍可自由进入首层。
    if (y < 1.30 && (
      (x + r > -69.40 && x - r < -48.62 && z + r > -27.70 && z - r < 16.88)
      || (x + r > -69.50 && x - r < -44.52 && z + r > -46.00 && z - r < -27.70)
    )) return true;
    if (!upstairs) {
      for (const [x0, x1, z0, z1] of third ? blocks3F : second ? blocks2F : blocks1F) {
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
      ? [t.eastWing, t.northWing, t.complexBridge3F].reduce((best, wing) => {
          const x = Math.max(wing.minX, Math.min(wing.maxX, player.x));
          const z = Math.max(wing.minZ, Math.min(wing.maxZ, player.z));
          return Math.min(best, Math.hypot(player.x - x, player.z - z));
        }, Infinity)
      : Infinity;
    const near = nearestDistance <= 55;
    const desiredVisible = inside || near;
    if (lastInside === inside && interior.visible === desiredVisible
      && interior2F.visible === desiredVisible && interior3F.visible === desiredVisible) return false;
    lastInside = inside;
    interior.visible = interior2F.visible = interior3F.visible = desiredVisible;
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

function buildGatewayFloor(grp, palette, rail, addCollider, openingNorthZ, openingSouthZ, gatewayGroundBlocks, tiles) {
  const g = COMPLEX_GATEWAY_SPEC;
  const { cx, baseY, hallY, northZ, southZ, wallStartZ, sideStartZ } = g;
  const stone = palette.stoneLightGray;
  const westPorchTiles = makeMat({ map: tiles.map, color: 0xffefd5, roughness: 0.94 });
  const slab = (x0, x1, z0, z1, y0, y1, mat = tiles) => {
    const box = landmarkBox(grp, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    // 按世界坐标连续铺 0.80m 方砖，保留定制 UV，不参与单位盒合批。
    box.name = y1 === SANYA_TEACHING.floorYs[1] ? 'ComplexGateway_Level2_TileDeck' : 'Gateway_TileDeck';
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
  slab(g.southEastX, g.eastX, wallStartZ, g.eastWallStartZ, baseY, hallY);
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
    const sideEndZ = side > 0 ? g.eastSideEndZ : g.sideEndZ;
    const pierStartZ = side > 0 ? g.eastWallStartZ : wallStartZ;
    gatewayFlight(grp, side > 0 ? 'Gateway_EastSteps' : 'Gateway_WestSteps', stone, toe,
      (sideStartZ + sideEndZ) / 2, side > 0 ? 0 : Math.PI,
      sideEndZ - sideStartZ, g.sideRun, g.sideRise, hallY, g.sideSteps);
    slab(Math.min(top, edge), Math.max(top, edge), sideStartZ, sideEndZ, hallY, hallY + g.sideRise, side < 0 ? westPorchTiles : tiles);
    // 两端挡墙只占踏步之外的收边带，角色不会从台阶侧面跌回门厅。
    for (const [a, b] of [[northZ, sideStartZ], [sideEndZ, pierStartZ]]) {
      landmarkBox(grp, stone, (edge + toe) / 2, hallY + g.sideRise / 2, (a + b) / 2, Math.abs(edge - toe), g.sideRise, b - a);
      gatewayGroundBlocks?.push([Math.min(edge, toe), Math.max(edge, toe), Math.min(a, b), Math.max(a, b)]);
    }
  }
  // 二层共用世界坐标铺砖。西门槛最后 10cm 由教学楼的衔接块接管。
  const { minX, maxX, minZ, maxZ } = SANYA_TEACHING.complexBridge2F;
  const y = SANYA_TEACHING.floorYs[1];
  outsideOpening(minX, maxX, minZ - 0.05, maxZ + 0.05,
    { minX, maxX: g.westX, minZ: openingNorthZ, maxZ: openingSouthZ },
    (a, b, c, d) => slab(a, b, c, d, y - 0.035, y));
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

function buildGatewayPorches(grp, palette) {
  const g = COMPLEX_GATEWAY_SPEC;
  // 花盆靠红柱北侧，底座落在第五级踏面。
  const x = g.cx + g.pathHalf + 4.5 * g.sideRun / g.sideSteps;
  const y = g.hallY + 5 * g.sideRise / g.sideSteps;
  const z = -2.85;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.32, 16), palette.stoneWhite);
  pot.position.set(x, y + 0.16, z);
  grp.add(pot);
  const green = makeMat({ color: 0x347364, roughness: 0.86 });
  const leaves = [];
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    leaves.push({ position: [x + Math.sin(a) * 0.09, y + 0.49, z + Math.cos(a) * 0.09],
      rotation: [0, a, -0.48], scale: [0.05, 0.24 + i % 3 * 0.03, 0.07] });
  }
  addInstancedBatch(grp, 'Gateway_PorchLeaves', new THREE.IcosahedronGeometry(1, 1), green, leaves,
    { receiveShadow: false });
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
  const eastW = 9.80, eastMidZ = 7.95;
  for (const side of [-1, 1]) {
    const east = side === 1;
    const x = cx + side * aisleHalf;
    const yaw = -side * Math.PI / 2;
    const boardY = hallY + 1.91;
    const panelW = east ? eastW : w, panelZ = east ? eastMidZ : midZ;
    landmarkBox(grp, red, x - side * 0.04, boardY, panelZ, 0.08, h + 0.08, panelW + 0.08);
    addNoticeFace(grp, gatewayHistoryPanel(east), x - side * 0.11, boardY, panelZ, panelW, h, yaw);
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
    const mottoZ = east ? 2.48 : -1.27;
    landmarkBox(grp, red, x - side * 0.07, hallY + 1.70, mottoZ, 0.14, 3.24, east ? 0.92 : 1.05);
    addNoticeFace(grp, motto, x - side * 0.17, hallY + 1.70, mottoZ, east ? 0.82 : 0.95, 3.08, yaw);
    if (!east) continue;
    // 白色波浪用独立带状几何，沿横向起伏，三层沿法线逐级外挑。
    for (let k = 0; k < 3; k++) {
      const curve = u => 0.048 * Math.sin(u * 4 * Math.PI + k * 0.52);
      const band = new THREE.Shape();
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        if (i) band.lineTo((u - 0.5) * eastW, curve(u));
        else band.moveTo(-eastW / 2, curve(0));
      }
      for (let i = 80; i >= 0; i--) band.lineTo((i / 80 - 0.5) * eastW, curve(i / 80) + 0.065);
      const wave = new THREE.Mesh(new THREE.ExtrudeGeometry(band, { depth: 0.07 + k * 0.035, bevelEnabled: false }), warm);
      wave.rotation.y = yaw;
      wave.position.set(x - 0.08, hallY + 0.70 + k * 0.12, eastMidZ);
      grp.add(wave);
    }
  }
  const seatX = cx - aisleHalf + 0.24;
  landmarkBox(grp, red, seatX, hallY + 0.38, midZ, 0.48, 0.12, w);
  landmarkBox(grp, palette.stoneWhite, seatX - 0.05, hallY + 0.16, midZ, 0.32, 0.32, w - 0.14);
}

function buildGatewayCeiling(grp, palette) {
  const g = COMPLEX_GATEWAY_SPEC;
  const y = g.ceilingY;
  const wood = makeMat({ color: 0xa7754c, roughness: 0.88 });
  const back = palette.stoneDarkTrim;
  const white = palette.stoneWhite;
  const led = makeMat({ color: 0xfff9ed, emissive: 0xffe3bb, emissiveIntensity: 0.72, roughness: 0.36 });
  const fields = [[-1.96, 12.38, 5.66]];
  const beams = [], strips = [], downlights = [];
  const borderStart = SANYA_TEACHING.complexBridge2F.minZ, borderEnd = 13.17;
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
      for (const z of [-1.70, 1.42, 4.82, 8.04, 11.22]) {
        if (z > innerZ0 && z < innerZ1) downlights.push({ position: [x, y - 0.138, z] });
      }
    }
    for (const z of [z0 + frameDepth * 0.5, z1 - frameDepth * 0.5]) {
      landmarkBox(grp, white, g.cx, y - 0.061, z, outerWidth, 0.122, frameDepth);
    }
  }
  for (const [z0, z1] of [[borderStart, fields[0][0]], [fields[0][1], borderEnd]]) {
    landmarkBox(grp, white, g.cx, y - 0.061, (z0 + z1) / 2, outerWidth, 0.122, z1 - z0);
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

/** 北廊白瓷矮墙、方栅和宽压顶共用柱间净跨，东北角回收到内退柱。 */
function buildComplexNorthGuards(group, pierXs, returnPierZ, planterBay, white, addBlock1F) {
  const { minX, maxX, minZ, floorY, eastNorthSteps } = SANYA_COMPLEX;
  const { cx, halfW } = PODIUM_AND_FLAG_SPEC.podium;
  const parts = [], tiled = [], eastDepth = 0.26, joint = 0.006;
  // 压顶外皮退进地台 5mm，碰撞只占台内的实际宽度。
  const guard = (a, b, turnX = null) => {
    const length = b - a - 2 * joint;
    if (length < 0.07) return;
    const turn = turnX !== null;
    const east = turn || a >= cx + halfW;
    const depth = east ? eastDepth : 0.20;
    const axis = turn ? turnX : minZ + depth / 2 + 0.005;
    const part = (u, y, w, h, d, batch = parts) => batch.push({
      position: turn ? [axis, floorY + y, u] : [u, floorY + y, axis],
      scale: [w, h, d], rotation: turn ? [0, Math.PI / 2, 0] : undefined,
    });
    // 东廊下半段为实墙，带收边的宽压顶下留出透空方栅。
    const base = east ? 0.43 : 0.22, cap = east ? 0.99 : 0.88;
    const capH = east ? 0.13 : 0.07, bar = east ? 0.084 : 0.07;
    const finish = east && length > 1.5 ? tiled : parts;
    part((a + b) / 2, joint + base / 2, length, base, depth - 0.04, finish);
    part((a + b) / 2, cap + capH / 2, length, capH, depth, finish);
    if (east) part((a + b) / 2, base + 0.025, length, 0.042, depth - 0.016);
    const count = Math.max(1, Math.round(length / (east ? 0.205 : 0.18)));
    for (let i = 0; i < count; i++) {
      part(a + joint + length * (i + 0.5) / count, (cap + base + joint) / 2, bar, cap - base + 0.01, bar);
    }
    if (turn) addBlock1F(axis - depth / 2, axis + depth / 2, a, b);
    else addBlock1F(a, b, axis - depth / 2, axis + depth / 2);
  };
  const gaps = [
    ...pierXs.map(x => [x - 0.50, x + 0.50]),
    [-36.42, -29.98], [cx - halfW, cx + halfW], [eastNorthSteps.minX, eastNorthSteps.maxX],
  ].sort(([a], [b]) => a - b);
  let start = minX;
  for (const [a, b] of gaps) {
    if (a - start >= 0.20) guard(start, a);
    start = Math.max(start, b);
  }
  guard(start, maxX);
  if (maxX - eastDepth - joint >= eastNorthSteps.maxX) {
    guard(minZ + eastDepth + 0.005, returnPierZ - 0.50, maxX - eastDepth / 2 - joint);
  }
  // 花盆背后的短栏沿台阶西侧折回，在近侧灰砖柱处收口。
  guard(planterBay.faceZ, planterBay.postZ - planterBay.half, planterBay.postX + 0.12);
  const railGeometry = new THREE.BoxGeometry();
  addInstancedBatch(group, 'Complex_LoggiaRails1F', railGeometry, white, parts);
  const railTile = makeMat({ roughness: 0.8, map: makeSignDataTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#a6aaab';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8f8f2';
    for (let i = 0; i < w; i += 64) ctx.fillRect(i + 1, 1, 62, h - 2);
  }) });
  addInstancedBatch(group, 'Complex_LoggiaTileTrim1F', railGeometry, railTile, tiled);
}

/** 从低端向高端描一条实心阶梯剖面，每跑只挤出一次。 */
function createPodiumStepGeometry(length, count, bottom, top, depth) {
  const profile = new THREE.Shape();
  profile.moveTo(0, bottom);
  for (let i = 0; i < count; i++) {
    const y = bottom + (top - bottom) * (i + 1) / count;
    profile.lineTo(length * i / count, y);
    profile.lineTo(length * (i + 1) / count, y);
  }
  profile.lineTo(length, bottom);
  profile.closePath();
  return new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: false });
}

// 只在建图时烘一次。复用真实碰撞轮廓给石椅、花盆、柱脚和墙根压暗，不叠地面或加实时灯。
function finishLoggiaTiles(mat, blocks, piers) {
  const { podium, minZ, corridor1F } = SANYA_COMPLEX;
  const pad = 0.5, x0 = podium.maxX - pad, z0 = minZ - pad;
  const width = corridor1F.maxX + pad - x0, depth = corridor1F.maxZ + pad - z0;
  const mask = makeSignDataTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(w / width, 0, 0, h / depth, -x0 * w / width, -z0 * h / depth);
    const light = ctx.createLinearGradient(podium.maxX, 0, podium.maxX + 1.5, 0);
    light.addColorStop(0, '#000');
    light.addColorStop(1, '#fff');
    ctx.fillStyle = light;
    ctx.fillRect(podium.maxX, minZ, corridor1F.maxX - podium.maxX, corridor1F.maxZ - minZ);
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    for (const [a, b, front, back] of blocks) {
      if (b < podium.maxX || a > corridor1F.maxX || front > corridor1F.maxZ || back < minZ) continue;
      ctx.fillRect(a, front, b - a, back - front);
    }
    for (const { position: [x, , z], scale: [w, , d] } of piers) ctx.fillRect(x - w / 2, z - d / 2, w, d);
  });
  // 和顶面 1.60m 世界 UV 共用原点，四周留黑边避免采样溢出东廊。
  const { cx, northZ } = COMPLEX_GATEWAY_SPEC;
  mask.repeat.set(1.6 / width, -1.6 / depth);
  mask.offset.set((cx - x0) / width, 1 - (northZ - z0) / depth);
  mask.colorSpace = THREE.NoColorSpace;
  mat.emissiveMap = mask;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      float loggia = texture2D(emissiveMap, vEmissiveMapUv).r;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.18, 0.99, 0.72), loggia);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.21, 0.16, 0.087) * loggia;
      roughnessFactor -= 0.34 * loggia;`);
  };
}

/** 首层与退台共用柱网；门洞、栏杆按玩家脚下楼层筛选。 */
function buildComplexFirstFloor(parent, palette, { addLowerBlock, tiles }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_ComplexBaseAndLoggia';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const c = SANYA_COMPLEX;
  const { minX, maxX, minZ, maxZ, groundY, floorY, ceiling1FY: y2, ceiling2FY: y3, corridor2F } = c;
  const granite = palette.stoneWarm;
  const white = palette.stoneWhite;
  const paving = palette.stoneMidGray;
  const blocks1F = [], blocks2F = [], blocks3F = [];
  const addBlock1F = (x0, x1, z0, z1) => blocks1F.push([x0, x1, z0, z1]);
  const addBlock2F = (x0, x1, z0, z1) => blocks2F.push([x0, x1, z0, z1]);
  const addBlock3F = (x0, x1, z0, z1) => blocks3F.push([x0, x1, z0, z1]);
  const interior1F = new THREE.Group();
  interior1F.name = 'Complex_Interior1F';
  const interior2F = new THREE.Group();
  interior2F.name = 'Complex_Interior2F';
  interior2F.userData.noBuildingFade = true;
  const interior3F = new THREE.Group();
  interior3F.name = 'Complex_Interior3F';
  interior3F.userData.noBuildingFade = true;
  grp.add(interior1F, interior2F, interior3F);
  const podium = PODIUM_AND_FLAG_SPEC.podium;
  const { cx, halfW } = podium;
  const columnZ = c.northLoggia.minZ + 0.40;
  const planterBay = { x: 6.36, faceZ: columnZ + 0.50, postX: 6.50, postZ: -4.02, half: 0.36 };
  const sides = [
    { name: 'West', x0: minX, x1: cx - halfW, columns: [-38.76, -37.04, -29.36] },
    { name: 'East', x0: cx + halfW, x1: maxX, columns: [-9.84, -5.75, -1.60, 2.45, planterBay.x] },
  ];
  const returnPierX = maxX - 0.61, returnPierZ = minZ + 1.98;
  const baseTop = groundY + 0.43;
  const box = (name, mat, x0, x1, y0, y1, z0, z1) => {
    const mesh = landmarkBox(grp, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
      x1 - x0, y1 - y0, z1 - z0, true);
    mesh.name = 'Complex_' + name;
  };

  // 北侧柱脚在地台外沿开槽，东端内退的收口柱另开方孔。
  const pierXs = sides.flatMap(({ columns }) => columns);
  const foundation = (name, mat, y0, y1, half) => {
    const shape = new THREE.Shape();
    shape.moveTo(minX, -minZ);
    const notches = [
      ...pierXs.map(x => ({ left: x - half, right: x + half, south: columnZ + half })),
      { left: podium.minX, right: podium.maxX, south: podium.backWallZ },
    ].sort((a, b) => a.left - b.left);
    for (const { left, right, south } of notches) {
      shape.lineTo(left, -minZ);
      shape.lineTo(left, -south);
      shape.lineTo(right, -south);
      shape.lineTo(right, -minZ);
    }
    shape.lineTo(maxX, -minZ);
    const { minZ: z0, maxZ: z1, maxX: outerX } = c.womensRestroom;
    shape.lineTo(maxX, -z0);
    shape.lineTo(outerX, -z0);
    shape.lineTo(outerX, -z1);
    shape.lineTo(maxX, -z1);
    shape.lineTo(maxX, -maxZ);
    shape.lineTo(minX, -maxZ);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(returnPierX - half, -(returnPierZ - half));
    hole.lineTo(returnPierX + half, -(returnPierZ - half));
    hole.lineTo(returnPierX + half, -(returnPierZ + half));
    hole.lineTo(returnPierX - half, -(returnPierZ + half));
    hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    if (y1 === floorY) {
      // 顶面直接换材质；门厅、室内、外伸女厕共用 1.60m 两砖的世界坐标原点。
      const { position, normal, uv } = geo.attributes;
      const { cx: originX, northZ } = COMPLEX_GATEWAY_SPEC;
      geo.clearGroups();
      let start = 0, index = 0;
      for (let i = 0; i < position.count; i += 3) {
        const top = normal.getY(i) > 0.99;
        if (top) {
          for (let j = i; j < i + 3; j++) {
            uv.setXY(j, (position.getX(j) - originX) / 1.6, (position.getZ(j) - northZ) / 1.6);
          }
        }
        if (index === Number(top)) continue;
        if (i > start) geo.addGroup(start, i - start, index);
        start = i;
        index = Number(top);
      }
      geo.addGroup(start, position.count - start, index);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Complex_' + name;
    mesh.position.y = y0;
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
  };
  const foundationTop = floorY - 0.23;
  foundation('PlinthFoot', granite, groundY, baseTop, 0.57);
  foundation('Plinth', granite, baseTop, foundationTop, 0.50);
  // 首层沿用原有砖缝和单一顶面，陈设到位后再给东廊烘色。
  const floorTiles = makeMat({ map: tiles.map, roughness: tiles.roughness });
  foundation('Floor1F', [paving, floorTiles], foundationTop, floorY, 0.50);

  // 西跑由东低端向西升，东跑由西低端向东升，与地面采样的量距方向一致。
  const indoor = c.podiumIndoorSteps;
  const soffitBottom = y3 - c.slabDepth;
  const entryHeadY = 5.60;
  for (const side of [-1, 1]) {
    const west = side < 0;
    const x0 = west ? podium.minX : podium.maxX - indoor.stepRun;
    const x1 = x0 + indoor.stepRun;
    const mesh = new THREE.Mesh(createPodiumStepGeometry(indoor.stepRun, indoor.steps,
      podium.deckY, floorY, indoor.stepMaxZ - indoor.stepMinZ), granite);
    mesh.name = `Complex_PodiumIndoorSteps_${west ? 'West' : 'East'}`;
    mesh.position.set(west ? x1 : x0, 0, west ? indoor.stepMaxZ : indoor.stepMinZ);
    mesh.rotation.y = west ? Math.PI : 0;
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
    // 包墙与背墙端接，门头通至三层板底；二层挑空区的整块碰撞已覆盖两侧包墙。
    for (const [z0, z1] of [[minZ, indoor.stepMinZ], [indoor.stepMaxZ, podium.backWallFrontZ]]) {
      box(`PodiumStepCheek_${west ? 'West' : 'East'}_${z0}`, white,
        x0, x1, podium.deckY, entryHeadY, z0, z1);
      addBlock1F(x0, x1, z0, z1);
    }
    box(`PodiumEntryHead_${west ? 'West' : 'East'}`, white,
      x0, x1, entryHeadY, soffitBottom, minZ, podium.backWallFrontZ);
  }

  const floor2Bottom = y2 - c.slabDepth;
  const westReturn = minX + 0.28;
  const { minZ: edgeZ, maxX: endX } = corridor2F;
  // 二层西口全宽通行，仅在门厅内檐与综合楼板底之间补过梁。
  const gatewayHeadY = TEACHING_BRIDGE_ENTRY.head;
  box('WestReturnHead2F', granite, minX, westReturn, gatewayHeadY, soffitBottom, edgeZ, corridor2F.maxZ);
  box('EastReturnWall1F', granite, endX, maxX, floorY, floor2Bottom, -4.18, edgeZ);
  addBlock1F(endX, maxX, -4.18, edgeZ);
  box('EastReturnWall2F', granite, endX, maxX, y2, soffitBottom, -4.18, edgeZ);
  box('EastReturnFoot2F', granite, endX, maxX, floor2Bottom, y2, -4.18, edgeZ);
  addBlock2F(endX, maxX, -4.18, edgeZ);

  const annex = c.womensRestroom;
  box('EastAnnexCap', white, endX, annex.maxX, floor2Bottom, y2, annex.minZ, annex.maxZ);
  const returnW = 0.18;
  const retreatWings = [
    { name: 'West', left: minX, right: podium.minX, wall0: podium.minX - returnW, wall1: podium.minX },
    { name: 'East', left: podium.maxX, right: endX, wall0: podium.maxX, wall1: podium.maxX + returnW },
  ];
  for (const { name, left, right, wall0, wall1 } of retreatWings) {
    // 回墙落到 4.78m；楼板在回墙脚下开缺口，避免底面重复。
    outsideOpening(left, right, edgeZ, corridor2F.maxZ,
      { minX: wall0, maxX: wall1, minZ: edgeZ, maxZ: podium.backWallZ },
      (a, b, z0, z1) => box(`RetreatFloor2F_${name}_${z0}`, white, a, b, floor2Bottom, y2, z0, z1));
    box(`PodiumReturnWall2F_${name}`, white, wall0, wall1, floor2Bottom, soffitBottom, edgeZ, podium.backWallZ);
    box(`PodiumCorridorHead2F_${name}`, white, wall0, wall1, soffitBottom - 0.28, soffitBottom,
      podium.backWallZ, corridor2F.maxZ);
    addBlock2F(wall0, wall1, edgeZ, podium.backWallZ);
    box(`RetreatBeam2F_${name}`, granite, name === 'West' ? c.gatewayColumn.maxX : left, right,
      4.55, 5.05, edgeZ - 0.16, edgeZ);
  }
  box('RetreatFloor2F_Center', white, podium.minX, podium.maxX, floor2Bottom, y2,
    podium.backWallZ, corridor2F.maxZ);
  // 背墙两面分别是舞台与窄走廊；二层墙北是挑空区，不能踏入。
  for (const addBlock of [addBlock1F, addBlock2F]) {
    addBlock(podium.minX, podium.maxX, podium.backWallFrontZ, podium.backWallZ);
  }
  addBlock2F(podium.minX, podium.maxX, minZ, podium.backWallFrontZ);
  // 门厅与西翼在综合楼西沿交接，北侧横栏和立杆按同一整跨排布。
  const gatewayWestX = c.rooms2F.class202.minX, gatewayRailEndX = minX;
  box('GatewayRetreatBeam2F', granite, gatewayWestX, c.gatewayColumn.maxX,
    4.55, 5.05, edgeZ - 0.16, edgeZ);
  buildComplexRetreatSign(grp);
  const railZ = corridor2F.minZ + 0.07;
  const railBars = [], safetyWires = [], wireHeads = [];
  const railSpans = retreatWings.map(({ name, left, right, wall0, wall1 }) => [
    left, right, name === 'West' ? gatewayWestX : wall1 + 0.04, (name === 'West' ? wall0 : right) - 0.04,
  ]);
  addBlock2F(gatewayWestX, gatewayRailEndX, edgeZ, railZ + 0.05);
  for (const [left, right, railX0, railX1] of railSpans) {
    const railLength = railX1 - railX0;
    for (const [y, h] of [[y2 + 0.095, 0.07], [y2 + 0.91, 0.08]]) {
      railBars.push({ position: [(railX0 + railX1) / 2, y, railZ], scale: [railLength, h, 0.10] });
    }
    const railBays = Math.ceil(railLength / 0.18);
    for (let i = 0; i <= railBays; i++) {
      railBars.push({ position: [railX0 + 0.04 + (railLength - 0.08) * i / railBays, y2 + 0.50, railZ],
        scale: [0.047, 0.74, 0.055] });
    }
    // 竖丝间距不超过 10cm，过梁下的短段网头收至梁底，避免穿入过梁。
    const wireSpans = railX0 === gatewayWestX
      ? [[railX0, gatewayRailEndX, 8.05], [gatewayRailEndX, westReturn, gatewayHeadY - 0.04], [westReturn, railX1, 8.05]]
      : [[railX0, railX1, 8.05]];
    const wireBottom = y2 + 0.95;
    for (const [x0, x1, wireTop] of wireSpans) {
      const span = x1 - x0;
      const wires = Math.ceil((span - 0.08) / 0.10);
      for (let i = 0; i <= wires; i++) {
        safetyWires.push({ position: [x0 + 0.04 + (span - 0.08) * i / wires, (wireBottom + wireTop) / 2, railZ],
          scale: [0.006, wireTop - wireBottom, 0.006] });
      }
      wireHeads.push({ position: [(x0 + x1) / 2, wireTop + 0.02, railZ], scale: [span, 0.04, 0.03] });
    }
    addBlock2F(left, right, edgeZ, railZ + 0.05);
  }
  addInstancedBatch(grp, 'Complex_RetreatRails2F', new THREE.BoxGeometry(), white, railBars,
    { castShadow: true, receiveShadow: true });
  const wireMat = makeMat({ color: 0xd8dddd, roughness: 0.96, metalness: 0 });
  addInstancedBatch(grp, 'Complex_RetreatSafetyWires2F', new THREE.BoxGeometry(), wireMat, safetyWires);
  addInstancedBatch(grp, 'Complex_RetreatSafetyWireHeads2F', new THREE.BoxGeometry(), wireMat, wireHeads);

  // 北翼石梁与主席台共用 7.35m 的梁底和 8.35m 的结构顶面。
  const wingBeamY = y3 - 1.0;
  const beamBackZ = minZ + 1.04;
  // 门厅与西翼共用北檐截面；白板底越过网头，端接门厅内檐。
  box('GatewayLoggiaBeam', granite, gatewayWestX, minX, wingBeamY, y3 - 0.20, minZ - 0.14, beamBackZ);
  box('GatewayLoggiaBeamCap', white, gatewayWestX, minX, y3 - 0.20, y3, minZ - 0.20, beamBackZ);
  box('GatewayLoggiaSoffit', white, gatewayWestX, minX, soffitBottom, y3, beamBackZ, edgeZ + 0.14);
  const capitalBottom = wingBeamY - 0.24;
  // 东廊只在首层做瓷砖饰面；转角柱外缘的灰砖与白瓷共用一张贴图，不套第二层柱壳。
  const pierTile = (corner = false) => makeMat({
    roughness: 0.76, emissive: 0xffedce, emissiveIntensity: 0.12,
    map: makeSignDataTexture(192, 576, (ctx, w, h) => {
      ctx.fillStyle = '#c6c7c4';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 96) {
        for (let x = 0; x < w; x += 96) {
          ctx.fillStyle = '#fffdf8';
          ctx.fillRect(x + 1, y + 1, 94, 94);
        }
        if (corner) {
          ctx.fillStyle = '#737979';
          ctx.fillRect(0, y, 56, 96);
          ctx.fillStyle = y % 192 ? '#888f90' : '#959a98';
          ctx.fillRect(1, y + 1, 53, 94);
        }
      }
    }),
  });
  const eastPiers = [], cornerPiers = [];
  const pier = (name, x, z) => {
    box(name + 'Base', granite, x - 0.57, x + 0.57, groundY, baseTop, z - 0.57, z + 0.57);
    const east = x >= podium.maxX;
    if (east) {
      box(name + 'Foot', granite, x - 0.50, x + 0.50, baseTop, floorY, z - 0.50, z + 0.50);
      (x === returnPierX || x === planterBay.x ? cornerPiers : eastPiers).push({
        position: [x, (floorY + y2) / 2, z], scale: [1, y2 - floorY, 1],
      });
    }
    box(name + 'Shaft', granite, x - 0.50, x + 0.50, east ? y2 : baseTop, capitalBottom, z - 0.50, z + 0.50);
    box(name + 'Capital', white, x - 0.59, x + 0.59, capitalBottom, wingBeamY, z - 0.59, z + 0.59);
    addLowerBlock(x - 0.57, x + 0.57, z - 0.57, z + 0.57);
  };
  for (const { name, x0, x1, columns } of sides) {
    columns.forEach((x, i) => pier(`${name}LoggiaPier${i + 1}`, x, columnZ));
    box(`${name}LoggiaBeam`, granite, x0, x1, wingBeamY, y3 - 0.20, minZ - 0.14, beamBackZ);
    box(`${name}LoggiaBeamCap`, white, x0, x1, y3 - 0.20, y3, minZ - 0.20, beamBackZ);
  }
  pier('EastLoggiaReturnPier', returnPierX, returnPierZ);
  // 柱脚落在挑空北廊现有地砖上，向上接至板底，不侵入台阶或主走廊。
  const { postX, postZ, half: postHalf } = planterBay;
  cornerPiers.push({
    position: [postX, (floorY + y2) / 2, postZ], scale: [postHalf * 2, y2 - floorY, postHalf * 2],
  });
  box('EastPlanterPierUpper', granite, postX - postHalf, postX + postHalf, y2, soffitBottom,
    postZ - postHalf, postZ + postHalf);
  addLowerBlock(postX - postHalf, postX + postHalf, postZ - postHalf, postZ + postHalf);
  const pierGeometry = new THREE.BoxGeometry();
  const shadows = { castShadow: true, receiveShadow: true };
  addInstancedBatch(grp, 'Complex_EastLoggiaPiers1F', pierGeometry, pierTile(), eastPiers, shadows);
  addInstancedBatch(grp, 'Complex_ReturnPier1F', pierGeometry, pierTile(true), cornerPiers, shadows);
  box('EastLoggiaReturnBeam', granite, maxX - 1.21, maxX, wingBeamY, y3 - 0.20, beamBackZ, -4.20);
  box('EastLoggiaReturnCap', white, maxX - 1.21, maxX, y3 - 0.20, y3, beamBackZ, -4.20);
  // 三层按台口两侧分板，独立于四层以上的蓝图裁口；东端回梁只占到 Z=-4.20。
  box('WestLoggiaSoffit', white, minX, podium.minX, soffitBottom, y3, beamBackZ, edgeZ);
  box('EastLoggiaSoffit', white, podium.maxX, maxX - 1.21, soffitBottom, y3, beamBackZ, edgeZ);
  box('EastLoggiaInnerSoffit', white, maxX - 1.21, maxX, soffitBottom, y3, -4.20, edgeZ);
  box('CorridorSoffit3F_West', white, minX, podium.minX, soffitBottom, y3, edgeZ, corridor2F.maxZ);
  box('CorridorSoffit3F_Center', white, podium.minX, podium.maxX, soffitBottom, y3,
    podium.backWallZ, corridor2F.maxZ);
  box('CorridorSoffit3F_East', white, podium.maxX, maxX, soffitBottom, y3, edgeZ, corridor2F.maxZ);
  // 走廊与南排三层板都止于 X=12.00，外伸段仅从此处向东续接。
  box('EastAnnexRoof2F', white, maxX, annex.maxX, soffitBottom, y3, annex.minZ, annex.maxZ);
  // 四层主楼板后续从 X=12 接续，梯井内的整层平台由梯间单独收口。
  box('EastAnnexRoof3F', white, maxX, annex.maxX, c.ceiling3FY - c.slabDepth, c.ceiling3FY, annex.minZ, annex.maxZ);

  // 既有倒计时屏背后留 2cm，正面嵌在两道石柱之间。
  box('CountdownMount', granite, -36.42, -29.98, floorY, y2 + 0.62, -6.79, -6.53);
  addLowerBlock(-36.42, -29.98, -6.79, -6.53);

  // 九级踏步用一段截面成形，避免把同宽石板沿着坡向层层叠放。
  const stair = c.eastNorthSteps;
  const run = (stair.innerZ - stair.outerZ) / stair.steps;
  const rise = (floorY - groundY) / stair.steps;
  const profile = new THREE.Shape();
  profile.moveTo(stair.outerZ, groundY);
  profile.lineTo(stair.innerZ, groundY);
  profile.lineTo(stair.innerZ, floorY);
  for (let i = stair.steps; i > 0; i--) {
    const z = stair.outerZ + (i - 1) * run;
    profile.lineTo(z, groundY + i * rise);
    profile.lineTo(z, groundY + (i - 1) * rise);
  }
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: stair.maxX - stair.minX, bevelEnabled: false });
  geometry.rotateY(-Math.PI / 2);
  const eastSteps = new THREE.Mesh(geometry, paving);
  eastSteps.name = 'Complex_EastNorthSteps';
  eastSteps.position.x = stair.maxX;
  eastSteps.castShadow = true;
  eastSteps.receiveShadow = true;
  grp.add(eastSteps);

  const pane = (color, opacity) => {
    const glass = makeMat({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      roughness: 0.84, metalness: 0 });
    glass.userData._isWindowGlass = true;
    glass.forceSinglePass = true;
    return glass;
  };
  const mats = {
    white, granite, flightGeometry: teachingFlightGeometry(c.stairSteps),
    loggiaWhite: makeMat({ color: 0xfffcf4, roughness: 0.87, emissive: 0xffe9cd, emissiveIntensity: 0.14 }),
    // 每面两列十行白瓷砖，灰缝画在柱面贴图内。
    columnTile: makeMat({ roughness: 0.78, map: makeSignDataTexture(128, 640, (ctx, w, h) => {
      ctx.fillStyle = '#d4dadd';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fafbf8';
      for (let x = 0; x < w; x += 64) {
        for (let y = 0; y < h; y += 64) ctx.fillRect(x + 1, y + 1, 62, 62);
      }
    }) }),
    greyLine: makeMat({ color: 0x90999e, roughness: 0.88 }),
    steel: makeMat({ color: 0xc4ced4, roughness: 0.54, metalness: 0.36 }),
    lamp: makeMat({ color: 0xfffef6, emissive: 0xfffaeb, emissiveIntensity: 0.82, roughness: 0.8 }),
    glass: pane(0x81b4a9, 0.44), frosted: pane(0xd5e7e2, 0.89),
    libraryGlass: pane(0x36775d, 0.70),
    frame: makeMat({ color: 0x40645e, roughness: 0.84 }),
    grille: makeMat({ color: 0x246347, roughness: 0.82 }),
    blue: makeMat({ color: 0x163e65, roughness: 0.82 }),
    wood: makeMat({ color: 0xb37a4d, roughness: 0.84 }),
  };
  const blocks = { addBlock1F, addBlock2F, addBlock3F };
  buildComplexRooms(grp, interior1F, interior2F, mats, blocks, gatewaySign);
  buildComplexThirdFloor(grp, interior3F, mats, blocks, gatewaySign);
  buildComplexThirdFloorFurnishings(interior3F, { addBlock3F, gatewaySign });
  buildComplexFirstFloorFurnishings(interior1F, { addBlock1F, gatewaySign, planterBay });
  buildComplexSecondFloorFurnishings(interior2F, { addBlock2F, gatewaySign });
  const stairs = COMPLEX_STAIRS.map(spec => buildComplexStairwell(grp, spec, mats, { ...blocks, interior3F }));
  buildComplexNorthGuards(grp, pierXs, returnPierZ, planterBay, white, addBlock1F);
  finishLoggiaTiles(floorTiles, blocks1F, [...eastPiers, ...cornerPiers]);

  const isBlocked = (x, z, r = 0, y = floorY) => {
    const westLimit = y < 4.5 ? minX : gatewayWestX - 0.05;
    const northLimit = y < 7.8 ? minZ : c.gym3F.minZ - 0.05;
    if (y >= 11.2 || x + r < westLimit || x - r > annex.maxX || z + r < northLimit || z - r > maxZ) return false;
    // 点采样也包含墙面，避免共墙边界被严格不等式判为空隙。
    const reach = r || 1e-7;
    for (const [x0, x1, z0, z1] of y < 4.5 ? blocks1F : y < 7.8 ? blocks2F : blocks3F) {
      if (x + reach > x0 && x - reach < x1 && z + reach > z0 && z - reach < z1) return true;
    }
    return stairs.some(stairwell => stairwell.isBlocked(x, z, r, y));
  };
  // 外墙、梯段和楼板常驻；近景灯具、门牌与后续室内陈设一起按距离显隐。
  const update = player => {
    const visible = !!player && Math.hypot(
      Math.max(gatewayWestX - player.x, 0, player.x - annex.maxX),
      Math.max(minZ - player.z, 0, player.z - maxZ),
    ) <= 55;
    const visible3F = visible || (!!player && Math.hypot(
      Math.max(c.gym3F.minX - player.x, 0, player.x - c.gym3F.maxX), c.gym3F.minZ - player.z,
    ) <= 55);
    if (interior1F.visible === visible && interior2F.visible === visible && interior3F.visible === visible3F) return false;
    interior1F.visible = interior2F.visible = visible;
    interior3F.visible = visible3F;
    return true;
  };
  update(null);
  return { group: grp, interior1F, interior2F, interior3F, ...blocks, update, isBlocked };
}

/**
 * 综合楼西端穿楼厅、二层连廊及各楼屋顶。
 */
function buildComplexGatewayAndUnifiedRoofs(parent, palette, { addCollider, addLowerBlock, gatewayGroundBlocks, tiles, redRoofMat }) {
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
  const slateRoofMat = makeMat({ color: 0x4f5662, roughness: 0.86, metalness: 0.04 });
  const railMat = makeMat({ color: 0xdfe4ea, roughness: 0.45, metalness: 0.4 });

  // --- A. 综合楼西端穿楼大门洞（X: -48.5 .. -39.5，宽 9.0m；Z: -6.8 .. +13.2，深 20.0m） ---
  const g = COMPLEX_GATEWAY_SPEC;
  const { cx: gwCx, northZ, southZ, wallStartZ, ceilingY: soffitY } = g;
  const { minZ: openingNorthZ, maxZ: openingSouthZ } = TEACHING_BRIDGE_ENTRY;
  const upperNorthZ = SANYA_COMPLEX.corridor3F.minZ;
  const gwCz = (upperNorthZ + southZ) / 2;
  const gwD = southZ - upperNorthZ, gwW = g.eastX - g.westX;
  const innerW = g.aisleHalf * 2;
  const galleryNorthZ = SANYA_TEACHING.complexBridge2F.minZ;
  const southPierZ = southZ - 0.04, pierHeadY = TEACHING_BRIDGE_ENTRY.head;
  const pierW = g.eastX - gwCx - g.aisleHalf;
  buildGatewayFloor(grp, palette, railMat, addLowerBlock, openingNorthZ, openingSouthZ, gatewayGroundBlocks, tiles);
  for (const side of [-1, 1]) {
    const x = gwCx + side * (g.aisleHalf + pierW / 2);
    const pierStartZ = side > 0 ? g.eastWallStartZ : wallStartZ;
    // 一层墙脚保持原位；二层西口跨过原南墩北端，门洞上方由檐梁封顶。
    landmarkBox(grp, graniteMat, x, (baseY + 4.96) / 2, (pierStartZ + southPierZ) / 2,
      pierW, 4.96 - baseY, southPierZ - pierStartZ, true).name = 'Gateway_SouthPier';
    // 二层墙脚到面砖下，东侧给红柱留槽。
    const column = SANYA_COMPLEX.gatewayColumn;
    const columnTop = 4.55;
    const pierBase = (x0, x1, z0, z1, y0, y1) => {
      landmarkBox(grp, graniteMat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
        x1 - x0, y1 - y0, z1 - z0, true).name = 'Gateway_NorthPierBase';
    };
    const left = x - pierW / 2, right = x + pierW / 2;
    // 南墩按原边界只挡首层，二层教室的门洞、隔墙均由综合楼登记。
    gatewayGroundBlocks.push([left, right, pierStartZ, side > 0 ? southPierZ : southZ]);
    if (side > 0) {
      // 东侧仅在柱头范围让槽，门厅吊顶及二层门槛保持连续。
      outsideOpening(left, right, galleryNorthZ, pierStartZ, column,
        (a, b, c, d) => pierBase(a, b, c, d, soffitY, columnTop));
      pierBase(left, right, galleryNorthZ, pierStartZ, columnTop, 4.96);
    } else {
      pierBase(left, right, galleryNorthZ, wallStartZ, soffitY, 4.96);
    }
    const px = gwCx + side * 4.16;
    const topY = g.hallY + g.sideRise;
    const beamBottomY = SANYA_COMPLEX.floorYs[2] - 1.00;
    landmarkBox(grp, whiteMat, px, (topY + beamBottomY) / 2, -6.60, 0.40, beamBottomY - topY, 0.40, true);
    addLowerBlock(px - 0.20, px + 0.20, northZ, g.sideStartZ);
    if (side > 0) {
      const { minX, maxX, minZ, maxZ } = column;
      const columnBaseY = topY + 0.002;
      landmarkBox(grp, redPillarMat, (minX + maxX) / 2, (columnBaseY + columnTop) / 2, (minZ + maxZ) / 2,
        maxX - minX, columnTop - columnBaseY, maxZ - minZ, true).name = 'Gateway_EastRedColumn';
      gatewayGroundBlocks.push([minX, maxX, minZ, maxZ]);
    }
  }
  // 一层吊顶仍贴 Y=4.35；结构板顶 Y=4.96，面砖底另留 5mm。
  landmarkBox(grp, whiteMat, gwCx, soffitY + 0.305, (galleryNorthZ + southZ) / 2,
    innerW, 0.61, southZ - galleryNorthZ, true).name = 'ComplexGateway_Level2_Slab';

  // 内檐退到防坠网后方，门洞净高 2.30m；北面挑空直至三层白板底。
  const innerEaveZ = galleryNorthZ + 0.14, eaveEndZ = southZ + 0.12;
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(9.11, 0.40, eaveEndZ - innerEaveZ), graniteMat);
  topCornice.position.set(gwCx - 0.055, pierHeadY + 0.20, (innerEaveZ + eaveEndZ) / 2);
  topCornice.castShadow = true;
  grp.add(topCornice);

  buildGatewayPorches(grp, palette);
  buildGatewayDisplays(grp, palette, redPillarMat, addCollider);
  buildGatewayCeiling(grp, palette);
  buildGatewayBins(grp, palette, railMat, addCollider);

  // 内檐以上按门厅全宽补至三层板顶，北接挑廊底板，东接主楼，不再留两道 4cm 窄缝。
  const [,, floor3Y, floor4Y] = SANYA_TEACHING.floorYs;
  const corniceTop = pierHeadY + 0.40;
  landmarkBox(grp, whiteMat, gwCx, (corniceTop + floor3Y) / 2, (innerEaveZ + southZ) / 2,
    gwW, floor3Y - corniceTop, southZ - innerEaveZ, true).name = 'Gateway_Floor3F';
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(gwW, 19.70 - floor4Y, gwD), whiteMat);
  upperBody.name = 'Gateway_UpperBody';
  upperBody.position.set(gwCx, (floor4Y + 19.70) / 2, gwCz);
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  grp.add(upperBody);
  const gwParapet = new THREE.Mesh(new THREE.BoxGeometry(gwW, 0.72, gwD + 0.04), whiteMat);
  gwParapet.position.set(gwCx, 19.70 + 0.36, gwCz);
  grp.add(gwParapet);

  // 四至六层与楼梯平台对齐；最上层窗头收在 19.70m 女儿墙下方。
  for (const fy of SANYA_TEACHING.floorYs.slice(3)) {
    const windowH = Math.min(1.72, 19.70 - fy - 0.46);
    const sill = windowH < 1.72 ? 0.36 : 0.86;
    for (const side of [-1, 1]) {
      const zFace = gwCz + side * (gwD * 0.5);
      // 南挑板西端避开教学楼南突翼东墙，其余三边与门厅主体对齐。
      const slabWest = side > 0 ? -48.24 : g.westX;
      landmarkBox(grp, whiteMat, (slabWest + g.eastX) / 2, fy + 0.11, zFace + side * 0.25,
        g.eastX - slabWest, 0.22, 0.50);
      landmarkBox(grp, whiteMat, gwCx, fy + 0.66, zFace + side * 0.42, 8.4, 0.88, 0.10);
      for (const wx of [-46.4, -44.0, -41.6]) {
        landmarkBox(grp, palette.glassMatte, wx, fy + sill + windowH / 2, zFace + side * 0.06, 1.75, windowH, 0.12);
      }
    }
  }
  // 南口保留原牌，北口使用退台边梁上的立体金字。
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
    addNoticeFace(grp, m, gwCx, 4.68, zPos + Math.cos(rotY) * 0.08, 4.32, 0.58, rotY);
  };
  // 北口朝操场（-Z）
  makeComplexSign(13.30, 0);       // 南口朝小门/篮球场（+Z）

  // --- B. 西侧教学楼两翼接缝 ---
  const seamJoints = [
    // 北翼与东翼连接带 (z = -27.85, x = -69.4..-48.6)
    { x: -59.0, z: -27.85, w: 20.6, d: 0.68, y0: 13.00, h: 7.42 },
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
  // 教学楼南檐与综合楼檐板顶面同高。仅在 Z≥7.05 的交接段扣掉 5cm，外露西缘仍为 -49.19。
  const southTrim = { minX: -69.50, maxX: -49.14, minZ: 7.05, maxZ: 17.35 };
  const midTrim = { minX: -69.30, maxX: -48.30, minZ: -27.30, maxZ: 6.10 };
  // 1) 综合楼主楼（横跨穿楼大门洞与主楼，一整块大气四坡红瓦顶 + 宽出挑白檐，图 10/12！）
  addSmoothHipRoof(grp, {
    cx: -18.25, cz: 5.5, w: 60.0, d: 15.0,
    baseY: mainRoofBaseY, ridgeH: 2.55, overhang: 1.05, trimH: 0.30, trimWestInset: 0.11,
    trimCutout: southTrim, trimNorthCutout: midTrim,
    roofMat: redRoofMat, trimMat: whiteMat,
  });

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
  // 上层檐板东缘 X=-48.78，距综合楼瓦面西缘 X=-48.7225 留 5.75cm。
  landmarkBox(grp, whiteMat, (southTrim.minX + southTrim.maxX) / 2, 20.725, (southTrim.minZ + southTrim.maxZ) / 2,
    southTrim.maxX - southTrim.minX, 0.11, southTrim.maxZ - southTrim.minZ, true);
  addSmoothHipRoof(grp, {
    cx: -59.14, cz: 12.2, w: 20.16, d: 9.74,
    baseY: 20.78, ridgeH: 1.95, overhang: 0.28, trimH: 0.18,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  // 中庭东翼平屋面宽白檐
  landmarkBox(grp, whiteMat, (midTrim.minX + midTrim.maxX) / 2, mainRoofBaseY + 0.14,
    (midTrim.minZ + midTrim.maxZ) / 2, midTrim.maxX - midTrim.minX, 0.28, midTrim.maxZ - midTrim.minZ);

  // 3) 宿舍楼东西两座塔楼四坡红瓦顶 + 顶檐（图 13 左上角可见红瓦顶！）
  const dormRoofBaseY = 20.18;
  addSmoothHipRoof(dormRoofGroup, {
    cx: -41.8, cz: 39.5, w: 10.8, d: 13.8,
    baseY: dormRoofBaseY, ridgeH: 2.15, overhang: 0.80, trimH: 0.26,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  addSmoothHipRoof(dormRoofGroup, {
    cx: 2.8, cz: 39.5, w: 10.8, d: 13.8,
    baseY: dormRoofBaseY, ridgeH: 2.15, overhang: 0.80, trimH: 0.26,
    roofMat: redRoofMat, trimMat: whiteMat,
  });
  const dormCenterEave = new THREE.Mesh(new THREE.BoxGeometry(33.4, 0.26, 15.2), whiteMat);
  dormCenterEave.position.set(-19.5, dormRoofBaseY + 0.13, 39.5);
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
  const balconyXs = [-33.0, -25.2, -13.8, -6.0];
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

// 门楣圆徽与背墙校徽共用路径。画布向下为正，下弧从左向右递减角度，字头朝圆心。
function drawSanya4Emblem(ctx, cx, cy, r) {
  const blue = '#0083ce';
  const red = '#d8251e';
  ctx.save();
  ctx.translate(cx, cy);
  const circle = (x, y, radius) => {
    ctx.beginPath();
    ctx.arc(x * r, y * r, radius * r, 0, Math.PI * 2);
  };
  circle(0, 0, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = blue;
  for (const [radius, width] of [[0.975, 0.032], [0.715, 0.024]]) {
    circle(0, 0, radius);
    ctx.lineWidth = width * r;
    ctx.stroke();
  }
  for (const x of [-0.845, 0.845]) {
    circle(x, 0, 0.025);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arcText = (text, radius, from, to) => {
    const tangent = Math.sign(to - from) * Math.PI / 2;
    for (let i = 0; i < text.length; i++) {
      const a = (from + (to - from) * i / (text.length - 1)) * Math.PI / 180;
      ctx.save();
      ctx.translate(Math.cos(a) * radius * r, Math.sin(a) * radius * r);
      ctx.rotate(a + tangent);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
  };
  ctx.font = `bold ${0.184 * r}px "FangSong", "STFangsong", "KaiTi", "Microsoft YaHei", serif`;
  arcText('三亚市第四中学', 0.845, -150, -30);
  ctx.font = `bold ${0.135 * r}px "Times New Roman", serif`;
  arcText('SANYA NO.4 MIDDLE SCHOOL', 0.845, 166, 14);
  ctx.font = `bold ${0.144 * r}px "Times New Roman", serif`;
  arcText('1962', 0.608, 109, 71);

  // 以半径为单位画红帆，内三角和下方回环用奇偶填充留白。
  ctx.scale(r, r);
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-0.46, -0.02);
  ctx.lineTo(0.21, -0.52);
  ctx.lineTo(0.13, -0.02);
  ctx.closePath();
  ctx.moveTo(-0.212, -0.10);
  ctx.lineTo(0.086, -0.326);
  ctx.lineTo(0.049, -0.10);
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.beginPath();
  ctx.moveTo(0.118, -0.10);
  ctx.lineTo(0.38, -0.10);
  ctx.lineTo(0.308, -0.02);
  ctx.lineTo(0.13, -0.02);
  ctx.lineTo(0.078, 0.30);
  ctx.lineTo(0.03, 0.30);
  ctx.lineTo(-0.016, 0.30);
  ctx.lineTo(0.049, -0.10);
  ctx.fill();

  // 「中」的上横与帆底之间留缝，右上角斜切，左右两端圆转收口。
  ctx.beginPath();
  ctx.moveTo(-0.32, 0.04);
  ctx.bezierCurveTo(-0.39, 0.19, -0.28, 0.246, -0.14, 0.246);
  ctx.lineTo(0.265, 0.246);
  ctx.quadraticCurveTo(0.405, 0.246, 0.44, 0.14);
  ctx.quadraticCurveTo(0.458, 0.07, 0.39, 0.035);
  ctx.lineTo(0.31, 0.106);
  ctx.quadraticCurveTo(0.353, 0.161, 0.25, 0.166);
  ctx.lineTo(-0.14, 0.166);
  ctx.quadraticCurveTo(-0.239, 0.166, -0.225, 0.106);
  ctx.lineTo(0.253, 0.106);
  ctx.lineTo(0.323, 0.04);
  ctx.closePath();
  ctx.fill();

  // 双层翻页线从中缝向外展开，下方收成梯形书托。
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.024;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(0, 0.44);
    ctx.bezierCurveTo(side * 0.13, 0.31, side * 0.29, 0.40, side * 0.465, 0.274);
    ctx.lineTo(side * 0.432, 0.35);
    ctx.bezierCurveTo(side * 0.32, 0.422, side * 0.15, 0.384, 0, 0.466);
  }
  ctx.moveTo(-0.445, 0.398);
  ctx.lineTo(-0.389, 0.478);
  ctx.lineTo(0.389, 0.478);
  ctx.lineTo(0.445, 0.398);
  ctx.stroke();
  ctx.restore();
}

function addFlagPoles(grp, { cx, cz, deckY }, addCollider) {
  const steel = makeMat({ color: 0xe2e7ec, roughness: 0.34, metalness: 0.56 });
  const flange = new THREE.CylinderGeometry(0.085, 0.14, 0.24, 16);
  for (const dx of [-1.25, 0, 1.25]) {
    const height = dx === 0 ? 12.8 : 10.6;
    const fx = cx + dx;
    const foot = new THREE.Mesh(flange, steel);
    foot.position.set(fx, deckY + 0.12, cz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.078, height, 12), steel);
    pole.position.set(fx, deckY + height * 0.5, cz);
    pole.castShadow = true;
    grp.add(foot, pole);
    addCollider?.(fx - 0.14, fx + 0.14, cz - 0.14, cz + 0.14);
    if (dx !== 0) continue;

    // 按 30 × 20 网格排布五星，小星各有一角指向大星中心。
    const map = makeSignDataTexture(768, 512, (ctx, w, h) => {
      ctx.scale(w / 30, h / 20);
      ctx.fillStyle = '#de2910';
      ctx.fillRect(0, 0, 30, 20);
      ctx.fillStyle = '#ffde00';
      for (const [x, y, radius] of [[5, 5, 3], [10, 2, 1], [12, 4, 1], [12, 7, 1], [10, 9, 1]]) {
        const angle = radius === 3 ? -Math.PI / 2 : Math.atan2(5 - y, 5 - x);
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = angle + i * Math.PI * 4 / 5;
          ctx.lineTo(x + radius * Math.cos(a), y + radius * Math.sin(a));
        }
        ctx.fill();
      }
    });
    const cloth = new THREE.PlaneGeometry(1.95, 1.30, 32, 6);
    const { position, uv } = cloth.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i);
      const wave = Math.sin(10 * u + uv.getY(i) * 0.85);
      position.setZ(i, 0.16 * u * wave);
      position.setY(i, position.getY(i) + u * (0.055 * wave - 0.10));
    }
    cloth.computeVertexNormals();
    const flag = new THREE.Mesh(cloth, makeMat({ map, roughness: 0.85, side: THREE.DoubleSide }));
    flag.rotation.y = Math.PI;
    flag.position.set(fx - 0.975, deckY + height - 0.82, cz);
    grp.add(flag);
  }
}

function buildMarbleFlagstand(grp, palette, spec, addCollider) {
  const { cx, cz, baseY, deckH, deckY, halfW, halfD, steps, stepRun, stairHalfWidth } = spec;
  const arch = createArchKitBuilder(grp, { name: 'Arch_Flagstand', originX: cx, originZ: cz, palette });
  const marble = palette.stoneWhite;
  const carpet = makeMat({ color: 0xd8251e, roughness: 0.93 });
  const rise = deckH / steps;
  const run = stepRun / steps;
  const pile = 0.012;
  const rail = 0.18;
  const balls = [];
  arch.addBox(0, baseY + deckH / 2, 0, halfW * 2, deckH, halfD * 2, marble);

  // 柱头、压顶与圆球都收在栏板厚度内，避免挤占梯口或伸出梯脚。
  function post(x, z, bottom, top) {
    const height = top - bottom - 0.16;
    arch.addBox(x, bottom + height / 2, z, rail, height, rail, marble);
    arch.addBox(x, top - 0.135, z, rail, 0.05, rail, marble);
    balls.push({ position: [cx + x, top - 0.06, cz + z] });
  }

  // 同一剖面沿四个方向铺设。纵向从台心向外量，横向正负分别对应楼梯两侧。
  for (const alongX of [true, false]) {
    const edge = alongX ? halfW : halfD;
    const span = alongX ? halfD : halfW;
    for (const side of [-1, 1]) {
      const box = (out, across, y, length, width, height, mat = marble) => {
        if (alongX) arch.addBox(side * out, y, across, length, height, width, mat);
        else arch.addBox(across, y, side * out, width, height, length, mat);
      };
      for (let i = 0; i < steps; i++) {
        const outer = edge + stepRun - i * run;
        const middle = outer - run / 2;
        const height = (i + 1) * rise;
        const top = baseY + height;
        const width = 2 * stairHalfWidth;
        // 石材退让毯厚，踏面和立面分别收口，完成面不超出梯段外缘和台面。
        box(middle - pile / 2, 0, baseY + (height - pile) / 2, run - pile, width, height - pile);
        box(middle, 0, top - pile / 2, run, width, pile, carpet);
        box(outer - pile / 2, 0, top - (rise + pile) / 2, pile, width, rise - pile, carpet);
        for (const sign of [-1, 1]) {
          const across = sign * (stairHalfWidth + rail / 2);
          const length = i === 0 ? run - rail : run;
          const wallH = height + 0.42;
          box(outer - run + length / 2, across, baseY + wallH / 2, length, rail, wallH);
          if (i === 0) {
            const toe = side * (outer - rail / 2);
            post(alongX ? toe : across, alongX ? across : toe, baseY, top + 0.60);
          }
        }
      }

      // 每条边的两段镂空栏板与相邻边共用转角柱。碰撞只沿 L 形石栏，不横跨台阶。
      for (const sign of [-1, 1]) {
        const out = side * (edge - rail / 2);
        const entry = sign * (stairHalfWidth + rail / 2);
        post(alongX ? out : entry, alongX ? entry : out, deckY, deckY + 0.76);
        if (alongX) post(out, sign * (span - rail / 2), deckY, deckY + 0.76);
        const length = span - stairHalfWidth - 2 * rail;
        const center = sign * (span + stairHalfWidth) / 2;
        box(edge - rail / 2, center, deckY + 0.06, 0.14, length, 0.12);
        box(edge - rail / 2, center, deckY + 0.55, 0.16, length, 0.10);
        const count = Math.ceil(length / 0.22);
        for (let j = 0; j < count; j++) {
          const offset = ((j + 0.5) / count - 0.5) * length;
          box(edge - rail / 2, center + offset, deckY + 0.31, 0.09, 0.072, 0.38);
        }
        const lo = sign < 0 ? -span : stairHalfWidth;
        const hi = sign < 0 ? -stairHalfWidth : span;
        if (alongX) addCollider?.(cx + out - rail / 2, cx + out + rail / 2, cz + lo, cz + hi);
        else addCollider?.(cx + lo, cx + hi, cz + out - rail / 2, cz + out + rail / 2);
      }
    }
  }
  arch.flush();
  addInstancedBatch(grp, 'Flagstand_StoneFinials', new THREE.SphereGeometry(0.06, 12, 8), marble, balls);
  addFlagPoles(grp, spec, addCollider);
}

/**
 * 2) 操场主席台（横条 LED 屏 + 红框校名壁 + 12 盆圆盆绿植）+ 白色石护栏升旗台 + 东侧蓝白器材板房 + 内嵌大 LED 屏
 */
function buildGrandPodiumAndFlags(parent, palette, { addCollider, addLowerBlock, addBlock3F, redRoofMat }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_GrandPodiumAndFlags';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const { podium, flagstand } = PODIUM_AND_FLAG_SPEC;
  const { cx, cz, baseY, deckY, halfW, halfD, steps, stepRun, stepMinZ, stepMaxZ } = podium;
  const { minZ: stageNorthZ, backWallFrontZ, backWallZ } = podium;
  const localZ = worldZ => worldZ - cz;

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
  const [,, thirdY, fourthY, fifthY, terraceY] = SANYA_COMPLEX.floorYs;
  const beamY = thirdY - 1.00;
  const beamTopY = thirdY + 0.10;
  const noShadow = { castShadow: false };
  // X、Z 都是相对台心的局部坐标。用边界写梁、窗洞和各层接口，避免叠面。
  const addBounds = (builder, mat, x0, x1, y0, y1, z0, z1, opts) => {
    builder.addBox((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
      x1 - x0, y1 - y0, z1 - z0, mat, opts);
  };
  const stageBox = (mat, ...bounds) => addBounds(arch, mat, ...bounds);
  const lampWhite = makeMat({ color: 0xfff8eb, roughness: 0.83, emissive: 0xffecce, emissiveIntensity: 0.76 });
  const stripRed = makeMat({ color: 0xe3664f, roughness: 0.79, emissive: 0xff3c21, emissiveIntensity: 1.05 });
  const ceilingLight = (builder, x, z, top, width, depth) => {
    builder.addBox(x, top - 0.032, z, width, 0.064, depth, whiteWallMat, noShadow);
    builder.addBox(x, top - 0.078, z, width - 0.06, 0.028, depth - 0.06, lampWhite, noShadow);
  };

  // 前缘嵌入台体，四块台基只共享端面；背墙基座补到 Z=-0.15。
  stageBox(stageRedMat, -halfW, halfW, baseY, deckY - 0.18, -halfD, halfD);
  stageBox(stageRedMat, -halfW, halfW, deckY - 0.18, deckY, localZ(stageNorthZ + 0.18), halfD);
  stageBox(graniteMat, -halfW, halfW, deckY - 0.18, deckY, -halfD, localZ(stageNorthZ + 0.18));
  stageBox(graniteMat, -halfW, halfW, baseY, deckY, halfD, localZ(backWallZ));
  // 操场五级梯完全限制在 -8.95～-7.25，单段挤出，不向柱脚与倒计时屏延伸。
  for (const side of [-1, 1]) {
    const west = side < 0;
    const mesh = new THREE.Mesh(createPodiumStepGeometry(stepRun, steps, baseY, deckY,
      stepMaxZ - stepMinZ), palette.stoneMidGray);
    mesh.name = `Podium_OutdoorSteps_${west ? 'West' : 'East'}`;
    mesh.position.set(west ? podium.minX - stepRun : podium.maxX + stepRun, 0,
      west ? stepMinZ : stepMaxZ);
    mesh.rotation.y = west ? 0 : Math.PI;
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
  }
  addCollider?.(podium.minX, podium.maxX, stageNorthZ - 0.02, stageNorthZ + 0.02);

  // 四柱以 6.20m 总高承托大梁，底座、1.12m 柱身与柱帽各自止于接缝。
  for (const colX of [-7.4, -4.8, 4.8, 7.4]) {
    stageBox(graniteMat, colX - 0.63, colX + 0.63, deckY, deckY + 0.46, localZ(-8.80), localZ(-7.54));
    stageBox(graniteMat, colX - 0.56, colX + 0.56, deckY + 0.46, beamY - 0.36, localZ(-8.73), localZ(-7.61));
    stageBox(whiteWallMat, colX - 0.65, colX + 0.65, beamY - 0.36, beamY, localZ(-8.82), localZ(-7.52));
    addLowerBlock(cx + colX - 0.63, cx + colX + 0.63, -8.80, -7.54);
  }
  stageBox(graniteMat, -9.60, 9.60, beamY, beamTopY, localZ(-9.12), localZ(-8.56));

  // 舞台顶下埋灯，十字格栅的长梁与短梁按净空相接。
  const crossRibs = [-8.20, -6.80, -5.40, -4.00, -2.60, -0.75].map(localZ);
  const indoor = SANYA_COMPLEX.podiumIndoorSteps;
  const ribHalfW = halfW - indoor.stepRun;
  stageBox(whiteWallMat, -ribHalfW, ribHalfW, beamY + 0.26, beamY + 0.48, localZ(-8.45), localZ(backWallFrontZ));
  for (let i = 0; i < crossRibs.length; i++) {
    const z = crossRibs[i];
    stageBox(whiteWallMat, -ribHalfW, ribHalfW, beamY, beamY + 0.26, z - 0.10, z + 0.10);
    if (i === 0) continue;
    const previous = crossRibs[i - 1];
    for (const x of [-5.95, -2.00, 2.00, 5.95]) {
      stageBox(whiteWallMat, x - 0.075, x + 0.075, beamY + 0.06, beamY + 0.26, previous + 0.10, z - 0.10);
    }
    if (i < crossRibs.length - 1) {
      for (const x of [-4.1, 0, 4.1]) ceilingLight(arch, x, (previous + z) / 2, beamY + 0.26, 0.40, 0.32);
    }
  }

  // 两层实体背墙满宽封至三楼板底，南面直接作为两层窄走廊的北墙。
  const stageWallTop = thirdY - SANYA_COMPLEX.slabDepth;
  stageBox(whiteWallMat, -halfW, halfW, deckY, stageWallTop, localZ(backWallFrontZ), localZ(backWallZ));
  // 走廊板从健身房南缘接到舞台背墙，不跟随上部蓝图的裁口移动。
  const gym = SANYA_COMPLEX.gym3F;
  stageBox(whiteWallMat, -halfW, halfW, stageWallTop, thirdY, localZ(gym.maxZ), localZ(backWallZ));
  const frameBack = localZ(backWallFrontZ - 0.03);
  const frameFront = frameBack - 0.26;
  for (const x of [-6.06, 6.06]) {
    stageBox(crimsonFrameMat, x - 0.55, x + 0.55, deckY, beamY - 0.74, frameFront, frameBack);
  }
  stageBox(crimsonFrameMat, -6.61, 6.61, beamY - 0.74, beamY, frameFront, frameBack);

  // 两侧柱内各挂两个黑色音箱与暖红灯条，低护栏留在台面前沿内侧。
  const speakerMat = makeMat({ color: 0x14171b, roughness: 0.84 });
  const grilleMat = makeMat({ color: 0x343a41, roughness: 0.9 });
  const railMetal = makeMat({ color: 0x838e9a, roughness: 0.73, metalness: 0.32 });
  for (const side of [-1, 1]) {
    // 门楣下嵌暖红灯条，双联音箱用短支架挂在南侧壁柱外，避开二层退台梁。
    const entryHeadY = 5.60;
    arch.addBox(side * (halfW - indoor.stepRun / 2), entryHeadY - 0.03,
      localZ((indoor.stepMinZ + indoor.stepMaxZ) / 2), 0.14, 0.06,
      indoor.stepMaxZ - indoor.stepMinZ - 0.16, stripRed, noShadow);
    const speakerX = side * (halfW + 0.30);
    const speakerZ = localZ(indoor.stepMaxZ + 0.34);
    for (const y of [entryHeadY - 0.37, entryHeadY - 1.27]) {
      arch.addBox(side * (halfW + 0.03), y, speakerZ, 0.06, 0.12, 0.16, darkMetalMat);
      arch.addBox(speakerX, y, speakerZ, 0.48, 0.74, 0.54, speakerMat);
      arch.addBox(speakerX, y, speakerZ - 0.31, 0.39, 0.63, 0.04, grilleMat, noShadow);
      for (const dy of [-0.14, 0.14]) arch.addBox(speakerX, y + dy, speakerZ - 0.378, 0.32, 0.035, 0.056, speakerMat, noShadow);
    }
    const ledPosX = side * 6.94;
    stageBox(darkMetalMat, ledPosX - 0.065, ledPosX + 0.065, deckY + 0.54, beamY - 0.43,
      localZ(-8.82), localZ(-8.73));
    stageBox(stripRed, ledPosX - 0.035, ledPosX + 0.035, deckY + 0.59, beamY - 0.48,
      localZ(-8.874), localZ(-8.844), noShadow);
    const glow = new THREE.PointLight(0xff6047, 3, 10, 2);
    glow.name = `Podium_WarmSideLight_${side < 0 ? 'West' : 'East'}`;
    glow.position.set(cx + side * 7.6, 3.8, -4.3);
    grp.add(glow);
    const railX = side * 6.16;
    arch.addBox(railX, deckY + 0.75, localZ(-8.90), 1.20, 0.05, 0.06, railMetal);
    for (const dx of [-0.55, -0.27, 0, 0.27, 0.55]) {
      arch.addBox(railX + dx, deckY + 0.3625, localZ(-8.90), 0.034, 0.725, 0.046, railMetal);
    }
    addCollider?.(cx + railX - 0.60, cx + railX + 0.60, -8.93, -8.87);
  }

  // LED 正面与外壳留缝，以纹理偏移滚动，不重绘画布。
  const stripTex = makeSignDataTexture(1720, 100, (ctx, w, h) => {
    ctx.fillStyle = '#181a20';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff3b30';
    ctx.font = '700 64px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('三亚市第四中学 · 厚德博学 求实创新', w * 0.5, h * 0.52, w - 56);
  });
  stripTex.wrapS = THREE.RepeatWrapping;
  const stripMat = makeMat({ map: stripTex, emissiveMap: stripTex, emissive: 0xffffff, emissiveIntensity: 0.70, roughness: 0.74 });
  const stripY = beamY - 0.53;
  const stripZ = localZ(-9.20);
  arch.addBox(0, stripY, stripZ, 14.60, 0.90, 0.16, darkMetalMat);
  for (const dx of [-5.8, 5.8]) {
    stageBox(darkMetalMat, dx - 0.065, dx + 0.065, stripY + 0.45, beamY, localZ(-9.12), localZ(-8.84));
  }
  addNoticeFace(grp, stripMat, cx, stripY, cz + stripZ - 0.105, 14.48, 0.84, Math.PI);
  const stripFace = grp.children.at(-1);
  stripFace.name = 'Podium_RollingLED';
  stripFace.onBeforeRender = () => { stripTex.offset.x = (performance.now() % 22000) / 22000; };

  // 27:11 画布等比贴在 10.8m × 4.4m 校名板上，圆徽保持正圆。
  const boardTex = makeSignDataTexture(1080, 440, (ctx, w, h) => {
    ctx.fillStyle = '#faf8f1';
    ctx.fillRect(0, 0, w, h);
    drawSanya4Emblem(ctx, w * 0.5, 102, 70);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#991f20';
    ctx.font = '800 96px "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.fillText('三亚市第四中学', w * 0.5, 230);
    ctx.font = 'bold 38px "Times New Roman", serif';
    ctx.fillText('SANYA NO.4 MIDDLE SCHOOL', w * 0.5, 302);
    ctx.fillStyle = '#c02522';
    ctx.font = '700 58px "KaiTi", "Microsoft YaHei", "Noto Sans SC", serif';
    ctx.fillText('德育  铸魂  圆梦', w * 0.5, 375);
  });
  const boardY = (deckY + beamY) / 2;
  const boardZ = localZ(backWallFrontZ - 0.11);
  arch.addBox(0, boardY, boardZ, 10.8, 4.4, 0.16, makeMat({ color: 0xfaf8f1, roughness: 0.92 }));
  addNoticeFace(grp, makeMat({ map: boardTex, roughness: 0.92 }), cx, boardY,
    cz + boardZ - 0.105, 10.8 * 0.995, 4.4 * 0.995, Math.PI);

  const badgeY = thirdY + 0.20;
  const badgeZ = localZ(-9.25);
  stageBox(whiteWallMat, -0.45, 0.45, beamTopY, thirdY + 0.84, localZ(-9.12), localZ(-8.56));
  const badgeTex = makeSignDataTexture(512, 512, (ctx, w, h) => {
    drawSanya4Emblem(ctx, w * 0.5, h * 0.5, w * 0.5);
  });
  const badgeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.945, 0.945, 0.055, 64), whiteWallMat);
  badgeBase.rotation.x = Math.PI * 0.5;
  badgeBase.position.set(cx, badgeY, cz + badgeZ + 0.0525);
  const badgeMesh = new THREE.Mesh(new THREE.CircleGeometry(0.92, 64), makeMat({ map: badgeTex, roughness: 0.85 }));
  badgeMesh.position.set(cx, badgeY, cz + badgeZ);
  badgeMesh.rotation.y = Math.PI;
  grp.add(badgeBase, badgeMesh);
  arch.flush();

  // 三至五层只替换主席台上方的中央北立面，回墙止于蓝图裁边前 2cm。
  const upper = createArchKitBuilder(grp, { name: 'Arch_ComplexNorthUpper', originX: cx, originZ: cz, palette });
  const upperBox = (mat, ...bounds) => addBounds(upper, mat, ...bounds);
  const shellHalfW = 9.68;
  const rearZ = localZ(COMPLEX_NORTH_OPENING.maxZ - 0.02);
  const thirdFrontZ = localZ(gym.minZ);
  const fourthFrontZ = localZ(-3.60);
  const wingBeamZ = SANYA_COMPLEX.northLoggia.minZ - 0.20 - cz;
  // 北窗下挑出两端边柱的宽度；进入翼梁后只占台口净宽，与两侧露台端接。
  upperBox(whiteWallMat, -shellHalfW, shellHalfW, stageWallTop, thirdY, thirdFrontZ, wingBeamZ);
  upperBox(whiteWallMat, -halfW, halfW, stageWallTop, thirdY, wingBeamZ, localZ(gym.maxZ));

  const shadowMat = makeMat({ color: 0x363e47, roughness: 0.96 });
  const matteGlass = (color, opacity) => {
    const m = makeMat({ color, roughness: 0.88, metalness: 0, transparent: true, opacity, depthWrite: false });
    m.userData._isWindowGlass = true;
    return m;
  };
  const thirdGlass = matteGlass(0x4b5964, 0.44);
  const upperGlass = matteGlass(0x728b82, 0.89);

  // 先绕窗洞砌墙，再分别装框、分格玻璃、后背衬。玻璃背面至背衬的净距为 18cm。
  const wallDepth = 0.34;
  const glazedBand = (halfWidth, base, top, front, centerY, height, openings, glass, withBacking = true) => {
    const sill = centerY - height / 2;
    const head = centerY + height / 2;
    const frame = 0.075;
    const glassBackZ = front + 0.196;
    const wall = (x0, x1, y0, y1) => upperBox(whiteWallMat, x0, x1, y0, y1, front, front + wallDepth);
    const trim = (x0, x1, y0, y1) => upperBox(darkMetalMat, x0, x1, y0, y1, front + 0.04, front + 0.12, noShadow);
    wall(-halfWidth, halfWidth, base, sill);
    wall(-halfWidth, halfWidth, head, top);
    let previous = -halfWidth;
    for (const [left, right, panes] of openings) {
      wall(previous, left, sill, head);
      previous = right;
      trim(left, right, sill, sill + frame);
      trim(left, right, head - frame, head);
      trim(left, left + frame, sill + frame, head - frame);
      trim(right - frame, right, sill + frame, head - frame);
      const pitch = (right - left - frame * 2) / panes;
      for (let i = 0; i < panes; i++) {
        const x = left + frame + pitch * i;
        if (i > 0) trim(x - frame / 2, x + frame / 2, sill + frame, head - frame);
        upperBox(glass, x + 0.02 + (i ? frame / 2 : 0), x + pitch - 0.02 - (i < panes - 1 ? frame / 2 : 0),
          sill + frame + 0.02, head - frame - 0.02, front + 0.146, glassBackZ, noShadow);
      }
      if (withBacking) {
        upperBox(shadowMat, left + 0.025, right - 0.025, sill + 0.025, head - 0.025,
          glassBackZ + 0.18, glassBackZ + 0.25, noShadow);
      }
    }
    wall(previous, halfWidth, sill, head);
  };
  const returns = (base, top, front) => {
    upperBox(whiteWallMat, -shellHalfW, -shellHalfW + 0.24, base, top, front, rearZ);
    upperBox(whiteWallMat, shellHalfW - 0.24, shellHalfW, base, top, front, rearZ);
  };
  const canopyBottom = fourthY - 0.28;
  const canopyTop = fourthY + 0.04;
  // 北窗两端的边柱与窗间墙一次分段成形；深框侧窗从 Z=-8.16 往南另建。
  glazedBand(shellHalfW, thirdY, canopyBottom, thirdFrontZ, thirdY + 1.87, 1.36,
    [[-7.5, -2.9, 4], [-2.4, 2.4, 5], [2.9, 7.5, 4]], thirdGlass, false);
  addBlock3F(cx - shellHalfW, cx + shellHalfW, gym.minZ, gym.minZ + wallDepth);
  // 挑板前段比楼体外放，后段收窄以避开保留的两翼蓝图。
  upperBox(whiteWallMat, -10.10, 10.10, canopyBottom, canopyTop, localZ(-9.80), wingBeamZ);
  upperBox(whiteWallMat, -shellHalfW, shellHalfW, canopyBottom, canopyTop, wingBeamZ, rearZ);
  for (const x of [-9.18, 9.18]) {
    upper.addBox(x, canopyBottom - 0.115, localZ(-9.35), 0.42, 0.23, 0.40, whiteWallMat, noShadow);
    upper.addBox(x, canopyBottom - 0.130, localZ(-9.576), 0.32, 0.18, 0.052, lampWhite, noShadow);
  }

  // 健身房砖红坡顶从北檐升至四层壁柱前，底部由白挑板封闭，不另铺重面。
  const eaveFront = localZ(-9.80), eaveRear = fourthFrontZ - 0.02;
  const eave = new THREE.BufferGeometry();
  const w = shellHalfW - 0.02, ridge = w - 0.58, low = canopyTop + 0.10, high = low + 0.80;
  const lip = eaveFront + 0.08;
  eave.setAttribute('position', new THREE.Float32BufferAttribute([
    -w, canopyTop, eaveFront,  w, canopyTop, eaveFront,
    -w, low, eaveFront,        w, low, eaveFront,
    -w, low, lip,              w, low, lip,
    -w, low, eaveRear,         w, low, eaveRear,
    -ridge, high, eaveRear,    ridge, high, eaveRear,
    -w, canopyTop, eaveRear,   w, canopyTop, eaveRear,
  ], 3));
  eave.setIndex([
    0, 2, 3, 0, 3, 1, 2, 4, 5, 2, 5, 3,         // 北檐压条
    4, 8, 9, 4, 9, 5, 4, 6, 8, 5, 9, 7,         // 主坡及东西斜端
    0, 10, 6, 0, 6, 4, 0, 4, 2,                 // 西封边沿压条端点分面
    1, 3, 5, 1, 5, 7, 1, 7, 11,                 // 东封边
    10, 11, 7, 10, 7, 6, 6, 7, 9, 6, 9, 8,     // 后封板距四层壁柱 2cm
  ]);
  const tiledEave = new THREE.Mesh(eave.toNonIndexed(), redRoofMat);
  tiledEave.geometry.computeVertexNormals();
  tiledEave.name = 'Complex_GymTileEave3F';
  tiledEave.position.set(cx, 0, cz);
  tiledEave.castShadow = tiledEave.receiveShadow = true;
  grp.add(tiledEave);

  // 四道壁柱贯通两层，楼板和廊顶板均在柱背分段，前段只填柱间。
  const galleryPiers = [-8.6, -3.0, 3.0, 8.6];
  const pierHalfW = 0.31;
  const pierBackZ = fourthFrontZ + 0.52;
  const gallerySlabH = 0.24;
  for (const x of galleryPiers) {
    upperBox(graniteMat, x - pierHalfW, x + pierHalfW, canopyTop, terraceY, fourthFrontZ, pierBackZ);
  }
  const gallerySlab = (halfWidth, bottom, top, front, back) => {
    upperBox(whiteWallMat, -halfWidth, halfWidth, bottom, top, pierBackZ, back);
    let from = -halfWidth;
    for (const x of galleryPiers) {
      upperBox(whiteWallMat, from, x - pierHalfW - 0.025, bottom, top, front, pierBackZ);
      from = x + pierHalfW + 0.025;
    }
    upperBox(whiteWallMat, from, halfWidth, bottom, top, front, pierBackZ);
  };

  const galleryBalusters = [];
  const galleryBackZ = localZ(-2.82);
  const soffitFront = fourthFrontZ + 0.35;
  const soffitRear = galleryBackZ - 0.03;
  const railZ = fourthFrontZ + 0.14;
  const galleryBays = galleryPiers.slice(1).map((x, i) => [galleryPiers[i], x]);
  for (const [floorTop, nextFloor] of [[canopyTop, fifthY], [fifthY, terraceY]]) {
    gallerySlab(shellHalfW, nextFloor - gallerySlabH, nextFloor, fourthFrontZ, rearZ);
    const soffit = nextFloor - 0.37;
    const windowOpenings = galleryBays.map(([left, right]) => [left + 0.48, right - 0.48, 4]);
    glazedBand(shellHalfW - 0.24, floorTop, nextFloor - gallerySlabH, galleryBackZ,
      floorTop + 1.75, 1.48, windowOpenings, upperGlass);
    // 转角回墙在窗后继续向南，两侧柱间保留通透的栏杆界面。
    returns(floorTop, nextFloor - gallerySlabH, fourthFrontZ);
    gallerySlab(9.40, soffit, soffit + 0.08, soffitFront, soffitRear);
    for (const [left, right] of galleryBays) {
      const railLeft = left + pierHalfW + 0.035;
      const railRight = right - pierHalfW - 0.035;
      const span = railRight - railLeft;
      const mid = (railLeft + railRight) / 2;
      const postW = 0.055;
      upper.addBox(mid, floorTop + 0.915, railZ, span, 0.07, 0.105, whiteWallMat);
      upper.addBox(mid, floorTop + 0.088, railZ, span - postW * 2, 0.06, 0.08, whiteWallMat);
      for (const edge of [railLeft + postW / 2, railRight - postW / 2]) {
        galleryBalusters.push({ position: [cx + edge, floorTop + 0.44, cz + railZ], scale: [postW, 0.88, 0.07] });
      }
      const spaces = Math.ceil((span - postW) / 0.18);
      for (let i = 1; i < spaces; i++) {
        const x = railLeft + postW / 2 + (span - postW) * i / spaces;
        galleryBalusters.push({ position: [cx + x, floorTop + 0.499, cz + railZ], scale: [0.035, 0.762, 0.05] });
      }
      ceilingLight(upper, mid, (soffitFront + soffitRear) / 2, soffit, 0.42, 0.24);
    }
  }
  addInstancedBatch(grp, 'Complex_UpperGalleryBalusters', new THREE.BoxGeometry(), whiteWallMat, galleryBalusters);

  // 顶冠与 20.48m 主屋顶底面留足 12cm，东北和西北角挑板不叠到原屋面。
  const crownBottom = terraceY + 1.32;
  const crownFront = fourthFrontZ + 0.12;
  const crownRear = rearZ - 0.08;
  upperBox(whiteWallMat, -9.42, 9.42, terraceY, crownBottom, crownFront, crownFront + 0.34);
  for (const side of [-1, 1]) {
    const x = side * 9.25;
    upperBox(whiteWallMat, x - 0.17, x + 0.17, terraceY, crownBottom, crownFront + 0.34, crownRear - 0.24);
  }
  upperBox(whiteWallMat, -9.42, 9.42, terraceY, crownBottom, crownRear - 0.24, crownRear);
  // 两翼女儿墙北缘在 Z=-2.42，挑板两后角各避让 2cm，中段仍伸至回墙后沿。
  const parapetClearZ = localZ(-2.44);
  upperBox(whiteWallMat, -10.0, 10.0, crownBottom, crownBottom + 0.64, fourthFrontZ - 0.72, parapetClearZ);
  upperBox(whiteWallMat, -shellHalfW, shellHalfW, crownBottom, crownBottom + 0.64, parapetClearZ, rearZ);
  upper.flush();

  // 主席台前沿一整排圆盆灌木绿植（12 盆浅青圆盆 + 翠绿球冠，零自阴影，100% 还原图 8 实拍！）
  const potMat = makeMat({ color: 0x7cb2a2, roughness: 0.82 });
  const potInstances = [];
  const shrubInstances = [];
  for (let i = 0; i < 12; i++) {
    const px = cx - 8.2 + i * 16.4 / 11;
    const pz = stageNorthZ - 0.45;
    potInstances.push({ position: [px, baseY + 0.18, pz] });
    shrubInstances.push({ position: [px, baseY + 0.58, pz], scale: [1.0, 1.25, 1.0] });
  }
  addInstancedBatch(grp, 'Podium_PlanterPots', new THREE.CylinderGeometry(0.26, 0.20, 0.36, 10), potMat, potInstances);
  addInstancedBatch(grp, 'Podium_PlanterShrubs', new THREE.DodecahedronGeometry(0.38, 0),
    CAMPUS_HEDGE_MAT, shrubInstances, { receiveShadow: false });

  // 东梯与升旗台之间的南端保留小灌木，离东梯外缘及九级梯均至少 20cm。
  const hedge = [
    [-7.87, -7.23, 0.27, 0.33], [-7.36, -7.23, 0.28, 0.39],
    [-7.93, -6.70, 0.21, 0.27], [-7.60, -6.70, 0.29, 0.36], [-7.26, -6.70, 0.21, 0.29],
  ].map(([x, z, radius, height]) => ({
    position: [x, baseY + height * 0.8, z], scale: [radius, height, radius],
  }));
  addInstancedBatch(grp, 'Podium_GapHedge', new THREE.IcosahedronGeometry(1, 1),
    CAMPUS_HEDGE_MAT, hedge, { receiveShadow: false });

  // 主席台西侧内嵌于综合楼灰石柱框内的大型发光 LED 屏（高考/中考倒计时，图 6 & 图 9 实拍！）
  const ledX = -33.2;
  const ledZ = -7.02;
  const ledTex = makeSignDataTexture(600, 320, (ctx, w, h) => {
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
  const ledY = baseY + 3.65;
  const frameParts = [];
  for (const s of [-1, 1]) {
    frameParts.push(
      { position: [ledX, ledY + s * 1.7125, ledZ + 0.08], scale: [6.4, 0.175, 0.26] },
      { position: [ledX + s * 3.1125, ledY, ledZ + 0.08], scale: [0.175, 3.25, 0.26] },
    );
  }
  addInstancedBatch(grp, 'Complex_WestLEDFrame', new THREE.BoxGeometry(), whiteWallMat, frameParts, { receiveShadow: true });
  landmarkBox(grp, darkMetalMat, ledX, ledY, ledZ + 0.108, 6.0, 3.2, 0.162).name = 'Complex_WestLEDBacking';
  addNoticeFace(grp, makeMat({ map: ledTex, emissiveMap: ledTex, emissive: 0xffffff, emissiveIntensity: 0.48, roughness: 0.74 }),
    ledX, ledY, ledZ, 6.0, 3.2, Math.PI);
  const bannerTex = makeSignDataTexture(640, 74, (ctx, w, h) => {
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
  const bannerY = baseY + 1.38;
  landmarkBox(grp, whiteWallMat, ledX, bannerY, ledZ + 0.088, 6.4, 0.78, 0.12).name = 'Complex_WestBannerBacking';
  addNoticeFace(grp, makeMat({ map: bannerTex, roughness: 0.85 }), ledX, bannerY, ledZ, 6.4, 0.74, Math.PI);

  buildMarbleFlagstand(grp, palette, flagstand, addCollider);

  // 板房西墙至东阶梯留 1.25m，东墙至隔离墙留 2.90m。
  const cabinX = 3.4;
  const cabinZ = -9.8;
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

// 北侧门外看向 +Z，画布左侧对应世界 +X。文字均用朝北的单面平面，不贴到方盒背面。
function mainGateInscription() {
  return gatewaySign(1360, 1120, (ctx, w, h) => {
    ctx.fillStyle = '#5c6b63';
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(227,201,135,0.52)';
    for (let i = 1; i <= 6; i++) {
      const x = i * 99;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      for (let y = 120 + (i % 2) * 90; y < h; y += 220) {
        ctx.moveTo(x - 99, y);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const gold = ctx.createLinearGradient(0, 0, 0, h);
    gold.addColorStop(0, '#ffe293');
    gold.addColorStop(0.45, '#f2c15e');
    gold.addColorStop(1, '#ffda80');
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 4;
    ctx.shadowColor = '#39382b';
    ctx.fillStyle = gold;
    ctx.font = 'bold 136px "STXingkai", "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    Array.from('三亚市第四中学').forEach((ch, i) => ctx.fillText(ch, 1015, 108 + i * 139));
    ctx.font = 'bold 64px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    Array.from('省一级学校').forEach((ch, i) => ctx.fillText(ch, 740, 456 + i * 78));
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#a3392c';
    ctx.fillRect(692, 847, 96, 96);
    ctx.strokeStyle = '#ffe094';
    ctx.lineWidth = 4;
    ctx.strokeRect(697, 852, 86, 86);
    ctx.font = 'bold 63px "KaiTi", serif';
    ctx.fillStyle = '#ffe094';
    ctx.fillText('印', 740, 898);
  });
}

function buildGatePlanter(grp, x0, x1, stone) {
  const { gz, baseY } = MAIN_GATE_SPEC;
  const cx = (x0 + x1) / 2, width = x1 - x0;
  landmarkBox(grp, stone, cx, baseY + 0.17, gz - 1.05, width, 0.34, 0.90);
  landmarkBox(grp, stone, cx, baseY + 0.39, gz - 1.05, width, 0.10, 0.94);
  const hedge = landmarkBox(grp, CAMPUS_HEDGE_MAT, cx, baseY + 0.73, gz - 1.05, width - 0.06, 0.58, 0.76, true);
  hedge.name = 'Sanya4_MainGate_Hedge';
  hedge.receiveShadow = false;
}

function buildGateMonument(grp, palette, addCollider) {
  const { wallCx, wallW, wallH, wallD, gz, baseY } = MAIN_GATE_SPEC;
  const stone = makeMat({ color: 0x5c6b63, roughness: 0.87 });
  const midY = baseY + wallH / 2;
  landmarkBox(grp, stone, wallCx, midY, gz, wallW, wallH, wallD, true).name = 'MainGate_NameStone';
  addNoticeFace(grp, mainGateInscription(), wallCx, midY, gz - wallD / 2 - 0.016, wallW, wallH, Math.PI);
  buildGatePlanter(grp, wallCx - wallW / 2, wallCx + wallW / 2, palette.stoneLightGray);
  addCollider?.(-36.7, -29.7, -63.5, -61.3);
}

function buildRetractableGate(grp, steel, addCollider) {
  const { gx, gz, gateW, hallY, baseY } = MAIN_GATE_SPEC;
  const blue = makeMat({ color: 0x194caa, roughness: 0.48, metalness: 0.36 });
  const dark = makeMat({ color: 0x2b353c, roughness: 0.68, metalness: 0.20 });
  const bars = [], grilles = [], caps = [];
  const pitch = (gateW - 0.20) / 10;
  for (let i = 0; i <= 10; i++) {
    const x = gx - gateW / 2 + 0.10 + i * pitch;
    bars.push({ position: [x, hallY + 1.175, gz] });
    caps.push({ position: [x, hallY + 2.41, gz] });
    if (i === 10) break;
    for (let j = 1; j <= 3; j++) grilles.push({ position: [x + j * pitch / 4, hallY + 1.18, gz] });
  }
  addInstancedBatch(grp, 'MainGate_MajorBars', new THREE.BoxGeometry(0.20, 2.35, 0.21), blue, bars, { castShadow: true });
  addInstancedBatch(grp, 'MainGate_MinorBars', new THREE.BoxGeometry(0.052, 1.94, 0.075), blue, grilles);
  addInstancedBatch(grp, 'MainGate_BarCaps', new THREE.BoxGeometry(0.20, 0.12, 0.25), steel, caps);
  for (const y of [0.21, 1.16, 2.15]) landmarkBox(grp, steel, gx, hallY + y, gz, gateW, 0.085, 0.16);
  addCollider?.(gx - gateW / 2, gx + gateW / 2, gz - 0.11, gz + 0.11);

  // 雨棚只跨车行区，西排柱退到人行透视轴线以东。
  const cz = -56.8;
  landmarkBox(grp, dark, gx, baseY + 4.05, cz, 10.4, 0.30, 5.2, true);
  for (const sx of [-4.65, 4.65]) {
    for (const sz of [-2.08, 2.08]) {
      const x = gx + sx, z = cz + sz;
      landmarkBox(grp, dark, x, baseY + 1.95, z, 0.22, 3.90, 0.22, true);
      addCollider?.(x - 0.11, x + 0.11, z - 0.11, z + 0.11);
    }
  }
}

function buildGateArch(grp, arch, addCollider) {
  const { westX, archEastX: eastX, archH, baseY, gz, hallY, guardEastX } = MAIN_GATE_SPEC;
  // 前后两榀共用同一条连续拱肋，西坡包住值班室，东坡收成陡直的铭牌拱脚。
  const top = baseY + archH;
  const shape = new THREE.Shape();
  shape.moveTo(westX, baseY);
  shape.bezierCurveTo(westX, 5.05, -53.75, top, -49.82, top);
  shape.bezierCurveTo(-47.05, top, eastX, 7.20, eastX, 4.08);
  shape.lineTo(eastX, baseY);
  shape.lineTo(eastX - 1.30, baseY);
  shape.lineTo(eastX - 1.30, 4.08);
  shape.bezierCurveTo(-47.90, 7.25, -48.24, top - 0.81, -49.90, top - 0.81);
  shape.bezierCurveTo(-53.25, top - 0.81, westX + 1.30, 4.65, westX + 1.30, baseY);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.60, bevelEnabled: false, curveSegments: 36 });
  const rib = new THREE.Mesh(geo, arch);
  rib.name = 'MainGate_ArchRib';
  rib.position.z = gz - 1.80;
  rib.castShadow = rib.receiveShadow = true;
  grp.add(rib);
  addCollider?.(eastX - 1.30, eastX, gz - 1.80, gz + 1.80);
  // 立梃、斜撑与水平过梁围出“4”字三角空窗，梁底距门厅完成面 3.60m。
  const ceiling = hallY + 3.60;
  const cx = (guardEastX + eastX) / 2;
  landmarkBox(grp, arch, cx, ceiling + 0.30, gz, eastX - guardEastX, 0.60, 3.50, true);
  landmarkBox(grp, arch, -51.65, 6.92, gz, 0.62, 4.96, 3.32, true);
  const dx = 4.18, dy = 4.80;
  const brace = landmarkBox(grp, arch, -49.67, 6.92, gz, Math.hypot(dx, dy), 0.54, 3.22, true);
  brace.rotation.z = Math.atan2(dy, -dx);
  const glow = makeMat({ color: 0xfafbf7, emissive: 0xfffff5, emissiveIntensity: 0.85, roughness: 0.74 });
  for (const x of [cx - 1.34, cx, cx + 1.34]) {
    landmarkBox(grp, glow, x, ceiling - 0.018, gz, 0.16, 0.036, 3.05);
  }

  const plaque = gatewaySign(552, 870, (ctx, w, h, text) => {
    const brass = ctx.createLinearGradient(0, 0, w, h);
    brass.addColorStop(0, '#bc8137');
    brass.addColorStop(0.38, '#ffdf86');
    brass.addColorStop(1, '#cf993d');
    ctx.fillStyle = brass;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#89531e';
    ctx.strokeRect(22, 22, w - 44, h - 44);
    text('三亚市第四中学', w / 2, 153, 62, '#54351a', w - 65);
    ctx.fillStyle = '#9f6523';
    ctx.fillRect(72, 229, w - 144, 5);
    text('省一级学校', w / 2, 399, 80, '#80351e');
    text('文明校园', w / 2, 603, 92, '#80351e');
  });
  addNoticeFace(grp, plaque, eastX - 0.65, hallY + 1.84, gz - 1.82, 0.92, 1.45, Math.PI);
}

function buildGateLodge(grp, arch, palette, addCollider) {
  const { westX, guardEastX, gz, baseY, hallY } = MAIN_GATE_SPEC;
  const center = (westX + 0.20 + guardEastX) / 2;
  // 值班室前后退入拱肋之间，两扇窗向北出挑，檐口与过梁齐接。
  landmarkBox(grp, arch, center, (baseY + 4.08) / 2, gz, 6.20, 4.08 - baseY, 3.44, true);
  landmarkBox(grp, arch, -55.37, 4.38, gz, 5.54, 0.60, 3.66, true);
  addCollider?.(westX, guardEastX, gz - 1.84, gz + 1.80);

  const warmGlass = makeMat({ color: 0xffebbc, emissive: 0xffce80, emissiveIntensity: 0.42, roughness: 0.78 });
  warmGlass.userData._isWindowGlass = true;
  const frame = palette.stoneWhite;
  for (const x of [-56.05, -53.89]) {
    const y = hallY + 1.63;
    landmarkBox(grp, warmGlass, x, y, gz - 1.755, 1.84, 1.46, 0.06);
    for (const sx of [-0.965, 0, 0.965]) landmarkBox(grp, frame, x + sx, y, gz - 1.81, 0.09, 1.46, 0.13);
    for (const sy of [-0.78, 0.78]) landmarkBox(grp, frame, x, y + sy, gz - 1.81, 2.02, 0.10, 0.15);
    landmarkBox(grp, frame, x, y + 0.40, gz - 1.88, 1.90, 0.06, 0.05);
  }
  const police = gatewaySign(992, 300, (ctx, w, h, text) => {
    ctx.fillStyle = '#175598';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fbff';
    ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    text('解放四路 1189 号', w / 2, 85, 88, '#ffffff');
    text('警 务 室', w / 2, 210, 100, '#ffffff');
  }, 0.12);
  addNoticeFace(grp, police, -54.96, 3.52, gz - 1.75, 2.88, 0.87, Math.PI);
}

function buildMainGate(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_MainGate';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const arch = makeMat({ color: 0x4d6055, roughness: 0.80 });
  const steel = makeMat({ color: 0xdce2ea, roughness: 0.38, metalness: 0.58 });
  buildGateMonument(grp, palette, addCollider);
  buildRetractableGate(grp, steel, addCollider);
  buildGateArch(grp, arch, addCollider);
  buildGateLodge(grp, arch, palette, addCollider);

  // 四台翼闸布置在前后拱脚之间；中间两台内缘距中心线各 1.30m。
  const { gz, hallY, guardEastX, archEastX } = MAIN_GATE_SPEC;
  const cx = (guardEastX + archEastX) / 2;
  const reader = makeMat({ color: 0x213942, roughness: 0.64 });
  const ready = makeMat({ color: 0x62e7be, emissive: 0x25c88b, emissiveIntensity: 0.65 });
  for (const dx of [-2.70, -1.44, 1.44, 2.70]) {
    const x = cx + dx;
    landmarkBox(grp, steel, x, hallY + 0.49, gz, 0.28, 0.98, 1.40, true);
    landmarkBox(grp, reader, x, hallY + 1.02, gz, 0.28, 0.08, 1.40);
    landmarkBox(grp, ready, x, hallY + 0.85, gz - 0.708, 0.16, 0.05, 0.016);
    addCollider?.(x - 0.14, x + 0.14, gz - 0.70, gz + 0.70);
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
function addTeachingStairWindows(grp, stair, faceX, z0, z1, top, wall, glass, frame, openings = null) {
  const { floorYs } = SANYA_TEACHING;
  const isMiddle = stair === SANYA_TEACHING.middleStair;
  const winZ = isMiddle ? -9.95 : stair.windowZ;
  const halfWidth = isMiddle ? 0.62 : 0.775;
  const a = winZ - halfWidth, b = winZ + halfWidth;
  const pier = (left, right, bottom, head, innerX = stair.maxX - 0.14) => {
    const depth = faceX + 0.09 - innerX;
    landmarkBox(grp, wall, faceX + 0.09 - depth / 2, (bottom + head) / 2,
      (left + right) / 2, depth, head - bottom, right - left);
  };
  // 先合并同一 Z 区间的各层窗洞，再自下而上只补一次窗间墙。
  const columns = [];
  const cuts = (Array.isArray(openings) ? [...openings] : openings ? [openings] : [])
    .sort((a, b) => a.minZ - b.minZ || a.maxZ - b.maxZ || a.sill - b.sill);
  for (const { minZ, maxZ, sill, head } of cuts) {
    const last = columns.at(-1);
    if (!last || last.minZ !== minZ || last.maxZ !== maxZ) {
      columns.push({ minZ, maxZ, windows: [] });
    }
    columns.at(-1).windows.push([sill, head]);
  }
  const skin = (left, right, low, high) =>
    landmarkBox(grp, wall, faceX, (low + high) / 2, (left + right) / 2, 0.18, high - low, right - left);
  for (const [left, right] of [[z0, stair.minZ], [stair.maxZ, z1]]) {
    let start = left;
    for (const { minZ, maxZ, windows } of columns) {
      const lo = Math.max(start, minZ), hi = Math.min(right, maxZ);
      if (hi <= lo) continue;
      if (lo > start) skin(start, lo, 5.05, top);
      let low = 5.05;
      for (const [sill, head] of windows) {
        if (sill >= top) break;
        if (sill > low) skin(lo, hi, low, sill);
        low = Math.max(low, head);
      }
      if (low < top) skin(lo, hi, low, top);
      start = hi;
    }
    if (start < right) skin(start, right, 5.05, top);
  }
  pier(stair.minZ, a, floorYs[1], top);
  if (isMiddle) {
    // 靠门厅的窗垛从三层板底起退至板端；下段在梯间端墙内皮处收口，外皮不动。
    const slabBottom = floorYs[2] - 0.12;
    pier(b, stair.maxZ - 0.07, floorYs[1], slabBottom);
    pier(b, stair.maxZ - 0.07, slabBottom, top, stair.maxX);
    pier(stair.maxZ - 0.07, stair.maxZ, floorYs[1], top, stair.maxX);
  } else {
    pier(b, stair.maxZ, floorYs[1], top);
  }
  const transoms = [], sliders = [];
  let cursor = floorYs[1];
  for (const y of floorYs.slice(1)) {
    const half = Math.min(0.875, SANYA_TEACHING.stairTopY - y - 1.16);
    const sill = isMiddle ? y + 0.42 : y + 1 - half;
    const head = isMiddle ? Math.min(y + 1.84, SANYA_TEACHING.stairTopY - 0.14) : y + 1 + half;
    const center = (sill + head) / 2, innerH = head - sill - 0.08, innerW = b - a - 0.08;
    pier(a, b, cursor, sill);
    cursor = head;
    for (const z of [a + 0.02, b - 0.02]) {
      landmarkBox(grp, frame, faceX + 0.05, center, z, 0.11, innerH, 0.04);
    }
    for (const h of [sill + 0.02, head - 0.02]) {
      landmarkBox(grp, frame, faceX + 0.05, h, winZ, 0.11, 0.04, b - a);
    }
    if (!isMiddle) {
      landmarkBox(grp, glass, faceX + 0.05, center, winZ, 0.04, innerH, innerW);
      landmarkBox(grp, frame, faceX + 0.05, center, winZ, 0.11, innerH, 0.04);
      continue;
    }

    // 中梯真洞：玻璃嵌入框槽 5mm，亮子横梃下方才分双扇，背后不补墙。
    const split = sill + (head - sill) * 2 / 3;
    const lower = sill + 0.04, upper = split - 0.024;
    const pane = (items, low, high) => items.push({
      position: [faceX + 0.01, (low + high) / 2, winZ],
      scale: [0.016, high - low + 0.01, innerW + 0.01],
    });
    pane(transoms, split + 0.024, head - 0.04);
    pane(sliders, lower, upper);
    landmarkBox(grp, wall, faceX + 0.075, split, winZ, 0.16, 0.048, innerW);
    landmarkBox(grp, frame, faceX + 0.05, (lower + upper) / 2, winZ, 0.11, upper - lower, 0.032);
    landmarkBox(grp, wall, faceX + 0.16, sill + 0.005, winZ, 0.15, 0.06, b - a + 0.12);
    landmarkBox(grp, frame, faceX + 0.13, lower + 0.015, winZ, 0.07, 0.03, innerW);
    for (let i = 1; i <= 6; i++) {
      const z = a + 0.04 + innerW * i / 7;
      landmarkBox(grp, frame, faceX + 0.14, (lower + 0.03 + upper) / 2, z,
        0.022, upper - lower - 0.03, 0.022);
    }
  }
  pier(a, b, cursor, top);
  // 透明件不参与普通方盒合批；上下两种玻璃各用一批实例。
  if (isMiddle) {
    const unit = new THREE.BoxGeometry();
    for (const [name, panes, color, opacity] of [
      ['Teaching_StairTransoms', transoms, 0x506473, 0.72],
      ['Teaching_StairSliders', sliders, 0x9dbeb7, 0.48],
    ]) {
      const mat = makeMat({ color, roughness: 0.78, transparent: true, opacity, depthWrite: false });
      mat.userData._isWindowGlass = true;
      addInstancedBatch(grp, name, unit, mat, panes);
    }
  }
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
  //   - 中段 (z = -34.8): 1–2F 浅灰花岗岩门楼、金字与矩形格栅窗，3–6F 双柱夹白栏杆走廊，7F 开放退进檐廊
  //   - 右段 (z ∈ [-46.0, -37.6]): 整片无窗雪白大实墙 + 竖排暗红大字「厚德博学  求实创新」
  const pureWhiteWallMat = makeMat({ color: 0xf5f7fa, roughness: 0.84 });
  const graniteColumnMat = makeMat({ color: 0xc2c8d0, roughness: 0.86 });
  const darkEntryMat = makeMat({ color: 0x262c34, roughness: 0.90 });
  const grilleMat = makeMat({ color: 0x3b444c, roughness: 0.65, metalness: 0.3 });
  const stairFrame = makeMat({ color: 0xd0d7de, roughness: 0.55, metalness: 0.18 });

  // 2–7F 保留整面纯白底墙；1F 只保留北段校训墙，下方门楼区让出真实门洞。
  const neFaceX = -44.42;
  addTeachingStairWindows(grp, SANYA_TEACHING.northStair, neFaceX, -46.0, -28.0, 20.30,
    pureWhiteWallMat, palette.glassMatte, stairFrame);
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


  // 中段：2F 矩形采光窗与 3–6F 格栅走廊共用门楼中轴。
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

  const corridorShade = makeMat({ color: 0x46525c, roughness: 0.88 });
  const corridorGlass = makeMat({ color: 0x99b5ae, roughness: 0.78 });
  corridorGlass.userData._isWindowGlass = true;
  const silver = makeMat({ color: 0xd6dde4, roughness: 0.55, metalness: 0.18 });
  // 局部坐标：向东出墙、相对门楼中轴的偏移、构件下沿和上沿。整列共用材质合批。
  const corridorWindow = (bottom, width, railH, grilleH) => {
    const foot = bottom + railH, top = foot + grilleH;
    const part = (mat, out, dz, low, high, depth, span) =>
      landmarkBox(grp, mat, neFaceX + out, (low + high) / 2, coreZ + dz, depth, high - low, span);
    // 墙皮外沿为 +0.09，背板前表面为 +0.13。内扇滑到外扇后方，留出中梃和侧边暗槽。
    part(corridorShade, 0.08, 0, bottom, top, 0.10, width);
    const low = bottom + (railH ? 0.38 : 0.09), high = top - 0.13;
    const sashW = width / 2 - 0.15;
    for (const [out, left] of [[0.27, -sashW], [0.17, -0.32]]) {
      const mid = left + sashW / 2;
      part(corridorGlass, out, mid, low + 0.04, high - 0.04, 0.014, sashW - 0.08);
      for (const dz of [left + 0.02, left + sashW - 0.02]) {
        part(stairFrame, out + 0.05, dz, low + 0.04, high - 0.04, 0.024, 0.04);
      }
      for (const y of [low, high - 0.04]) {
        part(stairFrame, out + 0.05, mid, y, y + 0.04, 0.024, sashW);
      }
    }

    // 白色扶手和底梁之间留空，十根立柱后面仍能看到窗下阴影。
    if (railH) {
      part(pureWhiteWallMat, 0.38, 0, bottom, bottom + 0.09, 0.07, width);
      part(pureWhiteWallMat, 0.38, 0, foot - 0.075, foot, 0.07, width);
      for (let i = 0; i < 10; i++) {
        const dz = width * ((i + 0.5) / 10 - 0.5);
        part(pureWhiteWallMat, 0.38, dz, bottom + 0.09, foot - 0.075, 0.046, 0.052);
      }
    }

    // 2F 门楣下沿在 6.375m，顶框上方 45mm 收入门楣，露出的框宽与楼上相同。
    const rim = 0.04, clearW = width - 2 * rim;
    const gridLow = foot + rim, gridHigh = top - rim - (railH ? 0 : 0.045);
    part(silver, 0.42, 0, foot, gridLow, 0.036, width);
    part(silver, 0.42, 0, gridHigh, top, 0.036, width);
    for (const side of [-1, 1]) {
      part(silver, 0.42, side * (width - rim) / 2, gridLow, gridHigh, 0.036, rim);
    }
    for (let i = 1; i <= 12; i++) {
      part(silver, 0.42, clearW * (i / 13 - 0.5), gridLow, gridHigh, 0.022, 0.023);
    }
    for (let i = 1; i <= 2; i++) {
      const y = gridLow + (gridHigh - gridLow) * i / 3;
      part(silver, 0.452, 0, y - 0.014, y + 0.014, 0.044, clearW);
    }
  };
  corridorWindow(5.30, 2.86, 0, 1.12);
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

  // 3–6F 沿用原走廊中线，两侧各距上段石柱内缘 0.17m。
  for (let fl = 0; fl < 4; fl++) {
    const cy = baseY + 8.65 + fl * 3.15;
    corridorWindow(cy - 1.11, 3.18, 0.86, 1.36);
  }
  // 7F 顶层双柱上方退进开放檐廊凹口 + 北侧横长顶窗（还原红框最顶部 7 层！）
  const ne7Loggia = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.95, 4.4), darkEntryMat);
  ne7Loggia.position.set(neFaceX + 0.05, baseY + 21.65, coreZ);
  const ne7NorthWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 6.2), palette.glassMatte);
  ne7NorthWin.position.set(neFaceX + 0.08, baseY + 21.75, -41.8);
  grp.add(ne7Loggia, ne7NorthWin);

  // B. 教学楼东立面（含拐角与大树背后段）1:1 实景纯白立体造型（精准还原小张红圈 1 & 红圈 2 & 红框左侧！）
  //   - 通体纯白平滑外墙面覆盖整个操场侧东立面 (x = -48.46, z = -27.8 .. -7.2)
  //   - 大树背后段：二、三层真窗与首层对齐，四至六层仍为原窗列。
  //   - 南跨：区域②敞口上方透明金字，二层以上为带亮子和防盗栏的推拉窗
  //   - 北跨：二、三层展廊真开窗，四层以上保留原护栏与防护格栅。
  addTeachingStairWindows(grp, SANYA_TEACHING.middleStair, -48.46, -27.8, -7.2, 20.20,
    pureWhiteWallMat, palette.glassMatte, stairFrame, [
      TEACHING_HALL_WINDOW, ...TEACHING_EAST_WINDOWS_2F,
      TEACHING_HALL_WINDOW_3F, ...TEACHING_EAST_WINDOWS_3F,
    ]);

  // 二、三层真窗已在室内建模，仅保留四至六层的外立面窗。
  const cvY = 4.72, cvHeight = 1.05, cvZ = -21.6, cvWidth = 4.2;
  const cvTop = cvY + cvHeight / 2;
  for (let fl = 2; fl < 5; fl++) {
    const wy = SANYA_TEACHING.floorYs[fl + 1] + 1.0;
    const sill = Math.max(wy - 0.84, cvTop + 0.055);
    const head = Math.min(wy + 0.84, SANYA_TEACHING.stairTopY - 0.04);
    for (const wz of [-20.4, -23.4, -26.2]) {
      const bwin = new THREE.Mesh(new THREE.BoxGeometry(0.14, head - sill, 1.72), palette.glassMatte);
      bwin.position.set(-48.32, (head + sill) / 2, wz);
      grp.add(bwin);
    }
  }

  // 中楼梯钢门框上方的无底板金字。
  addNoticeFace(grp, teachingSign, -48.345, 4.78, -9.8, 3.42, 0.72, Math.PI / 2);

  // 北跨四至五层的外窗底沿避开三层展廊窗顶。
  const eastFaceX = -48.46, bayW = 4.36;
  const bayPart = (mat, out, dz, low, high, depth, span) =>
    landmarkBox(grp, mat, eastFaceX + out, (low + high) / 2, -14.8 + dz, depth, high - low, span);
  const bayFrame = (mat, out, mid, low, high, depth, span) => {
    for (const y of [low, high - 0.04]) bayPart(mat, out, mid, y, y + 0.04, depth, span);
    for (const side of [-1, 1]) bayPart(mat, out, mid + side * (span - 0.04) / 2, low + 0.04, high - 0.04, depth, 0.04);
  };
  for (let fl = 2; fl < 4; fl++) {
    const cy = baseY + 5.75 + fl * 3.35;
    const cavBottom = Math.max(TEACHING_HALL_WINDOW_3F.head + 0.02, cy - 1.175), cavTop = cy + 1.175;
    const railH = Math.min(0.84, (cavTop - cavBottom) * 0.38), railTop = cavBottom + railH;
    const sashW = bayW / 2 - 0.15, low = cavBottom + 0.38, high = cavTop - 0.13;
    bayPart(corridorShade, 0.12, 0, cavBottom, cavTop, 0.04, bayW);
    for (const [out, mid] of [[0.245, -sashW / 2], [0.18, sashW / 2 - 0.32]]) {
      bayPart(corridorGlass, out, mid, low + 0.04, high - 0.04, 0.014, sashW - 0.08);
      bayFrame(stairFrame, out + 0.035, mid, low, high, 0.024, sashW);
    }
    bayPart(pureWhiteWallMat, 0.34, 0, cavBottom, cavBottom + 0.09, 0.05, bayW);
    bayPart(pureWhiteWallMat, 0.34, 0, railTop - 0.075, railTop, 0.05, bayW);
    for (let i = 0; i < 12; i++) {
      bayPart(pureWhiteWallMat, 0.34, bayW * ((i + 0.5) / 12 - 0.5), cavBottom + 0.09, railTop - 0.075, 0.046, 0.052);
    }
    const gridLow = railTop + 0.04, gridHigh = cavTop - 0.04, clearW = bayW - 0.08;
    bayFrame(silver, 0.38, 0, railTop, cavTop, 0.028, bayW);
    for (let i = 1; i <= 15; i++) bayPart(silver, 0.38, clearW * (i / 16 - 0.5), gridLow, gridHigh, 0.022, 0.023);
    for (let i = 1; i <= 2; i++) {
      const y = gridLow + (gridHigh - gridLow) * i / 3;
      bayPart(silver, 0.41, 0, y - 0.014, y + 0.014, 0.044, clearW);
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
  makeLabelBoard('宿  舍  楼', 4.6, 1.02, -42.0,  4.45, 32.26, Math.PI);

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
  // 综合楼南窗下：按序号取位，避免累计浮点误差漏掉 X=10 的末台。
  for (let fl = 0; fl < 4; fl++) {
    const y = 6.95 + fl * 3.35;
    for (let i = 0; i <= 10; i++) {
      acSpecs.push({ x: -36 + i * 4.6, y, z: 13.42, rotY: 0 });
    }
    // 穿楼门洞南侧绿窗旁空调机（图 3 实拍！）
    for (const x of [-46.4, -44.0, -41.6]) {
      acSpecs.push({ x, y, z: 13.42, rotY: 0 });
    }
  }
  // 三楼两台外机中心高 10.30m，正对五、六班窗洞；其余层保留原排布。
  for (let fl = 0; fl < 4; fl++) {
    if (fl === 1) continue;
    const y = 6.95 + fl * 3.35;
    for (let z = -25; z <= -12.0; z += 4.8) {
      if (z > -16.8 && z < -11.2) continue;
      acSpecs.push({ x: -48.32, y, z, rotY: Math.PI * 0.5 });
    }
  }
  const dormACStart = acSpecs.length;
  // 宿舍楼北立面阳台下（图 13 密布白空调！）
  for (let fl = 0; fl < 5; fl++) {
    const y = 4.15 + fl * 3.15;
    for (const x of [-43.5, -39.0, -30.2, -28.2, -22.5, -16.5, -10.8, -8.8, -0.5, 3.5]) {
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

// 书法角建筑单独组装，所有落地实体用同一组外边界生成模型和碰撞。
function buildCultureCornerArchitecture(grp, palette, addCollider) {
  const corner = new THREE.Group();
  corner.name = 'CultureCorner_Architecture';
  grp.add(corner);
  const box = (mat, x0, x1, z0, z1, y0, y1, solid = false) => {
    if (solid) addCollider?.(x0, x1, z0, z1);
    return landmarkBox(corner, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2,
      x1 - x0, y1 - y0, z1 - z0, true);
  };
  const put = (geo, mat, x, y, z) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    corner.add(mesh);
    return mesh;
  };
  const halfPi = Math.PI / 2;
  const tau = Math.PI * 2;
  // 固定纹理笔触和叶序，重进场景时保持一致。
  let seed = 417;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const white = palette.stoneWhite;
  const concrete = makeMat({ color: 0xd9dddc, roughness: 0.82 });
  const cream = makeMat({ color: 0xeee0bc, roughness: 0.9 });
  const metal = makeMat({ color: 0x889490, roughness: 0.62, metalness: 0.38 });

  // 一张图覆盖 4m × 4m；顶面和四条窄边分别按实际米数取样，收边不拉伸。
  const { minX, maxX, minZ, maxZ, topY } = CULTURE_CORNER_DECK;
  const brick = makeSignDataTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#713c30';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      const tone = Math.floor(rand() * 12);
      ctx.fillStyle = 'rgb(' + [164 + tone, 79 + tone, 58 + tone].join(',') + ')';
      ctx.fillRect(x + 0.8, y + 0.8, 62.4, 62.4);
      ctx.fillStyle = 'rgba(255,218,180,0.30)';
      ctx.fillRect(x + 1, y + 1, 62, 1);
      ctx.fillRect(x + 1, y + 2, 1, 61);
    }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  const deck = box(makeMat({ map: brick, roughness: 0.31 }), minX, maxX, minZ, maxZ, 0.08, topY);
  deck.name = 'CultureCorner_RedBrickDeck';
  const { uv, normal } = deck.geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const width = normal.getX(i) ? maxZ - minZ : maxX - minX;
    const height = normal.getY(i) ? maxZ - minZ : topY - 0.08;
    uv.setXY(i, uv.getX(i) * width / 4, uv.getY(i) * height / 4);
  }

  const plaster = makeSignDataTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#566168';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const x = rand() * w, y = rand() * h, r = 15 + rand() * 68;
      const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(0, i % 2 ? '#657179' : '#48535a');
      wash.addColorStop(1, 'rgba(65,75,82,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 2400; i++) {
      const drip = i % 14 === 0;
      ctx.fillStyle = i % 3 ? 'rgba(22,35,44,0.065)' : 'rgba(210,214,210,0.045)';
      ctx.fillRect(rand() * w, rand() * h, drip ? rand() * 4 : 4 + rand() * 35, drip ? rand() * 95 : 0.8);
    }
  });
  const cement = makeMat({ map: plaster, roughness: 0.95 });
  box(cement, -55.44, maxX, maxZ, 34.04, 0.08, 2.52, true).name = 'CultureCorner_NorthFacingWall';
  box(cement, -55.44, minX, minZ, maxZ, 0.08, 2.52, true).name = 'CultureCorner_EastFacingWall';

  // 北面看向 +Z，画面从左到右对应世界坐标从东到西。
  const script = '"STXingkai", "KaiTi", "STKaiti", "FangSong", serif';
  const masters = [
    ['赵孟頫', '胆巴碑', ['元代书画家', '字子昂', '号松雪道人', '书风圆润秀逸'],
      '大元敕賜龍興寺大覺普慈廣照無上帝師之碑臣趙孟頫奉敕撰並書延祐三年三月十有七日尚書臣郝天挺傳旨'],
    ['米芾', '蜀素帖', ['北宋书画家', '字元章', '号海岳外史', '用笔跌宕多姿'],
      '青松勁挺姿凌霄恥屈盤種種出枝葉牽連上松端秋花起絳煙旖旎雲錦殷不羞不自立舒光射丸丸柏見吐子效鶴疑縮頸還青松本無華安得保歲寒'],
    ['苏轼', '寒食帖', ['北宋文学家', '字子瞻', '号东坡居士', '行书丰腴跌宕'],
      '自我來黃州已過三寒食年年欲惜春春去不容惜今年又苦雨兩月秋蕭瑟臥聞海棠花泥污燕支雪暗中偷負去夜半真有力何殊病少年病起頭已白'],
    ['颜真卿', '多宝塔碑', ['唐代书法家', '字清臣', '世称颜鲁公', '楷书雄浑端庄'],
      '大唐西京千福寺多寶佛塔感應碑文南陽岑勛撰朝議郎判尚書武部員外郎琅邪顏真卿書粵妙法蓮華諸佛之祕藏也多寶佛塔證經之踊現也'],
    ['王羲之', '兰亭序', ['东晋书法家', '字逸少', '世称书圣', '行书遒美飘逸'],
      '永和九年歲在癸丑暮春之初會于會稽山陰之蘭亭修禊事也群賢畢至少長咸集此地有崇山峻嶺茂林修竹又有清流激湍映帶左右引以為流觴曲水'],
  ];
  const column = (ctx, str, x, y, step) => {
    [...str].forEach((ch, i) => ctx.fillText(ch, x, y + step * i));
  };
  function portrait(ctx, index) {
    ctx.save();
    ctx.translate(15, 26);
    const ink = (path, color = '#302d27') => {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path));
    };
    // 衣褶、交领、巾帽、眉眼与须髯分笔勾画，五人各用不同冠形。
    ink('M0 166 Q5 118 23 112 L42 100 73 98 Q98 107 104 166Z', '#615c50');
    ink('M11 162 Q27 135 25 117 L46 103 77 112 93 165Z', '#8f8776');
    ink('M29 111 L42 97 63 126 79 103 88 113 55 165 46 165 56 139Z', '#eee5d1');
    ink('M19 162 Q21 132 37 126 L26 139 24 161 M75 160 L87 132 80 161');
    ink('M31 58 Q30 27 64 32 Q92 37 84 83 L75 103 48 112 33 88Z');
    ink('M39 62 Q54 49 79 55 L84 76 79 94 68 106 48 93 44 81 Q30 79 39 62Z', '#e6d5b5');
    ink([
      'M23 61 Q24 13 50 10 L83 15 89 54 Q65 47 23 61Z',
      'M31 60 L21 36 33 8 74 6 85 52Z',
      'M27 61 L32 14 50 22 74 4 83 20 90 55Z',
      'M4 55 L27 44 Q24 14 58 16 Q84 17 86 44 L104 47 101 55 49 52 10 62Z',
      'M16 113 Q26 70 25 44 L48 29 Q32 2 57 3 Q78 4 68 28 L92 48 48 55Z',
    ][index]);
    ink('M31 48 Q52 36 80 44 Q57 42 31 52 M40 37 Q50 29 63 29 L48 34Z', '#868071');
    ink('M48 65 Q54 59 66 64 L49 67 M72 63 Q81 58 84 63 L73 65 M51 69 L63 68 57 71 M74 69 L82 67 78 70 M69 66 L74 82 65 81 71 79');
    ink('M46 79 Q51 98 69 95 L82 88 Q78 122 59 140 Q56 121 46 117Z', index === 3 ? '#777063' : '#39352e');
    ink('M42 94 Q56 84 69 85 Q80 83 90 92 L70 88 63 92Z M57 94 L73 92 67 96Z');
    ctx.strokeStyle = 'rgba(45,39,30,0.55)';
    for (let i = 0; i < 13; i++) {
      ctx.beginPath();
      ctx.moveTo(48 + 2.5 * i, 93 + rand() * 6);
      ctx.quadraticCurveTo(54 + i * 2, 117, 47 + i * 2 + rand() * 7, 125 + index * 4 + rand() * 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  const sand = makeMat({ color: 0xd7be8c, roughness: 0.89 });
  // 凹底、边框和画芯的正面依次位于 Z=33.68、33.65、33.625。
  box(sand, -55.02, -51.02, 33.68, 33.72, 0.96, 2.28);
  for (const x of [-55.02, -51.08]) box(cream, x, x + 0.06, 33.65, 33.68, 0.96, 2.28);
  for (const y of [0.96, 2.22]) box(cream, -54.96, -51.08, 33.65, 33.68, y, y + 0.06);
  masters.forEach(([name, work, bio, verse], i) => {
    const map = makeSignDataTexture(256, 448, (ctx, w, h) => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f7eed7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#a28355';
      ctx.lineWidth = 3;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.strokeRect(11, 11, 234, 196);
      portrait(ctx, i);
      ctx.fillStyle = '#2b2620';
      ctx.font = 'bold 36px ' + script;
      ctx.fillText(name, 178, 57, 106);
      ctx.fillStyle = '#ae3928';
      ctx.fillRect(210, 80, 20, 21);
      ctx.font = '15px ' + script;
      ctx.fillStyle = '#ffe3b9';
      ctx.fillText(name[0], 220, 91);
      ctx.fillStyle = '#574632';
      ctx.font = '17px "KaiTi", serif';
      bio.forEach((line, row) => ctx.fillText(line, 178, 115 + row * 23));
      ctx.fillStyle = '#714833';
      ctx.fillRect(11, 214, 234, 222);
      ctx.fillStyle = '#edd4a5';
      ctx.font = 'bold 21px ' + script;
      ctx.fillText('《' + work + '》', 128, 233);
      ctx.font = '18px ' + script;
      const rows = Math.ceil(verse.length / 9);
      for (let j = 0; j < 9; j++) {
        column(ctx, verse.slice(j * rows, (j + 1) * rows), 226 - j * 24.5, 264, 164 / (rows - 1));
      }
      for (let n = 0; n < 2700; n++) {
        ctx.fillStyle = n % 2 ? 'rgba(253,225,177,0.19)' : 'rgba(64,29,16,0.22)';
        ctx.fillRect(12 + rand() * 230, 215 + rand() * 219, 1 + rand() * 2, 1);
      }
    });
    const x = -51.50 - i * 0.76;
    box(cream, x - 0.35, x + 0.35, 33.65, 33.68, 1.04, 2.20);
    addNoticeFace(corner, makeMat({ map, roughness: 0.88 }), x, 1.62, 33.625, 0.66, 1.12, Math.PI);
  });

  // 东向长卷：右起七列、落款侧七列，中间留出泼墨和飞白。
  const scroll = makeSignDataTexture(1024, 448, (ctx, w, h) => {
    ctx.fillStyle = '#ebdab0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(119,76,40,0.11)' : 'rgba(255,250,220,0.27)';
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1);
    }
    ctx.strokeStyle = '#866839';
    for (const d of [8, 15]) {
      ctx.lineWidth = d === 8 ? 4 : 1.5;
      ctx.strokeRect(d, d, w - d * 2, h - d * 2);
    }
    const lines = [
      '永和九年歲在癸丑暮春之初', '會于會稽山陰之蘭亭修禊事也', '群賢畢至少長咸集此地有崇山',
      '峻嶺茂林修竹又有清流激湍', '映帶左右引以為流觴曲水列坐', '其次雖無絲竹管弦之盛一觴一詠',
      '亦足以暢敘幽情是日也天朗氣清', '惠風和暢仰觀宇宙之大俯察品類',
      '之盛所以遊目騁懷足以極視聽之', '娛信可樂也夫人之相與俯仰一世',
      '或取諸懷抱悟言一室之內或因寄', '所託放浪形骸之外雖趣舍萬殊',
      '靜躁不同當其欣於所遇暫得於己', '快然自足不知老之將至',
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px ' + script;
    ctx.fillStyle = '#352d24';
    lines.forEach((line, i) => column(ctx, line, (i < 7 ? 971 : 329) - (i % 7) * 46, 45, 27.4));
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.09);
    ctx.fillStyle = '#191815';
    ctx.beginPath();
    for (let i = 0; i < 150; i++) {
      const a = i * tau / 150, r = 140 + Math.sin(a * 5) * 8 + rand() * 14;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.09);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 310; i++) {
      const a = rand() * tau, r = 131 + rand() * 36;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 5 ? '#181613' : '#ead8ad';
      ctx.fillRect(r, -rand() * 25, 0.5 + rand() * 2.5, 6 + rand() * 42);
      ctx.restore();
    }
    const gilding = ctx.createLinearGradient(0, -125, 0, 125);
    gilding.addColorStop(0, '#ffe192');
    gilding.addColorStop(0.5, '#dba94c');
    gilding.addColorStop(1, '#f6ce70');
    ctx.font = 'bold 244px ' + script;
    ctx.fillStyle = gilding;
    ctx.fillText('書', 0, 7);
  });
  box(sand, -55.12, -55.08, 30.16, 33.42, 0.96, 2.28);
  box(cream, -55.08, -55.05, 30.19, 33.39, 0.99, 2.25);
  addNoticeFace(corner, makeMat({ map: scroll, roughness: 0.87 }), -55.025, 1.62, 31.79, 3.14, 1.20, halfPi);

  // 两坡在内角沿 45° 对缝。局部原点为共同滴水角，t 从檐口向墙背增加。
  const slate = makeMat({ color: 0x38474c, roughness: 0.86 });
  const tile = makeMat({ color: 0x53656a, roughness: 0.69 });
  const run = 0.68, rise = 0.135;
  const pitch = Math.atan2(rise, run);
  const rib = new THREE.CylinderGeometry(0.066, 0.066, 1, 12, 1, false, -halfPi, Math.PI);
  const disc = new THREE.CylinderGeometry(0.054, 0.054, 0.024, 16);
  function eave(east, span, count) {
    const group = new THREE.Group();
    group.name = east ? 'CultureCorner_EastEave' : 'CultureCorner_NorthEave';
    group.position.set(-54.76, 2.40, 33.36);
    group.rotation.y = east ? -halfPi : 0;
    corner.add(group);
    const sign = east ? -1 : 1;
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(sign * span, 0);
    profile.lineTo(sign * span, -run);
    // 东向檐止于 Z=33.70，余下的墙厚由北向檐封口。
    const back = east ? 0.34 : run;
    profile.lineTo(-sign * back, -run);
    profile.lineTo(-sign * back, -0.34);
    if (!east) profile.lineTo(-0.34, -0.34);
    profile.closePath();
    const plate = new THREE.ExtrudeGeometry(profile, { depth: 0.062, bevelEnabled: false });
    plate.rotateX(-halfPi);
    plate.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, rise / run));
    const base = new THREE.Mesh(plate, slate);
    base.castShadow = true;
    group.add(base);

    const ribs = [], ends = [];
    for (let i = 0; i < count; i++) {
      const x = sign * (i + 0.5) * span / count;
      ribs.push({
        position: [x, 0.058 + rise / 2, run / 2 + 0.015],
        rotation: [pitch - halfPi, 0, 0],
        scale: [1, (run - 0.03) / Math.cos(pitch), 1],
      });
      ends.push({ position: [x, 0.055, 0.012], rotation: [halfPi, 0, 0] });
    }
    addInstancedBatch(group, group.name + '_Ribs', rib, tile, ribs, { castShadow: true });
    addInstancedBatch(group, group.name + '_Drips', disc, slate, ends);
  }
  eave(false, 4.00, 20);
  eave(true, 3.54, 18);
  box(slate, -55.44, -50.80, 33.74, 34.04, 2.52, 2.68);
  box(cream, -55.44, -50.76, 33.74, 34.12, 2.68, 3.34);
  box(concrete, -55.44, -50.76, 33.74, 34.12, 3.34, 3.44);

  // 瓦脊北端挑起，吻兽的卷尾、兽首和耳角沿挑脊收尖。
  const ridge = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-55.22, 2.59, 30.31), new THREE.Vector3(-55.18, 2.61, 30.01),
    new THREE.Vector3(-55.12, 2.68, 29.82), new THREE.Vector3(-55.11, 2.85, 29.74),
  ]);
  put(new THREE.TubeGeometry(ridge, 14, 0.061, 8, false), tile, 0, 0, 0);
  put(new THREE.TorusGeometry(0.068, 0.025, 8, 16, 1.75 * Math.PI), tile, -55.14, 2.73, 29.98).rotation.y = halfPi;
  put(new THREE.SphereGeometry(0.091, 12, 8), slate, -55.11, 2.84, 29.77).scale.z = 1.26;
  for (const x of [-55.16, -55.06]) {
    put(new THREE.ConeGeometry(0.035, 0.105, 7), tile, x, 2.94, 29.80).rotation.x = 0.35;
    put(new THREE.SphereGeometry(0.017, 8, 6), cream, x, 2.86, 29.685);
  }
  box(white, -55.27, -55.17, 29.60, 29.90, 2.32, 2.40);
  put(new THREE.CylinderGeometry(0.057, 0.126, 0.115, 18), white, -55.22, 2.265, 29.67);
  put(new THREE.SphereGeometry(0.115, 20, 12, 0, tau, halfPi, halfPi), white, -55.22, 2.21, 29.67);
  const lens = makeMat({ color: 0x20333e, roughness: 0.55 });
  put(new THREE.SphereGeometry(0.054, 14, 10), lens, -55.168, 2.152, 29.60);

  // 挑檐与女儿墙的交接处只保留一块压顶，顶线齐平至 3.44m。
  outsideOpening(-50.84, -47.88, 33.46, 36.10,
    { minX: -50.84, maxX: -50.76, minZ: 33.74, maxZ: 34.12 },
    (x0, x1, z0, z1) => box(concrete, x0, x1, z0, z1, 2.94, 3.44));
  const glaze = makeMat({ roughness: 0.29, map: makeSignDataTexture(500, 324, (ctx, w, h) => {
    ctx.fillStyle = '#c5cdcf';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fcfdfb';
    for (let x = 0; x < w; x += 100) for (let y = 0; y < h; y += 162) {
      ctx.fillRect(x + 1, y + 1, 98, 160);
    }
  }) });
  box([white, white, white, white, glaze, glaze], -50.80, -49.15, 33.54, 33.74, 0.08, 1.16, true);
  box(concrete, -49.15, -47.90, 33.46, 35.80, 0.08, 0.28);
  box(white, -50.80, -47.90, 35.80, 36.10, 0.08, 2.94, true);
  box(white, -48.05, -47.90, 33.76, 35.80, 0.28, 2.94, true);

  // 网面保留透明孔隙，藤茎画在网丝上；叶柄与下方实例共用八条垂线。
  const stem = (i, v) => (i + 0.5) / 8 + 0.016 * Math.sin(i * 3 + v * 12);
  const wire = makeMat({
    side: THREE.DoubleSide, roughness: 0.72, alphaTest: 0.32,
    map: makeSignDataTexture(512, 512, (ctx, w, h) => {
      ctx.strokeStyle = '#69746f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = -w; x <= w; x += 44) {
        ctx.moveTo(x, 0); ctx.lineTo(x + w, h);
        ctx.moveTo(x, h); ctx.lineTo(x + w, 0);
      }
      ctx.stroke();
      ctx.strokeStyle = '#52763a';
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        for (let y = 0; y <= h; y += 8) ctx.lineTo(stem(i, y / h) * w, y);
        ctx.stroke();
      }
    }),
  });
  const leafMat = makeMat({
    roughness: 0.84, side: THREE.DoubleSide, alphaTest: 0.45,
    map: makeSignDataTexture(128, 160, (ctx) => {
      const leaf = new Path2D('M64 24 C27 -20 0 17 7 59 Q12 98 64 157 Q111 109 121 57 C130 20 101 -20 64 24Z');
      const shading = ctx.createLinearGradient(0, 0, 128, 0);
      shading.addColorStop(0, '#b3c385');
      shading.addColorStop(0.48, '#faffd6');
      shading.addColorStop(0.52, '#c2d999');
      shading.addColorStop(1, '#92ad77');
      ctx.fillStyle = shading;
      ctx.fill(leaf);
      ctx.clip(leaf);
      ctx.strokeStyle = 'rgba(245,255,189,0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(64, 21); ctx.lineTo(64, 154);
      for (let y = 31; y < 127; y += 19) for (const side of [-1, 1]) {
        ctx.moveTo(64, y);
        ctx.quadraticCurveTo(64 + 31 * side, y + 5, 64 + 55 * side, y + 32);
      }
      ctx.stroke();
    }),
  });
  const leafGeo = new THREE.PlaneGeometry(0.215, 0.27, 4, 4);
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.034 - Math.abs(pos.getX(i)) * 0.31);
  leafGeo.translate(0, -0.095, 0);
  leafGeo.computeVertexNormals();
  const greens = [0xbed84d, 0x8fcc52, 0x54ad56, 0x349863, 0x66bb47].map(c => new THREE.Color(c));

  function trellis(name, x, z, yaw, width) {
    const panel = new THREE.Group();
    panel.name = 'CultureCorner_' + name;
    panel.position.set(x, 1.16, z);
    panel.rotation.y = yaw;
    corner.add(panel);
    const inner = width - 0.08;
    for (const s of [-1, 1]) {
      landmarkBox(panel, metal, s * (width - 0.04) / 2, 0.89, 0, 0.04, 1.78, 0.06);
      landmarkBox(panel, metal, 0, 0.89 + s * 0.87, 0, inner, 0.04, 0.06);
    }
    addNoticeFace(panel, wire, 0, 0.89, 0, inner, 1.70);
    const leaves = [];
    for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) {
      const v = (j + 0.04 + 0.42 * rand()) / 9;
      const scale = 0.76 + rand() * 0.44;
      leaves.push({
        position: [(stem(i, v) - 0.5) * inner, 1.74 - v * 1.70, 0.025 + rand() * 0.045],
        rotation: [-rand() * 0.28, rand() * 0.6 - 0.3, ((i + j) % 2 ? 1 : -1) * (0.26 + rand() * 0.65)],
        scale: [scale, scale, scale],
      });
    }
    const foliage = addInstancedBatch(panel, panel.name + '_Pothos', leafGeo, leafMat, leaves, { receiveShadow: false });
    leaves.forEach((_, i) => foliage.setColorAt(i, greens[Math.floor(rand() * greens.length)]));
    if (foliage?.instanceColor) foliage.instanceColor.needsUpdate = true;
  }
  trellis('PorchFront', -49.975, 33.61, Math.PI, 1.65);
  trellis('PorchSide', -48.09, 34.78, -halfPi, 1.88);

  // 西裙房止于附楼北墙前 4cm；南背衬绕开附楼东北角，向东也留 4cm。
  box(white, -58.50, -55.44, 29.88, 34.21, 0.08, 3.34, true);
  box(concrete, -58.50, -55.44, 29.88, 34.21, 3.34, 3.44);
  outsideOpening(-55.44, -50.80, 34.04, 36.10,
    { minX: -55.44, maxX: -55.21, minZ: 34.21, maxZ: 36.10 },
    (x0, x1, z0, z1) => {
      box(white, x0, x1, z0, z1, 0.08, 2.68, true);
      // 女儿墙占去前侧 8cm，挑檐占去东侧 4cm。
      const z = Math.max(z0, 34.12);
      box(white, x0, x1, z, z1, 2.68, 2.94);
      box(white, x0, -50.84, z, z1, 2.94, 3.34);
      box(concrete, x0, -50.84, z, z1, 3.34, 3.44);
    });

  const aluminum = makeMat({ color: 0xfafbf9, roughness: 0.58, metalness: 0.26 });
  const glass = makeMat({ color: 0xadd6c3, roughness: 0.76 });
  glass.userData._isWindowGlass = true;
  for (const x of [-57.67, -56.27]) {
    box(glass, x - 0.54, x + 0.54, 29.85, 29.88, 1.28, 2.40);
    for (const dx of [-0.57, 0.57]) box(aluminum, x + dx - 0.03, x + dx + 0.03, 29.79, 29.88, 1.28, 2.40);
    for (const y of [1.22, 2.40]) box(aluminum, x - 0.60, x + 0.60, 29.79, 29.88, y, y + 0.06);
    box(aluminum, x - 0.022, x + 0.022, 29.81, 29.85, 1.28, 2.40);
    box(concrete, x - 0.64, x + 0.64, 29.74, 29.88, 1.16, 1.22);
  }

  // 北立面右下角的双口消火栓：底法兰、阀杆帽、两侧接扣和六角堵头。
  const red = makeMat({ color: 0xc62f23, roughness: 0.56, metalness: 0.24 });
  const hx = -58.12, hz = 29.60;
  const valve = (mat, dx, y, r, length, segments = 16) => {
    const piece = put(new THREE.CylinderGeometry(r, r, length, segments), mat, hx + dx, y, hz);
    if (dx) piece.rotation.z = halfPi;
  };
  valve(red, 0, 0.21, 0.157, 0.12);
  valve(red, 0, 0.53, 0.105, 0.56);
  valve(red, 0, 0.79, 0.135, 0.055);
  put(new THREE.SphereGeometry(0.12, 16, 8, 0, tau, 0, halfPi), red, hx, 0.81, hz);
  valve(metal, 0, 0.94, 0.046, 0.06, 6);
  for (const s of [-1, 1]) {
    valve(red, s * 0.14, 0.61, 0.071, 0.15);
    valve(metal, s * 0.212, 0.61, 0.083, 0.046);
    valve(red, s * 0.252, 0.61, 0.073, 0.042, 6);
    valve(metal, s * 0.28, 0.61, 0.024, 0.028, 6);
  }
  addCollider?.(hx - 0.29, hx + 0.29, hz - 0.16, hz + 0.16);

  batchLandmarkBoxes(corner);
}

// 书法角陈设：台上构件共用砖面标高，路障单独落在广场上。
function buildCultureCornerFurnishings(grp, addCollider) {
  const { topY } = CULTURE_CORNER_DECK;
  const cx = -52.28, cz = 31.12;
  const tau = Math.PI * 2;
  const put = (parent, name, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'CultureCorner_' + name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const lathe = (profile, segments) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);

  // 固定斑点的种子；同一组石桌、凳子共用石材纹理。
  let seed = 3112;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function grain(ctx, w, h, count, size, dark, light) {
    for (let i = 0; i < count; i++) {
      const d = 0.5 + rand() * size;
      ctx.fillStyle = rand() < 0.6 ? dark : light;
      ctx.fillRect(rand() * w, rand() * h, d, d * (0.5 + rand()));
    }
  }

  // 一条连续截面从外脚翻过池沿再回到内壁，底部开口贴砖，不叠底面。
  const concrete = makeMat({ roughness: 0.94, map: makeSignDataTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#bcbab1';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rand() * w, y = rand() * h, r = 5 + rand() * 42;
      const wash = ctx.createRadialGradient(x, y, 0, x, y, r);
      wash.addColorStop(0, i % 3 ? 'rgba(82,82,71,0.29)' : 'rgba(255,254,241,0.62)');
      wash.addColorStop(1, 'rgba(180,178,166,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const damp = ctx.createLinearGradient(0, h, 0, h * 0.81);
    damp.addColorStop(0, 'rgba(70,70,49,0.54)');
    damp.addColorStop(1, 'rgba(81,80,61,0)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, 5600, 1.2, '#534d4436', '#fffff063');
  }) });
  const basin = lathe([
    [0.675, 0], [0.686, 0.035], [0.714, 0.483], [0.72, 0.504], [0.72, 0.53],
    [0.71, 0.54], [0.62, 0.54], [0.61, 0.53], [0.61, 0.49], [0.61, 0.36],
  ], 64);
  // 按剖面弧长分配贴图，避免潮痕被挤在底边或拉到整面池壁。
  const profile = basin.parameters.points;
  const distances = [0];
  for (let i = 1; i < profile.length; i++) {
    distances.push(distances[i - 1] + profile[i].distanceTo(profile[i - 1]));
  }
  const basinUV = basin.attributes.uv;
  for (let i = 0; i < basinUV.count; i++) {
    basinUV.setY(i, distances[i % profile.length] / distances[profile.length - 1]);
  }
  put(grp, 'CircularConcreteBasin', basin, concrete, cx, topY, cz).receiveShadow = true;
  const soil = makeMat({ roughness: 1, map: makeSignDataTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#493427';
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, 6200, 2.6, '#251b15b0', '#9973509c');
  }) });
  const earth = put(grp, 'Soil', new THREE.CircleGeometry(0.615, 64), soil, cx, 0.72, cz);
  earth.rotation.x = -Math.PI / 2;
  earth.receiveShadow = true;
  addCollider?.(cx - 0.65, cx + 0.65, cz - 0.65, cz + 0.65);

  const bark = makeMat({ roughness: 0.96, map: makeSignDataTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#59412f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 215; i++) {
      let x = rand() * w, y = rand() * (h + 100) - 100;
      const depth = 0.7 + rand() * 3.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 10; j++) {
        x += (rand() - 0.5) * 5;
        y += 2 + rand() * 13;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#b7946959';
      ctx.lineWidth = depth + 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#241910ac';
      ctx.lineWidth = depth;
      ctx.stroke();
    }
    grain(ctx, w, h, 2600, 1.5, '#24160e68', '#c69b644d');
  }) });
  bark.map.wrapT = THREE.RepeatWrapping;
  // 以池心为水平原点。沿曲线法向收缩各截面，交换管道 UV 让裂纹顺着枝干。
  function limb(name, points, r0, r1, steps = 12) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, steps, r0, r0 > 0.2 ? 20 : 12, false);
    const { position, normal, uv } = geo.attributes;
    const repeats = curve.getLength() / (tau * r0);
    for (let i = 0; i < position.count; i++) {
      const t = uv.getX(i), dr = (r1 - r0) * t;
      position.setXYZ(i, position.getX(i) + dr * normal.getX(i),
        position.getY(i) + dr * normal.getY(i), position.getZ(i) + dr * normal.getZ(i));
      uv.setXY(i, uv.getY(i), t * repeats);
    }
    put(grp, name, geo, bark, cx, 0, cz);
  }
  limb('OldTreeTrunk', [[0, 0.70, 0], [0, 0.86, 0], [-0.11, 1.43, -0.08],
    [-0.34, 2.12, -0.06], [-0.42, 2.68, -0.12], [-0.52, 3.15, -0.14]], 0.30, 0.23, 24);
  put(grp, 'TreeFork', new THREE.SphereGeometry(0.235, 18, 12), bark, cx - 0.52, 3.15, cz - 0.14);
  const branches = [
    [[-0.47, 2.95, -0.12], [-0.85, 3.55, -0.02], [-1.54, 4.02, 0.39], [-2.31, 4.95, 0.72]],
    [[-0.52, 3.08, -0.14], [-0.30, 3.74, -0.54], [0.36, 4.26, -0.94], [0.83, 4.95, -1.37]],
    [[-0.51, 3.12, -0.10], [-0.28, 3.83, 0.38], [0.18, 4.22, 1.25], [0.48, 4.91, 2.02]],
  ];
  for (const points of branches) limb('MainBranch', points, 0.16, 0.08);
  // 次枝根部直接引用主枝控制点，分两级向外挑开。
  for (const [root, elbow, tip] of [
    [branches[0][2], [-2.03, 4.59, -0.27], [-2.68, 5.37, -0.79]],
    [branches[0][3], [-2.48, 5.23, 1.23], [-2.41, 5.74, 1.97]],
    [branches[1][1], [-0.65, 4.54, -1.20], [-1.16, 5.54, -1.82]],
    [branches[1][2], [1.01, 4.73, -0.56], [1.67, 5.63, 0.18]],
    [branches[2][1], [-0.70, 4.97, 0.60], [-0.46, 6.24, 0.35]],
    [branches[2][2], [-0.24, 4.81, 1.96], [-0.93, 5.39, 2.54]],
  ]) limb('SecondaryBranch', [root, elbow, tip], 0.083, 0.031, 8);

  // 外缘疏、内膛密，按共享多面体的实际半高限制冠下净空，叶序与画布是否可用无关。
  const leafGeo = createCampusPixelCanopyGeometry();
  const leaves = [], colors = [];
  seed = 5228;
  for (const [count, radius, y, offset, palette] of [
    [15, 2.32, 5.15, 0.18, [0x305c32, 0x416729, 0x567635]],
    [10, 1.08, 5.54, 0.43, [0x315734, 0x456b30, 0x587932]],
    [12, 1.91, 6.25, 0.35, [0x537634, 0x688537, 0x467438]],
    [6, 1.03, 7.01, 0.09, [0x75973e, 0x8ca94b, 0x649038]],
    [1, 0, 8.15, 0, [0x87a849]],
  ]) {
    for (let i = 0; i < count; i++) {
      const angle = offset + (i + rand() * 0.42) * tau / count;
      const reach = radius * (0.91 + rand() * 0.18);
      const ry = 0.59 + rand() * 0.30;
      const cy = count === 1 ? y - ry : Math.max(4.35 + ry, y + rand() * 0.42 - 0.21);
      leaves.push({
        position: [-0.63 + reach * Math.cos(angle), cy, 0.44 + reach * Math.sin(angle)],
        rotation: [0, rand() * tau, 0],
        scale: [1.10 + rand() * 0.56, ry / leafGeo.boundingBox.max.y, 0.93 + rand() * 0.44],
      });
      colors.push(new THREE.Color(palette[Math.floor(rand() * palette.length)]));
    }
  }
  const canopy = addInstancedBatch(grp, 'CultureCorner_OldTreeCanopy', leafGeo,
    makeMat({ roughness: 0.95, flatShading: true }), leaves, { castShadow: true, receiveShadow: false });
  canopy.position.set(cx, 0, cz);
  colors.forEach((color, i) => canopy.setColorAt(i, color));
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;

  function graniteTexture(fret) {
    const tex = makeSignDataTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#cbc9c3';
      ctx.fillRect(0, 0, w, h);
      grain(ctx, w, h, fret ? 750 : 12500, fret ? 6 : 1.6, '#5d5d5a8c', '#ffffffe0');
      if (!fret) return;
      // 托枋上的连续方回纹：浅色凿口与暗槽错开，首尾在同一高度相接。
      ctx.beginPath();
      ctx.moveTo(0, 220);
      for (const [u, v] of [[36, 220], [36, 36], [212, 36], [212, 168],
        [124, 168], [124, 112], [163, 112], [163, 78], [79, 78], [79, 220], [256, 220]]) {
        ctx.lineTo(u, v);
      }
      ctx.lineWidth = 15;
      ctx.strokeStyle = '#f3f0e5';
      ctx.stroke();
      ctx.translate(0, -5);
      ctx.strokeStyle = '#78786e';
      ctx.stroke();
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  const granite = makeMat({ map: graniteTexture(false), roughness: 0.84 });
  const fret = makeMat({ map: graniteTexture(true), roughness: 0.84 });
  const slab = new THREE.BoxGeometry(1.18, 0.10, 0.48);
  const apron = new THREE.BoxGeometry(1.08, 0.072, 0.432);
  const leg = new THREE.BoxGeometry(0.15, 0.68, 0.40, 5, 5, 5);
  // 托枋上盖及腿的上下封口均隐藏在接合处，直接去掉，避免与桌板或砖面重合。
  for (const geo of [slab, apron, leg]) {
    const { position, normal, uv } = geo.attributes;
    const { width, height, depth } = geo.parameters;
    if (geo !== slab) {
      geo.setIndex(Array.from(geo.index.array).filter(i => geo === leg ? !normal.getY(i) : normal.getY(i) < 1));
      geo.clearGroups();
    }
    for (let i = 0; i < position.count; i++) {
      const side = normal.getX(i) !== 0;
      const w = side ? depth : width, h = normal.getY(i) ? depth : height;
      if (geo === leg && !normal.getY(i)) {
        // 四面共用同一套倒角凹框，边条、斜面与内芯共用顶点。
        const col = Math.round(uv.getX(i) * 5), row = Math.round(uv.getY(i) * 5);
        const edge = side ? 0.036 : 0.019;
        const u = [0, edge, edge + 0.009, w - edge - 0.009, w - edge, w][col];
        const v = [0, 0.048, 0.057, 0.581, 0.590, 0.68][row];
        const inset = col >= 2 && col <= 3 && row >= 2 && row <= 3 ? 0.018 : 0;
        const nx = normal.getX(i), nz = normal.getZ(i);
        position.setXYZ(i, nx * (0.075 - inset) + nz * (u - w / 2), v - h / 2,
          nz * (0.20 - inset) - nx * (u - w / 2));
        uv.setXY(i, u / 0.48, v / 0.48);
      } else {
        const tile = geo === apron ? 0.072 : 0.48;
        uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
      }
    }
  }
  leg.computeVertexNormals();
  const stool = lathe([
    [0.154, 0], [0.16, 0.009], [0.16, 0.036], [0.151, 0.046], [0.132, 0.05],
    [0.137, 0.063], [0.134, 0.074], [0.115, 0.093], [0.105, 0.132], [0.108, 0.168],
    [0.126, 0.198], [0.145, 0.238], [0.15, 0.271], [0.145, 0.305], [0.129, 0.332],
    [0.123, 0.345], [0.139, 0.352], [0.14, 0.367], [0.154, 0.373], [0.16, 0.386],
    [0.16, 0.403], [0.152, 0.414], [0.115, 0.418], [0, 0.42],
  ], 36);
  // 凳面平面投影，防止车削中心把麻点拉成放射线。
  const seatPos = stool.attributes.position;
  for (let i = 0; i < seatPos.count; i++) {
    if (seatPos.getY(i) > 0.41) {
      stool.attributes.uv.setXY(i, 0.5 + seatPos.getX(i) / 0.48, 0.5 + seatPos.getZ(i) / 0.48);
    }
  }
  function placeStoneTableSet(x, z, rotY) {
    const set = new THREE.Group();
    set.name = 'CultureCorner_StoneTableSet';
    set.position.set(x, topY, z);
    set.rotation.y = rotY;
    grp.add(set);
    put(set, 'StoneTableTop', slab, granite, 0, 0.73, 0).receiveShadow = true;
    put(set, 'FretApron', apron, fret, 0, 0.644, 0);
    for (const s of [-1, 1]) {
      put(set, 'StoneTableLeg', leg, granite, s * 0.42, 0.34, 0);
      put(set, 'DrumStool', stool, granite, s * 0.16, 0, s * 0.36).receiveShadow = true;
    }
  }
  placeStoneTableSet(-53.05, 32.86, 0);
  addCollider?.(-53.62, -52.48, 32.62, 33.10);
  placeStoneTableSet(-54.26, 31.82, Math.PI / 2);
  addCollider?.(-54.50, -54.02, 31.25, 32.39);

  const barrier = new THREE.Group();
  barrier.name = 'CultureCorner_GreenRollingBarricade';
  barrier.position.set(-53.85, 0.16, 29.06);
  barrier.rotation.y = -0.22;
  grp.add(barrier);
  const steel = makeMat({ color: 0x1e4238, roughness: 0.54, metalness: 0.36 });
  const warning = makeMat({ roughness: 0.33, metalness: 0.15,
    map: makeSignDataTexture(256, 192, (ctx, w, h) => {
      ctx.fillStyle = '#fffef5';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#db2026';
      for (let x = -h; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 32, 0);
        ctx.lineTo(x + h + 32, h);
        ctx.lineTo(x + h, h);
        ctx.closePath();
        ctx.fill();
      }
    }),
  });
  const pipes = [], sleeves = [];
  const up = new THREE.Vector3(0, 1, 0);
  function pipe(from, to, radius, bands = []) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const axis = b.clone().sub(a);
    const length = axis.length();
    const q = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize());
    const rotation = new THREE.Euler().setFromQuaternion(q).toArray();
    const at = t => a.clone().lerp(b, t).toArray();
    pipes.push({ position: at(0.5), rotation, scale: [radius, length, radius] });
    // 展开后高宽比与贴图一致，绕圆周正好四个周期，斜纹在接缝处连续。
    const r = radius + 0.004;
    for (const t of bands) sleeves.push({ position: at(t), rotation, scale: [r, tau * r * 0.75, r] });
  }
  pipe([-1.14, 1.02, 0], [1.14, 1.02, 0], 0.062, [0.13, 0.38, 0.62, 0.87]);
  for (const side of [-1, 1]) {
    const z = side * 0.22;
    pipe([-1.10, 0.18, z], [1.10, 0.18, z], 0.050, [0.16, 0.5, 0.84]);
    for (const s of [-1, 1]) {
      pipe([s * 1.04, 0.18, z], [s * 1.04, 1.02, 0], 0.044, [0.35, 0.72]);
      // 两个纵向斜面各排一个 W，共用上弦；下弦前后分开形成三角截面。
      const foot = [s * 0.50, 0.18, z];
      pipe(foot, [0, 1.02, 0], 0.037, [0.53]);
      pipe(foot, [s * 0.98, 1.02, 0], 0.037, [0.53]);
    }
  }
  for (const x of [-1.04, 1.04]) pipe([x, 0.18, -0.22], [x, 0.18, 0.22], 0.043);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 24);
  addInstancedBatch(barrier, 'CultureCorner_SteelTruss', tube, steel, pipes, { castShadow: true });
  addInstancedBatch(barrier, 'CultureCorner_WarningSleeves', tube, warning, sleeves, { castShadow: true });

  // 轮轴离广场恰为一个半径，叉片分列胶轮两侧，上方转轴插入底架。
  const rubber = makeMat({ color: 0xf3f1e7, roughness: 0.82 });
  const zinc = makeMat({ color: 0x9da6a4, roughness: 0.43, metalness: 0.65 });
  const wheel = new THREE.CylinderGeometry(0.055, 0.055, 0.042, 24);
  const axle = new THREE.CylinderGeometry(0.014, 0.014, 0.082, 12);
  const swivel = new THREE.CylinderGeometry(0.018, 0.018, 0.044, 12);
  for (const x of [-1.04, 1.04]) for (const z of [-0.22, 0.22]) {
    put(barrier, 'WhiteCaster', wheel, rubber, x, 0.055, z).rotation.x = Math.PI / 2;
    put(barrier, 'CasterAxle', axle, zinc, x, 0.055, z).rotation.x = Math.PI / 2;
    put(barrier, 'CasterSwivel', swivel, zinc, x, 0.145, z);
    landmarkBox(barrier, zinc, x, 0.121, z, 0.052, 0.012, 0.074, true);
    for (const s of [-1, 1]) {
      landmarkBox(barrier, zinc, x, 0.081, z + s * 0.029, 0.035, 0.082, 0.009, true);
    }
  }
  batchLandmarkBoxes(barrier);
  addCollider?.(-55.02, -52.68, 28.66, 29.46);
}

/**
 * 5) 小门（后门）+ 书法角 + 玻璃宣传栏 + 黑红黄移动铁马护栏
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

  buildCultureCornerArchitecture(grp, palette, addCollider);
  buildCultureCornerFurnishings(grp, addCollider);

  for (const bx of [-69.5, -63.0]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.1, 0.28), frameMat);
    board.position.set(bx, baseY + 1.15, 31.6);
    board.castShadow = true;
    grp.add(board);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.5, 0.34), palette.glassMatte);
    glass.position.set(bx, baseY + 1.25, 31.6);
    grp.add(glass);
  }
  addCollider?.(-72.0, -60.5, 31.2, 32.0);

  // 两组铁马西移，避开书法角正面，中间保留 1.8m 人行通口。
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
  for (const bz of [22.2, 27.2]) {
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 3.2), barMat);
    bTop.position.set(-57.2, baseY + 0.96, bz);
    const bMid = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 3.2), barMat);
    bMid.position.set(-57.2, baseY + 0.48, bz);
    grp.add(bTop, bMid);
    for (const dz of [-1.45, 0, 1.45]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 0.08), barFrameMat);
      leg.position.set(-57.2, baseY + 0.525, bz + dz);
      grp.add(leg);
    }
  }

}

/**
 * 6) 校园围墙（北侧运动灯箱文化墙 + 西侧科普浮雕壁画墙 + 东隔离墙）与东南侧校外建筑中性灰体块（“不是四中的建筑”）
 */
// 暖石浅浮雕：卷轴上下压边与几层山水远近叠色，正反两侧共用同一幅画。
function gateReliefPanel() {
  return gatewaySign(1280, 384, (ctx, w, h) => {
    ctx.fillStyle = '#e3d3b7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9b805d';
    ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#bc885f';
    ctx.beginPath();
    ctx.arc(907, 99, 45, 0, 2 * Math.PI);
    ctx.fill();
    for (const [offset, color] of [[0, '#cab696'], [91, '#b89e79'], [161, '#997e5b']]) {
      ctx.beginPath();
      ctx.moveTo(52, 329);
      for (let x = 52; x <= w - 52; x += 4) {
        const t = x + offset * 3;
        const y = 147 + offset + 48 * Math.sin(t / 112) + 23 * Math.cos(t / 45) + 6 * Math.cos(t / 10);
        ctx.lineTo(x, Math.min(329, y));
      }
      ctx.lineTo(w - 52, 329);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    for (const x of [38, w - 60]) {
      ctx.fillStyle = '#967957';
      ctx.fillRect(x, 26, 22, h - 52);
      ctx.fillStyle = '#f0ddbc';
      ctx.fillRect(x + 5, 36, 9, h - 72);
    }
  });
}

function buildGateBoundary(grp, palette, addCollider) {
  const { wallCx, wallW, cornerX, gz, northZ, westX, baseY } = MAIN_GATE_SPEC;
  const startX = wallCx + wallW / 2;
  const span = cornerX - startX, cx = (startX + cornerX) / 2;
  const stone = makeMat({ color: 0xe2d6c2, roughness: 0.90 });
  const cap = makeMat({ color: 0xc1ae95, roughness: 0.84 });
  const yellow = makeMat({ color: 0xffcf2a, emissive: 0xffb720, emissiveIntensity: 0.44 });
  const fence = (name, x0, z0, x1, z1, wallH, top) => {
    addSportsChainlinkSegment(grp, {
      name, x0, z0, x1, z1, baseY: baseY + wallH, height: top - wallH,
      postStep: 3.4, postColor: 0x242c2a,
    });
  };
  // 石碑东端接一整跨书卷浮雕，在 -24 处实砌回折 2m，围网也随墙转角。
  landmarkBox(grp, stone, cx, baseY + 1.30, gz, span, 2.60, 0.46, true);
  const relief = gateReliefPanel();
  for (const side of [-1, 1]) {
    landmarkBox(grp, cap, cx - 0.04, baseY + 1.53, gz + side * 0.275, 4.79, 1.54, 0.09);
    addNoticeFace(grp, relief, cx - 0.04, baseY + 1.53, gz + side * 0.336, 4.68, 1.42, side < 0 ? Math.PI : 0);
  }
  const turnZ = (gz + northZ) / 2;
  landmarkBox(grp, stone, cornerX, baseY + 1.32, turnZ, 0.62, 2.64, gz - northZ, true);
  for (const z of [northZ, gz]) {
    landmarkBox(grp, cap, cornerX, baseY + 1.40, z, 0.76, 2.80, 0.76, true);
    landmarkBox(grp, yellow, cornerX, baseY + 2.34, z - 0.43, 0.42, 1.68, 0.14);
  }
  fence('MainGate_ReliefFence', startX, gz, cornerX, gz, 2.60, 4.50);
  fence('MainGate_ReturnFence', cornerX, gz, cornerX, northZ, 2.64, 4.50);
  buildGatePlanter(grp, startX, cornerX - 0.31, palette.stoneLightGray);
  addCollider?.(startX, cornerX, gz - 1.52, gz + 0.36);
  addCollider?.(cornerX - 0.38, cornerX + 0.38, northZ - 0.50, gz + 0.38);

  // 西端两道墙分别止于门卫室和原科普墙首柱，转角共用一根石柱。
  const x0 = SMALL_GATE_X, endZ = -46;
  landmarkBox(grp, stone, (x0 + westX) / 2, baseY + 1.20, gz, westX - x0, 2.40, 0.40, true);
  landmarkBox(grp, stone, x0, baseY + 1.20, (gz + endZ) / 2, 0.40, 2.40, endZ - gz, true);
  for (let i = 0; i < 4; i++) {
    const x = THREE.MathUtils.lerp(x0, westX, i / 4);
    landmarkBox(grp, cap, x, baseY + 1.30, gz, 0.58, 2.60, 0.58, true);
    if (i > 0) {
      const z = THREE.MathUtils.lerp(gz, endZ, i / 4);
      landmarkBox(grp, cap, x0, baseY + 1.30, z, 0.58, 2.60, 0.58, true);
    }
  }
  fence('MainGate_WestFence', x0, gz, westX, gz, 2.40, 4.20);
  fence('MainGate_ScienceFence', x0, gz, x0, endZ, 2.40, 4.20);
  addCollider?.(x0 - 0.29, westX, gz - 0.29, gz + 0.29);
  addCollider?.(x0 - 0.29, x0 + 0.29, gz, endZ);
}

function buildPerimeterAndOffcampusMassing(parent, palette, { addCollider }) {
  const grp = new THREE.Group();
  grp.name = 'Sanya4_PerimeterAndOffcampus';
  grp.userData.dynamic = true;
  grp.userData.noBuildingFade = true;
  parent.add(grp);

  const baseY = 0.10;
  const wallMat = palette.stoneWarm;
  const pierMat = makeMat({ color: 0x9aa0a8, roughness: 0.86 });

  // A. 校门两翼及北操场文化墙共用转角坐标，北段从 -24 连至 60。
  buildGateBoundary(grp, palette, addCollider);
  const { cornerX, northEndX, northZ } = MAIN_GATE_SPEC;
  const northWall = landmarkBox(grp, wallMat, (cornerX + northEndX) / 2, baseY + 0.875,
    northZ, northEndX - cornerX, 1.75, 0.36, true);
  northWall.name = 'Sanya4_NorthWall';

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
  const baysNorth = 11;
  const step = (northEndX - cornerX) / baysNorth;
  for (let i = 1; i <= baysNorth; i++) {
    const x = cornerX + i * step;
    northWallPiers.push({ position: [x, baseY + 1.025, northZ] });
    landmarkBox(grp, boardWhiteMat, x - step / 2, baseY + 1.02, northZ + 0.24, 6.4, 1.15, 0.08);
    if (i % 2 === 0) {
      landmarkBox(grp, boardWhiteMat, x, baseY + 2.95, northZ + 0.18, 1.15, 1.65, 0.12);
      addNoticeFace(grp, sportPosterMat, x, baseY + 2.95, northZ + 0.254, 1.15, 1.65);
    }
  }
  addInstancedBatch(grp, 'NorthPerimeter_StonePiers', new THREE.BoxGeometry(0.58, 2.05, 0.58), pierMat, northWallPiers);
  addCollider?.(cornerX, northEndX + 0.29, northZ - 0.4, northZ + 0.4);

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
  // 东墙实体北端紧贴横墙南面，碰撞范围延至横墙中线。
  const eastWallNorthZ = -16.79, eastWallSouthZ = 38.0;
  landmarkBox(grp, wallMat, 17.6, baseY + 1.20, (eastWallNorthZ + eastWallSouthZ) / 2,
    0.42, 2.40, eastWallSouthZ - eastWallNorthZ, true);
  addCollider?.(17.39, 17.81, -17.0, 38.0);

  const trackSouthWall = new THREE.Mesh(new THREE.BoxGeometry(43.61, 2.2, 0.42), wallMat);
  trackSouthWall.position.set(39.195, baseY + 1.1, -17.0);
  trackSouthWall.castShadow = true;
  grp.add(trackSouthWall);
  addCollider?.(17.39, 61.0, -17.4, -16.6);

  // D. 东南侧校外建筑（严格遵循 Workflow v4.2 Redline #5：校外仅作极简中性灰体块封边，零装饰零植被）
  const offWest = 20.0;
  const offcampusMat = makeMat({ color: 0xd0d4da, roughness: 0.92, metalness: 0.0 });
  const offcampusTopMat = makeMat({ color: 0xbfc5cd, roughness: 0.94, metalness: 0.0 });
  const offMain = new THREE.Mesh(new THREE.BoxGeometry(40.5, 28.0, 49.0), offcampusMat);
  offMain.name = 'Offcampus_SE_NeutralMassing';
  offMain.position.set(40.25, baseY + 14.0, 11.5);
  offMain.castShadow = true;
  offMain.receiveShadow = true;
  grp.add(offMain);
  const offCrown = new THREE.Mesh(new THREE.BoxGeometry(40.9, 0.8, 49.4), offcampusTopMat);
  offCrown.position.set(40.25, baseY + 28.4, 11.5);
  grp.add(offCrown);
  addCollider?.(offWest, 60.5, -13.5, 36.5);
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
      // 可进入的楼体由定制室内和门墙负责碰撞，解除蓝图整块实心边界。
      addCollider: ['south_dorm', 'west_teaching', 'center_teaching'].includes(bp.id) ? null : addCollider,
    });
    if (bp.id === 'center_teaching') {
      openComplexBlueprintShell(built.group);
    }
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

  // 世界碰撞没有高度维度；将板下柱脚、栏杆与屏幕按原坐标限制在一、二层。
  const lowerBlocks = [];
  const addLowerBlock = (...bounds) => lowerBlocks.push(bounds);
  const gatewayGroundBlocks = [];
  const tiles = gatewayTileMaterial();
  const redRoofMat = makeMat({ color: 0xb5533d, roughness: 0.84, metalness: 0.02 });
  const dormRoofGroup = buildComplexGatewayAndUnifiedRoofs(group, sharedPalette, { addCollider, addLowerBlock, gatewayGroundBlocks, tiles, redRoofMat });
  const complex = buildComplexFirstFloor(group, sharedPalette, { addLowerBlock, tiles });
  const dormFacadeGroup = buildDormitoryNorthFacade(group, sharedPalette, { addCollider });
  const dormitory = buildDormitoryInterior(group, {
    addCollider,
    dormRoofGroup,
    dormExteriorGroups: [dormBlueprintGroup, dormFacadeGroup].filter(Boolean),
  });
  const teaching = buildTeachingFirstFloor(group);
  buildGrandPodiumAndFlags(group, sharedPalette, { addCollider, addLowerBlock, addBlock3F: complex.addBlock3F, redRoofMat });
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
      const complexChanged = complex.update(player);
      showDormAC(dormFacadeGroup.visible);
      return dormChanged || teachingChanged || complexChanged;
    },
    isBlocked: (...args) => {
      const [x, z, r = 0, y = 0.10] = args;
      if (y < 7.8) {
        for (const [x0, x1, z0, z1] of lowerBlocks) {
          if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) return true;
        }
      }
      if (y < 4.5) {
        // 党建墙长凳与东西台阶挡墙只属于一层门厅，二层连廊保持全宽畅通。
        if (x + r > -47.25 && x - r < -46.77 && z + r > -0.60 && z - r < 12.40) return true;
        for (const [x0, x1, z0, z1] of gatewayGroundBlocks) {
          if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) return true;
        }
      }
      return complex.isBlocked(x, z, r, y) || dormitory.isBlocked(...args) || teaching.isBlocked(...args);
    },
  };
}
