import * as THREE from '../../../../vendor/three/build/three.module.js';
import { SANYA_COMPLEX } from './sanya-sizhong-complex.js';
import { addInstancedBatch } from './sanya-sizhong-surroundings.js';

/** 两座梯井共用；北侧整层平台、墙体及南窗由综合楼外壳统一收口。 */
export function buildComplexStairwell(parent, stairSpec, mats, { addBlock1F, addBlock2F }) {
  const { minX, maxX, entryZ, upperZ, landingMaxZ, westRunX, eastRunX } = stairSpec;
  const { floorYs, floorY, clearH, stairTopY, slabDepth, wallDepth } = SANYA_COMPLEX;
  const { flightGeometry, granite, white, steel, lamp } = mats;
  const group = new THREE.Group();
  group.name = stairSpec === SANYA_COMPLEX.rooms.westStair ? 'Complex_WestStair' : 'Complex_EastStair';
  parent.add(group);

  const cx = (minX + maxX) / 2, run = upperZ - entryZ;
  const midZ = (upperZ + landingMaxZ) / 2;
  const innerWest = minX + wallDepth / 2, innerEast = maxX - wallDepth / 2;
  const flights = [], landings = [], rails = [], fixtures = [], gate = [];
  const inset = 0.06, railRadius = 0.034, edge = inset + railRadius;
  const guardStart = entryZ + 0.11, guardEnd = upperZ - 0.37, backRail = landingMaxZ - 0.09;
  // 每一排圆管共用同一根单位圆柱，扶手端点与立柱按梯段坡度定位。
  function guard(items, x, y, z, dx, dy, dz, bays) {
    const axis = new THREE.Vector3(dx, dy, dz);
    const length = axis.length();
    const q = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis.normalize());
    const rotation = new THREE.Euler().setFromQuaternion(q).toArray();
    for (const h of [0.26, 0.49, 0.72, 0.95]) {
      const radius = h === 0.95 ? railRadius : 0.014;
      items.push({ position: [x + dx / 2, y + dy / 2 + h, z + dz / 2], rotation,
        scale: [radius, length, radius] });
    }
    for (let i = 0; i <= bays; i++) {
      const t = i / bays;
      items.push({ position: [x + dx * t, y + dy * t + 0.425, z + dz * t],
        scale: [0.023, 1.05, 0.023] });
    }
  }

  function flight(lane, y, rise, direction) {
    const [left, right] = lane;
    const start = direction > 0 ? entryZ : upperZ;
    // 共用教学楼的单段 11 级挤出剖面，西跑沿 +Z 上行，东跑沿 -Z 上行。
    flights.push({ position: [(left + right) / 2, y, start],
      rotation: [0, -direction * Math.PI / 2, 0], scale: [run, rise, right - left] });
    const z = direction > 0 ? guardStart : guardEnd;
    const span = guardEnd - guardStart;
    for (const x of [left + inset, right - inset]) {
      guard(rails, x, y + rise * Math.abs(z - start) / run, z, 0, rise * span / run, direction * span, 6);
    }
  }

  const light = (y, z) => fixtures.push({ position: [cx, y - 0.018, z], scale: [0.84, 0.084, 0.22] });
  for (let i = 0; floorYs[i] < stairTopY; i++) {
    const bottom = floorYs[i], top = floorYs[i + 1], half = (bottom + top) / 2;
    flight(westRunX, bottom, half - bottom, 1);
    flight(eastRunX, half, top - half, -1);
    landings.push({ position: [cx, half - 0.09, midZ],
      scale: [innerEast - innerWest, 0.18, landingMaxZ - upperZ] });
    guard(rails, minX + 0.24, half, backRail, maxX - minX - 0.48, 0, 0, 7);
    light(top - slabDepth, entryZ - 0.28);
    if (i > 0) light(half - 0.18, midZ);
  }
  light(floorYs.at(-1) - slabDepth, entryZ - 0.28);

  // 一层东跑没有下行梯；五层西跑没有上行梯。二层西跑用独立、可拆的警示栏。
  function closeLane(items, [a, b], y) {
    guard(items, a + inset, y, entryZ, b - a - 2 * inset, 0, 0, 4);
  }
  closeLane(rails, eastRunX, floorY);
  closeLane(rails, westRunX, stairTopY);
  closeLane(gate, westRunX, floorYs[1]);
  const box = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 12);
  const lit = { castShadow: true, receiveShadow: true };
  addInstancedBatch(group, 'Complex_StairFlights', flightGeometry, [granite, white], flights, lit);
  addInstancedBatch(group, 'Complex_HalfLandings', box, granite, landings, lit);
  addInstancedBatch(group, 'Complex_StairHandrails', tube, steel, rails);
  addInstancedBatch(group, 'Complex_StairLamps', box, lamp, fixtures);
  const barrier = new THREE.Group();
  barrier.name = 'Complex_StairWarning2F';
  group.add(barrier);
  addInstancedBatch(barrier, 'Complex_StairGate2F', tube, steel, gate);
  const markerX = (westRunX[0] + westRunX[1]) / 2, markerY = floorYs[1] + 0.72;
  const markers = [{ position: [markerX, markerY, entryZ - 0.04], scale: [1.52, 0.20, 0.045] }];
  for (let i = -4; i <= 4; i++) {
    markers.push({ position: [markerX + i * 0.16, markerY, entryZ - 0.07],
      rotation: [0, 0, -0.48], scale: [0.072, 0.16, 0.046] });
  }
  const stripes = addInstancedBatch(barrier, 'Complex_StairReflectors2F', box, white, markers);
  const amber = new THREE.Color(0xf19a21);
  for (let i = 1; i < markers.length; i++) stripes.setColorAt(i, amber);

  addBlock1F(...eastRunX, entryZ - railRadius, entryZ + railRadius);
  addBlock2F(...westRunX, entryZ - 0.093, entryZ + railRadius);
  for (const addBlock of [addBlock1F, addBlock2F]) {
    addBlock(innerWest, westRunX[0] + edge, guardStart, guardEnd);
    addBlock(eastRunX[1] - edge, innerEast, guardStart, guardEnd);
    addBlock(innerWest, innerEast, backRail - railRadius, landingMaxZ);
  }

  // 中隔栏随梯跑抬升；只拦截处在梯段高度的脚点，保留首层梯下空间。
  // 两端收短扶手，抵达半平台切点即可横向换跑，不会被角色半径卡住。
  function isBlocked(x, z, r = 0, y = floorY) {
    if (y >= 7.8 || z + r <= guardStart || z >= upperZ) return false;
    if (x + r <= westRunX[1] - edge || x - r >= eastRunX[0] + edge) return false;
    const lowerSurface = floorY + clearH * (z - entryZ) / (2 * run);
    return y >= lowerSurface - slabDepth;
  }
  return { group, isBlocked };
}
