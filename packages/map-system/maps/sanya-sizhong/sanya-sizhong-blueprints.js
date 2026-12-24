/**
 * 三亚市第四中学（解放四路主校区）声明式 `campus-blueprint/v2` 建筑蓝图库 (v2.0 实景精修版)
 *
 * 严格对照 25 张校内实景照片与锁定正射卫星图彻底重构：
 *   - 西侧 `教学楼`：统一等高 6 层连体大楼（彻底消除 5 栋高低割裂与尖屋顶互撞），1–2 层浅灰花岗岩巨柱基座 + 3–6 层纯白外廊与翡翠青绿教室窗（`green_teal`）
 *   - 中央 `综合楼`：6 层主体（东端 5 层退台），南北 1–2 层通高浅灰花岗岩巨柱廊，西端底层留出南北贯通可穿行大门洞（于 `sanya-sizhong-buildings.js` 精雕架空连体楼段）
 *   - 南侧 `宿舍楼`：6 层纯白等高主体，配合 `sanya-sizhong-buildings.js` 叠加 7 层中轴楼梯凉亭塔、4 列外挑半圆形阳台与底层绿植/篮球文化墙
 *   - 与 `specs/blueprints/*.blueprint.json` 100% 一一同步
 */

const SANYA4_TEACHING_PALETTE = {
  stoneWhite: '0xf4f6f8',
  stoneWarm: '0xd4d9df',
  stoneAshlar: '0xcbd1d8',
  stoneLightGray: '0xdde1e6',
  stoneDarkTrim: '0x3b444c',
  roofSlate: '0xcfd4da',
  roofTileGray: '0xb5533d',
};

// 1. 中央综合楼（北临操场与主席台，南临双联篮球场，西端通过可穿行大门洞与西侧教学楼无缝相连）
export const CENTER_TEACHING_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'center_teaching',
  name: '综合楼',
  style: 'neoclassical_stone',
  glassPreset: 'green_teal',
  paletteOverrides: SANYA4_TEACHING_PALETTE,
  footprint: {
    cx: -22.0,
    cz: 3.2,
    baseY: 0.10,
    plinthH: 6.20,
  },
  wings: [
    {
      id: 'center_teaching_main',
      offsetX: 0,
      offsetZ: 0,
      width: 35.0,
      depth: 20.0,
      floors: 4,
      floorH: 3.35,
      facades: {
        north: {
          style: 'colonnade_upper_bays',
          bays: 8,
          mullionsPerBay: 2,
          colonnadeDepth: 2.1,
          evidenceTier: 'L1',
          evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#center_teaching_north',
        },
        south: {
          style: 'colonnade_upper_bays',
          bays: 8,
          mullionsPerBay: 2,
          colonnadeDepth: 2.0,
          evidenceTier: 'L1',
          evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#center_teaching_south',
        },
        east: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        west: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.72,
      },
    },
    {
      id: 'center_teaching_east_annex',
      offsetX: 21.6,
      offsetZ: -0.1,
      width: 8.0,
      depth: 19.0,
      floors: 3,
      floorH: 3.35,
      facades: {
        north: {
          style: 'colonnade_upper_bays',
          bays: 2,
          mullionsPerBay: 2,
          colonnadeDepth: 1.8,
          evidenceTier: 'L1',
          evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#center_east_north',
        },
        south: {
          style: 'colonnade_upper_bays',
          bays: 2,
          mullionsPerBay: 2,
          colonnadeDepth: 1.8,
          evidenceTier: 'L1',
          evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#center_east_south',
        },
        east: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        west: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.72,
        serviceCores: [{ cx: 0, cz: 0, w: 3.2, d: 4.0, h: 1.5 }],
      },
    },
  ],
  localLandscape: {},
};

// 2. 西侧连体 6 层教学大楼（统一等高平齐，彻底合并为一整栋连体教学楼，屋顶连贯宽白挑檐 + 低缓四坡瓦顶）
export const WEST_TEACHING_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'west_teaching',
  name: '教学楼',
  style: 'neoclassical_stone',
  glassPreset: 'green_teal',
  paletteOverrides: SANYA4_TEACHING_PALETTE,
  footprint: {
    cx: -66.0,
    cz: -14.0,
    baseY: 0.10,
    plinthH: 6.20,
  },
  wings: [
    {
      id: 'west_north_wing',
      offsetX: 9.0,
      offsetZ: -23.0,
      width: 25.0,
      depth: 18.0,
      floors: 4,
      floorH: 3.35,
      facades: {
        north: { style: 'recessed_bays', bays: 6, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_north' },
        south: { style: 'recessed_bays', bays: 6, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_ne_east' },
        west:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.72,
        skylights: [{ cx: 4.5, cz: 0, length: 9.0, width: 3.6, h: 0.65, axis: 'z' }],
      },
    },
    {
      id: 'west_spine_wing',
      offsetX: -11.1,
      offsetZ: 7.0,
      width: 14.8,
      depth: 48.0,
      floors: 4,
      floorH: 3.35,
      facades: {
        north: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        south: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_sw_lane' },
        east:  { style: 'recessed_bays', bays: 10, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  {
          style: 'colonnade_upper_bays',
          bays: 10,
          mullionsPerBay: 2,
          colonnadeDepth: 1.8,
          evidenceTier: 'L1',
          evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_facade_street',
        },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.72,
      },
    },
    {
      id: 'west_east_wing',
      offsetX: 7.0,
      offsetZ: 8.6,
      width: 20.8,
      depth: 44.6,
      floors: 4,
      floorH: 3.35,
      facades: {
        north: { style: 'recessed_bays', bays: 5, mullionsPerBay: 2, evidenceTier: 'L2' },
        south: { style: 'recessed_bays', bays: 5, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_south' },
        east:  { style: 'recessed_bays', bays: 10, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#west_east_court' },
        west:  { style: 'recessed_bays', bays: 10, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.72,
        skylights: [{ cx: 0, cz: -6.0, length: 12.0, width: 4.5, h: 0.65, axis: 'z' }],
      },
    },
  ],
  localLandscape: {},
};

// 3. 南侧宿舍楼（6 层纯白主体：等高平齐，配合 buildings.js 叠加 7 层中轴楼梯凉亭塔 + 4 列半圆形凸阳台 + 绿植与篮球海报墙）
export const SOUTH_DORM_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'south_dorm',
  name: '宿舍楼',
  style: 'neoclassical_stone',
  glassPreset: 'green_teal',
  paletteOverrides: {
    ...SANYA4_TEACHING_PALETTE,
    stoneWhite: '0xf6f8fa',
    stoneWarm: '0xe7ebf0',
    stoneAshlar: '0xdce1e8',
  },
  footprint: {
    cx: -23.5,
    cz: 39.5,
    baseY: 0.10,
    plinthH: 3.60,
  },
  wings: [
    {
      id: 'dorm_west_tower',
      offsetX: -22.3,
      offsetZ: 0,
      width: 11.2,
      depth: 14.2,
      floors: 5,
      floorH: 3.15,
      facades: {
        north: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#dorm_north' },
        south: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.68,
      },
    },
    {
      id: 'dorm_center_block',
      offsetX: 0,
      offsetZ: 0,
      width: 32.8,
      depth: 13.8,
      floors: 5,
      floorH: 3.15,
      facades: {
        north: { style: 'recessed_bays', bays: 8, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#dorm_center' },
        south: { style: 'recessed_bays', bays: 8, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.68,
        skylights: [
          { cx: -7.8, cz: -2.0, length: 11.6, width: 2.6, h: 0.62, axis: 'x' },
          { cx:  7.8, cz:  2.0, length: 11.6, width: 2.6, h: 0.62, axis: 'x' },
        ],
      },
    },
    {
      id: 'dorm_east_tower',
      offsetX: 22.3,
      offsetZ: 0,
      width: 11.2,
      depth: 14.2,
      floors: 5,
      floorH: 3.15,
      facades: {
        north: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#dorm_east' },
        south: { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 3, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.68,
      },
    },
  ],
  localLandscape: {},
};

// 4. 小门西侧深灰坡顶综合附楼（4 层）
export const SW_ANNEX_BLUEPRINT = {
  schemaVersion: 'campus-blueprint/v2',
  id: 'sw_annex',
  name: '小门西侧附楼',
  style: 'minimalist_concrete',
  glassPreset: 'green_teal',
  paletteOverrides: {
    stoneWhite: '0xedf0f2',
    stoneWarm: '0xd6dbe0',
    stoneDarkTrim: '0x454c56',
    roofSlate: '0x565d68',
    roofTileGray: '0x4f5662',
  },
  footprint: {
    cx: -64.0,
    cz: 42.0,
    baseY: 0.10,
    plinthH: 3.50,
  },
  wings: [
    {
      id: 'sw_annex_main',
      offsetX: 0,
      offsetZ: 0,
      width: 17.5,
      depth: 15.5,
      floors: 3,
      floorH: 3.35,
      facades: {
        north: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L1', evidenceRef: 'packages/map-system/maps/sanya-sizhong/specs/basemap_orthophoto.png#sw_annex' },
        south: { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        east:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
        west:  { style: 'recessed_bays', bays: 4, mullionsPerBay: 2, evidenceTier: 'L2' },
      },
      roof: {
        style: 'hollow_parapet',
        parapetH: 0.68,
      },
    },
  ],
  localLandscape: {},
};

export const SANYA_SIZHONG_BLUEPRINTS = [
  CENTER_TEACHING_BLUEPRINT,
  WEST_TEACHING_BLUEPRINT,
  SOUTH_DORM_BLUEPRINT,
  SW_ANNEX_BLUEPRINT,
];
