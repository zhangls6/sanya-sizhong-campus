import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from '../../art-engine/src/campus-uniforms.js';
import {
  attach3DFaceAndEmote,
  updateAllCampus3DEmotes,
} from './nekketsu-3d-expressions.js';
import {
  makeSkinBoxGeo,
  createOrGetPixelSkinTexture,
  createMutablePixelSkinTexture,
  updateMutablePixelSkinTexture,
} from './pixel-human-skin.js';
import {
  createRideableVehicleMesh,
  setParkedBikeHidden,
} from '../../world-kits/src/campus-bikes.js';
import {
  createDrivableCarMesh,
  setParkedCarHidden,
  getCarKindMeta,
} from '../../world-kits/src/campus-cars.js';
import {
  isActionKeyActive,
  matchesBind,
  getBind,
  getMoveDirByCode,
  resolveEventKeyCode,
} from '../../art-engine/src/campus-keybinds.js';

export const HUMAN_WORLD_SCALE = 0.78;
export const HUMAN_COLLISION_RADIUS = 0.25;

/**
 * 校园 v6.1 高精度分节低模 3D 角色与全场地真实运动互动系统
 * - 1:1 真实人体身高（~1.75m）：圆润塑形头+脖子+耳朵+分层发型/帽饰、收腰条纹/拼接上衣+双肩书包背带、
 * 双节大臂/肘关节/小臂与手、短裤/长裤+膝关节/小腿/运动袜+白底双色球鞋；
 * - 全场地真实互动：
 * 1. 大足球场（6 球员 + 2 守门员 + 纹理足球）：真实盘带推进、逼抢、摆腿传球/射门弧线、门将移动扑救与开大脚；
 * 2. 两片五人制小足球场（各 4 球员 + 纹理足球）：东西向真实传切盘带与射门互动；
 * 3. 两片蓝灰篮球场（各 3 球员 + 条纹橙篮球）：手地同步拍球运球、胸前传球、起跳投篮抛物线进筐刷网与抢板回传；
 * 4. 两片蓝绿网球场（各 2 名持拍选手 + 荧光绿网球）：底线横向冲刺拦截、扭腰挥拍正反手击球、过网弹跳对拉；
 * 5. 航空蓝跑道 4 名慢跑者（真实屈肘屈膝奔跑）+ 西看台 6 名屈膝观战同学（随大场足球转头欢呼）。
*/

// 30 色校园和谐色卡（3 行 × 10 列，大地图着装与热血大厅共用，无自由取色板）
export const CAMPUS_COLOR_PALETTE = [
  // Row 1: 深色与中性色系
  '#1f1d20', '#3a3d46', '#6c727e', '#b8bec8', '#f2f4f6', '#e8e0d0', '#c4b496', '#8c6a4a', '#5a3822', '#382318',
  // Row 2: 暖色与自然色系
  '#7a2838', '#c83846', '#d85c48', '#d87a8c', '#d4682c', '#a66c38', '#d8a848', '#ecc434', '#5a6b42', '#426b54',
  // Row 3: 冷色与蓝紫色系
  '#4f9c7a', '#3a8a9c', '#8cb8d8', '#5c8ab8', '#2d68c4', '#263c68', '#4e4a84', '#7e64b0', '#b496d4', '#8a5478',
];

// ========================
// 14 套校园穿搭总表（前 13 套校园原创 + 第 14 套热血原版国夫，与 campus_13chars_24poses_2x.png 第 0..13 行严格 1:1 对应）
// ========================
export const CAMPUS_13_OUTFITS = [
  {
    hdCharId: 0,
    id: 'campus_varsity',
    cfg: {
      hdCharId: 0, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#2d68c4', beanieColor: '#d45828',
      shirtColor: '#f4f7fb', sleeveColor: '#f4f7fb', stripeColor: '#9e2b36',
      pantsColor: '#1b1d22', shoeColor: '#22262e',
      shortSleeve: true, sleeveless: false, shorts: false,
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#1e2942', scarfColor: '', headbandColor: '#d93842',
      backpack: false, packColor: '#3b4859',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 1,
    id: 'pigtail_hoodie',
    cfg: {
      hdCharId: 1, hairStyle: 'pigtails', hairColor: '#6e3b24', capColor: '#c83846', beanieColor: '#c83846',
      shirtColor: '#c83846', sleeveColor: '', stripeColor: '#f4ece4',
      pantsColor: '#2c3858', shoeColor: '#c83846',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#c83846',
      backpack: false, packColor: '#3b4859',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 2,
    id: 'bucket_cargo',
    cfg: {
      hdCharId: 2, hairStyle: 'bucket', hairColor: '#2c241e', capColor: '#b49e72', beanieColor: '#b49e72',
      shirtColor: '#5a6b42', sleeveColor: '', stripeColor: '#c8b88e',
      pantsColor: '#9c8c68', shoeColor: '#5c4330',
      skirt: false, longCoat: false, glasses: true, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#b49e72',
      backpack: false, packColor: '#4c563a',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 3,
    id: 'pilot_beanie',
    cfg: {
      hdCharId: 3, hairStyle: 'beanie', hairColor: '#302218', capColor: '#d45828', beanieColor: '#d45828',
      shirtColor: '#6e442c', sleeveColor: '', stripeColor: '#a6744e',
      pantsColor: '#3b2a20', shoeColor: '#523828',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#f2e6cf', scarfColor: '', headbandColor: '#d45828',
      backpack: false, packColor: '#4a3528',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 4,
    id: 'ponytail_sailor',
    cfg: {
      hdCharId: 4, hairStyle: 'ponytail', hairColor: '#1f1c20', capColor: '#263858', beanieColor: '#263858',
      shirtColor: '#a4cce8', sleeveColor: '', stripeColor: '#d9444c',
      pantsColor: '#263654', shoeColor: '#2a3242',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '#263858', scarfColor: '', headbandColor: '#d9444c',
      backpack: false, packColor: '#354054',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 5,
    id: 'cheer_tracksuit',
    cfg: {
      hdCharId: 5, hairStyle: 'bob_band', hairColor: '#241d1a', capColor: '#284fa4', beanieColor: '#d93842',
      shirtColor: '#ecc434', sleeveColor: '', stripeColor: '#284fa4',
      pantsColor: '#284fa4', shoeColor: '#284fa4',
      skirt: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#d93842',
      backpack: false, packColor: '#354054',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 6,
    id: 'labcoat_scholar',
    cfg: {
      hdCharId: 6, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#3868b0', beanieColor: '#3868b0',
      shirtColor: '#f2f4f6', sleeveColor: '', stripeColor: '#3868b0',
      pantsColor: '#363c48', shoeColor: '#242830',
      skirt: false, longCoat: true, glasses: true, plaid: false,
      collarColor: '#3868b0', scarfColor: '', headbandColor: '#3868b0',
      backpack: false, packColor: '#353c48',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 7,
    id: 'plaid_backpack',
    cfg: {
      hdCharId: 7, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#3a78c4', beanieColor: '#3a78c4',
      shirtColor: '#3a78c4', sleeveColor: '', stripeColor: '#e4eefc',
      pantsColor: '#2e4060', shoeColor: '#2a3242',
      skirt: false, longCoat: false, glasses: false, plaid: true,
      collarColor: '', scarfColor: '', headbandColor: '#3a78c4',
      backpack: true, packColor: '#323842',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 8,
    id: 'crew_windbreaker',
    cfg: {
      hdCharId: 8, hairStyle: 'short', hairColor: '#1f1d20', capColor: '#2b3e58', beanieColor: '#2b3e58',
      shirtColor: '#1d2842', sleeveColor: '#1d2842', stripeColor: '#f4f7fb',
      pantsColor: '#1b1d22', shoeColor: '#22262e',
      shortSleeve: false, sleeveless: false, shorts: false,
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#1d2842', scarfColor: '', headbandColor: '#e6ebf0',
      backpack: false, packColor: '#2e3540',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 9,
    id: 'denim_layered',
    cfg: {
      hdCharId: 9, hairStyle: 'short', hairColor: '#5a3a24', capColor: '#7ca4cc', beanieColor: '#7ca4cc',
      shirtColor: '#7ca4cc', sleeveColor: '', stripeColor: '#f0ede4',
      pantsColor: '#dcd5c4', shoeColor: '#58524c',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#7ca4cc',
      backpack: false, packColor: '#526072',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 10,
    id: 'bun_scarf',
    cfg: {
      hdCharId: 10, hairStyle: 'bun', hairColor: '#523420', capColor: '#c49054', beanieColor: '#c49054',
      shirtColor: '#ede6d8', sleeveColor: '', stripeColor: '',
      pantsColor: '#5c8ab8', shoeColor: '#6e4e36',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '#c49054', headbandColor: '#c49054',
      backpack: false, packColor: '#6c5a48',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 11,
    id: 'lilac_longhair',
    cfg: {
      hdCharId: 11, hairStyle: 'long', hairColor: '#221e26', capColor: '#b496d4', beanieColor: '#b496d4',
      shirtColor: '#b496d4', sleeveColor: '', stripeColor: '#ebe2f7',
      pantsColor: '#383a44', shoeColor: '#3a3648',
      skirt: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#b496d4',
      backpack: false, packColor: '#484056',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 12,
    id: 'caramel_cardigan',
    cfg: {
      hdCharId: 12, hairStyle: 'bob_clip', hairColor: '#5a341e', capColor: '#a66c38', beanieColor: '#a66c38',
      shirtColor: '#a66c38', sleeveColor: '', stripeColor: '#f5f1e6',
      pantsColor: '#2c4260', shoeColor: '#543826',
      skirt: true, shorts: false, sleeveless: false, longCoat: false, glasses: false, plaid: false,
      collarColor: '#f5f1e6', scarfColor: '', headbandColor: '#f2cf78',
      backpack: true, packColor: '#c8a878',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
  {
    hdCharId: 13,
    id: 'classic_kunio',
    cfg: {
      hdCharId: 13, hairStyle: 'pompadour', hairColor: '#1f1d20', capColor: '#1f1d20', beanieColor: '#1f1d20',
      shirtColor: '#22242a', sleeveColor: '', stripeColor: '',
      pantsColor: '#f2f4f6', shoeColor: '#22242a',
      skirt: false, shorts: true, sleeveless: true, longCoat: false, glasses: false, plaid: false,
      collarColor: '', scarfColor: '', headbandColor: '#c83846',
      backpack: false, packColor: '#353a44',
      customHairColor: '', customShirtColor: '', customPantsColor: '',
    },
  },
];

function normHexColor(hex) {
  if (!hex || typeof hex !== 'string') return '';
  const m = hex.trim().match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return '';
  const raw = m[1].toLowerCase();
  return '#' + (raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw);
}

export function getCampusOutfitDefaultColors(hdCharId = 0) {
  const n = CAMPUS_13_OUTFITS.length;
  const idx = (((Number(hdCharId) || 0) % n) + n) % n;
  const cfg = CAMPUS_13_OUTFITS[idx].cfg;
  const isHat = cfg.hairStyle === 'cap' || cfg.hairStyle === 'bucket' || cfg.hairStyle === 'beanie';
  const headColor = isHat ? (cfg.hairStyle === 'beanie' ? cfg.beanieColor : cfg.capColor) : cfg.hairColor;
  return {
    hairColor: normHexColor(headColor),
    shirtColor: normHexColor(cfg.shirtColor),
    pantsColor: normHexColor(cfg.pantsColor),
  };
}

export function getCampusOutfitById(hdCharId = 0) {
  const n = CAMPUS_13_OUTFITS.length;
  const idx = (((Number(hdCharId) || 0) % n) + n) % n;
  return { shortSleeve: false, sleeveless: false, shorts: false, ...CAMPUS_13_OUTFITS[idx].cfg };
}

/**
 * 统一构造 13 套角色穿搭（支持头发/帽、上衣、下装自由换色，3D 方块小人与 2D 热血小人 1:1 实时同步）
*/
export function buildCampusOutfit(hdCharId = 0, custom = {}) {
  const base = getCampusOutfitById(hdCharId);
  const defs = getCampusOutfitDefaultColors(base.hdCharId);
  const isHat = base.hairStyle === 'cap' || base.hairStyle === 'bucket' || base.hairStyle === 'beanie';

  const reqHair = normHexColor(custom.customHairColor);
  const reqShirt = normHexColor(custom.customShirtColor);
  const reqPants = normHexColor(custom.customPantsColor);

  const customHairColor = reqHair && reqHair !== defs.hairColor ? reqHair : '';
  const customShirtColor = reqShirt && reqShirt !== defs.shirtColor ? reqShirt : '';
  const customPantsColor = reqPants && reqPants !== defs.pantsColor ? reqPants : '';

  const out = {
    ...base,
    customHairColor,
    customShirtColor,
    customPantsColor,
  };
  if (customHairColor) {
    if (isHat) {
      out.capColor = customHairColor;
      out.beanieColor = customHairColor;
    } else {
      out.hairColor = customHairColor;
    }
  }
  if (customShirtColor) {
    out.shirtColor = customShirtColor;
    // 四中短袖保留白袖，其他上衣的袖色随主色联动。
    out.sleeveColor = '';
  }
  if (customPantsColor) {
    out.pantsColor = customPantsColor;
  }
  return out;
}

export const OUTFIT_DEFAULTS = { ...CAMPUS_13_OUTFITS[0].cfg };

// ========================
// 纹理小工具（足球五边形、篮球筋线）
// ========================
function createSoccerBallTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f5f7f8';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#1d2229';
  const spots = [
    [16, 16], [48, 14], [80, 16], [112, 14],
    [32, 34], [64, 32], [96, 34],
    [16, 50], [48, 52], [80, 50], [112, 52],
  ];
  for (const [x, y] of spots) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * 8.5, py = y + Math.sin(a) * 8.5;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBasketballTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#d96624';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(128, 32); ctx.stroke();
  for (const x of [0, 32, 64, 96]) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 64); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(32, 32, 18, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(96, 32, 18, 0, Math.PI * 2); ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTennisRacket() {
  const g = new THREE.Group();
  const matGrip = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.8 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0xd94b38, roughness: 0.4, metalness: 0.25 });
  const matStr = new THREE.MeshStandardMaterial({
    color: 0xf4f6f0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.7,
  });
  // 沿 +Y 由握柄向上至拍头搭建
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 6), matGrip);
  handle.position.y = 0.06;
  const throatL = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.16, 5), matFrame);
  throatL.position.set(-0.045, 0.24, 0); throatL.rotation.z = 0.26;
  const throatR = throatL.clone();
  throatR.position.x = 0.045; throatR.rotation.z = -0.26;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 6, 14), matFrame);
  hoop.scale.set(0.84, 1.15, 1.0);
  hoop.position.y = 0.46;
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.138, 12), matStr);
  strings.scale.set(0.82, 1.12, 1.0);
  strings.position.y = 0.46;
  g.add(handle, throatL, throatR, hoop, strings);
  // Rx(+2.0 rad ≈ 115°)：将 +Y 拍头映射至前臂局部 (0, -0.42, +0.91)，
  // 跑动时顺手朝前 (+Z)，准备与挥拍姿势下拍头自然斜上朝向球网、拍面正迎网球
  g.rotation.x = 2.0;
  g.position.set(0, -0.02, 0.02);
  return g;
}

// ========================
// 1:1 校园比例可爱体素方块 3D 小人几何缓存（v34：精准 1.650m 身高 + 4.1 头身匀称可爱比例，完美契合 1.61m 单车与 1.22m 跑道）
// 1 体素单位 u = 0.055m → 总高 30.0u = 1.650m（腿长 11.6u=0.638m / 躯干 10.2u=0.561m / 头+发 8.2u=0.451m），
// 肩宽 10.39u = 0.571m（贴近 0.55m 车把），头宽 6.2u = 0.341m（含发 0.385m），全平正交体素 + 无痕双节弯曲肘/膝关节
// ========================
const U = 0.055;
let _HUMAN_GEO = null;
function getHumanGeos() {
  if (_HUMAN_GEO) return _HUMAN_GEO;
  const uni = (w, h, d, tile) =>
    makeSkinBoxGeo(w, h, d, { px: tile, nx: tile, py: tile, ny: tile, pz: tile, nz: tile });

  _HUMAN_GEO = {
    // 躯干：6.4u 宽(0.352m) × 10.2u 高(0.561m) × 3.8u 厚(0.209m) —— 2× 高密 16×20 像素服装贴图
    torsoUpper: makeSkinBoxGeo(6.4 * U, 7.9 * U, 3.8 * U, {
      px: 'torso_side', nx: 'torso_side', py: 'torso_top', ny: 'torso_bot', pz: 'torso_front', nz: 'torso_back',
    }),
    torsoHem: makeSkinBoxGeo(6.4 * U, 2.3 * U, 3.8 * U, {
      px: 'hem_side', nx: 'hem_side', py: 'torso_bot', ny: 'torso_bot', pz: 'hem_front', nz: 'hem_back',
    }),
    bandChest:  uni(5.0 * U, 1.15 * U, 0.25 * U, 'white_clean'),
    placket:    uni(0.8 * U, 5.6 * U, 0.25 * U, 'white_clean'),
    neckBox:    uni(2.6 * U, 0.8 * U, 2.6 * U, 'neck_tex'),
    // 头部：6.2u 宽(0.341m) × 6.3u 高(0.347m) × 5.8u 深(0.319m) —— 16×16 精细五官 + 刘海 + 像素侧耳
    headBox: makeSkinBoxGeo(6.2 * U, 6.3 * U, 5.8 * U, {
      px: 'head_right', nx: 'head_left', py: 'head_top', ny: 'head_bottom', pz: 'head_front', nz: 'head_back',
    }),
    // 13 套校园纯正体素 3D 发型/帽饰（全 6 面精细发丝/编织/车线 UV，全 360° 严丝合缝）
    hairTop: makeSkinBoxGeo(7.0 * U, 1.8 * U, 6.5 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    hairSide:   uni(1.2 * U, 2.8 * U, 6.4 * U, 'hair_shade'),
    hairBack:   uni(7.0 * U, 5.8 * U, 1.8 * U, 'hair_shade'),
    // 寸头体素短顶
    crewTop: makeSkinBoxGeo(6.6 * U, 1.25 * U, 6.2 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    crewSide:   uni(1.0 * U, 2.0 * U, 5.8 * U, 'hair_shade'),
    crewBack:   uni(6.6 * U, 4.8 * U, 1.6 * U, 'hair_shade'),
    // 双马尾体素发束
    pigtailTie: uni(1.0 * U, 1.0 * U, 1.2 * U, 'headband_solid'),
    pigtailDrop:uni(1.8 * U, 5.4 * U, 2.0 * U, 'hair_strand'),
    // 高马尾体素发束
    ponyKnot:   uni(1.8 * U, 1.5 * U, 1.5 * U, 'headband_solid'),
    ponyTail:   uni(2.2 * U, 6.8 * U, 2.0 * U, 'hair_strand'),
    // 高丸子头体素发髻
    bunBall:    uni(3.2 * U, 2.7 * U, 3.0 * U, 'hair_strand'),
    // 齐肩短发（配发带 / 发卡）
    bobBack:    uni(7.0 * U, 6.9 * U, 1.8 * U, 'hair_shade'),
    bobSide:    uni(1.2 * U, 5.6 * U, 4.8 * U, 'hair_shade'),
    hairClip:   uni(1.7 * U, 0.55 * U, 0.45 * U, 'headband_solid'),
    bandSport:  uni(7.12 * U, 0.90 * U, 6.62 * U, 'accent_band'),
    bandWhite:  uni(7.20 * U, 0.30 * U, 6.70 * U, 'white_clean'),
    // 渔夫帽体素帽冠+360°宽檐
    bucketCrown: makeSkinBoxGeo(6.8 * U, 2.1 * U, 6.4 * U, {
      px: 'bucket_crown', nx: 'bucket_crown', py: 'bucket_brim', ny: 'bucket_crown', pz: 'bucket_crown', nz: 'bucket_crown',
    }),
    bucketBand: uni(7.0 * U, 0.55 * U, 6.6 * U, 'bucket_band'),
    bucketBrim: makeSkinBoxGeo(9.0 * U, 0.55 * U, 8.6 * U, {
      px: 'bucket_band', nx: 'bucket_band', py: 'bucket_brim', ny: 'bucket_brim', pz: 'bucket_band', nz: 'bucket_band',
    }),
    // 国夫刺猬头体素尖簇
    spikeMain:  uni(1.7 * U, 1.8 * U, 1.9 * U, 'hair_strand'),
    spikeSide:  uni(1.5 * U, 1.5 * U, 1.7 * U, 'hair_strand'),
    // 热血原版飞机头体素前顶
    pompTop: makeSkinBoxGeo(6.8 * U, 1.85 * U, 6.8 * U, {
      px: 'hair_strand', nx: 'hair_strand', py: 'head_top', ny: 'hair_shade', pz: 'hair_strand', nz: 'hair_shade',
    }),
    // 长发体素垂发
    longBack:   uni(7.0 * U, 9.8 * U, 1.9 * U, 'hair_shade'),
    longSide:   uni(1.2 * U, 7.0 * U, 5.0 * U, 'hair_shade'),
    // 鸭舌帽体素帽冠+白前贴+帽檐+帽下完整无缝后发与鬓角
    capCrown: makeSkinBoxGeo(6.8 * U, 2.1 * U, 6.4 * U, {
      px: 'cap_side', nx: 'cap_side', py: 'cap_brim', ny: 'cap_side', pz: 'cap_front', nz: 'cap_side',
    }),
    capFrontW:  uni(3.8 * U, 1.3 * U, 0.35 * U, 'white_clean'),
    capBrim:    uni(6.0 * U, 0.60 * U, 2.4 * U, 'cap_brim'),
    capBackHair:uni(6.7 * U, 5.2 * U, 1.8 * U, 'hair_shade'),
    capSideHair:uni(1.0 * U, 2.5 * U, 4.6 * U, 'hair_shade'),
    // 毛线帽体素卷边+帽顶+绒球
    beanieCuff: uni(7.1 * U, 1.3 * U, 6.6 * U, 'beanie_cuff'),
    beanieTop:  uni(6.4 * U, 2.1 * U, 6.0 * U, 'beanie_top'),
    beaniePom:  uni(1.5 * U, 1.5 * U, 1.5 * U, 'beanie_pom'),
    // 热血额带
    headband:   uni(6.4 * U, 0.70 * U, 6.0 * U, 'headband_solid'),
    headbandTail: uni(0.7 * U, 0.45 * U, 2.2 * U, 'headband_solid'),
    // 体素方框眼镜（#2, #6）
    glBarH:     uni(2.15 * U, 0.28 * U, 0.28 * U, 'glasses_tex'),
    glBarV:     uni(0.28 * U, 1.95 * U, 0.28 * U, 'glasses_tex'),
    glBridge:   uni(0.95 * U, 0.28 * U, 0.28 * U, 'glasses_tex'),
    glTemple:   uni(0.26 * U, 0.28 * U, 3.4 * U, 'glasses_tex'),
    // 领口/毛领、围巾、白大褂下摆、百褶短裙
    collarWrap: uni(6.7 * U, 1.15 * U, 4.3 * U, 'collar_tex'),
    collarTie:  uni(1.8 * U, 2.2 * U, 0.38 * U, 'collar_tex'),
    scarfWrap:  uni(6.9 * U, 1.75 * U, 4.7 * U, 'scarf_tex'),
    scarfTail:  uni(1.8 * U, 4.1 * U, 0.75 * U, 'scarf_tex'),
    plaidH:     uni(6.55 * U, 0.55 * U, 0.22 * U, 'white_clean'),
    plaidV:     uni(0.55 * U, 7.6 * U, 0.22 * U, 'white_clean'),
    coatSide:   uni(2.85 * U, 4.6 * U, 4.1 * U, 'coat_tail'),
    coatBack:   uni(6.5 * U, 4.6 * U, 0.9 * U, 'coat_tail'),
    skirtBody: makeSkinBoxGeo(6.9 * U, 4.15 * U, 4.4 * U, {
      px: 'skirt_side', nx: 'skirt_side', py: 'hem_front', ny: 'hem_front', pz: 'skirt_side', nz: 'skirt_side',
    }),
    skirtHem:   uni(7.05 * U, 0.55 * U, 4.55 * U, 'skirt_side'),
    // 轻薄背部双肩包（拉链 + 校徽布章 + 侧水壶网袋）
    packBody: makeSkinBoxGeo(5.0 * U, 6.2 * U, 2.0 * U, {
      px: 'pack_side', nx: 'pack_side', py: 'pack_top', ny: 'pack_top', pz: 'pack_front', nz: 'pack_front',
    }),
    packPocket: makeSkinBoxGeo(3.8 * U, 2.4 * U, 0.7 * U, {
      px: 'pack_side', nx: 'pack_side', py: 'pack_top', ny: 'pack_top', pz: 'pack_pocket', nz: 'pack_pocket',
    }),
    // 体素双节弯曲手臂（衣袖版 + 裸臂无袖/短袖版，实时无缝切换）
    upperArm: makeSkinBoxGeo(1.95 * U, 4.8 * U, 2.4 * U, {
      px: 'arm_up_s', nx: 'arm_up_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_up_f', nz: 'arm_up_f',
    }),
    upperArmBare: makeSkinBoxGeo(1.95 * U, 4.8 * U, 2.4 * U, {
      px: 'bare_up_s', nx: 'bare_up_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_up_f', nz: 'bare_up_f',
    }),
    elbowJoint: makeSkinBoxGeo(1.92 * U, 1.8 * U, 2.36 * U, {
      px: 'arm_up_s', nx: 'arm_up_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_up_f', nz: 'arm_up_f',
    }),
    elbowJointBare: makeSkinBoxGeo(1.92 * U, 1.8 * U, 2.36 * U, {
      px: 'bare_up_s', nx: 'bare_up_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_up_f', nz: 'bare_up_f',
    }),
    lowerArm: makeSkinBoxGeo(1.95 * U, 3.2 * U, 2.4 * U, {
      px: 'arm_lo_s', nx: 'arm_lo_s', py: 'arm_top', ny: 'arm_top', pz: 'arm_lo_f', nz: 'arm_lo_f',
    }),
    lowerArmBare: makeSkinBoxGeo(1.95 * U, 3.2 * U, 2.4 * U, {
      px: 'bare_lo_s', nx: 'bare_lo_s', py: 'hand_bot', ny: 'hand_bot', pz: 'bare_lo_f', nz: 'bare_lo_f',
    }),
    hand: makeSkinBoxGeo(1.90 * U, 2.1 * U, 2.3 * U, {
      px: 'hand_s', nx: 'hand_s', py: 'hand_bot', ny: 'hand_bot', pz: 'hand_f', nz: 'hand_f',
    }),
    // 体素双节弯曲腿 + 系带球鞋（鞋底精确落于 y = 0.000m）
    thigh: makeSkinBoxGeo(3.0 * U, 5.8 * U, 3.2 * U, {
      px: 'thigh_s', nx: 'thigh_s', py: 'hem_front', ny: 'hem_front', pz: 'thigh_f', nz: 'thigh_f',
    }),
    kneeJoint: makeSkinBoxGeo(2.96 * U, 2.0 * U, 3.16 * U, {
      px: 'shin_s', nx: 'shin_s', py: 'shin_f', ny: 'shin_f', pz: 'shin_f', nz: 'shin_f',
    }),
    shinUpper: makeSkinBoxGeo(3.0 * U, 2.5 * U, 3.2 * U, {
      px: 'shin_s', nx: 'shin_s', py: 'shin_f', ny: 'shin_f', pz: 'shin_f', nz: 'shin_f',
    }),
    shinCuff: makeSkinBoxGeo(3.0 * U, 1.5 * U, 3.2 * U, {
      px: 'cuff_s', nx: 'cuff_s', py: 'cuff_f', ny: 'cuff_f', pz: 'cuff_f', nz: 'cuff_f',
    }),
    shoeUpper: makeSkinBoxGeo(3.0 * U, 1.15 * U, 4.1 * U, {
      px: { tile: 'shoe_side', flipX: true }, nx: 'shoe_side', py: 'shoe_top', ny: 'shoe_sole_f', pz: 'shoe_front', nz: 'shoe_back',
    }),
    shoeSole: makeSkinBoxGeo(3.0 * U, 0.65 * U, 4.1 * U, {
      px: 'shoe_sole_s', nx: 'shoe_sole_s', py: 'shoe_sole_f', ny: 'shoe_sole_f', pz: 'shoe_sole_f', nz: 'shoe_sole_f',
    }),
    shoeWhite: makeSkinBoxGeo(3.0 * U, 1.8 * U, 4.1 * U, {
      px: { tile: 'shoe_side', flipX: true }, nx: 'shoe_side', py: 'shoe_top', ny: 'shoe_sole_f', pz: 'shoe_front', nz: 'shoe_back',
    }),
  };
  return _HUMAN_GEO;
}

// ========================
// 角色水彩/冷暖色阶着色补丁（与全校《垂钓手记》植物质感 + 水彩脚影完全统一，4 种画风均生效）
// - 物体局部坐标驱动柔和手绘水彩颜料晕染与上下积色渐变（走动 0 滑动、0 闪烁）；
// - 4 阶暖阳高光 / 清透中调 / 冷青紫水彩影 / 深靛底影 + 柔和冷蓝天光侧缘反光；
// - 严格同步全校昼夜 sunMod 与真实树影 getShadowMask()，并写 alpha=1.0 保留像素模式 1px 轮廓。
// ========================
const HM_VERT_PARS = /* glsl */ `
varying vec3 vHmWorldN;
varying vec3 vHmLocalP;
varying vec3 vHmWorldP;
`;

const HM_VERT_MAIN = /* glsl */ `
#include <project_vertex>
vHmLocalP = position;
vHmWorldP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vHmWorldN = normalize( mat3( modelMatrix ) * normal );
`;

const HM_FRAG_PARS = /* glsl */ `
#include <shadowmask_pars_fragment>
varying vec3 vHmWorldN;
varying vec3 vHmLocalP;
varying vec3 vHmWorldP;
uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform float uDayFactor;
uniform float uStyleMix;

float hmHash3( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float hmNoise3( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix(
      mix( hmHash3( i + vec3( 0.0, 0.0, 0.0 ) ), hmHash3( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
      mix( hmHash3( i + vec3( 0.0, 1.0, 0.0 ) ), hmHash3( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ),
      f.y
    ),
    mix(
      mix( hmHash3( i + vec3( 0.0, 0.0, 1.0 ) ), hmHash3( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
      mix( hmHash3( i + vec3( 0.0, 1.0, 1.0 ) ), hmHash3( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ),
      f.y
    ),
    f.z
  );
}

vec3 hmWatercolorShade( vec3 albedo, float sm, vec3 vNorm, vec3 viewPos ) {
  vec3 n = normalize( vHmWorldN );
  vec3 sunMod = mix( vec3( 0.095, 0.14, 0.26 ), mix( vec3( 1.0 ), uSunTint * 1.04, 0.40 ), uDayFactor );

  // 柔和保留精细像素色相的水彩颜料基底（既与植物/水彩影融为一体，又不糊掉 16×16 精致五官与衣褶细节）
  float lum = dot( albedo, vec3( 0.299, 0.587, 0.114 ) );
  vec3 base = mix( vec3( lum ), albedo, 0.94 );

  // 物体局部水彩笔触晕染与上下积色层次（完全锁定于角色局部空间，行走绝不漂移闪烁）
  float washA = hmNoise3( vHmLocalP * 6.8 + vec3( 1.7, 3.1, 2.3 ) );
  float washB = hmNoise3( vHmLocalP * 14.5 + vec3( 5.3, 2.9, 8.1 ) );
  float wash = washA * 0.68 + washB * 0.32;
  float vGrad = clamp( vHmLocalP.y * 2.4 + 0.5, 0.0, 1.0 );

  // 光照主值：太阳漫反射 + 顶光柔和包裹 + 轻水彩微晕染 + 树影遮挡
  float ndl = dot( n, uSunDir );
  float q = ndl * 0.78 + n.y * 0.24 + ( vGrad - 0.45 ) * 0.10 + ( wash - 0.5 ) * 0.08;
  q -= 0.46 * ( 1.0 - smoothstep( 0.16, 0.84, sm ) );

  // 4 阶水彩冷暖色带（暖奶油阳顶 -> 清透主色 -> 清透青紫水彩影 -> 深靛底影）
  vec3 cHi   = base * vec3( 1.12, 1.08, 0.94 ) + vec3( 0.018, 0.014, 0.004 );
  vec3 cLit  = base * vec3( 1.02, 1.00, 0.96 ) + vec3( 0.006, 0.005, 0.002 );
  vec3 cShd  = base * vec3( 0.56, 0.66, 0.88 ) + vec3( 0.012, 0.020, 0.042 );
  vec3 cDeep = base * vec3( 0.38, 0.46, 0.72 ) + vec3( 0.010, 0.016, 0.036 );

  // 柔和阶梯水彩过渡（像素模式干脆利落，高清模式保留极微妙水彩晕边不死板）
  float softW = mix( 0.075, 0.032, clamp( uStyleMix, 0.0, 1.0 ) );
  vec3 col = mix( cDeep, cShd, smoothstep( -0.24 - softW, -0.24 + softW, q ) );
  col = mix( col, cLit, smoothstep( 0.16 - softW, 0.16 + softW, q ) );
  col = mix( col, cHi,  smoothstep( 0.74 - softW, 0.74 + softW, q ) );

  // 轻微水彩颜料色相漂移（受光偏暖、背光偏冷青，让精细像素肌肤与服装通透不脏灰）
  vec3 washTint = mix( vec3( 0.96, 0.99, 1.04 ), vec3( 1.04, 1.01, 0.96 ), wash );
  col *= mix( vec3( 1.0 ), washTint, 0.24 );

  // 背光侧缘淡青天光反光（避免黑发/深蓝裤变死黑块）
  vec3 viewDir = normalize( cameraPosition - vHmWorldP );
  float rimTerm = clamp( 1.0 - max( 0.0, dot( n, viewDir ) ), 0.0, 1.0 );
  float rim = rimTerm > 1e-4 ? pow( rimTerm, 2.2 ) : 0.0;
  col += vec3( 0.014, 0.024, 0.042 ) * rim * ( 1.0 - smoothstep( 0.15, 0.55, q ) );

  vec3 outCol = col * sunMod;
  vec3 vn = normalize( vNorm );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight hpl;
    vec3 hpacc = vec3( 0.0 );
    float hpn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -viewPos, hpl );
      hpn = max( 0.0, dot( vn, hpl.direction ) );
      hpacc += hpl.color * ( 0.14 + ( hpn > 1e-4 ? ( 0.68 * pow( hpn, 0.72 ) ) : 0.0 ) );
    }
    #pragma unroll_loop_end
    outCol += base * RECIPROCAL_PI * hpacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight hsl;
    vec3 hsacc = vec3( 0.0 );
    float hsn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -viewPos, hsl );
      hsn = max( 0.0, dot( vn, hsl.direction ) );
      hsacc += hsl.color * ( 0.16 + ( hsn > 1e-4 ? ( 0.70 * pow( hsn, 0.72 ) ) : 0.0 ) );
    }
    #pragma unroll_loop_end
    outCol += base * RECIPROCAL_PI * hsacc;
  #endif
  return outCol;
}
`;

function patchWatercolorHumanMat(m) {
  if (!m || m.userData._pxShade === 'human') return m;
  m.userData._pxShade = 'human'; // 跳过 pixel-shading 二次接管，由角色专属水彩着色器统一渲染
  m.customProgramCacheKey = () => (m.map ? 'campus_human_watercolor_v3_tex' : 'campus_human_watercolor_v3');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
      uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uStyleMix: CAMPUS_3TO2_UNIFORMS.uStyleMix,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + HM_VERT_PARS)
      .replace('#include <project_vertex>', HM_VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + HM_FRAG_PARS)
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight = hmWatercolorShade( diffuseColor.rgb, getShadowMask(), normal, vViewPosition );
#include <opaque_fragment>
if ( uStyleMix > 0.5 ) gl_FragColor.a = 1.0;`
      );
  };
  return m;
}

const _SHARED_HUMAN_MATS = new Map();
function getSharedHumanMat(color, roughness = 0.95, flatShading = true) {
  const hex = typeof color === 'number' ? color : new THREE.Color(color).getHex();
  const key = `${hex}|${roughness}|${flatShading ? 1 : 0}`;
  let m = _SHARED_HUMAN_MATS.get(key);
  if (!m) {
    m = patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.0, flatShading }));
    _SHARED_HUMAN_MATS.set(key, m);
  }
  return m;
}

const _SHARED_SKIN_ATLAS_MATS = new WeakMap();
function getSharedSkinAtlasMat(skinTex) {
  let m = _SHARED_SKIN_ATLAS_MATS.get(skinTex);
  if (!m) {
    m = patchWatercolorHumanMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: skinTex,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
      })
    );
    m.userData._sharedAtlas = true;
    _SHARED_SKIN_ATLAS_MATS.set(skinTex, m);
  }
  return m;
}

// ========================
// 方案 A：真实人形轮廓的平面投影水彩影系统（全校百余角色共享 12 层 InstancedMesh = 全校仅 12 次 DrawCall）
// - 实时读取角色全部 12 块骨骼（头/发型帽檐/躯干/书包/双臂大中小节/双腿大中小节）的世界矩阵，
// 严格沿全校太阳方向 -uSunDir 平面投影至角色所在真实地面标高 aGroundY；
// - 单块凸盒投影后 FrontSide 自动剔除背光面（块内 0 自重叠），12 分层采用单调递减微层高（0.044m→0.022m，步长 2mm）
// 配合 renderOrder 10..21 + depthWrite:true + LessDepth，无需模板缓冲即可 100% 杜绝肢体重叠双黑
// - 着色呈现不虚糊的《垂钓手记》冷青水彩晕染：脚踝深冷靛核 → 躯干清透青蓝流动水彩 → 头顶柔透天青收尾，
// 黄昏自动过渡冷紫靛且影长自然拉长，跳跃时影子随高度真实离脚滑动，且保留目标 alpha 零干扰 pixel-pass 描边
// ========================
const ALL_PLANAR_HUMANS = new Set();
const PLANAR_MAX_INST = 220;
const PLANAR_LAYER_COUNT = 12;
let _planarShadowSys = null;
const _psTmpPos = new THREE.Vector3();
const _psTmpCam = new THREE.Vector3();
const _psTmpDir = new THREE.Vector3();
const _psTmpMat = new THREE.Matrix4();
const _psTmpLocal = new THREE.Matrix4();
const _psTmpT = new THREE.Vector3();
const _psTmpQ = new THREE.Quaternion();
const _psTmpS = new THREE.Vector3();

function createPlanarShadowMaterial(layerIndex) {
  const layerY = 0.044 - layerIndex * 0.0020; // 12 层严格单调递减，每层间隔 2mm → 11~126+ 位深度隔离零重叠
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
      uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
      uLayerY: { value: layerY },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aGroundY;
      uniform vec3 uSunDir;
      uniform float uLayerY;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        vec4 wPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = max(0.0, wPos.y - aGroundY);
        // 太阳越低影长自然拉长（限制最低仰角防黄昏影过长穿屏）
        float sunY = max(0.46, uSunDir.y);
        vec2 projXZ = wPos.xz - (uSunDir.xz / sunY) * h;
        vec3 shadowW = vec3(projXZ.x, aGroundY + uLayerY, projXZ.y);
        vHeight = h;
        vWorldXZ = projXZ;
        vec4 mvPosition = viewMatrix * vec4(shadowW, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uDayFactor;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        #include <logdepthbuf_fragment>
        // 按人体离地高度产生自然水彩浓淡变化（脚踝深青靛接地 → 躯干清透青蓝 → 头顶柔和天青）
        float hNorm = clamp(vHeight / 1.70, 0.0, 1.0);
        float footCore = 1.0 - smoothstep(0.0, 0.30, hNorm);
        float tipFade  = smoothstep(0.62, 1.0, hNorm);

        // 世界空间锁定的柔和双频水彩晕染色偏（静止/走动 0 闪烁，呈现手绘水彩颜料流动感）
        float wash = 0.5 + 0.5 * sin(vWorldXZ.x * 4.6 + vWorldXZ.y * 3.5) * cos(vWorldXZ.x * 3.1 - vWorldXZ.y * 5.2);

        // 白天：清透《垂钓手记》冷青蓝透明水彩罩染（乘法滤色：吸收暖红、保留冷青蓝，暗柏油/建筑阴影内绝不发光泛青！）
        // 黄昏：自动过渡为冷紫靛水彩；夜晚：柔和压暗
        float sunsetMix = smoothstep(0.95, 0.58, uDayFactor) * smoothstep(0.25, 0.55, uDayFactor);
        float strength  = mix(0.32, 1.0, smoothstep(0.18, 0.68, uDayFactor));

        vec3 dayCore = vec3(0.15, 0.40, 0.72);
        vec3 dayMid  = vec3(0.24, 0.56, 0.88);
        vec3 dayWash = vec3(0.29, 0.62, 0.84);
        vec3 dayTip  = vec3(0.34, 0.65, 0.92);

        vec3 sunCore = vec3(0.24, 0.25, 0.66);
        vec3 sunMid  = vec3(0.36, 0.37, 0.82);
        vec3 sunWash = vec3(0.42, 0.35, 0.78);
        vec3 sunTip  = vec3(0.46, 0.44, 0.86);

        vec3 coreCol = mix(dayCore, sunCore, sunsetMix);
        vec3 midCol  = mix(dayMid,  sunMid,  sunsetMix);
        vec3 washCol = mix(dayWash, sunWash, sunsetMix);
        vec3 tipCol  = mix(dayTip,  sunTip,  sunsetMix);

        vec3 filterCol = mix(midCol, washCol, wash * 0.52);
        filterCol = mix(filterCol, coreCol, footCore * 0.70);
        filterCol = mix(filterCol, tipCol, tipFade * 0.38);

        // 夜晚平滑收敛至柔和透明影（1.0 = 无变化）
        vec3 finalMul = mix(vec3(1.0), filterCol, strength);

        // 物理水彩罩染混合（out.rgb = dst.rgb * finalMul，且严格保留目标 alpha 零干扰 pixel-pass 描边！）
        gl_FragColor = vec4(finalMul, 1.0);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    depthFunc: THREE.LessDepth,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  mat.userData.noPixelShade = true;
  return mat;
}

function ensurePlanarShadowSystem(scene) {
  if (_planarShadowSys && _planarShadowSys.scene === scene) return _planarShadowSys;
  if (!scene) return null;
  const grp = new THREE.Group();
  grp.name = 'Campus_HumanPlanarWatercolorShadows';
  grp.frustumCulled = false;

  const layers = [];
  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const groundArr = new Float32Array(PLANAR_MAX_INST);
    const groundAttr = new THREE.InstancedBufferAttribute(groundArr, 1);
    groundAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aGroundY', groundAttr);

    const mat = createPlanarShadowMaterial(i);
    const mesh = new THREE.InstancedMesh(geo, mat, PLANAR_MAX_INST);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 10 + i;
    mesh.userData.noPixelShade = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    grp.add(mesh);
    layers.push({ mesh, groundArr, groundAttr, count: 0 });
  }
  scene.add(grp);

  const prevBeforeRender = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, sc, camera, ...rest) {
    if (typeof prevBeforeRender === 'function') prevBeforeRender.call(this, renderer, sc, camera, ...rest);
    if (camera) updatePlanarWatercolorShadows(camera);
  };

  _planarShadowSys = { scene, grp, layers };
  return _planarShadowSys;
}

function pushShadowPart(layer, bone, cx, cy, cz, sx, sy, sz, groundY) {
  const idx = layer.count;
  if (idx >= PLANAR_MAX_INST) return;
  _psTmpT.set(cx, cy, cz);
  _psTmpQ.identity();
  _psTmpS.set(sx, sy, sz);
  _psTmpLocal.compose(_psTmpT, _psTmpQ, _psTmpS);
  _psTmpMat.multiplyMatrices(bone.matrixWorld, _psTmpLocal);
  layer.mesh.setMatrixAt(idx, _psTmpMat);
  layer.groundArr[idx] = groundY;
  layer.count = idx + 1;
}

function updatePlanarWatercolorShadows(camera) {
  if (!_planarShadowSys) return;
  const layers = _planarShadowSys.layers;
  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].count = 0;

  // 全校俯瞰视角（视野跨度 > 215m）下 1.7m 小人投影不足 1px，直接清空并跳过全部计算
  if (camera.isOrthographicCamera) {
    const span = (camera.top - camera.bottom) / Math.max(1e-4, camera.zoom);
    if (span > 215) {
      for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].mesh.count = 0;
      return;
    }
  }

  // 取得视距中心（正交相机距目标 340m，直接沿相机视线落至地面 y=0 附近或取玩家附近 115m）
  const camPos = camera.getWorldPosition(_psTmpCam);
  // 独立室内空间（x > 1100）无室外太阳，不投射平面人影
  if (camPos.x > 1100) {
    for (let i = 0; i < PLANAR_LAYER_COUNT; i++) layers[i].mesh.count = 0;
    return;
  }
  let focusX = camPos.x;
  let focusZ = camPos.z;
  if (camera.isOrthographicCamera) {
    _psTmpDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    if (Math.abs(_psTmpDir.y) > 0.05) {
      const t = -camPos.y / _psTmpDir.y;
      focusX = camPos.x + _psTmpDir.x * t;
      focusZ = camPos.z + _psTmpDir.z * t;
    }
  }
  const maxD2 = 115 * 115;

  for (const h of ALL_PLANAR_HUMANS) {
    if (!h.visible || !h.parent) continue;
    // 检查祖先链是否可见（过滤离场或隐藏的联机角色与远距整组隐藏的操场 NPC / 行人）
    let p = h.parent;
    let vis = true;
    while (p) {
      if (!p.visible) { vis = false; break; }
      p = p.parent;
    }
    if (!vis) continue;

    const isPlayer = !!h.userData.isPlayer;
    // 支持包裹在独立 root Group 内的行人 NPC / 联机玩家
    const anchor = h.userData.worldAnchor || (isPlayer ? h.parent : (
      (h.parent && h.position.x === 0 && h.position.z === 0 && (h.parent.position.x !== 0 || h.parent.position.z !== 0))
        ? h.parent
        : h
    ));
    const refPos = anchor ? anchor.position : h.position;
    if (refPos.x > 1100) continue;
    const dx = refPos.x - focusX;
    const dz = refPos.z - focusZ;
    if (!isPlayer && dx * dx + dz * dz > maxD2) continue;

    h.updateMatrixWorld(true);
    const groundObj = anchor || h;
    _psTmpPos.setFromMatrixPosition(groundObj.matrixWorld);
    const groundY = _psTmpPos.y;

    const L = h.userData.limbs;
    const P = h.userData.parts;
    if (!L || !P) continue;

    // 0: 头部
    pushShadowPart(layers[0], L.headGroup, 0, 3.15 * U, 0, 6.2 * U, 6.3 * U, 5.8 * U, groundY);

    // 1: 当前生效的发型 / 帽饰剪影（鸭舌帽/渔夫帽/长发/双马尾/高马尾/丸子头）
    const slots = P.hairSlots;
    if (slots?.cap?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 6.5 * U, 0.9 * U, 6.8 * U, 2.0 * U, 8.2 * U, groundY);
    } else if (slots?.bucket?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 6.4 * U, 0.0, 9.0 * U, 2.4 * U, 8.6 * U, groundY);
    } else if (slots?.long?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 4.4 * U, -1.6 * U, 6.8 * U, 7.6 * U, 4.0 * U, groundY);
    } else if (slots?.pigtails?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 5.2 * U, -0.3 * U, 10.0 * U, 4.6 * U, 6.2 * U, groundY);
    } else if (slots?.ponytail?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 5.4 * U, -1.8 * U, 6.8 * U, 4.4 * U, 8.2 * U, groundY);
    } else if (slots?.bun?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.6 * U, -0.8 * U, 6.8 * U, 3.4 * U, 6.8 * U, groundY);
    } else if (slots?.beanie?.visible) {
      pushShadowPart(layers[1], L.headGroup, 0, 7.2 * U, -0.1 * U, 7.0 * U, 2.8 * U, 6.4 * U, groundY);
    } else {
      pushShadowPart(layers[1], L.headGroup, 0, 7.0 * U, -0.1 * U, 7.0 * U, 1.8 * U, 6.5 * U, groundY);
    }

    // 2: 躯干
    pushShadowPart(layers[2], L.upperBody, 0, 5.1 * U, 0, 6.4 * U, 10.2 * U, 3.8 * U, groundY);

    // 3: 双肩书包（仅背着时投影）
    if (P.backpackMesh?.visible) {
      pushShadowPart(layers[3], L.upperBody, 0, 5.7 * U, -2.9 * U, 5.0 * U, 6.2 * U, 2.0 * U, groundY);
    }

    // 4~7: 左右大臂 + 小臂与手（实时随摆臂/奔跑/跳跃/拍球角度变化）
    pushShadowPart(layers[4], L.armL, 0, -1.6 * U, 0, 1.95 * U, 4.8 * U, 2.4 * U, groundY);
    pushShadowPart(layers[5], L.forearmL, 0, -2.65 * U, 0, 1.95 * U, 5.3 * U, 2.4 * U, groundY);
    pushShadowPart(layers[6], L.armR, 0, -1.6 * U, 0, 1.95 * U, 4.8 * U, 2.4 * U, groundY);
    pushShadowPart(layers[7], L.forearmR, 0, -2.65 * U, 0, 1.95 * U, 5.3 * U, 2.4 * U, groundY);

    // 8~11: 左右大腿 + 小腿与鞋（实时随迈步/屈膝/踢球变化）
    pushShadowPart(layers[8], L.legL, 0, -2.9 * U, 0, 3.0 * U, 5.8 * U, 3.2 * U, groundY);
    pushShadowPart(layers[9], L.shinL, 0, -2.9 * U, 0.2 * U, 3.0 * U, 5.8 * U, 3.8 * U, groundY);
    pushShadowPart(layers[10], L.legR, 0, -2.9 * U, 0, 3.0 * U, 5.8 * U, 3.2 * U, groundY);
    pushShadowPart(layers[11], L.shinR, 0, -2.9 * U, 0.2 * U, 3.0 * U, 5.8 * U, 3.8 * U, groundY);
  }

  for (let i = 0; i < PLANAR_LAYER_COUNT; i++) {
    const lay = layers[i];
    lay.mesh.count = lay.count;
    if (lay.count > 0) {
      lay.mesh.instanceMatrix.needsUpdate = true;
      lay.groundAttr.needsUpdate = true;
    }
  }
}

function shadeHex(color, mul = 0.82) {
  const c = new THREE.Color(color);
  c.multiplyScalar(mul);
  return c.getHex();
}

const _AMB_BONE_GEO_CACHE = new Map();
const _ambMergeMat4 = new THREE.Matrix4();
const _ambMergeNMat = new THREE.Matrix3();
const _ambMergeV3 = new THREE.Vector3();
const _ambMergeN3 = new THREE.Vector3();
const _FLIP_TRI = [0, 2, 1];

/**
 * 将同一刚性骨骼下共享同一像素图集材质的多个子网格合并为单张缓存 BufferGeometry（DrawCall 31→10，零画质损失）
*/
function mergeRigidBoneMeshes(cacheKey, rootBone, targetMeshes) {
  const cached = _AMB_BONE_GEO_CACHE.get(cacheKey);
  if (cached) return cached;
  const geo = buildRigidMergedGeometry(rootBone, targetMeshes);
  _AMB_BONE_GEO_CACHE.set(cacheKey, geo);
  return geo;
}

function buildRigidMergedGeometry(rootBone, targetMeshes) {
  rootBone.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootBone.matrixWorld).invert();
  const parts = [];
  let totalVerts = 0;

  for (let mi = 0; mi < targetMeshes.length; mi++) {
    const m = targetMeshes[mi];
    if (!m || !m.geometry) continue;
    const g = m.geometry;
    const posA = g.attributes.position;
    const norA = g.attributes.normal;
    const uvA = g.attributes.uv;
    if (!posA || !norA || !uvA) continue;
    const idx = g.index;
    const cnt = idx ? idx.count : posA.count;
    const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld);
    _ambMergeNMat.getNormalMatrix(relMat);
    const flip = relMat.determinant() < 0;
    const pos = new Float32Array(cnt * 3);
    const nor = new Float32Array(cnt * 3);
    const uv = new Float32Array(cnt * 2);
    for (let i = 0; i < cnt; i++) {
      const j = flip ? i - (i % 3) + _FLIP_TRI[i % 3] : i;
      const k = idx ? idx.getX(j) : j;
      _ambMergeV3.fromBufferAttribute(posA, k).applyMatrix4(relMat);
      pos[i * 3 + 0] = _ambMergeV3.x;
      pos[i * 3 + 1] = _ambMergeV3.y;
      pos[i * 3 + 2] = _ambMergeV3.z;
      _ambMergeN3.fromBufferAttribute(norA, k).applyMatrix3(_ambMergeNMat).normalize();
      nor[i * 3 + 0] = _ambMergeN3.x;
      nor[i * 3 + 1] = _ambMergeN3.y;
      nor[i * 3 + 2] = _ambMergeN3.z;
      uv[i * 2 + 0] = uvA.getX(k);
      uv[i * 2 + 1] = uvA.getY(k);
    }
    parts.push({ cnt, pos, nor, uv });
    totalVerts += cnt;
  }

  const posOut = new Float32Array(totalVerts * 3);
  const norOut = new Float32Array(totalVerts * 3);
  const uvOut = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const p of parts) {
    posOut.set(p.pos, off * 3);
    norOut.set(p.nor, off * 3);
    uvOut.set(p.uv, off * 2);
    off += p.cnt;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  geo.computeBoundingSphere();
  return geo;
}

const HUMAN_DRAW_MERGE = true;

/**
 * 小人绘制合批：同一刚性骨骼下、共用同一材质的「当前可见」方块网格并成 1 个网格。
 * 原网格仅隐藏不删除（换装/发型/书包等可见性开关与剪影同步逻辑完全不变），换装后重新调用即可重建。
 * 头带飘带（bandTailL/R）等独立摆动的网格不参与合并。
 * @param {THREE.Object3D} human
 * @param {(o: THREE.Mesh) => boolean} pick 选择哪些网格参与合并
 * @param {string} tag 存放状态的 userData 键
 */
function mergeHumanMeshesByBone(human, pick, tag) {
  const limbs = human.userData.limbs;
  const st = human.userData[tag] || (human.userData[tag] = { merged: [], hidden: [] });
  for (const m of st.merged) {
    if (m.parent) m.parent.remove(m);
    m.geometry.dispose();
  }
  for (const o of st.hidden) o.visible = true;
  st.merged.length = 0;
  st.hidden.length = 0;

  human.updateMatrixWorld(true);
  const bones = new Set();
  for (const k of Object.keys(limbs)) {
    const b = limbs[k];
    if (b && !b.isMesh) bones.add(b);
  }
  const swingSet = new Set([limbs.bandTailL, limbs.bandTailR]);
  const buckets = new Map();

  human.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || swingSet.has(o) || !pick(o)) return;
    const a = o.geometry && o.geometry.attributes;
    if (!a || !a.position || !a.normal || !a.uv) return;
    for (let c = o; c && c !== human; c = c.parent) if (!c.visible) return;
    let bone = o.parent;
    while (bone && bone !== human && !bones.has(bone)) bone = bone.parent;
    if (!bone || bone === human) return;
    const key = `${bone.uuid}|${o.material.uuid}`;
    let b = buckets.get(key);
    if (!b) { b = { bone, mat: o.material, meshes: [] }; buckets.set(key, b); }
    b.meshes.push(o);
  });

  let saved = 0;
  for (const { bone, mat, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    const geo = buildRigidMergedGeometry(bone, meshes);
    const mm = new THREE.Mesh(geo, mat);
    const first = meshes[0];
    mm.name = 'HumanMergedBone';
    mm.castShadow = first.castShadow;
    mm.receiveShadow = first.receiveShadow;
    mm.renderOrder = first.renderOrder;
    if (first.userData.noPixelShade) mm.userData.noPixelShade = true;
    if (first.userData._isSil) mm.userData._isSil = true;
    bone.add(mm);
    st.merged.push(mm);
    for (const o of meshes) { o.visible = false; st.hidden.push(o); }
    saved += meshes.length - 1;
  }
  return saved;
}

// 主角/联机玩家（可换装图集小人）
export function mergeHumanDrawCalls(human) {
  if (!HUMAN_DRAW_MERGE || !human || !human.userData) return 0;
  const p = human.userData.parts;
  if (!p || !human.userData.limbs || !p.useAtlas || !p.mSkinAtlas || p.isPreview || human.userData.drawMergedStatic) return 0;
  return mergeHumanMeshesByBone(human, (o) => o.material === p.mSkinAtlas, '_liveMerge');
}

// 联机静止站姿仅绘制一次。移动或做动作时切回原骨架，换装时再重建站姿。
export function setRemoteRestPose(human, enabled) {
  const data = human.userData;
  const limbs = data.limbs;
  if (!limbs || !data.parts?.mSkinAtlas) return;
  if (enabled && !data.restMesh) {
    resetNeutralPose(limbs);
    setIceSkatesVisible(limbs, false);
    const pieces = [];
    limbs.bodyRoot.traverseVisible((node) => {
      if (node.isMesh && node.material === data.parts.mSkinAtlas) pieces.push(node);
    });
    if (!pieces.length) return;
    data.restMesh = new THREE.Mesh(buildRigidMergedGeometry(human, pieces), data.parts.mSkinAtlas);
    data.restMesh.name = 'RemoteRestPose';
    human.add(data.restMesh);
  }
  if (data.restMesh) {
    data.restMesh.visible = enabled;
    limbs.bodyRoot.visible = !enabled;
  }
}

// 只释放该人物独有的合并几何。材质、皮肤和原始方块由角色系统共享。
export function disposeRemotePoseGeometry(human, leaving = false) {
  const data = human.userData;
  if (data.restMesh) {
    setRemoteRestPose(human, false);
    human.remove(data.restMesh);
    data.restMesh.geometry.dispose();
    data.restMesh = null;
  }
  if (leaving) {
    for (const piece of data._liveMerge?.merged || []) piece.geometry.dispose();
  }
}

// 主角 X-Ray 剪影（填充 + 外描边两层，每帧各 ~33 次 DrawCall）
export function mergeSilhouetteDrawCalls(sil) {
  if (!HUMAN_DRAW_MERGE || !sil || !sil.userData || !sil.userData.limbs) return 0;
  return mergeHumanMeshesByBone(sil, (o) => !!o.userData._isSil, '_silMerge');
}
// ========================
// 1. 纯正体素像素风 Q 版 3D 小人（复刻极简高颜值方块小人 + 双节真弯曲关节 + 10 表情与悬浮像素氛围图标）
// ========================
export function createPixelHuman3D(opts = {}) {
  const cfg = {
    ...OUTFIT_DEFAULTS,
    shortSleeve: opts.hdCharId ? false : OUTFIT_DEFAULTS.shortSleeve,
    skinColor: '#f6cca5',
    ambientNpc: false,     // true 时启用材质共享以支撑全校百名行人 60FPS
    previewMode: false,    // true 时为学生卡/换装独立 3D 预览：标准柔和棚拍材质，不注册全局阴影与表情队列
    ...opts,
  };
  const G = getHumanGeos();
  const g = new THREE.Group();
  const isAmb = !!cfg.ambientNpc;
  const isPreview = !!cfg.previewMode;
  const worldScale = Number.isFinite(cfg.worldScale) ? cfg.worldScale : (isPreview ? 1 : HUMAN_WORLD_SCALE);
  const isSilOnly = !!cfg.silhouetteOnly;
  const needMutableSkin = !isSilOnly && (!!cfg.isPlayer || isPreview || !!cfg.mutableOutfit);

  // 2× 高密精细像素皮肤单图集材质（128×128 NearestFilter，全角色仅需 1 个材质，画质暴涨且性能更优）
  const skinTex = isSilOnly
    ? null
    : needMutableSkin
      ? createMutablePixelSkinTexture(cfg)
      : createOrGetPixelSkinTexture(cfg);
  const useAtlas = Boolean(skinTex);

  const mSkinAtlas = useAtlas
    ? isPreview
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: skinTex,
          roughness: 0.80,
          metalness: 0.02,
          flatShading: true,
        })
      : needMutableSkin
        ? patchWatercolorHumanMat(
            new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: skinTex,
              roughness: 0.92,
              metalness: 0.0,
              flatShading: true,
            })
          )
        : getSharedSkinAtlasMat(skinTex)
    : null;

  const mkMat = (color, roughness = 0.95) =>
    useAtlas
      ? mSkinAtlas
      : isPreview
        ? new THREE.MeshStandardMaterial({ color, roughness: Math.min(0.84, roughness), metalness: 0.02, flatShading: true })
        : isAmb
          ? getSharedHumanMat(color, roughness, true)
          : patchWatercolorHumanMat(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0, flatShading: true }));

  const mSkin = mkMat(cfg.skinColor, 0.96);
  const mHair = mkMat(cfg.hairColor, 0.96);
  const mHairShade = mkMat(shadeHex(cfg.hairColor, 0.72), 0.96);
  const mShirt = mkMat(cfg.shirtColor, 0.94);
  const mShirtDark = mkMat(shadeHex(cfg.shirtColor, 0.78), 0.94);
  const mSleeve = mkMat(cfg.sleeveColor || shadeHex(cfg.shirtColor, 0.84), 0.94);
  const mStripe = mkMat(cfg.stripeColor || '#f2f4f8', 0.92);
  const mPants = mkMat(cfg.pantsColor, 0.95);
  const mPantsDark = mkMat(shadeHex(cfg.pantsColor, 0.78), 0.95);
  const mSock = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf5f6f2, 0.85) : getSharedHumanMat(0xf5f6f2, 0.95, true));
  const mShoeSole = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf7f8f4, 0.85) : getSharedHumanMat(0xf7f8f4, 0.92, true));
  const mShoeUpper = mkMat(cfg.shoeColor, 0.92);
  const mCap = mkMat(cfg.capColor, 0.94);
  const mCapBand = mkMat(shadeHex(cfg.capColor, 0.72), 0.94);
  const mBeanie = mkMat(cfg.beanieColor, 0.96);
  const mCollar = mkMat(cfg.collarColor || '#f2e6cf', 0.94);
  const mScarf = mkMat(cfg.scarfColor || '#e4caa4', 0.95);
  const mHeadband = mkMat(cfg.headbandColor || '#d93842', 0.90);
  const mPack = mkMat(cfg.packColor, 0.95);
  const mPackPocket = mkMat(shadeHex(cfg.packColor, 1.24), 0.95);
  const mGlasses = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0x20242c, 0.75) : getSharedHumanMat(0x20242c, 0.75, true));
  const mAccentWhite = useAtlas ? mSkinAtlas : (isPreview ? mkMat(0xf7f8f4, 0.85) : getSharedHumanMat(0xf7f8f4, 0.92, true));

  // 整体根体（微调纵横比与 1.20× 可爱头身比，精准保持 ~1.63m 校园身高与 y=0.000m 贴地）
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.set(1.12, 0.94, 1.12);
  g.add(bodyRoot);

  // 上半身枢轴（从可爱匀称腿高 y = 11.6u = 0.638m 起）
  const upperBody = new THREE.Group();
  upperBody.position.y = 11.6 * U;
  bodyRoot.add(upperBody);

  // 躯干：7.9u 上衣主身 + 2.3u 臀部/裤腰（染成裤子主色衔接双腿，长款白大褂时自动随衣色）+ 胸条/门襟 + 颈部
  const torsoUpper = new THREE.Mesh(G.torsoUpper, mShirt);
  torsoUpper.position.y = 6.25 * U;
  upperBody.add(torsoUpper);

  const torsoHem = new THREE.Mesh(G.torsoHem, cfg.longCoat ? mShirt : mPants);
  torsoHem.position.y = 1.15 * U;
  upperBody.add(torsoHem);

  const neckMesh = new THREE.Mesh(G.neckBox, mSkin);
  neckMesh.position.y = 10.4 * U;
  upperBody.add(neckMesh);

  const chestBandMesh = new THREE.Mesh(G.bandChest, mStripe);
  chestBandMesh.position.set(0, 6.8 * U, 1.92 * U);
  chestBandMesh.visible = !useAtlas && !!cfg.stripeColor && !cfg.plaid;
  upperBody.add(chestBandMesh);

  const placketMesh = new THREE.Mesh(G.placket, mStripe);
  placketMesh.position.set(0, 6.4 * U, 1.92 * U);
  placketMesh.visible = !useAtlas && !cfg.stripeColor && !cfg.plaid && !cfg.sleeveless;
  upperBody.add(placketMesh);

  // 14 套专属服饰模块（主角/展台/联机全挂载；路人仅按当前穿搭按需创建并合批进躯干单网格，0 额外 DrawCall）
  let plaidGroup = null;
  let collarGroup = null;
  let scarfGroup = null;
  let labCoatGroup = null;
  let skirtGroup = null;
  let glassesGroup = null;
  let capFrontWhite = null;

  const needCollar = !isAmb || (useAtlas ? Number(cfg.hdCharId) === 3 : !!cfg.collarColor);
  const needScarf = !isAmb || !!cfg.scarfColor;
  const needCoat = !isAmb || !!cfg.longCoat;
  const needSkirt = !isAmb || !!cfg.skirt;

  if (!isAmb) {
    // 1) 格纹条块（高精贴图模式下由 16×20 织布像素纹理接管，仅无贴图兜底时可见）
    plaidGroup = new THREE.Group();
    for (const py of [3.2, 5.6, 8.0]) {
      const hf = new THREE.Mesh(G.plaidH, mStripe); hf.position.set(0, py * U, 1.94 * U);
      const hb = new THREE.Mesh(G.plaidH, mStripe); hb.position.set(0, py * U, -1.94 * U);
      plaidGroup.add(hf, hb);
    }
    for (const px of [-1.7, 0, 1.7]) {
      const vf = new THREE.Mesh(G.plaidV, mStripe); vf.position.set(px * U, 6.25 * U, 1.95 * U);
      const vb = new THREE.Mesh(G.plaidV, mStripe); vb.position.set(px * U, 6.25 * U, -1.95 * U);
      plaidGroup.add(vf, vb);
    }
    plaidGroup.visible = !useAtlas && !!cfg.plaid;
    upperBody.add(plaidGroup);
  }

  if (needCollar) {
    // 2) 立体翻毛领
    collarGroup = new THREE.Group();
    const cWrap = new THREE.Mesh(G.collarWrap, mCollar);
    cWrap.position.set(0, 9.95 * U, 0.05 * U);
    const cTie = new THREE.Mesh(G.collarTie, mCollar);
    cTie.position.set(0, 8.6 * U, 2.02 * U);
    cTie.visible = !useAtlas;
    collarGroup.add(cWrap, cTie);
    collarGroup.visible = useAtlas ? Number(cfg.hdCharId) === 3 : !!cfg.collarColor;
    upperBody.add(collarGroup);
  }

  if (needScarf) {
    // 3) 暖米针织围巾
    scarfGroup = new THREE.Group();
    const sWrap = new THREE.Mesh(G.scarfWrap, mScarf);
    sWrap.position.set(0, 9.8 * U, 0.12 * U);
    const sTail = new THREE.Mesh(G.scarfTail, mScarf);
    sTail.position.set(1.35 * U, 7.2 * U, 2.15 * U);
    scarfGroup.add(sWrap, sTail);
    scarfGroup.visible = !!cfg.scarfColor;
    upperBody.add(scarfGroup);
  }

  if (needCoat) {
    // 4) 科研白大褂垂摆 (#6 眼镜白大褂科研男)
    labCoatGroup = new THREE.Group();
    const cL = new THREE.Mesh(G.coatSide, mShirt); cL.position.set(-1.75 * U, -2.0 * U, -0.05 * U);
    const cR = new THREE.Mesh(G.coatSide, mShirt); cR.position.set(1.75 * U, -2.0 * U, -0.05 * U);
    const cB = new THREE.Mesh(G.coatBack, mShirt); cB.position.set(0, -2.0 * U, -1.65 * U);
    labCoatGroup.add(cL, cR, cB);
    labCoatGroup.visible = !!cfg.longCoat;
    upperBody.add(labCoatGroup);
  }

  if (needSkirt) {
    // 5) 学院百褶短裙 (#1, #4, #5, #12)：贴图模式一体百褶裙摆，完整展露细密竖褶与水手白双边
    skirtGroup = new THREE.Group();
    const skBody = new THREE.Mesh(G.skirtBody, mPants); skBody.position.set(0, -1.80 * U, 0);
    const skHem = new THREE.Mesh(G.skirtHem, mPantsDark); skHem.position.set(0, -3.35 * U, 0);
    skHem.visible = !useAtlas;
    skirtGroup.add(skBody, skHem);
    skirtGroup.visible = !!cfg.skirt;
    upperBody.add(skirtGroup);
  }

  // 头部枢轴（坐于颈顶 y = 10.5u，整体等比放大至 1.20× 打造更协调可爱的 Q 版头身比，零建模改动、零发缝）
  const headGroup = new THREE.Group();
  headGroup.position.y = 10.5 * U;
  headGroup.scale.setScalar(1.20);

  const headBox = new THREE.Mesh(G.headBox, mSkin);
  headBox.position.y = 3.15 * U;
  headGroup.add(headBox);

  // 高精 16×16 像素五官已直接绘制于 headBox 正面图集；仅无贴图兜底时保留旧眼块/面片
  if (useAtlas) {
    g.userData.exprCtrl = { humanGroup: g, headGroup, triggerEmote() {}, setExpr() {} };
  } else if (isPreview) {
    const mEye = mkMat('#1f2226', 0.9);
    const eyeGeo = new THREE.BoxGeometry(0.068, 0.074, 0.008);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, mEye);
      eye.position.set(sx * 0.074, 0.180, 0.160);
      headGroup.add(eye);
    }
    g.userData._previewOwnedGeos = [eyeGeo];
  } else {
    attach3DFaceAndEmote(g, headGroup, cfg);
  }

  // 体素方框眼镜 (#2 渔夫帽工装, #6 科研白大褂) —— 精准居中框住低眼位萌系双眼
  if (!isAmb) {
    glassesGroup = new THREE.Group();
    for (const sx of [-1, 1]) {
      const cx = sx * 1.38 * U;
      const topBar = new THREE.Mesh(G.glBarH, mGlasses); topBar.position.set(cx, 3.16 * U, 3.02 * U);
      const botBar = new THREE.Mesh(G.glBarH, mGlasses); botBar.position.set(cx, 1.46 * U, 3.02 * U);
      const outBar = new THREE.Mesh(G.glBarV, mGlasses); outBar.position.set(cx + sx * 0.96 * U, 2.31 * U, 3.02 * U);
      const inBar  = new THREE.Mesh(G.glBarV, mGlasses); inBar.position.set(cx - sx * 0.96 * U, 2.31 * U, 3.02 * U);
      const temple = new THREE.Mesh(G.glTemple, mGlasses); temple.position.set(sx * 3.14 * U, 2.66 * U, 1.45 * U);
      glassesGroup.add(topBar, botBar, outBar, inBar, temple);
    }
    const bridge = new THREE.Mesh(G.glBridge, mGlasses);
    bridge.position.set(0, 2.66 * U, 3.02 * U);
    glassesGroup.add(bridge);
    glassesGroup.visible = !!cfg.glasses;
    headGroup.add(glassesGroup);
  }

  // 全套纯正体素方块 3D 发型/帽饰
  const hairSlots = {};
  const needHair = (k) => !isAmb || cfg.hairStyle === k;

  if (needHair('short')) {
    const hShort = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      hShort.add(side);
    }
    hShort.add(top, back);
    hairSlots.short = hShort;
  }

  if (needHair('crew')) {
    const hCrew = new THREE.Group();
    const top = new THREE.Mesh(G.crewTop, mHair); top.position.set(0, 6.72 * U, -0.1 * U);
    const back = new THREE.Mesh(G.crewBack, mHairShade); back.position.set(0, 4.10 * U, -2.40 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.crewSide, mHairShade); side.position.set(sx * 2.80 * U, 5.50 * U, -0.30 * U);
      hCrew.add(side);
    }
    hCrew.add(top, back);
    hairSlots.crew = hCrew;
  }

  if (needHair('pigtails')) {
    const hPig = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      const tie = new THREE.Mesh(G.pigtailTie, mHeadband); tie.position.set(sx * 3.55 * U, 5.0 * U, -0.55 * U);
      const drop = new THREE.Mesh(G.pigtailDrop, mHair); drop.position.set(sx * 4.25 * U, 2.35 * U, -0.65 * U);
      hPig.add(side, tie, drop);
    }
    hPig.add(top, back);
    hairSlots.pigtails = hPig;
  }

  if (needHair('ponytail')) {
    const hPony = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      hPony.add(side);
    }
    // 略偏向侧后方的高马尾，正面 3/4 视角也能一眼认出俏皮高马尾
    const knot = new THREE.Mesh(G.ponyKnot, mHeadband); knot.position.set(-2.2 * U, 6.2 * U, -2.9 * U);
    const tail = new THREE.Mesh(G.ponyTail, mHair); tail.position.set(-3.4 * U, 3.4 * U, -3.5 * U); tail.rotation.set(0.18, 0, -0.26);
    hPony.add(top, back, knot, tail);
    hairSlots.ponytail = hPony;
  }

  if (needHair('bun')) {
    const hBun = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      hBun.add(side);
    }
    const bun = new THREE.Mesh(G.bunBall, mHair); bun.position.set(0, 8.45 * U, -1.65 * U);
    hBun.add(top, back, bun);
    hairSlots.bun = hBun;
  }

  if (needHair('bob_band')) {
    const hBobB = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.bobBack, mHairShade); back.position.set(0, 3.15 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.bobSide, mHairShade); side.position.set(sx * 2.90 * U, 3.70 * U, -0.95 * U);
      hBobB.add(side);
    }
    const band = new THREE.Mesh(G.bandSport, mHeadband); band.position.set(0, 5.75 * U, -0.08 * U);
    const wLine = new THREE.Mesh(G.bandWhite, mAccentWhite); wLine.position.set(0, 5.75 * U, -0.08 * U);
    wLine.visible = !useAtlas;
    hBobB.add(top, back, band, wLine);
    hairSlots.bob_band = hBobB;
  }

  if (needHair('bob_clip')) {
    const hBobC = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.bobBack, mHairShade); back.position.set(0, 3.15 * U, -2.45 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.bobSide, mHairShade); side.position.set(sx * 2.90 * U, 3.70 * U, -0.95 * U);
      hBobC.add(side);
    }
    const clip = new THREE.Mesh(G.hairClip, mHeadband);
    clip.position.set(1.85 * U, 5.25 * U, 3.02 * U);
    clip.rotation.z = -0.18;
    hBobC.add(top, back, clip);
    hairSlots.bob_clip = hBobC;
  }

  if (needHair('bucket')) {
    const hBucket = new THREE.Group();
    const crown = new THREE.Mesh(G.bucketCrown, mCap); crown.position.set(0, 7.1 * U, -0.05 * U);
    const band = new THREE.Mesh(G.bucketBand, mCapBand); band.position.set(0, 6.2 * U, -0.05 * U);
    const brim = new THREE.Mesh(G.bucketBrim, mCap); brim.position.set(0, 5.82 * U, 0.05 * U);
    const nape = new THREE.Mesh(G.capBackHair, mHairShade); nape.position.set(0, 3.70 * U, -2.35 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.capSideHair, mHairShade); side.position.set(sx * 2.85 * U, 4.95 * U, -0.95 * U);
      hBucket.add(side);
    }
    hBucket.add(crown, band, brim, nape);
    hairSlots.bucket = hBucket;
  }

  if (needHair('spiky')) {
    const hSpiky = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    const spMid = new THREE.Mesh(G.spikeMain, mHair); spMid.position.set(0, 8.3 * U, 0.9 * U); spMid.rotation.x = 0.25;
    const spL = new THREE.Mesh(G.spikeSide, mHair); spL.position.set(-1.9 * U, 8.0 * U, 0.6 * U); spL.rotation.set(0.2, 0, 0.25);
    const spR = new THREE.Mesh(G.spikeSide, mHair); spR.position.set(1.9 * U, 8.0 * U, 0.6 * U); spR.rotation.set(0.2, 0, -0.25);
    const spBack = new THREE.Mesh(G.spikeMain, mHairShade); spBack.position.set(0, 8.1 * U, -1.1 * U); spBack.rotation.x = -0.22;
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      hSpiky.add(side);
    }
    hSpiky.add(top, back, spMid, spL, spR, spBack);
    hairSlots.spiky = hSpiky;
  }

  if (needHair('pompadour')) {
    const hPomp = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 6.95 * U, -0.1 * U);
    const back = new THREE.Mesh(G.hairBack, mHairShade); back.position.set(0, 3.70 * U, -2.45 * U);
    const crest = new THREE.Mesh(G.pompTop, mHair); crest.position.set(0, 7.75 * U, 0.72 * U); crest.rotation.x = -0.06;
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.hairSide, mHairShade); side.position.set(sx * 2.90 * U, 5.10 * U, -0.15 * U);
      hPomp.add(side);
    }
    hPomp.add(top, back, crest);
    hairSlots.pompadour = hPomp;
  }

  if (needHair('long')) {
    const hLong = new THREE.Group();
    const top = new THREE.Mesh(G.hairTop, mHair); top.position.set(0, 7.0 * U, -0.1 * U);
    const lBack = new THREE.Mesh(G.longBack, mHairShade); lBack.position.set(0, 1.70 * U, -2.40 * U);
    for (const sx of [-1, 1]) {
      const strand = new THREE.Mesh(G.longSide, mHairShade); strand.position.set(sx * 2.90 * U, 3.00 * U, -0.85 * U);
      hLong.add(strand);
    }
    hLong.add(top, lBack);
    hairSlots.long = hLong;
  }

  if (needHair('cap')) {
    const hCap = new THREE.Group();
    const crown = new THREE.Mesh(G.capCrown, mCap); crown.position.set(0, 6.8 * U, -0.1 * U);
    capFrontWhite = new THREE.Mesh(G.capFrontW, mAccentWhite); capFrontWhite.position.set(0, 6.85 * U, 3.02 * U);
    capFrontWhite.visible = !useAtlas;
    const brim = new THREE.Mesh(G.capBrim, mCap); brim.position.set(0, 5.9 * U, 3.7 * U);
    const nape = new THREE.Mesh(G.capBackHair, mHairShade); nape.position.set(0, 3.70 * U, -2.35 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.capSideHair, mHairShade); side.position.set(sx * 2.85 * U, 4.95 * U, -0.95 * U);
      hCap.add(side);
    }
    hCap.add(crown, capFrontWhite, brim, nape);
    hairSlots.cap = hCap;
  }

  if (needHair('beanie')) {
    const hBeanie = new THREE.Group();
    const cuff = new THREE.Mesh(G.beanieCuff, mBeanie); cuff.position.set(0, 6.2 * U, -0.1 * U);
    const top = new THREE.Mesh(G.beanieTop, mBeanie); top.position.set(0, 7.5 * U, -0.1 * U);
    const pom = new THREE.Mesh(G.beaniePom, mSock); pom.position.set(0, 8.9 * U, -0.1 * U);
    const nape = new THREE.Mesh(G.capBackHair, mHairShade); nape.position.set(0, 3.70 * U, -2.35 * U);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(G.capSideHair, mHairShade); side.position.set(sx * 2.85 * U, 4.95 * U, -0.95 * U);
      hBeanie.add(side);
    }
    hBeanie.add(cuff, top, pom, nape);
    hairSlots.beanie = hBeanie;
  }

  for (const [k, slot] of Object.entries(hairSlots)) {
    slot.visible = k === cfg.hairStyle;
    headGroup.add(slot);
  }

  // 热血额带 + 双飘带（仅在旧款刺猬头/飞机头时显示）
  let headbandGroup = null;
  let bandTailL = null;
  let bandTailR = null;
  if (cfg.showHeadband) {
    headbandGroup = new THREE.Group();
    const mBand = mkMat(cfg.headbandColor || '#ffcf54', 0.85);
    const bandMesh = new THREE.Mesh(G.headband, mBand); bandMesh.position.set(0, 5.3 * U, 0);
    bandTailL = new THREE.Mesh(G.headbandTail, mBand); bandTailL.position.set(-0.9 * U, 4.9 * U, -3.9 * U); bandTailL.rotation.set(-0.20, -0.22, 0);
    bandTailR = new THREE.Mesh(G.headbandTail, mBand); bandTailR.position.set(0.9 * U, 4.6 * U, -3.9 * U); bandTailR.rotation.set(-0.32, 0.22, 0);
    headbandGroup.add(bandMesh, bandTailL, bandTailR);
    headbandGroup.visible = cfg.hairStyle === 'spiky' || cfg.hairStyle === 'pompadour';
    headGroup.add(headbandGroup);
  }
  upperBody.add(headGroup);

  // 轻薄背部双肩包
  const backpackMesh = new THREE.Group();
  if (!isAmb || cfg.backpack) {
    const packBody = new THREE.Mesh(G.packBody, mPack); packBody.position.set(0, 5.7 * U, -2.9 * U);
    const packPocket = new THREE.Mesh(G.packPocket, mPackPocket); packPocket.position.set(0, 4.0 * U, -4.1 * U);
    backpackMesh.add(packBody, packPocket);
    backpackMesh.visible = !!cfg.backpack;
    upperBody.add(backpackMesh);
  }

  // 体素双节弯曲手臂（支持棒球服白袖 / 拼色冲锋衣双色袖 / 原版国夫无袖裸臂 / 运动短袖裸小臂）
  const armUpperMeshes = [];
  const armElbowMeshes = [];
  const armLowerMeshes = [];
  const buildArm = (sx) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 4.22 * U, 9.2 * U, 0);

    const upperMat = cfg.sleeveless ? mSkin : mSleeve;
    const upperArm = new THREE.Mesh(cfg.sleeveless ? G.upperArmBare : G.upperArm, upperMat);
    upperArm.position.y = -1.6 * U;
    shoulder.add(upperArm);
    armUpperMeshes.push(upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -4.0 * U;
    const bareLowerArm = Boolean(cfg.sleeveless || cfg.shortSleeve);
    const lowerMat = bareLowerArm ? mSkin : mSleeve;

    const elbowJoint = new THREE.Mesh(bareLowerArm ? G.elbowJointBare : G.elbowJoint, lowerMat);
    elbowJoint.position.y = 0;
    forearm.add(elbowJoint);
    armElbowMeshes.push(elbowJoint);

    const lowerArm = new THREE.Mesh(bareLowerArm ? G.lowerArmBare : G.lowerArm, lowerMat);
    lowerArm.position.y = -1.6 * U;
    armLowerMeshes.push(lowerArm);
    const hand = new THREE.Mesh(G.hand, mSkin);
    hand.position.y = -4.25 * U;
    forearm.add(lowerArm, hand);

    const handSlot = new THREE.Group();
    handSlot.position.y = -4.3 * U;
    forearm.add(handSlot);

    shoulder.add(forearm);
    upperBody.add(shoulder);
    return { arm: shoulder, forearm, handSlot };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 体素双节弯曲腿（支持长裤 ↔ 百褶裙露小腿条纹白袜 ↔ 原版运动短裤裸小腿动态切换）
  const legThighMeshes = [];
  const legLowerMeshes = [];
  const legSockMeshes = [];
  const buildLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 1.62 * U, 11.6 * U, 0);

    const thigh = new THREE.Mesh(G.thigh, cfg.skirt ? mSkin : mPants);
    thigh.position.y = -2.9 * U;
    hip.add(thigh);
    legThighMeshes.push(thigh);

    const shin = new THREE.Group();
    shin.position.y = -5.8 * U;

    const bareLeg = cfg.shorts || cfg.skirt;
    const kneeJoint = new THREE.Mesh(G.kneeJoint, bareLeg ? mSkin : mPants);
    kneeJoint.position.y = 0;
    shin.add(kneeJoint);
    legLowerMeshes.push(kneeJoint);

    const shinUp = new THREE.Mesh(G.shinUpper, bareLeg ? mSkin : mPants);
    shinUp.position.y = -1.25 * U;
    shin.add(shinUp);
    legLowerMeshes.push(shinUp);

    const cuffMat = cfg.skirt ? mSock : cfg.shorts ? mSkin : mPantsDark;
    const shinCuff = new THREE.Mesh(G.shinCuff, cuffMat);
    shinCuff.position.y = -3.25 * U;
    shin.add(shinCuff);
    legSockMeshes.push(shinCuff);

    // 彩色鞋面 + 洁白鞋底（精准落于世界 y = 0.000m）
    const shoeUp = new THREE.Mesh(G.shoeUpper, mShoeUpper);
    shoeUp.position.set(0, -4.575 * U, 0.45 * U);
    const shoeSl = new THREE.Mesh(G.shoeSole, mShoeSole);
    shoeSl.position.set(0, -5.475 * U, 0.45 * U);
    shin.add(shoeUp, shoeSl);

    hip.add(shin);
    bodyRoot.add(hip);
    return { leg: hip, shin };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 全校路人与操场 NPC（isAmb && useAtlas）：将同一刚性骨骼下共享皮肤图集的子部件合批为单网格（31 → 10 DrawCall，零外观差异）
  let lightHairSlots = hairSlots;
  let lightBackpackFlag = backpackMesh;
  if (isAmb && useAtlas && mSkinAtlas) {
    const collectVisMeshes = (nodes) => {
      const out = [];
      for (const n of nodes) {
        if (!n) continue;
        if (n.isMesh) { if (n.visible) out.push(n); }
        else n.traverse((c) => {
          if (!c.isMesh) return;
          let vis = true, p = c;
          while (p && p !== n.parent) { if (!p.visible) { vis = false; break; } p = p.parent; }
          if (vis) out.push(c);
        });
      }
      return out;
    };

    // 1) 头部 = headBox + 当前发型所有块面 → 1 Mesh
    const activeHairSlot = hairSlots[cfg.hairStyle];
    const headParts = collectVisMeshes([headBox, activeHairSlot]);
    const headGeo = mergeRigidBoneMeshes(`head:${cfg.hairStyle || 'short'}`, headGroup, headParts);
    headGroup.remove(headBox);
    for (const slot of Object.values(hairSlots)) headGroup.remove(slot);
    headGroup.add(new THREE.Mesh(headGeo, mSkinAtlas));
    lightHairSlots = { [cfg.hairStyle || 'short']: { visible: true } };

    // 2) 躯干 = torsoUpper + torsoHem + neckMesh + (可选 backpack / 百褶裙 / 白大褂下摆 / 针织围巾 / 翻毛领) → 1 Mesh
    const torsoNodes = [torsoUpper, torsoHem, neckMesh];
    const hasPack = !!(cfg.backpack && backpackMesh.parent === upperBody);
    const hasSkirt = !!(skirtGroup && skirtGroup.visible && skirtGroup.parent === upperBody);
    const hasCoat = !!(labCoatGroup && labCoatGroup.visible && labCoatGroup.parent === upperBody);
    const hasScarf = !!(scarfGroup && scarfGroup.visible && scarfGroup.parent === upperBody);
    const hasCollar = !!(collarGroup && collarGroup.visible && collarGroup.parent === upperBody);
    if (hasPack) torsoNodes.push(backpackMesh);
    if (hasSkirt) torsoNodes.push(skirtGroup);
    if (hasCoat) torsoNodes.push(labCoatGroup);
    if (hasScarf) torsoNodes.push(scarfGroup);
    if (hasCollar) torsoNodes.push(collarGroup);
    const torsoParts = collectVisMeshes(torsoNodes);
    const torsoKey = `torso:${hasPack ? 1 : 0}:${hasSkirt ? 1 : 0}:${hasCoat ? 1 : 0}:${hasScarf ? 1 : 0}:${hasCollar ? 1 : 0}`;
    const torsoGeo = mergeRigidBoneMeshes(torsoKey, upperBody, torsoParts);
    upperBody.remove(torsoUpper, torsoHem, neckMesh, chestBandMesh, placketMesh);
    if (backpackMesh.parent === upperBody) upperBody.remove(backpackMesh);
    if (skirtGroup && skirtGroup.parent === upperBody) upperBody.remove(skirtGroup);
    if (labCoatGroup && labCoatGroup.parent === upperBody) upperBody.remove(labCoatGroup);
    if (scarfGroup && scarfGroup.parent === upperBody) upperBody.remove(scarfGroup);
    if (collarGroup && collarGroup.parent === upperBody) upperBody.remove(collarGroup);
    upperBody.add(new THREE.Mesh(torsoGeo, mSkinAtlas));
    lightBackpackFlag = { visible: !!cfg.backpack };

    // 3) 左右小臂（elbow + lowerArm + hand）→ 各 1 Mesh（保留 handSlot 挂球拍）
    const bareArmKey = `forearm:${(cfg.sleeveless || cfg.shortSleeve) ? 1 : 0}`;
    for (const armRec of [leftArm, rightArm]) {
      const fa = armRec.forearm;
      const faMeshes = fa.children.filter((c) => c.isMesh);
      const faGeo = mergeRigidBoneMeshes(bareArmKey, fa, faMeshes);
      for (const m of faMeshes) fa.remove(m);
      fa.add(new THREE.Mesh(faGeo, mSkinAtlas));
    }

    // 4) 左右小腿+鞋（knee + shinUp + shinCuff + shoeUp + shoeSl）→ 各 1 Mesh
    const bareLegKey = `shin:${(cfg.shorts || cfg.skirt) ? 1 : 0}`;
    for (const legRec of [leftLeg, rightLeg]) {
      const sh = legRec.shin;
      const shMeshes = sh.children.filter((c) => c.isMesh);
      const shGeo = mergeRigidBoneMeshes(bareLegKey, sh, shMeshes);
      for (const m of shMeshes) sh.remove(m);
      sh.add(new THREE.Mesh(shGeo, mSkinAtlas));
    }
  }

  g.userData.limbs = {
    bodyRoot, upperBody, headGroup,
    legL: leftLeg.leg, legR: rightLeg.leg,
    shinL: leftLeg.shin, shinR: rightLeg.shin,
    armL: leftArm.arm, armR: rightArm.arm,
    forearmL: leftArm.forearm, forearmR: rightArm.forearm,
    handSlotR: rightArm.handSlot,
    bandTailL, bandTailR,
  };
  g.userData.parts = {
    useAtlas, skinTex, mSkinAtlas, isPreview,
    skinCfg: { ...cfg },
    mShirt, mShirtDark, mSleeve, mStripe, mPants, mPantsDark, mSkin, mSock,
    mHair, mHairShade, mShoeUpper, mCap, mCapBand, mBeanie,
    mCollar, mScarf, mHeadband, mPack, mPackPocket,
    hairSlots: lightHairSlots, backpackMesh: lightBackpackFlag, headbandGroup,
    torsoHem, chestBandMesh, placketMesh, plaidGroup, collarGroup, scarfGroup,
    labCoatGroup, skirtGroup, glassesGroup, capFrontWhite,
    armUpperMeshes, armElbowMeshes, armLowerMeshes, legThighMeshes, legLowerMeshes, legSockMeshes,
  };
  g.userData.isPlayer = !!cfg.isPlayer;
  // 联机分身可以跳过逐帧骨骼投影，也无需在离场后由全局集合持有模型。
  if (!isPreview && opts.planarShadow !== false) ALL_PLANAR_HUMANS.add(g);
  if (isAmb && useAtlas && mSkinAtlas) g.userData.drawMergedStatic = true;
  else if (!isAmb && !isPreview && !isSilOnly && useAtlas) mergeHumanDrawCalls(g);
  if (worldScale !== 1) g.scale.setScalar(worldScale);
  return g;
}

/**
 * 统一把 14 套校园穿搭配置应用到任意 3D 体素小人（主角 / 3D 换装展台 / 联机好友共用）
*/
export function applyPixelHumanOutfit(human, partial) {
  const p = human?.userData?.parts;
  if (!p || !partial) return;
  const G = getHumanGeos();
  const full = typeof partial.hdCharId === 'number'
    ? buildCampusOutfit(partial.hdCharId, {
        customHairColor: partial.customHairColor || '',
        customShirtColor: partial.customShirtColor || '',
        customPantsColor: partial.customPantsColor || '',
      })
    : partial;

  const merged = { ...(p.skinCfg || OUTFIT_DEFAULTS), ...full };
  p.skinCfg = merged;

  if (p.useAtlas) {
    // 2× 高密像素皮肤单图集就地重绘（主角/展台零显存泄漏，联机角色自动切换共享皮肤）
    if (p.skinTex && p.skinTex.userData?._mutableSkin) {
      updateMutablePixelSkinTexture(p.skinTex, merged);
    } else if (p.mSkinAtlas) {
      const nextTex = createOrGetPixelSkinTexture(merged);
      if (nextTex) {
        if (p.mSkinAtlas.userData?._sharedAtlas) {
          const nextMat = getSharedSkinAtlasMat(nextTex);
          human.traverse((obj) => {
            if (obj.isMesh && obj.material === p.mSkinAtlas) obj.material = nextMat;
          });
          p.mSkinAtlas = nextMat;
          p.skinTex = nextTex;
        } else {
          p.mSkinAtlas.map = nextTex;
          p.mSkinAtlas.needsUpdate = true;
          p.skinTex = nextTex;
        }
      }
    }
    if (p.collarGroup) p.collarGroup.visible = Number(merged.hdCharId) === 3;
    if (p.scarfGroup) p.scarfGroup.visible = Boolean(merged.scarfColor);
    if (p.plaidGroup) p.plaidGroup.visible = false;
    if (p.chestBandMesh) p.chestBandMesh.visible = false;
    if (p.placketMesh) p.placketMesh.visible = false;
    if (p.labCoatGroup) p.labCoatGroup.visible = Boolean(merged.longCoat);
    if (p.glassesGroup) p.glassesGroup.visible = Boolean(merged.glasses);
    if (p.skirtGroup) p.skirtGroup.visible = Boolean(merged.skirt);

    // 无袖 / 短袖 / 长袖手臂 UV 几何体无缝切换
    if (p.armUpperMeshes) {
      const uGeo = merged.sleeveless ? G.upperArmBare : G.upperArm;
      for (const m of p.armUpperMeshes) m.geometry = uGeo;
    }
    const bareLower = Boolean(merged.sleeveless || merged.shortSleeve);
    if (p.armElbowMeshes) {
      const eGeo = bareLower ? G.elbowJointBare : G.elbowJoint;
      for (const m of p.armElbowMeshes) m.geometry = eGeo;
    }
    if (p.armLowerMeshes) {
      const lGeo = bareLower ? G.lowerArmBare : G.lowerArm;
      for (const m of p.armLowerMeshes) m.geometry = lGeo;
    }
  } else {
    if (full.shirtColor) {
      p.mShirt.color.set(full.shirtColor);
      if (p.mShirtDark) p.mShirtDark.color.setHex(shadeHex(full.shirtColor, 0.78));
    }
    if (p.mSleeve) {
      const slCol = full.sleeveColor || (full.shirtColor ? shadeHex(full.shirtColor, 0.84) : null);
      if (slCol !== null) {
        if (typeof slCol === 'number') p.mSleeve.color.setHex(slCol);
        else p.mSleeve.color.set(slCol);
      }
    }
    if (full.stripeColor && p.mStripe) {
      p.mStripe.color.set(full.stripeColor);
    }
    if (full.pantsColor) {
      p.mPants.color.set(full.pantsColor);
      if (p.mPantsDark) p.mPantsDark.color.setHex(shadeHex(full.pantsColor, 0.78));
    }
    if (full.hairColor) {
      p.mHair.color.set(full.hairColor);
      if (p.mHairShade) p.mHairShade.color.setHex(shadeHex(full.hairColor, 0.72));
    }
    if (full.shoeColor && p.mShoeUpper) p.mShoeUpper.color.set(full.shoeColor);
    if (full.capColor && p.mCap) {
      p.mCap.color.set(full.capColor);
      if (p.mCapBand) p.mCapBand.color.setHex(shadeHex(full.capColor, 0.72));
    }
    if (full.beanieColor && p.mBeanie) p.mBeanie.color.set(full.beanieColor);
    if (full.headbandColor && p.mHeadband) p.mHeadband.color.set(full.headbandColor);
    if (full.packColor && p.mPack) {
      p.mPack.color.set(full.packColor);
      if (p.mPackPocket) p.mPackPocket.color.setHex(shadeHex(full.packColor, 1.24));
    }
    if (p.collarGroup) {
      const hasCollar = Boolean(full.collarColor);
      p.collarGroup.visible = hasCollar;
      if (hasCollar && p.mCollar) p.mCollar.color.set(full.collarColor);
    }
    if (p.scarfGroup) {
      const hasScarf = Boolean(full.scarfColor);
      p.scarfGroup.visible = hasScarf;
      if (hasScarf && p.mScarf) p.mScarf.color.set(full.scarfColor);
    }
    if (p.plaidGroup) p.plaidGroup.visible = Boolean(full.plaid);
    if (p.chestBandMesh) p.chestBandMesh.visible = Boolean(full.stripeColor) && !full.plaid;
    if (p.placketMesh) p.placketMesh.visible = !full.stripeColor && !full.plaid && !full.sleeveless;
    if (p.labCoatGroup) p.labCoatGroup.visible = Boolean(full.longCoat);
    if (p.torsoHem) p.torsoHem.material = full.longCoat ? p.mShirt : p.mPants;
    if (p.glassesGroup) p.glassesGroup.visible = Boolean(full.glasses);
    if (p.skirtGroup) p.skirtGroup.visible = Boolean(full.skirt);

    if (p.armUpperMeshes && p.armLowerMeshes) {
      const uMat = full.sleeveless ? p.mSkin : p.mSleeve;
      const lMat = (full.sleeveless || full.shortSleeve) ? p.mSkin : p.mSleeve;
      for (const m of p.armUpperMeshes) m.material = uMat;
      if (p.armElbowMeshes) for (const m of p.armElbowMeshes) m.material = lMat;
      for (const m of p.armLowerMeshes) m.material = lMat;
    }

    if (p.legThighMeshes && p.legLowerMeshes && p.legSockMeshes) {
      const isSkirt = Boolean(full.skirt);
      const isShorts = Boolean(full.shorts);
      const bareLower = isSkirt || isShorts;
      for (const m of p.legThighMeshes) m.material = isSkirt ? p.mSkin : p.mPants;
      for (const m of p.legLowerMeshes) m.material = bareLower ? p.mSkin : p.mPants;
      for (const m of p.legSockMeshes) m.material = isSkirt ? p.mSock : isShorts ? p.mSkin : p.mPantsDark;
    }
  }

  if (merged.hairStyle && p.hairSlots) {
    const targetHair = p.hairSlots[merged.hairStyle] ? merged.hairStyle : 'short';
    for (const [k, slot] of Object.entries(p.hairSlots)) {
      slot.visible = k === targetHair;
    }
    if (p.headbandGroup) {
      p.headbandGroup.visible = Boolean(merged.showHeadband) && (targetHair === 'spiky' || targetHair === 'pompadour');
    }
  }
  if (typeof merged.backpack === 'boolean' && p.backpackMesh) {
    p.backpackMesh.visible = merged.backpack;
  }
  if (human.userData.limbs && !p.isPreview) mergeHumanDrawCalls(human);
}

// ========================
// 3D 方块小人交互动作系统（坐下 / 表演吉他 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平）
// - 主校园大地图 + 虚拟社区大厅/街道/小屋 + 多人联机实时共用同一套骨骼姿态与 3D 乐器道具！
// ========================
export const CHARACTER_ACTIONS = [
  { id: 'sit',     icon: '🪑', label: '坐下', en: 'Sit',      fr: 'Asseoir',    loop: true,  duration: 0,   headYOffset: -0.48, key: '1' },
  { id: 'perform', icon: '🎸', label: '表演', en: 'Perform',  fr: 'Jouer',      loop: true,  duration: 0,   headYOffset:  0.04, key: '2' },
  { id: 'dance',   icon: '💃', label: '跳舞', en: 'Dance',    fr: 'Danser',     loop: true,  duration: 0,   headYOffset:  0.08, key: '3' },
  { id: 'wave',    icon: '👋', label: '招手', en: 'Wave',     fr: 'Saluer',     loop: false, duration: 3.4, headYOffset:  0.02, key: '4' },
  { id: 'clap',    icon: '👏', label: '鼓掌', en: 'Clap',     fr: 'Applaudir',  loop: true,  duration: 0,   headYOffset:  0.02, key: '5' },
  { id: 'cheer',   icon: '🎉', label: '欢呼', en: 'Cheer',    fr: 'Acclamer',   loop: true,  duration: 0,   headYOffset:  0.14, key: '6' },
  { id: 'bow',     icon: '🙇', label: '鞠躬', en: 'Bow',      fr: 'Saluer bas', loop: false, duration: 2.6, headYOffset: -0.22, key: '7' },
  { id: 'sleep',   icon: '😴', label: '躺平', en: 'Lie Down', fr: 'Allonger',   loop: true,  duration: 0,   headYOffset: -1.16, key: '8' },
];

const EXTRA_CHARACTER_ACTIONS = [
  { id: 'pet_cat', icon: '🤚', label: '摸摸', en: 'Pet', fr: 'Caresser', loop: false, duration: 3.4, headYOffset: -0.34, key: '' },
  { id: 'ride_bike', icon: '🚲', label: '骑行', en: 'Cycling', fr: 'À vélo', loop: true, duration: 0, headYOffset: 0.21, key: '' },
  { id: 'ride_scooter', icon: '🛵', label: '骑车', en: 'Scooter', fr: 'Scooter', loop: true, duration: 0, headYOffset: 0.12, key: '' },
  { id: 'drive_car', icon: '🚗', label: '驾车', en: 'Driving', fr: 'En voiture', loop: true, duration: 0, headYOffset: 0.0, key: '' },
  { id: 'smoke', icon: '🚬', label: '吸烟', en: 'Smoke', fr: 'Fumer', loop: true, duration: 0, headYOffset: 0.02, key: '' },
  { id: 'fly', icon: '🪽', label: '起飞', en: 'Fly', fr: 'Voler', loop: true, duration: 0, headYOffset: 0.16, key: '' },
  { id: 'faint', icon: '💫', label: '昏倒', en: 'Fainted', fr: 'Évanoui', loop: true, duration: 0, headYOffset: -1.06, key: '' },
  { id: 'pound', icon: '👊', label: '捶地', en: 'Pound Ground', fr: 'Frapper le sol', loop: true, duration: 0, headYOffset: -0.72, key: '' },
  { id: 'redcard', icon: '🟥', label: '出示红牌', en: 'Red Card', fr: 'Carton rouge', loop: false, duration: 1.5, headYOffset: 0.04, key: '' },
  { id: 'snowman', icon: '⛄', label: '堆雪人', en: 'Build Snowman', fr: 'Bonhomme de neige', loop: false, duration: 2.5, headYOffset: -0.24, key: '' },
  { id: 'snowthrow', icon: '❄️', label: '扔雪球', en: 'Throw Snowball', fr: 'Boule de neige', loop: false, duration: 0.72, headYOffset: 0.02, key: '' },
  { id: 'snowcraft', icon: '❄️', label: '搓雪球', en: 'Make Snowball', fr: 'Former boule', loop: false, duration: 1.05, headYOffset: -0.28, key: '' },
  { id: 'snowshovel', icon: '', label: '铲雪人', en: 'Shovel Snow', fr: 'Pelleter', loop: false, duration: 1.45, headYOffset: -0.14, key: '' },
  { id: 'brushsnow', icon: '', label: '拍雪', en: 'Brush Snow', fr: 'Épousseter', loop: false, duration: 0.78, headYOffset: -0.10, key: '' },
  { id: 'skate', icon: '', label: '滑冰', en: 'Ice Skate', fr: 'Patiner', loop: true, duration: 0, headYOffset: 0.04, key: '' },
];

const CHARACTER_ACTION_MAP = new Map([...CHARACTER_ACTIONS, ...EXTRA_CHARACTER_ACTIONS].map((a) => [a.id, a]));

export function getCharacterActionMeta(id) {
  return CHARACTER_ACTION_MAP.get(String(id || '').trim().toLowerCase()) || null;
}

export function getActionHeadOffset(id, seatMode = '') {
  const m = getCharacterActionMeta(id);
  if (!m) return 0;
  if (m.id === 'drive_car') {
    const meta = getCarKindMeta(seatMode || 'sedan');
    return (meta.roofY || 1.44) + 0.44 - 2.02;
  }
  if (m.id === 'sit') {
    if (seatMode === 'barstool') return 0.20;
    if (seatMode === 'piano') return -0.02;
    if (seatMode === 'sofa') return -0.06;
    if (seatMode === 'bench') return -0.08;
    if (seatMode === 'beanbag') return -0.18;
  }
  return m.headYOffset || 0;
}

// 共享缓存体素表演吉他与飘浮音符/睡眠粒子的几何与材质（仅按需挂接，待机 0 额外 DrawCall）
let _ACTION_PROP_ASSETS = null;
function getActionPropAssets() {
  if (_ACTION_PROP_ASSETS) return _ACTION_PROP_ASSETS;
  const mk = (hex, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: extra.roughness ?? 0.72, metalness: extra.metalness ?? 0.05, ...(extra.emissive ? { emissive: extra.emissive, emissiveIntensity: extra.emissiveIntensity ?? 0.65 } : {}) });
    if (extra.noPixelShade) m.userData.noPixelShade = true;
    return m;
  };
  _ACTION_PROP_ASSETS = {
    bodyGeo: new THREE.BoxGeometry(0.28, 0.34, 0.09),
    waistGeo: new THREE.BoxGeometry(0.22, 0.14, 0.092),
    holeGeo: new THREE.CylinderGeometry(0.055, 0.055, 0.098, 10),
    neckGeo: new THREE.BoxGeometry(0.065, 0.36, 0.045),
    headGeo: new THREE.BoxGeometry(0.095, 0.11, 0.048),
    bridgeGeo: new THREE.BoxGeometry(0.12, 0.032, 0.02),
    strapGeo: new THREE.BoxGeometry(0.045, 0.42, 0.24),
    noteGeo: new THREE.BoxGeometry(0.065, 0.065, 0.065),
    zzzGeo: new THREE.BoxGeometry(0.08, 0.08, 0.04),
    spruceM: mk(0xd89c54, { roughness: 0.76 }),
    trimM: mk(0x8c5228, { roughness: 0.82 }),
    darkWoodM: mk(0x3a261a, { roughness: 0.85 }),
    strapM: mk(0x2d68c4, { roughness: 0.88 }),
    noteGoldM: mk(0xffdf68, { emissive: 0xffc842, emissiveIntensity: 0.72, noPixelShade: true }),
    noteCyanM: mk(0x70e4ff, { emissive: 0x3ec8f2, emissiveIntensity: 0.72, noPixelShade: true }),
    notePinkM: mk(0xff96b8, { emissive: 0xf06490, emissiveIntensity: 0.68, noPixelShade: true }),
    zzzM: mk(0xcceeff, { emissive: 0x76d4f8, emissiveIntensity: 0.55, noPixelShade: true }),
    // 吸烟香烟 + 烟雾 + 起飞金光环 + 眩晕金星
    cigPaperGeo: new THREE.BoxGeometry(0.026, 0.026, 0.13),
    cigFilterGeo: new THREE.BoxGeometry(0.028, 0.028, 0.042),
    cigEmberGeo: new THREE.BoxGeometry(0.028, 0.028, 0.024),
    smokePuffGeo: new THREE.BoxGeometry(0.085, 0.085, 0.085),
    smellWispGeo: new THREE.BoxGeometry(0.068, 0.068, 0.068),
    dizzyStarGeo: new THREE.OctahedronGeometry(0.052, 0),
    flyRingGeo: new THREE.TorusGeometry(0.38, 0.028, 12, 40),
    flyAuraGeo: new THREE.TorusGeometry(0.42, 0.056, 10, 40),
    flySparkGeo: new THREE.OctahedronGeometry(0.040, 0),
    bounceRingOuterGeo: new THREE.CylinderGeometry(0.46, 0.34, 0.14, 24, 1, true),
    bounceRingInnerGeo: new THREE.CylinderGeometry(0.31, 0.22, 0.12, 20, 1, true),
    bounceWispGeo: new THREE.BoxGeometry(0.026, 0.13, 0.026),
    cigPaperM: mk(0xf4f5f7, { roughness: 0.85, noPixelShade: true }),
    cigFilterM: mk(0xd69648, { roughness: 0.85, noPixelShade: true }),
    cigEmberM: mk(0xff4a1c, { emissive: 0xff3b0a, emissiveIntensity: 1.4, noPixelShade: true }),
    smokePuffM: new THREE.MeshBasicMaterial({ color: 0xe6eef4, transparent: true, opacity: 0.62, depthWrite: false }),
    smellWispM: new THREE.MeshBasicMaterial({ color: 0xbac7a6, transparent: true, opacity: 0.46, depthWrite: false }),
    flyGoldM: mk(0xffe169, { emissive: 0xffc633, emissiveIntensity: 1.15, noPixelShade: true }),
    flyRainbowTex: null,
    flyRainbowAuraTex: null,
    flyRainbowM: null,
    flyRainbowAuraM: null,
    flySparkMats: null,
    dizzyStarM: mk(0xffe768, { emissive: 0xffbe2e, emissiveIntensity: 1.25, noPixelShade: true }),
    dustM: mk(0xe4d5be, { roughness: 0.92, noPixelShade: true }),
    tearM: mk(0x6ad8ff, { emissive: 0x3ec2ff, emissiveIntensity: 0.85, noPixelShade: true }),
    tearStreamGeo: new THREE.BoxGeometry(0.042, 0.15, 0.032),
    puddleMainGeo: new THREE.BoxGeometry(0.46, 0.012, 0.28),
    puddleSubGeo: new THREE.BoxGeometry(0.28, 0.012, 0.38),
    puddleM: new THREE.MeshBasicMaterial({ color: 0x76d6ff, transparent: true, opacity: 0.72, depthWrite: false }),
    // 冬季限定：手里握的雪球、被砸中时的雪饼糊脸块与绕头飘旋小雪星
    snowHandBallGeo: new THREE.IcosahedronGeometry(0.088, 1),
    snowSplatMainGeo: new THREE.IcosahedronGeometry(0.105, 1),
    snowSplatSubGeo: new THREE.IcosahedronGeometry(0.062, 0),
    snowFlakeStarGeo: new THREE.OctahedronGeometry(0.044, 0),
    snowWhiteM: mk(0xf6faff, { roughness: 0.90, noPixelShade: true }),
    snowIceStarM: mk(0x9ee2ff, { emissive: 0x62ccff, emissiveIntensity: 0.95, noPixelShade: true }),
  };
  _ACTION_PROP_ASSETS.smokePuffM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.smellWispM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.puddleM.userData.noPixelShade = true;
  // 七彩梦幻流光贴图（零自定义 Shader，无缝循环滚动 + 双层柔和星辉流光）
  const mkRainbowTex = (soft = false) => {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 32;
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0.00, '#ff5db1');
    g.addColorStop(0.15, '#ff9947');
    g.addColorStop(0.30, '#ffe44d');
    g.addColorStop(0.45, '#3ce8a4');
    g.addColorStop(0.60, '#38c8ff');
    g.addColorStop(0.75, '#7a82ff');
    g.addColorStop(0.88, '#cc66ff');
    g.addColorStop(1.00, '#ff5db1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 32);
    // 叠加细微珠光流动丝带，增强梦幻七彩流光层次（不冲淡彩虹饱和度）
    const wg = ctx.createLinearGradient(0, 0, 0, 32);
    wg.addColorStop(0.0, 'rgba(255,255,255,0)');
    wg.addColorStop(0.5, soft ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.32)');
    wg.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, 256, 32);
    // 流动星辉高光丝线
    ctx.fillStyle = soft ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.48)';
    for (let sx = 0; sx < 256; sx += 64) {
      ctx.fillRect(sx + 6, 13, 22, 4);
      ctx.fillRect(sx + 38, 15, 10, 2);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const rTex = mkRainbowTex(false);
  const aTex = mkRainbowTex(true);
  _ACTION_PROP_ASSETS.flyRainbowTex = rTex;
  _ACTION_PROP_ASSETS.flyRainbowAuraTex = aTex;
  _ACTION_PROP_ASSETS.flyRainbowM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: rTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.flyRainbowM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.flyRainbowAuraM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: aTex,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.flyRainbowAuraM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.flySparkMats = [0xff68b8, 0xffa652, 0xffe85c, 0x45eea8, 0x4ad0ff, 0x8690ff, 0xd472ff]
    .map((hex) => mk(hex, { emissive: hex, emissiveIntensity: 1.35, noPixelShade: true }));
  // 弹跳脚底旋转气流贴图（零自定义 Shader，3 道渐隐青白旋风丝带无缝滚动）
  let bounceWindTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    const drawStreak = (x0, y0, len, thick, c0, c1) => {
      const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
      g.addColorStop(0.0, 'rgba(120,248,255,0)');
      g.addColorStop(0.35, c0);
      g.addColorStop(0.78, c1);
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0 - thick * 0.5, len, thick);
    };
    drawStreak(6, 20, 108, 12, 'rgba(92,240,214,0.88)', 'rgba(235,255,255,0.96)');
    drawStreak(132, 34, 110, 14, 'rgba(110,226,255,0.88)', 'rgba(245,255,255,0.98)');
    drawStreak(58, 48, 96, 10, 'rgba(126,250,206,0.78)', 'rgba(220,255,250,0.90)');
    bounceWindTex = new THREE.CanvasTexture(cv);
    bounceWindTex.wrapS = THREE.RepeatWrapping;
    bounceWindTex.wrapT = THREE.ClampToEdgeWrapping;
    bounceWindTex.colorSpace = THREE.SRGBColorSpace;
    bounceWindTex.needsUpdate = true;
  }
  _ACTION_PROP_ASSETS.bounceWindTex = bounceWindTex;
  _ACTION_PROP_ASSETS.bounceWindM = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: bounceWindTex,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWindM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bounceWindSoftM = new THREE.MeshBasicMaterial({
    color: 0xaefcf0,
    map: bounceWindTex,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWindSoftM.userData.noPixelShade = true;
  _ACTION_PROP_ASSETS.bounceWispM = new THREE.MeshBasicMaterial({
    color: 0xc8fff6,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  _ACTION_PROP_ASSETS.bounceWispM.userData.noPixelShade = true;
  return _ACTION_PROP_ASSETS;
}

let _RED_CARD_ASSETS = null;
function getRedCardAssets() {
  if (_RED_CARD_ASSETS) return _RED_CARD_ASSETS;
  let tex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 160;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#e51d2a';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 112, 144);
    ctx.fillStyle = '#ffe55c';
    ctx.font = '900 54px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('罚', 64, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Microsoft YaHei", sans-serif';
    ctx.fillText('红牌', 64, 124);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const frontMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    ...(tex ? { map: tex } : { color: 0xe51d2a }),
  });
  frontMat.userData.noPixelShade = true;
  const sideMat = new THREE.MeshBasicMaterial({ color: 0xb8121d });
  sideMat.userData.noPixelShade = true;
  _RED_CARD_ASSETS = {
    geo: new THREE.BoxGeometry(0.20, 0.25, 0.014),
    mats: [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat],
    handGeo: new THREE.BoxGeometry(0.24, 0.30, 0.018),
    doubleMats: [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat],
  };
  return _RED_CARD_ASSETS;
}

let _NO_SMOKE_SIGN_ASSETS = null;
function getNoSmokeSignAssets() {
  if (_NO_SMOKE_SIGN_ASSETS) return _NO_SMOKE_SIGN_ASSETS;
  let tex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d92128';
    ctx.lineWidth = 10;
    ctx.strokeRect(7, 7, 242, 114);
    // 左侧醒目禁烟红色圆环图标
    ctx.beginPath();
    ctx.arc(46, 64, 24, 0, Math.PI * 2);
    ctx.strokeStyle = '#e02028';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(31, 60, 26, 8);
    ctx.fillStyle = '#d69448';
    ctx.fillRect(31, 60, 8, 8);
    ctx.beginPath();
    ctx.moveTo(29, 47);
    ctx.lineTo(63, 81);
    ctx.strokeStyle = '#e02028';
    ctx.lineWidth = 6;
    ctx.stroke();
    // 右侧加粗大字「无烟校园」
    ctx.fillStyle = '#c81822';
    ctx.font = '900 38px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('无烟校园', 82, 66);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const faceMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    ...(tex ? { map: tex } : { color: 0xfffdf8 }),
  });
  faceMat.userData.noPixelShade = true;
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xd92128 });
  edgeMat.userData.noPixelShade = true;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.85 });
  poleMat.userData.noPixelShade = true;
  _NO_SMOKE_SIGN_ASSETS = {
    poleGeo: new THREE.BoxGeometry(0.036, 1.18, 0.036),
    boardGeo: new THREE.BoxGeometry(0.84, 0.42, 0.032),
    boardMats: [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat],
    poleMat,
  };
  return _NO_SMOKE_SIGN_ASSETS;
}

/**
 * 吸烟被抓惩罚期（3 分钟）：手举 3D「无烟校园」标语牌（双面可读，主角与远端角色同步显示）
 */
export function setPixelHumanNoSmokeSign(human, visible) {
  const upperBody = human?.userData?.limbs?.upperBody;
  if (!upperBody) return;
  let grp = upperBody.userData._noSmokeSignGrp;
  if (!visible) {
    if (grp) grp.visible = false;
    return;
  }
  if (!grp) {
    const S = getNoSmokeSignAssets();
    grp = new THREE.Group();
    grp.name = 'Penalty_NoSmokeSign';
    // 举在角色右前方高处，不挡视线且所有角度清晰可读
    grp.position.set(0.32, 0.56, 0.14);
    const pole = new THREE.Mesh(S.poleGeo, S.poleMat);
    pole.position.set(0, 0.42, 0);
    const board = new THREE.Mesh(S.boardGeo, S.boardMats);
    board.position.set(0, 1.08, 0);
    pole.castShadow = false;
    board.castShadow = false;
    grp.add(pole, board);
    upperBody.add(grp);
    upperBody.userData._noSmokeSignGrp = grp;
  }
  grp.visible = true;
}

/**
 * 举「无烟校园」牌子时的右手高举握杆姿态叠加
 */
export function applyHoldNoSmokeSignOverlay(limbs) {
  if (!limbs) return;
  limbs.armR.rotation.set(-2.35, -0.06, 0.22);
  limbs.forearmR.rotation.set(-0.35, 0, -0.08);
}

/**
 * 惩罚期在角色脸上贴上一张鲜艳立体红牌（零 Z-fighting，主角与联机远端角色通用）
 */
export function setPixelHumanRedCard(human, visible) {
  const headGroup = human?.userData?.limbs?.headGroup;
  if (!headGroup) return;
  let card = headGroup.userData._redCardMesh;
  if (!visible) {
    if (card) card.visible = false;
    return;
  }
  if (!card) {
    const R = getRedCardAssets();
    card = new THREE.Mesh(R.geo, R.mats);
    card.name = 'Penalty_FaceRedCard';
    card.position.set(0.012, 3.05 * U, 2.9 * U + 0.017);
    card.rotation.set(0, 0, -0.09);
    card.castShadow = false;
    card.receiveShadow = false;
    card.userData.noPixelShade = true;
    headGroup.add(card);
    headGroup.userData._redCardMesh = card;
  }
  card.visible = true;
}

/**
 * 牵手同行（起飞 / 弹跳携带同伴）手拉手手臂叠加姿态
 * role === 'leader'：右臂（+X）伸向右侧牵住同伴左手
 * role === 'partner'：左臂（-X）伸向左侧牵住领航者右手
 */
export function applyHandHoldOverlay(limbs, role = 'leader', isFlying = false) {
  if (!limbs) return;
  if (role === 'leader') {
    limbs.armR.rotation.set(isFlying ? -0.45 : -0.32, 0.12, 0.68);
    limbs.forearmR.rotation.set(-0.22, 0, 0.08);
  } else if (role === 'partner') {
    limbs.armL.rotation.set(isFlying ? -0.45 : -0.32, -0.12, -0.68);
    limbs.forearmL.rotation.set(-0.22, 0, -0.08);
  }
}

/**
 * 周围 10 米存在「烟味」玩家时的捂鼻避烟上半身姿态叠加（站立/行走均可触发）
 * 右手精准捂住口鼻、左手在身前轻扇驱散烟味、头部微仰侧避
 */
export function applyNoseCoverOverlay(limbs, t = 0) {
  if (!limbs) return;
  const w = Math.sin((t || 0) * 7.6);
  if (limbs.armR) limbs.armR.rotation.set(-1.66, 0, -0.22);
  if (limbs.forearmR) limbs.forearmR.rotation.set(-1.12, 0, -0.78);
  if (limbs.armL) limbs.armL.rotation.set(-1.08 + w * 0.14, 0, -0.24 + w * 0.18);
  if (limbs.forearmL) limbs.forearmL.rotation.set(-0.88, 0, 0.34 + w * 0.44);
  if (limbs.headGroup) {
    limbs.headGroup.rotation.x = -0.14;
    limbs.headGroup.rotation.z = -0.06 + Math.sin((t || 0) * 3.1) * 0.04;
  }
}

/**
 * 雪球命中受击叠加效果（主角、联机远端同学、校园行人共用）：
 * 0~0.35s 冲击后仰抖震 → 0.35~2.6s 搞笑摇头甩雪 + 双手胡乱拍脸 + 白色雪饼糊脸缓慢滑落 + 头顶冰星旋转
 */
export function applySnowHitOverlay(limbs, remSec = 0, totalSec = 2.6, isSil = false) {
  if (!limbs || !limbs.upperBody || !limbs.headGroup) return;
  let fx = limbs._snowHitFx;
  if (!(remSec > 0)) {
    if (fx) fx.group.visible = false;
    return;
  }
  const age = Math.max(0, totalSec - remSec);
  const fade = Math.min(1, remSec / 0.55);
  if (age < 0.35) {
    // 瞬间中弹后仰顿挫
    const k = Math.sin((age / 0.35) * Math.PI);
    limbs.upperBody.rotation.x -= 0.24 * k;
    limbs.headGroup.rotation.x -= 0.36 * k;
    limbs.headGroup.rotation.z += Math.sin(age * 46) * 0.14 * k;
    limbs.armL.rotation.set(-0.95 * k, 0, -0.78 * k);
    limbs.armR.rotation.set(-0.95 * k, 0, 0.78 * k);
    limbs.forearmL.rotation.set(-0.55 * k, 0, 0);
    limbs.forearmR.rotation.set(-0.55 * k, 0, 0);
  } else {
    // 左右猛甩头 + 双手抬起交替拍打脸上雪块
    const shake = Math.sin(age * 24) * 0.42 * fade;
    const brushL = Math.sin(age * 16) * 0.28;
    const brushR = Math.sin(age * 16 + Math.PI) * 0.28;
    limbs.upperBody.rotation.x += 0.08 * fade;
    limbs.upperBody.rotation.z += Math.sin(age * 12) * 0.06 * fade;
    limbs.headGroup.rotation.y += shake;
    limbs.headGroup.rotation.x += 0.12 * fade;
    limbs.headGroup.rotation.z += Math.cos(age * 20) * 0.14 * fade;
    limbs.armL.rotation.set(-1.38 + brushL * 0.45, 0.26, -0.22);
    limbs.forearmL.rotation.set(-1.18 + brushL * 0.55, 0, 0.28);
    limbs.armR.rotation.set(-1.38 + brushR * 0.45, -0.26, 0.22);
    limbs.forearmR.rotation.set(-1.18 + brushR * 0.55, 0, -0.28);
  }
  if (isSil) return;
  if (!fx) {
    const A = getActionPropAssets();
    const grp = new THREE.Group();
    grp.name = 'SnowHit_FaceSplat_FX';
    grp.userData.noSnow = true;
    // 贴在脸正面的一团不规则像素白雪饼（被雪球糊脸！）
    const splatG = new THREE.Group();
    const sMain = new THREE.Mesh(A.snowSplatMainGeo, A.snowWhiteM);
    sMain.scale.set(1.22, 0.92, 0.46);
    const sSub1 = new THREE.Mesh(A.snowSplatSubGeo, A.snowWhiteM);
    sSub1.position.set(0.085, 0.055, 0.01);
    sSub1.scale.set(1.0, 0.85, 0.52);
    const sSub2 = new THREE.Mesh(A.snowSplatSubGeo, A.snowWhiteM);
    sSub2.position.set(-0.075, -0.048, 0.012);
    sSub2.scale.set(0.95, 1.05, 0.50);
    splatG.add(sMain, sSub1, sSub2);
    splatG.position.set(0, 0.19, 0.172);
    grp.add(splatG);
    // 头顶 3 颗飞旋冰晶雪星
    const stars = [];
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(A.snowFlakeStarGeo, i === 1 ? A.snowWhiteM : A.snowIceStarM);
      grp.add(st);
      stars.push(st);
    }
    limbs.headGroup.add(grp);
    fx = { group: grp, splatG, stars };
    limbs._snowHitFx = fx;
  }
  fx.group.visible = true;
  const slideDown = Math.max(0, (age - 0.5) * 0.045);
  fx.splatG.position.set(Math.sin(age * 18) * 0.006, 0.195 - slideDown, 0.172);
  const sSc = Math.max(0.01, Math.min(1.12, age < 0.12 ? (0.4 + age * 6) : 1.0) * fade);
  fx.splatG.scale.setScalar(sSc);
  for (let i = 0; i < fx.stars.length; i++) {
    const st = fx.stars[i];
    const ang = age * 6.4 + i * ((Math.PI * 2) / 3);
    st.position.set(Math.cos(ang) * 0.24, 0.45 + Math.sin(age * 5 + i) * 0.035, Math.sin(ang) * 0.24);
    st.rotation.set(age * 6, age * 8, 0);
    st.scale.setScalar(Math.max(0.01, fade));
  }
}

/**
 * 吸完烟后 1 分钟「烟味」debuff 3D 飘散灰绿淡烟特效（主角与联机远端角色共用，零自定义 Shader）
 */
export function updateSmokeSmellWisps(human, active, dt = 0.016) {
  if (!human) return;
  let fx = human.userData?._smellFx;
  if (!active) {
    if (fx) fx.group.visible = false;
    return;
  }
  if (!fx) {
    const A = getActionPropAssets();
    const grp = new THREE.Group();
    grp.name = 'Smoke_Smell_Wisps_FX';
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(A.smellWispGeo, A.smellWispM);
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noPixelShade = true;
      grp.add(m);
      puffs.push(m);
    }
    human.add(grp);
    fx = { group: grp, puffs, t: 0 };
    if (!human.userData) human.userData = {};
    human.userData._smellFx = fx;
  }
  fx.group.visible = true;
  fx.t += Math.min(0.08, Math.max(0, dt || 0));
  const t = fx.t;
  for (let i = 0; i < fx.puffs.length; i++) {
    const pf = fx.puffs[i];
    const ph = (t * 0.52 + i * 0.25) % 1;
    const ang = t * 1.15 + i * (Math.PI * 0.5);
    const rad = 0.26 + ph * 0.16;
    pf.position.set(
      Math.cos(ang) * rad,
      0.82 + ph * 1.02,
      Math.sin(ang) * rad
    );
    const sc = (0.48 + ph * 0.92) * Math.sin(ph * Math.PI);
    pf.scale.setScalar(Math.max(0.01, sc));
    pf.rotation.set(t * 0.8 + i, t * 1.1, 0);
  }
}

function ensureActionProps(limbs) {
  if (!limbs || !limbs.upperBody) return null;
  if (limbs._actionProps) return limbs._actionProps;
  const A = getActionPropAssets();
  const root = new THREE.Group();
  root.name = 'VoxelCharacter_ActionProps';

  // 1) 🎸 校园民谣像素吉他 + 3 颗节奏上浮音符方块
  const guitar = new THREE.Group();
  guitar.position.set(0.03, 0.26, 0.175);
  guitar.rotation.set(0.06, -0.06, -0.84);
  const gBody = new THREE.Mesh(A.bodyGeo, A.spruceM);
  const gWaist = new THREE.Mesh(A.waistGeo, A.trimM);
  gWaist.position.set(0, 0.14, 0);
  const gHole = new THREE.Mesh(A.holeGeo, A.darkWoodM);
  gHole.rotation.x = Math.PI / 2;
  gHole.position.set(0, 0.04, 0.005);
  const gBridge = new THREE.Mesh(A.bridgeGeo, A.darkWoodM);
  gBridge.position.set(0, -0.08, 0.048);
  const gNeck = new THREE.Mesh(A.neckGeo, A.darkWoodM);
  gNeck.position.set(0, 0.34, 0.01);
  const gHead = new THREE.Mesh(A.headGeo, A.trimM);
  gHead.position.set(0, 0.55, 0.01);
  guitar.add(gBody, gWaist, gHole, gBridge, gNeck, gHead);
  guitar.visible = false;

  const notes = new THREE.Group();
  const noteMats = [A.noteGoldM, A.noteCyanM, A.notePinkM];
  const noteMeshes = [];
  for (let i = 0; i < 3; i++) {
    const nm = new THREE.Mesh(A.noteGeo, noteMats[i]);
    notes.add(nm);
    noteMeshes.push(nm);
  }
  notes.visible = false;

  // 2) 😴 躺平悠闲 Zzz 漂浮像素气泡块
  const sleepFx = new THREE.Group();
  const zzzMeshes = [];
  for (let i = 0; i < 2; i++) {
    const zm = new THREE.Mesh(A.zzzGeo, A.zzzM);
    sleepFx.add(zm);
    zzzMeshes.push(zm);
  }
  sleepFx.visible = false;

  // 3) 💗 摸猫/撸宠飘浮体素小爱心（3 枚立体像素红心，互动瞬间从手边升起！）
  const petHearts = new THREE.Group();
  const heartMeshes = [];
  for (let i = 0; i < 3; i++) {
    const hg = new THREE.Group();
    const hMat = i === 1 ? A.noteGoldM : A.notePinkM;
    const c1 = new THREE.Mesh(A.noteGeo, hMat); c1.position.set(-0.028, 0.022, 0); c1.scale.setScalar(0.75);
    const c2 = new THREE.Mesh(A.noteGeo, hMat); c2.position.set( 0.028, 0.022, 0); c2.scale.setScalar(0.75);
    const c3 = new THREE.Mesh(A.noteGeo, hMat); c3.position.set( 0.000,-0.018, 0); c3.scale.set(0.95, 0.85, 0.75); c3.rotation.z = Math.PI * 0.25;
    hg.add(c1, c2, c3);
    petHearts.add(hg);
    heartMeshes.push(hg);
  }
  petHearts.visible = false;

  // 4) 🚬 吸烟像素香烟（直接绑在右手手指末端 handSlotR，垂手/抬手/送口全程紧贴指尖绝不穿袖） + 4 团从燃头升起的烟雾粒子
  const smokeFx = new THREE.Group();
  const cig = new THREE.Group();
  const cFilter = new THREE.Mesh(A.cigFilterGeo, A.cigFilterM); cFilter.position.set(0, 0, 0.015);
  const cPaper = new THREE.Mesh(A.cigPaperGeo, A.cigPaperM); cPaper.position.set(0, 0, 0.085);
  const cEmber = new THREE.Mesh(A.cigEmberGeo, A.cigEmberM); cEmber.position.set(0, 0, 0.155);
  cig.add(cFilter, cPaper, cEmber);
  cig.visible = false;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(cig);
  } else {
    cig.position.set(0.06, 0.62, 0.22);
    smokeFx.add(cig);
  }
  const smokePuffs = [];
  for (let i = 0; i < 4; i++) {
    const pf = new THREE.Mesh(A.smokePuffGeo, A.smokePuffM);
    smokeFx.add(pf);
    smokePuffs.push(pf);
  }
  smokeFx.visible = false;

  // 5) 起飞七彩梦幻流光腰环（精准环绕腰部左右 + 外层柔光霓虹晕 + 7 枚七彩流光星尘）
  const flyFx = new THREE.Group();
  flyFx.position.set(0, 0.14, 0); // 角色腰部正中高度（upperBody 原点即胯/腰线，+0.14m 精准贴合腰部）
  const flyRing = new THREE.Mesh(A.flyRingGeo, A.flyRainbowM || A.flyGoldM);
  flyRing.rotation.set(Math.PI * 0.5 + 0.12, 0, 0);
  flyFx.add(flyRing);
  const flyAura = new THREE.Mesh(A.flyAuraGeo, A.flyRainbowAuraM || A.flyGoldM);
  flyAura.rotation.set(Math.PI * 0.5 - 0.10, 0, 0);
  flyFx.add(flyAura);
  const flySparks = [];
  for (let i = 0; i < 7; i++) {
    const sm = (A.flySparkMats && A.flySparkMats[i % A.flySparkMats.length]) || A.flyGoldM;
    const sp = new THREE.Mesh(A.flySparkGeo, sm);
    flyFx.add(sp);
    flySparks.push(sp);
  }
  flyFx.visible = false;

  // 6) 💫 昏倒眩晕绕头旋转金星
  const dizzyFx = new THREE.Group();
  const dizzyStars = [];
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(A.dizzyStarGeo, A.dizzyStarM);
    dizzyFx.add(st);
    dizzyStars.push(st);
  }
  dizzyFx.visible = false;

  // 7) 👊 跪地捶地（「我恨！」红星冲击波 + 双股瀑布泪流 + 地面泪水洼 + 尘土飞溅，直接挂 bodyRoot 保持与地面水平对齐）
  const poundFx = new THREE.Group();
  poundFx.visible = false;
  const poundGroundFx = new THREE.Group();

  const poundPuddle = new THREE.Group();
  const pudA = new THREE.Mesh(A.puddleMainGeo, A.puddleM);
  const pudB = new THREE.Mesh(A.puddleSubGeo, A.puddleM);
  pudB.position.set(0.04, 0.001, 0.02);
  poundPuddle.add(pudA, pudB);
  poundGroundFx.add(poundPuddle);

  const poundTearCols = [];
  for (let i = 0; i < 6; i++) {
    const tc = new THREE.Mesh(A.tearStreamGeo, A.tearM);
    poundGroundFx.add(tc);
    poundTearCols.push(tc);
  }

  const poundDusts = [];
  for (let i = 0; i < 4; i++) {
    const dm = new THREE.Mesh(A.noteGeo, A.dustM);
    poundGroundFx.add(dm);
    poundDusts.push(dm);
  }
  const poundTears = [];
  for (let i = 0; i < 2; i++) {
    const tm = new THREE.Mesh(A.noteGeo, A.tearM);
    poundGroundFx.add(tm);
    poundTears.push(tm);
  }
  poundGroundFx.visible = false;

  // 8) 🟥 执法抓捕裁判高举红牌道具（挂于右手 handSlotR，双面可见「罚 / 红牌」）
  const R = getRedCardAssets();
  const refRedCard = new THREE.Mesh(R.handGeo, R.doubleMats);
  refRedCard.name = 'Enforcer_HandRedCard';
  refRedCard.castShadow = false;
  refRedCard.receiveShadow = false;
  refRedCard.userData.noPixelShade = true;
  refRedCard.visible = false;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(refRedCard);
  } else {
    root.add(refRedCard);
  }

  // 9) ❄️ 扔雪球右手雪球道具（挂于 handSlotR，出手瞬间隐去由世界抛物线雪球接棒）
  const handSnowball = new THREE.Mesh(A.snowHandBallGeo, A.snowWhiteM);
  handSnowball.name = 'Hand_Snowball_Prop';
  handSnowball.visible = false;
  handSnowball.userData.noSnow = true;
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handSnowball);
  } else {
    root.add(handSnowball);
  }

  // 10) 铲雪人 3D 像素雪铲道具（挂于 handSlotR：木柄 + 蓝灰钢铲斗 + 铲面碎雪）
  const handShovel = new THREE.Group();
  handShovel.name = 'Hand_SnowShovel_Prop';
  handShovel.visible = false;
  handShovel.userData.noSnow = true;
  const shWoodM = new THREE.MeshStandardMaterial({ color: 0x8a5b32, roughness: 0.88, metalness: 0.0 });
  shWoodM.userData.noSnow = true;
  const shBladeM = new THREE.MeshStandardMaterial({ color: 0x3874b8, roughness: 0.62, metalness: 0.18 });
  shBladeM.userData.noSnow = true;
  const shEdgeM = new THREE.MeshStandardMaterial({ color: 0xd0dced, roughness: 0.45, metalness: 0.35 });
  shEdgeM.userData.noSnow = true;
  const shShaft = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.78, 0.036), shWoodM);
  shShaft.position.set(0, -0.22, 0);
  const shGrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.034, 0.036), shWoodM);
  shGrip.position.set(0, 0.18, 0);
  const shBlade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.028), shBladeM);
  shBlade.position.set(0, -0.66, 0.022);
  shBlade.rotation.x = -0.18;
  const shEdge = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.036, 0.032), shEdgeM);
  shEdge.position.set(0, -0.78, 0.044);
  shEdge.rotation.x = -0.18;
  const shSnowPile = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), A.snowWhiteM);
  shSnowPile.position.set(0, -0.65, 0.068);
  shSnowPile.scale.set(1.25, 0.65, 0.85);
  handShovel.add(shShaft, shGrip, shBlade, shEdge, shSnowPile);
  if (limbs.handSlotR) {
    limbs.handSlotR.add(handShovel);
  } else {
    root.add(handShovel);
  }

  root.add(guitar, notes, sleepFx, petHearts, smokeFx, flyFx, dizzyFx, poundFx);
  limbs.upperBody.add(root);
  if (limbs.bodyRoot) limbs.bodyRoot.add(poundGroundFx);
  limbs._actionProps = {
    root, guitar, notes, noteMeshes, sleepFx, zzzMeshes, petHearts, heartMeshes,
    smokeFx, cig, smokePuffs, flyFx, flyRing, flyAura, flySparks, dizzyFx, dizzyStars,
    poundFx, poundGroundFx, poundPuddle, poundTearCols, poundDusts, poundTears, refRedCard, handSnowball, handShovel,
  };
  return limbs._actionProps;
}

function hideActionProps(limbs) {
  const ap = limbs?._actionProps;
  if (!ap) return;
  ap.guitar.visible = false;
  ap.notes.visible = false;
  ap.sleepFx.visible = false;
  if (ap.petHearts) ap.petHearts.visible = false;
  if (ap.smokeFx) ap.smokeFx.visible = false;
  if (ap.cig) ap.cig.visible = false;
  if (ap.flyFx) ap.flyFx.visible = false;
  if (ap.dizzyFx) ap.dizzyFx.visible = false;
  if (ap.poundFx) ap.poundFx.visible = false;
  if (ap.poundGroundFx) ap.poundGroundFx.visible = false;
  if (ap.refRedCard) ap.refRedCard.visible = false;
  if (ap.handSnowball) ap.handSnowball.visible = false;
  if (ap.handShovel) ap.handShovel.visible = false;
}

let _skateBladeAssets = null;
function getSkateBladeAssets() {
  if (_skateBladeAssets) return _skateBladeAssets;
  const steelM = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.28, metalness: 0.65 });
  steelM.userData.noSnow = true;
  const mountM = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.72, metalness: 0.25 });
  mountM.userData.noSnow = true;
  _skateBladeAssets = {
    steelM,
    mountM,
    bladeGeo: new THREE.BoxGeometry(0.45 * U, 0.52 * U, 4.95 * U),
    tipGeo: new THREE.BoxGeometry(0.45 * U, 0.45 * U, 0.65 * U),
    postGeo: new THREE.BoxGeometry(0.55 * U, 0.55 * U, 0.55 * U),
  };
  return _skateBladeAssets;
}

export function setIceSkatesVisible(limbs, visible) {
  if (!limbs || !limbs.shinL || !limbs.shinR) return;
  let pair = limbs._iceSkates;
  if (!visible) {
    if (pair) {
      pair.L.visible = false;
      pair.R.visible = false;
    }
    return;
  }
  if (!pair) {
    const S = getSkateBladeAssets();
    const mkBlade = () => {
      const g = new THREE.Group();
      g.name = 'Ice_Skate_Blade';
      g.userData.noSnow = true;
      const runner = new THREE.Mesh(S.bladeGeo, S.steelM);
      runner.position.set(0, -6.18 * U, 0.52 * U);
      const tip = new THREE.Mesh(S.tipGeo, S.steelM);
      tip.position.set(0, -5.96 * U, 3.04 * U);
      tip.rotation.x = -0.45;
      const postF = new THREE.Mesh(S.postGeo, S.mountM);
      postF.position.set(0, -5.84 * U, 1.85 * U);
      const postB = new THREE.Mesh(S.postGeo, S.mountM);
      postB.position.set(0, -5.84 * U, -0.82 * U);
      g.add(runner, tip, postF, postB);
      return g;
    };
    const L = mkBlade();
    const R = mkBlade();
    limbs.shinL.add(L);
    limbs.shinR.add(R);
    pair = { L, R };
    limbs._iceSkates = pair;
  }
  pair.L.visible = true;
  pair.R.visible = true;
}

/**
 * 冰面滑冰姿态（推蹬蓄力 / 惯性优雅滑行 / 侧身冰刀急刹）
 */
export function applyIceSkatePose(limbs, phase = 0, speed = 0, lean = 0, isStopping = false, isCoasting = false, isSil = false) {
  if (!limbs) return;
  hideActionProps(limbs);
  if (!isSil) setIceSkatesVisible(limbs, true);
  const spdK = THREE.MathUtils.clamp(speed / 6.5, 0, 1.2);
  if (isStopping) {
    // 冰刀侧身急刹（Hockey Stop）：低重心屈膝侧切，双臂张开维持平衡
    limbs.bodyRoot.position.set(0, -0.06, 0);
    limbs.bodyRoot.rotation.set(0, 0.58, THREE.MathUtils.clamp(lean * 0.9 - 0.24, -0.38, 0.38));
    limbs.upperBody.rotation.set(0.26, -0.22, 0.08);
    limbs.headGroup.rotation.set(-0.08, -0.34, -0.08);
    limbs.legL.rotation.set(-0.34, 0.14, -0.20);
    limbs.legR.rotation.set(-0.26, -0.10, 0.24);
    limbs.shinL.rotation.set(0.68, 0, 0);
    limbs.shinR.rotation.set(0.62, 0, 0);
    limbs.armL.rotation.set(-0.32, 0, -0.95);
    limbs.armR.rotation.set(-0.48, 0, 0.88);
    limbs.forearmL.rotation.set(-0.28, 0, 0);
    limbs.forearmR.rotation.set(-0.34, 0, 0);
    return;
  }
  if (isCoasting && speed > 0.35) {
    // 松键惯性滑行：花滑单脚微抬/双臂舒展优雅滑翔，身体顺弧线轻倾
    const sway = Math.sin(phase * 0.65) * 0.06;
    limbs.bodyRoot.position.set(0, 0.015, 0);
    limbs.bodyRoot.rotation.set(0, 0, THREE.MathUtils.clamp(lean, -0.34, 0.34));
    limbs.upperBody.rotation.set(0.16 + spdK * 0.08, sway, lean * 0.28);
    limbs.headGroup.rotation.set(-0.08, -sway * 0.8, -lean * 0.32);
    limbs.legL.rotation.set(-0.24, 0.06, -0.06);
    limbs.shinL.rotation.set(0.42, 0, 0);
    limbs.legR.rotation.set(0.42 * Math.min(1, spdK), -0.14, 0.14);
    limbs.shinR.rotation.set(0.32, 0, 0);
    limbs.armL.rotation.set(-0.22, 0.12, -0.82 - spdK * 0.14);
    limbs.armR.rotation.set(-0.18, -0.12, 0.78 + spdK * 0.14);
    limbs.forearmL.rotation.set(-0.22, 0, 0);
    limbs.forearmR.rotation.set(-0.20, 0, 0);
    return;
  }
  if (speed < 0.30) {
    // 冰面微屈膝准备站姿
    limbs.bodyRoot.position.set(0, 0.02, 0);
    limbs.bodyRoot.rotation.set(0, 0, 0);
    limbs.upperBody.rotation.set(0.06, 0, 0);
    limbs.headGroup.rotation.set(0, 0, 0);
    limbs.legL.rotation.set(-0.10, 0.10, -0.06);
    limbs.legR.rotation.set(-0.10, -0.10, 0.06);
    limbs.shinL.rotation.set(0.18, 0, 0);
    limbs.shinR.rotation.set(0.18, 0, 0);
    limbs.armL.rotation.set(-0.08, 0, -0.18);
    limbs.armR.rotation.set(-0.08, 0, 0.18);
    limbs.forearmL.rotation.set(-0.22, 0, 0);
    limbs.forearmR.rotation.set(-0.22, 0, 0);
    return;
  }
  // 主动推蹬滑行：经典冰刀左右外八推冰节奏 + 流畅摆臂 + 转弯压弯倾角
  const stride = Math.sin(phase);
  const pushL = Math.max(0, stride);
  const pushR = Math.max(0, -stride);
  const bob = Math.abs(stride) * 0.032 * spdK;
  limbs.bodyRoot.position.set(0, 0.01 - bob, 0);
  limbs.bodyRoot.rotation.set(0, stride * 0.08, THREE.MathUtils.clamp(lean + stride * 0.08 * spdK, -0.36, 0.36));
  limbs.upperBody.rotation.set(0.24 + spdK * 0.12, -stride * 0.18, lean * 0.24);
  limbs.headGroup.rotation.set(-0.14, stride * 0.14, -lean * 0.25);
  limbs.legL.rotation.set(-0.26 + pushL * 0.56, 0.12, -0.08 - pushL * 0.30);
  limbs.legR.rotation.set(-0.26 + pushR * 0.56, -0.12, 0.08 + pushR * 0.30);
  limbs.shinL.rotation.set(0.46 - pushL * 0.18, 0, 0);
  limbs.shinR.rotation.set(0.46 - pushR * 0.18, 0, 0);
  limbs.armL.rotation.set(-0.28 - stride * 0.62 * spdK, 0, -0.38 - pushR * 0.34);
  limbs.armR.rotation.set(-0.28 + stride * 0.62 * spdK, 0, 0.38 + pushL * 0.34);
  limbs.forearmL.rotation.set(-0.42 - Math.max(0, -stride) * 0.30, 0, 0);
  limbs.forearmR.rotation.set(-0.42 - Math.max(0, stride) * 0.30, 0, 0);
}

// 通用姿态辅助函数
export function applyStridePose(limbs, phase, amp = 0.78, isRunning = false) {
  hideActionProps(limbs);
  const sw = Math.sin(phase) * (isRunning ? amp * 1.12 : amp * 1.0);
  const kneeScale = Math.min(1.10, amp / 0.52);
  const baseKnee = isRunning ? 0.14 : 0.04;
  const kneeL = baseKnee + Math.max(0, -Math.cos(phase)) * (isRunning ? 1.16 : 0.72) * kneeScale;
  const kneeR = baseKnee + Math.max(0,  Math.cos(phase)) * (isRunning ? 1.16 : 0.72) * kneeScale;
  limbs.legL.rotation.set(sw, 0, 0);
  limbs.legR.rotation.set(-sw, 0, 0);
  limbs.shinL.rotation.set(kneeL, 0, 0);
  limbs.shinR.rotation.set(kneeR, 0, 0);

  const elbowBend = isRunning ? -1.38 : -0.62;
  limbs.armL.rotation.set(-sw * 0.88, 0, -0.04);
  limbs.armR.rotation.set(sw * 0.88, 0, 0.04);
  limbs.forearmL.rotation.set(elbowBend - Math.max(0, sw) * 0.24, 0, 0);
  limbs.forearmR.rotation.set(elbowBend - Math.max(0, -sw) * 0.24, 0, 0);
  limbs.upperBody.rotation.set(isRunning ? 0.19 : (amp > 0.05 ? 0.055 : 0), Math.sin(phase) * (isRunning ? 0.08 : 0.04), 0);
  limbs.headGroup.rotation.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.bodyRoot.position.x = 0;
  limbs.bodyRoot.position.z = 0;

  // 反解双脚鞋底最底角（鞋底 y=-5.8U、后跟 z=-1.6U、前尖 z=+2.5U，bodyRoot.scale.y=0.94）的精确垂距：
  // 步行时保证支撑脚鞋底严丝合缝贴合 y=0.000m（跨步落脚微沉、单腿直立过中线最高），跑步时仅叠加 2.6cm 轻快蹬离腾空
  if (amp > 0.05) {
    const aL = sw + kneeL;
    const aR = -sw + kneeR;
    const reachL = 5.8 * U * (Math.cos(sw)  + Math.cos(aL)) + Math.max(-1.6 * U * Math.sin(aL), 2.5 * U * Math.sin(aL));
    const reachR = 5.8 * U * (Math.cos(-sw) + Math.cos(aR)) + Math.max(-1.6 * U * Math.sin(aR), 2.5 * U * Math.sin(aR));
    const maxReach = Math.max(reachL, reachR);
    const groundYOff = (maxReach - 11.6 * U) * 0.94;
    const runFlight = isRunning ? Math.pow(Math.abs(Math.sin(phase)), 2.2) * 0.026 : 0;
    limbs.bodyRoot.position.y = groundYOff + runFlight;
  } else {
    limbs.bodyRoot.position.y = 0;
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const fl = Math.sin(phase * 1.5) * (isRunning ? 0.38 : 0.16);
    limbs.bandTailL.rotation.set(-0.20 + fl, -0.22 + fl * 0.4, 0);
    limbs.bandTailR.rotation.set(-0.32 - fl, 0.22 - fl * 0.4, 0);
  }
}

export function resetNeutralPose(limbs) {
  hideActionProps(limbs);
  // 极简干净直垂站姿（零倒三角、零外撇内扣、严丝合缝还原像素块小人干净轮廓）
  limbs.bodyRoot.position.set(0, 0, 0);
  limbs.bodyRoot.rotation.set(0, 0, 0);
  limbs.upperBody.rotation.set(0, 0, 0);
  limbs.headGroup.rotation.set(0, 0, 0);
  limbs.legL.rotation.set(0, 0, 0);
  limbs.legR.rotation.set(0, 0, 0);
  limbs.shinL.rotation.set(0, 0, 0);
  limbs.shinR.rotation.set(0, 0, 0);
  limbs.armL.rotation.set(0, 0, 0);
  limbs.armR.rotation.set(0, 0, 0);
  limbs.forearmL.rotation.set(0, 0, 0);
  limbs.forearmR.rotation.set(0, 0, 0);
}

/**
 * 为任意 3D 方块小人应用丰富的交互动作姿态（坐下 / 表演弹吉他 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平）
 * 支持主角、树影轮廓、社区角色与多人联机好友 100% 同步。
 */
export function applyActionPose(limbs, actionId, t = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);
  const act = String(actionId || '').trim().toLowerCase();
  if (!act) return;
  const isSil = Boolean(opts?.isSilhouette);
  const seatMode = opts?.seatMode || '';

  switch (act) {
    case 'sit': {
      // 坐下：按家具高度精准匹配坐姿——高脚吧椅(+0.20)、钢琴凳(-0.02+弹琴音符)、软沙发(-0.06)、课桌/餐椅/长椅(-0.08)、豆袋(-0.18)、草地(-0.505)
      const breath = Math.sin(t * 2.1) * 0.025;
      const lookY = Math.sin(t * 0.9) * 0.16;
      const kick = Math.sin(t * 2.4) * 0.08;
      if (seatMode === 'barstool') {
        limbs.bodyRoot.position.set(0, 0.20, 0.02);
        limbs.legL.rotation.set(-1.36, 0.08, 0);
        limbs.legR.rotation.set(-1.36, -0.08, 0);
        limbs.shinL.rotation.set(1.48 + kick * 0.65, 0, 0);
        limbs.shinR.rotation.set(1.48 - kick * 0.65, 0, 0);
        limbs.upperBody.rotation.set(-0.04 + breath, 0, 0);
        limbs.headGroup.rotation.set(0.03 - breath, lookY, Math.sin(t * 1.1) * 0.035);
        limbs.armL.rotation.set(-0.82, 0.14, -0.12);
        limbs.armR.rotation.set(-0.82, -0.14, 0.12);
        limbs.forearmL.rotation.set(-0.52, 0, 0.08);
        limbs.forearmR.rotation.set(-0.52, 0, -0.08);
      } else if (seatMode === 'piano') {
        const pL = Math.sin(t * 7.4) * 0.14;
        const pR = Math.sin(t * 9.2 + 1.1) * 0.16;
        const sway = Math.sin(t * 2.6) * 0.06;
        limbs.bodyRoot.position.set(0, -0.02, 0.02);
        limbs.legL.rotation.set(-1.46, 0.08, 0);
        limbs.legR.rotation.set(-1.46, -0.08, 0);
        limbs.shinL.rotation.set(1.46, 0, 0);
        limbs.shinR.rotation.set(1.46, 0, 0);
        limbs.upperBody.rotation.set(0.08 + breath, 0, sway);
        limbs.headGroup.rotation.set(0.12 - breath, sway * 1.6, sway * 1.3);
        limbs.armL.rotation.set(-0.92 + pL, 0.18, -0.12);
        limbs.armR.rotation.set(-0.92 + pR, -0.18, 0.12);
        limbs.forearmL.rotation.set(-0.58 - pL * 1.2, 0, 0.08);
        limbs.forearmR.rotation.set(-0.58 - pR * 1.2, 0, -0.08);
        if (!isSil) {
          const ap = ensureActionProps(limbs);
          if (ap && ap.notes) {
            ap.notes.visible = true;
            ap.notes.children.forEach((nd, i) => {
              const ph = (t * 1.05 + i * 0.34) % 1;
              nd.position.set((i - 1) * 0.24 + Math.sin(t * 2.8 + i * 1.8) * 0.09, 0.92 + ph * 0.68, 0.24 + Math.cos(t * 2.1 + i) * 0.08);
              const sc = Math.sin(ph * Math.PI) * 1.15;
              nd.scale.setScalar(Math.max(0.01, sc));
            });
          }
        }
      } else if (seatMode === 'sofa') {
        limbs.bodyRoot.position.set(0, -0.06, 0.03);
        limbs.legL.rotation.set(-1.46, 0.10, 0);
        limbs.legR.rotation.set(-1.46, -0.10, 0);
        limbs.shinL.rotation.set(1.36 + kick * 0.75, 0, 0);
        limbs.shinR.rotation.set(1.36 - kick * 0.75, 0, 0);
        limbs.upperBody.rotation.set(-0.13 + breath, 0, 0);
        limbs.headGroup.rotation.set(0.06 - breath, lookY, Math.sin(t * 1.1) * 0.04);
        limbs.armL.rotation.set(-0.52, 0.16, -0.22);
        limbs.armR.rotation.set(-0.52, -0.16, 0.22);
        limbs.forearmL.rotation.set(-0.42, 0, 0.12);
        limbs.forearmR.rotation.set(-0.42, 0, -0.12);
      } else if (seatMode === 'beanbag') {
        limbs.bodyRoot.position.set(0, -0.18, 0.02);
        limbs.legL.rotation.set(-1.46, 0.18, 0.06);
        limbs.legR.rotation.set(-1.46, -0.18, -0.06);
        limbs.shinL.rotation.set(0.32 + kick * 0.6, 0, 0);
        limbs.shinR.rotation.set(0.32 - kick * 0.6, 0, 0);
        limbs.upperBody.rotation.set(-0.18 + breath, 0, 0);
        limbs.headGroup.rotation.set(0.08 - breath, lookY, Math.sin(t * 1.1) * 0.04);
        limbs.armL.rotation.set(-0.50, 0.16, -0.22);
        limbs.armR.rotation.set(-0.50, -0.16, 0.22);
        limbs.forearmL.rotation.set(-0.38, 0, 0.12);
        limbs.forearmR.rotation.set(-0.38, 0, -0.12);
      } else if (seatMode === 'bench') {
        limbs.bodyRoot.position.set(0, -0.08, 0.04);
        limbs.legL.rotation.set(-1.48, 0.06, 0);
        limbs.legR.rotation.set(-1.48, -0.06, 0);
        limbs.shinL.rotation.set(1.44 + kick, 0, 0);
        limbs.shinR.rotation.set(1.44 - kick, 0, 0);
        limbs.upperBody.rotation.set(-0.07 + breath, 0, 0);
        limbs.headGroup.rotation.set(0.04 - breath, lookY, Math.sin(t * 1.1) * 0.04);
        limbs.armL.rotation.set(-0.56, 0.12, -0.16);
        limbs.armR.rotation.set(-0.56, -0.12, 0.16);
        limbs.forearmL.rotation.set(-0.46, 0, 0.10);
        limbs.forearmR.rotation.set(-0.46, 0, -0.10);
      } else {
        limbs.bodyRoot.position.set(0, -0.505, 0);
        limbs.legL.rotation.set(-1.50, 0.18, 0.08);
        limbs.legR.rotation.set(-1.50, -0.18, -0.08);
        limbs.shinL.rotation.set(0.08 + kick * 0.55, 0, 0);
        limbs.shinR.rotation.set(0.08 - kick * 0.55, 0, 0);
        limbs.upperBody.rotation.set(-0.07 + breath, 0, 0);
        limbs.headGroup.rotation.set(0.04 - breath, lookY, Math.sin(t * 1.1) * 0.04);
        limbs.armL.rotation.set(-0.56, 0.12, -0.16);
        limbs.armR.rotation.set(-0.56, -0.12, 0.16);
        limbs.forearmL.rotation.set(-0.46, 0, 0.10);
        limbs.forearmR.rotation.set(-0.46, 0, -0.10);
      }
      break;
    }

    case 'perform': {
      // 🎸 街头/舞台吉他弹唱表演（宽步律动 + 左手按弦 + 右手扫弦 + 像素吉他与飘浮音符！）
      const beat = t * 5.6;
      const groove = Math.sin(beat);
      const bounce = Math.abs(Math.sin(beat)) * 0.055;
      const strum = Math.sin(t * 11.2);
      limbs.bodyRoot.position.set(0, -0.03 + bounce, 0);
      limbs.bodyRoot.rotation.set(0, Math.sin(beat * 0.5) * 0.14, groove * 0.055);
      limbs.upperBody.rotation.set(0.06 + Math.abs(groove) * 0.04, Math.sin(beat * 0.5) * 0.14, groove * 0.04);
      limbs.headGroup.rotation.set(Math.sin(beat) * 0.16 - 0.04, Math.sin(beat * 0.5) * 0.14, groove * 0.12);
      // 帅气微弓步站姿
      limbs.legL.rotation.set(-0.18, 0.12, -0.14);
      limbs.legR.rotation.set(0.14, -0.12, 0.14);
      limbs.shinL.rotation.set(0.26, 0, 0);
      limbs.shinR.rotation.set(0.18, 0, 0);
      // 左手托握琴颈 + 右手上下扫弦
      limbs.armL.rotation.set(-0.78, 0.36, 0.24);
      limbs.forearmL.rotation.set(-0.88 + Math.sin(beat * 0.5) * 0.08, 0, 0.18);
      limbs.armR.rotation.set(-0.62 + strum * 0.16, -0.26, -0.12);
      limbs.forearmR.rotation.set(-0.98 + strum * 0.34, 0, -0.16);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap) {
          ap.guitar.visible = true;
          ap.guitar.rotation.z = -0.84 + groove * 0.05;
          ap.notes.visible = true;
          ap.noteMeshes.forEach((nm, idx) => {
            const ph = (t * 0.85 + idx * 0.33) % 1;
            nm.position.set(
              0.24 + Math.sin(t * 3.8 + idx * 2.1) * 0.16,
              0.68 + ph * 0.62,
              0.22 + Math.cos(t * 2.9 + idx) * 0.08
            );
            const sc = Math.sin(ph * Math.PI) * 1.15;
            nm.scale.setScalar(Math.max(0.01, sc));
            nm.rotation.set(t * 2.4 + idx, t * 3.1, 0);
          });
        }
      }
      break;
    }

    case 'dance': {
      // 💃 校园街舞 / 流行四拍律动舞（节拍弹跳 + 迪斯科指天 + 摆臂踢步循环编舞）
      const beat = t * 6.4;
      const bar = Math.floor((t * 0.8) % 2); // 两段编舞自动轮换
      const s1 = Math.sin(beat);
      const s2 = Math.sin(beat * 0.5);
      const hop = Math.abs(s1) * 0.11;
      limbs.bodyRoot.position.set(Math.sin(beat * 0.5) * 0.08, hop, 0);
      limbs.bodyRoot.rotation.set(0, s2 * 0.28, s2 * 0.11);
      limbs.upperBody.rotation.set(0.06 * Math.abs(s1), s1 * 0.24, -s2 * 0.12);
      limbs.headGroup.rotation.set(Math.sin(beat * 2) * 0.08, -s2 * 0.18, s1 * 0.16);
      // 律动踢踏步
      const stepL = Math.max(0, s1);
      const stepR = Math.max(0, -s1);
      limbs.legL.rotation.set(-0.55 * stepL + 0.12 * stepR, 0, -0.10 - 0.08 * stepL);
      limbs.legR.rotation.set(-0.55 * stepR + 0.12 * stepL, 0,  0.10 + 0.08 * stepR);
      limbs.shinL.rotation.set(0.85 * stepL + 0.10, 0, 0);
      limbs.shinR.rotation.set(0.85 * stepR + 0.10, 0, 0);
      if (bar === 0) {
        // 第 1 段：迪斯科交替高举指天 + 叉腰律动
        limbs.armL.rotation.set(-1.35 - s2 * 1.15, 0, -0.35 - Math.abs(s1) * 0.25);
        limbs.armR.rotation.set(-1.35 + s2 * 1.15, 0,  0.35 + Math.abs(s1) * 0.25);
        limbs.forearmL.rotation.set(-0.45 - Math.max(0, -s2) * 0.85, 0, 0);
        limbs.forearmR.rotation.set(-0.45 - Math.max(0,  s2) * 0.85, 0, 0);
      } else {
        // 第 2 段：双手节奏波浪侧摆
        limbs.armL.rotation.set(-1.55 + s1 * 0.45, 0, -0.58 + s2 * 0.35);
        limbs.armR.rotation.set(-1.55 - s1 * 0.45, 0,  0.58 + s2 * 0.35);
        limbs.forearmL.rotation.set(-0.75 + Math.cos(beat) * 0.45, 0, 0.25);
        limbs.forearmR.rotation.set(-0.75 - Math.cos(beat) * 0.45, 0, -0.25);
      }
      break;
    }

    case 'wave': {
      // 👋 热情招手打招呼
      const w = Math.sin(t * 11.5);
      limbs.bodyRoot.position.y = Math.abs(Math.sin(t * 3.8)) * 0.02;
      limbs.upperBody.rotation.set(-0.04, -0.10, -0.06);
      limbs.headGroup.rotation.set(-0.04, 0.08, -0.13 + w * 0.04);
      limbs.armR.rotation.set(-2.65, 0, 0.32 + w * 0.22);
      limbs.forearmR.rotation.set(-0.32, 0, w * 0.42);
      limbs.armL.rotation.set(0.08, 0, -0.14);
      limbs.forearmL.rotation.set(-0.24, 0, 0);
      break;
    }

    case 'clap': {
      // 👏 热烈鼓掌捧场
      const c = Math.abs(Math.sin(t * 9.0)); // 0 = 合掌瞬间，1 = 张开
      limbs.bodyRoot.position.y = (1 - c) * 0.028;
      limbs.upperBody.rotation.set(0.05, 0, Math.sin(t * 4.5) * 0.04);
      limbs.headGroup.rotation.set(0.06 + (1 - c) * 0.08, 0, Math.sin(t * 4.5) * 0.06);
      limbs.armL.rotation.set(-1.12, 0.42 - c * 0.24, 0.26 - c * 0.24);
      limbs.armR.rotation.set(-1.12, -0.42 + c * 0.24, -0.26 + c * 0.24);
      limbs.forearmL.rotation.set(-0.72, 0, 0.46 - c * 0.26);
      limbs.forearmR.rotation.set(-0.72, 0, -0.46 + c * 0.26);
      break;
    }

    case 'cheer': {
      // 🎉 举双臂跳跃欢呼
      const phase = t * 6.8;
      const s = Math.sin(phase);
      const jump = Math.max(0, s);
      const crouch = Math.max(0, -s);
      limbs.bodyRoot.position.y = jump * 0.22 - crouch * 0.06;
      limbs.upperBody.rotation.set(-0.08 * jump + 0.08 * crouch, 0, Math.sin(phase * 0.5) * 0.08);
      limbs.headGroup.rotation.set(-0.18 * jump, 0, Math.sin(phase * 0.5) * 0.08);
      limbs.armL.rotation.set(-2.72 + crouch * 0.55, 0, -0.34 - jump * 0.14);
      limbs.armR.rotation.set(-2.72 + crouch * 0.55, 0,  0.34 + jump * 0.14);
      limbs.forearmL.rotation.set(-0.22 - crouch * 0.35, 0, 0);
      limbs.forearmR.rotation.set(-0.22 - crouch * 0.35, 0, 0);
      limbs.legL.rotation.set(-0.32 * crouch - 0.18 * jump, 0, -0.08 * jump);
      limbs.legR.rotation.set(-0.32 * crouch - 0.18 * jump, 0,  0.08 * jump);
      limbs.shinL.rotation.set(0.62 * crouch + 0.38 * jump, 0, 0);
      limbs.shinR.rotation.set(0.62 * crouch + 0.38 * jump, 0, 0);
      break;
    }

    case 'bow': {
      // 🙇 礼貌谢幕深鞠躬（缓入 -> 停顿 -> 缓起）
      const dur = 2.6;
      const p = Math.max(0, Math.min(1, t / dur));
      let bend = 0;
      if (p < 0.28) bend = Math.sin((p / 0.28) * Math.PI * 0.5);
      else if (p < 0.70) bend = 1.0;
      else bend = Math.cos(((p - 0.70) / 0.30) * Math.PI * 0.5);
      limbs.upperBody.rotation.set(bend * 0.82, 0, 0);
      limbs.headGroup.rotation.set(bend * 0.24, 0, 0);
      limbs.armL.rotation.set(bend * 0.22, 0, -0.06);
      limbs.armR.rotation.set(bend * 0.22, 0,  0.06);
      limbs.forearmL.rotation.set(-bend * 0.20, 0, 0);
      limbs.forearmR.rotation.set(-bend * 0.20, 0, 0);
      break;
    }

    case 'pet_cat': {
      // 🤚 蹲下温柔摸猫/撸宠姿势（平滑下蹲 -> 身体前倾看猫 -> 右手伸出轻柔来回抚摸 -> 飘浮体素小爱心 -> 起身）
      const dur = 3.4;
      const p = Math.max(0, Math.min(1, t / dur));
      let c = 1;
      if (p < 0.12) c = Math.sin((p / 0.12) * Math.PI * 0.5);
      else if (p > 0.86) c = Math.cos(((p - 0.86) / 0.14) * Math.PI * 0.5);
      const stroke = Math.sin(t * 7.2);
      const stroke2 = Math.cos(t * 7.2);
      const isFeed = seatMode === 'feed';

      limbs.bodyRoot.position.set(0, -0.34 * c, 0.06 * c);
      // 半跪/蹲姿双腿自然弯折贴地
      limbs.legL.rotation.set(-1.18 * c, 0.14 * c, -0.08 * c);
      limbs.shinL.rotation.set(1.88 * c, 0, 0);
      limbs.legR.rotation.set(-0.98 * c, -0.14 * c, 0.08 * c);
      limbs.shinR.rotation.set(1.74 * c, 0, 0);
      // 上身温柔前倾、低头微笑看猫
      limbs.upperBody.rotation.set((0.48 + stroke2 * 0.03) * c, -0.06 * c, stroke * 0.03 * c);
      limbs.headGroup.rotation.set((0.30 + stroke2 * 0.04) * c, stroke * 0.06 * c, (0.14 + stroke * 0.05) * c);

      if (isFeed) {
        // 喂粮/喂水：双手轻捧向前递出小零食/水碗
        limbs.armL.rotation.set((-1.08 + stroke * 0.10) * c, 0.22 * c, 0.14 * c);
        limbs.forearmL.rotation.set((-0.56 - stroke * 0.08) * c, 0, 0.14 * c);
        limbs.armR.rotation.set((-1.08 - stroke * 0.10) * c, -0.22 * c, -0.14 * c);
        limbs.forearmR.rotation.set((-0.56 + stroke * 0.08) * c, 0, -0.14 * c);
      } else {
        // 摸猫/撸狗：左手轻撑膝盖，右手伸出朝前方宠物头顶/背部有节奏地来回轻抚！
        limbs.armL.rotation.set(-0.54 * c, 0.14 * c, -0.18 * c);
        limbs.forearmL.rotation.set(-0.68 * c, 0, 0.12 * c);
        limbs.armR.rotation.set((-1.18 + stroke * 0.22) * c, -0.16 * c, (-0.10 + stroke2 * 0.07) * c);
        limbs.forearmR.rotation.set((-0.44 - stroke * 0.26) * c, 0, -0.08 * c);
      }

      if (!isSil && c > 0.4) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.petHearts) {
          ap.petHearts.visible = true;
          ap.heartMeshes.forEach((hm, idx) => {
            const ph = (t * 0.85 + idx * 0.33) % 1;
            hm.position.set(
              0.08 + Math.sin(t * 3.2 + idx * 2.1) * 0.18,
              0.24 + ph * 0.64,
              0.46 + Math.cos(t * 2.5 + idx) * 0.10
            );
            const sc = Math.sin(ph * Math.PI) * c * (1.32 + (idx === 0 ? 0.25 : 0));
            hm.scale.setScalar(Math.max(0.01, sc));
            hm.rotation.set(0, t * 1.8 + idx, Math.sin(t * 4 + idx) * 0.18);
          });
        }
      }
      break;
    }

    case 'sleep': {
      // 😴 草坪/室内悠闲躺平（仰躺贴地零穿透 + 双手枕脑后 + 翘起一侧膝盖 + 呼吸与 Zzz 粒子）
      const breath = Math.sin(t * 1.8) * 0.015;
      limbs.bodyRoot.position.set(0, 0.185 + breath * 0.4, 0.44);
      limbs.bodyRoot.rotation.set(-Math.PI * 0.5, 0, 0);
      limbs.upperBody.rotation.set(breath, 0, 0);
      limbs.headGroup.rotation.set(0.14, Math.sin(t * 0.7) * 0.08, 0.12);
      limbs.armL.rotation.set(-2.55, 0, -0.46);
      limbs.armR.rotation.set(-2.55, 0,  0.46);
      limbs.forearmL.rotation.set(-1.12, 0, 0.28);
      limbs.forearmR.rotation.set(-1.12, 0, -0.28);
      limbs.legL.rotation.set(0.04, 0.08, -0.08);
      limbs.shinL.rotation.set(0.06, 0, 0);
      limbs.legR.rotation.set(-0.82, -0.08, 0.06);
      limbs.shinR.rotation.set(1.54, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap) {
          ap.sleepFx.visible = true;
          ap.zzzMeshes.forEach((zm, idx) => {
            const ph = (t * 0.45 + idx * 0.5) % 1;
            // 在仰躺后的 upperBody 局部空间中，+Z 朝向天空！
            zm.position.set(0.18 + ph * 0.22, 0.72 + Math.sin(t * 2 + idx) * 0.06, 0.24 + ph * 0.55);
            const sc = Math.sin(ph * Math.PI) * (0.75 + idx * 0.35);
            zm.scale.setScalar(Math.max(0.01, sc));
            zm.rotation.set(0, 0, t * 0.8 + idx);
          });
        }
      }
      break;
    }

    case 'smoke': {
      // 🚬 10 秒不可打断吸烟动作（间歇抬手抽一口 + 吐烟圈上升粒子）
      const puffCycle = (t * 0.42) % 1;
      const inhale = puffCycle < 0.35
        ? Math.sin((puffCycle / 0.35) * Math.PI)
        : 0;
      limbs.bodyRoot.position.set(0, Math.sin(t * 2.0) * 0.012, 0);
      limbs.upperBody.rotation.set(-0.06 - inhale * 0.05, -0.08, 0.04);
      limbs.headGroup.rotation.set(-0.08 * inhale, 0.08, 0.04);
      limbs.armL.rotation.set(0.14, 0, -0.18);
      limbs.forearmL.rotation.set(-0.36, 0, 0.14);
      limbs.armR.rotation.set(-0.85 - inhale * 0.62, -0.22 - inhale * 0.18, 0.14 - inhale * 0.10);
      limbs.forearmR.rotation.set(-0.85 - inhale * 0.55, 0, -0.18);
      limbs.legL.rotation.set(-0.06, 0.06, -0.05);
      limbs.legR.rotation.set(0.08, -0.06, 0.05);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.smokeFx) {
          ap.smokeFx.visible = true;
          ap.cig.visible = true;
          let emberX = 0.12, emberY = 0.56, emberZ = 0.34;
          if (limbs.handSlotR && ap.cig.parent === limbs.handSlotR) {
            // 滤嘴精准夹在指尖端面，垂手伸出时烟身向前上方自然伸出指外、抬手抽烟时顺势送至嘴边且燃头朝前
            ap.cig.position.set(-0.012, -0.042, 0.012);
            ap.cig.rotation.set(1.28 + inhale * 1.66, 0.24 - inhale * 0.32, 0);
            limbs.armR.updateMatrix();
            limbs.forearmR.updateMatrix();
            limbs.handSlotR.updateMatrix();
            ap.cig.updateMatrix();
            const ep = (ap._emberPos || (ap._emberPos = new THREE.Vector3())).set(0, 0, 0.165)
              .applyMatrix4(ap.cig.matrix)
              .applyMatrix4(limbs.handSlotR.matrix)
              .applyMatrix4(limbs.forearmR.matrix)
              .applyMatrix4(limbs.armR.matrix);
            emberX = ep.x; emberY = ep.y; emberZ = ep.z;
          } else {
            ap.cig.position.set(0.14 - inhale * 0.11, 0.44 + inhale * 0.24, 0.25 + inhale * 0.04);
            ap.cig.rotation.set(-0.18 + inhale * 0.22, -0.25, 0);
          }
          ap.smokePuffs.forEach((pf, idx) => {
            const ph = (t * 0.55 + idx * 0.25) % 1;
            pf.position.set(
              emberX + Math.sin(t * 2.4 + idx * 1.7) * 0.055 + ph * 0.09,
              emberY + 0.03 + ph * 0.68,
              emberZ + ph * 0.11
            );
            const sc = (0.42 + ph * 1.05) * Math.sin(ph * Math.PI);
            pf.scale.setScalar(Math.max(0.01, sc));
            pf.rotation.set(t * 0.9 + idx, t * 1.2, 0);
          });
        }
      }
      break;
    }

    case 'fly': {
      // 🪽 金名起飞悬浮 / 滑翔姿态（前倾滑翔 + 双臂舒展 + 金色气流光环）
      const bob = Math.sin(t * 3.8) * 0.07;
      const bank = Math.sin(t * 2.1) * 0.05;
      limbs.bodyRoot.position.set(0, 0.16 + bob, 0);
      limbs.bodyRoot.rotation.set(0.28, 0, bank);
      limbs.upperBody.rotation.set(0.16, 0, 0);
      limbs.headGroup.rotation.set(-0.34, 0, -bank * 0.6);
      limbs.armL.rotation.set(-0.42, 0, -0.68 + Math.sin(t * 4.5) * 0.08);
      limbs.armR.rotation.set(-0.42, 0,  0.68 - Math.sin(t * 4.5) * 0.08);
      limbs.forearmL.rotation.set(-0.22, 0, 0);
      limbs.forearmR.rotation.set(-0.22, 0, 0);
      limbs.legL.rotation.set(0.22 + Math.sin(t * 3.4) * 0.08, 0, -0.06);
      limbs.legR.rotation.set(0.32 - Math.sin(t * 3.4) * 0.08, 0,  0.06);
      limbs.shinL.rotation.set(0.26, 0, 0);
      limbs.shinR.rotation.set(0.42, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.flyFx) {
          ap.flyFx.visible = true;
          const A = getActionPropAssets();
          if (A.flyRainbowTex) A.flyRainbowTex.offset.x = (t * 0.55) % 1;
          if (A.flyRainbowAuraTex) A.flyRainbowAuraTex.offset.x = (1 - (t * 0.38) % 1);
          ap.flyRing.rotation.set(Math.PI * 0.5 + Math.sin(t * 2.2) * 0.14, Math.cos(t * 1.9) * 0.10, t * 2.1);
          ap.flyRing.scale.setScalar(0.96 + Math.sin(t * 4.4) * 0.06);
          if (ap.flyAura) {
            ap.flyAura.rotation.set(Math.PI * 0.5 - Math.sin(t * 2.0) * 0.16, -Math.cos(t * 1.7) * 0.12, -t * 1.45);
            ap.flyAura.scale.setScalar(1.0 + Math.cos(t * 3.8) * 0.09);
          }
          ap.flySparks.forEach((sp, idx) => {
            const ang = t * 2.9 + idx * ((Math.PI * 2) / 7);
            const r = 0.42 + Math.sin(t * 3.4 + idx * 1.3) * 0.06;
            sp.position.set(
              Math.cos(ang) * r,
              Math.sin(t * 3.6 + idx * 0.9) * 0.11,
              Math.sin(ang) * r
            );
            sp.rotation.set(t * 2.5 + idx, t * 3.1, 0);
            sp.scale.setScalar(0.65 + Math.sin(t * 5.8 + idx * 1.1) * 0.35);
          });
        }
      }
      break;
    }

    case 'faint': {
      // 💫 高空坠落超 2 层昏倒 5 秒（平躺僵直 + 头顶高速旋转 3 枚眩晕金星）
      const wob = Math.sin(t * 7.5) * 0.09;
      limbs.bodyRoot.position.set(0, 0.18, 0.44);
      limbs.bodyRoot.rotation.set(-Math.PI * 0.5, 0, 0.06);
      limbs.upperBody.rotation.set(0, 0, wob * 0.3);
      limbs.headGroup.rotation.set(0.18, wob, wob * 1.4);
      limbs.armL.rotation.set(-0.35, 0, -0.95);
      limbs.armR.rotation.set(-0.45, 0,  0.98);
      limbs.forearmL.rotation.set(-0.28, 0, -0.16);
      limbs.forearmR.rotation.set(-0.24, 0,  0.18);
      limbs.legL.rotation.set(0.08, 0.14, -0.16);
      limbs.legR.rotation.set(-0.06, -0.14, 0.18);
      limbs.shinL.rotation.set(0.22, 0, 0);
      limbs.shinR.rotation.set(0.18, 0, 0);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.dizzyFx) {
          ap.dizzyFx.visible = true;
          ap.dizzyStars.forEach((st, idx) => {
            const ang = t * 5.8 + idx * (Math.PI * 2 / 3);
            // 仰躺后 upperBody 局部空间中 +Z 指向正上方天空，+Y 指向头顶前方
            st.position.set(Math.cos(ang) * 0.26, 0.86 + Math.sin(ang) * 0.10, 0.38 + Math.sin(t * 4 + idx) * 0.04);
            st.rotation.set(t * 5, t * 7, 0);
          });
        }
      }
      break;
    }

    case 'pound': {
      // 👊 经典「我恨！」+「跪地痛哭流泪成河」orz 捶地表情包（搞笑节奏：慢蓄力高举停顿半拍 → 啪！极速猛砸 → 震颤余波）
      const cyc = (t * 1.32) % 1; // 约 0.76s 一下，蓄力-顿挫-猛砸-哆嗦极具喜剧节奏感
      let lift = 0;
      let slamImpact = 0;
      if (cyc < 0.44) {
        // 缓慢憋劲高高抬起右拳
        lift = Math.sin((cyc / 0.44) * Math.PI * 0.5);
      } else if (cyc < 0.54) {
        // 最高点刻意悬停 0.08s 憋大招（喜剧顿挫停顿！）
        lift = 1.0 + Math.sin(((cyc - 0.44) / 0.10) * Math.PI) * 0.08;
      } else if (cyc < 0.63) {
        // 啪！极速猛砸地板
        const k = (cyc - 0.54) / 0.09;
        lift = Math.max(0, 1 - k * k * k);
        if (k > 0.65) slamImpact = (k - 0.65) / 0.35;
      } else {
        // 砸地定格 + 痛哭抽搐余波
        const k = (cyc - 0.63) / 0.37;
        slamImpact = Math.pow(Math.max(0, 1 - k), 1.45);
      }
      const tremble = Math.sin(t * 28) * slamImpact;
      const sobBob = Math.sin(t * 5.0) * 0.028;

      // 双腿大幅向前蜷缩跪地（大腿前倾收进腹下、小腿紧折贴平地面，臀部下沉贴近脚跟，经典蜷缩 orz 跪姿）
      const rootY = -0.355 - slamImpact * 0.026;
      limbs.bodyRoot.position.set(0, rootY, -0.14);
      limbs.bodyRoot.rotation.set(0, 0, tremble * 0.04);
      limbs.legL.rotation.set(-0.66, 0.10, -0.08);
      limbs.legR.rotation.set(-0.66, -0.10, 0.08);
      limbs.shinL.rotation.set(2.24, 0, 0);
      limbs.shinR.rotation.set(2.24, 0, 0);

      // 上身前伏跪趴，捶地瞬间狠狠震颤下压
      limbs.upperBody.rotation.set(1.18 + slamImpact * 0.11 + sobBob, -0.06 + lift * 0.10, tremble * 0.055);
      // 头部前俯咬牙痛哭并随捶地剧烈抖动（脸斜朝前下方，观众视角一眼看清满脸泪水）
      limbs.headGroup.rotation.set(-0.46 + slamImpact * 0.16 + sobBob * 1.4, Math.sin(t * 9.0) * 0.14, tremble * 0.09);

      // 左臂垂直撑死在地面上支撑全身（严格还原表情包左掌撑地）
      limbs.armL.rotation.set(-1.20 - slamImpact * 0.06, 0.08, -0.16);
      limbs.forearmL.rotation.set(-0.08, 0, 0.06);

      // 右臂蓄力高举曲肘 → 猛烈垂直砸击地面！
      limbs.armR.rotation.set(-1.18 - lift * 0.92 - slamImpact * 0.08, -0.14 - lift * 0.12, 0.14 + lift * 0.18);
      limbs.forearmR.rotation.set(-0.10 - lift * 1.18, 0, -0.06);

      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.poundGroundFx) {
          ap.poundGroundFx.visible = true;
          const floorY = -rootY + 0.014;
          const fistX = -0.22; // 角色右臂在局部 -X 侧（右拳砸地落点）
          const fistZ = 0.44;

          // 精确通过骨骼局部矩阵算出左右眼下眼睑在 bodyRoot 空间中的毫米级实时坐标（随低头与剧烈摇头自动贴紧双眼）
          limbs.headGroup.updateMatrix();
          limbs.upperBody.updateMatrix();
          const eyeL = (ap._eyeL || (ap._eyeL = new THREE.Vector3())).set(1.38 * U, 1.92 * U, 3.04 * U)
            .applyMatrix4(limbs.headGroup.matrix)
            .applyMatrix4(limbs.upperBody.matrix);
          const eyeR = (ap._eyeR || (ap._eyeR = new THREE.Vector3())).set(-1.38 * U, 1.92 * U, 3.04 * U)
            .applyMatrix4(limbs.headGroup.matrix)
            .applyMatrix4(limbs.upperBody.matrix);
          const pudX = (eyeL.x + eyeR.x) * 0.5;
          const pudZ = (eyeL.z + eyeR.z) * 0.5 + 0.04;

          // 2) 眼泪正下方地面蓝汪汪泪水洼（还原图 2 哭成水洼）
          if (ap.poundPuddle) {
            const pPulse = 0.92 + Math.sin(t * 5.2) * 0.08 + slamImpact * 0.10;
            ap.poundPuddle.position.set(pudX, floorY, pudZ);
            ap.poundPuddle.scale.set(pPulse, 1, pPulse * 0.95);
          }

          // 3) 直接从左右眼眶涌出、直泻而下汇入泪水洼的双股瀑布泪流（每只眼 3 节衔接滚动下坠）
          if (ap.poundTearCols) {
            ap.poundTearCols.forEach((tc, idx) => {
              const eye = idx < 3 ? eyeL : eyeR;
              const seg = idx % 3;
              const ph = (t * 2.8 + seg / 3) % 1;
              const dropSpan = Math.max(0.14, eye.y - floorY - 0.04);
              tc.position.set(
                eye.x + Math.sin(t * 14 + idx) * 0.008 * ph,
                eye.y - 0.045 - ph * dropSpan,
                eye.z + 0.015 + ph * 0.04
              );
              tc.scale.set(0.85, 0.78 + Math.sin(ph * Math.PI) * 0.45, 0.85);
            });
          }

          // 4) 砸地飞溅尘土块与水洼溅起泪花水珠
          ap.poundDusts.forEach((dm, idx) => {
            const ph = (cyc >= 0.58) ? Math.min(1, (cyc - 0.58) / 0.36) : 0;
            const ang = (idx / 4) * Math.PI * 2 + 0.6;
            dm.position.set(
              fistX + Math.cos(ang) * (0.08 + ph * 0.24),
              floorY + 0.03 + Math.sin(ph * Math.PI) * 0.14,
              fistZ + Math.sin(ang) * (0.08 + ph * 0.22)
            );
            const ds = ph > 0.01 && ph < 0.98 ? Math.sin(ph * Math.PI) * 0.85 : 0.001;
            dm.scale.setScalar(ds);
            dm.rotation.set(t * 5 + idx, t * 6, 0);
          });
          ap.poundTears.forEach((tm, idx) => {
            const ph = (t * 2.4 + idx * 0.5) % 1;
            const eye = idx === 0 ? eyeL : eyeR;
            const side = idx === 0 ? 1 : -1;
            tm.position.set(
              eye.x + side * (0.04 + ph * 0.16),
              floorY + 0.03 + Math.sin(ph * Math.PI) * 0.16,
              pudZ + (idx === 0 ? 0.04 : -0.04) + ph * 0.07
            );
            tm.scale.setScalar(Math.max(0.01, Math.sin(ph * Math.PI) * 0.58));
          });
        }
      }
      break;
    }

    case 'redcard': {
      // 🟥 执法抓捕：裁判抽牌高举亮红牌动画（0~0.24s 掏牌上冲 -> 0.24~1.24s 高举红牌 + 左手指认违纪者 -> 1.24~1.5s 收手）
      const dur = 1.5;
      const p = Math.min(1, Math.max(0, t / dur));
      let raise = 1;
      if (p < 0.16) {
        const k = p / 0.16;
        raise = k * k * (3 - 2 * k);
      } else if (p > 0.82) {
        const k = (1 - p) / 0.18;
        raise = k * k * (3 - 2 * k);
      }
      const punch = (p >= 0.14 && p <= 0.36) ? Math.sin(((p - 0.14) / 0.22) * Math.PI) : 0;
      const holdWave = (p > 0.20 && p < 0.82) ? Math.sin(t * 14) * 0.04 : 0;

      limbs.bodyRoot.position.set(0, punch * 0.045, 0);
      limbs.upperBody.rotation.set(-0.08 * raise, -0.18 * raise, 0.06 * raise);
      limbs.headGroup.rotation.set(-0.06 * raise, 0.14 * raise, 0);
      // 右手笔直高举过头亮出鲜红裁判红牌！
      limbs.armR.rotation.set(-2.90 * raise - punch * 0.12, -0.10 * raise, 0.18 * raise + holdWave);
      limbs.forearmR.rotation.set(-0.10 * raise, 0, 0);
      // 左手向前干脆指认违纪者
      limbs.armL.rotation.set(-1.32 * raise, 0.14 * raise, -0.10 * raise);
      limbs.forearmL.rotation.set(-0.12 * raise, 0, 0);
      // 双腿微跨裁判定格站姿
      limbs.legL.rotation.set(-0.10 * raise, 0.08 * raise, -0.07 * raise);
      limbs.legR.rotation.set(0.10 * raise, -0.08 * raise, 0.07 * raise);

      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.refRedCard) {
          ap.refRedCard.visible = raise > 0.05;
          if (limbs.handSlotR && ap.refRedCard.parent === limbs.handSlotR) {
            // 举手时 handSlotR 的局部 -Y 指向天空，卡片沿 -Y 高高擎出拳头上方、正反双面朝向观众
            ap.refRedCard.position.set(0, -0.18, 0.015);
            ap.refRedCard.rotation.set(0, 0.12, Math.PI);
          } else {
            ap.refRedCard.position.set(0.24, 0.96, 0.16);
            ap.refRedCard.rotation.set(0, 0, 0);
          }
          const cardScale = raise * (1.06 + punch * 0.22);
          ap.refRedCard.scale.setScalar(Math.max(0.01, cardScale));
        }
      }
      break;
    }

    case 'snowman': {
      // ⛄ 冬季限定：蹲身搓雪球 + 抬起叠放拍实 + 完工开心欢呼跳一下（2.5s）
      if (t < 1.95) {
        const pat = Math.sin(t * 11.5);
        const lift = t > 0.72 && t < 1.38 ? Math.sin(((t - 0.72) / 0.66) * Math.PI) : 0;
        const crouch = 1 - lift * 0.45;
        limbs.bodyRoot.position.set(0, -0.24 * crouch + lift * 0.06, 0.04);
        limbs.upperBody.rotation.set(0.38 * crouch - lift * 0.14, pat * 0.06, 0);
        limbs.headGroup.rotation.set(0.20 * crouch, pat * 0.08, 0);
        limbs.legL.rotation.set(-0.76 * crouch, 0.08, -0.08);
        limbs.legR.rotation.set(-0.76 * crouch, -0.08, 0.08);
        limbs.shinL.rotation.set(1.42 * crouch, 0, 0);
        limbs.shinR.rotation.set(1.42 * crouch, 0, 0);
        limbs.armL.rotation.set(-0.88 - lift * 0.55 + pat * 0.14, 0.24, -0.18 + pat * 0.10);
        limbs.armR.rotation.set(-0.88 - lift * 0.55 - pat * 0.14, -0.24, 0.18 - pat * 0.10);
        limbs.forearmL.rotation.set(-0.72 + pat * 0.12, 0, 0.18);
        limbs.forearmR.rotation.set(-0.72 - pat * 0.12, 0, -0.18);
      } else {
        const hopP = Math.min(1, (t - 1.95) / 0.55);
        const hop = Math.sin(hopP * Math.PI);
        limbs.bodyRoot.position.set(0, hop * 0.20, 0);
        limbs.upperBody.rotation.set(-0.08 * hop, 0, 0);
        limbs.headGroup.rotation.set(-0.10 * hop, 0, 0);
        limbs.armL.rotation.set(-2.55 * hop, 0, -0.35 * hop);
        limbs.armR.rotation.set(-2.55 * hop, 0, 0.35 * hop);
        limbs.forearmL.rotation.set(-0.22 * hop, 0, 0);
        limbs.forearmR.rotation.set(-0.22 * hop, 0, 0);
        limbs.legL.rotation.set(0.18 * hop, 0, -0.06);
        limbs.legR.rotation.set(0.18 * hop, 0, 0.06);
      }
      break;
    }

    case 'snowthrow': {
      // ❄️ 冬季限定：后拉蓄力（手里握雪球）→ 干脆甩臂投掷 → 顺势随挥（0.72s）
      const dur = 0.72;
      const p = Math.min(1, Math.max(0, t / dur));
      let wind = 0;
      let whip = 0;
      if (p < 0.26) {
        wind = p / 0.26;
      } else if (p < 0.56) {
        whip = (p - 0.26) / 0.30;
        wind = 1 - whip;
      } else {
        whip = Math.max(0, 1 - (p - 0.56) / 0.44);
      }
      limbs.bodyRoot.position.set(0, whip * 0.04, whip * 0.06 - wind * 0.04);
      limbs.upperBody.rotation.set(-0.14 * wind + 0.22 * whip, -0.44 * wind + 0.38 * whip, 0);
      limbs.headGroup.rotation.set(0, 0.32 * wind - 0.26 * whip, 0);
      limbs.armR.rotation.set(-2.55 * wind - 1.25 * whip, -0.15 * wind, 0.38 * wind + 0.12 * whip);
      limbs.forearmR.rotation.set(-1.10 * wind - 0.16 * whip, 0, 0);
      limbs.armL.rotation.set(-0.75 * wind + 0.35 * whip, 0.18 * wind, -0.25);
      limbs.forearmL.rotation.set(-0.48, 0, 0);
      limbs.legL.rotation.set(-0.16 * whip + 0.10 * wind, 0, -0.06);
      limbs.legR.rotation.set(0.18 * whip - 0.12 * wind, 0, 0.06);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handSnowball) {
          ap.handSnowball.visible = p < 0.27;
          if (limbs.handSlotR && ap.handSnowball.parent === limbs.handSlotR) {
            ap.handSnowball.position.set(0, -0.055, 0.025);
          } else {
            ap.handSnowball.position.set(0.24, 0.65, 0.12);
          }
        }
      }
      break;
    }

    case 'snowcraft': {
      // ❄️ 冬季限定：蹲下双手搓团一个圆雪球（1.05s）
      const dur = 1.05;
      const p = Math.min(1, Math.max(0, t / dur));
      const crouch = p < 0.76 ? Math.sin(Math.min(1, p / 0.22) * Math.PI * 0.5) : Math.max(0, (1 - p) / 0.24);
      const rub = Math.sin(t * 16.0);
      limbs.bodyRoot.position.set(0, -0.25 * crouch, 0.04 * crouch);
      limbs.upperBody.rotation.set(0.42 * crouch, 0, 0);
      limbs.headGroup.rotation.set(0.24 * crouch, 0, 0);
      limbs.legL.rotation.set(-0.78 * crouch, 0.08, -0.08);
      limbs.legR.rotation.set(-0.78 * crouch, -0.08, 0.08);
      limbs.shinL.rotation.set(1.44 * crouch, 0, 0);
      limbs.shinR.rotation.set(1.44 * crouch, 0, 0);
      limbs.armL.rotation.set(-0.98 * crouch + rub * 0.14, 0.28, -0.16);
      limbs.armR.rotation.set(-0.98 * crouch - rub * 0.14, -0.28, 0.16);
      limbs.forearmL.rotation.set(-0.82 * crouch - rub * 0.10, 0, 0.26);
      limbs.forearmR.rotation.set(-0.82 * crouch + rub * 0.10, 0, -0.26);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handSnowball) {
          ap.handSnowball.visible = p > 0.22;
          const sc = Math.min(1.0, Math.max(0.25, (p - 0.22) / 0.52));
          ap.handSnowball.scale.setScalar(sc);
          if (limbs.handSlotR && ap.handSnowball.parent === limbs.handSlotR) {
            ap.handSnowball.position.set(-0.04, -0.06, 0.03);
          } else {
            ap.handSnowball.position.set(0.06, 0.36, 0.28);
          }
        }
      }
      break;
    }

    case 'snowshovel': {
      // 冬季限定：手持雪铲两段干脆铲雪动作（弯腰前插 → 蓄力铲起 → 甩向侧方扬雪，1.45s）
      const cyc = (t % 0.72) / 0.72;
      const dig = cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI * 0.5) : Math.max(0, 1 - (cyc - 0.42) / 0.25);
      const toss = cyc >= 0.42 ? Math.sin(Math.min(1, (cyc - 0.42) / 0.52) * Math.PI) : 0;
      limbs.bodyRoot.position.set(0, -0.14 * dig + 0.03 * toss, 0.06 * dig - 0.04 * toss);
      limbs.bodyRoot.rotation.set(0, -0.18 * dig + 0.42 * toss, 0);
      limbs.upperBody.rotation.set(0.46 * dig - 0.14 * toss, -0.22 * dig + 0.36 * toss, 0.08 * toss);
      limbs.headGroup.rotation.set(0.18 * dig - 0.06 * toss, 0.12 * dig - 0.20 * toss, 0);
      limbs.legL.rotation.set(-0.42 * dig - 0.12, 0.12, -0.10);
      limbs.legR.rotation.set(0.18 * dig - 0.08, -0.12, 0.10);
      limbs.shinL.rotation.set(0.72 * dig + 0.18, 0, 0);
      limbs.shinR.rotation.set(0.32 * dig + 0.12, 0, 0);
      limbs.armR.rotation.set(-0.78 * dig - 1.32 * toss, -0.16, 0.22 + 0.26 * toss);
      limbs.forearmR.rotation.set(-0.56 * dig - 0.32 * toss, 0, 0);
      limbs.armL.rotation.set(-0.96 * dig - 1.05 * toss, 0.34, -0.14 + 0.22 * toss);
      limbs.forearmL.rotation.set(-0.66 * dig - 0.48 * toss, 0, 0.16);
      if (!isSil) {
        const ap = ensureActionProps(limbs);
        if (ap && ap.handShovel) {
          ap.handShovel.visible = true;
          if (limbs.handSlotR && ap.handShovel.parent === limbs.handSlotR) {
            ap.handShovel.position.set(0, -0.02, 0.04);
            ap.handShovel.rotation.set(0.35 + dig * 0.45 - toss * 0.65, 0.15, -0.18);
          } else {
            ap.handShovel.position.set(0.24, 0.52, 0.25);
          }
        }
      }
      break;
    }

    case 'brushsnow': {
      // 上自行车/电动车/摩托车前轻快拍掉车座积雪（前倾 + 右手来回拍扫 3 下 + 左手轻扶车把，0.78s）
      const sweep = Math.sin(t * Math.PI * 6.5);
      const pat = Math.abs(Math.sin(t * Math.PI * 6.5));
      limbs.bodyRoot.position.set(0, -0.06, 0.04);
      limbs.upperBody.rotation.set(0.28 + pat * 0.05, -0.10 + sweep * 0.14, sweep * 0.05);
      limbs.headGroup.rotation.set(0.20, sweep * 0.10, 0);
      limbs.legL.rotation.set(-0.14, 0.06, -0.06);
      limbs.legR.rotation.set(0.10, -0.06, 0.06);
      limbs.shinL.rotation.set(0.20, 0, 0);
      limbs.shinR.rotation.set(0.16, 0, 0);
      // 左手前伸轻扶车把
      limbs.armL.rotation.set(-0.78, 0.16, -0.14);
      limbs.forearmL.rotation.set(-0.32, 0, 0.08);
      // 右手在车座高度快速左右拍扫掉雪
      limbs.armR.rotation.set(-0.98 + pat * 0.18, -0.22 + sweep * 0.42, 0.18 + sweep * 0.28);
      limbs.forearmR.rotation.set(-0.48 - pat * 0.24, sweep * 0.26, -0.12);
      break;
    }

    case 'skate': {
      // 远端联机玩家在结冰湖面滑冰时的平滑滑行姿态 + 冰刀显示
      applyIceSkatePose(limbs, t * 4.2, 5.2, Math.sin(t * 1.4) * 0.12, false, Math.sin(t * 0.7) > 0.35, isSil);
      break;
    }

    default:
      break;
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const fl = Math.sin(t * 4.2) * 0.16;
    limbs.bandTailL.rotation.set(-0.20 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.32 - fl,  0.22, 0);
  }
}

const _RIDE_HIP_BASE = 11.6 * 0.055 * 0.94;     // 0.600m（bodyRoot 基准下的髋关节高度）
const _RIDE_SHOULDER_DY = 9.2 * 0.055 * 0.94;   // 0.476m（髋关节到肩关节距离）
const _RIDE_LEG_L1 = 5.8 * 0.055 * 0.94;        // 0.300m（大腿长）
const _RIDE_LEG_L2 = 5.7 * 0.055 * 0.94;        // 0.295m（小腿至鞋底长）
const _RIDE_ARM_L1 = 4.0 * 0.055 * 0.94;        // 0.207m（上臂长）
const _RIDE_ARM_L2 = 4.25 * 0.055 * 0.94;       // 0.220m（前臂至掌心长）

function solve2BoneYZ(dy, dz, l1, l2, bendSign) {
  const dist = THREE.MathUtils.clamp(Math.hypot(dz, dy), 0.08, l1 + l2 - 0.012);
  const rayX = -Math.atan2(dz, -dy);
  const cosH = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const halfH = Math.acos(cosH);
  const cosK = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const flex = Math.PI - Math.acos(cosK);
  return {
    rx1: rayX + bendSign * halfH,
    rx2: -bendSign * flex,
  };
}

/**
 * 为骑行状态的小人应用自行车（踩踏+前倾握把）或电动车（坐垫平踩脚踏+微仰迎风）联动姿态
 */
export function applyRidePose(limbs, isScooter = false, crankPhase = 0, speedRatio = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);

  const steerLean = Number.isFinite(opts?.steerLean) ? opts.steerLean : 0;
  const spd = THREE.MathUtils.clamp(speedRatio, 0, 1);
  const ph = Number.isFinite(crankPhase) ? crankPhase : 0;

  if (isScooter) {
    const bodyY = 0.14;
    const bodyZ = -0.14;
    const torsoLean = 0.17 + spd * 0.06;
    limbs.bodyRoot.position.set(0, bodyY, bodyZ);
    limbs.upperBody.rotation.set(torsoLean, -steerLean * 0.14, 0);
    limbs.headGroup.rotation.set(-torsoLean * 0.72, -steerLean * 0.45, -steerLean * 0.12);

    const hipY = bodyY + _RIDE_HIP_BASE;
    const footY = 0.305;
    const legL = solve2BoneYZ(footY - hipY, 0.065 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    const legR = solve2BoneYZ(footY - hipY, 0.095 - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    limbs.legL.rotation.set(legL.rx1, 0.06, -0.05);
    limbs.shinL.rotation.set(legL.rx2, 0, 0);
    limbs.legR.rotation.set(legR.rx1, -0.06, 0.05);
    limbs.shinR.rotation.set(legR.rx2, 0, 0);

    const shY = hipY + _RIDE_SHOULDER_DY * Math.cos(torsoLean);
    const shZ = bodyZ + _RIDE_SHOULDER_DY * Math.sin(torsoLean);
    const arm = solve2BoneYZ(0.950 - shY, 0.275 - shZ, _RIDE_ARM_L1, _RIDE_ARM_L2, 1);
    limbs.armL.rotation.set(arm.rx1, 0, 0.03);
    limbs.forearmL.rotation.set(arm.rx2, 0, 0);
    limbs.armR.rotation.set(arm.rx1, 0, -0.03);
    limbs.forearmR.rotation.set(arm.rx2, 0, 0);
  } else {
    const bob = spd > 0.08 ? Math.sin(ph * 2) * 0.008 * spd : 0;
    const bodyY = 0.21 + bob;
    const bodyZ = -0.175;
    const torsoLean = 0.33 + spd * 0.07;
    limbs.bodyRoot.position.set(0, bodyY, bodyZ);
    limbs.upperBody.rotation.set(torsoLean, -steerLean * 0.16, 0);
    limbs.headGroup.rotation.set(-torsoLean * 0.68, -steerLean * 0.45, -steerLean * 0.14);

    // 右脚踏初值相对五通(0, 0.290, -0.075)为 dy0=-0.075, dz0=+0.090；随 crank.rotation.x = ph 绕 +X 旋转
    const bbY = 0.290;
    const bbZ = -0.075;
    const dy0 = -0.075;
    const dz0 = 0.090;
    const sinP = Math.sin(ph);
    const cosP = Math.cos(ph);
    const rPedalY = bbY + (dy0 * cosP - dz0 * sinP) + 0.020;
    const rPedalZ = bbZ + (dy0 * sinP + dz0 * cosP);
    const lPedalY = bbY + (-dy0 * cosP + dz0 * sinP) + 0.020;
    const lPedalZ = bbZ + (-dy0 * sinP - dz0 * cosP);

    const hipY = bodyY + _RIDE_HIP_BASE;
    const legL = solve2BoneYZ(lPedalY - hipY, lPedalZ - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    const legR = solve2BoneYZ(rPedalY - hipY, rPedalZ - bodyZ, _RIDE_LEG_L1, _RIDE_LEG_L2, -1);
    limbs.legL.rotation.set(legL.rx1, 0.03, -0.03);
    limbs.shinL.rotation.set(legL.rx2, 0, 0);
    limbs.legR.rotation.set(legR.rx1, -0.03, 0.03);
    limbs.shinR.rotation.set(legR.rx2, 0, 0);

    const shY = hipY + _RIDE_SHOULDER_DY * Math.cos(torsoLean);
    const shZ = bodyZ + _RIDE_SHOULDER_DY * Math.sin(torsoLean);
    const arm = solve2BoneYZ(1.000 - shY, 0.300 - shZ, _RIDE_ARM_L1, _RIDE_ARM_L2, 1);
    limbs.armL.rotation.set(arm.rx1, 0, 0.02);
    limbs.forearmL.rotation.set(arm.rx2, 0, 0);
    limbs.armR.rotation.set(arm.rx1, 0, -0.02);
    limbs.forearmR.rotation.set(arm.rx2, 0, 0);
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const tNow = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
    const wind = 0.25 + spd * 0.85;
    const fl = Math.sin(tNow * (5 + spd * 8)) * (0.10 + spd * 0.14);
    limbs.bandTailL.rotation.set(-0.20 - wind * 0.28 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.28 - wind * 0.32 - fl, 0.22, 0);
  }
}

/**
 * 为自行车后货架 / 电动车后座乘客应用可见乘车姿态（自然端坐 + 轻扶前座 + 迎风飘带）
 */
export function applyPillionPose(limbs, isScooter = false, speedRatio = 0, opts = null) {
  if (!limbs) return;
  resetNeutralPose(limbs);

  const steerLean = Number.isFinite(opts?.steerLean) ? opts.steerLean : 0;
  const spd = THREE.MathUtils.clamp(speedRatio, 0, 1);
  const tNow = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const sway = Math.sin(tNow * 3.4) * 0.05 * (0.4 + spd * 0.6);

  if (isScooter) {
    limbs.bodyRoot.position.set(0, 0.17, -0.45);
    limbs.upperBody.rotation.set(0.14 + spd * 0.05, -steerLean * 0.14, 0);
    limbs.headGroup.rotation.set(-0.10, -steerLean * 0.42, -steerLean * 0.12);
    limbs.legL.rotation.set(-1.12, 0.16, -0.10);
    limbs.shinL.rotation.set(1.26 + sway, 0, 0);
    limbs.legR.rotation.set(-1.12, -0.16, 0.10);
    limbs.shinR.rotation.set(1.26 - sway, 0, 0);
    limbs.armL.rotation.set(-0.66, 0.10, 0.08);
    limbs.forearmL.rotation.set(-0.52, 0, 0);
    limbs.armR.rotation.set(-0.66, -0.10, -0.08);
    limbs.forearmR.rotation.set(-0.52, 0, 0);
  } else {
    limbs.bodyRoot.position.set(0, 0.09, -0.49);
    limbs.upperBody.rotation.set(0.16 + spd * 0.06, -steerLean * 0.15, 0);
    limbs.headGroup.rotation.set(-0.12, -steerLean * 0.44, -steerLean * 0.14);
    limbs.legL.rotation.set(-0.92, 0.20, -0.15);
    limbs.shinL.rotation.set(1.18 + sway * 1.4, 0, 0);
    limbs.legR.rotation.set(-0.92, -0.20, 0.15);
    limbs.shinR.rotation.set(1.18 - sway * 1.4, 0, 0);
    limbs.armL.rotation.set(-0.74, 0.10, 0.09);
    limbs.forearmL.rotation.set(-0.58, 0, 0);
    limbs.armR.rotation.set(-0.74, -0.10, -0.09);
    limbs.forearmR.rotation.set(-0.58, 0, 0);
  }

  if (limbs.bandTailL && limbs.bandTailR) {
    const wind = 0.25 + spd * 0.85;
    const fl = Math.sin(tNow * (5 + spd * 8)) * (0.10 + spd * 0.14);
    limbs.bandTailL.rotation.set(-0.20 - wind * 0.28 + fl, -0.22, 0);
    limbs.bandTailR.rotation.set(-0.28 - wind * 0.32 - fl, 0.22, 0);
  }
}

export function smoothYaw(cur, target, factor) {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * Math.min(1, factor);
}

// ========================
// 2. 主角控制器（支持常规漫游 + 体能走廊 QTE 接管锁）
// ========================
export class PlayerController {
  constructor(scene, bounds, colliders, options = {}) {
    this.scene = scene;
    this.bounds = bounds;
    this.extraBounds = options.extraBounds || [];
    this.colliders = colliders;
    // 24m 均匀空间哈希网格：将 PlayerController 每子步碰撞遍历降至 O(1)（切校区/室内懒加载时通过 rebuildColliderGrid 同步刷新）
    this._colliderCell = 24;
    this._colliderGrid = new Map();
    this.rebuildColliderGrid(colliders);
    this.getGroundY = options.getGroundY || null;
    this.getRoofSupportY = options.getRoofSupportY || null;
    this.isElevatedBlocked = options.isElevatedBlocked || null;
    this.isBlockedExtra = options.isBlocked || null;
    this.isOnFrozenIce = options.isOnFrozenIce || null;
    this.onSkateStateChange = options.onSkateStateChange || null;
    this.onFallFaint = options.onFallFaint || null;
    this.position = new THREE.Vector3(72.2, 0.14, -96.8);
    this.facingYaw = 0.35;
    this.walkPhase = 0;
    this.isMoving = false;
    this.velY = 0;
    this.jumpY = 0;
    this._airborne = false;
    this._onRoof = false;
    this._fallPeakY = 0.14;
    this.qteLocked = false; // 体能走廊 QTE 期间交由 QTE 动画器接管
    this.flyActive = false;
    this.bounceActive = false;
    this.walkOnly = false;
    this.patrolLocked = false;
    this.carryRole = ''; // '' | 'leader' | 'partner'
    this._flyTime = 0;
    this._bounceSquash = 0;
    this._airTime = 0;
    this._landSquash = 0;
    this._jumpLeadSide = 1;
    this._jumpCount = 0;
    this._flipActive = false;
    this._flipTime = 0;
    this._flipDur = 0.66;
    this._jumpBuffer = 0;
    this._airBoostTimer = 0;
    this._airVelX = 0;
    this._airVelZ = 0;
    this._poseBlend = 0;
    this.walkSpeed = 3.6;
    this.runSpeed = 6.8;
    this._curSpeed = 0;
    this.skating = false;
    this._skateVx = 0;
    this._skateVz = 0;
    this._skateLean = 0;
    this._skatePhase = 0;
    this._skateStopping = false;
    this._skateCoasting = false;
    this._skateSpinTimer = 0;
    this._skateSpinDur = 0.56;
    this.touchJoy = { x: 0, y: 0, mag: 0, running: false, active: false };
    this.moveGoal = null;
    this._goalStuckTimer = 0;
    this.activeAction = '';
    this.actionTime = 0;
    this.actionSeatMode = '';
    this.onActionChange = null;
    this.vehicle = null;
    this._fadingVehicles = [];
    this.parkedPatrolBike = null;
    this.onParkedPatrolBikeChange = null;
    this.vehicleChaseMode = true;
    this._signedVel = 0;
    this.onVehicleChange = null;
    this.onPassengerLeave = null;
    this.shadeObject = options.shadeObject || null;
    this.outfit = { ...OUTFIT_DEFAULTS };

    this.root = new THREE.Group();
    this.root.name = 'Player_Root';
    this.root.position.copy(this.position);

    this.human = createPixelHuman3D({
      ...OUTFIT_DEFAULTS,
      worldScale: HUMAN_WORLD_SCALE,
      isPlayer: true,
      showHeadband: true,
    });
    // 树/小物件遮挡时的「蓝灰色轮廓 + 纯色阴影」X-Ray 指示层：
    // 采用 1.35m 相机视线方向深度拉回，彻底消除主角自身躯干/手臂/书包/其他玩家贴身互切，仅在树冠或环境物件遮挡时整洁浮现
    this.silhouette = createPixelHuman3D({
      ...OUTFIT_DEFAULTS,
      isPlayer: false,
      showHeadband: true,
      previewMode: true,
      worldScale: HUMAN_WORLD_SCALE,
      silhouetteOnly: true,
    });
    const patchSilDepthBias = (mat, biasMeters = 1.35) => {
      mat.userData.noPixelShade = true;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            mvPosition = batchingMatrix * mvPosition;
          #endif
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          bool isOrthoProj = abs( projectionMatrix[3][3] - 1.0 ) < 0.01;
          if ( isOrthoProj ) {
            mvPosition.z += ${biasMeters.toFixed(2)};
          } else {
            float vz = max( 1.2, -mvPosition.z );
            mvPosition.xyz *= max( 0.15, ( vz - ${biasMeters.toFixed(2)} ) / vz );
          }
          gl_Position = projectionMatrix * mvPosition;
          `
        );
      };
      mat.customProgramCacheKey = () => `silDepthBias_${biasMeters}`;
    };

    const matSilOutline = new THREE.MeshBasicMaterial({
      color: 0x32465a,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.96,
      depthTest: true,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    patchSilDepthBias(matSilOutline, 1.34);

    const matSilFill = new THREE.MeshBasicMaterial({
      color: 0x66829c,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.94,
      depthTest: true,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    patchSilDepthBias(matSilFill, 1.38);
    const silMeshes = [];
    this.silhouette.traverse((m) => {
      if (m.isMesh) silMeshes.push(m);
    });
    for (const m of silMeshes) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.material = matSilFill;
      m.renderOrder = 999;
      m.userData.noPixelShade = true;
      m.userData._isSil = true;
      if (m.geometry) {
        const outM = new THREE.Mesh(m.geometry, matSilOutline);
        outM.scale.set(1.13, 1.09, 1.13);
        outM.castShadow = false;
        outM.receiveShadow = false;
        outM.renderOrder = 998;
        outM.userData.noPixelShade = true;
        outM.userData._isSil = true;
        m.add(outM);
      }
    }
    mergeSilhouetteDrawCalls(this.silhouette);

    // 启动全校 12 层实例化「真实人形平面投影水彩影」系统
    ensurePlanarShadowSystem(this.scene);
    this.shadowDisc = null;
    this.isSprintingNow = false;
    this.root.add(this.human, this.silhouette);
    this.scene.add(this.root);
  }

  setOutfit(partial) {
    const full = typeof partial?.hdCharId === 'number'
      ? buildCampusOutfit(partial.hdCharId, {
          customHairColor: partial.customHairColor || '',
          customShirtColor: partial.customShirtColor || '',
          customPantsColor: partial.customPantsColor || '',
        })
      : (partial || {});
    Object.assign(this.outfit, full);
    applyPixelHumanOutfit(this.human, this.outfit);
    // 同步剪影的发型/帽饰/书包可见性，保持剪影与主角本体几何外形 1:1 一致
    if (this.silhouette && this.silhouette.userData?.parts && this.human.userData?.parts) {
      const hp = this.human.userData.parts;
      const sp = this.silhouette.userData.parts;
      if (hp.hairSlots && sp.hairSlots) {
        for (const k of Object.keys(sp.hairSlots)) {
          if (hp.hairSlots[k]) sp.hairSlots[k].visible = hp.hairSlots[k].visible;
        }
      }
      if (sp.headbandGroup && hp.headbandGroup) sp.headbandGroup.visible = hp.headbandGroup.visible;
      if (sp.backpackMesh && hp.backpackMesh) sp.backpackMesh.visible = hp.backpackMesh.visible;
      if (sp.labCoatGroup && hp.labCoatGroup) sp.labCoatGroup.visible = hp.labCoatGroup.visible;
      if (sp.skirtGroup && hp.skirtGroup) sp.skirtGroup.visible = hp.skirtGroup.visible;
      if (sp.scarfGroup && hp.scarfGroup) sp.scarfGroup.visible = hp.scarfGroup.visible;
      mergeSilhouetteDrawCalls(this.silhouette);
    }
  }

  setSpeedMode(mode) {
    if (mode === 'slow') { this.walkSpeed = 2.2; this.runSpeed = 4.2; }
    else if (mode === 'fast' || mode === 'swift') { this.walkSpeed = 6.2; this.runSpeed = 10.5; }
    else { this.walkSpeed = 3.6; this.runSpeed = 6.8; }
  }

  setTouchJoy(nx = 0, ny = 0, mag = 0, running = false, active = false) {
    this.touchJoy.x = Number.isFinite(nx) ? nx : 0;
    this.touchJoy.y = Number.isFinite(ny) ? ny : 0;
    this.touchJoy.mag = Number.isFinite(mag) ? THREE.MathUtils.clamp(mag, 0, 1) : 0;
    this.touchJoy.running = Boolean(running && active);
    this.touchJoy.active = Boolean(active && this.touchJoy.mag > 0);
  }

  setMoveGoal(x, z, sprint = false) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const initDist = Math.hypot(x - this.position.x, z - this.position.z);
    this.moveGoal = {
      x,
      z,
      sprint: !!sprint,
      mode: null,
      bestDist: initDist,
      noProgressTimer: 0,
    };
    this._goalStuckTimer = 0;
  }

  clearMoveGoal() {
    this.moveGoal = null;
    this._goalStuckTimer = 0;
  }

  setAction(actionId, opts = null) {
    const clean = String(actionId || '').trim().toLowerCase();
    if (!clean) {
      this.clearAction();
      return '';
    }
    const meta = getCharacterActionMeta(clean);
    if (!meta) return this.activeAction;
    if (this.vehicle) return '';
    if (opts?.toggle && this.activeAction === meta.id) {
      this.clearAction();
      return '';
    }
    this.clearMoveGoal();
    this.activeAction = meta.id;
    this.actionTime = 0;
    this.actionSeatMode = opts?.seatMode || '';
    if (typeof this.onActionChange === 'function') {
      try { this.onActionChange(this.activeAction); } catch {}
    }
    return this.activeAction;
  }

  clearAction() {
    if (!this.activeAction) return;
    this.activeAction = '';
    this.actionTime = 0;
    this.actionSeatMode = '';
    if (typeof this.onActionChange === 'function') {
      try { this.onActionChange(''); } catch {}
    }
  }

  getAction() {
    return this.activeAction || '';
  }

  isRiding() {
    return !!this.vehicle;
  }

  isPassenger() {
    return !!(this.vehicle && this.vehicle.isPassenger);
  }

  isDrivingVehicle() {
    return !!(this.vehicle && !this.vehicle.isPassenger);
  }

  getNetworkAction() {
    if (this.vehicle) {
      if (this.vehicle.isPassenger) {
        return `rp:${this.vehicle.driverId}:${this.vehicle.seat || 1}`;
      }
      const hex = ((Number(this.vehicle.colorHex) || 0) >>> 0 & 0xffffff).toString(16).padStart(6, '0');
      if (this.vehicle.isCar) {
        const code = this.vehicle.carMeta?.code || 's';
        return `rc:${code}:${hex}`;
      }
      const p = this.vehicle.isScooter ? 'rs' : 'rb';
      return `${p}:${hex}`;
    }
    if (this.flyActive) return 'fly';
    const act = this.getAction();
    if (act) return act;
    if (this.skating) return 'skate';
    return '';
  }

  setFacingYaw(yaw) {
    if (!Number.isFinite(yaw)) return;
    this.facingYaw = yaw;
    if (this.root && this.root.rotation.y !== 0) this.root.rotation.y = 0;
    if (this.human) this.human.rotation.y = yaw;
    if (this.silhouette) this.silhouette.rotation.y = yaw;
  }

  _resetSkating(notify = false) {
    const wasSkating = !!this.skating;
    this.skating = false;
    this._skateVx = 0;
    this._skateVz = 0;
    this._skateLean = 0;
    this._skateStopping = false;
    this._skateCoasting = false;
    this._skateSpinTimer = 0;
    setIceSkatesVisible(this.human?.userData?.limbs, false);
    if (notify && wasSkating) {
      if (typeof this.onSkateStateChange === 'function') {
        try { this.onSkateStateChange(false); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }
  }

  enterPassengerVehicle(opts = {}) {
    const {
      driverId = 0,
      seat = 1,
      maxSeats = 4,
      seatCount = 2,
      isCar = true,
      carKind = 'sedan',
      isScooter = false,
      driverName = '',
      colorHex = 0xf2f4f7,
      x = null,
      y = null,
      z = null,
      yaw = null,
    } = opts || {};
    if (!driverId) return null;

    if (this.vehicle) {
      this.dismountVehicle({ silent: true, instant: true, notifyServer: false });
    }
    this._resetSkating(true);
    this.clearAction();
    this.clearMoveGoal();
    this._curSpeed = 0;
    this._signedVel = 0;
    if (Number.isFinite(x) && Number.isFinite(z)) {
      const gy = Number.isFinite(y) ? y : (this.getGroundY ? this.getGroundY(x, z, this.position.y) : 0.08);
      this.position.set(x, gy, z);
      this.root.position.set(x, gy, z);
    }
    if (Number.isFinite(yaw)) {
      this.facingYaw = yaw;
      this.human.rotation.y = yaw;
      if (this.silhouette) this.silhouette.rotation.y = yaw;
    }

    this.vehicle = {
      isPassenger: true,
      driverId: Number(driverId),
      seat: Math.max(1, Number(seat) || 1),
      maxSeats: Math.max(2, Number(maxSeats) || (isCar ? 4 : 2)),
      seatCount: Math.max(2, Number(seatCount) || 2),
      isCar: !!isCar,
      carKind: isCar ? (carKind || 'sedan') : '',
      carMeta: isCar ? getCarKindMeta(carKind || 'sedan') : null,
      isScooter: !isCar && !!isScooter,
      driverName: String(driverName || ''),
      colorHex: (Number(colorHex) || 0) >>> 0,
      steerLean: 0,
      speedRatio: 0,
    };

    if (this.vehicle.isCar) {
      this.human.visible = false;
      if (this.silhouette) this.silhouette.visible = false;
    } else {
      this.human.visible = true;
      this.human.rotation.order = 'YXZ';
      applyPillionPose(this.human.userData.limbs, this.vehicle.isScooter, 0, { steerLean: 0 });
      if (this.silhouette) {
        this.silhouette.visible = true;
        this.silhouette.rotation.order = 'YXZ';
        if (this.silhouette.userData.limbs) {
          applyPillionPose(this.silhouette.userData.limbs, this.vehicle.isScooter, 0, { steerLean: 0 });
        }
      }
    }

    if (typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(this.vehicle, null); } catch {}
    }
    return this.vehicle;
  }

  syncPassengerTransform(x, y, z, yaw, steerLean = 0, speedRatio = 0) {
    if (!this.vehicle || !this.vehicle.isPassenger) return;
    this.position.set(x, y, z);
    this.facingYaw = yaw;
    this.jumpY = 0;
    this.velY = 0;
    this.root.position.set(x, y, z);
    this.vehicle.steerLean = steerLean;
    this.vehicle.speedRatio = speedRatio;

    if (this.vehicle.isCar) {
      if (this.human.visible) this.human.visible = false;
      if (this.silhouette && this.silhouette.visible) this.silhouette.visible = false;
    } else {
      this.human.visible = true;
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, yaw, steerLean);
      applyPillionPose(this.human.userData.limbs, this.vehicle.isScooter, speedRatio, { steerLean });
      if (this.silhouette) {
        this.silhouette.visible = true;
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, yaw, steerLean);
        if (this.silhouette.userData.limbs) {
          applyPillionPose(this.silhouette.userData.limbs, this.vehicle.isScooter, speedRatio, { steerLean });
        }
      }
    }
  }

  exitPassengerVehicle(opts = {}) {
    if (!this.vehicle || !this.vehicle.isPassenger) return null;
    const prev = this.vehicle;
    this.vehicle = null;
    this._curSpeed = 0;
    this._signedVel = 0;

    // 乘客下车时退至车门/车侧安全空地
    const ex = this.position.x;
    const ey = this.position.y;
    const ez = this.position.z;
    const cE = Math.cos(this.facingYaw);
    const sE = Math.sin(this.facingYaw);
    const sideD = prev.isCar ? ((prev.carMeta?.wid || 1.84) * 0.5 + 0.68) : 0.95;
    const candidates = [
      [ex - cE * sideD, ez + sE * sideD],
      [ex + cE * sideD, ez - sE * sideD],
      [ex - sE * 1.4, ez - cE * 1.4],
    ];
    for (let i = 0; i < candidates.length; i++) {
      const [cx, cz] = candidates[i];
      if (!this._blocked(cx, cz, ey, HUMAN_COLLISION_RADIUS)) {
        const gy = this.getGroundY ? this.getGroundY(cx, cz, ey) : ey;
        this.position.set(cx, gy, cz);
        this.root.position.copy(this.position);
        break;
      }
    }

    this.human.visible = true;
    this.human.rotation.order = 'XYZ';
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.rotation.order = 'XYZ';
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }

    if (opts?.notifyServer !== false && typeof this.onPassengerLeave === 'function') {
      try { this.onPassengerLeave(prev); } catch {}
    }
    if (!opts?.silent && typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(null, prev); } catch {}
    }
    return prev;
  }

  mountVehicle(opts = {}) {
    const {
      isCar = false,
      carKind = 'sedan',
      isScooter = false,
      policeLivery = false,
      colorHex = null,
      scale = 1.0,
      parkedRec = null,
      vehicleCtrl = null,
      snapPos = null,
      yaw = null,
    } = opts || {};

    if (this.vehicle) {
      this.dismountVehicle({ silent: true, instant: true });
    }
    // 骑上其他载具时，自动收回此前原地停放的旧执勤车
    if (this.parkedPatrolBike && !vehicleCtrl) {
      this.clearParkedPatrolBike({ fade: true });
    }
    this.flyActive = false;
    this.bounceActive = false;
    this._resetSkating(true);
    this.clearAction();
    this.clearMoveGoal();
    this._curSpeed = 0;
    this._signedVel = 0;

    if (parkedRec) {
      if (isCar) setParkedCarHidden(parkedRec, true);
      else setParkedBikeHidden(parkedRec, true);
    }

    const ctrl = vehicleCtrl || (isCar
      ? createDrivableCarMesh({ kind: carKind, colorHex, scale })
      : createRideableVehicleMesh({ isScooter, colorHex, scale, policeLivery: !!policeLivery }));
    if (this.shadeObject) {
      try { this.shadeObject(ctrl.group); } catch {}
    }
    ctrl.resetPose();
    ctrl.group.position.set(0, 0, 0);
    ctrl.group.rotation.order = 'YXZ';
    this.root.add(ctrl.group);

    const colR = ctrl.isCar ? (ctrl.meta?.colRadius || 0.72) : HUMAN_COLLISION_RADIUS;
    if (snapPos && Number.isFinite(snapPos.x) && Number.isFinite(snapPos.z)) {
      const tx = snapPos.x;
      const tz = snapPos.z;
      const tryList = [
        [tx, tz],
        [(tx + this.position.x) * 0.5, (tz + this.position.z) * 0.5],
      ];
      for (let i = 0; i < tryList.length; i++) {
        const [cx, cz] = tryList[i];
        if (!this._blocked(cx, cz, this.position.y, colR)) {
          const gy = this.getGroundY ? this.getGroundY(cx, cz, this.position.y) : this.position.y;
          this.position.set(cx, gy, cz);
          break;
        }
      }
    }
    if (Number.isFinite(yaw)) {
      this.facingYaw = yaw;
    }

    if (ctrl.isCar) {
      this.human.visible = false;
      if (this.silhouette) this.silhouette.visible = false;
      const carMeta = ctrl.meta || getCarKindMeta(carKind);
      this.vehicle = {
        isPassenger: false,
        maxSeats: 4,
        seatCount: 1,
        seats: [],
        isCar: true,
        carKind: ctrl.carKind || carKind,
        carMeta,
        cruiseSpeed: carMeta.cruise,
        maxSpeed: carMeta.boost,
        isScooter: false,
        colorHex: ctrl.colorHex,
        scale: Number.isFinite(scale) && scale > 0.2 ? scale : 1.0,
        parkedRec: parkedRec || null,
        ctrl,
        steerAngle: 0,
        bodyRoll: 0,
        bodyPitch: 0,
        prevSpeed: 0,
        isBraking: false,
      };
      this.root.position.copy(this.position);
      ctrl.group.rotation.set(0, this.facingYaw, 0);
    } else {
      this.human.visible = true;
      if (this.silhouette) this.silhouette.visible = true;
      this.human.rotation.order = 'YXZ';
      if (this.silhouette) this.silhouette.rotation.order = 'YXZ';

      const isPolice = !!(ctrl.isScooter && (policeLivery || ctrl.policeLivery));
      const vCruise = ctrl.isScooter ? (isPolice ? 23.0 : 21.5) : 14.5;
      const vBoost = ctrl.isScooter ? (isPolice ? 30.0 : 28.0) : 19.5;
      this.vehicle = {
        isPassenger: false,
        maxSeats: isPolice ? 1 : 2,
        seatCount: 1,
        seats: [],
        isCar: false,
        isScooter: !!ctrl.isScooter,
        policeLivery: isPolice,
        cruiseSpeed: vCruise,
        maxSpeed: vBoost,
        colorHex: ctrl.colorHex,
        scale: Number.isFinite(scale) && scale > 0.2 ? scale : 1.0,
        parkedRec: parkedRec || null,
        ctrl,
        crankPhase: 0,
        steerLean: 0,
      };

      this.root.position.copy(this.position);
      ctrl.group.rotation.set(0, this.facingYaw, 0);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      applyRidePose(this.human.userData.limbs, this.vehicle.isScooter, 0, 0, { steerLean: 0, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        if (this.silhouette.userData.limbs) {
          applyRidePose(this.silhouette.userData.limbs, this.vehicle.isScooter, 0, 0, { steerLean: 0, isSilhouette: true });
        }
      }
    }

    if (typeof this.onVehicleChange === 'function') {
      try { this.onVehicleChange(this.vehicle, null); } catch {}
    }
    if (typeof this.onActionChange === 'function') {
      try { this.onActionChange(this.getNetworkAction()); } catch {}
    }
    return this.vehicle;
  }

  _updateFadingVehicles(dt) {
    if (!this._fadingVehicles || this._fadingVehicles.length === 0) return;
    const step = Math.min(0.08, Math.max(0, dt || 0));
    for (let i = this._fadingVehicles.length - 1; i >= 0; i--) {
      const fv = this._fadingVehicles[i];
      fv.t += step;
      const u = Math.min(1, fv.t / fv.dur);
      if (u >= 1) {
        if (fv.group && fv.group.parent) fv.group.parent.remove(fv.group);
        this._fadingVehicles.splice(i, 1);
      } else {
        const ease = u * u;
        const sXZ = (1 - 0.26 * ease) * fv.baseScale;
        const sY = Math.max(0.06, (1 - 0.88 * ease)) * fv.baseScale;
        fv.group.scale.set(sXZ, sY, sXZ);
        fv.group.position.y = fv.baseY - 0.03 * ease;
      }
    }
  }

  _clearFadingVehicles() {
    if (!this._fadingVehicles || this._fadingVehicles.length === 0) return;
    for (let i = 0; i < this._fadingVehicles.length; i++) {
      const g = this._fadingVehicles[i].group;
      if (g && g.parent) g.parent.remove(g);
    }
    this._fadingVehicles.length = 0;
  }

  getParkedPatrolBikeInfo() {
    const p = this.parkedPatrolBike;
    if (!p || p.remainSec <= 0) return null;
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, remainSec: p.remainSec };
  }

  clearParkedPatrolBike({ fade = true, notify = true } = {}) {
    const p = this.parkedPatrolBike;
    if (!p) return false;
    this.parkedPatrolBike = null;
    if (p.group) {
      if (fade && this.scene && p.group.parent === this.scene) {
        this._fadingVehicles.push({
          group: p.group,
          baseScale: p.scale || 1.0,
          baseY: p.y,
          t: 0,
          dur: 0.24,
        });
      } else if (p.group.parent) {
        p.group.parent.remove(p.group);
      }
    }
    if (p.parkedRec) {
      setParkedBikeHidden(p.parkedRec, false, { animate: !!fade });
    }
    if (notify && typeof this.onParkedPatrolBikeChange === 'function') {
      try { this.onParkedPatrolBikeChange(null); } catch {}
    }
    return true;
  }

  remountParkedPatrolBike() {
    const p = this.parkedPatrolBike;
    if (!p || !p.ctrl) return null;
    this.parkedPatrolBike = null;
    if (p.group && p.group.parent) p.group.parent.remove(p.group);
    if (typeof this.onParkedPatrolBikeChange === 'function') {
      try { this.onParkedPatrolBikeChange(null); } catch {}
    }
    return this.mountVehicle({
      isCar: false,
      isScooter: true,
      policeLivery: true,
      colorHex: p.colorHex,
      scale: p.scale || 1.0,
      parkedRec: p.parkedRec || null,
      vehicleCtrl: p.ctrl,
      snapPos: { x: p.x, z: p.z },
      yaw: p.yaw,
    });
  }

  _updateParkedPatrolBike(dt) {
    const p = this.parkedPatrolBike;
    if (!p) return;
    p.remainSec = Math.max(0, p.remainSec - dt);
    if (p.ctrl && typeof p.ctrl.updateStrobe === 'function') {
      p.ctrl.updateStrobe(performance.now() * 0.001);
    }
    if (p.remainSec <= 0) {
      this.clearParkedPatrolBike({ fade: true, notify: true });
    }
  }

  dismountVehicle(opts = {}) {
    if (!this.vehicle) return null;
    if (this.vehicle.isPassenger) {
      return this.exitPassengerVehicle(opts);
    }
    const prev = this.vehicle;
    const instant = !!(opts && (opts.instant || opts.silent));
    const keepPatrolParked = !!(prev.policeLivery && prev.isScooter && !instant && !opts.noPark && this.scene);
    this.vehicle = null;
    this._curSpeed = 0;
    this._signedVel = 0;

    const exitCarX = this.position.x;
    const exitCarY = this.position.y;
    const exitCarZ = this.position.z;
    const exitCarYaw = this.facingYaw;
    const distFromSpot = prev.parkedRec
      ? Math.hypot(exitCarX - prev.parkedRec.x, exitCarZ - prev.parkedRec.z)
      : Infinity;

    // 校园卫士执勤车下车后原地停留 1 分钟（60s）才刷新归位，停留期间仅本人可骑走
    if (keepPatrolParked && prev.ctrl?.group && prev.ctrl.group.parent === this.root) {
      this.clearParkedPatrolBike({ fade: false, notify: false });
      this.root.remove(prev.ctrl.group);
      const g = prev.ctrl.group;
      if (prev.ctrl.setHeadlightVisible) prev.ctrl.setHeadlightVisible(false);
      g.position.set(exitCarX, exitCarY, exitCarZ);
      g.rotation.set(0, exitCarYaw, 0);
      g.scale.setScalar(prev.scale || 1.0);
      this.scene.add(g);
      this.parkedPatrolBike = {
        ctrl: prev.ctrl,
        group: g,
        x: exitCarX,
        y: exitCarY,
        z: exitCarZ,
        yaw: exitCarYaw,
        scale: prev.scale || 1.0,
        colorHex: prev.colorHex,
        parkedRec: prev.parkedRec || null,
        remainSec: 60,
      };
      // 下车后小人轻移到执勤车一侧（0.82m），不与车体重叠
      const cE = Math.cos(exitCarYaw), sE = Math.sin(exitCarYaw);
      const sideCands = [
        [exitCarX + cE * 0.82, exitCarZ - sE * 0.82],
        [exitCarX - cE * 0.82, exitCarZ + sE * 0.82],
        [exitCarX - sE * 1.05, exitCarZ - cE * 1.05],
      ];
      for (let i = 0; i < sideCands.length; i++) {
        const [sx, sz] = sideCands[i];
        if (!this._blocked(sx, sz)) {
          const sy = this.getGroundY ? this.getGroundY(sx, sz, exitCarY) : exitCarY;
          this.position.set(sx, sy, sz);
          break;
        }
      }
      if (typeof this.onParkedPatrolBikeChange === 'function') {
        try { this.onParkedPatrolBikeChange(this.getParkedPatrolBikeInfo()); } catch {}
      }
      prev.stayedParked = true;
      prev.staySec = 60;
    } else {
      if (prev.ctrl?.group && prev.ctrl.group.parent === this.root) {
        this.root.remove(prev.ctrl.group);
        if (!instant && this.scene && distFromSpot > 1.2) {
          const g = prev.ctrl.group;
          if (prev.ctrl.setHeadlightVisible) prev.ctrl.setHeadlightVisible(false);
          g.position.set(exitCarX, exitCarY, exitCarZ);
          g.rotation.set(0, exitCarYaw, 0);
          this.scene.add(g);
          this._fadingVehicles.push({
            group: g,
            baseScale: prev.scale || 1.0,
            baseY: exitCarY,
            t: 0,
            dur: 0.22,
          });
        }
      }
      if (prev.parkedRec) {
        const restoreOpts = { animate: !instant && distFromSpot > 1.2 };
        if (prev.isCar) setParkedCarHidden(prev.parkedRec, false, restoreOpts);
        else setParkedBikeHidden(prev.parkedRec, false, restoreOpts);
      }
    }

    // 汽车下车时将小人平滑移至主驾/副驾车门外空地（既不穿过正在收拢的车顶，也不与刚复原的原位汽车碰撞重合）
    if (prev.isCar && !instant) {
      const isInsideParked = (px, pz) => {
        if (!prev.parkedRec) return false;
        const r = prev.parkedRec;
        const cY = Math.cos(r.worldYaw), sY = Math.sin(r.worldYaw);
        const rx = px - r.x, rz = pz - r.z;
        const lx = rx * cY - rz * sY;
        const lz = rx * sY + rz * cY;
        return Math.abs(lx) < r.halfWid + 0.42 && Math.abs(lz) < r.halfLen + 0.42;
      };
      const halfW = ((prev.carMeta?.wid || 1.84) * 0.5) * (prev.scale || 1);
      const halfL = ((prev.carMeta?.len || 4.44) * 0.5) * (prev.scale || 1);
      const cE = Math.cos(exitCarYaw), sE = Math.sin(exitCarYaw);
      const sideD = halfW + 0.62;
      const endD = halfL + 0.68;
      const candidates = [
        [exitCarX + cE * sideD, exitCarZ - sE * sideD],
        [exitCarX - cE * sideD, exitCarZ + sE * sideD],
        [exitCarX - sE * endD,  exitCarZ - cE * endD],
        [exitCarX + sE * endD,  exitCarZ + cE * endD],
        [exitCarX + cE * (sideD + 0.9), exitCarZ - sE * (sideD + 0.9)],
        [exitCarX - cE * (sideD + 0.9), exitCarZ + sE * (sideD + 0.9)],
      ];
      for (let i = 0; i < candidates.length; i++) {
        const [cx, cz] = candidates[i];
        if (!isInsideParked(cx, cz) && !this._blocked(cx, cz, exitCarY, HUMAN_COLLISION_RADIUS)) {
          const gy = this.getGroundY ? this.getGroundY(cx, cz, exitCarY) : exitCarY;
          this.position.set(cx, gy, cz);
          this.root.position.copy(this.position);
          break;
        }
      }
    } else if (prev.isCar && prev.parkedRec) {
      const rec = prev.parkedRec;
      const cosY = Math.cos(rec.worldYaw);
      const sinY = Math.sin(rec.worldYaw);
      const rx = this.position.x - rec.x;
      const rz = this.position.z - rec.z;
      const lx = rx * cosY - rz * sinY;
      const lz = rx * sinY + rz * cosY;
      const insideCar = Math.abs(lx) < rec.halfWid + 0.42 && Math.abs(lz) < rec.halfLen + 0.42;
      if (insideCar || this._blocked(this.position.x, this.position.z, this.position.y, HUMAN_COLLISION_RADIUS)) {
        const sideD = rec.halfWid + 0.72;
        const endD = rec.halfLen + 0.78;
        const candidates = [
          [rec.x + cosY * sideD, rec.z - sinY * sideD],
          [rec.x - cosY * sideD, rec.z + sinY * sideD],
          [rec.x + sinY * endD,  rec.z + cosY * endD],
          [rec.x - sinY * endD,  rec.z - cosY * endD],
        ];
        for (let i = 0; i < candidates.length; i++) {
          const [cx, cz] = candidates[i];
          if (!this._blocked(cx, cz, this.position.y, HUMAN_COLLISION_RADIUS)) {
            const gy = this.getGroundY ? this.getGroundY(cx, cz, this.position.y) : this.position.y;
            this.position.set(cx, gy, cz);
            this.root.position.copy(this.position);
            break;
          }
        }
      }
    }

    this.human.visible = true;
    this.human.rotation.order = 'XYZ';
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.rotation.order = 'XYZ';
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }

    if (!opts?.silent) {
      if (typeof this.onVehicleChange === 'function') {
        try { this.onVehicleChange(null, prev); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getAction()); } catch {}
      }
    }
    return prev;
  }

  setVehiclePoliceLivery(enabled) {
    if (this.vehicle && !this.vehicle.isCar && this.vehicle.isScooter && this.vehicle.ctrl?.setPoliceLivery) {
      const on = !!enabled;
      this.vehicle.policeLivery = on;
      this.vehicle.maxSeats = on ? 1 : 2;
      this.vehicle.ctrl.setPoliceLivery(on);
      if (on && this.shadeObject) {
        try { this.shadeObject(this.vehicle.ctrl.group); } catch {}
      }
    }
  }

  setRedCard(visible) {
    setPixelHumanRedCard(this.human, !!visible);
  }

  setNoSmokeSign(visible) {
    this._holdingNoSmokeSign = !!visible;
    setPixelHumanNoSmokeSign(this.human, !!visible);
  }

  setSmokeSmell(active) {
    this._smokeSmellActive = !!active;
  }

  setNoseCover(active) {
    this._noseCoverActive = !!active;
  }

  setFlyActive(on) {
    const want = !!on;
    if (want === this.flyActive) return;
    this.flyActive = want;
    if (want) {
      this.clearMoveGoal();
      this._airborne = true;
      this.velY = 0;
      const groundY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
      if (this.position.y < groundY + 1.2) {
        this.position.y = Math.max(this.position.y, groundY) + 1.4;
      }
      this._fallPeakY = this.position.y;
    } else {
      // 关闭飞行时从当前高度开始计坠落高度，避免之前高空飞过但已贴屋顶/地面误判摔晕
      this._fallPeakY = this.position.y;
      this.velY = 0;
    }
  }

  syncCarryTransform(x, y, z, yaw, isFlying = false, walkPhase = 0, isMoving = false) {
    this.position.set(x, y, z);
    this.facingYaw = yaw;
    this.velY = 0;
    this._fallPeakY = y;
    this._airborne = isFlying || y > ((this.getGroundY ? this.getGroundY(x, z, y) : 0.08) + 0.35);
    this.root.position.set(x, y, z);
    this.human.visible = true;
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, yaw, 0);
    const limbs = this.human.userData.limbs;
    if (isFlying) {
      this._flyTime += 0.016;
      applyActionPose(limbs, 'fly', this._flyTime, { isSilhouette: false });
      applyHandHoldOverlay(limbs, 'partner', true);
    } else if (isMoving) {
      applyStridePose(limbs, walkPhase, 0.68, false);
      applyHandHoldOverlay(limbs, 'partner', false);
    } else {
      resetNeutralPose(limbs);
      applyHandHoldOverlay(limbs, 'partner', false);
    }
    if (this.silhouette) {
      this.silhouette.visible = true;
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, yaw, 0);
      const sLimbs = this.silhouette.userData.limbs;
      if (sLimbs) {
        if (isFlying) {
          applyActionPose(sLimbs, 'fly', this._flyTime, { isSilhouette: true });
          applyHandHoldOverlay(sLimbs, 'partner', true);
        } else if (isMoving) {
          applyStridePose(sLimbs, walkPhase, 0.68, false);
          applyHandHoldOverlay(sLimbs, 'partner', false);
        } else {
          resetNeutralPose(sLimbs);
          applyHandHoldOverlay(sLimbs, 'partner', false);
        }
      }
    }
  }

  teleport(x, z, yaw = 0, yOverride = null) {
    this._clearFadingVehicles();
    if (this.vehicle) this.dismountVehicle({ instant: true });
    this.flyActive = false;
    this._resetSkating(true);
    this.clearMoveGoal();
    this.clearAction();
    const gy = this.getGroundY ? this.getGroundY(x, z) : 0.08;
    const useElevated = Number.isFinite(yOverride) && yOverride > gy + 0.55;
    const spawnY = useElevated ? yOverride : gy;
    this.position.set(x, spawnY, z);
    this.facingYaw = yaw;
    this.jumpY = 0;
    this.velY = 0;
    this._airborne = false;
    this._onRoof = useElevated;
    this._fallPeakY = spawnY;
    this._airTime = 0;
    this._landSquash = 0;
    this._jumpCount = 0;
    this._flipActive = false;
    this._flipTime = 0;
    this._jumpBuffer = 0;
    this._airBoostTimer = 0;
    this._airVelX = 0;
    this._airVelZ = 0;
    this.root.position.set(x, spawnY, z);
    this.root.rotation.set(0, 0, 0);
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, yaw, 0);
    resetNeutralPose(this.human.userData.limbs);
    if (this.silhouette) {
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, yaw, 0);
      if (this.silhouette.userData.limbs) resetNeutralPose(this.silhouette.userData.limbs);
    }
  }

  rebuildColliderGrid(colliders = this.colliders) {
    this.colliders = Array.isArray(colliders) ? colliders : [];
    this._colliderGrid.clear();
    const CS = this._colliderCell;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (!c || !Number.isFinite(c.minX) || !Number.isFinite(c.maxX) || !Number.isFinite(c.minZ) || !Number.isFinite(c.maxZ)) continue;
      const x0 = Math.floor(Math.min(c.minX, c.maxX) / CS);
      const x1 = Math.floor(Math.max(c.minX, c.maxX) / CS);
      const z0 = Math.floor(Math.min(c.minZ, c.maxZ) / CS);
      const z1 = Math.floor(Math.max(c.minZ, c.maxZ) / CS);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = (gx << 16) ^ (gz & 0xffff);
          let bucket = this._colliderGrid.get(k);
          if (!bucket) { bucket = []; this._colliderGrid.set(k, bucket); }
          bucket.push(c);
        }
      }
    }
  }

  _inAnyBounds(x, z) {
    const b = this.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    for (let i = 0; i < this.extraBounds.length; i++) {
      const eb = this.extraBounds[i];
      if (x >= eb.minX && x <= eb.maxX && z >= eb.minZ && z <= eb.maxZ) return true;
    }
    return false;
  }

  _blocked(x, z, refY = this.position.y, customR = null) {
    if (!this._inAnyBounds(x, z)) return true;
    const r = customR != null
      ? customR
      : (this.vehicle?.isCar ? (this.vehicle.carMeta?.colRadius || 0.72) : HUMAN_COLLISION_RADIUS);
    const CS = this._colliderCell;
    const x0 = Math.floor((x - r) / CS), x1 = Math.floor((x + r) / CS);
    const z0 = Math.floor((z - r) / CS), z1 = Math.floor((z + r) / CS);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = this._colliderGrid.get((gx << 16) ^ (gz & 0xffff));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c._carDisabled) continue;
          if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
        }
      }
    }
    if (this.isBlockedExtra && this.isBlockedExtra(x, z, r, refY)) return true;
    if (this.isMoveZoneBlocked && this.isMoveZoneBlocked(this.position.x, this.position.z, x, z)) return true;
    return false;
  }

  jump() {
    if (this.qteLocked || this.patrolLocked || this.vehicle || this.flyActive || this.carryRole === 'partner') return false;
    // 冰面滑冰专属娱乐动作：空格轻快起跳 + 优雅 360° 花滑转体（无需弹跳 BUFF 即可畅玩！）
    if (this.skating && !this.bounceActive) {
      if (!this._airborne && Math.abs(this.velY) < 0.35) {
        this.velY = 6.8;
        this._airborne = true;
        this._airTime = 0;
        this._landSquash = 0;
        this._jumpCount = 1;
        this._skateSpinTimer = this._skateSpinDur;
        this._fallPeakY = this.position.y;
        this._airVelX = this._skateVx;
        this._airVelZ = this._skateVz;
        return true;
      }
      return false;
    }
    if (!this.bounceActive) return false;
    // 一段跳（魔兽式利落起跳）：贴地起跳，保留起跳惯性
    if (!this._airborne && Math.abs(this.velY) < 0.35) {
      this.velY = 11.6;
      this._airborne = true;
      this._airTime = 0;
      this._landSquash = 0;
      this._jumpCount = 1;
      this._flipActive = false;
      this._flipTime = 0;
      this._jumpBuffer = 0;
      this._airBoostTimer = 0;
      this._jumpLeadSide = -this._jumpLeadSide;
      this._fallPeakY = this.position.y;
      this._bounceSquash = 0.22;
      if (this._curSpeed > 0.2) {
        this._airVelX = Math.sin(this.facingYaw) * this._curSpeed;
        this._airVelZ = Math.cos(this.facingYaw) * this._curSpeed;
      } else {
        this._airVelX = 0;
        this._airVelZ = 0;
      }
      return true;
    }
    // 二段跳（剑网3轻功式空中 360° 翻滚前跃）：
    // 放宽触发门槛：只要处于空中且尚未使用二段跳（含刚踏出房顶/台阶下坠时），离地 >= 0.04s 即可秒出二段跳！
    if (this._airborne && this._jumpCount < 2 && (this._jumpCount === 0 || this._airTime >= 0.04)) {
      this.velY = 12.2;
      this._jumpCount = 2;
      this._flipActive = true;
      this._flipTime = 0;
      this._flipDur = 0.66;
      this._jumpBuffer = 0;
      this._bounceSquash = 0.22;
      // 剑网3二段翻滚前冲爆发：按着移动键或已有前速时，二段跳瞬间获得明显顺滑的前向轻功位移加速！
      const baseSpd = Math.max(this._curSpeed, this.isMoving ? this.walkSpeed : 0);
      if (baseSpd > 0.2) {
        this._airBoostTimer = 0.56;
        const burstSpd = Math.min(22.0, baseSpd * 1.58 + 2.4);
        this._airVelX = Math.sin(this.facingYaw) * burstSpd;
        this._airVelZ = Math.cos(this.facingYaw) * burstSpd;
      }
      return true;
    }
    // 若已经二段跳并在临近落地瞬间提前按 Space，写入 0.14s 输入缓冲，脚尖触地瞬间无缝衔接下一轮一段跳
    if (this._airborne && this._jumpCount >= 2 && this.velY < 0) {
      this._jumpBuffer = 0.14;
    }
    return false;
  }

  _applyAirborneLimbs(limbs) {
    hideActionProps(limbs);
    const vy = this.velY;
    const rise = THREE.MathUtils.clamp(vy / 12.2, -1, 1);
    const lead = this._jumpLeadSide >= 0 ? 1 : -1;
    const upK = Math.max(0, rise);
    const dnK = Math.max(0, -rise);

    // 基础魔兽式舒展腾空/舒缓下落姿态（一段跳 & 二段翻滚完成后无缝衔接共用，0 突变卡顿）
    const baseBodyX = 0.08 + dnK * 0.08 - upK * 0.12;
    const baseBodyY = lead * 0.06 * upK;
    const baseHeadX = -0.05 * upK + 0.08 * dnK;
    const fLegX = -0.54 * upK - 0.18;
    const fShinX = 0.88 * upK + 0.36;
    const bLegX = 0.26 * upK + 0.05;
    const bShinX = 0.44 * upK + 0.24;
    const baseArmOut = 0.32 + dnK * 0.22;
    const baseArmLX = -0.46 * upK - 0.22 - 0.24 * dnK + lead * 0.16 * upK;
    const baseArmRX = -0.46 * upK - 0.22 - 0.24 * dnK - lead * 0.16 * upK;
    const baseForeX = -0.58 + dnK * 0.16;

    const legLX = lead > 0 ? fLegX : bLegX;
    const legRX = lead > 0 ? bLegX : fLegX;
    const shinLX = lead > 0 ? fShinX : bShinX;
    const shinRX = lead > 0 ? bShinX : fShinX;

    // 冰面花滑 360° 竖直轴优雅转体跳（旋转期间双臂收拢胸前、单膝微提）
    if (this._skateSpinTimer > 0) {
      const sp = 1 - THREE.MathUtils.clamp(this._skateSpinTimer / Math.max(0.01, this._skateSpinDur), 0, 1);
      const spinAng = sp * Math.PI * 2;
      limbs.bodyRoot.position.set(0, 0.04, 0);
      limbs.bodyRoot.rotation.set(0, spinAng, 0);
      limbs.upperBody.rotation.set(0.06, 0, 0);
      limbs.headGroup.rotation.set(-0.04, 0, 0);
      limbs.legL.rotation.set(-0.12, 0, -0.05);
      limbs.shinL.rotation.set(0.24, 0, 0);
      limbs.legR.rotation.set(-0.34, -0.08, 0.10);
      limbs.shinR.rotation.set(0.76, 0, 0);
      limbs.armL.rotation.set(-0.72, 0.25, -0.24);
      limbs.armR.rotation.set(-0.72, -0.25, 0.24);
      limbs.forearmL.rotation.set(-0.96, 0, 0.38);
      limbs.forearmR.rotation.set(-0.96, 0, -0.38);
      return;
    }

    // 二段跳：剑网3轻功式丝滑 360° 空中前滚翻（前段顺滑入滚 → 中段不对称收膝飒爽空翻 → 尾段优雅舒展回正，与基础下落姿态连续插值零跳变！）
    if (this._flipActive && this._flipTime < this._flipDur) {
      const p = THREE.MathUtils.clamp(this._flipTime / this._flipDur, 0, 1);
      // 柔缓加速-柔顺舒展曲线：起滚有干脆的轻功劲道，收尾像武侠轻功般舒缓展开
      const spinP = 1 - Math.pow(1 - p, 2.15) * (1 - 0.35 * p);
      const ang = THREE.MathUtils.clamp(spinP, 0, 1) * Math.PI * 2;
      const cy = 0.74;
      // 团身权重在起滚 0..0.18 渐入、0.18..0.72 保持团身、0.72..1.0 平滑完全舒展回归基础姿态
      let tuck = 1;
      if (p < 0.18) tuck = Math.sin((p / 0.18) * Math.PI * 0.5);
      else if (p > 0.72) tuck = Math.cos(((p - 0.72) / 0.28) * Math.PI * 0.5);

      limbs.bodyRoot.rotation.set(ang, 0, 0);
      limbs.bodyRoot.position.set(0, cy - cy * Math.cos(ang), -cy * Math.sin(ang));
      limbs.upperBody.rotation.set(THREE.MathUtils.lerp(baseBodyX, 0.42, tuck), THREE.MathUtils.lerp(baseBodyY, lead * 0.08, tuck), 0);
      limbs.headGroup.rotation.set(THREE.MathUtils.lerp(baseHeadX, 0.32, tuck), 0, 0);

      // 不对称错落收膝（比僵硬并腿更有武侠轻功灵动感），尾段 100% 连续过渡回 basePose
      const tuckFLeg = -1.08, tuckBLeg = -0.68;
      const tuckFShin = 1.56, tuckBShin = 1.24;
      limbs.legL.rotation.set(THREE.MathUtils.lerp(legLX, lead > 0 ? tuckFLeg : tuckBLeg, tuck), 0, -0.05);
      limbs.legR.rotation.set(THREE.MathUtils.lerp(legRX, lead > 0 ? tuckBLeg : tuckFLeg, tuck), 0, 0.05);
      limbs.shinL.rotation.set(THREE.MathUtils.lerp(shinLX, lead > 0 ? tuckFShin : tuckBShin, tuck), 0, 0);
      limbs.shinR.rotation.set(THREE.MathUtils.lerp(shinRX, lead > 0 ? tuckBShin : tuckFShin, tuck), 0, 0);

      // 双臂在空中向后轻掠收拢，翻完自然舒展张开平衡
      limbs.armL.rotation.set(THREE.MathUtils.lerp(baseArmLX, 0.55, tuck), 0, THREE.MathUtils.lerp(-baseArmOut, -0.34, tuck));
      limbs.armR.rotation.set(THREE.MathUtils.lerp(baseArmRX, 0.55, tuck), 0, THREE.MathUtils.lerp(baseArmOut, 0.34, tuck));
      limbs.forearmL.rotation.set(THREE.MathUtils.lerp(baseForeX, -0.82, tuck), 0, 0.10);
      limbs.forearmR.rotation.set(THREE.MathUtils.lerp(baseForeX, -0.82, tuck), 0, -0.10);
      if (limbs.bandTailL && limbs.bandTailR) {
        limbs.bandTailL.rotation.x = 0.62;
        limbs.bandTailR.rotation.x = 0.62;
      }
      return;
    }

    limbs.bodyRoot.position.set(0, 0, 0);
    limbs.bodyRoot.rotation.set(0, 0, 0);
    limbs.upperBody.rotation.set(baseBodyX, baseBodyY, 0);
    limbs.headGroup.rotation.set(baseHeadX, 0, 0);
    limbs.legL.rotation.set(legLX, 0, -0.05);
    limbs.legR.rotation.set(legRX, 0, 0.05);
    limbs.shinL.rotation.set(shinLX, 0, 0);
    limbs.shinR.rotation.set(shinRX, 0, 0);
    limbs.armL.rotation.set(baseArmLX, 0, -baseArmOut);
    limbs.armR.rotation.set(baseArmRX, 0, baseArmOut);
    limbs.forearmL.rotation.set(baseForeX, 0, 0.08);
    limbs.forearmR.rotation.set(baseForeX, 0, -0.08);

    if (limbs.bandTailL && limbs.bandTailR) {
      const liftTail = THREE.MathUtils.clamp(-vy * 0.04, -0.18, 0.42);
      limbs.bandTailL.rotation.x = 0.22 + liftTail;
      limbs.bandTailR.rotation.x = 0.22 + liftTail;
    }
  }

  _applyLandSquashLimbs(limbs, k) {
    resetNeutralPose(limbs);
    limbs.bodyRoot.position.set(0, -0.12 * k, 0);
    limbs.upperBody.rotation.set(0.18 * k, 0, 0);
    limbs.headGroup.rotation.set(0.08 * k, 0, 0);
    limbs.legL.rotation.set(-0.46 * k, 0, -0.06 * k);
    limbs.legR.rotation.set(-0.46 * k, 0, 0.06 * k);
    limbs.shinL.rotation.set(0.92 * k, 0, 0);
    limbs.shinR.rotation.set(0.92 * k, 0, 0);
    limbs.armL.rotation.set(0.18 * k, 0, -0.34 * k);
    limbs.armR.rotation.set(0.18 * k, 0, 0.34 * k);
    limbs.forearmL.rotation.set(-0.42 * k, 0, 0);
    limbs.forearmR.rotation.set(-0.42 * k, 0, 0);
  }

  _canMoveHoriz(nx, nz, refY = this.position.y) {
    if (!this._inAnyBounds(nx, nz)) return false;
    if (this.isMoveZoneBlocked && this.isMoveZoneBlocked(this.position.x, this.position.z, nx, nz)) return false;
    const groundY = this.getGroundY ? this.getGroundY(nx, nz, refY) : 0.08;
    const isElevated = this.flyActive || this._onRoof || refY > groundY + 1.15;
    if (isElevated && typeof this.isElevatedBlocked === 'function') {
      return !this.isElevatedBlocked(this.position.x, this.position.z, nx, nz, refY);
    }
    return !this._blocked(nx, nz, refY);
  }

  _querySupportY(x, z, curY) {
    const groundY = this.getGroundY ? this.getGroundY(x, z, curY) : 0.08;
    if (typeof this.getRoofSupportY === 'function' && (this.flyActive || this._airborne || this._onRoof || curY > groundY + 0.30 || Math.abs(this.velY) > 0.05)) {
      const roofY = this.getRoofSupportY(x, z, curY);
      if (Number.isFinite(roofY) && roofY > groundY) {
        return { supportY: roofY, groundY, isRoof: roofY > groundY + 0.55 };
      }
    }
    return { supportY: groundY, groundY, isRoof: false };
  }

  // 弹跳状态脚下旋转气流特效（复用零 Shader 旋风贴图，站立/奔跑/跳跃全程稳定环绕鞋底）
  _updateBounceFootFx(dt) {
    const show = Boolean(this.bounceActive && !this.flyActive && !this.vehicle && !this.qteLocked);
    if (!show) {
      if (this._bounceFx) this._bounceFx.group.visible = false;
      return;
    }
    if (!this._bounceFx) {
      const A = getActionPropAssets();
      const grp = new THREE.Group();
      grp.name = 'Bounce_Foot_Airflow_FX';
      grp.position.set(0, 0.03, 0);
      const outer = new THREE.Mesh(A.bounceRingOuterGeo, A.bounceWindM);
      outer.position.y = 0.09;
      const outerSoft = new THREE.Mesh(A.bounceRingOuterGeo, A.bounceWindSoftM);
      outerSoft.position.y = 0.08;
      outerSoft.scale.set(1.06, 0.9, 1.06);
      const inner = new THREE.Mesh(A.bounceRingInnerGeo, A.bounceWindM);
      inner.position.y = 0.17;
      grp.add(outer, outerSoft, inner);
      const wisps = [];
      for (let i = 0; i < 6; i++) {
        const w = new THREE.Mesh(A.bounceWispGeo, A.bounceWispM);
        grp.add(w);
        wisps.push(w);
      }
      this.root.add(grp);
      this._bounceFx = { group: grp, outer, outerSoft, inner, wisps, t: 0 };
    }
    const fx = this._bounceFx;
    fx.group.visible = true;
    const airBoost = this._airborne ? (this._flipActive ? 2.15 : 1.55) : 1.0;
    fx.t += Math.min(0.08, Math.max(0, dt || 0)) * airBoost;
    const t = fx.t;
    const A = getActionPropAssets();
    if (A.bounceWindTex) A.bounceWindTex.offset.x = (t * 0.95) % 1;
    const pulse = 1.0 + Math.sin(t * 5.2) * 0.06 + (this._airborne ? 0.16 : 0);
    fx.outer.rotation.y = t * 4.4;
    fx.outer.scale.set(pulse, this._airborne ? 1.35 : 1.0, pulse);
    fx.outerSoft.rotation.y = -t * 3.1;
    fx.outerSoft.scale.set(pulse * 1.06, this._airborne ? 1.2 : 0.9, pulse * 1.06);
    fx.inner.rotation.y = -t * 5.8;
    fx.inner.scale.set(0.95 + Math.cos(t * 6.0) * 0.08 + (this._airborne ? 0.14 : 0), this._airborne ? 1.45 : 1.0, 0.95 + Math.cos(t * 6.0) * 0.08 + (this._airborne ? 0.14 : 0));
    fx.wisps.forEach((w, idx) => {
      const ph = (t * 1.35 + idx / 6) % 1;
      const ang = (idx / 6) * Math.PI * 2 + t * 3.6;
      const rad = 0.24 + (1 - ph) * 0.18 + (this._airborne ? 0.06 : 0);
      w.position.set(
        Math.cos(ang) * rad,
        0.04 + ph * (this._airborne ? 0.62 : 0.42),
        Math.sin(ang) * rad
      );
      const sy = Math.sin(ph * Math.PI) * (this._airborne ? 1.5 : 1.05);
      w.scale.set(0.85, Math.max(0.01, sy), 0.85);
      w.rotation.y = -ang;
    });
  }

  triggerSnowHit(sec = 2.6) {
    this._snowHitTimer = Math.max(this._snowHitTimer || 0, Math.max(0.4, Number(sec) || 2.6));
  }

  update(dt, keys, camera) {
    if (this.root && this.root.rotation.y !== 0) this.root.rotation.y = 0;
    this._updateFadingVehicles(dt);
    this._updateParkedPatrolBike(dt);
    this._updateBounceFootFx(dt);
    updateSmokeSmellWisps(this.human, !!(this._smokeSmellActive && !this.vehicle), dt);
    if (this._snowHitTimer > 0) {
      this._snowHitTimer = Math.max(0, this._snowHitTimer - dt);
    }
    if (this._noseCoverActive) {
      this._noseCoverT = (this._noseCoverT || 0) + Math.min(0.08, Math.max(0, dt || 0));
    }
    if (this.qteLocked) {
      updateAllCampus3DEmotes(camera, dt, this);
      return;
    }
    if (this.carryRole === 'partner') {
      this.isMoving = false;
      this._curSpeed = 0;
      updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    const camForward = this._camForward || (this._camForward = new THREE.Vector3());
    camera.getWorldDirection(camForward);
    camForward.y = 0;
    if (camForward.lengthSq() < 1e-4) camForward.set(0, 0, -1);
    camForward.normalize();
    const camRight = (this._camRight || (this._camRight = new THREE.Vector3())).set(-camForward.z, 0, camForward.x);

    let mx = 0, mz = 0;
    if (isActionKeyActive(keys, 'moveForward')) { mx += camForward.x; mz += camForward.z; }
    if (isActionKeyActive(keys, 'moveBack')) { mx -= camForward.x; mz -= camForward.z; }
    if (isActionKeyActive(keys, 'moveRight')) { mx += camRight.x; mz += camRight.z; }
    if (isActionKeyActive(keys, 'moveLeft')) { mx -= camRight.x; mz -= camRight.z; }

    let len = Math.hypot(mx, mz);
    let usingTouchJoy = false;
    if (len <= 0.01 && this.touchJoy && this.touchJoy.active && this.touchJoy.mag > 0) {
      mx = camRight.x * this.touchJoy.x + camForward.x * (-this.touchJoy.y);
      mz = camRight.z * this.touchJoy.x + camForward.z * (-this.touchJoy.y);
      len = Math.hypot(mx, mz);
      usingTouchJoy = len > 0.01;
    }
    let usingGoal = false;
    let goalDist = Infinity;
    let arriveRadius = 0.32;
    if (this.vehicle) {
      if (this.vehicle.isCar) {
        const cMeta = this.vehicle.carMeta || getCarKindMeta(this.vehicle.carKind);
        arriveRadius = Math.max(0.90, (cMeta.wid || 1.84) * 0.52);
      } else {
        arriveRadius = 0.55;
      }
    }
    if (len > 0.01) {
      if (this.moveGoal) this.clearMoveGoal();
    } else if (this.moveGoal) {
      const gx = this.moveGoal.x - this.position.x;
      const gz = this.moveGoal.z - this.position.z;
      goalDist = Math.hypot(gx, gz);
      if (goalDist <= arriveRadius) {
        this.clearMoveGoal();
      } else {
        mx = gx;
        mz = gz;
        len = goalDist;
        usingGoal = true;
      }
    }

    this.isMoving = len > 0.01;
    const isSprinting =
      isActionKeyActive(keys, 'sprint') ||
      keys.has('SprintActive') ||
      (usingTouchJoy && this.touchJoy.running) ||
      (usingGoal && !!(this.moveGoal && this.moveGoal.sprint));
    this.isSprintingNow = isSprinting;

    if (this.vehicle) {
      const v = this.vehicle;
      if (v.isPassenger) {
        this.isMoving = false;
        this._curSpeed = 0;
        this._signedVel = 0;
        updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      const kbFwd = isActionKeyActive(keys, 'moveForward') ? 1 : 0;
      const kbBack = isActionKeyActive(keys, 'moveBack') ? 1 : 0;
      const kbSteer = (isActionKeyActive(keys, 'moveLeft') ? 1 : 0) - (isActionKeyActive(keys, 'moveRight') ? 1 : 0);
      let throttleFwd = kbFwd;
      let throttleBack = kbBack;
      let steerInput = kbSteer;
      if (!kbFwd && !kbBack && kbSteer === 0 && this.touchJoy && this.touchJoy.active) {
        const jx = this.touchJoy.x;
        const jy = this.touchJoy.y;
        throttleFwd = jy < -0.10 ? THREE.MathUtils.clamp((-jy - 0.10) / 0.90, 0, 1) : 0;
        throttleBack = jy > 0.24 ? THREE.MathUtils.clamp((jy - 0.24) / 0.76, 0, 1) : 0;
        const absJx = Math.abs(jx);
        if (absJx > 0.15) {
          const tSteer = THREE.MathUtils.clamp((absJx - 0.15) / 0.85, 0, 1);
          steerInput = -Math.sign(jx) * Math.pow(tSteer, 1.35);
        }
      }
      const useChaseInput = !!(this.vehicleChaseMode && !usingGoal);

      if (v.isCar) {
        const meta = v.carMeta || getCarKindMeta(v.carKind);
        // 载具拥有独立物理速度段（不受步行快/慢档扭曲），汽车巡航即超越电瓶车冲刺，满油推背感明确领先
        const cruiseSpeed = meta.cruise;
        const boostSpeed = meta.boost;
        const baseVehTarget = isSprinting ? boostSpeed : cruiseSpeed;
        const targetSpeed = (useChaseInput && throttleFwd > 0 && throttleFwd < 0.98)
          ? baseVehTarget * THREE.MathUtils.lerp(0.38, 1.0, throttleFwd)
          : baseVehTarget;

        const prevSigned = this._signedVel;
        const prevSpeed = this._curSpeed;
        let moveDirX = Math.sin(this.facingYaw);
        let moveDirZ = Math.cos(this.facingYaw);
        let steerTarget = 0;
        let yawRate = 0;
        let reversing = false;
        let braking = false;

        if (useChaseInput) {
          const maxRev = 10.0;
          if (throttleFwd && !throttleBack) {
            if (this._signedVel < -0.4) {
              this._signedVel = Math.min(0, this._signedVel + 42 * dt);
              braking = true;
            } else if (this._signedVel < 0.05) {
              this._signedVel = Math.min(targetSpeed, 6.2);
            } else {
              this._signedVel += (targetSpeed - this._signedVel) * (1 - Math.exp(-5.8 * dt));
            }
          } else if (throttleBack && !throttleFwd) {
            if (this._signedVel > 0.6) {
              this._signedVel = Math.max(0, this._signedVel - 46 * dt);
              braking = true;
            } else {
              reversing = true;
              braking = true;
              if (this._signedVel > -0.05) this._signedVel = -Math.min(maxRev, 4.0);
              else this._signedVel += (-maxRev - this._signedVel) * (1 - Math.exp(-5.4 * dt));
            }
          } else if (steerInput !== 0 && Math.abs(this._signedVel) < 0.8) {
            // 原地仅按左右转向时轻柔怠速蠕行转向，出库丝滑不卡手
            this._signedVel += (4.8 - this._signedVel) * (1 - Math.exp(-6.0 * dt));
          } else {
            this._signedVel *= Math.exp(-5.8 * dt);
            if (Math.abs(this._signedVel) < 0.25) this._signedVel = 0;
            if (Math.abs(this._signedVel) > 1.4) braking = true;
          }

          if (this._signedVel < -0.05) reversing = true;
          this._curSpeed = Math.abs(this._signedVel);
          this.isMoving = this._curSpeed > 0.05 || steerInput !== 0;

          const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
          const steerDir = this._signedVel < -0.25 ? -steerInput : steerInput;
          const baseTurn = meta.turnRate * 0.36;
          const turnScale = (0.62 + 0.38 * Math.min(1, this._curSpeed / 4.5)) * (1 - 0.30 * speedRatio);
          yawRate = steerInput !== 0 ? (steerDir * baseTurn * turnScale) : 0;
          this.facingYaw += yawRate * dt;
          steerTarget = steerInput * 0.44;
          const sign = this._signedVel < 0 ? -1 : 1;
          moveDirX = Math.sin(this.facingYaw) * sign;
          moveDirZ = Math.cos(this.facingYaw) * sign;
        } else if (this.isMoving) {
          const wantX = mx / len;
          const wantZ = mz / len;
          const targetYaw = Math.atan2(wantX, wantZ);
          let angleDiff = targetYaw - this.facingYaw;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          const absAng = Math.abs(angleDiff);

          let useReverse = false;
          if (usingGoal && this.moveGoal) {
            const gMode = this.moveGoal.mode;
            if (gMode === 'rev') {
              useReverse = absAng > 1.35;
              if (!useReverse) this.moveGoal.mode = 'fwd';
            } else if (gMode === 'fwd') {
              useReverse = absAng > 2.35 && goalDist < 9.5 && this._curSpeed < 5.5;
              if (useReverse) this.moveGoal.mode = 'rev';
            } else {
              useReverse = absAng > 2.15 && (goalDist < 12.0 || this._curSpeed < 5.5);
              this.moveGoal.mode = useReverse ? 'rev' : 'fwd';
            }
          } else {
            useReverse = absAng > 2.25 && this._curSpeed < 7.5;
          }

          // 鼠标点地目标专用：按剩余距离做平方根制动减速 + 按航向角偏差与转弯半径限速，彻底杜绝近距绕圈打转
          let goalSpeedCap = targetSpeed;
          if (usingGoal) {
            const remDist = Math.max(0, goalDist - arriveRadius * 0.5);
            const approachCap = Math.max(2.0, Math.sqrt(2 * 6.5 * remDist));
            goalSpeedCap = Math.min(goalSpeedCap, approachCap);
            const headingErr = useReverse ? Math.max(0, Math.PI - absAng) : absAng;
            if (headingErr > 0.22) {
              const alignScale = THREE.MathUtils.clamp(Math.cos(headingErr * 0.78), 0.20, 1.0);
              const turnCircleCap = Math.max(1.8, goalDist * meta.turnRate * 0.36 * alignScale);
              goalSpeedCap = Math.min(goalSpeedCap, turnCircleCap);
            }
          }

          if (useReverse) {
            reversing = true;
            const revTarget = Math.min(goalSpeedCap, 10.5);
            const revRate = (usingGoal && revTarget < this._curSpeed) ? 14.5 : 6.5;
            if (this._curSpeed < 0.01) this._curSpeed = Math.min(revTarget, 4.0);
            else this._curSpeed += (revTarget - this._curSpeed) * (1 - Math.exp(-revRate * dt));
            const revYaw = targetYaw + Math.PI;
            const nextYaw = smoothYaw(this.facingYaw, revYaw, dt * (meta.turnRate * 0.85));
            let dYaw = nextYaw - this.facingYaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            yawRate = dYaw / Math.max(dt, 1e-4);
            steerTarget = THREE.MathUtils.clamp(-dYaw * 6.5, -0.45, 0.45);
            this.facingYaw = nextYaw;
            moveDirX = wantX;
            moveDirZ = wantZ;
            this._signedVel = -this._curSpeed;
          } else {
            const effTarget = goalSpeedCap;
            const spdRate = (usingGoal && effTarget < this._curSpeed) ? 14.5 : 5.8;
            if (this._curSpeed < 0.01) {
              this._curSpeed = Math.min(effTarget, 4.8);
            } else {
              this._curSpeed += (effTarget - this._curSpeed) * (1 - Math.exp(-spdRate * dt));
            }
            const turnBoost = usingGoal
              ? (absAng > 0.65 ? 1.35 : 1.05)
              : (absAng > 1.0 ? 1.25 : 1.0);
            const nextYaw = smoothYaw(this.facingYaw, targetYaw, dt * meta.turnRate * turnBoost);
            let dYaw = nextYaw - this.facingYaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            yawRate = dYaw / Math.max(dt, 1e-4);
            steerTarget = THREE.MathUtils.clamp(angleDiff * 0.65, -0.46, 0.46);
            this.facingYaw = nextYaw;
            const headBlend = usingGoal
              ? (absAng < 0.45 ? 0.55 : 0.78)
              : (absAng < 0.55 ? 0.85 : 0.68);
            moveDirX = Math.sin(this.facingYaw) * headBlend + wantX * (1 - headBlend);
            moveDirZ = Math.cos(this.facingYaw) * headBlend + wantZ * (1 - headBlend);
            const mLen = Math.hypot(moveDirX, moveDirZ) || 1;
            moveDirX /= mLen;
            moveDirZ /= mLen;
            this._signedVel = this._curSpeed;
          }
        } else {
          this._curSpeed *= Math.exp(-6.5 * dt);
          if (this._curSpeed < 0.30) this._curSpeed = 0;
          this._signedVel = this._curSpeed;
        }

        const accel = useChaseInput
          ? ((this._signedVel - prevSigned) / Math.max(dt, 1e-4))
          : ((this._curSpeed - prevSpeed) / Math.max(dt, 1e-4));
        braking = braking || reversing || (!this.isMoving && this._curSpeed > 1.2) || accel < -4.0;
        v.isBraking = braking;
        v.steerAngle += (steerTarget - v.steerAngle) * (1 - Math.exp(-12 * dt));
        const targetRoll = THREE.MathUtils.clamp(yawRate * 0.016, -0.062, 0.062) * Math.min(1, this._curSpeed / 10);
        const targetPitch = THREE.MathUtils.clamp(-accel * 0.0038, -0.038, 0.048);
        v.bodyRoll += (targetRoll - v.bodyRoll) * (1 - Math.exp(-10 * dt));
        v.bodyPitch += (targetPitch - v.bodyPitch) * (1 - Math.exp(-10 * dt));

        let signedMoved = 0;
        if (this._curSpeed > 0.01) {
          const prevX = this.position.x;
          const prevZ = this.position.z;
          const totalDist = usingGoal ? Math.min(this._curSpeed * dt, goalDist) : (this._curSpeed * dt);
          const subSteps = Math.max(1, Math.ceil(totalDist / 0.20));
          const stepX = (moveDirX * totalDist) / subSteps;
          const stepZ = (moveDirZ * totalDist) / subSteps;
          for (let s = 0; s < subSteps; s++) {
            const nx = this.position.x + stepX;
            if (!this._blocked(nx, this.position.z)) this.position.x = nx;
            const nz = this.position.z + stepZ;
            if (!this._blocked(this.position.x, nz)) this.position.z = nz;
          }
          const dx = this.position.x - prevX;
          const dz = this.position.z - prevZ;
          const fwdX = Math.sin(this.facingYaw);
          const fwdZ = Math.cos(this.facingYaw);
          signedMoved = dx * fwdX + dz * fwdZ;
          const movedMag = Math.hypot(dx, dz);
          if (movedMag < Math.min(0.015, totalDist * 0.12)) {
            if (usingGoal) {
              this._goalStuckTimer += dt;
              if (this._goalStuckTimer > 0.48) {
                this.clearMoveGoal();
                this.isMoving = false;
                this._curSpeed = 0;
                this._signedVel = 0;
              }
            } else if (!this.isMoving) {
              this._curSpeed = 0;
              this._signedVel = 0;
            }
          } else if (usingGoal && this.moveGoal) {
            this._goalStuckTimer = 0;
            const newDist = Math.hypot(this.moveGoal.x - this.position.x, this.moveGoal.z - this.position.z);
            if (newDist <= arriveRadius) {
              this.clearMoveGoal();
            } else if (newDist < (this.moveGoal.bestDist ?? Infinity) - 0.08) {
              this.moveGoal.bestDist = newDist;
              this.moveGoal.noProgressTimer = 0;
            } else {
              this.moveGoal.noProgressTimer = (this.moveGoal.noProgressTimer || 0) + dt;
              const limit = newDist > 6.0 ? 1.4 : 0.95;
              if (this.moveGoal.noProgressTimer > limit) {
                this.clearMoveGoal();
                this.isMoving = false;
              }
            }
          }
        }

        v.ctrl.updateMotion(signedMoved, v.steerAngle, v.bodyRoll, v.bodyPitch, braking);

        const targetY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
        this.position.y += (targetY - this.position.y) * Math.min(1, dt * 24);
        this.jumpY = 0;
        this.velY = 0;

        this.root.position.set(this.position.x, this.position.y, this.position.z);
        v.ctrl.group.position.set(0, 0, 0);
        v.ctrl.group.rotation.set(0, this.facingYaw, 0);
        if (this.human.visible) this.human.visible = false;
        if (this.silhouette && this.silhouette.visible) this.silhouette.visible = false;
        updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      // 自行车 / 电瓶车 / 执勤电摩独立物理速度段（不受步行档缩放，层级分明：自行车 14.5/19.5 < 电瓶车 21.5/28.0 < 执勤电摩 23.0/30.0 < 汽车 29~42.5）
      const cruiseSpeed = v.isScooter ? (v.policeLivery ? 23.0 : 21.5) : 14.5;
      const boostSpeed = v.isScooter ? (v.policeLivery ? 30.0 : 28.0) : 19.5;
      const baseBikeTarget = isSprinting ? boostSpeed : cruiseSpeed;
      const targetSpeed = (useChaseInput && throttleFwd > 0 && throttleFwd < 0.98)
        ? baseBikeTarget * THREE.MathUtils.lerp(0.40, 1.0, throttleFwd)
        : baseBikeTarget;

      let dirX = Math.sin(this.facingYaw);
      let dirZ = Math.cos(this.facingYaw);
      let targetLean = 0;

      if (useChaseInput) {
        const maxRev = v.isScooter ? 5.2 : 4.0;
        if (throttleFwd && !throttleBack) {
          if (this._signedVel < -0.25) {
            this._signedVel = Math.min(0, this._signedVel + 34 * dt);
          } else if (this._signedVel < 0.05) {
            this._signedVel = Math.min(targetSpeed, v.isScooter ? 6.8 : 4.8);
          } else {
            const accelRate = v.isScooter ? 10.5 : 7.6;
            this._signedVel += (targetSpeed - this._signedVel) * (1 - Math.exp(-accelRate * dt));
          }
        } else if (throttleBack && !throttleFwd) {
          if (this._signedVel > 0.45) {
            this._signedVel = Math.max(0, this._signedVel - 36 * dt);
          } else {
            this._signedVel += (-maxRev - this._signedVel) * (1 - Math.exp(-7.2 * dt));
          }
        } else if (steerInput !== 0 && Math.abs(this._signedVel) < 0.6) {
          this._signedVel += (3.8 - this._signedVel) * (1 - Math.exp(-7.5 * dt));
        } else {
          this._signedVel *= Math.exp(-9.0 * dt);
          if (Math.abs(this._signedVel) < 0.25) this._signedVel = 0;
        }

        this._curSpeed = Math.abs(this._signedVel);
        this.isMoving = this._curSpeed > 0.05 || steerInput !== 0;

        const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
        const steerDir = this._signedVel < -0.2 ? -steerInput : steerInput;
        const baseTurn = v.isScooter ? 2.55 : 2.75;
        const yawRate = steerInput !== 0 ? (steerDir * baseTurn * (1 - 0.18 * speedRatio)) : 0;
        this.facingYaw += yawRate * dt;
        targetLean = THREE.MathUtils.clamp(-yawRate * 0.085, -0.22, 0.22) * Math.min(1, this._curSpeed / 5.0);
        const sign = this._signedVel < 0 ? -1 : 1;
        dirX = Math.sin(this.facingYaw) * sign;
        dirZ = Math.cos(this.facingYaw) * sign;
      } else if (this.isMoving) {
        let bikeTarget = targetSpeed;
        if (usingGoal) {
          const remDist = Math.max(0, goalDist - arriveRadius * 0.5);
          bikeTarget = Math.min(bikeTarget, Math.max(2.0, Math.sqrt(2 * 8.0 * remDist)));
        }
        const accelRate = (usingGoal && bikeTarget < this._curSpeed) ? 14.0 : (v.isScooter ? 10.5 : 7.6);
        if (this._curSpeed < 0.01) {
          this._curSpeed = Math.min(bikeTarget, v.isScooter ? 6.8 : 4.8);
        } else {
          this._curSpeed += (bikeTarget - this._curSpeed) * (1 - Math.exp(-accelRate * dt));
        }
        this._signedVel = this._curSpeed;
        dirX = mx / len;
        dirZ = mz / len;
        const targetYaw = Math.atan2(dirX, dirZ);
        const turnRate = v.isScooter ? 9.5 : 10.5;
        const nextYaw = smoothYaw(this.facingYaw, targetYaw, dt * turnRate);
        let dYaw = nextYaw - this.facingYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const yawRate = dYaw / Math.max(dt, 1e-4);
        targetLean = THREE.MathUtils.clamp(-yawRate * 0.045, -0.22, 0.22) * Math.min(1, this._curSpeed / 6.5);
        this.facingYaw = nextYaw;
      } else {
        this._curSpeed *= Math.exp(-9.5 * dt);
        if (this._curSpeed < 0.28) this._curSpeed = 0;
        this._signedVel = this._curSpeed;
      }

      v.steerLean += (targetLean - v.steerLean) * (1 - Math.exp(-12 * dt));

      let signedMoved = 0;
      if (this._curSpeed > 0.01) {
        const prevX = this.position.x;
        const prevZ = this.position.z;
        const totalDist = usingGoal ? Math.min(this._curSpeed * dt, goalDist) : (this._curSpeed * dt);
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.20));
        const stepX = (dirX * totalDist) / subSteps;
        const stepZ = (dirZ * totalDist) / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const nx = this.position.x + stepX;
          if (!this._blocked(nx, this.position.z)) this.position.x = nx;
          const nz = this.position.z + stepZ;
          if (!this._blocked(this.position.x, nz)) this.position.z = nz;
        }
        const dx = this.position.x - prevX;
        const dz = this.position.z - prevZ;
        const fwdX = Math.sin(this.facingYaw);
        const fwdZ = Math.cos(this.facingYaw);
        signedMoved = dx * fwdX + dz * fwdZ;
        const movedMag = Math.hypot(dx, dz);
        if (movedMag < Math.min(0.015, totalDist * 0.12)) {
          if (usingGoal) {
            this._goalStuckTimer += dt;
            if (this._goalStuckTimer > 0.42) {
              this.clearMoveGoal();
              this.isMoving = false;
              this._curSpeed = 0;
              this._signedVel = 0;
            }
          } else if (!this.isMoving) {
            this._curSpeed = 0;
            this._signedVel = 0;
          }
        } else if (usingGoal && this.moveGoal) {
          this._goalStuckTimer = 0;
          const newDist = Math.hypot(this.moveGoal.x - this.position.x, this.moveGoal.z - this.position.z);
          if (newDist <= arriveRadius) {
            this.clearMoveGoal();
          } else if (newDist < (this.moveGoal.bestDist ?? Infinity) - 0.08) {
            this.moveGoal.bestDist = newDist;
            this.moveGoal.noProgressTimer = 0;
          } else {
            this.moveGoal.noProgressTimer = (this.moveGoal.noProgressTimer || 0) + dt;
            if (this.moveGoal.noProgressTimer > 1.0) {
              this.clearMoveGoal();
              this.isMoving = false;
            }
          }
        }
      }

      if (!v.isScooter && this.isMoving && Math.abs(signedMoved) > 1e-4) {
        v.crankPhase = (v.crankPhase + Math.max(0, signedMoved) * 3.1) % (Math.PI * 200);
      }
      v.ctrl.updateMotion(signedMoved, v.crankPhase);

      const targetY = this.getGroundY ? this.getGroundY(this.position.x, this.position.z, this.position.y) : 0.08;
      this.position.y += (targetY - this.position.y) * Math.min(1, dt * 24);
      this.jumpY = 0;
      this.velY = 0;

      this.root.position.set(this.position.x, this.position.y, this.position.z);
      v.ctrl.group.position.set(0, 0, 0);
      v.ctrl.group.rotation.set(0, this.facingYaw, v.steerLean);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, v.steerLean);

      const speedRatio = THREE.MathUtils.clamp(this._curSpeed / Math.max(1, targetSpeed), 0, 1);
      const limbs = this.human.userData.limbs;
      applyRidePose(limbs, v.isScooter, v.crankPhase, speedRatio, { steerLean: v.steerLean, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, v.steerLean);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) {
          applyRidePose(sLimbs, v.isScooter, v.crankPhase, speedRatio, { steerLean: v.steerLean, isSilhouette: true });
        }
      }
      updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    const effSprint = isSprinting && !this.walkOnly;
    const joyWalkScale = (usingTouchJoy && !effSprint)
      ? THREE.MathUtils.lerp(0.38, 1.0, Math.pow(THREE.MathUtils.clamp(this.touchJoy.mag, 0, 1), 0.85))
      : 1.0;
    const targetSpeed = (effSprint ? this.runSpeed : this.walkSpeed) * joyWalkScale;

    // 1) 吸烟 10s / 昏倒 5s 动作锁定期间：禁止移动与起跳，仅完成自然重力落体并播放姿态
    if (this.patrolLocked) {
      this.clearMoveGoal();
      this.isMoving = false;
      this._curSpeed = 0;
      const { supportY, groundY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
      if (this.position.y > supportY + 0.08 || this.velY > 0) {
        this.velY = Math.max(-36, this.velY - 26.0 * dt);
        this.position.y += this.velY * dt;
        if (this.position.y <= supportY) {
          this.position.y = supportY;
          this.velY = 0;
          this._airborne = false;
          this._onRoof = isRoof;
          this._fallPeakY = supportY;
        }
      } else {
        this.position.y += (supportY - this.position.y) * Math.min(1, dt * 24);
        this.velY = 0;
        this._airborne = false;
        this._onRoof = isRoof;
        this._fallPeakY = this.position.y;
      }
      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      this.actionTime += dt;
      const lockAct = this.activeAction || 'faint';
      const limbs = this.human.userData.limbs;
      applyActionPose(limbs, lockAct, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: false });
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) applyActionPose(sLimbs, lockAct, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: true });
      }
      updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    // 2) 起飞模式（Space 爬升 / C 或 Q 或 Ctrl 降落，可飞越楼宇并平稳降落到任意房顶走动）
    if (this.flyActive) {
      if (this.skating) this._resetSkating(true);
      this._flyTime += dt;
      const flySpeed = effSprint ? 27.0 : 18.0;
      if (this.isMoving) {
        mx /= len;
        mz /= len;
        const totalDist = usingGoal ? Math.min(flySpeed * dt, goalDist) : (flySpeed * dt);
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.30));
        const stepX = (mx * totalDist) / subSteps;
        const stepZ = (mz * totalDist) / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const nx = this.position.x + stepX;
          if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
          const nz = this.position.z + stepZ;
          if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
        }
        this.facingYaw = smoothYaw(this.facingYaw, Math.atan2(mx, mz), dt * 13);
      }
      const wantUp = keys.has('Space') || keys.has('FlyUp');
      const wantDown = keys.has('KeyC') || keys.has('KeyQ') || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('FlyDown');
      const vyFly = (wantUp ? 11.0 : 0) - (wantDown ? 11.0 : 0);
      const { supportY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
      const rawNextY = this.position.y + vyFly * dt;
      const nextY = THREE.MathUtils.clamp(rawNextY, supportY, 55.0);
      this.position.y = nextY;
      this.velY = 0;
      this._fallPeakY = nextY;
      this._airborne = nextY > supportY + 0.15;
      this._onRoof = !this._airborne && isRoof;

      // 下降触达最低落点（地面或屋顶）时自动平稳落地并结束飞行，不继续空耗飞行时间
      if (wantDown && !wantUp && rawNextY <= supportY + 0.02) {
        this.flyActive = false;
        this.position.y = supportY;
        this._airborne = false;
        this._onRoof = isRoof;
        this._fallPeakY = supportY;
        keys.delete('FlyDown');
        keys.delete('FlyUp');
        this.root.position.set(this.position.x, this.position.y, this.position.z);
        this.human.position.set(0, 0, 0);
        this.human.rotation.set(0, this.facingYaw, 0);
        resetNeutralPose(this.human.userData.limbs);
        if (this.silhouette?.userData?.limbs) resetNeutralPose(this.silhouette.userData.limbs);
        if (typeof this.onActionChange === 'function') {
          try { this.onActionChange(this.getNetworkAction()); } catch {}
        }
        if (typeof this.onFlyAutoLand === 'function') {
          try { this.onFlyAutoLand(isRoof); } catch {}
        }
        updateAllCampus3DEmotes(camera, dt, this);
        return;
      }

      this.root.position.set(this.position.x, this.position.y, this.position.z);
      this.human.position.set(0, 0, 0);
      this.human.rotation.set(0, this.facingYaw, 0);
      const limbs = this.human.userData.limbs;
      applyActionPose(limbs, 'fly', this._flyTime, { isSilhouette: false });
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', true);
      if (this.silhouette) {
        this.silhouette.position.set(0, 0, 0);
        this.silhouette.rotation.set(0, this.facingYaw, 0);
        const sLimbs = this.silhouette.userData.limbs;
        if (sLimbs) {
          applyActionPose(sLimbs, 'fly', this._flyTime, { isSilhouette: true });
          if (this.carryRole === 'leader') applyHandHoldOverlay(sLimbs, 'leader', true);
        }
      }
      updateAllCampus3DEmotes(camera, dt, this);
      return;
    }

    // 3) 绿园结冰滑冰自动检测与惯性物理（踏上冰面自动切换冰刀滑行：推蹬加速 / 松键优雅滑行 / 弯道压弯漂移 / 反向冰刀急刹）
    if (this._jumpBuffer > 0) this._jumpBuffer = Math.max(0, this._jumpBuffer - dt);
    if (this._airBoostTimer > 0) this._airBoostTimer = Math.max(0, this._airBoostTimer - dt);
    if (this._skateSpinTimer > 0) this._skateSpinTimer = Math.max(0, this._skateSpinTimer - dt);

    const onIceNow = !!(
      this.isOnFrozenIce &&
      !this.vehicle &&
      !this.flyActive &&
      !this.patrolLocked &&
      (this._airborne ? this.skating : this.position.y <= -0.15) &&
      this.isOnFrozenIce(this.position.x, this.position.z, this.position.y)
    );
    if (onIceNow !== this.skating) {
      this.skating = onIceNow;
      if (this.skating) {
        const initSpd = Math.max(this._curSpeed, this.isMoving ? 3.2 : 0);
        this._skateVx = Math.sin(this.facingYaw) * initSpd;
        this._skateVz = Math.cos(this.facingYaw) * initSpd;
        this._skateLean = 0;
        this._skateStopping = false;
        this._skateCoasting = false;
      } else {
        this._skateVx = 0;
        this._skateVz = 0;
        this._skateLean = 0;
        this._skateStopping = false;
        this._skateCoasting = false;
        this._skateSpinTimer = 0;
        setIceSkatesVisible(this.human?.userData?.limbs, false);
      }
      if (typeof this.onSkateStateChange === 'function') {
        try { this.onSkateStateChange(this.skating); } catch {}
      }
      if (typeof this.onActionChange === 'function') {
        try { this.onActionChange(this.getNetworkAction()); } catch {}
      }
    }

    if (this.skating) {
      const hasInput = this.isMoving && len > 0.01;
      const inX = hasInput ? mx / len : 0;
      const inZ = hasInput ? mz / len : 0;
      const maxSkateSpd = (effSprint ? 9.4 : 6.6) * joyWalkScale;
      let curSpd = Math.hypot(this._skateVx, this._skateVz);
      this._skateStopping = false;
      this._skateCoasting = false;
      let targetLean = 0;

      if (hasInput) {
        if (curSpd > 0.25) {
          const vDirX = this._skateVx / curSpd;
          const vDirZ = this._skateVz / curSpd;
          const align = vDirX * inX + vDirZ * inZ;
          const crossY = vDirX * inZ - vDirZ * inX;
          if (align < -0.35 && curSpd > 2.0) {
            // 反向急刹（Hockey Stop）：强力冰刀侧切制动
            this._skateStopping = true;
            const brake = Math.min(curSpd, 14.8 * dt);
            this._skateVx -= vDirX * brake;
            this._skateVz -= vDirZ * brake;
            targetLean = THREE.MathUtils.clamp(-Math.sign(crossY || 1) * 0.30, -0.34, 0.34);
          } else {
            // 推蹬加速 + 冰刀压弯弧线转向（保留一定漂移甩尾乐趣，不会生硬直角折弯）
            const accel = effSprint ? 13.5 : 10.2;
            const grip = Math.min(1, dt * (effSprint ? 3.2 : 2.8));
            const desiredVx = inX * maxSkateSpd;
            const desiredVz = inZ * maxSkateSpd;
            const blendVx = this._skateVx + (desiredVx - this._skateVx) * grip;
            const blendVz = this._skateVz + (desiredVz - this._skateVz) * grip;
            const dvx = blendVx - this._skateVx;
            const dvz = blendVz - this._skateVz;
            const dvMag = Math.hypot(dvx, dvz);
            const maxDv = accel * dt + curSpd * grip * 0.72;
            if (dvMag > maxDv && dvMag > 1e-5) {
              this._skateVx += (dvx / dvMag) * maxDv;
              this._skateVz += (dvz / dvMag) * maxDv;
            } else {
              this._skateVx = blendVx;
              this._skateVz = blendVz;
            }
            targetLean = THREE.MathUtils.clamp(-crossY * Math.min(1, curSpd / 4.2) * 0.38, -0.34, 0.34);
          }
        } else {
          // 起步第一脚推冰
          const kickSpd = Math.min(maxSkateSpd, curSpd + (effSprint ? 11.5 : 9.0) * dt);
          this._skateVx = inX * kickSpd;
          this._skateVz = inZ * kickSpd;
        }
        curSpd = Math.hypot(this._skateVx, this._skateVz);
        if (curSpd > maxSkateSpd) {
          const cap = maxSkateSpd / curSpd;
          this._skateVx *= cap;
          this._skateVz *= cap;
          curSpd = maxSkateSpd;
        }
      } else if (curSpd > 0.14) {
        // 松开方向键后顺滑惯性滑行（低冰面阻尼，自然往前再滑 3~5 米缓缓停稳）
        this._skateCoasting = curSpd > 0.42;
        const glideDrag = Math.exp(-1.18 * dt);
        this._skateVx *= glideDrag;
        this._skateVz *= glideDrag;
        curSpd = Math.hypot(this._skateVx, this._skateVz);
        if (curSpd < 0.14) {
          this._skateVx = 0;
          this._skateVz = 0;
          curSpd = 0;
          this._skateCoasting = false;
        }
      } else {
        this._skateVx = 0;
        this._skateVz = 0;
        curSpd = 0;
      }

      this._skateLean += (targetLean - this._skateLean) * Math.min(1, dt * 8.5);
      this._curSpeed = curSpd;
      this._airVelX = this._skateVx;
      this._airVelZ = this._skateVz;
      this.isMoving = curSpd > 0.15;

      if (curSpd > 0.05) {
        const prevX = this.position.x;
        const prevZ = this.position.z;
        const totalDist = usingGoal ? Math.min(curSpd * dt, goalDist) : (curSpd * dt);
        const dirX = this._skateVx / curSpd;
        const dirZ = this._skateVz / curSpd;
        const subSteps = Math.max(1, Math.ceil(totalDist / 0.18));
        const stepX = (dirX * totalDist) / subSteps;
        const stepZ = (dirZ * totalDist) / subSteps;
        let hitX = false;
        let hitZ = false;
        for (let s = 0; s < subSteps; s++) {
          const nx = this.position.x + stepX;
          if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
          else hitX = true;
          const nz = this.position.z + stepZ;
          if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
          else hitZ = true;
        }
        if (hitX) this._skateVx *= 0.18;
        if (hitZ) this._skateVz *= 0.18;
        const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        if (usingGoal && moved < Math.min(0.015, totalDist * 0.12)) {
          this._goalStuckTimer += dt;
          if (this._goalStuckTimer > 0.42) {
            this.clearMoveGoal();
            this._skateVx = 0;
            this._skateVz = 0;
            this._curSpeed = 0;
            this.isMoving = false;
          }
        } else if (usingGoal) {
          this._goalStuckTimer = 0;
        }
        if (curSpd > 0.25) {
          const glideYaw = Math.atan2(this._skateVx, this._skateVz);
          this.facingYaw = smoothYaw(this.facingYaw, glideYaw, dt * (this._skateStopping ? 6.0 : 10.0));
        }
        this._skatePhase += dt * (2.6 + curSpd * 0.72);
      }
    } else if (this.isMoving) {
      const flipBoostMul = (this._airborne && this._airBoostTimer > 0)
        ? (1 + 0.58 * Math.min(1, this._airBoostTimer / 0.36))
        : 1.0;
      const effTargetSpeed = targetSpeed * flipBoostMul;
      if (this._curSpeed < 0.01) {
        this._curSpeed = Math.min(effTargetSpeed, this.walkSpeed * flipBoostMul);
      } else {
        this._curSpeed += (effTargetSpeed - this._curSpeed) * (1 - Math.exp(-14 * dt));
      }
      const speed = this._curSpeed;
      mx /= len;
      mz /= len;
      this._airVelX = mx * speed;
      this._airVelZ = mz * speed;
      // 子步推进（每步 ≤ 0.20m）：地面防穿透细栏杆；高空/房顶走动按高程自由跨越并允许走出房顶边缘坠落
      const prevX = this.position.x;
      const prevZ = this.position.z;
      const totalDist = usingGoal ? Math.min(speed * dt, goalDist) : (speed * dt);
      const subSteps = Math.max(1, Math.ceil(totalDist / 0.20));
      const stepX = (mx * totalDist) / subSteps;
      const stepZ = (mz * totalDist) / subSteps;
      for (let s = 0; s < subSteps; s++) {
        const nx = this.position.x + stepX;
        if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
        const nz = this.position.z + stepZ;
        if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
      }
      if (usingGoal) {
        const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        if (moved < Math.min(0.015, totalDist * 0.12)) {
          this._goalStuckTimer += dt;
          if (this._goalStuckTimer > 0.42) {
            this.clearMoveGoal();
            this.isMoving = false;
            this._curSpeed = 0;
          }
        } else {
          this._goalStuckTimer = 0;
        }
      }
      if (this.isMoving) {
        this.facingYaw = smoothYaw(this.facingYaw, Math.atan2(mx, mz), dt * 15);
        const strideMul = THREE.MathUtils.clamp(speed / (effSprint ? 6.8 : 3.6), 0.55, 1.45);
        this.walkPhase += dt * (effSprint ? 10.2 : 6.8) * strideMul;
      }
    } else if (this._airborne && (Math.abs(this._airVelX) > 0.15 || Math.abs(this._airVelZ) > 0.15)) {
      // 空中短暂松开方向键时保留剑网3/魔兽式自然惯性前滑，避免半空急停发僵
      const decay = Math.exp(-3.4 * dt);
      this._airVelX *= decay;
      this._airVelZ *= decay;
      const airDist = Math.hypot(this._airVelX, this._airVelZ) * dt;
      const subSteps = Math.max(1, Math.ceil(airDist / 0.20));
      const stepX = (this._airVelX * dt) / subSteps;
      const stepZ = (this._airVelZ * dt) / subSteps;
      for (let s = 0; s < subSteps; s++) {
        const nx = this.position.x + stepX;
        if (this._canMoveHoriz(nx, this.position.z, this.position.y)) this.position.x = nx;
        const nz = this.position.z + stepZ;
        if (this._canMoveHoriz(this.position.x, nz, this.position.y)) this.position.z = nz;
      }
      this._curSpeed = Math.hypot(this._airVelX, this._airVelZ);
    } else {
      this._curSpeed = 0;
      this._airVelX = 0;
      this._airVelZ = 0;
    }

    // 地面/天桥/房顶统一支承与自由落体物理（走出房顶边缘自然坠落，落差超 2 层触发 5s 眩晕昏倒！）
    const { supportY, groundY, isRoof } = this._querySupportY(this.position.x, this.position.z, this.position.y);
    if (this.position.y > supportY + 0.12 || this.velY > 0.01) {
      if (!this._airborne) {
        this._airborne = true;
        this._airTime = 0;
        this._fallPeakY = Math.max(this._fallPeakY, this.position.y);
      }
      this._airTime += dt;
      if (this._flipActive) {
        this._flipTime += dt;
        if (this._flipTime >= this._flipDur) this._flipActive = false;
      }
      // 二段翻滚期间重力略柔化（22.8 vs 26.0），呈现轻功飘逸滞空弧线
      const grav = this._flipActive ? 22.8 : 26.0;
      this.velY = Math.max(-36, this.velY - grav * dt);
      this.position.y += this.velY * dt;
      if (this.position.y > this._fallPeakY) this._fallPeakY = this.position.y;
      if (this.position.y <= supportY) {
        const dropH = this._fallPeakY - supportY;
        this.position.y = supportY;
        this.velY = 0;
        this._airborne = false;
        this._airTime = 0;
        this._jumpCount = 0;
        this._flipActive = false;
        this._flipTime = 0;
        this._airBoostTimer = 0;
        this._onRoof = isRoof;
        this._fallPeakY = supportY;
        if (dropH >= 6.8 && typeof this.onFallFaint === 'function') {
          try { this.onFallFaint(dropH); } catch {}
        } else if (this._jumpBuffer > 0 && this.bounceActive) {
          this._jumpBuffer = 0;
          this.jump();
        } else if (dropH >= 0.45) {
          this._landSquash = Math.min(0.18, 0.10 + dropH * 0.012);
        }
      }
    } else {
      this.position.y += (supportY - this.position.y) * Math.min(1, dt * 24);
      this.velY = 0;
      this._airborne = false;
      this._airTime = 0;
      this._jumpCount = 0;
      this._flipActive = false;
      this._flipTime = 0;
      this._airBoostTimer = 0;
      this._onRoof = isRoof;
      this._fallPeakY = this.position.y;
    }
    if (this._landSquash > 0) this._landSquash = Math.max(0, this._landSquash - dt);
    this.jumpY = Math.max(0, this.position.y - supportY);

    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.human.position.set(0, 0, 0);
    this.human.rotation.set(0, this.facingYaw, 0);

    const limbs = this.human.userData.limbs;
    const isAirPose = this._airborne && this.activeAction !== 'smoke' && this.activeAction !== 'faint';
    const landK = (!this._airborne && this._landSquash > 0) ? Math.sin(Math.min(1, this._landSquash / 0.16) * Math.PI * 0.5) : 0;
    const canNoseCover = !!(
      this._noseCoverActive &&
      !this.vehicle &&
      !this.flyActive &&
      !this.qteLocked &&
      this.carryRole !== 'leader' &&
      this.carryRole !== 'partner' &&
      !this._holdingNoSmokeSign &&
      !this.activeAction
    );
    if (isAirPose) {
      if (this.activeAction && this.activeAction !== 'smoke' && this.activeAction !== 'faint') this.clearAction();
      setIceSkatesVisible(limbs, this.skating);
      this._applyAirborneLimbs(limbs);
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.skating && !this.activeAction) {
      applyIceSkatePose(limbs, this._skatePhase, this._curSpeed, this._skateLean, this._skateStopping, this._skateCoasting, false);
      if (landK > 0) limbs.bodyRoot.position.y -= 0.06 * landK;
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.isMoving) {
      setIceSkatesVisible(limbs, this.skating);
      if (this.activeAction && this.activeAction !== 'smoke' && this.activeAction !== 'faint') this.clearAction();
      applyStridePose(limbs, this.walkPhase, effSprint ? 0.90 : 0.68, effSprint);
      if (landK > 0) limbs.bodyRoot.position.y -= 0.08 * landK;
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else if (this.activeAction) {
      setIceSkatesVisible(limbs, this.skating);
      this.actionTime += dt;
      const meta = getCharacterActionMeta(this.activeAction);
      if (meta && !meta.loop && meta.duration > 0 && this.actionTime >= meta.duration) {
        this.clearAction();
        resetNeutralPose(limbs);
      } else {
        applyActionPose(limbs, this.activeAction, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: false });
      }
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
    } else if (landK > 0) {
      setIceSkatesVisible(limbs, this.skating);
      this._applyLandSquashLimbs(limbs, landK);
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    } else {
      setIceSkatesVisible(limbs, this.skating);
      resetNeutralPose(limbs);
      if (this.carryRole === 'leader') applyHandHoldOverlay(limbs, 'leader', false);
      else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(limbs);
      else if (canNoseCover) applyNoseCoverOverlay(limbs, this._noseCoverT || 0);
    }
    if (this._snowHitTimer > 0) {
      applySnowHitOverlay(limbs, this._snowHitTimer, 2.6, false);
    } else if (limbs._snowHitFx?.group?.visible) {
      applySnowHitOverlay(limbs, 0, 2.6, false);
    }
    if (this.silhouette) {
      this.silhouette.position.set(0, 0, 0);
      this.silhouette.rotation.set(0, this.facingYaw, 0);
      const sLimbs = this.silhouette.userData.limbs;
      if (sLimbs) {
        if (isAirPose) this._applyAirborneLimbs(sLimbs);
        else if (this.skating && !this.activeAction) applyIceSkatePose(sLimbs, this._skatePhase, this._curSpeed, this._skateLean, this._skateStopping, this._skateCoasting, true);
        else if (this.isMoving) applyStridePose(sLimbs, this.walkPhase, effSprint ? 0.90 : 0.68, effSprint);
        else if (this.activeAction) applyActionPose(sLimbs, this.activeAction, this.actionTime, { seatMode: this.actionSeatMode, isSilhouette: true });
        else if (landK > 0) this._applyLandSquashLimbs(sLimbs, landK);
        else resetNeutralPose(sLimbs);
        if (this.carryRole === 'leader') applyHandHoldOverlay(sLimbs, 'leader', false);
        else if (this._holdingNoSmokeSign) applyHoldNoSmokeSignOverlay(sLimbs);
        else if (canNoseCover) applyNoseCoverOverlay(sLimbs, this._noseCoverT || 0);
      }
    }
    updateAllCampus3DEmotes(camera, dt, this);
  }
}

// ========================
// 3. 真实足球比赛互动仿真器（大足球场 + 五人制小足球场共用）
// ========================
class SoccerMatchSim {
  constructor(group, ballMat, cfg) {
    this.cfg = cfg; // { cx, cz, halfL, halfW, axis:'z'|'x', groundY, ballR, withKeepers, teams }
    this.players = [];
    this.keepers = [];
    this.shotEventTimer = 0;

    // 真实纹理足球 + 接地投影（已配备贴地圆影，关闭高开销阴影贴图投射）
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(cfg.ballR, 1), ballMat);
    this.ball.castShadow = false;
    this.ballPos = new THREE.Vector3(cfg.cx, cfg.groundY + cfg.ballR, cfg.cz);
    this.ball.position.copy(this.ballPos);
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(cfg.ballR * 1.15, 10),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.32, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(cfg.cx, cfg.groundY + 0.03, cfg.cz);
    group.add(this.ball, this.ballShadow);

    // 生成两队外场球员（启用 ambientNpc 骨骼合批 + 共享皮肤图集，省下数千隐藏网格）
    for (const pCfg of cfg.players) {
      const mesh = createPixelHuman3D({
        shirtColor: pCfg.shirt,
        stripeColor: pCfg.stripe,
        pantsColor: pCfg.pants,
        hairStyle: pCfg.hair || 'short',
        shorts: true,
        shortSleeve: true,
        backpack: false,
        shoeColor: pCfg.team === 0 ? '#1e3a6e' : '#8a231c',
        ambientNpc: true,
      });
      const pos = new THREE.Vector3(pCfg.hx, cfg.groundY, pCfg.hz);
      mesh.position.copy(pos);
      group.add(mesh);
      this.players.push({
        mesh,
        team: pCfg.team,
        homeX: pCfg.hx,
        homeZ: pCfg.hz,
        pos,
        yaw: 0,
        phase: Math.random() * 6,
        kickTimer: 0,
      });
    }

    // 可选守门员（大足球场南北球门）
    if (cfg.keepers) {
      for (const kCfg of cfg.keepers) {
        const mesh = createPixelHuman3D({
          shirtColor: kCfg.shirt,
          stripeColor: '#1a1e24',
          pantsColor: '#1e222a',
          hairStyle: 'short',
          shorts: true,
          shortSleeve: true,
          backpack: false,
          ambientNpc: true,
        });
        const pos = new THREE.Vector3(kCfg.x, cfg.groundY, kCfg.z);
        mesh.position.copy(pos);
        group.add(mesh);
        this.keepers.push({ mesh, side: kCfg.side, baseX: kCfg.x, baseZ: kCfg.z, pos, diveTimer: 0, diveDir: 0 });
      }
    }

    // 球权状态机
    this.state = 'dribble'; // 'dribble' | 'pass' | 'keeper_hold'
    this.carrier = this.players[0];
    this.targetPlayer = null;
    this.targetKeeper = null;
    this.dribbleTimer = 0;
    this.dribbleDur = 1.6;
    this.flightT = 0;
    this.flightDur = 1.0;
    this.p0 = this.ballPos.clone();
    this.p1 = this.ballPos.clone();
    this.arcH = 1.2;
    this.holdTimer = 0;
  }

  _goalPos(team) {
    // team 0 攻正向（+Z 或 +X），team 1 攻负向
    const dir = team === 0 ? 1 : -1;
    if (this.cfg.axis === 'z') {
      return new THREE.Vector3(this.cfg.cx + (Math.random() - 0.5) * 4.2, this.cfg.groundY + 0.9, this.cfg.cz + dir * (this.cfg.halfL + 4.5));
    }
    return new THREE.Vector3(this.cfg.cx + dir * (this.cfg.halfL + 1.8), this.cfg.groundY + 0.8, this.cfg.cz + (Math.random() - 0.5) * 2.2);
  }

  _launchKick(carrier, targetPos, duration, arcH, targetPlayer = null, targetKeeper = null) {
    carrier.kickTimer = 0.42;
    this.state = 'pass';
    this.carrier = null;
    this.targetPlayer = targetPlayer;
    this.targetKeeper = targetKeeper;
    this.flightT = 0;
    this.flightDur = duration;
    this.p0.copy(this.ballPos);
    this.p1.copy(targetPos);
    this.arcH = arcH;
  }

  update(dt, elapsed) {
    if (this.shotEventTimer > 0) this.shotEventTimer -= dt;
    const { cx, cz, halfL, halfW, axis, groundY, ballR } = this.cfg;

    // 1) 更新球体状态机
    if (this.state === 'dribble' && this.carrier) {
      const c = this.carrier;
      const attackDir = c.team === 0 ? 1 : -1;
      // 朝对方球门方向带球推进（略带左右变向）
      const goalTarget = this._goalPos(c.team);
      const dx = goalTarget.x - c.pos.x;
      const dz = goalTarget.z - c.pos.z;
      const distGoal = Math.hypot(dx, dz) || 1;
      const weave = Math.sin(elapsed * 2.2 + c.phase) * 0.35;
      const dirX = dx / distGoal + (axis === 'z' ? weave : 0);
      const dirZ = dz / distGoal + (axis === 'x' ? weave : 0);
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const vx = (dirX / dLen) * (axis === 'z' ? 6.2 : 5.0);
      const vz = (dirZ / dLen) * (axis === 'z' ? 6.2 : 5.0);

      c.pos.x = THREE.MathUtils.clamp(c.pos.x + vx * dt, cx - (axis === 'z' ? halfW : halfL), cx + (axis === 'z' ? halfW : halfL));
      c.pos.z = THREE.MathUtils.clamp(c.pos.z + vz * dt, cz - (axis === 'z' ? halfL : halfW), cz + (axis === 'z' ? halfL : halfW));
      c.yaw = smoothYaw(c.yaw, Math.atan2(vx, vz), dt * 12);
      c.phase += dt * 11.5;

      // 足球紧贴带球人脚前 0.58m 滚动弹跳
      const tap = Math.abs(Math.sin(c.phase * 0.5)) * 0.16;
      const bx = c.pos.x + Math.sin(c.yaw) * (0.52 + tap);
      const bz = c.pos.z + Math.cos(c.yaw) * (0.52 + tap);
      this.ballPos.set(bx, groundY + ballR + Math.abs(Math.sin(c.phase)) * 0.06, bz);
      this.ball.rotation.x += dt * 9;
      this.ball.rotation.z -= dt * 5;

      this.dribbleTimer += dt;
      if (this.dribbleTimer >= this.dribbleDur) {
        this.dribbleTimer = 0;
        this.dribbleDur = 1.3 + Math.random() * 1.1;

        // 决定：射门（35% 且进入对方半场）还是传给队友/被抢断
        const inFrontHalf = axis === 'z' ? (c.pos.z - cz) * attackDir > 2 : (c.pos.x - cx) * attackDir > 1;
        if (inFrontHalf && Math.random() < 0.42) {
          // 射门
          this.shotEventTimer = 1.6;
          if (this.keepers.length > 0) {
            const gk = this.keepers.find((k) => k.side === attackDir) || this.keepers[0];
            const shotTarget = new THREE.Vector3(
              cx + (Math.random() - 0.5) * 5.2,
              groundY + 0.95,
              gk.baseZ - attackDir * 0.4
            );
            this._launchKick(c, shotTarget, 0.95, 1.85, null, gk);
          } else {
            // 五人制小足球：射向球门并弹给对方反击球员
            const opp = this.players.find((p) => p.team !== c.team);
            const gPt = this._goalPos(c.team);
            this._launchKick(c, new THREE.Vector3(gPt.x - attackDir * 1.2, groundY + ballR, gPt.z), 0.85, 1.35, opp, null);
          }
        } else {
          // 传给空位队友（偶发被对手拦截换权，让比赛来回拉锯）
          const mates = this.players.filter((p) => p !== c && p.team === c.team);
          const opps = this.players.filter((p) => p.team !== c.team);
          const pool = (Math.random() < 0.72 && mates.length) ? mates : opps;
          const recv = pool[Math.floor(Math.random() * pool.length)];
          const leadX = THREE.MathUtils.clamp(recv.pos.x + (Math.random() - 0.5) * 4, cx - (axis === 'z' ? halfW : halfL), cx + (axis === 'z' ? halfW : halfL));
          const leadZ = THREE.MathUtils.clamp(recv.pos.z + (Math.random() - 0.5) * 4, cz - (axis === 'z' ? halfL : halfW), cz + (axis === 'z' ? halfL : halfW));
          const dist = Math.hypot(leadX - this.ballPos.x, leadZ - this.ballPos.z);
          this._launchKick(c, new THREE.Vector3(leadX, groundY + ballR, leadZ), THREE.MathUtils.clamp(dist / 16, 0.55, 1.35), 0.7 + dist * 0.055, recv, null);
        }
      }
    } else if (this.state === 'pass') {
      this.flightT += dt / this.flightDur;
      const t = Math.min(1, this.flightT);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y = THREE.MathUtils.lerp(this.p0.y, this.p1.y, t) + Math.sin(t * Math.PI) * this.arcH;
      this.ball.rotation.x += dt * 12;
      this.ball.rotation.y += dt * 7;

      if (t >= 1) {
        if (this.targetKeeper) {
          // 门将扑住并短暂停顿后开球
          this.targetKeeper.diveTimer = 0.55;
          this.targetKeeper.diveDir = Math.sign(this.p1.x - this.targetKeeper.pos.x) || 1;
          this.state = 'keeper_hold';
          this.holdTimer = 0.7;
        } else if (this.targetPlayer) {
          this.carrier = this.targetPlayer;
          this.state = 'dribble';
          this.dribbleTimer = 0;
        }
      }
    } else if (this.state === 'keeper_hold' && this.targetKeeper) {
      const gk = this.targetKeeper;
      this.ballPos.set(gk.pos.x, groundY + 1.05, gk.pos.z - gk.side * 0.45);
      this.holdTimer -= dt;
      if (this.holdTimer <= 0) {
        // 门将开大脚传回给反击队友
        const teamOut = gk.side === 1 ? 1 : 0;
        const mates = this.players.filter((p) => p.team === teamOut);
        const recv = mates[Math.floor(Math.random() * mates.length)] || this.players[0];
        this._launchKick(gk, new THREE.Vector3(recv.homeX, groundY + ballR, recv.homeZ), 1.25, 3.2, recv, null);
        this.targetKeeper = null;
      }
    }

    this.ball.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, groundY + 0.03, this.ballPos.z);
    const bs = Math.max(0.45, 1 - (this.ballPos.y - groundY) * 0.14);
    this.ballShadow.scale.setScalar(bs);

    // 2) 更新所有外场球员跑位与动作（全员围绕足球互动）
    for (const p of this.players) {
      const limbs = p.mesh.userData.limbs;
      if (p.kickTimer > 0) p.kickTimer -= dt;

      if (p !== this.carrier) {
        let tx = p.homeX, tz = p.homeZ, spd = 4.2;
        if (this.state === 'pass' && p === this.targetPlayer) {
          // 接球手全力冲向落点接球
          tx = this.p1.x; tz = this.p1.z; spd = 7.4;
        } else if (this.carrier && p.team !== this.carrier.team) {
          // 最近的防守队员贴身逼抢持球人
          const dBall = Math.hypot(p.pos.x - this.ballPos.x, p.pos.z - this.ballPos.z);
          if (dBall < (axis === 'z' ? 24 : 15)) {
            tx = this.ballPos.x - Math.sin(this.carrier.yaw) * 1.4;
            tz = this.ballPos.z - Math.cos(this.carrier.yaw) * 1.4;
            spd = 5.6;
          } else {
            tx = p.homeX + (this.ballPos.x - cx) * 0.35;
            tz = p.homeZ + (this.ballPos.z - cz) * 0.35;
          }
        } else {
          // 无球队友拉边策应，面向足球
          tx = p.homeX + (this.ballPos.x - cx) * 0.3 + Math.sin(elapsed * 0.9 + p.phase) * 3.0;
          tz = p.homeZ + (this.ballPos.z - cz) * 0.35 + Math.cos(elapsed * 0.8 + p.phase) * 3.0;
        }

        const dx = tx - p.pos.x, dz = tz - p.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          const step = Math.min(dist, spd * dt);
          p.pos.x += (dx / dist) * step;
          p.pos.z += (dz / dist) * step;
          p.yaw = smoothYaw(p.yaw, Math.atan2(dx, dz), dt * 10);
          p.phase += dt * (spd > 5 ? 11.5 : 8.2);
          applyStridePose(limbs, p.phase, spd > 5 ? 0.78 : 0.56, spd > 5);
        } else {
          // 到位后转体紧盯足球
          p.yaw = smoothYaw(p.yaw, Math.atan2(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z), dt * 10);
          resetNeutralPose(limbs);
          limbs.upperBody.rotation.x = 0.08;
        }
      } else {
        applyStridePose(limbs, p.phase, 0.76, true);
      }

      // 踢球摆腿动作覆盖（极富视觉冲击力）
      if (p.kickTimer > 0) {
        const k = Math.sin((p.kickTimer / 0.42) * Math.PI);
        limbs.legR.rotation.x = -1.25 * k;
        limbs.shinR.rotation.x = 0.35 * k;
        limbs.armL.rotation.x = -0.7 * k;
        limbs.upperBody.rotation.x = -0.12 * k;
      }

      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y = p.yaw;
    }

    // 3) 更新守门员横向选位与扑救动作
    for (const gk of this.keepers) {
      const limbs = gk.mesh.userData.limbs;
      const desiredX = THREE.MathUtils.clamp(this.ballPos.x, cx - 3.0, cx + 3.0);
      const dx = desiredX - gk.pos.x;
      gk.pos.x += dx * Math.min(1, dt * 4.5);
      gk.mesh.position.copy(gk.pos);
      gk.mesh.rotation.y = gk.side === 1 ? Math.PI : 0; // 面向场内

      if (gk.diveTimer > 0) {
        gk.diveTimer -= dt;
        const d = Math.sin((gk.diveTimer / 0.55) * Math.PI);
        limbs.bodyRoot.rotation.z = gk.diveDir * 0.65 * d;
        limbs.armL.rotation.x = -2.4 * d;
        limbs.armR.rotation.x = -2.4 * d;
      } else {
        resetNeutralPose(limbs);
        // 门将微屈膝准备姿态
        limbs.legL.rotation.x = -0.22; limbs.shinL.rotation.x = 0.35;
        limbs.legR.rotation.x = -0.22; limbs.shinR.rotation.x = 0.35;
        limbs.armL.rotation.set(-0.6, 0, -0.45);
        limbs.armR.rotation.set(-0.6, 0, 0.45);
        limbs.upperBody.rotation.x = 0.16;
      }
    }
  }
}

// ========================
// 4. 真实篮球场半场互动（运球拍球 -> 传球 -> 跳投抛物线进筐刷网 -> 抢板回传）
// ========================
class BasketballCourtSim {
  constructor(group, bballMat, { cx, cz, hoopSign = -1, groundY = 0.15 }) {
    this.cx = cx; this.cz = cz; this.hoopSign = hoopSign; this.groundY = groundY;
    // 真实篮筐三维坐标（新对齐标准比例篮球场半场长 13.4m，篮筐距底线 1.37m -> 12.03m）
    this.hoopPos = new THREE.Vector3(cx, 3.08, cz + hoopSign * 12.03);
    this.ballR = 0.18;

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(this.ballR, 10, 8), bballMat);
    this.ball.castShadow = false;
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 10),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.3, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    group.add(this.ball, this.ballShadow);

    // 3 名球员：持球控卫、侧翼投手、内线防守/抢板手
    const cfgs = [
      { shirt: '#e66845', stripe: '#f7f5f0', pants: '#222630', hair: 'short' },
      { shirt: '#f2f2eb', stripe: '#2d68c4', pants: '#1e2d4d', hair: 'cap' },
      { shirt: '#2b3240', stripe: '#e8b838', pants: '#1c2028', hair: 'short' },
    ];
    const inward = -hoopSign; // 从篮筐指向中场方向
    this.pg = this._makePlayer(group, cfgs[0], cx - 1.2, cz + hoopSign * 4.2);
    this.shooter = this._makePlayer(group, cfgs[1], cx + 3.4, cz + hoopSign * 5.6);
    this.defender = this._makePlayer(group, cfgs[2], cx + 0.4, cz + hoopSign * 7.6);
    this.inward = inward;

    this.phase = 'dribble'; // 'dribble' | 'pass' | 'shoot' | 'swish' | 'rebound'
    this.timer = 0;
    this.ballPos = new THREE.Vector3(this.pg.pos.x, groundY + 0.8, this.pg.pos.z);
    this.p0 = new THREE.Vector3();
    this.p1 = new THREE.Vector3();
    this.shotX = cx + 3.2;
    this.shotZ = cz + hoopSign * 5.5;
  }

  _makePlayer(group, c, x, z) {
    const mesh = createPixelHuman3D({
      shirtColor: c.shirt, stripeColor: c.stripe, pantsColor: c.pants,
      hairStyle: c.hair, shorts: true, shortSleeve: true, backpack: false, ambientNpc: true,
    });
    const pos = new THREE.Vector3(x, this.groundY, z);
    mesh.position.copy(pos);
    group.add(mesh);
    return { mesh, pos, yaw: 0, walkPhase: 0, jumpY: 0 };
  }

  _moveTo(p, tx, tz, spd, dt, faceTarget = null) {
    const dx = tx - p.pos.x, dz = tz - p.pos.z;
    const dist = Math.hypot(dx, dz);
    const limbs = p.mesh.userData.limbs;
    if (dist > 0.25) {
      const step = Math.min(dist, spd * dt);
      p.pos.x += (dx / dist) * step;
      p.pos.z += (dz / dist) * step;
      p.yaw = smoothYaw(p.yaw, faceTarget ? Math.atan2(faceTarget.x - p.pos.x, faceTarget.z - p.pos.z) : Math.atan2(dx, dz), dt * 12);
      p.walkPhase += dt * 10.5;
      applyStridePose(limbs, p.walkPhase, 0.65, spd > 4.2);
    } else {
      if (faceTarget) p.yaw = smoothYaw(p.yaw, Math.atan2(faceTarget.x - p.pos.x, faceTarget.z - p.pos.z), dt * 12);
      resetNeutralPose(limbs);
    }
  }

  update(dt, elapsed) {
    const { cx, cz, hoopSign, hoopPos, groundY, ballR } = this;
    this.timer += dt;

    if (this.phase === 'dribble') {
      // 控卫弧顶运球突破，右手高频拍球，篮球真实在手与蓝地面之间上下弹跳
      const t = Math.min(1, this.timer / 2.2);
      const targetX = cx - 2.2 + Math.sin(t * Math.PI) * 1.4;
      const targetZ = cz + hoopSign * (4.2 + t * 1.8);
      this._moveTo(this.pg, targetX, targetZ, 3.8, dt, hoopPos);
      // 投手拉到空位翼侧准备接球
      this._moveTo(this.shooter, this.shotX, this.shotZ, 3.6, dt, this.pg.pos);
      // 防守人贴在控卫与篮筐之间滑步防守
      const defX = THREE.MathUtils.lerp(this.pg.pos.x, hoopPos.x, 0.42);
      const defZ = THREE.MathUtils.lerp(this.pg.pos.z, hoopPos.z, 0.42);
      this._moveTo(this.defender, defX, defZ, 3.5, dt, this.pg.pos);
      const dl = this.defender.mesh.userData.limbs;
      dl.armL.rotation.set(-0.5, 0, -0.68); dl.armR.rotation.set(-0.5, 0, 0.68);
      dl.upperBody.rotation.x = 0.2;

      // 真实运球拍球节拍（每秒 2.2 次触地回弹）
      const dribbleWave = Math.abs(Math.sin(elapsed * 7.0));
      const rx = this.pg.pos.x + Math.cos(this.pg.yaw) * 0.34 + Math.sin(this.pg.yaw) * 0.28;
      const rz = this.pg.pos.z - Math.sin(this.pg.yaw) * 0.34 + Math.cos(this.pg.yaw) * 0.28;
      this.ballPos.set(rx, groundY + ballR + dribbleWave * 0.78, rz);
      const pl = this.pg.mesh.userData.limbs;
      pl.armR.rotation.set(-0.75 + dribbleWave * 0.45, 0, -0.15);
      pl.forearmR.rotation.x = -0.6 - (1 - dribbleWave) * 0.4;

      if (this.timer >= 2.2) {
        this.phase = 'pass';
        this.timer = 0;
        this.p0.copy(this.ballPos);
        this.p1.set(this.shooter.pos.x, groundY + 1.2, this.shooter.pos.z);
      }
    } else if (this.phase === 'pass') {
      const t = Math.min(1, this.timer / 0.52);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y += Math.sin(t * Math.PI) * 0.45;
      // 控卫胸前传球双臂前推
      const pl = this.pg.mesh.userData.limbs;
      pl.armL.rotation.x = -1.45; pl.armR.rotation.x = -1.45;
      this.shooter.yaw = smoothYaw(this.shooter.yaw, Math.atan2(hoopPos.x - this.shooter.pos.x, hoopPos.z - this.shooter.pos.z), dt * 14);
      if (t >= 1) {
        this.phase = 'shoot';
        this.timer = 0;
        this.p0.set(this.shooter.pos.x, groundY + 2.05, this.shooter.pos.z);
        this.p1.copy(hoopPos);
      }
    } else if (this.phase === 'shoot') {
      // 投手起跳投篮 + 篮球划出高弧线直入橙色篮筐
      const jumpT = Math.min(1, this.timer / 0.6);
      this.shooter.jumpY = Math.sin(jumpT * Math.PI) * 0.58;
      this.shooter.yaw = smoothYaw(this.shooter.yaw, Math.atan2(hoopPos.x - this.shooter.pos.x, hoopPos.z - this.shooter.pos.z), dt * 16);
      const sl = this.shooter.mesh.userData.limbs;
      resetNeutralPose(sl);
      sl.armL.rotation.set(-2.55, 0, 0.15);
      sl.armR.rotation.set(-2.65, 0, -0.12);
      sl.forearmL.rotation.x = -0.3;
      sl.forearmR.rotation.x = -0.25;
      // 防守人冲上来封盖目送
      this._moveTo(this.defender, THREE.MathUtils.lerp(this.shooter.pos.x, hoopPos.x, 0.55), THREE.MathUtils.lerp(this.shooter.pos.z, hoopPos.z, 0.55), 4.2, dt, this.shooter.pos);

      if (this.timer < 0.22) {
        this.ballPos.set(this.shooter.pos.x, groundY + 1.55 + this.shooter.jumpY * 0.9, this.shooter.pos.z);
        this.p0.copy(this.ballPos);
      } else {
        const ft = Math.min(1, (this.timer - 0.22) / 0.88);
        this.ballPos.lerpVectors(this.p0, hoopPos, ft);
        this.ballPos.y = THREE.MathUtils.lerp(this.p0.y, hoopPos.y, ft) + Math.sin(ft * Math.PI) * 1.95;
        this.ball.rotation.x -= dt * 10;
        if (ft >= 1) {
          this.phase = 'swish';
          this.timer = 0;
        }
      }
    } else if (this.phase === 'swish') {
      // 刷网垂直落球 + 蓝地弹跳两下，抢板手直奔篮下接球
      this.shooter.jumpY = 0;
      const t = Math.min(1, this.timer / 1.1);
      const bounceY = t < 0.52
        ? THREE.MathUtils.lerp(hoopPos.y, groundY + ballR, Math.pow(t / 0.52, 1.8))
        : groundY + ballR + Math.abs(Math.sin(((t - 0.52) / 0.48) * Math.PI * 1.5)) * 0.85 * (1 - (t - 0.52));
      this.ballPos.set(hoopPos.x + t * 0.5, bounceY, hoopPos.z - hoopSign * t * 1.2);
      this._moveTo(this.defender, this.ballPos.x, this.ballPos.z, 5.2, dt, this.ballPos);
      this._moveTo(this.pg, cx - 1.2, cz + hoopSign * 4.2, 3.2, dt, hoopPos);

      if (t >= 1) {
        this.phase = 'rebound';
        this.timer = 0;
        this.p0.copy(this.ballPos);
        this.p1.set(this.pg.pos.x, groundY + 1.15, this.pg.pos.z);
      }
    } else if (this.phase === 'rebound') {
      // 抢板回传弧顶，开启下一轮进攻（并随机换另一侧翼位投篮）
      const t = Math.min(1, this.timer / 0.65);
      this.ballPos.lerpVectors(this.p0, this.p1, t);
      this.ballPos.y += Math.sin(t * Math.PI) * 0.65;
      if (t >= 1) {
        this.shotX = cx + (this.shotX > cx ? -3.3 : 3.3);
        this.shotZ = cz + hoopSign * (4.8 + Math.random() * 1.6);
        this.phase = 'dribble';
        this.timer = 0;
      }
    }

    for (const p of [this.pg, this.shooter, this.defender]) {
      p.mesh.position.set(p.pos.x, this.groundY + p.jumpY, p.pos.z);
      p.mesh.rotation.y = p.yaw;
    }
    this.ball.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, groundY + 0.03, this.ballPos.z);
    this.ballShadow.scale.setScalar(Math.max(0.4, 1 - (this.ballPos.y - groundY) * 0.12));
  }
}

// ========================
// 5. 真实蓝绿网球场持拍底线对拉回合
// ========================
class TennisRallySim {
  constructor(group, { cx, cz, groundY = 0.15, phaseOffset = 0 }) {
    this.cx = cx; this.cz = cz; this.groundY = groundY;

    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xd9f536, emissive: 0x3b4708, roughness: 0.55 })
    );
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.15, 8),
      new THREE.MeshBasicMaterial({ color: 0x111316, transparent: true, opacity: 0.28, depthWrite: false })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    group.add(this.ball, this.ballShadow);

    const makeTennisPlayer = (zSide, opts) => {
      const mesh = createPixelHuman3D({ ...opts, shorts: true, shortSleeve: true, backpack: false, shoeColor: '#f2f4f8', ambientNpc: true });
      mesh.userData.limbs.handSlotR.add(createTennisRacket());
      const pos = new THREE.Vector3(cx, groundY, cz + zSide * 8.4);
      mesh.position.copy(pos);
      group.add(mesh);
      return { mesh, pos, zSide, yaw: zSide < 0 ? 0 : Math.PI, phase: 0, swingTimer: 0 };
    };

    this.pNorth = makeTennisPlayer(-1, { shirtColor: '#f4f6f8', stripeColor: '#2d68c4', pantsColor: '#222834', hairStyle: 'cap', capColor: '#f4f6f8' });
    this.pSouth = makeTennisPlayer(1, { shirtColor: '#e6e2d8', stripeColor: '#d9483b', pantsColor: '#1e2430', hairStyle: 'long' });

    this.shooter = this.pNorth;
    this.receiver = this.pSouth;
    this.t = phaseOffset % 1;
    this.dur = 1.45;
    this.fromX = cx - 1.5;
    this.toX = cx + 2.2;
    this.bounceZ = cz + 5.6;
  }

  update(dt, elapsed) {
    const { cx, cz, groundY } = this;
    this.t += dt / this.dur;

    if (this.t >= 1) {
      this.t -= 1;
      // 接球方在击球点正反手挥拍把球打回过网
      this.receiver.swingTimer = 0.42;
      const oldS = this.shooter;
      this.shooter = this.receiver;
      this.receiver = oldS;
      this.fromX = this.shooter.pos.x;
      this.toX = cx + (Math.random() - 0.5) * 6.4;
      this.bounceZ = cz + this.receiver.zSide * (5.2 + Math.random() * 1.4);
      this.dur = 1.32 + Math.random() * 0.25;
    }

    // 真实两段抛物线：0~0.68 飞越中央球网落地弹起 -> 0.68~1.0 弹起飞入接球手击球区
    const startZ = cz + this.shooter.zSide * 8.0;
    const endZ = cz + this.receiver.zSide * 8.2;
    const bx = THREE.MathUtils.lerp(this.fromX, this.toX, this.t);
    let bz, by;
    if (this.t < 0.68) {
      const u = this.t / 0.68;
      bz = THREE.MathUtils.lerp(startZ, this.bounceZ, u);
      by = THREE.MathUtils.lerp(groundY + 1.15, groundY + 0.14, u) + Math.sin(u * Math.PI) * 1.55;
    } else {
      const u = (this.t - 0.68) / 0.32;
      bz = THREE.MathUtils.lerp(this.bounceZ, endZ, u);
      by = THREE.MathUtils.lerp(groundY + 0.14, groundY + 1.08, u) + Math.sin(u * Math.PI) * 0.36;
    }
    this.ball.position.set(bx, by, bz);
    this.ballShadow.position.set(bx, groundY + 0.03, bz);
    this.ballShadow.scale.setScalar(Math.max(0.4, 1 - (by - groundY) * 0.16));

    // 两名球员动态横向跑位 + 挥拍击球 + 回位准备姿势
    for (const p of [this.pNorth, this.pSouth]) {
      if (p.swingTimer > 0) p.swingTimer -= dt;
      const targetX = p === this.receiver ? (this.toX - (p.zSide < 0 ? -0.35 : 0.35)) : cx + Math.sin(elapsed * 1.2 + p.zSide) * 0.6;
      const dx = targetX - p.pos.x;
      const limbs = p.mesh.userData.limbs;
      const netYaw = p.zSide < 0 ? 0 : Math.PI;

      if (Math.abs(dx) > 0.18) {
        const move = Math.sign(dx) * Math.min(Math.abs(dx), 6.2 * dt);
        p.pos.x += move;
        p.phase += dt * 11.5;
        applyStridePose(limbs, p.phase, 0.62, true);
        p.yaw = smoothYaw(p.yaw, netYaw + Math.sign(dx) * 0.35 * (-p.zSide), dt * 12);
      } else {
        resetNeutralPose(limbs);
        limbs.legL.rotation.x = -0.18; limbs.shinL.rotation.x = 0.28;
        limbs.legR.rotation.x = -0.18; limbs.shinR.rotation.x = 0.28;
        limbs.armR.rotation.set(-0.75, 0, -0.35);
        limbs.forearmR.rotation.x = -0.55;
        p.yaw = smoothYaw(p.yaw, netYaw, dt * 10);
      }

      // 挥拍动作：扭腰 + 右臂横扫挥拍随挥
      if (p.swingTimer > 0) {
        const u = 1 - p.swingTimer / 0.42; // 0 -> 1
        const sw = Math.sin(u * Math.PI);
        limbs.upperBody.rotation.y = (u - 0.5) * 1.3;
        limbs.armR.rotation.set(-1.35 * sw - 0.4, (u - 0.5) * 1.4, -0.45);
        limbs.forearmR.rotation.x = -0.25;
        limbs.armL.rotation.set(-0.5 * sw, 0, 0.45);
      }
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y = p.yaw;
    }
  }
}

// ========================
// 6. 操场全场景氛围同学总管理器
// ========================
export class CampusNPCs {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Playground_NPCs';

    const soccerBallMat = new THREE.MeshStandardMaterial({ map: createSoccerBallTexture(), roughness: 0.48 });
    const bballMat = new THREE.MeshStandardMaterial({ map: createBasketballTexture(), roughness: 0.65 });

    // ① 大足球场互动比赛（6 球员 + 2 守门员 + 实时传射足球）
    this.bigSoccer = new SoccerMatchSim(this.group, soccerBallMat, {
      cx: -62, cz: 0, halfL: 42, halfW: 25, axis: 'z', groundY: 0.08, ballR: 0.29,
      players: [
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'short', hx: -70, hz: -12 },
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'short', hx: -54, hz: 4 },
        { team: 0, shirt: '#2b6dd4', stripe: '#f2f5fa', pants: '#1c2f59', hair: 'cap',   hx: -63, hz: 22 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'short', hx: -53, hz: -16 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'short', hx: -71, hz: 14 },
        { team: 1, shirt: '#d64538', stripe: '#f5f2eb', pants: '#23262e', hair: 'beanie',hx: -61, hz: -26 },
      ],
      keepers: [
        { side: -1, shirt: '#49b864', x: -62, z: -48.2 },
        { side:  1, shirt: '#e8c438', x: -62, z:  48.2 },
      ],
    });

    // ② 两片五人制小足球场互动比赛
    this.smallSoccers = [
      new SoccerMatchSim(this.group, soccerBallMat, {
        cx: 29.4, cz: -3.3, halfL: 18.0, halfW: 11.5, axis: 'x', groundY: 0.15, ballR: 0.24,
        players: [
          { team: 0, shirt: '#e8b838', stripe: '#262b38', pants: '#232733', hair: 'short', hx: 22, hz: -6.5 },
          { team: 0, shirt: '#e8b838', stripe: '#262b38', pants: '#232733', hair: 'cap',   hx: 36, hz:  0.0 },
          { team: 1, shirt: '#399cb0', stripe: '#f4f6f8', pants: '#1f2936', hair: 'short', hx: 23, hz:  0.0 },
          { team: 1, shirt: '#399cb0', stripe: '#f4f6f8', pants: '#1f2936', hair: 'short', hx: 37, hz: -6.5 },
        ],
      }),
      new SoccerMatchSim(this.group, soccerBallMat, {
        cx: 29.4, cz: 33.5, halfL: 18.0, halfW: 11.5, axis: 'x', groundY: 0.15, ballR: 0.24,
        players: [
          { team: 0, shirt: '#e06b3d', stripe: '#f7f5f0', pants: '#23262d', hair: 'short', hx: 22, hz: 30.0 },
          { team: 0, shirt: '#e06b3d', stripe: '#f7f5f0', pants: '#23262d', hair: 'short', hx: 36, hz: 37.0 },
          { team: 1, shirt: '#499e5b', stripe: '#f7f5f0', pants: '#1e2c26', hair: 'cap',   hx: 23, hz: 37.0 },
          { team: 1, shirt: '#499e5b', stripe: '#f7f5f0', pants: '#1e2c26', hair: 'short', hx: 35, hz: 30.0 },
        ],
      }),
    ];

    // ③ 两片蓝灰篮球场真实运球投篮进筐
    this.bballGames = [
      new BasketballCourtSim(this.group, bballMat, { cx: 75.8, cz: 41.3, hoopSign: -1, groundY: 0.15 }),
      new BasketballCourtSim(this.group, bballMat, { cx: 61.2, cz: -22.5, hoopSign: 1, groundY: 0.15 }),
    ];

    // ④ 两片蓝绿网球场真实持拍底线对拉
    this.tennisGames = [
      new TennisRallySim(this.group, { cx: 23.5, cz: -38.6, groundY: 0.15, phaseOffset: 0.15 }),
      new TennisRallySim(this.group, { cx: 35.3, cz: -72.8, groundY: 0.15, phaseOffset: 0.62 }),
    ];

    // ⑤ 航空蓝跑道 4 名慢跑同学（真实 3.8~4.6 m/s 慢跑配速 + 步频步幅物理同步不打滑）
    this.runners = [];
    const runnerCfgs = [
      { shirtColor: '#f3f3ee', stripeColor: null,      pantsColor: '#1e2026', hairStyle: 'short', t: 0.05, laneR: 38.2, speed: 0.0098 },
      { shirtColor: '#e89c31', stripeColor: '#f6f5f0', pantsColor: '#2c303a', hairStyle: 'long',  t: 0.28, laneR: 40.6, speed: 0.0108 },
      { shirtColor: '#4da86c', stripeColor: '#f6f5f0', pantsColor: '#2a3444', hairStyle: 'cap',   t: 0.56, laneR: 43.0, speed: 0.0092 },
      { shirtColor: '#8d5bb8', stripeColor: null,      pantsColor: '#252932', hairStyle: 'beanie',t: 0.80, laneR: 39.4, speed: 0.0102 },
    ];
    for (const rc of runnerCfgs) {
      const mesh = createPixelHuman3D({ ...rc, shorts: true, shortSleeve: true, backpack: false, shoeColor: '#f2f2ee', ambientNpc: true });
      this.group.add(mesh);
      this.runners.push({ mesh, ...rc, phase: rc.t * 30 });
    }

    // ⑥ 西看台 6 名屈膝观战同学（大腿水平+小腿垂落踩台阶，转头追球，射门时举手欢呼）
    this.spectators = [];
    const sitSpots = [
      { x: -122.5, y: 4.55, z: 30.0, hdCharId: 8,  customShirtColor: '#2b3e58', customPantsColor: '#242c38' },
      { x: -122.5, y: 4.55, z: 31.1, hdCharId: 10, customShirtColor: '#ede6d8', customPantsColor: '#5c8ab8' },
      { x: -124.0, y: 5.12, z: -28.0, hdCharId: 3, customShirtColor: '#6e442c', customPantsColor: '#3b2a20' },
      { x: -124.0, y: 5.12, z: -26.8, hdCharId: 7, customShirtColor: '#3a78c4', customPantsColor: '#2e4060' },
      { x: -121.0, y: 3.98, z: 4.2,  hdCharId: 2,  customShirtColor: '#5a6b42', customPantsColor: '#9c8c68' },
      { x: -121.0, y: 3.98, z: 5.4,  hdCharId: 11, customShirtColor: '#b496d4', customPantsColor: '#383a44' },
    ];
    for (const s of sitSpots) {
      const outfit = buildCampusOutfit(s.hdCharId, {
        customShirtColor: s.customShirtColor,
        customPantsColor: s.customPantsColor,
      });
      const mesh = createPixelHuman3D({ ...outfit, backpack: false, ambientNpc: true });
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.y = Math.PI / 2;
      const limbs = mesh.userData.limbs;
      // 真实屈膝坐姿：大腿水平前伸，小腿垂直下垂
      limbs.legL.rotation.x = -1.42; limbs.shinL.rotation.x = 1.42;
      limbs.legR.rotation.x = -1.42; limbs.shinR.rotation.x = 1.42;
      limbs.armL.rotation.set(-0.35, 0, -0.10); limbs.forearmL.rotation.x = -0.65;
      limbs.armR.rotation.set(-0.35, 0, 0.10); limbs.forearmR.rotation.x = -0.65;
      this.group.add(mesh);
      this.spectators.push({ mesh, z: s.z, seed: s.z * 0.37 });
    }

    scene.add(this.group);
  }

  update(dt, elapsed, focusPos = null, viewSpan = 60) {
    // 远离操场（距中心 (-15, 0) 超 135m，覆盖整个操场及周边道路）或远景鸟瞰模式（viewSpan > 165m）时自动休眠隐藏，立省 ~394 DrawCall
    let active = viewSpan <= 165;
    if (active && focusPos) {
      const dx = focusPos.x - (-15);
      const dz = focusPos.z - 0;
      if (dx * dx + dz * dz > 135 * 135) active = false;
    }
    if (this.group.visible !== active) this.group.visible = active;
    if (!active) return;

    this.bigSoccer.update(dt, elapsed);
    for (const ss of this.smallSoccers) ss.update(dt, elapsed);
    for (const bg of this.bballGames) bg.update(dt, elapsed);
    for (const tg of this.tennisGames) tg.update(dt, elapsed);

    // 更新航空蓝跑道慢跑者
    for (const r of this.runners) {
      r.t = (r.t + dt * r.speed) % 1;
      const S = 84.4, R = r.laneR, C = Math.PI * R;
      const total = 2 * S + 2 * C;
      const d = r.t * total;
      let x = 0, z = 0, yaw = 0;
      if (d < S) {
        x = -62 + R; z = 42.2 - d; yaw = Math.PI;
      } else if (d < S + C) {
        const u = ((d - S) / C) * Math.PI;
        x = -62 + Math.cos(u) * R; z = -42.2 - Math.sin(u) * R;
        yaw = Math.atan2(-Math.sin(u), -Math.cos(u));
      } else if (d < 2 * S + C) {
        x = -62 - R; z = -42.2 + (d - S - C); yaw = 0;
      } else {
        const u = ((d - 2 * S - C) / C) * Math.PI;
        x = -62 - Math.cos(u) * R; z = 42.2 + Math.sin(u) * R;
        yaw = Math.atan2(Math.sin(u), Math.cos(u));
      }
      r.mesh.position.set(x, 0.08, z);
      r.mesh.rotation.y = yaw;
      const runSpd = r.speed * total;
      const runStepLen = 2 * 0.600 * Math.sin(0.76 * 1.12) * 1.12;
      r.phase += dt * ((Math.PI * runSpd) / runStepLen);
      applyStridePose(r.mesh.userData.limbs, r.phase, 0.76, true);
    }

    // 看台观众转头追踪大场足球，并在射门时欢呼挥臂
    const ballZ = this.bigSoccer.ballPos.z;
    const cheering = this.bigSoccer.shotEventTimer > 0;
    for (const sp of this.spectators) {
      const limbs = sp.mesh.userData.limbs;
      const lookAngle = THREE.MathUtils.clamp((sp.z - ballZ) * 0.015, -0.55, 0.55);
      limbs.headGroup.rotation.y = THREE.MathUtils.lerp(limbs.headGroup.rotation.y, lookAngle, dt * 4);
      if (cheering) {
        const wave = Math.sin(elapsed * 14 + sp.seed) * 0.3;
        limbs.armL.rotation.set(-2.5 + wave, 0, -0.25);
        limbs.armR.rotation.set(-2.5 - wave, 0, 0.25);
        limbs.forearmL.rotation.x = -0.2;
        limbs.forearmR.rotation.x = -0.2;
      } else {
        limbs.armL.rotation.set(-0.35, 0, -0.10); limbs.forearmL.rotation.x = -0.65;
        limbs.armR.rotation.set(-0.35, 0, 0.10); limbs.forearmR.rotation.x = -0.65;
      }
    }
  }
}

const MOVE_DIR_BY_CODE = Object.freeze({
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
});

const MOVE_CODE_BY_KEY_FALLBACK = Object.freeze({
  w: 'KeyW', W: 'KeyW',
  s: 'KeyS', S: 'KeyS',
  a: 'KeyA', A: 'KeyA',
  d: 'KeyD', D: 'KeyD',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
});

export function resolveShiftKeyCode(e) {
  if (!e) return null;
  const code = resolveEventKeyCode(e);
  if (code && matchesBind(code, 'sprint')) return code;
  const sp = getBind('sprint');
  if ((sp === 'ShiftLeft' || sp === 'ShiftRight') && (e.key === 'Shift' || e.keyCode === 16)) {
    return e.location === 2 ? 'ShiftRight' : 'ShiftLeft';
  }
  return null;
}

export function resolveMoveDirCode(e) {
  if (!e) return null;
  const code = resolveEventKeyCode(e);
  if (code && getMoveDirByCode(code)) return code;
  return null;
}

/**
 * 统一键盘疾跑状态机（供主校园与虚拟社区共用，全面支持自定义移动键与加速键）：
 * 1. 默认左右 Shift（ShiftLeft / ShiftRight）或任意自定义加速键均可靠触发加速，兼容中文输入法/空 e.code/跨弹窗按住及 Windows 双 Shift 丢 keyup 修复；
 * 2. 快速双击任意当前绑定的方向键（默认 WASD 或未改绑的 ↑↓←→，默认 350ms 窗口）进入疾跑，期间斜走或连续换向保持奔跑，松开全部方向键自动退出。
 */
export function createSprintInputTracker(keys, { doubleTapMs = 350 } = {}) {
  let shiftModHeld = false;
  let sawShiftModifier = false;
  let doubleTapActive = false;
  let lastTapDir = null;
  let lastTapDownMs = 0;
  let lastTapReleased = false;

  function isSprintBoundToShift() {
    const sp = getBind('sprint');
    return sp === 'ShiftLeft' || sp === 'ShiftRight';
  }

  function isDirHeld(dir) {
    if (dir === 'up') return isActionKeyActive(keys, 'moveForward');
    if (dir === 'down') return isActionKeyActive(keys, 'moveBack');
    if (dir === 'left') return isActionKeyActive(keys, 'moveLeft');
    if (dir === 'right') return isActionKeyActive(keys, 'moveRight');
    return false;
  }

  function hasAnyDirKey() {
    return isDirHeld('up') || isDirHeld('down') || isDirHeld('left') || isDirHeld('right');
  }

  function onKeyDown(e, opts = {}) {
    if (!e) return null;
    const shiftBound = isSprintBoundToShift();
    const sprintCode = resolveShiftKeyCode(e);
    if (sprintCode) {
      keys.add(sprintCode);
      if (shiftBound && e.shiftKey) sawShiftModifier = true;
      shiftModHeld = false;
      return sprintCode;
    }

    if (shiftBound) {
      if (e.shiftKey) {
        sawShiftModifier = true;
        if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) {
          shiftModHeld = true;
        }
      } else {
        shiftModHeld = false;
        if (sawShiftModifier) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        }
      }
    } else {
      shiftModHeld = false;
      sawShiftModifier = false;
    }

    const dirCode = resolveMoveDirCode(e);
    if (!dirCode) return null;

    const alreadyDown = keys.has(dirCode);
    keys.add(dirCode);
    if (!e.repeat && !alreadyDown && !doubleTapActive) {
      const dir = getMoveDirByCode(dirCode);
      const now = Number.isFinite(opts.now) ? opts.now : performance.now();
      const allowed = !opts.allowDoubleTapDir || opts.allowDoubleTapDir(dir, dirCode);
      if (allowed) {
        if (lastTapDir === dir && lastTapReleased && (now - lastTapDownMs) <= doubleTapMs) {
          doubleTapActive = true;
          lastTapDir = null;
          lastTapDownMs = 0;
          lastTapReleased = false;
        } else {
          lastTapDir = dir;
          lastTapDownMs = now;
          lastTapReleased = false;
        }
      } else {
        lastTapDir = null;
        lastTapDownMs = 0;
        lastTapReleased = false;
      }
    }
    return dirCode;
  }

  function onKeyUp(e) {
    if (!e) return null;
    const shiftBound = isSprintBoundToShift();
    const sprintCode = resolveShiftKeyCode(e);
    if (sprintCode) {
      keys.delete(sprintCode);
      if (shiftBound) {
        if (!e.code || (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight')) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        } else if (sawShiftModifier && e.shiftKey === false) {
          keys.delete('ShiftLeft');
          keys.delete('ShiftRight');
        }
      }
      shiftModHeld = false;
      return sprintCode;
    }

    if (shiftBound && e.shiftKey === false) {
      shiftModHeld = false;
      if (sawShiftModifier) {
        keys.delete('ShiftLeft');
        keys.delete('ShiftRight');
      }
    }

    const dirCode = resolveMoveDirCode(e);
    if (dirCode) {
      keys.delete(dirCode);
      const dir = getMoveDirByCode(dirCode);
      if (lastTapDir === dir && !isDirHeld(dir)) {
        lastTapReleased = true;
      }
      if (doubleTapActive && !hasAnyDirKey()) {
        doubleTapActive = false;
      }
      return dirCode;
    }

    if (e.code) keys.delete(e.code);
    return null;
  }

  function isShiftHeld() {
    return isActionKeyActive(keys, 'sprint') || (isSprintBoundToShift() && shiftModHeld);
  }

  function isDoubleTapActive(requireForwardOnly = false) {
    if (!doubleTapActive) return false;
    const stillHeld = requireForwardOnly ? isDirHeld('up') : hasAnyDirKey();
    if (!stillHeld) {
      doubleTapActive = false;
      return false;
    }
    return true;
  }

  function isSprinting(requireForwardOnly = false) {
    return isShiftHeld() || isDoubleTapActive(requireForwardOnly);
  }

  function reset() {
    shiftModHeld = false;
    doubleTapActive = false;
    lastTapDir = null;
    lastTapDownMs = 0;
    lastTapReleased = false;
  }

  return {
    onKeyDown,
    onKeyUp,
    isShiftHeld,
    isDoubleTapActive,
    isSprinting,
    reset,
  };
}
