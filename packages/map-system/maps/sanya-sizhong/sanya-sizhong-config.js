/**
 * 三亚市第四中学（解放四路主校区）地图配置与小地图/大地图地标真源 (sanya-sizhong-config.js)
 *
 * 坐标系：真北 = -Z，东 = +X，1 单位 = 1 米
 * 边界：190m × 132m（X ∈ [-95, 95], Z ∈ [-66, 66]），严格对齐锁定正射卫星底图。
 */

export const MAP_ID = 'sanya-sizhong';
export const MAP_NAME = '三亚市第四中学';

export const MAP_BOUNDS = {
  minX: -95,
  maxX: 95,
  minZ: -66,
  maxZ: 66,
};

export const MAP_MINIMAP_BOUNDS = {
  minX: -95,
  maxX: 95,
  minZ: -66,
  maxZ: 66,
};

// 默认出生点：主校门（大门）雨棚内侧开阔地坪，面向东南俯瞰操场、主席台、综合楼与教学楼
export const DEFAULT_SPAWN = {
  x: -34.5,
  y: 0.10,
  z: -45.0,
  yaw: Math.PI + 0.55,
  camOff: [-6.8, 4.2, -1.8],
};

export const MAP_TELEPORTS = {
  mainGate:     { name: '大门入口',         x: -34.5, z: -45.0, camOff: [-6.8, 4.2, -1.8], yaw: Math.PI + 0.55 },
  trackField:   { name: '田径操场',         x: 8.5,   z: -42.3, camOff: [-14, 7.5, -10],  yaw: Math.PI + 0.40 },
  podium:       { name: '主席台与升旗台',   x: -19.5, z: -18.0, camOff: [-9, 6.0, -11],   yaw: Math.PI },
  complexHall:  { name: '综合楼穿楼通道',   x: -44.0, z: -10.5, camOff: [-6.5, 5.2, -9.5], yaw: Math.PI },
  westTeaching: { name: '西侧教学楼',       x: -45.2, z: -18.5, camOff: [11, 6.8, -9],     yaw: Math.PI - 0.70 },
  basketball:   { name: '双联篮球场',       x: -17.3, z: 22.8,  camOff: [-13.5, 5.8, -3.8], yaw: 0.25 },
  dormitory:    { name: '南侧宿舍楼',       x: -23.5, z: 26.5,  camOff: [0, 3.0, -7.5],    yaw: Math.PI },
  smallGate:    { name: '小门林荫道',       x: -60.0, z: 25.5,  camOff: [-10, 5.0, 3.5],   yaw: -Math.PI * 0.5 },
};

export const SANYA4_OVERVIEW_LANDMARKS = [
  { id: 'main_gate',    label: '大门',       name: '三亚四中大门',     tier: 1, category: 'service', lx: -41.5, lz: -57.5, x: -41.5, z: -57.5, tx: -34.5, tz: -45.0, teleport: 'mainGate' },
  { id: 'track_field',  label: '田径操场',   name: '田径操场足球场',   tier: 1, category: 'leisure', lx: 8.5,   lz: -42.3, x: 8.5,   z: -42.3, tx: 8.5,   tz: -42.3, teleport: 'trackField' },
  { id: 'grand_podium', label: '主席台',     name: '主席台与升旗台',   tier: 1, category: 'service', lx: -19.5, lz: -11.0, x: -19.5, z: -11.0, tx: -19.5, tz: -18.0, teleport: 'podium' },
  { id: 'complex_bldg', label: '综合楼',     name: '综合楼（穿楼通道）', tier: 1, category: 'study',  lx: -22.0, lz: 3.2,   x: -22.0, z: 3.2,   tx: -44.0, tz: -10.5, teleport: 'complexHall' },
  { id: 'west_teach',   label: '教学楼',     name: '西侧连体教学楼',   tier: 1, category: 'study',   lx: -65.0, lz: -10.0, x: -65.0, z: -10.0, tx: -45.2, tz: -18.5, teleport: 'westTeaching' },
  { id: 'basketball',   label: '双联篮球场', name: '双联四色篮球场',   tier: 1, category: 'leisure', lx: -17.3, lz: 22.8,  x: -17.3, z: 22.8,  tx: -17.3, tz: 22.8,  teleport: 'basketball' },
  { id: 'south_dorm',   label: '宿舍楼',     name: '南侧学生宿舍楼',   tier: 1, category: 'life',    lx: -23.5, lz: 39.5,  x: -23.5, z: 39.5,  tx: -23.5, tz: 26.5,  teleport: 'dormitory' },
  { id: 'small_gate',   label: '小门',       name: '小门文化广场',     tier: 2, category: 'service', lx: -64.0, lz: 26.5,  x: -64.0, z: 26.5,  tx: -60.0, tz: 25.5,  teleport: 'smallGate' },
];

export const SANYA4_CATEGORY_POIS = {
  study:   SANYA4_OVERVIEW_LANDMARKS.filter((l) => l.category === 'study'),
  leisure: SANYA4_OVERVIEW_LANDMARKS.filter((l) => l.category === 'leisure'),
  service: SANYA4_OVERVIEW_LANDMARKS.filter((l) => l.category === 'service'),
  life:    SANYA4_OVERVIEW_LANDMARKS.filter((l) => l.category === 'life' || l.id === 'small_gate'),
};

export const SANYA4_ROAD_LABELS = [
  { name: '解放路 (G225)', x: 76.0, z: 0.0, rot: -Math.PI / 2 },
  { name: '机场路', x: -91.5, z: -12.0, rot: -Math.PI / 2 },
  { name: '铁路北巷', x: -24.0, z: 60.0, rot: 0 },
  { name: '综合楼穿楼通道', x: -44.0, z: 3.2, rot: -Math.PI / 2 },
  { name: '小门通道', x: -62.0, z: 25.5, rot: 0 },
];

export const SANYA4_MAP_SPEC = {
  campusId: MAP_ID,
  bounds: MAP_BOUNDS,
  w: MAP_BOUNDS.maxX - MAP_BOUNDS.minX,
  d: MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ,
  landmarks: SANYA4_OVERVIEW_LANDMARKS,
  pois: SANYA4_CATEGORY_POIS,
  roadLabels: SANYA4_ROAD_LABELS,
  teleports: MAP_TELEPORTS,
  ringNorth: '操场北侧文化围墙',
  ringWest: '机场路浮雕围墙',
  ringEast: '解放路 (G225)',
  ringSouth: '铁路北巷',
};
