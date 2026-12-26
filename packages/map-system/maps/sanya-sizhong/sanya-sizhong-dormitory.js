/**
 * 三亚四中宿舍楼的共享平面与楼层高度定义。
 * 建筑几何和角色地面采样共用这里的数值，避免楼梯与楼板错层。
 */
const DORM_SHIFT_X = 4.0;

export const SANYA_DORMITORY = Object.freeze({
  shiftX: DORM_SHIFT_X,
  minX: -47.4,
  maxX: 8.4,
  minZ: 32.4,
  maxZ: 46.6,
  groundY: 0.10,
  baseY: 0.85,
  floorYs: Object.freeze([0.85, 3.95, 7.05, 10.15, 13.25, 16.35]),
  entrances: Object.freeze([
    Object.freeze({ id: 'west', minX: -46.6, maxX: -42.8, stepStartZ: 30.70, stepEndZ: 32.40 }),
    Object.freeze({ id: 'east', minX: -5.0, maxX: -1.2, stepStartZ: 30.70, stepEndZ: 32.40 }),
  ]),
  stairXs: Object.freeze([-35.4, -2.95]),
  roomWallZ: 35.45,
  stairNorthZ: 35.40,
  stairLandingZ: 40.80,
  stairLaneOffsetX: 0.92,
  stairLaneHalfWidth: 0.78,
  stairOpeningHalfWidthX: 1.82,
  stairOpeningNorthMarginZ: 0.46,
  stairOpeningSouthMarginZ: 0.60,
  stairLandingDepth: 1.10,
  stairFlightSteps: 12,
});

export function dormitoryFloorAt(x, z, y) {
  const d = SANYA_DORMITORY;
  if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ
    || y < d.baseY - 0.35 || y > d.floorYs.at(-1) + 2.6) return -1;
  for (let i = 1; i < d.floorYs.length; i++) {
    if (y < (d.floorYs[i - 1] + d.floorYs[i]) * 0.5) return i - 1;
  }
  return d.floorYs.length - 1;
}

/**
 * 取宿舍内离角色当前高度最近的楼面；楼梯段按当前楼层插值到相邻层。
 * 建筑外返回 null，交给校区室外地面采样器处理。
 */
export function getSanyaDormitoryGroundY(wx, wz, refY = SANYA_DORMITORY.baseY) {
  const d = SANYA_DORMITORY;
  if (wx < d.minX || wx > d.maxX || wz > d.maxZ) return null;
  if (wz <= d.minZ) {
    for (const e of d.entrances) {
      if (wx < e.minX || wx > e.maxX || wz < e.stepStartZ) continue;
      const t = Math.max(0, Math.min(1, (wz - e.stepStartZ) / (d.minZ - e.stepStartZ)));
      return d.groundY + (d.baseY - d.groundY) * t;
    }
    if (wz < d.minZ) return null;
  }

  const yRef = Number.isFinite(refY) ? refY : d.baseY;
  const supportY = d.floorYs[dormitoryFloorAt(wx, wz, yRef)] ?? d.baseY;
  const landingEnd = d.stairLandingZ + d.stairLandingDepth / 2;
  if (wz < d.stairNorthZ || wz > landingEnd) return supportY;
  for (const stairX of d.stairXs) {
    const dx = wx - stairX;
    if (Math.abs(dx) > d.stairOpeningHalfWidthX) continue;
    const onLanding = wz >= d.stairLandingZ - d.stairLandingDepth / 2;
    if (!onLanding && Math.abs(Math.abs(dx) - d.stairLaneOffsetX) > d.stairLaneHalfWidth) return supportY;
    // 平台上左右换道保持同一高度；两段梯跑在平台边缘汇合。
    const run = d.stairLandingZ - d.stairLandingDepth / 2 - d.stairNorthZ;
    const t = Math.min(1, (wz - d.stairNorthZ) / run);
    const progress = dx < 0 ? t / 2 : 1 - t / 2;
    let nearest = supportY;
    let bestDistance = 0.95;
    for (let floorIndex = 0; floorIndex < d.floorYs.length - 1; floorIndex++) {
      const lowerY = d.floorYs[floorIndex];
      const rise = d.floorYs[floorIndex + 1] - lowerY;
      const candidateY = lowerY + rise * progress;
      const distance = Math.abs(yRef - candidateY);
      if (distance < bestDistance) {
        nearest = candidateY;
        bestDistance = distance;
      }
    }
    return nearest;
  }
  return supportY;
}
