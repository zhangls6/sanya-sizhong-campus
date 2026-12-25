/**
 * 三亚市第四中学教学楼 1F 单一真源。
 *
 * 这里仅保存教学楼首层的空间边界、楼地面采样和楼梯标高，几何仍由
 * sanya-sizhong-buildings.js 负责生成，避免教学楼模块与场地模块循环依赖。
 */
export const SANYA_TEACHING = Object.freeze({
  minX: -69.5,
  maxX: -44.5,
  minZ: -46.0,
  maxZ: 16.9,
  eastWing: Object.freeze({ minX: -69.4, maxX: -48.6, minZ: -27.7, maxZ: 16.9 }),
  northWing: Object.freeze({ minX: -69.5, maxX: -44.5, minZ: -46.0, maxZ: -27.7 }),
  floorY: 1.65,
  groundY: 0.10,
  clearH: 3.35,
  ceilingY: 5.00,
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
    maxZ: -28.2,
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
  middleStair: Object.freeze({ minX: -58.6, maxX: -50.2, minZ: -11.8, maxZ: -9.2 }),
  northStair: Object.freeze({ minX: -50.5, maxX: -46.0, minZ: -36.2, maxZ: -33.6 }),
  rooms: Object.freeze({
    west: Object.freeze({ minX: -69.2, maxX: -62.0, minZ: -27.3, maxZ: 16.4 }),
    corridor: Object.freeze({ minX: -62.0, maxX: -58.8, minZ: -27.3, maxZ: 16.4 }),
    east: Object.freeze({ minX: -58.8, maxX: -48.6, minZ: -27.5, maxZ: 16.4 }),
    northRestroom: Object.freeze({ minX: -69.2, maxX: -59.0, minZ: -45.6, maxZ: -36.8 }),
    northClass: Object.freeze({ minX: -58.8, maxX: -44.8, minZ: -45.6, maxZ: -36.8 }),
  }),
});

// 楼梯间包含平地和通道。只在实体首跑上抬高脚面，北梯东侧和南侧留作双门通道。
const { middleStair: middle, northStair: north } = SANYA_TEACHING;
export const TEACHING_FLIGHTS = Object.freeze([
  Object.freeze({ minX: -55.1, maxX: -53.3, startZ: middle.minZ, endZ: middle.maxZ - 0.08, steps: 7, rise: 0.70 }),
  Object.freeze({ minX: north.minX, maxX: north.minX + 1.5, startZ: north.minZ, endZ: north.maxZ, steps: 5, rise: 0.70 }),
]);

/** 返回教学楼首层所在楼层索引；不在首层净空内返回 -1。 */
export function teachingFloorAt(x, z, y) {
  const t = SANYA_TEACHING;
  const inEastWing = x >= t.eastWing.minX && x <= t.eastWing.maxX
    && z >= t.eastWing.minZ && z <= t.eastWing.maxZ;
  const inNorthWing = x >= t.northWing.minX && x <= t.northWing.maxX
    && z >= t.northWing.minZ && z <= t.northWing.maxZ;
  if (!inEastWing && !inNorthWing) return -1;
  if (y < t.floorY - 0.38 || y > t.ceilingY + 0.42) return -1;
  return 0;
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

/**
 * 教学楼 1F、两处东立面大台阶、花架过渡短阶和两处 1F 首跑的连续地面采样。
 * 不属于教学楼的点返回 null，交给 surroundings 的场地采样器处理。
 */
export function getSanyaTeachingGroundY(wx, wz, refY = SANYA_TEACHING.floorY) {
  const t = SANYA_TEACHING;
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

  for (const { minX, maxX, startZ, endZ, steps, rise } of TEACHING_FLIGHTS) {
    if (wx < minX || wx > maxX) continue;
    const along = (wz - startZ) / (endZ - startZ);
    if (along < 0 || along > 1) continue;
    const y = t.floorY + rise * Math.min(steps, Math.floor(along * steps) + 1) / steps;
    // 仅在玩家位于首跑附近时返回楼梯面，避免普通室内地坪被首跑抬高。
    if (!Number.isFinite(refY) || Math.abs(refY - y) < 1.10 || refY <= t.floorY + 0.2) return y;
  }

  const inEastWing = wx >= t.eastWing.minX && wx <= t.eastWing.maxX
    && wz >= t.eastWing.minZ && wz <= t.eastWing.maxZ;
  const inNorthWing = wx >= t.northWing.minX && wx <= t.northWing.maxX
    && wz >= t.northWing.minZ && wz <= t.northWing.maxZ;
  if (inEastWing || inNorthWing) return t.floorY;
  return null;
}
