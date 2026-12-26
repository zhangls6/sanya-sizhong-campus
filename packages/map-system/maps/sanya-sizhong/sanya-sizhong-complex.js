import { floorYs } from './sanya-sizhong-teaching.js';
import { PODIUM_FOOTPRINT as footprint } from './sanya-sizhong-plan.js';

const minX = -39.5, maxX = 12.0, minZ = -6.8, maxZ = 13.2;
const corridorMaxX = 11.8, northCorridorZ = -2.2, southCorridorZ = 2.0;
const groundY = 0.10, deckY = 1.15, backWallFrontZ = -0.65;
// 台面止于墙前，墙下另做台基。室外五级在台体外，室内三级在台体内。
const podium = Object.freeze({
  ...footprint,
  cx: (footprint.minX + footprint.maxX) / 2, halfW: (footprint.maxX - footprint.minX) / 2,
  cz: (footprint.minZ + backWallFrontZ) / 2, halfD: (backWallFrontZ - footprint.minZ) / 2,
  backWallFrontZ, backWallZ: footprint.maxZ,
  baseY: groundY, deckY, deckH: deckY - groundY,
  steps: 5, stepRun: 2.10, stepMinZ: -8.95, stepMaxZ: -7.25,
});
const podiumIndoorSteps = Object.freeze({ steps: 3, stepRun: 0.84, stepMinZ: -4.80, stepMaxZ: -3.00 });

/** 综合楼的平面、楼层、梯井与室外台阶供几何、碰撞和地面采样共用。 */
const complexBase = {
  minX, maxX, minZ, maxZ,
  floorYs,
  floorY: floorYs[0],
  groundY, podium, podiumIndoorSteps,
  clearH: floorYs[1] - floorYs[0],
  ceiling1FY: floorYs[1],
  ceiling2FY: floorYs[2],
  stairSteps: 11,
  stairTopY: floorYs[4],
  slabDepth: 0.22,
  wallDepth: 0.18,
  gatewayColumn: Object.freeze({ minX: -39.96, maxX: -39.40, minZ: -2.63, maxZ: -2.07 }),
  northLoggia: Object.freeze({ minX, maxX: corridorMaxX, minZ, maxZ: northCorridorZ }),
  corridor1F: Object.freeze({ minX, maxX: corridorMaxX, minZ: northCorridorZ, maxZ: southCorridorZ }),
  corridor2F: Object.freeze({ minX, maxX: corridorMaxX, minZ: northCorridorZ, maxZ: 2.2 }),
  // 由西向东：穿楼门厅党建墙在 -X 侧，国旗台东侧在 +X 侧。
  rooms: Object.freeze({
    deyu: Object.freeze({ minX: -39.4, maxX: -33.6, minZ: southCorridorZ, maxZ: 13.0, label: '德育室' }),
    peOffice: Object.freeze({ minX: -33.6, maxX: -27.8, minZ: southCorridorZ, maxZ: 13.0, label: '体育办公室' }),
    westStair: Object.freeze({
      minX: -27.8, maxX: -22.6, minZ: southCorridorZ, maxZ: 13.0,
      entryZ: 2.8, upperZ: 9.2, landingMaxZ: 12.6,
      westRunX: Object.freeze([-27.4, -25.3]), eastRunX: Object.freeze([-25.1, -23.0]),
    }),
    dance: Object.freeze({ minX: -22.6, maxX: -9.8, minZ: southCorridorZ, maxZ: 13.0, label: '舞蹈室' }),
    library: Object.freeze({ minX: -9.8, maxX: 3.0, minZ: southCorridorZ, maxZ: 13.0, label: '图书馆' }),
    eastStair: Object.freeze({
      minX: 3.0, maxX: 8.2, minZ: southCorridorZ, maxZ: 13.0,
      entryZ: 2.8, upperZ: 9.2, landingMaxZ: 12.6,
      westRunX: Object.freeze([3.4, 5.5]), eastRunX: Object.freeze([5.7, 7.8]),
    }),
    mensRestroom: Object.freeze({ minX: 8.2, maxX: corridorMaxX, minZ: southCorridorZ, maxZ: 13.0, label: '男厕' }),
  }),
  womensRestroom: Object.freeze({ minX: corridorMaxX, maxX: 15.5, minZ: northCorridorZ, maxZ: 9.4, label: '女厕' }),
  eastNorthSteps: Object.freeze({ minX: 7.0, maxX: 11.6, innerZ: minZ, outerZ: -9.5, steps: 9 }),
};

// 穿楼门厅上方的教室与主体共用北墙线，楼面仍由教学楼连廊采样。
const { rooms, corridor2F } = complexBase;
const south2F = { minZ: corridor2F.maxZ, maxZ: 13.00 };
const corridor3F = Object.freeze({ minX: -48.50, maxX: corridorMaxX, minZ: northCorridorZ, maxZ: 2.20 });
const south3F = { minZ: corridor3F.maxZ, maxZ: 13.00 };
export const SANYA_COMPLEX = Object.freeze({
  ...complexBase,
  gatewayCeiling2FY: 7.30,
  rooms2F: Object.freeze({
    class202: Object.freeze({ minX: -48.50, maxX: minX, ...south2F, label: '高二(2)班', signLabel: '高二年级(2)班', inGateway: true }),
    class201: Object.freeze({ minX, maxX: rooms.westStair.minX, ...south2F, label: '高二(1)班', signLabel: '高二年级(1)班' }),
    westStair: Object.freeze({ ...rooms.westStair, minZ: corridor2F.maxZ }),
    class207: Object.freeze({ minX: rooms.westStair.maxX, maxX: -14.07, ...south2F, label: '高二(7)班', signLabel: '高二年级(7)班' }),
    chemLab2: Object.freeze({ minX: -14.07, maxX: -5.53, ...south2F, label: '化学实验室二', signLabel: '化学实验室二' }),
    chemLab1: Object.freeze({ minX: -5.53, maxX: rooms.eastStair.minX, ...south2F, label: '化学实验室一', signLabel: '化学实验室一' }),
    eastStair: Object.freeze({ ...rooms.eastStair, minZ: corridor2F.maxZ }),
    mensRestroom: Object.freeze({ ...rooms.mensRestroom, minZ: corridor2F.maxZ }),
  }),
  womensRestroom2F: complexBase.womensRestroom,
  ceiling3FY: floorYs[3],
  corridor3F,
  terrace3FWest: Object.freeze({ minX: corridor3F.minX, maxX: podium.minX, minZ, maxZ: northCorridorZ }),
  terrace3FEast: Object.freeze({ minX: podium.maxX, maxX, minZ, maxZ: northCorridorZ }),
  gym3F: Object.freeze({ minX: podium.minX, maxX: podium.maxX, minZ: -8.50, maxZ: northCorridorZ, label: '健身房', signLabel: '教工健身房' }),
  womensRestroom3F: complexBase.womensRestroom,
  rooms3F: Object.freeze({
    jiaowu: Object.freeze({ minX: corridor3F.minX, maxX: -41.60, ...south3F, label: '教务室', signLabel: '教务室', inGateway: true }),
    jiaoyan: Object.freeze({ minX: -41.60, maxX: -34.70, ...south3F, label: '教研室', signLabel: '教研室' }),
    printing: Object.freeze({ minX: -34.70, maxX: rooms.westStair.minX, ...south3F, label: '印刷室', signLabel: '印刷室' }),
    westStair: Object.freeze({ ...rooms.westStair, minZ: corridor3F.maxZ }),
    principal: Object.freeze({ minX: rooms.westStair.maxX, maxX: -18.20, ...south3F, label: '校长办公室', signLabel: '校长办公室' }),
    meeting: Object.freeze({ minX: -18.20, maxX: -8.80, ...south3F, label: '会议室', signLabel: '会议室' }),
    vicePrincipal: Object.freeze({ minX: -8.80, maxX: -4.90, ...south3F, label: '副校长办公室', signLabel: '副校长办公室' }),
    partyOffice: Object.freeze({ minX: -4.90, maxX: -1.00, ...south3F, label: '党办公室', signLabel: '党办公室' }),
    generalAffairs: Object.freeze({ minX: -1.00, maxX: rooms.eastStair.minX, ...south3F, label: '总务处', signLabel: '总务处' }),
    eastStair: Object.freeze({ ...rooms.eastStair, minZ: corridor3F.maxZ }),
    mensRestroom: Object.freeze({ ...rooms.mensRestroom, minZ: corridor3F.maxZ }),
  }),
});

export const COMPLEX_STAIRS = Object.freeze([SANYA_COMPLEX.rooms.westStair, SANYA_COMPLEX.rooms.eastStair]);

function contains(rect, x, z) {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

function onSecondFloor(c, x, z) {
  return (contains(c, x, z) && z >= northCorridorZ) || contains(c.womensRestroom2F, x, z);
}

// 三层室内向西跨过门厅，健身房向北伸出低层边界；南排采样包括外墙下的板边。
function insideThirdFloor(c, x, z) {
  return contains(c.gym3F, x, z) || contains(c.corridor3F, x, z) || contains(c.womensRestroom3F, x, z)
    || (x >= c.corridor3F.minX && x <= c.maxX && z >= c.corridor3F.maxZ && z <= c.maxZ);
}

// 五层为梯顶，六层标高只供上方封板使用。
function nearestSurfaceIndex(y, progress) {
  const count = floorYs.length - (progress === undefined ? 1 : 2);
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i < count; i++) {
    const surface = progress === undefined ? floorYs[i] : floorYs[i] + SANYA_COMPLEX.clearH * progress;
    const delta = Math.abs(y - surface);
    if (delta < distance) {
      best = i;
      distance = delta;
    }
  }
  return best;
}

function nearestSurface(y, progress) {
  const base = floorYs[nearestSurfaceIndex(y, progress)];
  return progress === undefined ? base : base + SANYA_COMPLEX.clearH * progress;
}

export function complexFloorAt(x, z, y) {
  const c = SANYA_COMPLEX;
  if (contains(podium, x, z) && z < podium.backWallZ && y < c.ceiling2FY - 0.02) {
    return z <= podium.backWallFrontZ && y >= podium.deckY - 0.02 && y < c.ceiling1FY - 0.02 ? 0 : -1;
  }
  if (!Number.isFinite(y) || y < c.floorY - 0.38 || y > c.stairTopY) return -1;
  if (y >= c.ceiling2FY - 0.02 && y < c.ceiling3FY - 0.02) return insideThirdFloor(c, x, z) ? 2 : -1;
  if (!contains(c, x, z) && !contains(c.womensRestroom, x, z)) return -1;
  if (COMPLEX_STAIRS.some((stair) => contains(stair, x, z))) return nearestSurfaceIndex(y);
  // 楼板边缘留 2cm 高度余量，避免走到楼面时受浮点误差影响。
  for (let i = floorYs.length - 1; i > 0; i--) {
    if (y < floorYs[i] - 0.02) continue;
    if (i === 1) return onSecondFloor(c, x, z) ? i : -1;
    return contains(c, x, z) ? i : -1;
  }
  return 0;
}

function stepHeight(distance, length, steps, bottom, top) {
  const run = length / steps;
  const step = Math.min(steps - 1, Math.floor(distance / run));
  // 踏面保持定高，只在每级前缘做连续过渡。
  const blend = Math.min(1, (distance - step * run) / (0.2 * run));
  return bottom + (top - bottom) * (step + blend) / steps;
}

/** 两端均从低处向高处量距，三级梯由台内向翼部上升，五级梯由操场向台内上升。 */
export function getSanyaPodiumGroundY(x, z) {
  const p = podium, s = podiumIndoorSteps;
  if (z < p.minZ || z > p.backWallFrontZ) return null;
  const inset = p.halfW - Math.abs(x - p.cx);
  if (inset >= 0) {
    if (z >= s.stepMinZ && z <= s.stepMaxZ && inset < s.stepRun) {
      return stepHeight(s.stepRun - inset, s.stepRun, s.steps, p.deckY, SANYA_COMPLEX.floorY);
    }
    return p.deckY;
  }
  if (z >= p.stepMinZ && z <= p.stepMaxZ && inset >= -p.stepRun - 1e-9) {
    return stepHeight(Math.max(0, p.stepRun + inset), p.stepRun, p.steps, p.baseY, p.deckY);
  }
  return null;
}

/** 综合楼承重面以外返回 null，由穿楼门厅、主席台与室外地坪各自采样。 */
export function getSanyaComplexGroundY(wx, wz, refY = SANYA_COMPLEX.floorY) {
  const c = SANYA_COMPLEX;
  const y = Number.isFinite(refY) ? refY : c.floorY;
  for (const stair of COMPLEX_STAIRS) {
    if (!contains(stair, wx, wz) || wz > stair.landingMaxZ) continue;
    const { entryZ, upperZ, westRunX, eastRunX } = stair;
    if (wz <= entryZ) return nearestSurface(y);
    if (wz >= upperZ) return nearestSurface(y, 0.5);
    // 北侧进楼，先走西跑向南上升，经过半平台再沿东跑向北抵达下一层。
    const progress = (wz - entryZ) / (upperZ - entryZ) * 0.5;
    if (wx >= westRunX[0] && wx <= westRunX[1]) return nearestSurface(y, progress);
    if (wx >= eastRunX[0] && wx <= eastRunX[1]) return nearestSurface(y, 1 - progress);
    return nearestSurface(y);
  }

  if (y >= 6.85 && y < 10.6 && (insideThirdFloor(c, wx, wz)
    || contains(c.terrace3FWest, wx, wz) || contains(c.terrace3FEast, wx, wz))) return floorYs[2];
  if (y < 6.85 && contains(podium, wx, wz) && wz < podium.backWallZ) return getSanyaPodiumGroundY(wx, wz);
  if (y >= 3.5 && y < 6.85 && onSecondFloor(c, wx, wz)) return c.ceiling1FY;
  const { minX, maxX, outerZ, innerZ } = c.eastNorthSteps;
  if (wx >= minX && wx <= maxX && wz >= outerZ && wz <= innerZ) {
    return stepHeight(wz - outerZ, innerZ - outerZ, c.eastNorthSteps.steps, groundY, c.floorY);
  }
  if (y >= 0.9 && (contains(c, wx, wz) || contains(c.womensRestroom, wx, wz))) return c.floorY;
  return null;
}
