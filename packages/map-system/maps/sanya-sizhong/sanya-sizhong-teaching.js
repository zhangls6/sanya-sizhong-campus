/** 两翼前三层、二三层综合楼连廊与两座折返楼梯的几何、碰撞和地面采样共用这组尺寸。 */
export const floorYs = Object.freeze([1.65, 5.00, 8.35, 11.70, 15.05, 18.40]);
export const SANYA_TEACHING = Object.freeze({
  minX: -69.5,
  maxX: -44.5,
  minZ: -46.0,
  maxZ: 16.9,
  eastWing: Object.freeze({ minX: -69.4, maxX: -48.6, minZ: -27.7, maxZ: 16.9 }),
  northWing: Object.freeze({ minX: -69.5, maxX: -44.5, minZ: -46.0, maxZ: -27.7 }),
  complexBridge2F: Object.freeze({ minX: -48.6, maxX: -39.50, minZ: -2.20, maxZ: 13.00 }),
  complexBridge3F: Object.freeze({ minX: -48.6, maxX: -39.50, minZ: -6.80, maxZ: 13.00 }),
  floorYs,
  floorY: floorYs[0],
  groundY: 0.10,
  clearH: floorYs[1] - floorYs[0],
  ceilingY: floorYs[1],
  stairTopY: 20.20,
  stairSteps: 11,
  eastGrandSteps: Object.freeze({
    innerX: -48.6,
    outerX: -45.5,
    minZ: -18.2,
    maxZ: -6.8,
    steps: 9,
  }),
  northEastGrandSteps: Object.freeze({
    innerX: -44.5,
    outerX: -41.9,
    minZ: -37.8,
    maxZ: -27.70,
    steps: 7,
  }),
  pavilionTransition: Object.freeze({
    innerX: -48.6,
    outerX: -47.9,
    minZ: -25.5,
    maxZ: -18.5,
    steps: 3,
  }),
  westLanding: Object.freeze({ outerX: -48.5, minZ: -6.4, maxZ: -2.2 }),
  middleStair: Object.freeze({
    minX: -58.0, maxX: -48.6, minZ: -11.4, maxZ: -7.6,
    landingMinX: -57.8, upperX: -56.0, entryX: -51.5, windowZ: -9.8,
    northRunZ: Object.freeze([-11.1, -9.6]), southRunZ: Object.freeze([-9.5, -8.0]),
  }),
  northStair: Object.freeze({
    minX: -53.5, maxX: -44.5, minZ: -31.8, maxZ: -28.2,
    landingMinX: -52.8, upperX: -51.0, entryX: -46.5, windowZ: -30.0,
    northRunZ: Object.freeze([-31.4, -30.0]), southRunZ: Object.freeze([-29.9, -28.6]),
  }),
  rooms: Object.freeze({
    west: Object.freeze({ minX: -69.2, maxX: -62.0, minZ: -27.3, maxZ: 16.4 }),
    corridor: Object.freeze({ minX: -62.0, maxX: -58.8, minZ: -27.3, maxZ: 16.4 }),
    east: Object.freeze({ minX: -58.8, maxX: -48.6, minZ: -27.5, maxZ: 16.4 }),
    northRestroom: Object.freeze({ minX: -69.2, maxX: -52.8, minZ: -45.6, maxZ: -36.8 }),
    northClass: Object.freeze({ minX: -52.8, maxX: -44.8, minZ: -45.6, maxZ: -36.8 }),
  }),
});

export const TEACHING_STAIRS = Object.freeze([SANYA_TEACHING.middleStair, SANYA_TEACHING.northStair]);

function contains(rect, x, z, marginZ = 0) {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ - marginZ && z <= rect.maxZ + marginZ;
}

// 梯井按最近楼层切换；连廊下方仍是独立采样的首层穿楼门洞。
export function teachingFloorAt(x, z, y) {
  const t = SANYA_TEACHING;
  if (!Number.isFinite(y) || y < t.floorY - 0.38 || y > t.stairTopY) return -1;
  for (const stair of TEACHING_STAIRS) {
    if (!contains(stair, x, z, 0.10)) continue;
    for (let k = 1; k < floorYs.length; k++) {
      if (y < (floorYs[k - 1] + floorYs[k]) / 2) return k - 1;
    }
    return floorYs.length - 1;
  }
  const inWing = contains(t.eastWing, x, z) || contains(t.northWing, x, z);
  if (y < floorYs[1] - 0.35) return inWing ? 0 : -1;
  if (y < floorYs[2] - 0.35) return inWing || contains(t.complexBridge2F, x, z) ? 1 : -1;
  if (y > floorYs[3] + 0.42) return -1;
  // 三楼连廊北侧为露台，地面连续，越过退台线即切回室外相机。
  if (contains(t.complexBridge3F, x, z)) return z >= t.complexBridge2F.minZ ? 2 : -1;
  return inWing ? 2 : -1;
}

function steppedHeight(x, innerX, outerX, steps) {
  const span = outerX - innerX;
  const run = span / steps;
  const rise = (SANYA_TEACHING.floorY - SANYA_TEACHING.groundY) / steps;
  const distanceFromToe = Math.max(0, Math.min(span, outerX - x));
  const micro = Math.min(0.04, run * 0.12);
  if (distanceFromToe <= 1e-6) return SANYA_TEACHING.groundY;
  if (distanceFromToe <= micro) return SANYA_TEACHING.groundY;
  if (distanceFromToe < micro * 2) {
    return SANYA_TEACHING.groundY + rise * (distanceFromToe - micro) / micro;
  }
  for (let boundary = 1; boundary < steps; boundary++) {
    const at = boundary * run;
    const half = micro * 0.5;
    if (distanceFromToe >= at - half && distanceFromToe <= at + half) {
      const blend = (distanceFromToe - (at - half)) / micro;
      return SANYA_TEACHING.groundY + rise * (boundary + blend);
    }
  }
  const step = Math.min(steps, Math.max(1, Math.floor(distanceFromToe / run) + 1));
  return SANYA_TEACHING.groundY + rise * step;
}

// 平台有六个候选面，梯段和半平台只有五个。每次用脚下高度选层，双向通用。
function nearestSurface(refY, progress = null) {
  const count = progress === null ? floorYs.length : floorYs.length - 1;
  let bestY, bestDistance = Infinity;
  for (let k = 0; k < count; k++) {
    const y = progress === null ? floorYs[k] : floorYs[k] + (floorYs[k + 1] - floorYs[k]) * progress;
    const distance = Math.abs(refY - y);
    if (distance < bestDistance) {
      bestY = y;
      bestDistance = distance;
    }
  }
  return bestY;
}

/** 先采样井内，避免东侧室外大台阶在平台边缘把高层玩家拉回首层。 */
export function getSanyaTeachingGroundY(wx, wz, refY = SANYA_TEACHING.floorY) {
  const t = SANYA_TEACHING;
  const y = Number.isFinite(refY) ? refY : t.floorY;
  for (const stair of TEACHING_STAIRS) {
    if (!contains(stair, wx, wz) || wx < stair.landingMinX) continue;
    const { entryX, upperX, northRunZ, southRunZ } = stair;
    if (wx >= entryX) return nearestSurface(y);
    if (wx <= upperX) return nearestSurface(y, 0.5);
    const run = entryX - upperX;
    if (wz >= northRunZ[0] && wz <= northRunZ[1]) return nearestSurface(y, (entryX - wx) / (2 * run));
    if (wz >= southRunZ[0] && wz <= southRunZ[1]) return nearestSurface(y, 0.5 + (wx - upperX) / (2 * run));
    return nearestSurface(y);
  }
  // 先从梯段进入整层平台，再切换到对应楼层的连廊或露台。
  const inWing = contains(t.eastWing, wx, wz) || contains(t.northWing, wx, wz);
  if (y >= 6.85 && y <= floorYs[3] + 0.42 && (inWing || contains(t.complexBridge3F, wx, wz))) return floorYs[2];
  if (y >= 3.5 && y < 6.85 && (inWing || contains(t.complexBridge2F, wx, wz))) {
    return floorYs[1];
  }
  const northEast = t.northEastGrandSteps;
  if (wx >= northEast.innerX - 0.02 && wx <= northEast.outerX + 0.02
    && wz >= northEast.minZ && wz <= northEast.maxZ) {
    return steppedHeight(wx, northEast.innerX, northEast.outerX, northEast.steps);
  }

  const east = t.eastGrandSteps;
  if (wx >= east.innerX - 0.02 && wx <= east.outerX + 0.02
    && wz >= east.minZ && wz <= east.maxZ) {
    return steppedHeight(wx, east.innerX, east.outerX, east.steps);
  }

  const pavilion = t.pavilionTransition;
  if (wx >= pavilion.innerX - 0.02 && wx <= pavilion.outerX + 0.02
    && wz >= pavilion.minZ && wz <= pavilion.maxZ) {
    return steppedHeight(wx, pavilion.innerX, pavilion.outerX, pavilion.steps);
  }

  const landing = t.westLanding;
  if (wx >= t.eastWing.maxX && wx <= landing.outerX && wz >= landing.minZ && wz <= landing.maxZ) return t.floorY;

  if (inWing) return t.floorY;
  return null;
}
