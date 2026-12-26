/**
 * Thin Dual-Track 3D World Assembler (sanya-sizhong)
 *
 * Cleanly combines Track B (surroundings) + Track A (buildings) so teams or AI agents
 * can work on architecture and landscape on parallel tracks with zero merge conflict.
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { resetCampusCarRegistry, finalizeCampusCarRegistry } from '../../../world-kits/src/campus-cars.js';
import { resetCampusBikeRegistry, finalizeCampusBikeRegistry } from '../../../world-kits/src/campus-bikes.js';
import { MAP_BOUNDS, DEFAULT_SPAWN, MAP_TELEPORTS, SANYA4_MAP_SPEC } from './sanya-sizhong-config.js';
import { buildSanyaSizhongBuildings } from './sanya-sizhong-buildings.js';
import { dormitoryFloorAt } from './sanya-sizhong-dormitory.js';
import { teachingFloorAt } from './sanya-sizhong-teaching.js';
import { complexFloorAt } from './sanya-sizhong-complex.js';
import { buildSanyaSizhongSurroundings } from './sanya-sizhong-surroundings.js';

export function buildSanyaSizhongWorld() {
  const root = new THREE.Group();
  root.name = 'MapRoot_SanyaSizhong';
  const colliders = [];
  const addCollider = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });

  resetCampusCarRegistry();
  resetCampusBikeRegistry();

  const surroundings = buildSanyaSizhongSurroundings(root, { addCollider });
  const buildings = buildSanyaSizhongBuildings(root, { addCollider });

  // Finalize unified cars + bikes/scooters into shared instanced batches with interactive registries
  const carRegistry = finalizeCampusCarRegistry(root, colliders);
  const bikeCount = finalizeCampusBikeRegistry([root]);

  // 蓝图窗、天窗与车窗合批后统一为哑光。复制跨地图共享的车辆材质，避免影响其他校区。
  const carGlass = new Map();
  root.traverse((mesh) => {
    const mat = mesh.material;
    if (!mat) return;
    if (mesh.name.startsWith('InstCars_') && mesh.name.endsWith('_glass')) {
      if (!carGlass.has(mat)) carGlass.set(mat, mat.clone());
      mesh.material = carGlass.get(mat);
    } else if (!mat.userData?._isWindowGlass && !mat.userData?._isSkylightGlass) return;
    mesh.material.roughness = 0.78;
    mesh.material.metalness = 0.0;
  });

  return {
    root,
    bounds: MAP_BOUNDS,
    defaultSpawn: DEFAULT_SPAWN,
    teleports: MAP_TELEPORTS,
    mapSpec: SANYA4_MAP_SPEC,
    colliders,
    trackStats: {
      buildings: buildings.stats,
      prefabs: surroundings.prefabStats,
      cozyTrees: surroundings.cozyTrees?.stats,
      vehicles: { cars: carRegistry.count, bikesAndScooters: bikeCount },
    },
    cozyTrees: surroundings.cozyTrees,
    getGroundY: surroundings.getGroundY,
    cacheStaticShadows: true,
    isBlocked: buildings.isBlocked,
    isIndoors: ({ x, y, z }) =>
      dormitoryFloorAt(x, z, y) >= 0 || teachingFloorAt(x, z, y) >= 0 || complexFloorAt(x, z, y) >= 0,
    update: (_dt, _timeSeconds, playerPosition) => buildings.update?.(playerPosition),
  };
}
