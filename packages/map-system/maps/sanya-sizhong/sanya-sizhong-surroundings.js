/**
 * Track B — 三亚市第四中学（解放四路主校区）零缝隙场地、田径场、双联四色篮球场、热带树木与车辆 (sanya-sizhong-surroundings.js · v2.0)
 *
 * 严格遵循 Workflow v4.2 模板血统锁：
 *   - 单一真源 2D 场地编译（`compileSitePlanToThree`）：CAMPUS_LAWN_MAT / CAMPUS_ASPHALT_MAT / CAMPUS_CURB_GRAY_MAT / CAMPUS_HEDGE_MAT
 *   - 200m 砖红塑胶跑道 + 足球场 + 羽毛球场 + 北侧体育围网复用 `campus-sports-kit.js`
 *   - 双联四色室外篮球场（砖红边框 + 翡翠绿主场 + 亮天蓝三分内区 + 深碳灰油漆区 + 红中圈）+ 4 座深绿色斜臂液压篮球架 + 南北绿色三级阶梯看台（1:1 还原图 1 & 图 14 俯拍！）
 *   - 树木复用 `createCozyTreeGroup`，车辆复用 `createCampusCar` + `addCampusBikesBatch`
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import {
  SITE_CLASS,
  compileSitePlanToThree,
  createSiteGroundSampler,
} from '../../../world-kits/src/campus-site-compiler.js';
import { createPrefabKitBuilder } from '../../../world-kits/src/campus-prefab-kit.js';
import { createCozyTreeGroup } from '../../../world-kits/src/campus-cozy-trees.js';
import {
  addStandardTrackStadium,
  addStandardTennisCourt,
  addSportsChainlinkSegment,
} from '../../../world-kits/src/campus-sports-kit.js';
import { CAMPUS_CURB_GRAY_MAT } from '../../../world-kits/src/campus-materials.js';
import { createCampusCar, CAMPUS_CAR_PALETTE } from '../../../world-kits/src/campus-cars.js';
import { addCampusBikesBatch, CAMPUS_BIKE_PALETTE, CAMPUS_SCOOTER_PALETTE } from '../../../world-kits/src/campus-bikes.js';
import { PLAN } from './sanya-sizhong-plan.js';
import { SITE_PLAN as SANYA_SIZHONG_SITE_PLAN } from './sanya-sizhong-site-plan.js';
import { SANYA_DORMITORY, getSanyaDormitoryGroundY } from './sanya-sizhong-dormitory.js';
import { getSanyaTeachingGroundY } from './sanya-sizhong-teaching.js';
import { getSanyaComplexGroundY } from './sanya-sizhong-complex.js';

// 花架地台的模型与脚下高度采样共用同一外轮廓。
export const TEACHING_PAVILION_DECK = { x: -45.90, z: -22.0, width: 4.0, depth: 7.0, height: 0.10 };
// 书法角红砖地台与模型、脚下采样共用同一组精确外轮廓。
export const CULTURE_CORNER_DECK = Object.freeze({
  minX: -55.12, maxX: -50.80, minZ: 29.88, maxZ: 33.72, topY: 0.30,
});

// 北门建筑、两侧围墙与连续通行面共用同一组世界坐标，北为 -Z。
export const MAIN_GATE_SPEC = Object.freeze({
  gz: -62.0, baseY: 0.10, gx: -41.6, gateW: 10.0,
  westX: -59.0, guardEastX: -52.6, archEastX: -46.6, archH: 10.2,
  wallCx: -33.2, wallW: 6.8, wallH: 5.6, wallD: 1.05,
  stepMinX: -58.8, stepMaxX: -36.4, steps: 5, toeZ: -64.45,
  hallNorthZ: -62.20, hallSouthZ: -59.80, hallY: 0.48, rampEndZ: -58.40,
  cornerX: -24.0, northZ: -64.0, northEndX: 60.0,
});

function mainGateGroundY(x, z, walkY, sampleGround) {
  const g = MAIN_GATE_SPEC;
  if (x < g.stepMinX || x > g.stepMaxX) return null;
  // 西半幅踏步接草坪，东半幅接广场。仅在两端外侧收掉实际地面与基准面的高差。
  const blend = 0.32;
  if (z < g.toeZ - blend || z > g.rampEndZ + blend) return null;
  if (z < g.toeZ) return THREE.MathUtils.lerp(g.baseY, sampleGround(x, z), (g.toeZ - z) / blend);
  if (z > g.rampEndZ) return THREE.MathUtils.lerp(walkY, sampleGround(x, z), (z - g.rampEndZ) / blend);
  if (z < g.hallNorthZ) {
    return THREE.MathUtils.lerp(g.baseY, g.hallY, (z - g.toeZ) / (g.hallNorthZ - g.toeZ));
  }
  if (z <= g.hallSouthZ) return g.hallY;
  return THREE.MathUtils.lerp(g.hallY, walkY, (z - g.hallSouthZ) / (g.rampEndZ - g.hallSouthZ));
}

// 门洞用世界坐标。面朝南时，+X 是左手的综合楼，-X 是右手的教学楼。
const gatewayBaseY = 0.10;
export const COMPLEX_GATEWAY_SPEC = Object.freeze({
  cx: -44, baseY: 0.10, hallY: 0.85, ceilingY: 4.35,
  westX: -48.5, eastX: -39.5, northZ: -6.8, southZ: 13.2,
  northToeZ: -8.6, northWestX: -46.95, northEastX: -39.65,
  southToeZ: 14.9, southWestX: -47.25, rampX: -41.95, southEastX: -40.75,
  endSteps: 5, wallStartZ: -2, aisleHalf: 3.25,
  sideStartZ: -6.4, sideEndZ: -2.2, pathHalf: 2.35,
  sideRun: 2.05, sideSteps: 6, sideRise: 0.80, topLandingRun: 1.98,
});

// 台体、踏步、碰撞和脚下高度共用世界坐标；stepRun 是整段楼梯的水平长度。
export const PODIUM_AND_FLAG_SPEC = Object.freeze({
  podium: Object.freeze({
    cx: -19.5, cz: -10.3, baseY: 0.10, deckH: 1.05, deckY: 1.15,
    halfW: 9.0, halfD: 3.4, steps: 5, stepRun: 2.10,
    stepMinZ: -13.0, stepMaxZ: -10.2,
  }),
  flagstand: Object.freeze({
    cx: -3.8, cz: -12.0, baseY: 0.10, deckH: 0.64, deckY: 0.74,
    halfW: 2.0, halfD: 1.6, steps: 3, stepRun: 1.05, stairHalfWidth: 0.80,
  }),
});

function gatewayGroundY(x, z) {
  const g = COMPLEX_GATEWAY_SPEC;
  if (z < g.northToeZ || z > g.southToeZ || x < g.westX || x > g.eastX) return null;
  if (z < g.northZ) {
    if (x < g.northWestX || x > g.northEastX) return null;
    return THREE.MathUtils.lerp(g.baseY, g.hallY, (z - g.northToeZ) / (g.northZ - g.northToeZ));
  }
  if (z > g.southZ) {
    if (x < g.southWestX || x > g.southEastX) return null;
    return THREE.MathUtils.lerp(g.hallY, g.baseY, (z - g.southZ) / (g.southToeZ - g.southZ));
  }
  const dx = Math.abs(x - g.cx);
  if (z >= g.wallStartZ && dx > g.aisleHalf) return null;
  if (z >= g.sideStartZ && z <= g.sideEndZ && dx > g.pathHalf) {
    // 每级前缘做连续高度过渡，踏面保持定高；末级提早到顶，
    // 给半径 0.25m 的角色留出靠墙站稳的空间。
    const run = dx - g.pathHalf;
    const tread = g.sideRun / g.sideSteps;
    const level = Math.min(g.sideSteps - 1, Math.floor(run / tread));
    const offset = run - level * tread;
    const blend = level === g.sideSteps - 1 ? g.topLandingRun - level * tread : 0.10;
    return g.hallY + g.sideRise * (level + Math.min(1, offset / blend)) / g.sideSteps;
  }
  return g.hallY;
}

function podiumAndFlagGroundY(wx, wz, walkY) {
  const { podium: p, flagstand: f } = PODIUM_AND_FLAG_SPEC;
  // 对称楼梯按距台沿的距离插值；容差只消除十进制边界相减的浮点误差。
  const eps = 1e-9;
  const px = Math.abs(wx - p.cx) - p.halfW;
  if (px <= eps && Math.abs(wz - p.cz) <= p.halfD + eps) return p.deckY;
  if (px > 0 && px <= p.stepRun + eps && wz >= p.stepMinZ && wz <= p.stepMaxZ) {
    return THREE.MathUtils.lerp(walkY, p.deckY, Math.max(0, 1 - px / p.stepRun));
  }

  const dx = Math.abs(wx - f.cx);
  const dz = Math.abs(wz - f.cz);
  if (dx <= f.halfW + eps && dz <= f.halfD + eps) return f.deckY;
  if (dz <= f.stairHalfWidth + eps && dx <= f.halfW + f.stepRun + eps) {
    return THREE.MathUtils.lerp(walkY, f.deckY, Math.max(0, 1 - (dx - f.halfW) / f.stepRun));
  }
  if (dx <= f.stairHalfWidth + eps && dz <= f.halfD + f.stepRun + eps) {
    return THREE.MathUtils.lerp(walkY, f.deckY, Math.max(0, 1 - (dz - f.halfD) / f.stepRun));
  }
  return null;
}

function makeDataTex(w, h, drawFn) {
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
  tex.anisotropy = 8;
  tex.userData._disposableCampusTex = true;
  tex.needsUpdate = true;
  return tex;
}

function makeMat(opts) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.userData._disposableCampusMat = true;
  return m;
}

// 建筑构件与运动场标线共用，实例矩阵均为父组局部坐标。
export function addInstancedBatch(parent, name, geometry, material, transforms, { castShadow = false, receiveShadow = false } = {}) {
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

/**
 * 构建图 1 & 图 14 实景同款「深绿色单臂斜撑液压篮球架」（钢化玻璃板 + 绿色防撞框 + 橙篮圈 + 白球网）
 */
function buildGreenBasketballHoop(mats) {
  const h = new THREE.Group();
  h.userData.dynamic = true;
  h.userData.noBuildingFade = true;
  h.userData._sportsKit = true;

  const put = (geo, mat, x, y, z, rx = 0, rz = 0, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (rz) m.rotation.z = rz;
    m.castShadow = cast;
    m.userData.noBuildingFade = true;
    m.userData._sportsKit = true;
    h.add(m);
    return m;
  };

  // 重型底座与深绿主立柱 + 黑色防撞海绵包裹
  put(new THREE.BoxGeometry(0.56, 0.14, 0.72), mats.base, 0, 0.07, -0.55, 0, 0, true);
  put(new THREE.BoxGeometry(0.24, 3.25, 0.26), mats.pole, 0, 1.68, -0.45, 0, 0, true);
  put(new THREE.BoxGeometry(0.32, 1.65, 0.34), mats.pad,  0, 1.05, -0.45, 0, 0, false);

  // 标志性深绿斜向前伸悬臂（还原图 1 左侧绿柱斜臂！）
  put(new THREE.BoxGeometry(0.20, 0.22, 1.55), mats.pole, 0, 3.22, 0.25, -0.14, 0, true);
  put(new THREE.BoxGeometry(0.10, 0.10, 1.35), mats.pole, 0, 2.86, 0.22,  0.22, 0, false);

  // 透明玻璃篮板 + 深绿外框 + 白内框
  const boardZ = 1.02;
  const board = put(new THREE.PlaneGeometry(1.76, 1.04), mats.glass, 0, 3.38, boardZ);
  board.userData.skipNormalPass = true;
  put(new THREE.BoxGeometry(1.84, 0.06, 0.05), mats.pole, 0, 3.90, boardZ);
  put(new THREE.BoxGeometry(1.84, 0.08, 0.06), mats.pole, 0, 2.86, boardZ);
  put(new THREE.BoxGeometry(0.06, 1.06, 0.05), mats.pole, -0.89, 3.38, boardZ);
  put(new THREE.BoxGeometry(0.06, 1.06, 0.05), mats.pole,  0.89, 3.38, boardZ);

  // 橙色篮圈 + 白色锥形球网
  const hoopZ = 1.36;
  put(new THREE.BoxGeometry(0.22, 0.14, 0.08), mats.orange, 0, 3.04, boardZ + 0.04);
  put(new THREE.TorusGeometry(0.225, 0.030, 8, 16), mats.orange, 0, 3.00, hoopZ, Math.PI * 0.5);
  const net = put(new THREE.CylinderGeometry(0.21, 0.12, 0.42, 10, 1, true), mats.net, 0, 2.79, hoopZ);
  net.userData.skipNormalPass = true;
  return h;
}

/**
 * 构建 1:1 还原图 1 & 图 14 俯拍的「东西并排双联四色室外篮球场 + 4 座深绿篮架 + 南北绿色三级阶梯看台 + 蓝白板房」
 */
function buildTwinBasketballComplex(sportsGroup, sportsY, baseY, addCollider) {
  const complex = new THREE.Group();
  complex.name = 'Sanya4_TwinFourColorBasketballComplex';
  complex.userData.dynamic = true;
  complex.userData.noBuildingFade = true;
  complex.userData._sportsKit = true;
  sportsGroup.add(complex);

  // 1) 单层高精 1024x352 DataTexture（47.6m x 15.2m，0mm 共面闪烁！）
  // 精准还原四色布局：砖红最外圈 + 翡翠绿三分外区 + 亮天蓝三分内区 + 深碳灰长方形油漆区 + 砖红中圈 + 纤细白线
  const totalW = 47.6; // X: -37.1 .. +10.5
  const totalD = 15.2; // Z:  15.2 .. 30.4
  const cx = -13.3;
  const cz = 22.8;

  const courtTex = makeDataTex(1024, 352, (ctx, W, H) => {
    const px = (mx) => ((mx + totalW * 0.5) / totalW) * W;
    const pz = (mz) => ((mz + totalD * 0.5) / totalD) * H;
    const sx = W / totalW;
    const sz = H / totalD;

    // 底层砖红色跑道/边沿外圈（含两场之间的 2.6m 砖红分隔过道！）
    ctx.fillStyle = '#a44337';
    ctx.fillRect(0, 0, W, H);

    // 绘制东西两块完全相同的标准四色全场（左中心 -11.9m，右中心 +11.9m；每块内场 21.2m x 12.6m）
    const courtL = 21.2;
    const courtW = 12.6;
    const centers = [-11.9, 11.9];

    for (const cOff of centers) {
      const x0 = cOff - courtL * 0.5;
      const x1 = cOff + courtL * 0.5;
      const z0 = -courtW * 0.5;
      const z1 = courtW * 0.5;

      // a) 翡翠绿主场内线底色
      ctx.fillStyle = '#2d8b62';
      ctx.fillRect(px(x0), pz(z0), courtL * sx, courtW * sz);

      // b) 亮天蓝色三分线以内扇形区（左右两半场！）
      const threeR = 5.45;
      const paintL = 4.65;
      const paintW = 4.15;
      const rimOff = 1.25;

      ctx.save();
      ctx.beginPath();
      ctx.rect(px(x0), pz(z0), courtL * sx, courtW * sz);
      ctx.clip();

      for (const side of [-1, 1]) {
        const endX = side === -1 ? x0 : x1;
        const inDir = -side;
        const rimX = endX + inDir * rimOff;

        // 亮天蓝三分线填充区域（圆弧 + 底角直段）
        ctx.fillStyle = '#2780cb';
        ctx.beginPath();
        const straightZ = threeR * 0.90;
        const arcHalfAng = Math.asin(0.90);
        if (side === -1) {
          ctx.moveTo(px(endX), pz(-straightZ));
          ctx.lineTo(px(rimX), pz(-straightZ));
          ctx.arc(px(rimX), pz(0), threeR * sx, -arcHalfAng, arcHalfAng, false);
          ctx.lineTo(px(endX), pz(straightZ));
        } else {
          ctx.moveTo(px(endX), pz(straightZ));
          ctx.lineTo(px(rimX), pz(straightZ));
          ctx.arc(px(rimX), pz(0), threeR * sx, Math.PI - arcHalfAng, Math.PI + arcHalfAng, false);
          ctx.lineTo(px(endX), pz(-straightZ));
        }
        ctx.closePath();
        ctx.fill();

        // 白色三分线描边
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // c) 深碳灰色油漆区（三秒区）+ 白色边界线 + 罚球半圆
        const pMinX = side === -1 ? endX : endX - paintL;
        ctx.fillStyle = '#50555c';
        ctx.fillRect(px(pMinX), pz(-paintW * 0.5), paintL * sx, paintW * sz);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(px(pMinX), pz(-paintW * 0.5), paintL * sx, paintW * sz);

        // 罚球圆（向内实线半圆 + 油漆区内虚线半圆）
        const ftX = endX + inDir * paintL;
        ctx.beginPath();
        ctx.arc(px(ftX), pz(0), 1.55 * sx, 0, Math.PI * 2);
        ctx.stroke();

        // 限制区小半圆
        ctx.beginPath();
        if (side === -1) ctx.arc(px(rimX), pz(0), 1.05 * sx, -Math.PI * 0.5, Math.PI * 0.5);
        else ctx.arc(px(rimX), pz(0), 1.05 * sx, Math.PI * 0.5, Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.restore();

      // d) 砖红色中圈实心圆 + 中线 + 外围白框边线
      ctx.fillStyle = '#a44337';
      ctx.beginPath();
      ctx.arc(px(cOff), pz(0), 1.65 * sx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(px(x0), pz(z0), courtL * sx, courtW * sz);
      ctx.beginPath();
      ctx.moveTo(px(cOff), pz(z0));
      ctx.lineTo(px(cOff), pz(z1));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px(cOff), pz(0), 1.65 * sx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 微颗粒防平滑塑料感
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    let seed = 40421;
    for (let i = 0; i < d.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = (((seed >>> 24) / 255) - 0.5) * 10;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  });

  const sideMat = makeMat({ color: 0x8f3a30, roughness: 0.9 });
  const topMat = makeMat({ map: courtTex, roughness: 0.84, metalness: 0.0 });
  topMat.userData._noUvCheck = true;
  const padMesh = new THREE.Mesh(
    new THREE.BoxGeometry(totalW, 0.055, totalD),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
  );
  padMesh.name = 'Sanya4_TwinBasketballPad';
  padMesh.position.set(cx, sportsY + 0.0275, cz);
  padMesh.receiveShadow = true;
  padMesh.userData.noBuildingFade = true;
  padMesh.userData._sportsKit = true;
  complex.add(padMesh);

  // 2) 4 座深绿色单臂斜撑液压篮球架（中间两座背靠背立于 x = -13.3 砖红分隔带，图 14 俯拍同款！）
  const glassTex = makeDataTex(128, 80, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(218, 238, 246, 0.36)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeRect(w * 0.35, h * 0.46, w * 0.30, h * 0.36);
  });
  const netTex = makeDataTex(32, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= w; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
  });
  const hoopMats = {
    base: makeMat({ color: 0x20272c, roughness: 0.72 }),
    pole: makeMat({ color: 0x1a5f47, roughness: 0.52, metalness: 0.25 }),
    pad:  makeMat({ color: 0x1c2824, roughness: 0.88 }),
    glass: makeMat({ map: glassTex, transparent: true, side: THREE.DoubleSide, roughness: 0.78, metalness: 0.0, depthWrite: false }),
    orange: makeMat({ color: 0xe65c1c, roughness: 0.45, metalness: 0.2 }),
    net: makeMat({ map: netTex, transparent: true, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }),
  };
  hoopMats.glass.userData._noUvCheck = true;
  hoopMats.net.userData._noUvCheck = true;

  const hoopConfigs = [
    { x: -36.25, rotY:  Math.PI * 0.5 }, // 西场西端架
    { x: -14.15, rotY: -Math.PI * 0.5 }, // 西场东端架（中间背靠背左侧）
    { x: -12.45, rotY:  Math.PI * 0.5 }, // 东场西端架（中间背靠背右侧）
    { x:   9.65, rotY: -Math.PI * 0.5 }, // 东场东端架
  ];
  const padTopY = sportsY + 0.055;
  for (const hc of hoopConfigs) {
    const hoop = buildGreenBasketballHoop(hoopMats);
    hoop.position.set(hc.x, padTopY, cz);
    hoop.rotation.y = hc.rotY;
    complex.add(hoop);
  }

  // 3) 南北两侧绿色三级阶梯看台（严格错位前推 0 重叠 0 coplanarH，100% 还原图 1 & 图 14 绿台阶！）
  const bleacherMat = makeMat({ color: 0x5aa36d, roughness: 0.86 });
  const bleacherTopMat = makeMat({ color: 0x6cb77e, roughness: 0.84 });
  const addBleacherRun = (xStart, xEnd, zRear, dirZ) => {
    const len = xEnd - xStart;
    const midX = (xStart + xEnd) * 0.5;
    const heights = [1.02, 0.68, 0.34];
    const stepD = 0.48;
    for (let s = 0; s < 3; s++) {
      const sh = heights[s];
      const sz = zRear + dirZ * (stepD * (s + 0.5));
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(len, sh, stepD - 0.01),
        [bleacherMat, bleacherMat, bleacherTopMat, bleacherMat, bleacherMat, bleacherMat],
      );
      step.position.set(midX, baseY + sh * 0.5, sz);
      step.castShadow = true;
      step.receiveShadow = true;
      step.userData.noBuildingFade = true;
      complex.add(step);
    }
    const zMin = Math.min(zRear, zRear + dirZ * (stepD * 3));
    const zMax = Math.max(zRear, zRear + dirZ * (stepD * 3));
    addCollider?.(xStart, xEnd, zMin, zMax);
  };
  // 北侧贴综合楼南柱廊脚（3 段绿看台，避开穿楼大门洞与东板房！）
  addBleacherRun(-36.2, -25.2, 13.45, +1);
  addBleacherRun(-23.8, -12.8, 13.45, +1);
  addBleacherRun(-11.4,   0.4, 13.45, +1);
  // 连续看台与碰撞共用两入口内缘，各退 20cm 给扶手。
  const [west, east] = SANYA_DORMITORY.entrances;
  addBleacherRun(west.maxX + 0.2, east.minX - 0.2, 32.15, -1);
  addBleacherRun(east.maxX + 0.2, SANYA_DORMITORY.maxX - 0.3, 32.15, -1);

  // 4) 篮球场东北角贴综合楼南墙的蓝白活动板房（图 14 右上角实拍！）
  const cabinWhiteMat = makeMat({ color: 0xeff3f7, roughness: 0.72 });
  const cabinBlueMat = makeMat({ color: 0x2665b8, roughness: 0.55 });
  // 主楼南墙由退台改为 Z=13.2 的直墙，保留板房前沿，屋盖两端各留 3cm。
  const bx = 5.6, bz = 14.2, capHalfD = 0.97;
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.55, 1.8), cabinWhiteMat);
  bBody.position.set(bx, baseY + 1.275, bz);
  bBody.castShadow = true;
  const bCap = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, capHalfD * 2), cabinBlueMat);
  bCap.position.set(bx, baseY + 2.60, bz);
  complex.add(bBody, bCap);
  addCollider?.(bx - 2.7, bx + 2.7, bz - capHalfD, bz + capHalfD);
}

// 用单个截面挤出五级踏步、平台及内坡，交界处没有重叠面或贯穿地坪的竖缝。
function buildMainGateSteps(group, walkY) {
  const g = MAIN_GATE_SPEC;
  const profile = new THREE.Shape();
  profile.moveTo(-g.toeZ, 0.02);
  for (let i = 0; i < g.steps; i++) {
    const y = THREE.MathUtils.lerp(g.baseY, g.hallY, (i + 1) / g.steps);
    const run = (g.hallNorthZ - g.toeZ) / g.steps;
    profile.lineTo(-g.toeZ - i * run, y);
    profile.lineTo(-g.toeZ - (i + 1) * run, y);
  }
  profile.lineTo(-g.hallSouthZ, g.hallY);
  profile.lineTo(-g.rampEndZ, walkY);
  profile.lineTo(-g.rampEndZ, 0.02);
  profile.closePath();
  const geo = new THREE.ExtrudeGeometry(profile, { depth: g.stepMaxX - g.stepMinX, bevelEnabled: false });
  const flight = new THREE.Mesh(geo, makeMat({ color: 0xc9bbaa, roughness: 0.91 }));
  flight.name = 'Sanya4_MainGate_WelcomeSteps';
  flight.rotation.y = Math.PI / 2;
  flight.position.x = g.stepMinX;
  flight.receiveShadow = true;
  flight.userData.noBuildingFade = true;
  group.add(flight);
}

// 编译器的红砖面使用世界米制 UV；本图的该层只覆盖田径场和延长直道。
function makeTrackEpdm() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 8822;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grain = (seed >>> 27) - 16;
    pixels[i] = 0xb6 + grain;
    pixels[i + 1] = 0x4a + grain;
    pixels[i + 2] = 0x3e + grain;
    pixels[i + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.userData._disposableCampusTex = true;
  map.needsUpdate = true;
  const mat = makeMat({ map, roughness: 0.90, metalness: 0.0 });
  mat.name = 'Sanya4_Track_EPDM';
  mat.userData._worldMeterUV = true;
  return mat;
}

function buildTrackExtension(group, brickY, white) {
  // 延长线低于主椭圆，交叠处自然收进弯道外沿，不覆盖原来的八道弧线。
  const z0 = -27.6, z1 = -20.0;
  const lines = Array.from({ length: 7 }, (_, i) => ({
    position: [48.5, brickY + 0.004, THREE.MathUtils.lerp(z0, z1, i / 6)],
    scale: [27.8, 0.006, 0.08],
  }));
  lines.push({ position: [62.45, brickY + 0.004, (z0 + z1) / 2], scale: [0.10, 0.006, z1 - z0 + 0.08] });
  const markings = addInstancedBatch(group, 'Sanya4_Track100m_Lines', new THREE.BoxGeometry(), white, lines);
  markings.userData.noBuildingFade = true;
  markings.userData._sportsKit = true;
}

function buildLongJump(group, turfY, epdm, white) {
  const sandCx = 41.4, sandCz = -42.3;
  const sand = makeMat({ color: 0xdccaa8, roughness: 0.95 });
  const concrete = makeMat({ color: 0xb6b2a8, roughness: 0.90 });
  function part(name, mat, x, z, w, h, d, centerY) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.name = 'Sanya4_LongJump_' + name;
    mesh.position.set(x, centerY, z);
    mesh.receiveShadow = true;
    mesh.userData.noBuildingFade = true;
    mesh.userData._sportsKit = true;
    group.add(mesh);
    return mesh;
  }
  // 南北收边包住两角，东西两条只做净长；四条边不互相压面。
  const y = turfY + 0.028;
  part('SandBed', sand, sandCx, sandCz, 2.8, 0.022, 7.4, y);
  part('rimN', concrete, sandCx, sandCz - 3.80, 3.2, 0.056, 0.20, y);
  part('rimS', concrete, sandCx, sandCz + 3.80, 3.2, 0.056, 0.20, y);
  part('rimW', concrete, sandCx - 1.50, sandCz, 0.20, 0.056, 7.4, y);
  part('rimE', concrete, sandCx + 1.50, sandCz, 0.20, 0.056, 7.4, y);
  const runway = part('Runway', epdm, sandCx, -48.35, 1.30, 0.020, 4.30, turfY + 0.012);
  // 方盒原生 UV 是 0..1，按实际尺寸换算，保证与直道胶粒密度一致。
  const uv = runway.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.30, uv.getY(i) * 4.30);
  part('TakeoffBoard', white, sandCx, -46.35, 1.30, 0.012, 0.20, turfY + 0.028);
}

export function buildSanyaSizhongSurroundings(parent, { addCollider } = {}) {
  const group = new THREE.Group();
  group.name = 'SanyaSizhong_TrackB_Surroundings';
  parent.add(group);

  const E = PLAN.meta.elevationStack;
  const siteY = E.asphalt;

  // --- Layer 1: Site Compiler v2 单一真源 2D 剖分编译 ---
  const { group: siteGroup, compiled: siteCompiled, elevations: siteElev } = compileSitePlanToThree(group, SANYA_SIZHONG_SITE_PLAN, {
    baseY: siteY,
    curbWidth: 0.36,
    curbHeight: 0.095,
    curbMat: CAMPUS_CURB_GRAY_MAT,
    extrudeHedges: true,
    hedgeHeight: 0.62,
    cutoutWater: false,
    name: 'SanyaSizhong_CompiledSite',
  });
  const walkY = siteElev.walk;
  const sportsY = 0.174;
  const turfY = sportsY + 0.055;
  const epdm = makeTrackEpdm();
  const brick = siteGroup.getObjectByName(siteGroup.name + '_UnifiedRedBrickTrim');
  if (brick?.material.userData._sharedSitePaving === 'red_brick') brick.material = epdm;
  buildMainGateSteps(group, walkY);

  // --- Layer 2: 三亚四中核心运动场地（独立 dynamic + noBuildingFade 容器，防静态合批误触建筑虚化！） ---
  const sportsGroup = new THREE.Group();
  sportsGroup.name = 'Sanya4_SportsComplex_Ground';
  sportsGroup.userData.dynamic = true;
  sportsGroup.userData.noBuildingFade = true;
  group.add(sportsGroup);

  // 2.1 200m 东西向砖红塑胶跑道 + 双色修剪足球场
  addStandardTrackStadium(sportsGroup, {
    cx: 8.5,
    cz: -42.3,
    outerW: 45.4,
    outerD: 90.6,
    outerR: 22.5,
    trackW: 6.8,
    pitchW: 27.6,
    pitchL: 55.0,
    trackColor: 'red',
    // 体育组件的 baseY 为完成面，球门和角旗也落在这一标高。
    baseY: turfY,
    thick: 0.055,
    rotY: Math.PI * 0.5,
    withGoals: true,
    withFlags: true,
    name: 'Sanya4_TrackStadium',
  });

  // 2.2 西北角绿色缓冲地坪、东半圆跳远区与东南延长直道
  const epdmGreenMat = makeMat({ color: 0x3c9178, roughness: 0.88, metalness: 0.0 });
  const nwApron = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.04, 11.0), epdmGreenMat);
  nwApron.name = 'Sanya4_TrackNW_EpdmApron';
  nwApron.position.set(-34.2, 0.130, -55.5);
  nwApron.receiveShadow = true;
  nwApron.userData.noBuildingFade = true;
  nwApron.userData._sportsKit = true;
  sportsGroup.add(nwApron);

  const trackWhite = makeMat({ color: 0xf8fafc, roughness: 0.86 });
  buildLongJump(sportsGroup, turfY, epdm, trackWhite);
  buildTrackExtension(sportsGroup, siteElev.brick, trackWhite);

  // 2.3 综合楼西前绿色户外羽毛球场（紧贴穿楼门洞与大 LED 屏正前方，还原图 4 & 图 9！）
  addStandardTennisCourt(sportsGroup, {
    cx: -35.0,
    cz: -13.6,
    padW: 8.4,
    padD: 11.0,
    courtW: 6.1,
    courtL: 9.4,
    rotY: 0,
    y: sportsY,
    thick: 0.055,
    colors: { pad: '#2d7f66', floor: '#256f59' },
    withNet: true,
    withChair: false,
    name: 'Sanya4_BadmintonCourt',
  });

  // 2.4 双联四色室外篮球场 + 4 座深绿液压篮球架 + 南北绿色三级阶梯看台 + 东北角蓝白板房（1:1 还原图 1 & 图 14！）
  buildTwinBasketballComplex(sportsGroup, sportsY, walkY, addCollider);

  // 2.5 操场北侧高密度菱形体育围网
  addSportsChainlinkSegment(sportsGroup, {
    x0: MAIN_GATE_SPEC.cornerX, x1: MAIN_GATE_SPEC.northEndX,
    z0: MAIN_GATE_SPEC.northZ, z1: MAIN_GATE_SPEC.northZ,
    height: 2.2,
    baseY: 1.85,
    postStep: 8.0,
    postColor: 0x2a5442,
    name: 'Sanya4_NorthTrackFence',
  });

  // --- Layer 3: 校园标准街具、路灯与水彩块面热带大树（CozyTrees） ---
  const prefabs = createPrefabKitBuilder(group, { name: 'SanyaSizhong_Prefabs', addCollider });

  // 导视牌与道路灯柱（主席台前已升级为 12 盆实景圆盆绿植，不再摆旧方花箱）
  prefabs.place('sign_wayfinding', -35.8, walkY, -48.5, { rotY: 0.45 });
  prefabs.placeLine('lamp_road', [[66.5, -56], [66.5, 56]], { spacing: 24, y: walkY });
  prefabs.placeLine('lamp_road', [[84.0, -56], [84.0, 56]], { spacing: 24, y: walkY });
  prefabs.placeLine('lamp_garden', [[-74, 22.8], [-56, 22.8]], { spacing: 14, y: walkY });
  prefabs.placeLine('lamp_garden', [[-38, -19.5], [4, -19.5]], { spacing: 18, y: walkY });

  const cozyTreeSpecs = [];
  // 1) 西侧教学楼中庭大凤凰木（精确立于教学楼与综合楼拐角北侧大树池，不挡穿楼大门洞通道！）
  prefabs.placeTreePit(-42.5, walkY, -22.5, { size: 2.4, curbH: 0.16, withGrate: false });
  cozyTreeSpecs.push({ species: 'huai', x: -42.5, z: -22.5, base: walkY + 0.08, height: 11.6, crownR: 4.5 });

  // 3) 跑道东北角树林与校周绿化带
  const campusTrees = [
    { species: 'huai',     x: 52.5, z: -50.5, base: siteY, height: 10.8, crownR: 4.1 },
    { species: 'sycamore', x: 56.5, z: -45.0, base: siteY, height: 11.2, crownR: 4.2 },
    { species: 'huai',     x: 54.0, z: -38.5, base: siteY, height: 10.4, crownR: 3.9 },
    { species: 'cedar',    x: 57.5, z: -33.5, base: siteY, height: 11.5, crownR: 3.4 },
    { species: 'huai',     x: -60.5, z: -58.5, base: siteY, height: 10.2, crownR: 3.8 },
    { species: 'sycamore', x: -65.5, z: -56.5, base: siteY, height:  9.8, crownR: 3.7 },
    { species: 'haitang',  x: -70.5, z: -57.5, base: siteY, height:  8.4, crownR: 3.2 },
    // 机场路西侧行道大榕树（图 15 前景树冠！）
    { species: 'huai',     x: -92.5, z: -26.0, base: siteY, height: 10.4, crownR: 3.6 },
    { species: 'sycamore', x: -92.5, z: -10.0, base: siteY, height: 10.8, crownR: 3.7 },
    { species: 'huai',     x: -92.5, z:   6.0, base: siteY, height: 10.2, crownR: 3.6 },
    { species: 'willow',   x: -91.5, z:  22.0, base: siteY, height:  9.8, crownR: 3.6 },
    { species: 'huai',     x: -86.5, z:  36.0, base: siteY, height: 10.4, crownR: 3.8 },
    { species: 'haitang',  x: -80.0, z:  46.0, base: siteY, height:  9.0, crownR: 3.4 },
    // 铁路北巷南侧宿舍楼后茂密林荫带
    { species: 'huai',     x: -44.0, z: 54.5, base: siteY, height: 10.2, crownR: 3.8 },
    { species: 'sycamore', x: -34.0, z: 54.0, base: siteY, height: 10.8, crownR: 4.0 },
    { species: 'huai',     x: -22.0, z: 54.5, base: siteY, height: 10.4, crownR: 3.9 },
    { species: 'willow',   x: -10.0, z: 53.5, base: siteY, height: 10.0, crownR: 3.8 },
    { species: 'huai',     x:   2.0, z: 54.0, base: siteY, height: 10.6, crownR: 3.9 },
    { species: 'sycamore', x:  14.0, z: 54.5, base: siteY, height:  9.8, crownR: 3.7 },
    { species: 'shrub',    x:  50.5, z: -34.0, base: siteY, height: 1.40, crownR: 1.30 },
    { species: 'shrub',    x: -51.0, z: -53.5, base: siteY, height: 1.30, crownR: 1.20 },
  ];
  cozyTreeSpecs.push(...campusTrees);
  const cozyTrees = createCozyTreeGroup(cozyTreeSpecs);
  group.add(cozyTrees.group);

  const { stats } = prefabs.flush();

  // --- Layer 4: 统一标准车辆模板（解放路泊车 + 小门广场西侧教职工 SUV + 电动车排） ---
  const carSpecs = [
    { x: 64.8, y: walkY,            z: -4.0,  yaw: Math.PI * 0.5, kind: 'sedan', color: CAMPUS_CAR_PALETTE[0] },
    { x: 64.8, y: walkY,            z:  2.0,  yaw: Math.PI * 0.5, kind: 'suv',   color: CAMPUS_CAR_PALETTE[2] },
    { x: 64.8, y: walkY,            z: 14.0,  yaw: Math.PI * 0.5, kind: 'sedan', color: CAMPUS_CAR_PALETTE[4] },
    { x: 64.8, y: walkY,            z: 22.0,  yaw: Math.PI * 0.5, kind: 'mini',  color: CAMPUS_CAR_PALETTE[6] },
    { x: 64.8, y: walkY,            z: 30.0,  yaw: Math.PI * 0.5, kind: 'suv',   color: CAMPUS_CAR_PALETTE[1] },
    { x: 73.2, y: siteElev.asphalt, z: -28.0, yaw: 0,             kind: 'sedan', color: CAMPUS_CAR_PALETTE[3] },
    { x: 78.8, y: siteElev.asphalt, z:  18.0, yaw: Math.PI,       kind: 'suv',   color: CAMPUS_CAR_PALETTE[5] },
    // 小门西侧通道教职工车辆（移至铁马护栏西侧，完全让开综合楼穿楼大门洞南口！）
    { x: -60.5, y: walkY,           z: 23.0,  yaw: Math.PI * 0.5, kind: 'suv',   color: CAMPUS_CAR_PALETTE[0] },
    { x: -66.5, y: walkY,           z: 23.0,  yaw: Math.PI * 0.5, kind: 'sedan', color: CAMPUS_CAR_PALETTE[1] },
  ];
  for (const spec of carSpecs) {
    const car = createCampusCar(spec.color, spec.kind);
    car.position.set(spec.x, spec.y, spec.z);
    car.rotation.y = spec.yaw;
    group.add(car);
  }

  const twoWheelers = [
    { x: -67.5, y: walkY, z: 29.8, yaw: -Math.PI * 0.4, color: CAMPUS_SCOOTER_PALETTE[0], isScooter: true },
    { x: -65.8, y: walkY, z: 29.8, yaw: -Math.PI * 0.4, color: CAMPUS_SCOOTER_PALETTE[1], isScooter: true },
    { x: -64.1, y: walkY, z: 29.8, yaw: -Math.PI * 0.4, color: CAMPUS_SCOOTER_PALETTE[2], isScooter: true },
    { x: -62.4, y: walkY, z: 29.8, yaw: -Math.PI * 0.4, color: CAMPUS_SCOOTER_PALETTE[3], isScooter: true },
    { x: -60.7, y: walkY, z: 29.8, yaw: -Math.PI * 0.4, color: CAMPUS_BIKE_PALETTE[0],    isScooter: false },
    { x: -42.8, y: walkY, z: -51.5, yaw: Math.PI * 0.5, color: CAMPUS_SCOOTER_PALETTE[1], isScooter: true },
    { x: -42.8, y: walkY, z: -50.1, yaw: Math.PI * 0.5, color: CAMPUS_BIKE_PALETTE[1],    isScooter: false },
    { x: -42.8, y: walkY, z: -48.7, yaw: Math.PI * 0.5, color: CAMPUS_BIKE_PALETTE[2],    isScooter: false },
    { x: -42.8, y: walkY, z: -47.3, yaw: Math.PI * 0.5, color: CAMPUS_BIKE_PALETTE[3],    isScooter: false },
  ];
  addCampusBikesBatch(group, twoWheelers, { name: 'Sanya4_CampusBikesAndScooters' });

  const sampleCompiledY = createSiteGroundSampler(siteCompiled, {
    [SITE_CLASS.LAWN]: siteElev.lawn,
    [SITE_CLASS.ASPHALT]: siteElev.asphalt,
    [SITE_CLASS.PARKING]: siteElev.asphalt,
    [SITE_CLASS.MARKING_WHITE]: siteElev.asphalt,
    [SITE_CLASS.MARKING_YELLOW]: siteElev.asphalt,
    [SITE_CLASS.SIDEWALK]: siteElev.walk,
    [SITE_CLASS.PLAZA]: siteElev.plaza,
    [SITE_CLASS.BUILDING_PAD]: siteElev.plaza,
    [SITE_CLASS.PLAZA_BRICK]: siteElev.brick,
  }, siteElev.lawn);

  const getGroundY = (wx, wz, refY = walkY) => {
    const gateY = mainGateGroundY(wx, wz, walkY, sampleCompiledY);
    if (gateY !== null) return gateY;
    // 宿舍楼内优先按角色当前楼层采样；踏上两处楼梯时沿踏步连续抬升。
    const dormY = getSanyaDormitoryGroundY(wx, wz, refY);
    if (Number.isFinite(dormY)) return dormY;
    // 教学楼两处折返梯、首层及室外台阶共用高度采样。
    const teachingY = getSanyaTeachingGroundY(wx, wz, refY);
    if (Number.isFinite(teachingY)) return teachingY;
    const complexY = getSanyaComplexGroundY(wx, wz, refY);
    const gatewayY = gatewayGroundY(wx, wz);
    // 两个建筑仅共用西端边线，门厅在这条边上继续使用原有台阶高度。
    const gatewayOwnsSeam = wx === COMPLEX_GATEWAY_SPEC.eastX && gatewayY !== null;
    if (!gatewayOwnsSeam && Number.isFinite(complexY)) return complexY;
    if (gatewayY !== null) return gatewayY;
    const podiumY = podiumAndFlagGroundY(wx, wz, walkY);
    if (podiumY !== null) return podiumY;
    // 操场主椭圆、羽毛球场、双联四色篮球场
    if (wx >= 39.8 && wx <= 43.0 && wz >= -46.2 && wz <= -38.4) {
      return turfY + (wx >= 40 && wx <= 42.8 && wz >= -46 && wz <= -38.6 ? 0.039 : 0.056);
    }
    if (Math.abs(wx - 41.4) <= 0.65 && wz >= -50.5 && wz <= -46.2) {
      return turfY + (Math.abs(wz + 46.35) <= 0.10 ? 0.034 : 0.022);
    }
    // 按圆角矩形采样，避免在东南延长直道和门前广场踩到主跑道包围盒的虚空。
    const dx = Math.max(0, Math.abs(wx - 8.5) - 22.8);
    const dz = Math.max(0, Math.abs(wz + 42.3) - 0.2);
    if (dx * dx + dz * dz <= 22.5 ** 2) return turfY;
    if (wx >= -39.6 && wx <= -30.4 && wz >= -19.5 && wz <= -7.8) return sportsY + 0.055;
    if (wx >= -37.1 && wx <= 10.5 && wz >= 15.2 && wz <= 30.4) return sportsY + 0.055;
    // 书法角红砖台比小门广场高 0.14m，外缘 0.18m 内连续过渡，避免角色脚下突跳。
    const cultureDeck = CULTURE_CORNER_DECK;
    const cultureCx = (cultureDeck.minX + cultureDeck.maxX) * 0.5;
    const cultureCz = (cultureDeck.minZ + cultureDeck.maxZ) * 0.5;
    const cultureEdge = Math.max(
      Math.abs(wx - cultureCx) - (cultureDeck.maxX - cultureDeck.minX) * 0.5,
      Math.abs(wz - cultureCz) - (cultureDeck.maxZ - cultureDeck.minZ) * 0.5,
    );
    if (cultureEdge <= 0) return cultureDeck.topY;
    const cultureGround = sampleCompiledY(wx, wz);
    if (cultureEdge < 0.18) return THREE.MathUtils.lerp(cultureDeck.topY, cultureGround, cultureEdge / 0.18);
    // 仅在亭子外缘的 18cm 内过渡，避开北侧值班亭、东侧树池和南侧教学楼台阶。
    const deck = TEACHING_PAVILION_DECK;
    const edge = Math.max(Math.abs(wx - deck.x) - deck.width / 2, Math.abs(wz - deck.z) - deck.depth / 2);
    if (edge <= 0) return walkY + deck.height;
    const ground = sampleCompiledY(wx, wz);
    return edge < 0.18 ? THREE.MathUtils.lerp(walkY + deck.height, ground, edge / 0.18) : ground;
  };

  return { group, prefabStats: stats, cozyTrees, siteCompiled, getGroundY };
}
