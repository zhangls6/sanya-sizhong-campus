/**
 * 三亚市第四中学（解放四路主校区）CAD 单一真源平面规划 (sanya-sizhong-plan.js)
 *
 * 纯零依赖 JS 模块（不导入 Three.js），供 3D 场景、自动化门禁（logic_gate.mjs）与进度总表共享。
 */

// 北沿到背墙南皮的完整占地，供综合楼凹槽、台面与空间台账共用。
export const PODIUM_FOOTPRINT = Object.freeze({ minX: -28.5, maxX: -10.5, minZ: -9.10, maxZ: -0.15 });

export const PLAN = {
  meta: {
    mapId: 'sanya-sizhong',
    mapName: '三亚市第四中学',
    sourceSatellite: 'specs/basemap_orthophoto.png (190m x 132m, 1 unit = 1 meter)',
    sourceDesignPlan: 'Sanya No.4 Middle School Master Plan v2.0 (25 Real Photos + Orthophoto Verified)',
    elevationStack: {
      baseDeck: -0.02,
      asphalt: 0.04,
      sidewalk: 0.085,
      lawn: 0.115,
      plaza: 0.160,
      sports: 0.174,
      curbTop: 0.235,
    },
  },

  // 1. 校内建筑与东南侧校外建筑体块边界
  buildings: [
    { id: 'center_teaching', name: '综合楼',         minX: -48.5, maxX:  12.0, minZ:  -6.8, maxZ: 13.2, height: 22.8 },
    { id: 'west_teaching',   name: '教学楼',         minX: -69.5, maxX: -44.5, minZ: -46.0, maxZ: 17.0, height: 22.8 },
    { id: 'south_dorm',      name: '宿舍楼',         minX: -47.4, maxX:   8.4, minZ:  32.4, maxZ: 46.6, height: 23.2 },
    { id: 'sw_annex',        name: '小门西侧附楼',   minX: -72.8, maxX: -55.2, minZ:  34.2, maxZ: 49.8, height: 16.5 },
    { id: 'grand_podium',    name: '操场主席台',     ...PODIUM_FOOTPRINT, height: 8.35 },
    { id: 'se_offcampus',    name: '东南校外建筑',   minX:  20.0, maxX:  60.5, minZ: -13.5, maxZ: 36.5, height: 28.0 },
  ],

  // 2. 周边主干道（东侧解放四路）
  roads: [
    { id: 'jiefang_4th_rd', width: 12.0, sidewalkW: 3.5, pts: [[76.0, -66.0], [76.0, 66.0]] },
  ],

  waterBodies: [],
  complexLawns: [],
  roundedCorners: [],
  crosswalks: [],
  decks: [],
  paths: [],
};

export function validatePlan(plan = PLAN) {
  const errors = [];
  const warnings = [];
  if (!Array.isArray(plan.buildings) || plan.buildings.length < 4) {
    errors.push('PLAN_TOO_FEW_BUILDINGS');
  }
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      buildings: (plan.buildings || []).length,
      waterBodies: 0,
      complexLawns: 0,
      roads: (plan.roads || []).length,
      roundedCorners: 0,
      decks: 0,
      paths: 0,
    },
  };
}
