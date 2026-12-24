import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  createPixelHuman3D,
  setRemoteRestPose,
  disposeRemotePoseGeometry,
  applyPixelHumanOutfit,
  applyStridePose,
  applyActionPose,
  applyRidePose,
  applyPillionPose,
  applyHandHoldOverlay,
  applyHoldNoSmokeSignOverlay,
  applyNoseCoverOverlay,
  applySnowHitOverlay,
  setIceSkatesVisible,
  updateSmokeSmellWisps,
  setPixelHumanRedCard,
  setPixelHumanNoSmokeSign,
  resetNeutralPose,
  smoothYaw,
  CHARACTER_ACTIONS,
  getCharacterActionMeta,
  getActionHeadOffset,
  OUTFIT_DEFAULTS,
  CAMPUS_13_OUTFITS,
  CAMPUS_COLOR_PALETTE,
  getCampusOutfitById,
  getCampusOutfitDefaultColors,
  buildCampusOutfit,
} from '../../avatar-studio/src/character.js';
import { createRideableVehicleMesh } from '../../world-kits/src/campus-bikes.js';
import { createDrivableCarMesh, CAR_CODE_TO_KIND, getCarKindMeta } from '../../world-kits/src/campus-cars.js';
import { applyCampusPixelShading } from '../../art-engine/src/pixel-shading.js';
import { FORUM_BUILDING_TREE } from './forum-config.js';
// 虚拟社区改为点击时按需动态 import('./community-ui.js')，避免首屏打包/解析 800KB 社区代码
import { getLang, setLang, tr, onLangChange, LANG_META, normalizeLang } from './i18n.js';
import { initCampusAnalytics, trackFeature, getVisitorId, getDeviceType } from '../../art-engine/src/campus-analytics.js';
import { initCampusXiaoxiaoUI } from './campus-xiaoxiao-ui.js';
import { setAliyunCaptchaConfig, runWithAliyunCaptcha } from './campus-captcha.js';
import {
  createCampusPatrolClient,
  formatPatrolTime,
  GOLD_NAME_POINTS,
  GUARDIAN_POINTS,
  POUND_GRANT_COUNT,
  SMOKE_SMELL_RADIUS_M,
} from '../../minigames-system/patrol-qte/campus-patrol.js';
import {
  DEFAULT_KEYBINDS,
  KEYBIND_SCHEMA,
  MOUSE_ORBIT_OPTIONS,
  isValidKeyCode,
  getKeybinds,
  getBind,
  isDefaultKeybinds,
  setBind,
  resetKeybinds,
  applyKeybindsObject,
  onKeybindsChange,
  isDirectionKeyCode,
  formatKeyCode,
  getMoveKeysCompactLabel,
  resolveEventKeyCode,
  isMobileTouchUI,
} from '../../art-engine/src/campus-keybinds.js';
import {
  initTouchLayoutSystem,
  hasCustomTouchLayout,
  onTouchLayoutChange,
  openTouchLayoutEditor,
  isTouchLayoutEditorOpen,
} from '../../art-engine/src/campus-touch-layout.js';

/**
 * hibuaa · 原版游戏 UI、账号学生卡、3D 换装槽、实时天气时钟、底部聊天举牌与 3D 多人联机模块
 * 100% 对接现有后端 tools/api.js 与 tools/online.js（无需修改任何后端或旧主工程代码）：
 * - 坐标映射：1 联机格 = 1.5m 真实世界（gx = round((wx + 450) / 1.5), gy = round((wz + 660) / 1.5)），视野半径 40 格 = 60m；
 * - 3D 换装云端同步：将 3D 角色配置编码为标准 64×128 PNG（含左上隐形魔数色带）存入 /api/skin，学生卡与联机好友实时同步
*/

const TILE_M = 1.5;
const OX = 450;
const OZ = 660;
const CW = 16;
const CH = 32;
const HAIR_STYLES = ['short', 'long', 'cap', 'beanie', 'spiky', 'pompadour', 'crew', 'pigtails', 'ponytail', 'bun', 'bob_band', 'bob_clip', 'bucket'];

const DEFAULT_OUTFIT = { ...OUTFIT_DEFAULTS };

// 13 套大地图 3D 方块小人预设着装 —— 与 2D 热血高清小人 (campus_13chars_24poses_2x.png 0..12) 严格 1:1 一一对应
const OUTFIT_PRESETS = CAMPUS_13_OUTFITS;

// 学生卡 3D 实拍证件照底色预设
const AVATAR_PRESETS = [
  { id: 'idbg_blue',   name: '经典证件蓝', bgTop: '#c8def6', bgBot: '#9ebfe6' },
  { id: 'idbg_buaa',   name: '北航晴空蓝', bgTop: '#7db7e8', bgBot: '#4c8fcc' },
  { id: 'idbg_white',  name: '纯净白底',   bgTop: '#f8fafc', bgBot: '#e8edf4' },
  { id: 'idbg_red',    name: '复古证件红', bgTop: '#dd6161', bgBot: '#bd4145' },
  { id: 'idbg_gray',   name: '求是浅灰',   bgTop: '#dfe4ea', bgBot: '#c4ccd6' },
  { id: 'idbg_cream',  name: '银杏暖米',   bgTop: '#f6ebd6', bgBot: '#e5d1ab' },
  { id: 'idbg_sakura', name: '海棠樱花粉', bgTop: '#f8dfe8', bgBot: '#eabfd0' },
  { id: 'idbg_mint',   name: '绿园薄荷',   bgTop: '#d5f0e7', bgBot: '#aedccb' },
];

const VTXT = { none: '未认证', pending: '审核中', student: '在校生', alumni: '校友' };
const VEN2 = { none: 'UNVERIFIED', pending: 'PENDING', student: 'STUDENT', alumni: 'ALUMNI' };
const VCN  = { none: '访客', pending: '学生', student: '学生', alumni: '校友' };
const VEN  = { none: 'VISITOR', pending: 'STUDENT', student: 'STUDENT', alumni: 'ALUMNI' };

const GENDER_LABELS = { '': '保密', male: '男', female: '女', other: '其他' };
const GENDER_OPTIONS = [
  { id: '', label: '保密' },
  { id: 'male', label: '男' },
  { id: 'female', label: '女' },
  { id: 'other', label: '其他' },
];
const BUAA_COLLEGES = [
  '材料科学与工程学院', '电子信息工程学院', '自动化科学与电气工程学院', '能源与动力工程学院',
  '航空科学与工程学院', '计算机学院', '机械工程及自动化学院', '经济管理学院', '数学科学学院',
  '生物与医学工程学院', '人文社会科学学院', '外国语学院', '交通科学与工程学院', '可靠性与系统工程学院',
  '宇航学院', '飞行学院', '仪器科学与光电工程学院', '软件学院', '物理学院', '法学院',
  '新媒体艺术与设计学院', '化学学院', '马克思主义学院', '前沿科学技术创新研究院',
  '集成电路科学与工程学院', '人工智能研究院', '网络空间安全学院', '中法工程师学院',
  '北航学院', '未来空天技术学院', '国家卓越工程师学院',
];
const GRAD_YEAR_PRESETS = [
  '2026级', '2025级', '2024级', '2023级', '2022级', '2021级', '2020级', '2019级', '硕博研究生', '已毕业校友',
];

const LOCAL_OUTFIT_KEY = 'campus3d_outfit_v2';
const LOCAL_AVATAR_KEY = 'campus3d_idphoto_bg_v2';
const LOCAL_SET_KEY    = 'campus3d_set_v1';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hexToRgb = (hex) => {
  const h = String(hex || '#2d68c4').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
};
const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
const shadeHex = (hex, factor) => {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
};

// ==================================================
// 1. 3D 装扮 <-> 标准 64×128 像素角色表 PNG 编解码（100% 兼容 /api/skin）
// ==================================================
function drawPixelMiniCell(ctx, ox, oy, dir, frame, cfg) {
  // dir: 0=down, 1=right, 2=up, 3=left; frame: 0/2=idle, 1=stepL, 3=stepR
  const step = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const bob = step !== 0 ? 1 : 0;
  const fill = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(ox + x, oy + y, w, h); };

  const skin = '#f2c8a2';
  const hair = cfg.hairColor || '#261e1b';
  const hairDk = shadeHex(hair, 0.72);
  const shirt = cfg.shirtColor || '#2d68c4';
  const shirtDk = shadeHex(shirt, 0.75);
  const pants = cfg.pantsColor || '#2c3648';
  const pantsDk = shadeHex(pants, 0.75);
  const shoe = cfg.shoeColor || '#243045';
  const pack = '#3b4859';

  // 阴影脚底
  fill(4, 29, 8, 2, 'rgba(30,24,18,0.28)');

  // 腿 & 鞋
  const lyL = 22 + (step < 0 ? -1 : 0);
  const lyR = 22 + (step > 0 ? -1 : 0);
  if (dir === 0 || dir === 2) {
    fill(5, lyL, 3, 6, pants); fill(8, lyR, 3, 6, pantsDk);
    fill(5, lyL + 5, 3, 2, shoe); fill(8, lyR + 5, 3, 2, shoe);
    fill(5, lyL + 7, 3, 1, '#f4f4f0'); fill(8, lyR + 7, 3, 1, '#f4f4f0');
  } else {
    fill(6 + step, 22, 4, 6, pants);
    fill(6 + step, 27, 4, 2, shoe);
    fill(6 + step, 29, 4, 1, '#f4f4f0');
  }

  // 背面书包（朝上/侧面先画）
  if (cfg.backpack && dir === 1) fill(3, 14 + bob, 3, 7, pack);
  if (cfg.backpack && dir === 3) fill(10, 14 + bob, 3, 7, pack);

  // 躯干上衣 & 手臂（支持撞色棒球袖/无袖裸臂/白大褂/格纹/领口/围巾/短裙/运动短裤）
  const sleeve = cfg.sleeveless ? skin : (cfg.sleeveColor || shirtDk);
  fill(4, 13 + bob, 8, 9, shirt);
  fill(4, 20 + bob, 8, 2, cfg.longCoat ? shirt : pants);
  if (cfg.plaid) {
    fill(4, 15 + bob, 8, 1, cfg.stripeColor || '#dce8f8');
    fill(4, 18 + bob, 8, 1, cfg.stripeColor || '#dce8f8');
    fill(6, 13 + bob, 1, 8, cfg.stripeColor || '#dce8f8');
    fill(9, 13 + bob, 1, 8, cfg.stripeColor || '#dce8f8');
  } else if (cfg.stripeColor && Number(cfg.hdCharId) !== 0) {
    fill(5, 15 + bob, 6, 1, cfg.stripeColor);
  }
  if (cfg.collarColor) fill(5, 13 + bob, 6, 2, cfg.collarColor);
  if (cfg.scarfColor) {
    fill(4, 12 + bob, 8, 2, cfg.scarfColor);
    fill(9, 14 + bob, 2, 4, cfg.scarfColor);
  }
  if (cfg.longCoat) fill(4, 21 + bob, 8, 4, shirt);
  if (cfg.skirt) {
    fill(4, 21 + bob, 8, 3, pants);
    fill(5, 24 + bob, 2, 3, skin);
    fill(9, 24 + bob, 2, 3, skin);
  } else if (cfg.shorts) {
    fill(5, 22 + bob, 3, 2, pants);
    fill(8, 22 + bob, 3, 2, pantsDk);
    fill(5, 24 + bob, 3, 3, skin);
    fill(8, 24 + bob, 3, 3, skin);
  }
  const sleeveHeight = cfg.shortSleeve ? 4 : 7;
  const forearmHeight = cfg.shortSleeve ? 5 : 2;
  if (dir === 0 || dir === 2) {
    fill(2, 14 + bob + (step > 0 ? 1 : 0), 2, sleeveHeight, sleeve);
    fill(2, 14 + bob + sleeveHeight + (step > 0 ? 1 : 0), 2, forearmHeight, skin);
    fill(12, 14 + bob + (step < 0 ? 1 : 0), 2, sleeveHeight, sleeve);
    fill(12, 14 + bob + sleeveHeight + (step < 0 ? 1 : 0), 2, forearmHeight, skin);
  } else {
    fill(6 - step, 14 + bob, 3, sleeveHeight, sleeve);
    fill(6 - step, 14 + bob + sleeveHeight, 3, forearmHeight, skin);
  }
  if (cfg.backpack && dir === 2) {
    fill(4, 14 + bob, 8, 7, cfg.packColor || pack);
    fill(5, 16 + bob, 6, 3, shadeHex(cfg.packColor || pack, 1.24));
  }

  // 头部
  fill(4, 5 + bob, 8, 8, skin);
  if (dir === 0) {
    fill(5, 9 + bob, 2, 2, '#222'); fill(9, 9 + bob, 2, 2, '#222');
    if (cfg.glasses) { fill(4, 9 + bob, 8, 1, '#1e2228'); fill(5, 11 + bob, 2, 1, '#1e2228'); fill(9, 11 + bob, 2, 1, '#1e2228'); }
  } else if (dir === 1) {
    fill(9, 9 + bob, 2, 2, '#222');
  } else if (dir === 3) {
    fill(5, 9 + bob, 2, 2, '#222');
  }

  // 发型 / 帽子（覆盖全部 13 套对应款式）
  if (cfg.hairStyle === 'cap') {
    const capCol = cfg.capColor || '#2d68c4';
    fill(3, 4 + bob, 10, 4, capCol);
    if (dir === 0) fill(6, 5 + bob, 4, 2, '#f4f6fa');
    fill(dir === 3 ? 1 : dir === 1 ? 7 : 3, 6 + bob, dir === 0 || dir === 2 ? 10 : 8, 2, shadeHex(capCol, 0.76));
    if (dir === 2) fill(4, 7 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'bucket') {
    const bCol = cfg.capColor || '#b49e72';
    fill(4, 3 + bob, 8, 4, bCol);
    fill(2, 6 + bob, 12, 2, shadeHex(bCol, 0.84));
    if (dir === 2) fill(4, 8 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'beanie') {
    const bCol = cfg.beanieColor || '#d45828';
    fill(4, 3 + bob, 8, 4, bCol);
    fill(3, 6 + bob, 10, 2, shadeHex(bCol, 0.78));
    fill(7, 2 + bob, 2, 2, '#f5f5f2');
    if (dir === 2) fill(4, 8 + bob, 8, 4, hair);
  } else if (cfg.hairStyle === 'pigtails') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(1, 7 + bob, 2, 6, hairDk);
    fill(13, 7 + bob, 2, 6, hairDk);
    if (dir === 2) fill(3, 6 + bob, 10, 6, hair);
  } else if (cfg.hairStyle === 'ponytail') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 4, hairDk);
    fill(11, 6 + bob, 2, 4, hairDk);
    if (dir !== 0) fill(dir === 1 ? 2 : dir === 3 ? 12 : 6, 6 + bob, 3, 8, hairDk);
  } else if (cfg.hairStyle === 'bun') {
    fill(6, 2 + bob, 4, 3, hair);
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 4, hairDk);
    fill(11, 6 + bob, 2, 4, hairDk);
  } else if (cfg.hairStyle === 'bob_band' || cfg.hairStyle === 'bob_clip') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 7 + bob, 2, 6, hairDk);
    fill(11, 7 + bob, 2, 6, hairDk);
    if (cfg.hairStyle === 'bob_band') fill(3, 6 + bob, 10, 2, cfg.headbandColor || '#d93842');
    else if (dir === 0) fill(10, 6 + bob, 2, 1, cfg.headbandColor || '#f2cf78');
    if (dir === 2) fill(3, 6 + bob, 10, 8, hair);
  } else if (cfg.hairStyle === 'long') {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 7 + bob, 2, 8, hairDk);
    fill(11, 7 + bob, 2, 8, hairDk);
    if (dir === 2) fill(3, 6 + bob, 10, 10, hair);
  } else if (cfg.hairStyle === 'pompadour') {
    fill(3, 2 + bob, 10, 3, hair);
    fill(3, 4 + bob, 10, 3, hair);
    fill(3, 6 + bob, 2, 3, hairDk);
    fill(11, 6 + bob, 2, 3, hairDk);
    if (dir === 2) fill(4, 6 + bob, 8, 6, hair);
  } else {
    fill(3, 4 + bob, 10, 4, hair);
    fill(3, 6 + bob, 2, 3, hairDk);
    fill(11, 6 + bob, 2, 3, hairDk);
    if (dir === 2) fill(4, 6 + bob, 8, 6, hair);
  }
}

export function encodeOutfitToSkinCanvas(outfit) {
  const cfg = typeof outfit?.hdCharId === 'number'
    ? buildCampusOutfit(outfit.hdCharId, {
        customHairColor: outfit.customHairColor || '',
        customShirtColor: outfit.customShirtColor || '',
        customPantsColor: outfit.customPantsColor || '',
      })
    : { ...DEFAULT_OUTFIT, ...(outfit || {}) };
  const cv = mkCanvas(64, 128);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      drawPixelMiniCell(ctx, c * CW, r * CH, r, c, cfg);
    }
  }
  // 在 (0..6, 0) 嵌入极低透明度的 3D 装扮元数据（兼容旧版皮肤读取）
  const img = ctx.getImageData(0, 0, 8, 1);
  const d = img.data;
  const hairIdx = Math.max(0, HAIR_STYLES.indexOf(cfg.hairStyle));
  const [hr, hg, hb] = hexToRgb(cfg.hairColor);
  const [sr, sg, sb] = hexToRgb(cfg.shirtColor);
  const [pr, pg, pb] = hexToRgb(cfg.pantsColor);
  const [kr, kg, kb] = hexToRgb(cfg.shoeColor);
  const put = (i, r, g, b) => { d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 2; };
  put(0, 0xB0, 0xAA, 0x3D);
  put(1, 1, hairIdx, cfg.backpack ? 1 : 0);
  put(2, hr, hg, hb);
  put(3, sr, sg, sb);
  put(4, pr, pg, pb);
  put(5, kr, kg, kb);
  ctx.putImageData(img, 0, 0);
  // 在底行空白角 (59..63, 127) 写入不透明无损 v2 穿搭色块（hdCharId + 头发/上衣/下装自定义 RGB，100% 避开 premultiplied-alpha 量化误差）
  if (typeof cfg.hdCharId === 'number' && cfg.hdCharId >= 0 && cfg.hdCharId < CAMPUS_13_OUTFITS.length) {
    const foot = ctx.createImageData(5, 1);
    const fd = foot.data;
    const setPx = (idx, r, g, b) => { fd[idx * 4] = r; fd[idx * 4 + 1] = g; fd[idx * 4 + 2] = b; fd[idx * 4 + 3] = 255; };
    const hasH = !!cfg.customHairColor;
    const hasS = !!cfg.customShirtColor;
    const hasP = !!cfg.customPantsColor;
    const flags = 0xA0 | (hasH ? 1 : 0) | (hasS ? 2 : 0) | (hasP ? 4 : 0);
    const [chr, chg, chb] = hasH ? hexToRgb(cfg.customHairColor) : [0, 0, 0];
    const [csr, csg, csb] = hasS ? hexToRgb(cfg.customShirtColor) : [0, 0, 0];
    const [cpr, cpg, cpb] = hasP ? hexToRgb(cfg.customPantsColor) : [0, 0, 0];
    setPx(0, 0xB0, 0xAA, 0xC2);
    setPx(1, cpr, cpg, cpb);
    setPx(2, csr, csg, csb);
    setPx(3, chr, chg, chb);
    setPx(4, 0x5D, cfg.hdCharId, flags);
    ctx.putImageData(foot, 59, 127);
  }
  return cv;
}

export function decodeSkinToOutfit(img) {
  try {
    const cv = mkCanvas(64, 128);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 64, 128);
    const foot = ctx.getImageData(59, 127, 5, 1).data;
    // v2 无损标签：带 13 套编号 + 头发/上衣/下装自定义色
    if (
      foot[0] === 0xB0 && foot[1] === 0xAA && foot[2] === 0xC2 && foot[3] === 255 &&
      foot[16] === 0x5D && foot[19] === 255 && foot[17] < CAMPUS_13_OUTFITS.length &&
      (foot[18] & 0xF8) === 0xA0
    ) {
      const flags = foot[18];
      return buildCampusOutfit(foot[17], {
        customHairColor: (flags & 1) ? rgbToHex(foot[12], foot[13], foot[14]) : '',
        customShirtColor: (flags & 2) ? rgbToHex(foot[8], foot[9], foot[10]) : '',
        customPantsColor: (flags & 4) ? rgbToHex(foot[4], foot[5], foot[6]) : '',
      });
    }
    // 兼容 v1 标签
    if (foot[19] === 255 && foot[16] === 0x5C && foot[18] === 0xA5 && foot[17] < CAMPUS_13_OUTFITS.length) {
      return getCampusOutfitById(foot[17]);
    }
    const d = ctx.getImageData(0, 0, 8, 1).data;
    if (d[0] === 0xB0 && d[1] === 0xAA && d[2] === 0x3D && d[4] === 1) {
      return {
        ...DEFAULT_OUTFIT,
        hairStyle: HAIR_STYLES[d[5]] || 'short',
        backpack: d[6] !== 0,
        hairColor: rgbToHex(d[8], d[9], d[10]),
        shirtColor: rgbToHex(d[12], d[13], d[14]),
        pantsColor: rgbToHex(d[16], d[17], d[18]),
        shoeColor: rgbToHex(d[20], d[21], d[22]),
      };
    }
    // 兼容旧版 2D 皮肤：按代表像素采色
    const sample = (x, y) => {
      const p = ctx.getImageData(x, y, 1, 1).data;
      return p[3] > 60 ? rgbToHex(p[0], p[1], p[2]) : null;
    };
    return {
      ...DEFAULT_OUTFIT,
      hairColor: sample(8, 6) || DEFAULT_OUTFIT.hairColor,
      shirtColor: sample(8, 16) || DEFAULT_OUTFIT.shirtColor,
      pantsColor: sample(7, 24) || DEFAULT_OUTFIT.pantsColor,
    };
  } catch {
    return { ...DEFAULT_OUTFIT };
  }
}

function loadImg(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('图片加载失败'));
    im.src = src;
  });
}

// 异步分包破缓存重试工具：保留首轮静态字面量 import() 保证 esbuild ESM 拆包不变；
// 首轮失败后仅允许对同源白名单路径追加 ?r= 参数退避重试，并在全败时用 1 次 HEAD 探针区分 404 热更失效与网络波动
const LAZY_CHUNK_ALLOWED_PATH_RE = /^\/(?:chunks\/[A-Za-z0-9._-]+|demo3d\/(?:community|nekketsu)\/[A-Za-z0-9._/-]+)\.js$/;

function normalizeAllowedLazyChunkUrl(rawUrl, targetPathRe = null) {
  if (!rawUrl || typeof location === 'undefined') return '';
  try {
    const cleaned = String(rawUrl).trim().replace(/[),.;'"]+$/, '');
    const u = new URL(cleaned, location.origin);
    if (u.origin !== location.origin) return '';
    if (u.pathname.includes('..') || u.pathname.includes('\\')) return '';
    if (!LAZY_CHUNK_ALLOWED_PATH_RE.test(u.pathname)) return '';
    if (targetPathRe && !targetPathRe.test(u.pathname)) return '';
    return `${u.origin}${u.pathname}`;
  } catch {
    return '';
  }
}

function extractUrlsFromChunkError(err) {
  const texts = [err?.message, err?.stack].filter((v) => typeof v === 'string' && v);
  const out = [];
  const seen = new Set();
  const re = /(?:https?:\/\/[^\s'"<>()]+|\/(?:chunks|demo3d\/(?:community|nekketsu))\/[^\s'"<>()]+?\.js(?:[?#][^\s'"<>()]*)?)/g;
  for (const txt of texts) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(txt))) {
      if (!seen.has(m[0])) {
        seen.add(m[0]);
        out.push(m[0]);
      }
    }
  }
  return out;
}

function findLazyChunkBaseUrl(err, targetPathRe, devFallbackRel = '') {
  const errUrls = extractUrlsFromChunkError(err);
  for (const raw of errUrls) {
    const hit = normalizeAllowedLazyChunkUrl(raw, targetPathRe);
    if (hit) return hit;
  }
  try {
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const entries = performance.getEntriesByType('resource');
      for (let i = entries.length - 1; i >= 0; i--) {
        const name = entries[i]?.name;
        if (!name) continue;
        const hit = normalizeAllowedLazyChunkUrl(name, targetPathRe);
        if (hit) return hit;
      }
    }
  } catch {}
  if (devFallbackRel && typeof import.meta !== 'undefined' && import.meta.url && /\/demo3d\/campus-online-ui\.js(?:[?#]|$)/.test(import.meta.url)) {
    try {
      const resolved = new URL(devFallbackRel, import.meta.url).href;
      const hit = normalizeAllowedLazyChunkUrl(resolved, targetPathRe);
      if (hit) return hit;
    } catch {}
  }
  return '';
}

function findLazyChunkProbeUrl(err, fallbackBaseUrl) {
  const errUrls = extractUrlsFromChunkError(err);
  for (const raw of errUrls) {
    const hit = normalizeAllowedLazyChunkUrl(raw, null);
    if (hit) return hit;
  }
  return fallbackBaseUrl || '';
}

function importModuleByDynamicUrl(url) {
  return import(url);
}

function sleepLazyChunkMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeLazyChunkNotFound(probeUrl) {
  if (!probeUrl || typeof fetch !== 'function') return false;
  let timer = null;
  try {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    if (controller) timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(probeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller ? controller.signal : undefined,
    });
    return !!(resp && resp.status === 404);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createLazyChunkLoader({ primaryImport, targetPathRe, devFallbackRel = '', validateModule = null }) {
  const state = {
    retryBaseUrl: '',
    manualSeq: 0,
  };
  const retryDelays = [350, 900];
  const verifyMod = (mod) => {
    if (validateModule && !validateModule(mod)) {
      throw new Error('Lazy chunk export invalid');
    }
    return mod;
  };

  return async function loadLazyChunk() {
    let lastErr = null;
    let probeUrl = state.retryBaseUrl;

    try {
      if (state.retryBaseUrl) {
        const bustUrl = `${state.retryBaseUrl}?r=${Date.now()}_m${++state.manualSeq}`;
        return verifyMod(await importModuleByDynamicUrl(bustUrl));
      }
      return verifyMod(await primaryImport());
    } catch (err) {
      lastErr = err;
      const detectedBase = findLazyChunkBaseUrl(err, targetPathRe, devFallbackRel);
      if (detectedBase) state.retryBaseUrl = detectedBase;
      probeUrl = findLazyChunkProbeUrl(err, state.retryBaseUrl);
    }

    if (state.retryBaseUrl) {
      for (let i = 0; i < retryDelays.length; i++) {
        const attempt = i + 1;
        await sleepLazyChunkMs(retryDelays[i]);
        try {
          const retryUrl = `${state.retryBaseUrl}?r=${Date.now()}_${attempt}`;
          return verifyMod(await importModuleByDynamicUrl(retryUrl));
        } catch (err) {
          lastErr = err;
          probeUrl = findLazyChunkProbeUrl(err, state.retryBaseUrl);
        }
      }
    }

    const isNotFound = await probeLazyChunkNotFound(probeUrl);
    const finalErr = lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Chunk load failed'));
    try { finalErr.chunkNotFound = isNotFound; } catch {}
    throw finalErr;
  };
}

// ==================================================
// 2. 主初始化：原版 HUD + 天气时钟 + 学生卡/认证/3D换装/设置 + 底部聊天举牌 + 3D 联机
// ==================================================
export function initCampusGameUI(opts) {
  const {
    scene,
    player,
    getCamera,
    getGroundY,
    getArtStyle,
    setArtStyle,
    getProjection,
    setProjection,
    projectionList,
    getViewMode,
    setViewMode,
    viewModeList,
    getTimePreset,
    setTimePreset,
    getQuality,
    setQuality,
    getPowerSave,
    setPowerSave,
    getClickMove,
    setClickMove,
    getSnowEnabled,
    setSnowEnabled,
    onBuildSnowman,
    onShovelSnowman,
    onCraftSnowball,
    onThrowSnowball,
    onSnowballAction,
    onStartSnowballAim,
    onThrowSnowballAtRemote,
    onSnowNetworkEvent,
    onSnowSyncList,
    onSnowSelfState,
    getSelfSnowHp,
    getSnowFightHudState,
    getFollowPlayer,
    setFollowPlayer,
    artStyleList,
    clearMovementKeys,
    onBanner,
    capturePlayerState,
    restorePlayerState,
    isTeleporting,
    getZoneName,
    getActiveCampus,
    switchCampus,
    teleportToCoords,
  } = opts;

  let activeCampusId = typeof getActiveCampus === 'function' ? getActiveCampus() : 'xueyuanlu';

  const uiOverlay = document.getElementById('post_ui');
  const uiCard = uiOverlay.querySelector('.card');
  const hudOnlineEl = document.getElementById('hud-online');
  const hudOnlineCountEl = document.getElementById('hud-online-count');
  const hudFriendCountEl = document.getElementById('hud-friend-count');
  const hudOnlineTipEl = document.getElementById('hud-online-tip');
  const btnProfile = document.getElementById('btn-profile');
  const btnSettings = document.getElementById('btn-settings');
  const btnBugReport = document.getElementById('btn-bug-report');
  const btnForum = document.getElementById('btn-forum');
  const btnXiaoxiao = document.getElementById('btn-xiaoxiao');
  const forumDrawer = document.getElementById('forum-drawer');
  const fdRefreshBtn = document.getElementById('fd-refresh');
  const fdCloseBtn = document.getElementById('fd-close');
  const fdCrumbEl = document.getElementById('fd-crumb');
  const fdToolbarEl = document.getElementById('fd-toolbar');
  const fdBodyEl = document.getElementById('fd-body');
  let xiaoxiaoUI = null;
  const openXiaoxiaoChat = () => xiaoxiaoUI?.open();
  const closeXiaoxiaoChat = () => xiaoxiaoUI?.close();
  const isXiaoxiaoOpen = () => !!xiaoxiaoUI?.isOpen();
  const syncXiaoxiaoSubtitle = () => xiaoxiaoUI?.syncSubtitle();
  const hudDockEl = document.getElementById('hud-dock');
  const bladeStackEl = document.getElementById('blade-stack');
  const bladeScrimEl = document.getElementById('blade-scrim');
  const bladePagerEl = document.getElementById('blade-pager');
  const bladePagerCloseEl = document.getElementById('blade-pager-close');
  const bladeTabFriendsBadgeEl = document.getElementById('blade-tab-friends-badge');
  const bladeTrackEl = document.getElementById('blade-track');
  const bladeEls = {
    profile: document.getElementById('blade-profile'),
    friends: document.getElementById('blade-friends'),
  };
  const bladeProfileTitleEl = document.getElementById('blade-profile-title');
  const bladeProfileSubEl = document.getElementById('blade-profile-sub');
  const bladeProfileToolsEl = document.getElementById('blade-profile-tools');
  const bladeProfileBodyEl = document.getElementById('blade-profile-body');
  const bladeProfileFootEl = document.getElementById('blade-profile-foot');
  const bladeFriendsSubEl = document.getElementById('blade-friends-sub');
  const bladeFriendsRefreshBtn = document.getElementById('blade-friends-refresh');
  const bladeFriendsTabsEl = document.getElementById('blade-friends-tabs');
  const bladeFriendsBodyEl = document.getElementById('blade-friends-body');
  const settingsDropdown = document.getElementById('settings-dropdown');
  const settingsDropdownScroll = document.getElementById('settings-dropdown-scroll');
  const settingsDropdownBody = document.getElementById('settings-dropdown-body');
  const btnSettingsClose = document.getElementById('btn-settings-close');
  const btnLang = document.getElementById('btn-lang');
  const dockLangCodeEl = document.getElementById('dock-lang-code');
  const langDropdown = document.getElementById('lang-dropdown');
  const pillViewMode = document.getElementById('pill-viewmode');
  const pillProjection = document.getElementById('pill-projection');
  const pillClickMove = document.getElementById('pill-clickmove');
  const pillUiVisible = document.getElementById('pill-ui-visible');
  const btnPhotoDockEl = document.getElementById('btn-photo-dock');
  let photoModeActive = false;
  let _photoModeEnteredAt = 0;
  const bannerEl = document.getElementById('banner');
  const overheadLayer = document.getElementById('overhead-layer');

  // ---- 唯一顶部提示条（任何情况下全屏仅存在 1 个提示条：瞬时提示优先，结束后自动回落为单条巡逻状态；竖屏自动避让小地图在右侧剩余空间居中，超长自动字幕滚动） ----
  let bannerTimer = null;
  let _bannerToastText = '';
  let _bannerPersist = null; // { text, tone, btnLabel, btnAct }
  let _bannerRenderedKey = '';
  let _bannerRenderedLen = -1;
  let _bannerRenderedVw = -1;
  let _bannerTrackEl = null;
  let _bannerTxtEl = null;
  let _bannerBtnEl = null;

  function ensureBannerDom() {
    if (!bannerEl || _bannerTxtEl) return;
    bannerEl.textContent = '';
    const track = document.createElement('span');
    track.className = 'banner-track';
    const txt = document.createElement('span');
    txt.className = 'banner-txt';
    track.appendChild(txt);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ps-mini-btn';
    btn.hidden = true;
    bannerEl.append(track, btn);
    bannerEl.addEventListener('pointerdown', (e) => {
      if (bannerEl.classList.contains('has-action')) e.stopPropagation();
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const act = btn.dataset.ps || '';
      if (!patrolCtrl) return;
      if (act === 'stop-fly') patrolCtrl.toggleFly(player.isRiding && player.isRiding());
      else if (act === 'stop-bounce') patrolCtrl.toggleBounce(player.isRiding && player.isRiding());
      else if (act === 'stop-carry') patrolCtrl.stopCarry();
    });
    _bannerTrackEl = track;
    _bannerTxtEl = txt;
    _bannerBtnEl = btn;
  }

  function layoutBannerBar(forceRecalcMarquee = false) {
    if (!bannerEl || !bannerEl.classList.contains('show')) return;
    ensureBannerDom();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const isPortrait = vh > vw || vw <= 680;
    const hudl = document.getElementById('hudl');
    const hudlRect = (hudl && getComputedStyle(hudl).visibility !== 'hidden') ? hudl.getBoundingClientRect() : null;
    const sidePad = 10;

    let availLeft = sidePad;
    const availRight = vw - sidePad;
    if (isPortrait && hudlRect && hudlRect.width > 0) {
      // 竖屏下严格在「小地图右侧 ~ 屏幕右缘」的空白区域内居中，绝不遮挡地图，两边留白
      availLeft = Math.ceil(hudlRect.right) + sidePad;
    } else if (hudlRect && hudlRect.width > 0) {
      const banRect = bannerEl.getBoundingClientRect();
      if (hudlRect.bottom > banRect.top - 4) {
        const naturalW = Math.min(440, bannerEl.scrollWidth + 12);
        if ((vw - naturalW) * 0.5 < hudlRect.right + sidePad) {
          availLeft = Math.ceil(hudlRect.right) + sidePad;
        }
      }
    }
    const availW = Math.max(92, availRight - availLeft);
    const centerX = availLeft + availW * 0.5;
    bannerEl.style.left = (isPortrait || availLeft > sidePad) ? `${Math.round(centerX)}px` : '50%';
    bannerEl.style.maxWidth = `${Math.min(440, Math.floor(availW))}px`;

    if (_bannerTrackEl && _bannerTxtEl) {
      const curLen = (_bannerTxtEl.textContent || '').length;
      if (!forceRecalcMarquee && curLen === _bannerRenderedLen && vw === _bannerRenderedVw) return;
      _bannerRenderedLen = curLen;
      _bannerRenderedVw = vw;
      _bannerTxtEl.classList.remove('is-marquee');
      _bannerTxtEl.style.removeProperty('--mq-shift');
      _bannerTxtEl.style.removeProperty('--mq-dur');
      _bannerTrackEl.classList.remove('has-marquee');
      const overflow = Math.ceil(_bannerTxtEl.scrollWidth - _bannerTrackEl.clientWidth);
      if (overflow > 4) {
        const shift = overflow + 14;
        const dur = Math.max(4.0, Math.min(14.0, 1.8 + shift / 38));
        _bannerTxtEl.style.setProperty('--mq-shift', `-${shift}px`);
        _bannerTxtEl.style.setProperty('--mq-dur', `${dur.toFixed(2)}s`);
        _bannerTrackEl.classList.add('has-marquee');
        _bannerTxtEl.classList.add('is-marquee');
      }
    }
  }

  function renderUnifiedBanner(forceLayout = false) {
    if (!bannerEl) return;
    ensureBannerDom();
    const isToast = Boolean(_bannerToastText);
    const active = isToast
      ? { text: _bannerToastText, tone: '', btnLabel: '', btnAct: '' }
      : _bannerPersist;
    if (!active || !active.text) {
      _bannerRenderedKey = '';
      bannerEl.classList.remove('show', 'has-action', 'tone-alarm', 'tone-penalty', 'tone-fly', 'tone-bounce', 'tone-carry', 'tone-dizzy');
      document.body.classList.remove('banner-showing');
      return;
    }
    const dispText = tr(active.text);
    const dispBtn = active.btnLabel ? tr(active.btnLabel) : '';
    const modeKey = `${isToast ? 'T' : 'P'}|${active.tone || ''}|${active.btnAct || ''}|${dispBtn}`;
    const textChanged = _bannerTxtEl.textContent !== dispText;
    const modeChanged = modeKey !== _bannerRenderedKey;
    if (modeChanged) {
      _bannerRenderedKey = modeKey;
      bannerEl.classList.remove('tone-alarm', 'tone-penalty', 'tone-fly', 'tone-bounce', 'tone-carry', 'tone-dizzy');
      if (active.tone) bannerEl.classList.add(`tone-${active.tone}`);
      if (dispBtn && active.btnAct) {
        _bannerBtnEl.textContent = dispBtn;
        _bannerBtnEl.dataset.ps = active.btnAct;
        _bannerBtnEl.hidden = false;
        bannerEl.classList.add('has-action');
      } else {
        _bannerBtnEl.hidden = true;
        _bannerBtnEl.textContent = '';
        _bannerBtnEl.dataset.ps = '';
        bannerEl.classList.remove('has-action');
      }
    }
    if (textChanged) {
      bannerEl.dataset.i18nZh = active.text;
      _bannerTxtEl.textContent = dispText;
    }
    const wasShown = bannerEl.classList.contains('show');
    if (!wasShown) {
      bannerEl.classList.add('show');
      document.body.classList.add('banner-showing');
    }
    if (forceLayout || modeChanged || !wasShown || textChanged) {
      layoutBannerBar(forceLayout || modeChanged || !wasShown);
    }
  }

  window.addEventListener('resize', () => {
    if (bannerEl && bannerEl.classList.contains('show')) layoutBannerBar(true);
  }, { passive: true });

  function showBanner(text) {
    if (!bannerEl || !text) return;
    const raw = String(text);
    _bannerToastText = tr(raw);
    renderUnifiedBanner(true);
    clearTimeout(bannerTimer);
    // 若触发了长文本字幕滚动，自动略延长停留时间以便读完
    const mqDur = _bannerTxtEl && _bannerTxtEl.classList.contains('is-marquee')
      ? Math.min(7200, Math.max(3600, Math.round((parseFloat(_bannerTxtEl.style.getPropertyValue('--mq-dur')) || 4.5) * 850)))
      : 2800;
    bannerTimer = setTimeout(() => {
      _bannerToastText = '';
      renderUnifiedBanner(true);
    }, mqDur);
    if (onBanner) onBanner(text);
  }

  // ---- 本地设置与角色外观（游客模式不读取/不写入任何持久化个人信息；仅注册登录账号读写专属存档） ----
  const DEFAULT_SET = {
    artStyle: 'hd',
    quality: 'high',
    powerSave: false,
    projection: 'persp',
    viewMode: 'free',
    clickMove: false,
    snowMode: true,
    timePreset: 'day',
    speed: 'std',
    follow: true,
    _default3dV2: true,
    _default3dPerspV3: true,
  };
  let _migratedDefault3dPersp = false;
  const settings = { ...DEFAULT_SET };
  let currentOutfit = getCampusOutfitById(0);
  let selectedAvatarId = AVATAR_PRESETS[0].id;
  let savedAvatarPng = null;

  const GUEST_ME = {
    name: '未登录访客',
    gid: '--------',
    role: 'user',
    v: 'none',
    avatar: null,
    skin: null,
    isGuest: true,
  };
  let me = { ...GUEST_ME };
  let hasServerSession = false;
  let apiAvailable = true;
  const isGuestMode = () => !hasServerSession || !me || !!me.isGuest;
  const isVerifiedUser = () => {
    if (isGuestMode()) return false;
    if (me.role === 'admin') return true;
    const vs = me.v || me.vstatus || 'none';
    return vs === 'student' || vs === 'alumni';
  };
  let chatChannel = 'world';
  let prevPublicChannel = 'world';
  let pmTarget = '';
  const getChatInputPlaceholder = () => {
    if (chatChannel === 'pm') {
      if (isGuestMode()) return '登录后即可发送私聊…';
      return pmTarget ? `密聊 ${pmTarget}…` : '输入私聊对象 ID 后按回车…';
    }
    if (isGuestMode()) return '登录并认证后可在公屏发言…';
    if (!isVerifiedUser()) {
      const vs = me.v || me.vstatus || 'none';
      return vs === 'pending' ? '认证审核中，可切换私聊发言…' : '完成北航认证后可公屏发言，或切私聊…';
    }
    if (chatChannel === 'map') return '在当前地图发言…';
    if (chatChannel === 'nearby') return '向附近可见范围发言（无冷却）…';
    return '在世界频道发言…';
  };
  const userStorageSuffix = () => (!isGuestMode() && (me.gid || me.id) ? String(me.gid || me.id) : '');
  const scopedGetItem = (baseKey) => {
    if (isGuestMode()) return null;
    try {
      const suf = userStorageSuffix();
      const scoped = suf ? localStorage.getItem(`${baseKey}_${suf}`) : null;
      return scoped !== null ? scoped : localStorage.getItem(baseKey);
    } catch {
      return null;
    }
  };
  const scopedSetItem = (baseKey, valStr) => {
    if (isGuestMode()) return;
    try {
      const suf = userStorageSuffix();
      localStorage.setItem(suf ? `${baseKey}_${suf}` : baseKey, valStr);
    } catch {}
  };

  const saveSettings = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_SET_KEY, JSON.stringify(settings));
  };
  const getSelectedAvatarPreset = () =>
    AVATAR_PRESETS.find((p) => p.id === selectedAvatarId) || AVATAR_PRESETS[0];
  const saveOutfitLocal = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_OUTFIT_KEY, JSON.stringify(currentOutfit));
  };
  const saveAvatarLocal = (id, png) => {
    selectedAvatarId = AVATAR_PRESETS.some(p => p.id === id) ? id : AVATAR_PRESETS[0].id;
    savedAvatarPng = png || null;
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_AVATAR_KEY, JSON.stringify({ id: selectedAvatarId }));
  };

  player.setSpeedMode(settings.speed);
  setFollowPlayer(true);
  setTimePreset(settings.timePreset || 'day');
  if (setQuality) setQuality(settings.quality || 'high', true);
  if (setPowerSave) setPowerSave(!!settings.powerSave, true);
  if (setProjection) setProjection(settings.projection, true);
  if (setViewMode) setViewMode(settings.viewMode, true);
  if (setClickMove) setClickMove(!!settings.clickMove, true);
  setArtStyle('hd', true);
  player.setOutfit(currentOutfit);

  function setI18nText(node, zhText) {
    if (!node) return;
    const raw = String(zhText == null ? '' : zhText);
    node.dataset.i18nZh = raw;
    node.textContent = tr(raw);
  }
  function setI18nAttr(node, attr, zhText) {
    if (!node) return;
    const raw = String(zhText == null ? '' : zhText);
    node.setAttribute(attr, raw);
    if (getLang() !== 'zh') {
      if (window.__CAMPUS_I18N__?.translateNodeTree) {
        window.__CAMPUS_I18N__.translateNodeTree(node);
      } else {
        node.setAttribute(attr, tr(raw));
      }
    }
  }

  const btnProfileTip = btnProfile ? btnProfile.querySelector('.dock-lbl, .dock-tip') : null;
  function syncProfileBtnTip() {
    if (btnProfileTip) {
      setI18nText(btnProfileTip, hasServerSession && me && !me.isGuest ? '个人' : '登录');
    }
    setI18nAttr(document.getElementById('chat-input'), 'placeholder', getChatInputPlaceholder());
  }
  syncProfileBtnTip();
  // ---- 轻量级前端黑匣子诊断缓冲（零日常开销，仅在真正发生 JS 报错或 /api/* 异常时写入，严禁记录密码/Token/请求体） ----
  const BUG_DIAG_MAX_JS = 15;
  const BUG_DIAG_MAX_API = 10;
  const bugDiagJsErrors = [];
  const bugDiagApiFails = [];
  const sanitizeDiagPath = (rawUrl) => {
    try {
      const u = new URL(String(rawUrl || ''), window.location.origin);
      if (u.origin !== window.location.origin) return '';
      return u.pathname.slice(0, 120);
    } catch {
      return String(rawUrl || '').split('?')[0].slice(0, 120);
    }
  };
  const pushBugDiagJsError = (kind, msg, src = '', line = 0, col = 0, stack = '') => {
    const cleanMsg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!cleanMsg) return;
    const now = Date.now();
    const last = bugDiagJsErrors[bugDiagJsErrors.length - 1];
    if (last && last.msg === cleanMsg && last.line === (Number(line) || 0) && (now - last.t) < 2000) {
      last.cnt = (last.cnt || 1) + 1;
      last.t = now;
      return;
    }
    bugDiagJsErrors.push({
      t: now,
      kind: kind === 'rejection' ? 'rejection' : 'error',
      msg: cleanMsg,
      src: sanitizeDiagPath(src),
      line: Number(line) || 0,
      col: Number(col) || 0,
      stack: String(stack || '').split('\n').slice(0, 4).join(' | ').trim().slice(0, 360),
    });
    if (bugDiagJsErrors.length > BUG_DIAG_MAX_JS) bugDiagJsErrors.shift();
  };
  const pushBugDiagApiFail = (method, rawUrl, status, errMsg = '') => {
    const cleanPath = sanitizeDiagPath(rawUrl);
    if (!cleanPath || !cleanPath.startsWith('/api/') || cleanPath === '/api/bug-report' || cleanPath === '/api/materials') return;
    const now = Date.now();
    const st = Number(status) || 0;
    const cleanErr = String(errMsg || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const last = bugDiagApiFails[bugDiagApiFails.length - 1];
    if (last && last.path === cleanPath && last.status === st && (now - last.t) < 1500) {
      if (cleanErr && !last.err) last.err = cleanErr;
      last.t = now;
      return;
    }
    bugDiagApiFails.push({
      t: now,
      method: String(method || 'GET').toUpperCase().slice(0, 8),
      path: cleanPath,
      status: st,
      err: cleanErr,
    });
    if (bugDiagApiFails.length > BUG_DIAG_MAX_API) bugDiagApiFails.shift();
  };
  if (typeof window !== 'undefined' && !window.__campusBugDiagInstalled) {
    window.__campusBugDiagInstalled = true;
    window.addEventListener('error', (ev) => {
      pushBugDiagJsError('error', ev?.message || ev?.error?.message || 'Script error', ev?.filename || '', ev?.lineno || 0, ev?.colno || 0, ev?.error?.stack || '');
    });
    window.addEventListener('unhandledrejection', (ev) => {
      const r = ev?.reason;
      const msg = (r && typeof r === 'object') ? (r.message || String(r)) : String(r || 'Unhandled rejection');
      pushBugDiagJsError('rejection', msg, '', 0, 0, (r && typeof r === 'object' && r.stack) ? r.stack : '');
    });
    // 被动监听同源 /api/* 失败状态码（不消费响应体、不记录请求体与 Query Token，覆盖虚拟社区/大地图/联机全部子模块）
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = function campusDiagFetch(input, init) {
        const reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        const reqMethod = (init && init.method) || (input && input.method) || 'GET';
        const isSameOriginApi = sanitizeDiagPath(reqUrl).startsWith('/api/');
        const p = origFetch.apply(this, arguments);
        if (!isSameOriginApi) return p;
        return p.then((resp) => {
          if (resp && !resp.ok && resp.status >= 400) {
            pushBugDiagApiFail(reqMethod, reqUrl, resp.status, '');
          }
          return resp;
        }, (err) => {
          pushBugDiagApiFail(reqMethod, reqUrl, 0, err?.message || 'NetworkError');
          throw err;
        });
      };
    }
  }

  function openModAppealPrompt(errData) {
    if (!errData || !errData.appealToken || typeof document === 'undefined') return;
    const prev = document.getElementById('mod-appeal-overlay');
    if (prev) prev.remove();
    const wrap = document.createElement('div');
    wrap.id = 'mod-appeal-overlay';
    wrap.className = 'mod-appeal-overlay';
    const card = document.createElement('div');
    card.className = 'mod-appeal-card';
    const title = document.createElement('div');
    title.className = 'mod-appeal-title';
    title.textContent = tr('审核未通过');
    const desc = document.createElement('div');
    desc.className = 'mod-appeal-desc';
    const subj = errData.appealSubject || '内容';
    const reason = errData.appealReason || '';
    desc.textContent = errData.error || `${subj}${reason ? `（${reason}）` : ''}未通过自动检测`;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'mod-appeal-input';
    input.maxLength = 120;
    input.placeholder = tr('补充说明（选填，如社团徽章含义）');
    const acts = document.createElement('div');
    acts.className = 'mod-appeal-acts';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mod-appeal-btn';
    cancelBtn.textContent = tr('返回修改');
    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'mod-appeal-btn primary';
    submitBtn.textContent = tr('提交人工审核');
    const close = () => { try { wrap.remove(); } catch {} };
    cancelBtn.addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    submitBtn.addEventListener('click', async () => {
      submitBtn.disabled = true;
      submitBtn.textContent = tr('提交中…');
      try {
        const res = await fetch('/api/moderation/appeal', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-Campus': '1' },
          body: JSON.stringify({ appealToken: errData.appealToken, userReason: input.value.trim() }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || `提交失败（${res.status}）`);
        close();
        showBanner(j.duplicate ? '已提交过人工审核，请等待管理员处理' : '✅ 已提交人工审核，管理员通过后即可生效');
      } catch (e) {
        submitBtn.disabled = false;
        submitBtn.textContent = tr('提交人工审核');
        showBanner(e.message || '提交人工审核失败');
      }
    });
    acts.append(cancelBtn, submitBtn);
    card.append(title, desc, input, acts);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
  }

  const api = (urlPath, body, method) => {
    const reqMethod = method || (body !== undefined ? 'POST' : 'GET');
    return fetch(urlPath, {
      method: reqMethod,
      credentials: 'same-origin',
      headers: body !== undefined || (method && method !== 'GET')
        ? { 'Content-Type': 'application/json', 'X-Campus': '1' }
        : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        pushBugDiagApiFail(reqMethod, urlPath, r.status, j.error || `HTTP ${r.status}`);
        if (j && j.canAppeal && j.appealToken) {
          openModAppealPrompt(j);
        }
        const err = new Error(tr(j.error || (`出错了（${r.status}）`)));
        err.status = r.status;
        err.data = j;
        throw err;
      }
      return j;
    });
  };

  let modalOpen = false;
  let activeModalKind = '';
  let keybindCaptureHandler = null;
  let modalCleanups = [];
  function onModalCleanup(fn) {
    if (typeof fn === 'function') modalCleanups.push(fn);
  }
  function runModalCleanups() {
    const fns = modalCleanups;
    modalCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }
  let settingsDropdownCleanups = [];
  function onSettingsCleanup(fn) {
    if (typeof fn === 'function') settingsDropdownCleanups.push(fn);
  }
  function runSettingsCleanups() {
    const fns = settingsDropdownCleanups;
    settingsDropdownCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }

  let profileBladeCleanups = [];
  function onProfileBladeCleanup(fn) {
    if (typeof fn === 'function') profileBladeCleanups.push(fn);
  }
  function runProfileBladeCleanups() {
    const fns = profileBladeCleanups;
    profileBladeCleanups = [];
    for (const fn of fns) {
      try { fn(); } catch {}
    }
  }

  // ---- 右侧竖条抽页栈引擎（仅个人 + 好友 2 种右侧抽页，与左侧社区共 3 种并列框，永不挤掉已有框） ----
  // 桌面/横屏：个人与好友从最右边向左排；在社区内打开自动挤压社区占位，若已打开再进社区则社区放在最左边
  // 手机竖屏：每次单页展示 + 顶部分页栏（个人 | 好友 | 社区 | ×）
  const BLADE_IDS = ['profile', 'friends'];
  let openBlades = []; // [0]=最右侧抽页, [1]=次右抽页
  const bladeRefreshHooks = { profile: null, friends: null };
  const bladeCleanupHooks = {
    profile: () => runProfileBladeCleanups(),
    friends: () => {
      if (friendsPanelTimer) { clearInterval(friendsPanelTimer); friendsPanelTimer = null; }
      friendsPanelOpen = false;
    },
  };

  function isSinglePageBladeMode() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    return vw < 640 || (vw <= 720 && vh > vw);
  }
  function getMaxVisibleBlades() {
    if (isSinglePageBladeMode()) return 1;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const vcOpen = typeof isForumOpen === 'function' ? isForumOpen() : false;
    // 手机横屏短视口在社区内最多并排 1 条宽适抽页，杜绝 3 栏硬挤碎
    if (vcOpen && vh <= 460 && vw < 920) return 1;
    return 2;
  }
  const isBladeOpen = (id) => openBlades.includes(id);
  const hasAnyBladeOpen = () => openBlades.length > 0;
  // 桌面/横屏打开好友或个人抽页时不锁定 3D 校园漫游（允许自由移动，且点抽页外或开始移动即自动关闭）；仅手机单页全遮罩态拦截背后操作
  const isBladeBlockingCampus = () => openBlades.length > 0 && isSinglePageBladeMode();
  const isSettingsOpen = () => !!(settingsDropdown && settingsDropdown.classList.contains('open'));

  function computeVcBladeWidth(vw) {
    if (vw >= 1440) return 324;
    if (vw >= 1120) return 292;
    if (vw >= 900) return 266;
    const vh = window.innerHeight || 800;
    if (vh <= 460) return Math.min(296, Math.floor(vw * 0.36));
    return Math.min(248, Math.floor(vw * 0.295));
  }

  function syncBladeStackDOM() {
    const max = getMaxVisibleBlades();
    while (openBlades.length > max) {
      const evicted = openBlades.shift();
      try { bladeCleanupHooks[evicted]?.(); } catch {}
    }
    const anyOpen = openBlades.length > 0;
    const single = isSinglePageBladeMode();
    const shooterLobbyOpen = Boolean(
      typeof window !== 'undefined' &&
      window.__campusShooter &&
      (window.__campusShooter.mode === 'lobby' || window.__campusShooter.mode === 'room')
    );
    const vcOpen = (typeof isForumOpen === 'function' ? isForumOpen() : false) || shooterLobbyOpen;

    if (bladeStackEl) {
      bladeStackEl.hidden = !anyOpen;
      bladeStackEl.classList.toggle('open', anyOpen);
      bladeStackEl.classList.toggle('single-mode', single);
      bladeStackEl.classList.toggle('multi-mode', !single);
      bladeStackEl.classList.toggle('with-vc', vcOpen && !single);
      bladeStackEl.dataset.count = String(openBlades.length);
    }
    document.body.classList.toggle('blade-open', anyOpen);
    document.body.classList.toggle('blade-single-open', anyOpen && single);
    document.body.classList.toggle('blade-count-1', anyOpen && !single && openBlades.length === 1);
    document.body.classList.toggle('blade-count-2', anyOpen && !single && openBlades.length === 2);

    // 桌面/横屏下与虚拟社区并列：动态计算右侧占位宽度并挤压左侧社区（3D 舞台 ResizeObserver 自动重算）
    const vw = window.innerWidth || 1280;
    let reservePx = 0;
    let vcAvailW = vw;
    if (vcOpen && !single && openBlades.length > 0) {
      const bw = computeVcBladeWidth(vw);
      reservePx = openBlades.length * bw + (openBlades.length - 1) * 2 + 2;
      vcAvailW = Math.max(260, vw - reservePx);
      document.documentElement.style.setProperty('--vc-blade-w', `${bw}px`);
      document.documentElement.style.setProperty('--vc-blade-reserve', `${reservePx}px`);
    } else {
      document.documentElement.style.setProperty('--vc-blade-reserve', '0px');
    }
    document.body.classList.toggle('vc-squeezed-med', vcOpen && !single && openBlades.length > 0 && vcAvailW < 920 && vcAvailW >= 580);
    document.body.classList.toggle('vc-squeezed-compact', vcOpen && !single && openBlades.length > 0 && vcAvailW < 580);

    for (const id of BLADE_IDS) {
      const idx = openBlades.indexOf(id);
      const node = bladeEls[id];
      if (!node) continue;
      node.hidden = idx < 0;
      node.classList.toggle('open', idx >= 0);
      if (idx >= 0) node.style.order = String(idx);
    }

    if (bladePagerEl) {
      bladePagerEl.querySelectorAll('.blade-pager-tab[data-blade]').forEach((tab) => {
        const bid = tab.dataset.blade;
        const on = bid === 'community' ? (vcOpen && !anyOpen) : isBladeOpen(bid);
        tab.classList.toggle('on', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    friendsPanelOpen = isBladeOpen('friends');
    syncDockActive();
  }

  function openBlade(id, opts = {}) {
    if (!BLADE_IDS.includes(id) || !bladeStackEl) return;
    closeSettingsDropdown();
    closeLangDropdown();
    if (actionTrayOpen) setActionTrayOpen(false);
    if (clearMovementKeys) clearMovementKeys();
    const max = getMaxVisibleBlades();
    if (!openBlades.includes(id)) {
      if (max === 1) {
        const prevs = [...openBlades];
        openBlades = [id];
        for (const prev of prevs) {
          try { bladeCleanupHooks[prev]?.(); } catch {}
        }
      } else {
        openBlades.push(id);
      }
    }
    syncBladeStackDOM();
    if (!opts.skipRefresh && typeof bladeRefreshHooks[id] === 'function') {
      bladeRefreshHooks[id](opts);
    }
  }

  function closeBlade(id) {
    const idx = openBlades.indexOf(id);
    if (idx < 0) return;
    openBlades.splice(idx, 1);
    try { bladeCleanupHooks[id]?.(); } catch {}
    syncBladeStackDOM();
  }

  function toggleBlade(id, opts = {}) {
    if (isBladeOpen(id)) closeBlade(id);
    else openBlade(id, opts);
  }

  function closeAllBlades() {
    if (!openBlades.length) return;
    const prevs = [...openBlades];
    openBlades = [];
    for (const id of prevs) {
      try { bladeCleanupHooks[id]?.(); } catch {}
    }
    syncBladeStackDOM();
  }

  function closeTopmostBlade() {
    if (!openBlades.length) return false;
    const topId = openBlades[openBlades.length - 1];
    closeBlade(topId);
    return true;
  }

  if (bladeStackEl) {
    for (const node of Object.values(bladeEls)) {
      if (!node) continue;
      node.addEventListener('pointerdown', (e) => e.stopPropagation());
      node.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    }
    if (bladePagerEl) {
      bladePagerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
      bladePagerEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      bladePagerEl.querySelectorAll('.blade-pager-tab[data-blade]').forEach((tab) => {
        tab.onclick = () => {
          const bid = tab.dataset.blade;
          if (bid === 'profile') showProfile();
          else if (bid === 'friends') openFriendsPanel();
          else if (bid === 'community') {
            closeAllBlades();
            if (!isForumOpen()) openForumDrawerSafe();
          }
        };
      });
    }
    if (bladePagerCloseEl) {
      bladePagerCloseEl.onclick = () => closeAllBlades();
    }
    if (bladeScrimEl) {
      bladeScrimEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        closeAllBlades();
      });
    }
    // 好友/个人抽页打开时：只要点击抽页外部（3D 场景/空白区等）即自动关闭，且不拦截后续自由移动/滚轮拖视角
    document.addEventListener('pointerdown', (e) => {
      if (!openBlades.length || modalOpen) return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('#blade-stack .blade-card, #blade-scrim, #hud-dock, .vc-rail, .sh-vc-rail, #post_ui')) return;
      closeAllBlades();
    }, true);
    bladeStackEl.querySelectorAll('[data-close-blade]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        closeBlade(btn.dataset.closeBlade);
      };
    });
    window.addEventListener('resize', () => {
      if (hasAnyBladeOpen() || isForumOpen()) syncBladeStackDOM();
    });
  }

  function syncCamPillsUI() {
    const curVm = getViewMode ? getViewMode() : settings.viewMode;
    const curPr = getProjection ? getProjection() : settings.projection;
    const curCm = getClickMove ? !!getClickMove() : !!settings.clickMove;
    if (pillViewMode) {
      pillViewMode.dataset.state = curVm === 'free' ? 'right' : 'left';
    }
    if (pillProjection) {
      pillProjection.dataset.state = curPr === 'persp' ? 'right' : 'left';
    }
    if (pillClickMove) {
      pillClickMove.dataset.state = curCm ? 'right' : 'left';
    }
    if (pillUiVisible) {
      pillUiVisible.dataset.state = photoModeActive ? 'right' : 'left';
    }
    if (btnPhotoDockEl) {
      btnPhotoDockEl.classList.toggle('active', photoModeActive);
      btnPhotoDockEl.setAttribute('aria-pressed', photoModeActive ? 'true' : 'false');
    }
  }

  function setPhotoMode(on) {
    const next = !!on;
    if (next === photoModeActive) {
      syncCamPillsUI();
      return;
    }
    photoModeActive = next;
    document.body.classList.toggle('photo-mode', photoModeActive);
    if (photoModeActive) {
      _photoModeEnteredAt = performance.now();
      if (player && typeof player.clearMoveGoal === 'function') player.clearMoveGoal();
      closeSettingsDropdown();
      closeAllBlades();
      closePlayerContextMenu();
      setActionTrayOpen(false);
      setChatOpen(false);
    }
    syncCamPillsUI();
  }
  let settingsClosedAtPointerMs = 0;
  function closeSettingsDropdown() {
    if (settingsDropdown && settingsDropdown.classList.contains('open')) {
      window.__campusDropdownDismissMs = performance.now();
      runSettingsCleanups();
      settingsDropdown.classList.remove('open');
      if (btnSettings) btnSettings.setAttribute('aria-expanded', 'false');
      syncDockActive();
    }
  }
  function closeCamDropdown() {
    closeSettingsDropdown();
  }
  function closeLangDropdown() {
    if (langDropdown && langDropdown.classList.contains('open')) {
      window.__campusDropdownDismissMs = performance.now();
      langDropdown.classList.remove('open');
      if (btnLang) btnLang.setAttribute('aria-expanded', 'false');
      syncDockActive();
    }
  }
  function syncLangUI() {
    const cur = getLang();
    const meta = LANG_META[cur] || LANG_META.zh;
    if (dockLangCodeEl) dockLangCodeEl.textContent = meta.code;
    if (langDropdown) {
      langDropdown.querySelectorAll('.lang-opt[data-lang]').forEach((opt) => {
        const active = opt.dataset.lang === cur;
        opt.classList.toggle('active', active);
        opt.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }
  }
  function saveAccountLangToServer(lang) {
    if (isGuestMode() || !hasServerSession || !apiAvailable) return;
    if (me) me.lang = lang;
    try {
      fetch('/api/lang', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify({ lang }),
      }).catch(() => {});
    } catch {}
  }
  function applyAccountLang(userObj) {
    if (!userObj || isGuestMode()) return;
    const srvLang = normalizeLang(userObj.lang);
    if (srvLang) {
      setLang(srvLang, { fromServer: true });
      syncLangUI();
    } else {
      // 首次支持账号语言的老账号：将当前浏览器所选语言同步写入账号档案
      saveAccountLangToServer(getLang());
    }
  }
  function switchCampusLang(nextLang, opts = {}) {
    const norm = normalizeLang(nextLang) || 'zh';
    setLang(norm, opts);
    syncLangUI();
    if (!opts.fromServer) {
      saveAccountLangToServer(norm);
    }
    if (!opts.silent) {
      trackFeature('ui_lang_switch');
      const meta = LANG_META[norm] || LANG_META.zh;
      showBanner(`语言已切换 · ${meta.label}`);
    }
  }
  function syncDockActive() {
    const setOpen = isSettingsOpen();
    const profOpen = isBladeOpen('profile');
    const frOpen = isBladeOpen('friends');
    const langOpen = !!(langDropdown && langDropdown.classList.contains('open'));
    if (btnProfile) btnProfile.classList.toggle('active', profOpen || (modalOpen && activeModalKind === 'profile'));
    if (btnSettings) btnSettings.classList.toggle('active', setOpen || (modalOpen && activeModalKind === 'settings'));
    if (btnBugReport) btnBugReport.classList.toggle('active', modalOpen && activeModalKind === 'bug');
    if (hudOnlineEl) hudOnlineEl.classList.toggle('active', frOpen);
    if (btnForum) btnForum.classList.toggle('active', isForumOpen());
    if (btnXiaoxiao) btnXiaoxiao.classList.toggle('active', isXiaoxiaoOpen());
    if (btnLang) btnLang.classList.toggle('active', langOpen);
    if (hudDockEl) hudDockEl.classList.toggle('dd-open', setOpen || langOpen);
    document.body.classList.toggle('settings-open', setOpen);
    syncCamPillsUI();
  }
  function openModal(buildFn, kind = '') {
    closeXiaoxiaoChat();
    closeLangDropdown();
    runModalCleanups();
    uiCard.className = 'card';
    uiCard.textContent = '';
    buildFn(uiCard);
    uiOverlay.classList.add('show');
    document.body.classList.add('modal-open');
    modalOpen = true;
    activeModalKind = kind;
    syncDockActive();
    if (clearMovementKeys) clearMovementKeys();
  }
  function closeModal() {
    runModalCleanups();
    uiOverlay.classList.remove('show');
    document.body.classList.remove('modal-open');
    modalOpen = false;
    activeModalKind = '';
    syncDockActive();
  }
  uiOverlay.addEventListener('pointerdown', (e) => {
    if (e.target === uiOverlay) closeModal();
  });

  function headerEl(title) {
    const h = el('h3');
    h.appendChild(el('span', null, title));
    const x = el('button', null, '×');
    x.type = 'button';
    x.setAttribute('aria-label', '关闭');
    x.onclick = closeModal;
    h.appendChild(x);
    return h;
  }

  // ---- 校徽白色像素剪影（统一走根路径 /assets/processed/buaa-logo.png，兼容 / 与 /demo3d/） ----
  const logoImg = new Image();
  logoImg.src = '/assets/processed/buaa-logo.png';
  function logoCanvas() {
    const c = mkCanvas(120, 26);
    c.style.aspectRatio = '120/26';
    const draw = () => {
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 120, 26);
      g.drawImage(logoImg, 0, 0, 120, 26);
      const d = g.getImageData(0, 0, 120, 26);
      const a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const lum = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
        const al = lum > 0.93 ? 0 : lum > 0.75 ? 140 : 255;
        a[i] = a[i + 1] = a[i + 2] = 255;
        a[i + 3] = al;
      }
      g.putImageData(d, 0, 0);
    };
    if (logoImg.complete && logoImg.naturalWidth) draw();
    else logoImg.addEventListener('load', draw, { once: true });
    return c;
  }

  function copyIcon(ok) {
    const c = mkCanvas(12, 12);
    const g = c.getContext('2d');
    const K = ok ? '#74f0b4' : '#72dcff';
    g.fillStyle = K;
    if (!ok) {
      g.fillRect(4, 1, 7, 1); g.fillRect(4, 1, 1, 7); g.fillRect(10, 1, 1, 7); g.fillRect(4, 7, 7, 1);
      g.fillRect(1, 4, 7, 1); g.fillRect(1, 4, 1, 7); g.fillRect(7, 8, 1, 3); g.fillRect(1, 10, 7, 1);
      g.fillStyle = '#0f2736'; g.fillRect(2, 5, 5, 5);
      g.fillStyle = K; g.fillRect(2, 5, 5, 1); g.fillRect(2, 5, 1, 5); g.fillRect(2, 9, 5, 1); g.fillRect(6, 5, 1, 5);
    } else {
      for (const [x, y] of [[1, 6], [2, 7], [3, 8], [4, 7], [5, 6], [6, 5], [7, 4], [8, 3], [9, 2]]) g.fillRect(x, y, 1, 2);
    }
    c.className = 'cpi';
    return c;
  }

  function barcodeEl(seed) {
    const b = el('div', 'bc');
    let h = 0;
    for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < 54; i++) {
      h = (h * 1664525 + 1013904223) >>> 0;
      const bar = el('i');
      bar.style.width = `${0.3 + ((h >> 28) % 4) * 0.25}cqw`;
      bar.style.marginRight = `${0.25 + ((h >> 24) & 3) * 0.25}cqw`;
      b.appendChild(bar);
    }
    return b;
  }

  function matchOutfitPresetId(outfit) {
    if (!outfit) return OUTFIT_PRESETS[0].id;
    if (typeof outfit.hdCharId === 'number' && OUTFIT_PRESETS[outfit.hdCharId]) {
      return OUTFIT_PRESETS[outfit.hdCharId].id;
    }
    const hit = OUTFIT_PRESETS.find((p) =>
      p.cfg.hairStyle === outfit.hairStyle
      && String(p.cfg.shirtColor).toLowerCase() === String(outfit.shirtColor).toLowerCase()
      && String(p.cfg.pantsColor).toLowerCase() === String(outfit.pantsColor).toLowerCase()
    );
    return hit ? hit.id : OUTFIT_PRESETS[0].id;
  }

  // ---- 共享离屏 3D 证件照棚拍机（直接拍摄当前 3D 立方体小人模型胸部以上正脸，仅占 1 个轻量 WebGL 上下文） ----
  let _idPhotoStudio = null;
  function getIdPhotoStudio() {
    if (_idPhotoStudio) return _idPhotoStudio;
    try {
      const W = 180;
      const H = 240;
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const hemi = new THREE.HemisphereLight(0xffffff, 0xd8e2ec, 1.48);
      const key = new THREE.DirectionalLight(0xfffaf0, 1.12);
      key.position.set(1.6, 2.8, 4.4);
      const rim = new THREE.DirectionalLight(0xb8d4f8, 0.42);
      rim.position.set(-2.4, 1.8, -1.8);
      scene.add(hemi, key, rim);

      const human = createPixelHuman3D({ ...DEFAULT_OUTFIT, previewMode: true });
      resetNeutralPose(human.userData.limbs);
      scene.add(human);

      // 85mm 棚拍人像长焦视场：精准裁切至角色胸部以上（y = 0.81m..1.84m），完整保留发顶/帽饰、肩领与胸标
      const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 20);
      cam.position.set(0, 1.34, 2.66);
      cam.lookAt(0, 1.32, 0);
      cam.updateProjectionMatrix();

      _idPhotoStudio = { W, H, renderer, scene, human, cam };
      return _idPhotoStudio;
    } catch {
      return null;
    }
  }

  function renderAvatarPresetCanvas(preset, outfit = currentOutfit, width = 180, height = 240) {
    const spec = preset && preset.bgTop ? preset : AVATAR_PRESETS[0];
    const c = mkCanvas(width, height);
    const g = c.getContext('2d');
    if (!g) return c;

    // 证件照柔光渐变底幕 + 背后中心棚拍微光晕
    const grad = g.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, spec.bgTop || '#c8def6');
    grad.addColorStop(1, spec.bgBot || '#9ebfe6');
    g.fillStyle = grad;
    g.fillRect(0, 0, width, height);

    const glow = g.createRadialGradient(
      width * 0.5, height * 0.42, width * 0.06,
      width * 0.5, height * 0.44, width * 0.68
    );
    glow.addColorStop(0, 'rgba(255,255,255,0.28)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, width, height);

    const studio = getIdPhotoStudio();
    if (studio) {
      const fullCfg = typeof outfit?.hdCharId === 'number'
        ? buildCampusOutfit(outfit.hdCharId, {
            customHairColor: outfit.customHairColor || '',
            customShirtColor: outfit.customShirtColor || '',
            customPantsColor: outfit.customPantsColor || '',
          })
        : { ...DEFAULT_OUTFIT, ...(outfit || {}) };
      applyPixelHumanOutfit(studio.human, fullCfg);
      resetNeutralPose(studio.human.userData.limbs);
      studio.human.rotation.set(0, 0, 0);
      studio.renderer.render(studio.scene, studio.cam);
      g.imageSmoothingEnabled = true;
      g.drawImage(studio.renderer.domElement, 0, 0, studio.W, studio.H, 0, 0, width, height);
    }
    return c;
  }

  function avatarPresetToPng(preset, outfit = currentOutfit) {
    const src = renderAvatarPresetCanvas(preset, outfit, 180, 240);
    return src.toDataURL('image/png');
  }

  function applyOutfitToPreviewHuman(human, outfit) {
    applyPixelHumanOutfit(human, outfit);
  }

  // ---- 独立 3D 立体小人展示台 ----
  function mount3DHumanPreview(container, initialOutfit, opts = {}) {
    const startYaw = opts.startYaw ?? 0.34;
    const rotSpeed = opts.rotSpeed ?? 0.62;
    const walkSpeed = opts.walkSpeed ?? 2.5;
    const walkAmp = opts.walkAmp ?? 0.15;
    const registerCleanup = typeof opts.onCleanup === 'function' ? opts.onCleanup : onModalCleanup;
    let outfitRef = { ...DEFAULT_OUTFIT, ...(initialOutfit || {}) };

    const mount2DFallback = () => {
      const cv = mkCanvas(CW, CH);
      cv.className = 'fig-2d-fallback';
      container.appendChild(cv);
      let sheet = encodeOutfitToSkinCanvas(outfitRef);
      let tick = 0;
      const draw = () => {
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, CW, CH);
        const fr = [0, 1, 0, 3][tick & 3];
        g.drawImage(sheet, fr * CW, 0, CW, CH, 0, 0, CW, CH);
      };
      draw();
      const tm = setInterval(() => { tick++; draw(); }, 220);
      registerCleanup(() => clearInterval(tm));
      return {
        setOutfit(next) {
          outfitRef = { ...DEFAULT_OUTFIT, ...(next || {}) };
          sheet = encodeOutfitToSkinCanvas(outfitRef);
          draw();
        },
      };
    };

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'default' });
    } catch {
      return mount2DFallback();
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'fig-3d-canvas';
    container.appendChild(renderer.domElement);

    const pvScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf0fbff, 0x264e68, 1.38);
    const keyLight = new THREE.DirectionalLight(0xfff8ec, 1.32);
    keyLight.position.set(2.4, 3.9, 3.4);
    const rimLight = new THREE.DirectionalLight(0x7be0ff, 0.72);
    rimLight.position.set(-2.6, 2.2, -2.2);
    pvScene.add(hemi, keyLight, rimLight);

    // 脚下冰青聚光圆台（与游戏大厅选手展台视觉一致）
    const padGeo = new THREE.CircleGeometry(0.44, 28);
    const padMat = new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.24 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.005;
    pvScene.add(pad);

    const human = createPixelHuman3D({ ...outfitRef, previewMode: true });
    pvScene.add(human);

    const fov = 27;
    const cam = new THREE.PerspectiveCamera(fov, 0.6, 0.1, 25);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));

    let disposed = false;
    const syncSize = () => {
      if (disposed) return;
      const w = Math.max(80, Math.round(container.clientWidth || 170));
      const h = Math.max(120, Math.round(container.clientHeight || 300));
      renderer.setSize(w, h, false);
      const aspect = w / h;
      cam.aspect = aspect;
      const distY = 1.14 / tanHalf;
      const distX = 0.56 / (tanHalf * Math.max(0.38, aspect));
      const dist = Math.max(distY, distX);
      cam.position.set(0, 0.94, dist);
      cam.lookAt(0, 0.87, 0);
      cam.updateProjectionMatrix();
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (ro) ro.observe(container);

    const t0 = performance.now();
    let rafId = 0;
    const renderFrame = (now) => {
      if (disposed) return;
      const sec = (now - t0) * 0.001;
      human.rotation.y = startYaw + sec * rotSpeed;
      const limbs = human.userData.limbs;
      if (limbs) {
        applyStridePose(limbs, sec * walkSpeed, walkAmp, false);
        limbs.bodyRoot.position.y = Math.abs(Math.sin(sec * walkSpeed)) * (walkAmp > 0.25 ? 0.030 : 0.018);
      }
      renderer.render(pvScene, cam);
      rafId = requestAnimationFrame(renderFrame);
    };
    rafId = requestAnimationFrame(renderFrame);

    registerCleanup(() => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      padGeo.dispose();
      padMat.dispose();
      if (Array.isArray(human.userData._previewOwnedGeos)) {
        for (const geo of human.userData._previewOwnedGeos) geo.dispose();
      }
      const seenMats = new Set();
      human.traverse((obj) => {
        if (obj.material && !seenMats.has(obj.material)) {
          seenMats.add(obj.material);
          if (obj.material.map && obj.material.map.userData?._mutableSkin) {
            obj.material.map.dispose();
          }
          obj.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.remove();
    });

    return {
      setOutfit(next) {
        outfitRef = { ...DEFAULT_OUTFIT, ...(next || {}) };
        applyOutfitToPreviewHuman(human, outfitRef);
        if (!disposed) renderer.render(pvScene, cam);
      },
    };
  }

  // ---- 保存/同步 3D 外观到服务器 + 同步 2D 热血大运动会 1:1 对应角色与自定义配色， ----
  async function saveAndSyncOutfit(newOutfit) {
    currentOutfit = typeof newOutfit?.hdCharId === 'number'
      ? buildCampusOutfit(newOutfit.hdCharId, {
          customHairColor: newOutfit.customHairColor || '',
          customShirtColor: newOutfit.customShirtColor || '',
          customPantsColor: newOutfit.customPantsColor || '',
        })
      : { ...DEFAULT_OUTFIT, ...newOutfit };
    player.setOutfit(currentOutfit);
    saveOutfitLocal();
    if (typeof nekketsuHub?.syncCampusOutfit === 'function') {
      nekketsuHub.syncCampusOutfit(currentOutfit);
    }
    if (hasServerSession && apiAvailable) {
      const png = encodeOutfitToSkinCanvas(currentOutfit).toDataURL('image/png');
      const r = await api('/api/skin', { skin: png });
      if (r.user) me = { ...r.user };
      try {
        const avPng = avatarPresetToPng(getSelectedAvatarPreset(), currentOutfit);
        const ar = await api('/api/avatar', { avatar: avPng });
        if (ar && ar.user) me = { ...ar.user };
      } catch {}
      online.skinChanged();
    }
  }

  async function syncServerSkin(user) {
    if (!user || !hasServerSession || !apiAvailable) return;
    try {
      if (user.skin) {
        const j = await (await fetch(`/api/skin/${user.skin}`)).json();
        if (j.skin) {
          const im = await loadImg(j.skin);
          const decoded = decodeSkinToOutfit(im);
          currentOutfit = { ...DEFAULT_OUTFIT, ...decoded };
          player.setOutfit(currentOutfit);
          saveOutfitLocal();
          return;
        }
      }
      // 服务器暂无外观时把本机当前装扮上传同步
      const png = encodeOutfitToSkinCanvas(currentOutfit).toDataURL('image/png');
      const r = await api('/api/skin', { skin: png });
      if (r.user) me = { ...r.user };
      online.skinChanged();
    } catch {}
  }

  // ---- 已登录玩家下线地点与相机视角云端+本地双备份持久化 ----
  const LOCAL_PLAYER_STATE_KEY = 'campus3d_last_state_v1';
  let lastSavedStateSig = '';
  let lastStateUploadAt = 0;

  function stateSignature(st) {
    if (!st) return '';
    const off = Array.isArray(st.camOff) ? st.camOff.map((v) => Math.round(v * 20)).join(',') : '';
    const campusTag = (st.campus === 'shahe' || st.campus === 'hangzhou' || st.campus === 'baimahu') ? st.campus : 'xueyuanlu';
    return [
      campusTag,
      Math.round((st.x || 0) * 4),
      Math.round((st.y || 0) * 4),
      Math.round((st.z || 0) * 4),
      Math.round((st.yaw || 0) * 20),
      st.viewMode || '',
      st.projection || '',
      st.isoYawStep || 0,
      off,
      Math.round((st.orthoZoom || 1) * 50),
    ].join('|');
  }

  function readLocalPlayerState() {
    if (isGuestMode()) return null;
    try {
      const raw = JSON.parse(scopedGetItem(LOCAL_PLAYER_STATE_KEY) || 'null');
      return raw && typeof raw === 'object' && Number.isFinite(raw.x) && Number.isFinite(raw.z) ? raw : null;
    } catch { return null; }
  }

  function persistPlayerState(force = false, useKeepalive = false) {
    if (isGuestMode() || !hasServerSession || !capturePlayerState) return null;
    if (isTeleporting && isTeleporting()) return null;
    const st = capturePlayerState();
    if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.z)) return null;
    const sig = stateSignature(st);
    const now = Date.now();
    if (!force && sig === lastSavedStateSig) return null;
    if (!force && now - lastStateUploadAt < 3500) return null;
    lastSavedStateSig = sig;
    lastStateUploadAt = now;
    scopedSetItem(LOCAL_PLAYER_STATE_KEY, JSON.stringify(st));
    if (me) me.lastState = st;
    if (!apiAvailable) return null;
    try {
      return fetch('/api/state', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: !!useKeepalive,
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify(st),
      }).catch(() => {});
    } catch {
      return null;
    }
  }

  function restoreAuthenticatedPlayerState(userObj) {
    if (!restorePlayerState || isGuestMode()) return false;
    const srvSt = userObj && userObj.lastState && Number.isFinite(userObj.lastState.x) && Number.isFinite(userObj.lastState.z)
      ? userObj.lastState
      : null;
    const locSt = readLocalPlayerState();
    let chosen = null;
    if (srvSt && locSt) {
      chosen = (Number(locSt.t) || 0) > (Number(srvSt.t) || 0) ? locSt : srvSt;
    } else {
      chosen = srvSt || locSt;
    }
    if (!chosen) {
      // 首次注册尚无历史位置：立刻保存当前位置与视角作为基线
      persistPlayerState(true, false);
      return false;
    }
    const restoreInput = _migratedDefault3dPersp
      ? { ...chosen, viewMode: 'free', projection: 'persp', camOff: chosen.projection === 'ortho' ? null : chosen.camOff }
      : chosen;
    _migratedDefault3dPersp = false;
    const ok = restorePlayerState(restoreInput);
    if (ok) {
      if (restoreInput.projection === 'ortho' || restoreInput.projection === 'persp') settings.projection = restoreInput.projection;
      if (restoreInput.viewMode === 'iso25d' || restoreInput.viewMode === 'free') settings.viewMode = restoreInput.viewMode;
      syncCamPillsUI();
      lastSavedStateSig = stateSignature(restoreInput);
      lastSentKey = '';
      if (ws && ws.readyState === 1) sendPos(false);
    }
    return ok;
  }

  // ---- 登录弹窗（密码登录 / 注册新账号 / 邮箱验证码免密登录与注册 / 邮箱找回账号与重置密码，点开不自动弹软键盘） ----
  const LOCAL_AUTOLOGIN_KEY = 'campus3d_autologin_v1';

  async function finalizeAuthSuccess(userObj, toastMsg, onAuthSuccess, opts = {}) {
    hasServerSession = true;
    me = { ...userObj };
    applyAccountLang(me);
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    loadAuthenticatedLocalState();
    restoreAuthenticatedPlayerState(me);
    await syncServerSkin(me);
    if (me.avatar) {
      saveAvatarLocal('custom', me.avatar);
    } else if (savedAvatarPng) {
      try { me = { ...(await api('/api/avatar', { avatar: savedAvatarPng })).user }; } catch {}
    }
    nekketsuHub?.syncAuthState?.();
    online.reconnect();
    refreshFriendsState();
    if (toastMsg) showBanner(toastMsg);
    if (opts && opts.promptLegacyReset && me && me.canLegacyReset) {
      showLegacyAccountResetModal(onAuthSuccess);
      return;
    }
    if (typeof onAuthSuccess === 'function') {
      closeModal();
      onAuthSuccess();
    } else {
      showProfile();
    }
  }

  // ---- 老账号一次性重置「登录账号 + ID（昵称）」弹窗 ----
  function showLegacyAccountResetModal(onDone = null) {
    if (isGuestMode() || !me || !me.canLegacyReset) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    openModal((c) => {
      c.classList.add('login-minimal-card');
      const curAcc = me.account || me.name || '';
      const curName = me.name || '';

      const head = el('h3');
      head.appendChild(el('span', null, '账号与 ID 升级重置（限 1 次）'));
      const xBtn = el('button', null, '×');
      xBtn.type = 'button';
      xBtn.onclick = () => {
        closeModal();
        showBanner('暂未重置，后续可随时在「系统设置 → 账号与邮箱」中使用这 1 次机会');
        if (typeof onDone === 'function') onDone();
      };
      head.appendChild(xBtn);
      c.appendChild(head);

      const note = el('div', 'legacy-reset-note', '现已区分「登录账号」与「ID（昵称）」。老账号拥有 1 次免费同时重置两者的机会，保存后即永久生效。');
      const curInfo = el('div', 'legacy-reset-cur', `当前登录账号：${curAcc} · 当前 ID：${curName}`);

      const fAcc = el('div', 'field login-field');
      fAcc.appendChild(el('label', null, '新登录账号'));
      const inpAcc = el('input');
      inpAcc.type = 'text';
      inpAcc.maxLength = 20;
      inpAcc.value = curAcc;
      inpAcc.placeholder = '3～20 位字母/数字/下划线/点/短横线，仅用于登录';
      inpAcc.autocomplete = 'username';
      fAcc.appendChild(inpAcc);

      const fNick = el('div', 'field login-field');
      fNick.appendChild(el('label', null, '新 ID（昵称）'));
      const inpNick = el('input');
      inpNick.type = 'text';
      inpNick.maxLength = 12;
      inpNick.value = curName;
      inpNick.placeholder = '2～12 字，校园内展示（中/英/数字/下划线）';
      fNick.appendChild(inpNick);

      const msg = el('div', 'msg login-msg');
      const actRow = el('div', 'legacy-reset-actions');
      const btnSave = el('button', 'primary', '确认重置（仅此一次）');
      btnSave.type = 'button';
      const btnSkip = el('button', null, '暂不修改');
      btnSkip.type = 'button';
      actRow.append(btnSave, btnSkip);

      c.append(note, curInfo, fAcc, fNick, actRow, msg);

      const doSubmit = async () => {
        const account = inpAcc.value.trim();
        const name = inpNick.value.trim();
        if (!account) { msg.style.color = '#ff8b85'; msg.textContent = '请输入登录账号'; inpAcc.focus(); return; }
        if (account.toLowerCase() !== curAcc.toLowerCase() && !/^[A-Za-z0-9_.-]{3,20}$/.test(account)) {
          msg.style.color = '#ff8b85';
          msg.textContent = '新登录账号需为 3～20 位字母、数字、下划线、点或短横线';
          inpAcc.focus();
          return;
        }
        if (!name || !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(name)) {
          msg.style.color = '#ff8b85';
          msg.textContent = 'ID（昵称）需为 2～12 个字，只能用中文、字母、数字、下划线';
          inpNick.focus();
          return;
        }
        btnSave.disabled = true;
        btnSkip.disabled = true;
        msg.style.color = '#98cde2';
        msg.textContent = '正在保存新的登录账号与 ID…';
        try {
          const r = await api('/api/account/legacy-reset', { account, name });
          if (r && r.user) {
            me = { ...r.user };
            syncProfileBtnTip();
            nekketsuHub?.syncAuthState?.();
            online.reconnect();
            refreshFriendsState();
            if (r.namePending) {
              showBanner(`✅ 登录账号已重置为 ${me.account}，新 ID「${r.pendingName}」已提交审核，通过后自动生效`);
            } else {
              showBanner(`✅ 重置成功！登录账号：${me.account} · ID（昵称）：${me.name}`);
            }
            if (typeof onDone === 'function') {
              closeModal();
              onDone();
            } else {
              showProfile();
            }
          }
        } catch (e) {
          msg.style.color = '#ff8b85';
          msg.textContent = e.message || '重置失败';
          btnSave.disabled = false;
          btnSkip.disabled = false;
        }
      };

      btnSave.onclick = () => doSubmit();
      btnSkip.onclick = () => {
        showBanner('已保留当前账号与 ID，后续可随时在「系统设置」中重置（剩 1 次）');
        if (typeof onDone === 'function') {
          closeModal();
          onDone();
        } else {
          showProfile();
        }
      };
      for (const inp of [inpAcc, inpNick]) {
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); doSubmit(); }
        });
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }
    }, 'profile');
  }

  function createCodeSendHelper(btn, getEmailPayload, msgEl, opts = {}) {
    let cdLeft = 0;
    let cdTimer = null;
    const stop = () => { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } };
    const startCooldown = (sec, suffix = '后重发', endTxt = '重新获取') => {
      cdLeft = Math.max(1, Math.round(sec));
      btn.disabled = true;
      btn.textContent = `${cdLeft}s ${suffix}`;
      stop();
      cdTimer = setInterval(() => {
        if (!document.body.contains(btn)) { stop(); return; }
        cdLeft -= 1;
        if (cdLeft <= 0) {
          stop();
          btn.disabled = false;
          btn.textContent = endTxt;
        } else {
          btn.textContent = `${cdLeft}s ${suffix}`;
        }
      }, 1000);
    };
    btn.onclick = async () => {
      if (cdLeft > 0 || btn.disabled) return;
      const payload = getEmailPayload();
      if (!payload) return;
      btn.disabled = true;
      btn.textContent = '发送中…';
      msgEl.style.color = '#98cde2';
      msgEl.textContent = '正在向邮箱发送 6 位验证码…';
      try {
        const r = await runWithAliyunCaptcha(
          (captchaVerifyParam) => api('/api/email/send', captchaVerifyParam ? { ...payload, captchaVerifyParam } : payload),
          { kind: 'email_send', lang: getLang() }
        );
        msgEl.style.color = '#8af5c0';
        msgEl.textContent = r?.isBuaa
          ? '✅ 验证码已发往你的北航邮箱（10 分钟内有效，验证通过将自动点亮认证）'
          : '✅ 验证码已发送，请查收邮件（若未收到请看垃圾箱，10 分钟内有效）';
        startCooldown(Number(r?.cooldown) || 60, '后重发', '重新获取');
      } catch (e) {
        msgEl.style.color = e?.cancelled ? '#98cde2' : '#ff8b85';
        msgEl.textContent = e.message || '发送失败';
        // 502/503 通道失败施加短退避防止连点刷爆配额与上游 SMTP
        const backoff = (e?.status === 502 || e?.status === 503) ? Math.min(15, Math.max(6, Number(e?.data?.retryAfter) || 8)) : 0;
        if (backoff > 0) {
          startCooldown(backoff, '后可重试', '获取验证码');
        } else {
          btn.disabled = false;
          btn.textContent = '获取验证码';
        }
        if (typeof opts.onSendFail === 'function') opts.onSendFail(e);
      }
    };
    return stop;
  }

  function showLogin(initMode = false, onAuthSuccess = null) {
    // mode: 'pw' | 'reg' | 'email' | 'reset'
    let mode = initMode === true ? 'reg' : (typeof initMode === 'string' && initMode ? initMode : 'pw');
    let emailNeedsNick = false;

    openModal((c) => {
      c.classList.add('login-minimal-card');

      // 1) 登录账号输入框（用于密码登录、账号注册、首次邮箱登录设置账号）
      const fAccount = el('div', 'field login-field');
      const lblAccount = el('label', null, '登录账号');
      const inpAccount = el('input');
      inpAccount.type = 'text';
      inpAccount.maxLength = 20;
      inpAccount.placeholder = '输入登录账号（老账号可直接填原用户名）';
      inpAccount.autocomplete = 'username';
      fAccount.append(lblAccount, inpAccount);

      // 1B) ID（昵称）输入框（用于账号注册、首次邮箱登录起昵称，在校园内展示给其他同学）
      const fName = el('div', 'field login-field');
      const lblName = el('label', null, 'ID（昵称）');
      const inpName = el('input');
      inpName.type = 'text';
      inpName.maxLength = 12;
      inpName.placeholder = '输入校园 ID 昵称（2～12 个字，中文/字母/数字/下划线）';
      inpName.autocomplete = 'nickname';
      fName.append(lblName, inpName);

      // 2) 邮箱输入框（用于邮箱验证码登录、密码找回）
      const fEmail = el('div', 'field login-field');
      const lblEmail = el('label', null, '邮箱');
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '输入 QQ / 163 / @example.edu 等邮箱';
      inpEmail.autocomplete = 'email';
      inpEmail.addEventListener('input', () => {
        if (emailNeedsNick) {
          emailNeedsNick = false;
          syncModeUI();
        } else if (mode === 'reg') {
          fCode.style.display = inpEmail.value.trim() ? '' : 'none';
        }
      });
      fEmail.append(lblEmail, inpEmail);

      // 3) 6 位邮箱验证码输入框 + 获取验证码按钮
      const fCode = el('div', 'field login-field');
      fCode.appendChild(el('label', null, '邮箱验证码'));
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      inpCode.autocomplete = 'one-time-code';
      const btnSendCode = el('button', 'login-send-btn', '获取验证码');
      btnSendCode.type = 'button';
      codeRow.append(inpCode, btnSendCode);
      fCode.appendChild(codeRow);

      // 4) 密码输入框（用于密码登录、注册、重置新密码、首次邮箱选填密码）
      const fPw = el('div', 'field login-field');
      const lblPw = el('label', null, '密码');
      const inpPw = el('input');
      inpPw.type = 'password';
      inpPw.maxLength = 64;
      inpPw.placeholder = '输入密码（6～64 位）';
      inpPw.autocomplete = 'current-password';
      fPw.append(lblPw, inpPw);

      const msg = el('div', 'msg login-msg');
      const btnMain = el('button', 'primary login-main-btn', '登录');
      btnMain.type = 'button';

      createCodeSendHelper(btnSendCode, () => {
        const email = inpEmail.value.trim();
        if (!email || !email.includes('@')) {
          msg.style.color = '#ff8b85';
          msg.textContent = '请先输入有效的邮箱地址';
          inpEmail.focus();
          return null;
        }
        const purpose = mode === 'reset' ? 'reset' : (mode === 'reg' ? 'register' : 'login');
        return { email, purpose };
      }, msg);

      // 第一行切换链接：邮箱验证码 · 注册新账号 · 忘记密码
      const subLinks = el('div', 'login-sub-links');
      const lnkCode = el('button', 'login-link-btn', '邮箱验证码');
      lnkCode.type = 'button';
      const lnkReg = el('button', 'login-link-btn', '注册新账号');
      lnkReg.type = 'button';
      const lnkForgot = el('button', 'login-link-btn', '忘记密码');
      lnkForgot.type = 'button';
      subLinks.append(lnkCode, lnkReg, lnkForgot);

      // 第二行极小字：可勾选「自动登录」 + 「找回账号」
      const tinyRow = el('div', 'login-tiny-row');
      const autoLabel = el('label', 'login-tiny-chk');
      const autoChk = el('input');
      autoChk.type = 'checkbox';
      autoChk.checked = localStorage.getItem(LOCAL_AUTOLOGIN_KEY) !== '0';
      autoChk.onchange = () => {
        try { localStorage.setItem(LOCAL_AUTOLOGIN_KEY, autoChk.checked ? '1' : '0'); } catch {}
      };
      autoLabel.append(autoChk, el('span', null, '自动登录'));

      const lnkRecover = el('button', 'login-tiny-btn', '找回账号');
      lnkRecover.type = 'button';
      tinyRow.append(autoLabel, lnkRecover);

      const actions = el('div', 'login-main-actions');
      actions.appendChild(btnMain);
      c.append(fEmail, fCode, fAccount, fName, fPw, actions, subLinks, tinyRow, msg);

      const syncModeUI = () => {
        if (mode === 'reg') {
          c.insertBefore(fAccount, actions);
          c.insertBefore(fName, actions);
          c.insertBefore(fPw, actions);
          c.insertBefore(fEmail, actions);
          c.insertBefore(fCode, actions);
        } else {
          c.insertBefore(fEmail, actions);
          c.insertBefore(fCode, actions);
          c.insertBefore(fAccount, actions);
          c.insertBefore(fName, actions);
          c.insertBefore(fPw, actions);
        }
        if (mode === 'pw') {
          fEmail.style.display = 'none';
          fCode.style.display = 'none';
          fAccount.style.display = '';
          fName.style.display = 'none';
          fPw.style.display = '';
          lblAccount.textContent = '登录账号';
          inpAccount.placeholder = '输入登录账号（老账号可直接填原用户名）';
          lblPw.textContent = '密码';
          inpPw.placeholder = '输入密码（6～64 位）';
          btnMain.textContent = '登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '注册新账号';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'reg') {
          fAccount.style.display = '';
          fName.style.display = '';
          fPw.style.display = '';
          fEmail.style.display = '';
          fCode.style.display = inpEmail.value.trim() ? '' : 'none';
          lblAccount.textContent = '登录账号';
          inpAccount.placeholder = '3～20 位字母/数字/下划线/点/短横线，仅用于登录';
          lblName.textContent = 'ID（昵称）';
          inpName.placeholder = '2～12 字，校园内展示（中/英/数字/下划线）';
          lblPw.textContent = '密码';
          inpPw.placeholder = '设置密码（6～32 位，不限格式）';
          lblEmail.textContent = '安全邮箱（选填，用于忘记密码找回）';
          inpEmail.placeholder = '选填：QQ/163/@example.edu（可留空）';
          btnMain.textContent = '注册并登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '返回密码登录';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'email') {
          fEmail.style.display = '';
          fCode.style.display = '';
          lblEmail.textContent = '邮箱';
          inpEmail.placeholder = '输入 QQ / 163 / @example.edu 等邮箱';
          if (emailNeedsNick) {
            fAccount.style.display = '';
            lblAccount.textContent = '设置登录账号';
            inpAccount.placeholder = '3～20 位字母/数字/下划线/点/短横线，仅用于登录';
            fName.style.display = '';
            lblName.textContent = '起一个 ID（昵称）';
            inpName.placeholder = '2～12 字，校园内展示（中/英/数字/下划线）';
            fPw.style.display = '';
            lblPw.textContent = '设置密码（选填，下次可免验证码登录）';
            inpPw.placeholder = '选填：6～32 位密码（可留空）';
            btnMain.textContent = '创建账号并进入校园';
          } else {
            fAccount.style.display = 'none';
            fName.style.display = 'none';
            fPw.style.display = 'none';
            btnMain.textContent = '验证并登录';
          }
          lnkCode.textContent = '返回密码登录';
          lnkReg.textContent = '注册新账号';
          lnkForgot.textContent = '忘记密码';
        } else if (mode === 'reset') {
          fEmail.style.display = '';
          fCode.style.display = '';
          fAccount.style.display = 'none';
          fName.style.display = 'none';
          fPw.style.display = '';
          lblEmail.textContent = '已绑定的邮箱';
          inpEmail.placeholder = '输入账号绑定的邮箱地址';
          lblPw.textContent = '设置新密码';
          inpPw.placeholder = '输入新密码（6～32 位，不限格式）';
          btnMain.textContent = '重置密码并找回登录';
          lnkCode.textContent = '邮箱验证码';
          lnkReg.textContent = '返回密码登录';
          lnkForgot.textContent = '密码登录';
        }
      };

      lnkCode.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'email' ? 'pw' : 'email';
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'email' ? '未注册邮箱验证后可直接创建账号；使用 @example.edu 自动点亮认证。' : '';
        syncModeUI();
      };
      lnkReg.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'reg' ? 'pw' : (mode === 'pw' ? 'reg' : 'pw');
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'reg' ? '登录账号仅用于登录，ID（昵称）展示给校园内的大家；安全邮箱选填（@example.edu 可秒过认证）。' : '';
        syncModeUI();
      };
      lnkForgot.onclick = () => {
        emailNeedsNick = false;
        mode = mode === 'reset' ? 'pw' : 'reset';
        msg.style.color = '#98cde2';
        msg.textContent = mode === 'reset' ? '通过已绑定邮箱接收验证码即可重置密码并找回原账号与 ID；若未绑邮箱请联系管理员协助重置。' : '';
        syncModeUI();
      };
      lnkRecover.onclick = () => {
        emailNeedsNick = false;
        mode = 'reset';
        msg.style.color = '#98cde2';
        msg.textContent = '输入绑定过的邮箱获取验证码即可重置密码并找回原账号与 ID；未绑邮箱请联系管理员协助重置。';
        syncModeUI();
      };

      const submitAuth = async () => {
        if (mode === 'pw' || mode === 'reg') {
          const account = inpAccount.value.trim();
          const name = mode === 'reg' ? inpName.value.trim() : '';
          const password = inpPw.value;
          const email = mode === 'reg' ? inpEmail.value.trim() : '';
          const code = mode === 'reg' ? inpCode.value.trim() : '';
          if (!account) { msg.style.color = '#ff8b85'; msg.textContent = '请先输入登录账号'; inpAccount.focus(); return; }
          if (mode === 'reg') {
            if (!/^[A-Za-z0-9_.-]{3,20}$/.test(account)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '登录账号需为 3～20 位字母、数字、下划线、点或短横线';
              inpAccount.focus();
              return;
            }
            if (!name) { msg.style.color = '#ff8b85'; msg.textContent = '请先输入 ID（昵称）'; inpName.focus(); return; }
          }
          if (mode === 'pw') {
            if (password.length < 6 || password.length > 64) { msg.style.color = '#ff8b85'; msg.textContent = '密码需为 6～64 位'; inpPw.focus(); return; }
          } else if (password.length < 6 || password.length > 32) {
            msg.style.color = '#ff8b85'; msg.textContent = '密码需为 6～32 位（不限格式）'; inpPw.focus(); return;
          }
          if (mode === 'reg' && email) {
            if (!email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入有效的邮箱地址（或留空不填）'; inpEmail.focus(); return; }
            if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请先点击「获取验证码」并输入 6 位数字验证码（或清空邮箱直接注册）'; inpCode.focus(); return; }
          }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = mode === 'reg' ? '正在注册…' : '正在登录…';
          try {
            const payload = mode === 'reg'
              ? (email ? { account, name, password, email, code, lang: getLang() } : { account, name, password, lang: getLang() })
              : { account, password };
            const r = await runWithAliyunCaptcha(
              (captchaVerifyParam) => api(mode === 'reg' ? '/api/register' : '/api/login', captchaVerifyParam ? { ...payload, captchaVerifyParam } : payload),
              { kind: mode === 'reg' ? 'register' : 'login', lang: getLang() }
            );
            if (r && r.user) {
              const vTip = r.autoVerified ? '（已自动点亮北航身份认证）' : '';
              await finalizeAuthSuccess(
                r.user,
                mode === 'reg' ? `🎉 注册成功，欢迎来到北航，${r.user.name}！${vTip}` : `👋 欢迎回来，${r.user.name}！`,
                onAuthSuccess,
                { promptLegacyReset: mode === 'pw' && !!(r.needLegacyReset || r.user.canLegacyReset) }
              );
            }
          } catch (e) {
            msg.style.color = e?.cancelled ? '#98cde2' : '#ff8b85';
            msg.textContent = e.message || '操作失败';
            btnMain.disabled = false;
          }
          return;
        }

        if (mode === 'email') {
          const email = inpEmail.value.trim();
          const code = inpCode.value.trim();
          const account = emailNeedsNick ? inpAccount.value.trim() : '';
          const name = emailNeedsNick ? inpName.value.trim() : '';
          const password = emailNeedsNick ? inpPw.value : '';
          if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请先输入有效的邮箱地址'; inpEmail.focus(); return; }
          if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字邮箱验证码'; inpCode.focus(); return; }
          if (emailNeedsNick) {
            if (!account || !/^[A-Za-z0-9_.-]{3,20}$/.test(account)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '请设置 3～20 位登录账号（字母/数字/下划线/点/短横线）';
              inpAccount.focus();
              return;
            }
            if (!name) { msg.style.color = '#ff8b85'; msg.textContent = '请起一个 2～12 个字的 ID（昵称）'; inpName.focus(); return; }
            if (password && (password.length < 6 || password.length > 32)) {
              msg.style.color = '#ff8b85';
              msg.textContent = '选填密码需为 6～32 位（或直接留空）';
              inpPw.focus();
              return;
            }
          }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = '正在核验验证码…';
          try {
            const r = await api('/api/email/login', { email, code, account, name, password, lang: getLang() });
            if (r && r.needRegister) {
              emailNeedsNick = true;
              btnMain.disabled = false;
              syncModeUI();
              msg.style.color = '#8af5c0';
              msg.textContent = r.isBuaa
                ? '🎓 验证码正确！检测到北航邮箱，请设置登录账号与 ID（昵称）（创建后自动点亮已认证）'
                : '✨ 验证码正确！该邮箱首次登录，请设置登录账号与 ID（昵称）完成创建';
              return;
            }
            if (r && r.user) {
              const vTip = r.autoVerified ? '（已自动点亮北航身份认证）' : '';
              await finalizeAuthSuccess(
                r.user,
                r.registered ? `🎉 欢迎来到北航，${r.user.name}！${vTip}` : `👋 欢迎回来，${r.user.name}！${vTip}`,
                onAuthSuccess,
                { promptLegacyReset: !r.registered && !!(r.needLegacyReset || r.user.canLegacyReset) }
              );
            }
          } catch (e) {
            msg.style.color = '#ff8b85';
            msg.textContent = e.message || '验证失败';
            btnMain.disabled = false;
          }
          return;
        }

        if (mode === 'reset') {
          const email = inpEmail.value.trim();
          const code = inpCode.value.trim();
          const password = inpPw.value;
          if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入已绑定的邮箱地址'; inpEmail.focus(); return; }
          if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字邮箱验证码'; inpCode.focus(); return; }
          if (password.length < 6 || password.length > 32) { msg.style.color = '#ff8b85'; msg.textContent = '新密码需为 6～32 位（不限格式）'; inpPw.focus(); return; }
          btnMain.disabled = true;
          msg.style.color = '#98cde2';
          msg.textContent = '正在重置密码…';
          try {
            const r = await api('/api/email/reset', { email, code, password });
            if (r && r.user) {
              const accTxt = r.user.account || r.user.name;
              await finalizeAuthSuccess(
                r.user,
                `🔑 已找回账号「${accTxt}」（ID：${r.user.name}）并更新密码！`,
                onAuthSuccess,
                { promptLegacyReset: !!(r.needLegacyReset || r.user.canLegacyReset) }
              );
            }
          } catch (e) {
            msg.style.color = '#ff8b85';
            msg.textContent = e.message || '重置失败';
            btnMain.disabled = false;
          }
        }
      };

      btnMain.onclick = () => submitAuth();
      for (const inp of [inpEmail, inpCode, inpAccount, inpName, inpPw]) {
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); submitAuth(); }
        });
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      syncModeUI();
    }, 'profile');
  }

  function requireAuth(reasonMsg, onAuthed = null) {
    if (!isGuestMode()) {
      if (typeof onAuthed === 'function') onAuthed();
      return true;
    }
    if (reasonMsg) showBanner(reasonMsg);
    showLogin(false, onAuthed);
    return false;
  }

  // ---- 已登录账号绑定 / 更换邮箱弹窗（支持 QQ / 163 / 北航邮箱，支持后续验证码登录与找回密码） ----
  function showEmailBindModal(fromSettings = true) {
    if (isGuestMode()) {
      requireAuth('请先注册或登录账号后再绑定邮箱');
      return;
    }
    openModal((c) => {
      c.appendChild(headerEl(me.emailBound ? '更换绑定邮箱' : '绑定安全邮箱'));
      c.appendChild(el('div', 'meta',
        (me.email ? `当前已绑定：${me.email}。` : '绑定邮箱后可使用「邮箱验证码」快捷登录，忘记密码时也可随时通过邮箱找回。')
        + '若填写 @example.edu 北航邮箱还将自动点亮校园卡「已认证」标志！'
      ));

      const fEmail = el('div', 'field login-field');
      fEmail.appendChild(el('label', null, '邮箱地址'));
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '输入 QQ / 163 / @example.edu 等邮箱';
      fEmail.appendChild(inpEmail);

      const fCode = el('div', 'field login-field');
      fCode.appendChild(el('label', null, '邮箱验证码'));
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      const btnSend = el('button', 'login-send-btn', '获取验证码');
      btnSend.type = 'button';
      codeRow.append(inpCode, btnSend);
      fCode.appendChild(codeRow);

      for (const inp of [inpEmail, inpCode]) {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      const msg = el('div', 'msg');
      createCodeSendHelper(btnSend, () => {
        const email = inpEmail.value.trim();
        if (!email || !email.includes('@')) {
          msg.style.color = '#ff8b85';
          msg.textContent = '请输入有效的邮箱地址';
          inpEmail.focus();
          return null;
        }
        return { email, purpose: 'bind' };
      }, msg);

      const go = el('button', 'primary', '确认绑定');
      go.type = 'button';
      go.onclick = async () => {
        const email = inpEmail.value.trim();
        const code = inpCode.value.trim();
        if (!email || !email.includes('@')) { msg.style.color = '#ff8b85'; msg.textContent = '请输入有效的邮箱地址'; return; }
        if (!/^\d{6}$/.test(code)) { msg.style.color = '#ff8b85'; msg.textContent = '请输入 6 位数字验证码'; return; }
        go.disabled = true;
        msg.style.color = '#98cde2';
        msg.textContent = '正在核验绑定…';
        try {
          const r = await api('/api/email/bind', { email, code });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner(r?.autoVerified ? '🎓 邮箱绑定成功，已自动点亮北航身份认证！' : '✅ 安全邮箱绑定成功！');
          if (fromSettings) showSettings(false);
          else showProfile();
        } catch (e) {
          msg.style.color = '#ff8b85';
          msg.textContent = e.message || '绑定失败';
          go.disabled = false;
        }
      };

      const backBtn = el('button', null, fromSettings ? '返回系统设置' : '返回学生卡');
      backBtn.type = 'button';
      backBtn.onclick = () => (fromSettings ? showSettings(false) : showProfile());

      const actions = el('div', 'pf-actions');
      actions.append(go, backBtn);
      c.append(fEmail, fCode, actions, msg);
    }, fromSettings ? 'settings' : 'profile');
  }

  // ---- 学生/校友身份认证弹窗（支持「🎓 北航邮箱秒认证」与「📷 截图人工审核」双通道） ----
  function showVerif() {
    if (isGuestMode()) {
      requireAuth('未注册游客无法提交身份认证，请先注册或登录');
      return;
    }
    openModal((c) => {
      c.appendChild(headerEl('校园卡身份认证'));

      const tabRow = el('div', 'pf-tabs');
      const tabBuaa = el('button', 'on', '北航邮箱秒认证');
      tabBuaa.type = 'button';
      const tabImg = el('button', '', '截图人工审核');
      tabImg.type = 'button';
      tabRow.append(tabBuaa, tabImg);
      if (hasServerSession && me?.role === 'admin') {
        const tabAdm = el('button', '', '审核认证');
        tabAdm.type = 'button';
        tabAdm.onclick = () => showAdmin();
        tabRow.appendChild(tabAdm);
      }
      c.appendChild(tabRow);

      const paneBuaa = el('div');
      const paneImg = el('div');
      paneImg.style.display = 'none';

      // 通道 1：@example.edu 邮箱验证码秒过认证
      paneBuaa.appendChild(el('div', 'meta', '填写你的 @example.edu（或 @alumni.example.edu）邮箱，接收 6 位验证码验证通过后立即点亮「已认证」，无需等待人工审核。'));
      const fEmail = el('div', 'field login-field');
      const inpEmail = el('input');
      inpEmail.type = 'email';
      inpEmail.maxLength = 100;
      inpEmail.placeholder = '例如 student@example.edu';
      fEmail.appendChild(inpEmail);

      const fCode = el('div', 'field login-field');
      const codeRow = el('div', 'login-code-row');
      const inpCode = el('input');
      inpCode.type = 'text';
      inpCode.inputMode = 'numeric';
      inpCode.maxLength = 6;
      inpCode.placeholder = '输入 6 位数字验证码';
      const btnSendBuaa = el('button', 'login-send-btn', '获取验证码');
      btnSendBuaa.type = 'button';
      codeRow.append(inpCode, btnSendBuaa);
      fCode.appendChild(codeRow);

      for (const inp of [inpEmail, inpCode]) {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('keyup', (e) => e.stopPropagation());
      }

      const msgBuaa = el('div', 'msg');
      const fallbackRow = el('div', '');
      fallbackRow.style.cssText = 'margin-top:6px;display:none;';
      const btnSwitchImg = el('button', 'btn', '📷 发信拥堵？改用截图人工审核');
      btnSwitchImg.type = 'button';
      btnSwitchImg.style.cssText = 'font-size:12px;padding:4px 10px;';
      btnSwitchImg.onclick = () => tabImg.click();
      fallbackRow.appendChild(btnSwitchImg);

      createCodeSendHelper(btnSendBuaa, () => {
        fallbackRow.style.display = 'none';
        const email = inpEmail.value.trim().toLowerCase();
        if (!email.endsWith('example.edu') || !email.includes('@')) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请填写以 @example.edu 结尾的北航邮箱';
          inpEmail.focus();
          return null;
        }
        return { email, purpose: 'bind', requireBuaa: true };
      }, msgBuaa, {
        onSendFail: (e) => {
          if (e?.status === 502 || e?.status === 503 || e?.status === 429) {
            fallbackRow.style.display = 'block';
          }
        },
      });

      const btnGoBuaa = el('button', 'primary', '验证并点亮认证');
      btnGoBuaa.type = 'button';
      btnGoBuaa.onclick = async () => {
        const email = inpEmail.value.trim().toLowerCase();
        const code = inpCode.value.trim();
        if (!email.endsWith('example.edu') || !email.includes('@')) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请填写以 @example.edu 结尾的北航邮箱';
          return;
        }
        if (!/^\d{6}$/.test(code)) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = '请输入 6 位数字验证码';
          return;
        }
        btnGoBuaa.disabled = true;
        msgBuaa.style.color = '#98cde2';
        msgBuaa.textContent = '正在核验北航邮箱…';
        try {
          const r = await api('/api/email/bind', { email, code, requireBuaa: true });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner('🎓 北航身份认证已点亮！');
          showProfile();
        } catch (e) {
          msgBuaa.style.color = '#ff8b85';
          msgBuaa.textContent = e.message || '核验失败';
          btnGoBuaa.disabled = false;
        }
      };
      const actBuaa = el('div', 'pf-actions');
      actBuaa.append(btnGoBuaa, backToProfileBtn());
      paneBuaa.append(fEmail, fCode, actBuaa, msgBuaa, fallbackRow);

      // 通道 2：截图人工审核（兼容无校内邮箱的早期校友，原图仅后台实名安全留存备查）
      paneImg.appendChild(el('div', 'meta', '若暂无北航邮箱，可上传校园系统个人页面截图（PNG/JPG，仅用于实名认证审核与后台安全留存备查，仅管理员可见，绝不对外公开）。'));
      const f = el('div', 'field login-field');
      const inp = el('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/jpeg';
      f.appendChild(inp);
      const msgImg = el('div', 'msg');
      const go = el('button', 'primary', '上传并提交认证');
      go.type = 'button';
      go.onclick = async () => {
        const file = inp.files && inp.files[0];
        if (!file) { msgImg.style.color = '#ff8b85'; msgImg.textContent = '请先选择校园系统个人页面截图'; return; }
        go.disabled = true;
        msgImg.style.color = '#98cde2';
        msgImg.textContent = '正在上传…';
        try {
          const dataUrl = await new Promise((ok, no) => {
            const fr = new FileReader();
            fr.onload = () => ok(fr.result);
            fr.onerror = () => no(new Error('读取图片失败'));
            fr.readAsDataURL(file);
          });
          const im = await loadImg(dataUrl);
          const maxSide = 960;
          const sc = Math.min(1, maxSide / Math.max(im.width || 1, im.height || 1));
          const cv = mkCanvas(Math.max(1, Math.round(im.width * sc)), Math.max(1, Math.round(im.height * sc)));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          const jpg = cv.toDataURL('image/jpeg', 0.84);
          const r = await api('/api/verify', { image: jpg });
          if (r && r.user) me = { ...r.user };
          syncChatInputPlaceholder();
          showBanner('已提交认证申请，等待管理员审核');
          showProfile();
        } catch (e) {
          msgImg.style.color = '#ff8b85';
          msgImg.textContent = e.message || '上传失败';
          go.disabled = false;
        }
      };
      const actImg = el('div', 'pf-actions');
      actImg.append(go, backToProfileBtn());
      paneImg.append(f, actImg, msgImg);

      tabBuaa.onclick = () => {
        tabBuaa.classList.add('on');
        tabImg.classList.remove('on');
        paneBuaa.style.display = '';
        paneImg.style.display = 'none';
      };
      tabImg.onclick = () => {
        tabImg.classList.add('on');
        tabBuaa.classList.remove('on');
        paneImg.style.display = '';
        paneBuaa.style.display = 'none';
      };

      c.append(paneBuaa, paneImg);
    }, 'profile');
  }

  async function doLogout() {
    try { await persistPlayerState(true, false); } catch {}
    try { await api('/api/logout', {}); } catch {}
    hasServerSession = false;
    lastSavedStateSig = '';
    me = { ...GUEST_ME };
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    closeForumDrawer();
    closeXiaoxiaoChat();
    closeAllBlades();
    friendsState = { loaded: false, loading: false, friends: [], incoming: [], outgoing: [], onlineFriendCount: 0, totalFriendCount: 0, pendingCount: 0 };
    syncFriendBadges();
    resetGuestLocalState();
    nekketsuHub?.syncAuthState?.();
    online.reconnect();
    closeModal();
    showBanner('已退出登录，当前为游客模式');
  }

  // ---- 好友系统与实时位置状态 + 独立悬浮「好友在线列表」 + 合并版个人主页（学生卡 + 资料 + 好友） ----
  let friendsState = {
    loaded: false,
    loading: false,
    friends: [],
    incoming: [],
    outgoing: [],
    onlineFriendCount: 0,
    totalFriendCount: 0,
    pendingCount: 0,
  };
  let friendsPanelEl = null;
  let friendsPanelOpen = false;
  let friendsPanelTimer = null;

  function stopFieldKeyLeak(node) {
    if (!node) return;
    node.addEventListener('keydown', (e) => e.stopPropagation());
    node.addEventListener('keyup', (e) => e.stopPropagation());
  }

  function syncFriendBadges() {
    const pend = Number(friendsState.pendingCount || me?.pendingFriendRequests || 0);
    for (const btn of [btnProfile, hudOnlineEl]) {
      if (!btn) continue;
      let dot = btn.querySelector('.hud-req-badge');
      if (pend > 0 && hasServerSession && !isGuestMode()) {
        if (!dot) {
          dot = el('span', 'hud-req-badge');
          btn.appendChild(dot);
        }
        dot.textContent = pend > 9 ? '9+' : String(pend);
      } else if (dot) {
        dot.remove();
      }
    }
    if (bladeTabFriendsBadgeEl) {
      if (pend > 0 && hasServerSession && !isGuestMode()) {
        bladeTabFriendsBadgeEl.hidden = false;
        bladeTabFriendsBadgeEl.textContent = pend > 9 ? '9+' : String(pend);
      } else {
        bladeTabFriendsBadgeEl.hidden = true;
        bladeTabFriendsBadgeEl.textContent = '0';
      }
    }
    if (virtualCommunity && typeof virtualCommunity.syncFriendBadge === 'function') {
      virtualCommunity.syncFriendBadge(pend, friendsState.onlineFriendCount || 0);
    }
    syncHudOnlineFriendCounts();
  }

  async function refreshFriendsState() {
    if (isGuestMode() || !hasServerSession || !apiAvailable) {
      friendsState = { loaded: false, loading: false, friends: [], incoming: [], outgoing: [], onlineFriendCount: 0, aiFriendCount: 0, totalFriendCount: 0, pendingCount: 0 };
      syncFriendBadges();
      return friendsState;
    }
    friendsState.loading = true;
    try {
      const r = await api('/api/friends');
      friendsState = {
        loaded: true,
        loading: false,
        friends: Array.isArray(r.friends) ? r.friends : [],
        incoming: Array.isArray(r.incoming) ? r.incoming : [],
        outgoing: Array.isArray(r.outgoing) ? r.outgoing : [],
        onlineFriendCount: Number(r.onlineFriendCount || 0),
        aiFriendCount: Number(r.aiFriendCount || 0),
        totalFriendCount: Number(r.totalFriendCount || 0),
        pendingCount: Number(r.pendingCount || 0),
      };
      if (me) me.pendingFriendRequests = friendsState.pendingCount;
    } catch {
      friendsState.loading = false;
    }
    syncFriendBadges();
    return friendsState;
  }

  // 三态在线灯判定：本人在线(绿 online) / AI 托管(蓝 ai) / 彻底不在线(灰 offline)，互斥唯一
  function getPresenceState(presence) {
    if (!presence) return 'offline';
    if (presence.status === 'online' || presence.online) return 'online';
    if (presence.status === 'ai' || presence.isAiHosted) return 'ai';
    return 'offline';
  }

  function formatShortPresenceText(presence, { includeLampPrefix = false } = {}) {
    const st = getPresenceState(presence);
    if (st === 'offline') return '离线';
    const raw = String(presence?.location || '').trim();
    if (st === 'ai') {
      const place = raw.replace(/^AI\s*托管\s*[·・]?\s*/i, '').replace(/^虚拟社区\s*[·・]?\s*/, '').trim();
      return place ? `AI · ${place}` : 'AI 托管';
    }
    const place = raw.replace(/^虚拟社区\s*[·・]?\s*/, '').trim();
    if (includeLampPrefix) return place ? `在线 · ${place}` : '本人在线';
    return place || '在线';
  }

  function makePresenceLocLine(presence, { prefixSelf = true, showLamp = true } = {}) {
    const st = getPresenceState(presence);
    const cls = st === 'online' ? 'on' : (st === 'ai' ? 'ai' : 'off');
    const line = el('div', `fr-loc-line ${cls}`);
    if (showLamp) {
      const lamp = el('span', `st-lamp ${cls}`);
      lamp.setAttribute('aria-hidden', 'true');
      line.appendChild(lamp);
    }
    const txt = formatShortPresenceText(presence, { includeLampPrefix: prefixSelf });
    line.appendChild(el('span', 'fr-loc-txt', txt));
    return line;
  }

  function makeMiniAvatarEl(userObj, size = 34) {
    const wrap = el('div', 'pf-av-circle');
    wrap.style.width = `${size}px`;
    wrap.style.height = `${size}px`;
    if (userObj?.avatar && String(userObj.avatar).startsWith('data:image/')) {
      const im = document.createElement('img');
      im.src = userObj.avatar;
      im.alt = userObj.name || '';
      wrap.appendChild(im);
    } else {
      wrap.textContent = String(userObj?.name || '友').slice(0, 1).toUpperCase();
    }
    const st = getPresenceState(userObj?.presence);
    const dotCls = st === 'online' ? 'on' : (st === 'ai' ? 'ai' : 'off');
    const dot = el('span', `pf-av-dot ${dotCls}`);
    dot.title = st === 'online' ? '本人在线（绿灯）' : (st === 'ai' ? 'AI 托管中（蓝灯）' : '离线（灰灯）');
    wrap.appendChild(dot);
    return wrap;
  }

  async function openClubFromProfile(club) {
    if (!club) return;
    closeModal();
    if (isSinglePageBladeMode()) closeAllBlades();
    try {
      await openForumDrawer();
    } catch { return; }
    // 等虚拟社区初始化完成后自动切入对应社团
    setTimeout(async () => {
      try {
        if (!virtualCommunity?.debug) return;
        const st = virtualCommunity.debug.getState();
        if (club.id) {
          try {
            await virtualCommunity.debug.enterClub(club.id);
            return;
          } catch {}
        }
        if (club.inviteCode) {
          await virtualCommunity.debug.visitClubByCode(club.inviteCode);
        } else if (st && st.open) {
          await virtualCommunity.debug.enterPlaza();
        }
      } catch {}
    }, 180);
  }

  async function gotoFriendLocation(friend) {
    if (friend && friend.relation && friend.relation !== 'friend') {
      showBanner('成为好友后才可前往TA的位置');
      return false;
    }
    const st = getPresenceState(friend?.presence);
    if (!friend || st === 'offline') {
      showBanner('这位好友当前彻底不在线～');
      return false;
    }
    const p = friend.presence;
    const isAi = st === 'ai';
    if (!isAi && p.space === 'campus' && Number.isFinite(p.wx) && Number.isFinite(p.wz)) {
      if (patrolCtrl?.isAlarmed?.()) {
        showBanner('红名期间无法瞬移');
        return false;
      }
      closeModal();
      closeFriendsPanel();
      closeForumDrawer();
      if (teleportToCoords) {
        const defLoc = p.campus === 'baimahu' ? '北航航研院' : (p.campus === 'hangzhou' ? '北航杭州国际校园' : (p.campus === 'shahe' ? '北航沙河校区' : '学院路校园'));
        const ok = teleportToCoords(p.wx, p.wz, p.location || defLoc, p.campus || 'xueyuanlu');
        if (ok) showBanner(`✨ 已传送到好友「${friend.name}」所在的 ${p.location || '校园位置'}！`);
        return !!ok;
      }
      showBanner(`好友「${friend.name}」当前位于 ${p.location || '学院路校园'}`);
      return false;
    }
    if (p.space === 'community') {
      closeModal();
      closeFriendsPanel();
      try {
        await openForumDrawer();
      } catch { return false; }
      setTimeout(async () => {
        try {
          if (!virtualCommunity?.debug) return;
          if (p.vcRoom === 'plaza') {
            await virtualCommunity.debug.enterPlaza();
            showBanner(isAi
              ? `🤖 已前往好友「${friend.name}」AI 托管所在的虚拟社区广场！`
              : `✨ 已前往好友「${friend.name}」所在的虚拟社区广场！`);
            return;
          }
          if (p.clubId > 0) {
            let entered = false;
            try {
              await virtualCommunity.debug.enterClub(p.clubId);
              entered = true;
            } catch {
              if (p.inviteCode) {
                await virtualCommunity.debug.visitClubByCode(p.inviteCode);
                entered = true;
              }
            }
            if (entered && p.roomId > 0 && !isAi) {
              try { await virtualCommunity.debug.enterMemberCabin(p.roomId); } catch {}
            }
            showBanner(entered
              ? (isAi
                ? `🤖 已前往好友「${friend.name}」的 AI 托管地：${p.location}！`
                : `✨ 已前往好友「${friend.name}」所在的 ${p.location}！`)
              : `好友在私密社团「${p.location}」，需要社团邀请码才可进入哦～`);
          }
        } catch (err) {
          showBanner(err?.message || '暂无法直接进入该私密社团');
        }
      }, 220);
      return true;
    }
    return false;
  }

  function renderFriendCardRow(f, { compact = false, onOpenUser, onAfterAction } = {}) {
    const st = getPresenceState(f.presence);
    const stateCls = st === 'online' ? ' is-online' : (st === 'ai' ? ' is-ai' : ' is-offline');
    const row = el('div', `fr-row${stateCls}${compact ? ' compact' : ''}`);
    row.dataset.presence = st;

    const openProfile = () => (onOpenUser ? onOpenUser(f.id) : showUserProfile(f.id));
    const left = el('div', 'fr-row-left is-clickable');
    left.title = `查看 ${f.name} 主页`;
    left.onclick = openProfile;
    left.appendChild(makeMiniAvatarEl(f, compact ? 30 : 34));

    const info = el('div', 'fr-row-info');
    const topLine = el('div', 'fr-name-line');
    const nm = el('span', 'fr-name-btn', f.name);
    topLine.appendChild(nm);

    // 头像角标已有绿/蓝/灰三态灯，正文去冗余圆点、身份标与空签名占位，仅留简明位置/状态
    const locLine = makePresenceLocLine(f.presence, { prefixSelf: false, showLamp: false });
    info.append(topLine, locLine);
    left.appendChild(info);

    const acts = el('div', 'fr-row-acts');
    if (st === 'online') {
      const btnPm = el('button', 'fr-act-btn', '私聊');
      btnPm.type = 'button';
      btnPm.title = `向 ${f.name} 发送私聊（/${f.name}）`;
      btnPm.onclick = (e) => { e.stopPropagation(); openPrivateChatPrompt(f.name); };
      acts.appendChild(btnPm);
      const btnGo = el('button', 'fr-act-btn primary', '去找TA');
      btnGo.type = 'button';
      btnGo.title = `前往 ${f.name} 当前所在的 ${f.presence.location}`;
      btnGo.onclick = (e) => { e.stopPropagation(); gotoFriendLocation(f); };
      acts.appendChild(btnGo);
    } else if (st === 'ai') {
      const btnAi = el('button', 'fr-act-btn ai-btn', '找AI');
      btnAi.type = 'button';
      btnAi.title = `前往 ${f.name} 的 AI 分身托管地（${f.presence?.location || '虚拟社区'}）`;
      btnAi.onclick = (e) => { e.stopPropagation(); gotoFriendLocation(f); };
      acts.appendChild(btnAi);
    }

    row.appendChild(left);
    if (acts.childNodes.length) row.appendChild(acts);
    return row;
  }

  // ---- 右侧抽页 ②：校园好友（好友列表 + 待处理申请 + 找同学，统一兼容主校园与虚拟社区） ----
  let friendsSubTab = 'list'; // 'list' | 'add'
  let friendsSearchQuery = '';
  let friendsSearchList = null;

  function isFriendsPanelOpen() {
    return isBladeOpen('friends');
  }

  function closeFriendsPanel() {
    closeBlade('friends');
  }

  function syncFriendsSubTabUI() {
    if (bladeFriendsSubEl) {
      const nearCnt = online.getRemoteList().length;
      if (isGuestMode()) {
        setI18nText(bladeFriendsSubEl, onlineCount != null ? `全校 ${onlineCount} 在线` : '校园好友');
      } else {
        const aiCnt = Number(friendsState.aiFriendCount || 0);
        setI18nText(
          bladeFriendsSubEl,
          `${friendsState.onlineFriendCount} 在线${aiCnt > 0 ? ` · ${aiCnt} AI` : ''} / ${friendsState.totalFriendCount}${nearCnt > 0 ? ` · 附近 ${nearCnt}` : ''}`,
        );
      }
    }
    if (bladeFriendsTabsEl) {
      bladeFriendsTabsEl.querySelectorAll('.blade-subtab[data-ftab]').forEach((btn) => {
        const ft = btn.dataset.ftab;
        btn.classList.toggle('on', friendsSubTab === ft);
        if (ft === 'list') {
          btn.textContent = tr(!isGuestMode()
            ? `好友 (${friendsState.onlineFriendCount}/${friendsState.totalFriendCount})`
            : '好友列表');
          if (friendsState.pendingCount > 0 && !isGuestMode()) {
            btn.appendChild(el('span', 'pf-tab-badge', String(friendsState.pendingCount)));
          }
        }
      });
    }
  }

  let friendsSearchGen = 0;
  async function runFriendsBladeSearch(qStr) {
    const reqGen = ++friendsSearchGen;
    friendsSearchQuery = String(qStr || '').trim();
    try {
      const r = await api(`/api/friends/search?q=${encodeURIComponent(friendsSearchQuery)}`);
      if (reqGen !== friendsSearchGen) return;
      friendsSearchList = Array.isArray(r.list) ? r.list : [];
    } catch (e) {
      if (reqGen !== friendsSearchGen) return;
      friendsSearchList = [];
      showBanner(e.message || '搜索失败');
    }
    if (isBladeOpen('friends') && friendsSubTab === 'add') renderFriendsBladeBody(false);
  }

  function renderFriendsBladeBody(autoSearch = true) {
    if (!bladeFriendsBodyEl) return;
    syncFriendsSubTabUI();

    if (isGuestMode()) {
      bladeFriendsBodyEl.textContent = '';
      const empty = el('div', 'fr-empty-box');
      empty.append(
        el('div', 'fr-empty-t', '登录后查看好友与在线位置'),
        el('div', 'fr-empty-s', '支持添加北航同学、查看 TA 当前在校园哪栋楼或社团，并一键传送去找 TA！'),
      );
      const btnLog = el('button', 'fr-act-btn primary', '🔑 登录 / 注册账号');
      btnLog.type = 'button';
      btnLog.onclick = () => showLogin(false, () => openFriendsPanel());
      empty.appendChild(btnLog);
      bladeFriendsBodyEl.appendChild(empty);
      return;
    }

    if (friendsSubTab === 'add') {
      // 保留既有搜索表单与输入框，避免异步加载推荐列表/搜索结果时重建 DOM 打断正在输入的中文或 WASD 字符
      let sForm = bladeFriendsBodyEl.querySelector('form[data-role="fr-search-form"]');
      let inpQ = sForm ? sForm.querySelector('#fr-blade-search-inp') : null;
      let listBox = bladeFriendsBodyEl.querySelector('div[data-role="fr-search-results"]');
      const createdForm = !sForm || !inpQ;
      if (createdForm) {
        bladeFriendsBodyEl.textContent = '';
        sForm = el('form', 'fr-search-row');
        sForm.dataset.role = 'fr-search-form';
        inpQ = el('input', 'pf-inp');
        inpQ.id = 'fr-blade-search-inp';
        inpQ.type = 'text';
        inpQ.maxLength = 24;
        inpQ.value = friendsSearchQuery;
        inpQ.placeholder = '昵称 / 8位ID / 姓名 / 学院…';
        stopFieldKeyLeak(inpQ);
        const btnGo = el('button', 'fr-act-btn primary pf-search-go', '搜索');
        btnGo.type = 'submit';
        sForm.onsubmit = (e) => {
          e.preventDefault();
          runFriendsBladeSearch(inpQ.value);
          if (!isSinglePageBladeMode()) inpQ.focus();
        };
        sForm.append(inpQ, btnGo);
        listBox = el('div', 'fr-list-wrap');
        listBox.dataset.role = 'fr-search-results';
        bladeFriendsBodyEl.append(sForm, listBox);
        if (!isSinglePageBladeMode()) {
          requestAnimationFrame(() => {
            if (isBladeOpen('friends') && friendsSubTab === 'add' && document.body.contains(inpQ)) {
              inpQ.focus();
            }
          });
        }
      } else {
        if (!listBox) {
          listBox = el('div', 'fr-list-wrap');
          listBox.dataset.role = 'fr-search-results';
          bladeFriendsBodyEl.appendChild(listBox);
        } else {
          listBox.textContent = '';
        }
      }

      if (friendsSearchList === null) {
        listBox.appendChild(el('div', 'pf-muted-note', '正在加载当前在线与活跃同学…'));
        if (autoSearch) runFriendsBladeSearch(friendsSearchQuery);
        return;
      }
      if (!friendsSearchList.length) {
        listBox.appendChild(el('div', 'pf-muted-note', friendsSearchQuery ? `没有找到匹配「${friendsSearchQuery}」的同学` : '暂无可推荐的其他同学'));
        return;
      }
      listBox.appendChild(el('div', 'fr-sec-lbl', friendsSearchQuery ? `搜索结果 (${friendsSearchList.length})` : `在线 / 活跃同学推荐 (${friendsSearchList.length})`));
      for (const uItem of friendsSearchList) {
        const uSt = getPresenceState(uItem.presence);
        const row = el('div', `fr-row compact${uSt === 'online' ? ' is-online' : (uSt === 'ai' ? ' is-ai' : '')}`);
        row.dataset.presence = uSt;
        const left = el('div', 'fr-row-left is-clickable');
        left.title = `查看 ${uItem.name} 主页`;
        left.onclick = () => showUserProfile(uItem.id, { returnToFriends: true });
        left.appendChild(makeMiniAvatarEl(uItem, 30));
        const info = el('div', 'fr-row-info');
        const tLine = el('div', 'fr-name-line');
        tLine.appendChild(el('span', 'fr-name-btn', uItem.name));
        info.append(
          tLine,
          makePresenceLocLine(uItem.presence, { prefixSelf: false, showLamp: false }),
        );
        left.appendChild(info);

        const acts = el('div', 'fr-row-acts');
        if (uItem.relation === 'friend') {
          acts.appendChild(el('span', 'fr-state-pill', '好友'));
        } else if (uItem.relation === 'outgoing') {
          acts.appendChild(el('span', 'fr-state-pill', '已申请'));
        } else if (uItem.relation === 'incoming') {
          const bAcc = el('button', 'fr-act-btn primary', '同意');
          bAcc.type = 'button';
          bAcc.onclick = async () => {
            bAcc.disabled = true;
            try {
              await api('/api/friends/respond', { requestId: uItem.requestId, action: 'accept' });
              showBanner(`🎉 已和「${uItem.name}」成为好友！`);
              await refreshFriendsState();
              runFriendsBladeSearch(friendsSearchQuery);
            } catch (e) { showBanner(e.message || '操作失败'); bAcc.disabled = false; }
          };
          acts.appendChild(bAcc);
        } else {
          const bAdd = el('button', 'fr-act-btn primary', '加好友');
          bAdd.type = 'button';
          bAdd.onclick = async () => {
            bAdd.disabled = true;
            try {
              const r = await api('/api/friends/request', { targetUserId: uItem.id, note: '' });
              showBanner(r.autoAccepted ? `🎉 已和「${uItem.name}」互加为好友！` : `📨 已向「${uItem.name}」发送好友申请`);
              await refreshFriendsState();
              runFriendsBladeSearch(friendsSearchQuery);
            } catch (e) { showBanner(e.message || '发送失败'); bAdd.disabled = false; }
          };
          acts.appendChild(bAdd);
        }
        row.append(left, acts);
        listBox.appendChild(row);
      }
      return;
    }

    bladeFriendsBodyEl.textContent = '';

    // 好友列表子页
    if (friendsState.loading && !friendsState.loaded) {
      bladeFriendsBodyEl.appendChild(el('div', 'pf-muted-note', '正在同步好友实时位置…'));
      return;
    }

    if (friendsState.incoming.length > 0) {
      const reqSec = el('div', 'fr-float-sec');
      reqSec.appendChild(el('div', 'fr-sec-lbl', `🔔 待处理好友申请 (${friendsState.incoming.length})`));
      for (const req of friendsState.incoming) {
        const card = el('div', 'fr-req-mini');
        const top = el('div', 'fr-req-mini-top');
        const nmBtn = el('button', 'fr-name-btn', req.user.name);
        nmBtn.type = 'button';
        nmBtn.onclick = () => showUserProfile(req.user.id, { returnToFriends: true });
        top.append(
          nmBtn,
          el('span', 'fr-meta-tag', [req.user.college, req.user.gradYear].filter(Boolean).join(' · ') || '校园同学'),
        );
        card.appendChild(top);
        if (req.note) card.appendChild(el('div', 'fr-req-note', `“${req.note}”`));
        const rActs = el('div', 'fr-req-acts');
        const bOk = el('button', 'fr-act-btn primary', '✓ 同意');
        bOk.type = 'button';
        bOk.onclick = async () => {
          bOk.disabled = true;
          try {
            await api('/api/friends/respond', { requestId: req.requestId, action: 'accept' });
            showBanner(`🎉 已和「${req.user.name}」成为好友！`);
            await refreshFriendsState();
            renderFriendsBladeBody();
          } catch (e) { showBanner(e.message || '操作失败'); bOk.disabled = false; }
        };
        const bNo = el('button', 'fr-act-btn', '✕ 拒绝');
        bNo.type = 'button';
        bNo.onclick = async () => {
          bNo.disabled = true;
          try {
            await api('/api/friends/respond', { requestId: req.requestId, action: 'reject' });
            await refreshFriendsState();
            renderFriendsBladeBody();
          } catch (e) { showBanner(e.message || '操作失败'); bNo.disabled = false; }
        };
        rActs.append(bOk, bNo);
        card.appendChild(rActs);
        reqSec.appendChild(card);
      }
      bladeFriendsBodyEl.appendChild(reqSec);
    }

    const onlineList = friendsState.friends.filter((f) => getPresenceState(f.presence) === 'online');
    const aiList = friendsState.friends.filter((f) => getPresenceState(f.presence) === 'ai');
    const offlineList = friendsState.friends.filter((f) => getPresenceState(f.presence) === 'offline');

    const mkSecHdr = (lampCls, txt) => {
      const h = el('div', 'fr-sec-lbl fr-sec-lbl-lamp');
      h.append(el('span', `st-lamp ${lampCls}`), el('span', null, txt));
      return h;
    };

    if (!friendsState.friends.length) {
      const emp = el('div', 'fr-empty-box');
      emp.append(
        el('div', 'fr-empty-t', '还没有添加校园好友'),
        el('div', 'fr-empty-s', '加好友后可实时看到 TA 在哪栋楼或社团，并一键传送去找 TA！'),
      );
      const btnFind = el('button', 'fr-act-btn primary', '🔍 发现校园在线同学');
      btnFind.type = 'button';
      btnFind.onclick = () => { friendsSubTab = 'add'; renderFriendsBladeBody(true); };
      emp.appendChild(btnFind);
      bladeFriendsBodyEl.appendChild(emp);
    } else {
      if (onlineList.length) {
        bladeFriendsBodyEl.appendChild(mkSecHdr('on', `本人在线 (${onlineList.length})`));
        for (const f of onlineList) {
          bladeFriendsBodyEl.appendChild(renderFriendCardRow(f, {
            compact: true,
            onOpenUser: (uid) => showUserProfile(uid, { returnToFriends: true }),
          }));
        }
      }
      if (aiList.length) {
        bladeFriendsBodyEl.appendChild(mkSecHdr('ai', `AI 托管中 (${aiList.length})`));
        for (const f of aiList) {
          bladeFriendsBodyEl.appendChild(renderFriendCardRow(f, {
            compact: true,
            onOpenUser: (uid) => showUserProfile(uid, { returnToFriends: true }),
          }));
        }
      }
      if (offlineList.length) {
        bladeFriendsBodyEl.appendChild(mkSecHdr('off', `离线好友 (${offlineList.length})`));
        for (const f of offlineList) {
          bladeFriendsBodyEl.appendChild(renderFriendCardRow(f, {
            compact: true,
            onOpenUser: (uid) => showUserProfile(uid, { returnToFriends: true }),
          }));
        }
      }
    }

    if (friendsState.outgoing.length > 0) {
      const outSec = el('div', 'fr-float-sec');
      outSec.appendChild(el('div', 'fr-sec-lbl', `⏳ 已发出的申请 (${friendsState.outgoing.length})`));
      for (const req of friendsState.outgoing) {
        const row = el('div', 'fr-row compact');
        const outLeft = el('div', 'fr-row-left is-clickable');
        outLeft.title = `查看 ${req.user.name} 主页`;
        outLeft.onclick = () => showUserProfile(req.user.id, { returnToFriends: true });
        outLeft.append(
          makeMiniAvatarEl(req.user, 28),
          el('span', 'fr-out-name', `${req.user.name} · 等待确认`),
        );
        row.appendChild(outLeft);
        const bRev = el('button', 'fr-act-btn', '撤回');
        bRev.type = 'button';
        bRev.onclick = async () => {
          bRev.disabled = true;
          try {
            await api(`/api/friends/${req.user.id}`, undefined, 'DELETE');
            await refreshFriendsState();
            renderFriendsBladeBody();
          } catch (e) { showBanner(e.message || '撤回失败'); bRev.disabled = false; }
        };
        row.appendChild(bRev);
        outSec.appendChild(row);
      }
      bladeFriendsBodyEl.appendChild(outSec);
    }
  }

  if (bladeFriendsTabsEl) {
    bladeFriendsTabsEl.querySelectorAll('.blade-subtab[data-ftab]').forEach((btn) => {
      btn.onclick = () => {
        friendsSubTab = btn.dataset.ftab === 'add' ? 'add' : 'list';
        renderFriendsBladeBody(true);
      };
    });
  }
  if (bladeFriendsRefreshBtn) {
    bladeFriendsRefreshBtn.onclick = async () => {
      bladeFriendsRefreshBtn.disabled = true;
      await refreshFriendsState();
      if (friendsSubTab === 'add') await runFriendsBladeSearch(friendsSearchQuery);
      else renderFriendsBladeBody();
      bladeFriendsRefreshBtn.disabled = false;
    };
  }

  async function openFriendsPanel(opts = {}) {
    trackFeature('ui_friends');
    if (opts && (opts.tab === 'add' || opts.subtab === 'add')) friendsSubTab = 'add';
    else if (opts && (opts.tab === 'list' || opts.subtab === 'list')) friendsSubTab = 'list';
    openBlade('friends', { skipRefresh: true });
    renderFriendsBladeBody(true);
    if (!isGuestMode()) {
      await refreshFriendsState();
      if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      clearInterval(friendsPanelTimer);
      friendsPanelTimer = setInterval(async () => {
        if (!isBladeOpen('friends') || isGuestMode()) return;
        await refreshFriendsState();
        if (isBladeOpen('friends') && friendsSubTab === 'list') renderFriendsBladeBody(false);
      }, 15000);
    }
  }

  bladeRefreshHooks.friends = (opts) => { openFriendsPanel(opts); };

  function toggleFriendsPanel() {
    if (isFriendsPanelOpen()) closeFriendsPanel();
    else openFriendsPanel();
  }

  // ---- 右侧抽页 ①：个人档案 / 查看他人主页（竖条抽页，桌面可与好友/聊天/设置并排！） ----
  let profileBladeMode = 'self-view'; // 'self-view' | 'self-edit' | 'other'

  function resetProfileBladeHeader(title, sub, extraToolBtn = null) {
    if (bladeProfileTitleEl) bladeProfileTitleEl.textContent = title;
    if (bladeProfileSubEl) bladeProfileSubEl.textContent = sub || '';
    if (bladeProfileToolsEl) {
      bladeProfileToolsEl.textContent = '';
      if (extraToolBtn) bladeProfileToolsEl.appendChild(extraToolBtn);
      const bx = el('button', 'blade-x', '×');
      bx.type = 'button';
      bx.setAttribute('aria-label', '关闭个人主页');
      bx.onclick = (e) => { e.stopPropagation(); closeBlade('profile'); };
      bladeProfileToolsEl.appendChild(bx);
    }
  }

  async function showUserProfile(userId, opts = {}) {
    if (isGuestMode()) {
      requireAuth('请先登录后查看同学个人主页', () => showUserProfile(userId, opts));
      return;
    }
    if (Number(userId) === Number(me?.id)) {
      return showProfile({ tab: 'info' });
    }
    profileBladeMode = 'other';
    runProfileBladeCleanups();
    openBlade('profile', { skipRefresh: true });

    resetProfileBladeHeader('同学主页', 'LOADING', null);
    if (bladeProfileBodyEl) {
      bladeProfileBodyEl.textContent = '';
      bladeProfileBodyEl.appendChild(el('div', 'pf-muted-note', '正在加载同学档案与实时位置…'));
    }
    if (bladeProfileFootEl) { bladeProfileFootEl.hidden = true; bladeProfileFootEl.textContent = ''; }

    try {
      const res = await api(`/api/users/${Number(userId)}/profile`);
      const p = res?.profile;
      if (!p) throw new Error('找不到这位同学');
      if (!isBladeOpen('profile')) return;

      let extraBtn = null;
      if (opts.returnToFriends && isSinglePageBladeMode()) {
        extraBtn = el('button', 'blade-mini-txt', '← 好友');
        extraBtn.type = 'button';
        extraBtn.onclick = () => openFriendsPanel({ subtab: 'list' });
      }
      resetProfileBladeHeader(p.name, 'STUDENT CARD', extraBtn);

      const body = bladeProfileBodyEl;
      body.textContent = '';

      const hero = el('div', 'pf-other-hero');
      hero.appendChild(makeMiniAvatarEl(p, 52));
      const hInfo = el('div', 'pf-other-hinfo');
      const hTop = el('div', 'pf-other-htop');
      hTop.appendChild(el('span', 'pf-other-name', p.name));
      const isVer = p.v === 'student' || p.v === 'alumni';
      hTop.appendChild(el('span', `fr-vpill ${isVer ? p.v : 'none'}`, VTXT[p.v] || '未认证'));
      const gidBtn = el('button', 'pf-gid-copy-btn', `NO. ${p.gid || '--------'}`);
      gidBtn.type = 'button';
      gidBtn.title = '点击复制 8 位校园 ID';
      gidBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(p.gid || ''); } catch {}
        showBanner(`已复制 ID：${p.gid || ''}`);
      };
      hTop.appendChild(gidBtn);
      hInfo.appendChild(hTop);

      hInfo.appendChild(makePresenceLocLine(p.presence, { prefixSelf: true }));
      if (p.signature) {
        hInfo.appendChild(el('div', 'pf-other-sig', `“${p.signature}”`));
      }
      hero.appendChild(hInfo);
      body.appendChild(hero);

      const grid = el('div', 'pf-attr-grid');
      const mkAttr = (k, v, emptyTxt = '未填写') => {
        const item = el('div', 'pf-attr-tile');
        item.append(
          el('span', 'pf-attr-k', k),
          el('span', `pf-attr-v${v ? '' : ' is-empty'}`, v || emptyTxt),
        );
        return item;
      };
      grid.append(
        mkAttr('学院', p.college),
        mkAttr('届别', p.gradYear),
        mkAttr('真实姓名', p.realName),
        mkAttr('性别', GENDER_LABELS[p.gender || ''] || '保密', '保密'),
      );
      body.appendChild(grid);

      const bioCard = el('div', 'pf-sec-card');
      const bioHead = el('div', 'pf-sec-head');
      bioHead.appendChild(el('span', 'pf-sec-title', '个人简介'));
      bioCard.append(
        bioHead,
        el('div', `pf-bio-read${p.bio ? '' : ' is-empty'}`, p.bio || '这位同学很低调，还没有写个人简介～'),
      );
      body.appendChild(bioCard);

      const clubCard = el('div', 'pf-sec-card');
      const clubHead = el('div', 'pf-sec-head');
      clubHead.appendChild(el('span', 'pf-sec-title', `已加入社团 (${(p.clubs || []).length})`));
      clubCard.appendChild(clubHead);
      if (p.clubs && p.clubs.length) {
        const cRow = el('div', 'pf-club-chips');
        for (const cl of p.clubs) {
          const chip = el('button', 'pf-club-chip', `${cl.icon || '🏛️'} ${cl.name}${cl.role === 'owner' ? ' · 社长' : ''}`);
          chip.type = 'button';
          chip.onclick = () => openClubFromProfile(cl);
          cRow.appendChild(chip);
        }
        clubCard.appendChild(cRow);
      } else {
        clubCard.appendChild(el('div', 'pf-muted-note', '暂未加入社团'));
      }
      body.appendChild(clubCard);

      // 底部固定互动条（精简纯文字：在线私聊、仅好友可去找TA、一键加好友无招呼输入框、举报违规ID/资料）
      if (bladeProfileFootEl) {
        bladeProfileFootEl.textContent = '';
        bladeProfileFootEl.hidden = false;
        const footInner = el('div', 'blade-other-foot');
        const isOther = !!(p.id && (!me || p.id !== me.id));
        const isFriend = p.relation === 'friend';
        const pState = getPresenceState(p.presence);
        if (isOther && p.name && pState === 'online') {
          const btnPm = el('button', 'fr-act-btn', '私聊');
          btnPm.type = 'button';
          btnPm.title = `向 ${p.name} 发送私聊（/${p.name}）`;
          btnPm.onclick = () => openPrivateChatPrompt(p.name);
          footInner.appendChild(btnPm);
        }
        if (isFriend && pState === 'online') {
          const btnGo = el('button', 'fr-act-btn primary', '去找TA');
          btnGo.type = 'button';
          btnGo.onclick = () => gotoFriendLocation(p);
          footInner.appendChild(btnGo);
        } else if (isFriend && pState === 'ai') {
          const btnAi = el('button', 'fr-act-btn ai-btn', '找AI');
          btnAi.type = 'button';
          btnAi.title = `前往 ${p.name} 的 AI 分身托管地（${p.presence?.location || '虚拟社区'}）`;
          btnAi.onclick = () => gotoFriendLocation(p);
          footInner.appendChild(btnAi);
        }
        if (isFriend) {
          const btnDel = el('button', 'fr-act-btn danger', '解除好友');
          btnDel.type = 'button';
          btnDel.onclick = async () => {
            if (!window.confirm(tr(`确定解除与「${p.name}」的好友关系吗？`))) return;
            btnDel.disabled = true;
            try {
              await api(`/api/friends/${p.id}`, undefined, 'DELETE');
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showBanner(`已解除与「${p.name}」的好友关系`);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '操作失败'); btnDel.disabled = false; }
          };
          footInner.appendChild(btnDel);
        } else if (p.relation === 'incoming') {
          const btnAcc = el('button', 'fr-act-btn primary', '同意申请');
          btnAcc.type = 'button';
          btnAcc.onclick = async () => {
            btnAcc.disabled = true;
            try {
              await api('/api/friends/respond', { requestId: p.requestId, action: 'accept' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showBanner(`已和「${p.name}」成为好友！`);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '操作失败'); btnAcc.disabled = false; }
          };
          const btnRej = el('button', 'fr-act-btn', '拒绝');
          btnRej.type = 'button';
          btnRej.onclick = async () => {
            btnRej.disabled = true;
            try {
              await api('/api/friends/respond', { requestId: p.requestId, action: 'reject' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '操作失败'); btnRej.disabled = false; }
          };
          footInner.append(btnAcc, btnRej);
        } else if (p.relation === 'outgoing') {
          const btnCancel = el('button', 'fr-act-btn', '撤回申请');
          btnCancel.type = 'button';
          btnCancel.onclick = async () => {
            btnCancel.disabled = true;
            try {
              await api(`/api/friends/${p.id}`, undefined, 'DELETE');
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showBanner('已撤回好友申请');
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '撤回失败'); btnCancel.disabled = false; }
          };
          footInner.appendChild(btnCancel);
        } else if (p.relation === 'none') {
          const btnAdd = el('button', 'fr-act-btn primary', '加好友');
          btnAdd.type = 'button';
          btnAdd.onclick = async () => {
            btnAdd.disabled = true;
            try {
              const r = await api('/api/friends/request', { targetUserId: p.id, note: '' });
              await refreshFriendsState();
              if (isBladeOpen('friends')) renderFriendsBladeBody(false);
              showBanner(r.autoAccepted ? `已和「${p.name}」互加为好友！` : `已向「${p.name}」发送好友申请`);
              showUserProfile(p.id, opts);
            } catch (e) { showBanner(e.message || '发送失败'); btnAdd.disabled = false; }
          };
          footInner.appendChild(btnAdd);
        }
        if (isOther) {
          const btnReportUser = el('button', 'fr-act-btn warn', '举报违规ID/资料');
          btnReportUser.type = 'button';
          btnReportUser.title = `举报「${p.name || '该玩家'}」的违规 ID 或个人资料`;
          btnReportUser.onclick = () => {
            openViolationReportModal({ category: 'bad_id', targetName: p.name });
          };
          footInner.appendChild(btnReportUser);
        }
        bladeProfileFootEl.appendChild(footInner);
      }
    } catch (e) {
      showBanner(e.message || '加载同学主页失败');
      closeBlade('profile');
    }
  }

  function renderProfileBladeSelf(editMode = false, opts = {}) {
    if (!bladeProfileBodyEl) return;
    profileBladeMode = editMode ? 'self-edit' : 'self-view';
    runProfileBladeCleanups();
    const u = me || {};

    if (editMode) {
      const btnBack = el('button', 'blade-mini-txt', '← 返回');
      btnBack.type = 'button';
      btnBack.onclick = () => renderProfileBladeSelf(false);
      resetProfileBladeHeader('编辑档案', 'EDIT PROFILE', btnBack);

      bladeProfileBodyEl.textContent = '';
      const form = el('div', 'pf-edit-grid blade-edit-grid');

      const fName = el('div', 'pf-ef span-2');
      fName.appendChild(el('label', null, 'ID（昵称 · 改名需人工审核）'));
      const inpName = el('input', 'pf-inp');
      inpName.type = 'text'; inpName.maxLength = 12; inpName.value = u.name || '';
      inpName.placeholder = '2～12 个字，校园内展示的昵称（中文/字母/数字/下划线）';
      inpName.setAttribute('data-field', 'profile-name');
      stopFieldKeyLeak(inpName);
      fName.appendChild(inpName);
      fName.appendChild(el('div', 'pf-name-hint', '修改 ID（昵称）需经管理员审核，通过后立即全校生效；其他档案项保存即生效。'));
      if (u.pendingNameRequest && u.pendingNameRequest.newName) {
        const pBox = el('div', 'pf-name-pending-box');
        pBox.appendChild(el('span', null, `⏳ 改名审核中：${u.name} → ${u.pendingNameRequest.newName}`));
        const btnCancelReq = el('button', 'pf-name-cancel-btn', '撤回申请');
        btnCancelReq.type = 'button';
        btnCancelReq.onclick = async () => {
          btnCancelReq.disabled = true;
          try {
            const cr = await api('/api/profile/name-request/cancel', {});
            if (cr?.user) me = { ...me, ...cr.user };
            showBanner('已撤回改名申请');
            renderProfileBladeSelf(true);
          } catch (e) {
            showBanner(e.message || '撤回失败');
            btnCancelReq.disabled = false;
          }
        };
        pBox.appendChild(btnCancelReq);
        fName.appendChild(pBox);
      } else if (u.lastNameReview && u.lastNameReview.status === 'rejected') {
        const rBox = el('div', 'pf-name-reject-box');
        rBox.textContent = `❌ 上次改名「${u.lastNameReview.newName}」未通过审核${u.lastNameReview.reviewNote ? `：${u.lastNameReview.reviewNote}` : ''}`;
        fName.appendChild(rBox);
      }

      const fCol = el('div', 'pf-ef span-2');
      fCol.appendChild(el('label', null, '学院'));
      const inpCol = el('input', 'pf-inp');
      inpCol.type = 'text'; inpCol.maxLength = 36; inpCol.value = u.college || '';
      inpCol.placeholder = '选择或输入学院';
      inpCol.setAttribute('list', 'pf-buaa-colleges-dl');
      stopFieldKeyLeak(inpCol);
      const dlCol = el('datalist'); dlCol.id = 'pf-buaa-colleges-dl';
      for (const cn of BUAA_COLLEGES) { const o = el('option'); o.value = cn; dlCol.appendChild(o); }
      fCol.append(inpCol, dlCol);

      const fYear = el('div', 'pf-ef');
      fYear.appendChild(el('label', null, '届别'));
      const inpYear = el('input', 'pf-inp');
      inpYear.type = 'text'; inpYear.maxLength = 16; inpYear.value = u.gradYear || '';
      inpYear.placeholder = '如 2024级';
      inpYear.setAttribute('list', 'pf-grad-years-dl');
      stopFieldKeyLeak(inpYear);
      const dlYr = el('datalist'); dlYr.id = 'pf-grad-years-dl';
      for (const yr of GRAD_YEAR_PRESETS) { const o = el('option'); o.value = yr; dlYr.appendChild(o); }
      fYear.append(inpYear, dlYr);

      const fGender = el('div', 'pf-ef');
      fGender.appendChild(el('label', null, '性别'));
      const selGender = el('select', 'pf-inp');
      for (const g of GENDER_OPTIONS) {
        const o = el('option', null, g.label);
        o.value = g.id;
        if ((u.gender || '') === g.id) o.selected = true;
        selGender.appendChild(o);
      }
      fGender.appendChild(selGender);

      const fReal = el('div', 'pf-ef span-2');
      fReal.appendChild(el('label', null, '真实姓名'));
      const inpReal = el('input', 'pf-inp');
      inpReal.type = 'text'; inpReal.maxLength = 20; inpReal.value = u.realName || '';
      inpReal.placeholder = '选填';
      stopFieldKeyLeak(inpReal);
      fReal.appendChild(inpReal);

      const fSig = el('div', 'pf-ef span-2');
      fSig.appendChild(el('label', null, '个性签名'));
      const inpSig = el('input', 'pf-inp');
      inpSig.type = 'text'; inpSig.maxLength = 48; inpSig.value = u.signature || '';
      inpSig.placeholder = '今天也在校园逛逛～';
      stopFieldKeyLeak(inpSig);
      fSig.appendChild(inpSig);

      const fBio = el('div', 'pf-ef span-2');
      fBio.appendChild(el('label', null, '个人简介'));
      const taBio = el('textarea', 'pf-inp pf-ta');
      taBio.rows = 3; taBio.maxLength = 160; taBio.value = u.bio || '';
      taBio.placeholder = '兴趣爱好、常去地点…';
      stopFieldKeyLeak(taBio);
      fBio.appendChild(taBio);

      form.append(fName, fCol, fYear, fGender, fReal, fSig, fBio);
      const msgEl = el('div', 'pf-save-msg');
      bladeProfileBodyEl.append(form, msgEl);

      if (opts && opts.focusField === 'name') {
        requestAnimationFrame(() => {
          inpName.focus();
          inpName.select();
        });
      }

      if (bladeProfileFootEl) {
        bladeProfileFootEl.textContent = '';
        bladeProfileFootEl.hidden = false;
        const row = el('div', 'blade-foot-acts');
        const btnCancel = el('button', 'fr-act-btn', '取消');
        btnCancel.type = 'button';
        btnCancel.onclick = () => renderProfileBladeSelf(false);
        const btnSave = el('button', 'fr-act-btn primary pf-save-btn', '💾 保存资料');
        btnSave.type = 'button';
        btnSave.onclick = async () => {
          const curName = String(me?.name || u.name || '');
          const nextName = inpName.value.trim();
          if (!nextName) {
            msgEl.style.color = '#ff8b85';
            msgEl.textContent = tr('请输入 ID（昵称）');
            inpName.focus();
            return;
          }
          if (nextName !== curName && !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(nextName)) {
            msgEl.style.color = '#ff8b85';
            msgEl.textContent = tr('ID（昵称）需为 2～12 个字，只能用中文、字母、数字、下划线');
            inpName.focus();
            return;
          }
          btnSave.disabled = true;
          msgEl.textContent = tr('正在保存…');
          msgEl.style.color = '#98cde2';
          try {
            const prevName = me?.name || '';
            const r = await api('/api/profile', {
              name: nextName,
              realName: inpReal.value.trim(),
              gender: selGender.value,
              college: inpCol.value.trim(),
              gradYear: inpYear.value.trim(),
              signature: inpSig.value.trim(),
              bio: taBio.value.trim(),
            });
            if (r?.user) me = { ...me, ...r.user };
            const nameUpdated = !!(me?.name && me.name !== prevName);
            if (nameUpdated) {
              syncProfileBtnTip();
              nekketsuHub?.syncAuthState?.();
              refreshFriendsState();
              const setAccEl = settingsDropdown?.querySelector('.set-dd-acc-meta');
              if (setAccEl) setAccEl.textContent = `👤 登录账号：${me.account || me.name} · ID：${me.name}`;
            }
            if (r?.namePending) {
              showBanner(`⏳ 资料已保存，新 ID「${r.pendingName}」已提交审核，通过后自动生效`);
            } else {
              showBanner(nameUpdated ? '✅ 个人档案与 ID 已更新！' : '✅ 个人档案已更新！');
            }
            renderProfileBladeSelf(false);
          } catch (e) {
            msgEl.style.color = '#ff8b85';
            msgEl.textContent = e.message || tr('保存失败');
            btnSave.disabled = false;
          }
        };
        row.append(btnCancel, btnSave);
        bladeProfileFootEl.appendChild(row);
      }
      return;
    }

    // 展示态（学生卡 + 横向 3D 形象条 + 签名 + 2×2 档案格 + 简介 + 社团 + 账号/管理底栏）
    const btnEditTop = el('button', 'blade-mini-txt primary pf-edit-btn', '✏️ 编辑');
    btnEditTop.type = 'button';
    btnEditTop.onclick = () => renderProfileBladeSelf(true);
    resetProfileBladeHeader('个人主页', 'PROFILE', btnEditTop);

    const body = bladeProfileBodyEl;
    body.textContent = '';
    if (bladeProfileFootEl) { bladeProfileFootEl.hidden = true; bladeProfileFootEl.textContent = ''; }

    // 1) 北航电子学生卡
    const cardSlot = el('div', 'pf-card-slot');
    const box = el('div', 'cardbox');
    const card = el('div', 'cd');
    const hd = el('div', 'hd');
    const t1 = el('div', 'rt1');
    t1.append(el('span', null, VCN[u.v] || '学生'), el('span', null, VEN[u.v] || 'STUDENT'));
    hd.append(logoCanvas(), t1);

    const ph = el('div', 'ph');
    ph.appendChild(renderAvatarPresetCanvas(getSelectedAvatarPreset(), currentOutfit, 180, 240));
    ph.appendChild(el('span', 'ph-hint', '编辑服装'));
    ph.style.cursor = 'pointer';
    ph.title = '点击编辑角色着装与证件照';
    ph.onclick = () => showOutfit();

    const nm = el('div', 'nm');
    const nmTxt = el('span', 'nm-txt', u.name);
    nmTxt.style.cursor = 'pointer';
    nmTxt.title = '点击修改 ID（昵称）与个人资料';
    nmTxt.onclick = () => renderProfileBladeSelf(true, { focusField: 'name' });
    const isVerified = u.v === 'student' || u.v === 'alumni';
    const vBadge = el(
      'button',
      isVerified ? 'nm-vbadge verified' : 'nm-vbadge unverified',
      isVerified ? '已认证' : '未认证'
    );
    vBadge.type = 'button';
    vBadge.title = isVerified ? '已认证 · 点击查看/管理认证' : '未认证 · 点击认证北航校园身份';
    vBadge.onclick = (e) => {
      e.stopPropagation();
      showVerif();
    };
    nm.append(nmTxt, vBadge);

    const idd = el('div', 'id', u.gid || '00000000');
    const cp = el('button', 'cp');
    cp.type = 'button';
    cp.title = '复制 8 位校园 ID';
    cp.appendChild(copyIcon(false));
    cp.onclick = async () => {
      try { await navigator.clipboard.writeText(u.gid || ''); } catch {}
      cp.textContent = '';
      cp.appendChild(copyIcon(true));
      showBanner(`已复制 ID：${u.gid || ''}`);
      setTimeout(() => { cp.textContent = ''; cp.appendChild(copyIcon(false)); }, 1400);
    };
    idd.appendChild(cp);

    const st = el('div', 'st');
    st.append(el('b', null, VTXT[u.v] || '未认证'), el('i', null, VEN2[u.v] || 'UNVERIFIED'));
    const cardMeta = el('div', 'cd-submeta');
    const subTxt = [u.college, u.gradYear].filter(Boolean).join(' · ');
    cardMeta.textContent = subTxt || (u.signature ? `“${u.signature}”` : 'hibuaa · 学院路');
    card.append(hd, ph, nm, idd, cardMeta, st, barcodeEl(u.gid || u.name), el('div', 'vt', u.role === 'admin' ? '管理员 · CAMPUS CARD' : 'CAMPUS CARD'));
    box.appendChild(card);
    cardSlot.appendChild(box);
    body.appendChild(cardSlot);

    if (u.pendingNameRequest && u.pendingNameRequest.newName) {
      const pBar = el('div', 'pf-name-pending-box blade-name-status');
      pBar.appendChild(el('span', null, `⏳ 改名审核中：新 ID「${u.pendingNameRequest.newName}」等待管理员审核`));
      const btnC = el('button', 'pf-name-cancel-btn', '撤回');
      btnC.type = 'button';
      btnC.onclick = async () => {
        btnC.disabled = true;
        try {
          const cr = await api('/api/profile/name-request/cancel', {});
          if (cr?.user) me = { ...me, ...cr.user };
          showBanner('已撤回改名申请');
          renderProfileBladeSelf(false);
        } catch (e) {
          showBanner(e.message || '撤回失败');
          btnC.disabled = false;
        }
      };
      pBar.appendChild(btnC);
      body.appendChild(pBar);
    } else if (
      u.lastNameReview &&
      u.lastNameReview.status === 'rejected' &&
      (!u.lastNameReview.reviewedAt || Date.now() - u.lastNameReview.reviewedAt < 7 * 86400 * 1000)
    ) {
      const rBar = el('div', 'pf-name-reject-box blade-name-status');
      rBar.textContent = `❌ 改名「${u.lastNameReview.newName}」未通过审核${u.lastNameReview.reviewNote ? `：${u.lastNameReview.reviewNote}` : ''}`;
      body.appendChild(rBar);
    }

    // 2) 个性签名条
    const quoteCard = el('div', 'pf-quote-card blade-quote');
    const quoteWrap = el('div', 'pf-quote-main');
    quoteWrap.appendChild(el('div', 'pf-quote-lbl', '个性签名'));
    quoteWrap.appendChild(el(
      'div',
      `pf-quote-txt${u.signature ? '' : ' is-empty'}`,
      u.signature ? `“${u.signature}”` : '还没有写个性签名，点右上「编辑」补充～'
    ));
    quoteCard.appendChild(quoteWrap);
    body.appendChild(quoteCard);

    // 4) 2×2 档案属性格
    const attrGrid = el('div', 'pf-attr-grid');
    const mkAttr = (k, v, emptyTxt = '未填写') => {
      const t = el('div', 'pf-attr-tile');
      t.append(el('span', 'pf-attr-k', k), el('span', `pf-attr-v${v ? '' : ' is-empty'}`, v || emptyTxt));
      return t;
    };
    attrGrid.append(
      mkAttr('学院', u.college),
      mkAttr('届别', u.gradYear),
      mkAttr('真实姓名', u.realName),
      mkAttr('性别', GENDER_LABELS[u.gender || ''] || '保密', '保密'),
    );
    body.appendChild(attrGrid);

    // 5) 个人简介卡
    const bioCard = el('div', 'pf-sec-card');
    const bioHead = el('div', 'pf-sec-head');
    bioHead.appendChild(el('span', 'pf-sec-title', '个人简介'));
    bioCard.append(
      bioHead,
      el('div', `pf-bio-read${u.bio ? '' : ' is-empty'}`, u.bio || '暂未填写个人简介，可写写专业、兴趣或常去的校园角落。'),
    );
    body.appendChild(bioCard);

    // 6) 已加入社团卡（直接点社团名跳转，不额外堆虚拟社区按钮）
    const clubCard = el('div', 'pf-sec-card');
    const clubHead = el('div', 'pf-sec-head');
    clubHead.appendChild(el('span', 'pf-sec-title', `已加入社团 (${(u.clubs || []).length})`));
    clubCard.appendChild(clubHead);
    if (u.clubs && u.clubs.length) {
      const cRow = el('div', 'pf-club-chips');
      for (const cl of u.clubs) {
        const chip = el('button', 'pf-club-chip', `${cl.icon || '🏛️'} ${cl.name}${cl.role === 'owner' ? ' · 社长' : ''}`);
        chip.type = 'button';
        chip.onclick = () => openClubFromProfile(cl);
        cRow.appendChild(chip);
      }
      clubCard.appendChild(cRow);
    } else {
      clubCard.appendChild(el('div', 'pf-muted-note', '暂未加入社团，去虚拟社区逛逛吧～'));
    }
    body.appendChild(clubCard);

    // 7) 底部私密账号信息 + 老账号重置 / 管理员入口
    const foot = el('div', 'pf-info-foot');
    const accMeta = el('div', 'pf-acc-line');
    accMeta.appendChild(el('span', 'pf-acc-tag', `登录账号：${u.account || u.name || '游客'}`));
    if (u.canLegacyReset) {
      const btnReset = el('button', 'pf-acc-link', '重置账号与 ID（剩 1 次）');
      btnReset.type = 'button';
      btnReset.onclick = () => showLegacyAccountResetModal();
      accMeta.appendChild(btnReset);
    }
    foot.appendChild(accMeta);
    body.appendChild(foot);
  }

  async function showProfile(opts = {}) {
    trackFeature('ui_profile');
    if (!hasServerSession && apiAvailable) {
      return showLogin();
    }
    if (opts?.tab === 'friends' || opts?.tab === 'add') {
      return openFriendsPanel({ subtab: opts.tab === 'add' ? 'add' : 'list' });
    }
    if (modalOpen) closeModal();
    openBlade('profile', { skipRefresh: true });
    renderProfileBladeSelf(false);
    if (hasServerSession && apiAvailable) {
      try {
        const [meRes] = await Promise.all([api('/api/me'), refreshFriendsState()]);
        if (meRes.user) {
          me = { ...meRes.user };
          syncProfileBtnTip();
          syncFriendBadges();
          if (isBladeOpen('profile') && profileBladeMode === 'self-view') {
            renderProfileBladeSelf(false);
          }
        } else {
          hasServerSession = false;
          me = { ...GUEST_ME, avatar: savedAvatarPng };
          syncProfileBtnTip();
          closeBlade('profile');
          return showLogin();
        }
      } catch {}
    }
  }

  bladeRefreshHooks.profile = (opts) => { showProfile(opts); };

  const backToProfileBtn = () => {
    const b = el('button', null, '返回学生卡');
    b.type = 'button';
    b.onclick = () => showProfile();
    return b;
  };

  // ---- 角色着装面板（14 套纯净样式格 + 顶栏三部位标签切换 + 三行 30 色和谐色板，无自由色板，正对前方原地走路预览） ----
  function showOutfit() {
    if (isGuestMode()) {
      requireAuth('未注册游客无法保存角色着装，请先注册或登录');
      return;
    }
    openModal((c) => {
      c.classList.add('wide');
      c.appendChild(headerEl('角色着装'));
      let draft = buildCampusOutfit(currentOutfit.hdCharId || 0, {
        customHairColor: currentOutfit.customHairColor || '',
        customShirtColor: currentOutfit.customShirtColor || '',
        customPantsColor: currentOutfit.customPantsColor || '',
      });
      let selectedId = matchOutfitPresetId(draft) || OUTFIT_PRESETS[0].id;
      let activeColorPart = 'hair'; // 'hair' | 'shirt' | 'pants'
      let saved = false;

      onModalCleanup(() => {
        if (!saved) player.setOutfit(currentOutfit);
      });

      const layout = el('div', 'pf-outfit-layout');
      const stageCol = el('div', 'pf-outfit-stage');
      const stageView = el('div', 'pf-outfit-3d');
      const resetColBtn = el('button', 'pf-reset-colors-btn', '还原默认色');
      resetColBtn.type = 'button';
      stageCol.append(stageView, resetColBtn);

      const gridWrap = el('div', 'pf-outfit-grid-wrap');
      const grid = el('div', 'pf-preset-grid');
      const presetBtns = [];
      const cardThumbs = new Map();
      let pvHandle = null;

      const redrawCardThumb = (presetId, cfgObj) => {
        const thumb = cardThumbs.get(presetId);
        if (!thumb) return;
        const tg = thumb.getContext('2d');
        tg.imageSmoothingEnabled = false;
        tg.clearRect(0, 0, CW, CH);
        const sh = encodeOutfitToSkinCanvas(cfgObj);
        tg.drawImage(sh, 0, 0, CW, CH, 0, 0, CW, CH);
      };

      const colorParts = [
        { key: 'hair',  field: 'customHairColor',  label: '头发' },
        { key: 'shirt', field: 'customShirtColor', label: '上衣' },
        { key: 'pants', field: 'customPantsColor', label: '下装' },
      ];
      const tabEls = {};
      const swBtns = [];

      const getActivePartColors = () => {
        const defs = getCampusOutfitDefaultColors(draft.hdCharId);
        return {
          hair:  (draft.customHairColor || defs.hairColor || '#1f1d20').toLowerCase(),
          shirt: (draft.customShirtColor || defs.shirtColor || '#2d68c4').toLowerCase(),
          pants: (draft.customPantsColor || defs.pantsColor || '#2b3a54').toLowerCase(),
        };
      };

      const syncColorControls = () => {
        const vals = getActivePartColors();
        for (const sp of colorParts) {
          const t = tabEls[sp.key];
          if (!t) continue;
          t.btn.classList.toggle('on', activeColorPart === sp.key);
          t.dot.style.background = vals[sp.key];
        }
        const curHex = vals[activeColorPart];
        swBtns.forEach((sw) => sw.classList.toggle('on', sw.dataset.hex === curHex));
        resetColBtn.disabled = !draft.customHairColor && !draft.customShirtColor && !draft.customPantsColor;
      };

      const applyDraftLive = () => {
        player.setOutfit(draft);
        if (pvHandle) pvHandle.setOutfit(draft);
        redrawCardThumb(selectedId, draft);
        syncColorControls();
      };

      for (const preset of OUTFIT_PRESETS) {
        const isSel = preset.id === selectedId;
        const b = el('button', isSel ? 'pf-preset-card on' : 'pf-preset-card');
        b.type = 'button';
        b.dataset.presetId = preset.id;
        b.dataset.hdCharId = String(preset.hdCharId);
        const thumb = mkCanvas(CW, CH);
        cardThumbs.set(preset.id, thumb);
        redrawCardThumb(preset.id, isSel ? draft : preset.cfg);
        b.append(thumb);
        b.onclick = () => {
          const prevPreset = OUTFIT_PRESETS.find((x) => x.id === selectedId);
          if (prevPreset && prevPreset.id !== preset.id) redrawCardThumb(prevPreset.id, prevPreset.cfg);
          selectedId = preset.id;
          draft = buildCampusOutfit(preset.hdCharId, {});
          presetBtns.forEach(x => x.classList.toggle('on', x.dataset.presetId === selectedId));
          applyDraftLive();
        };
        presetBtns.push(b);
        grid.appendChild(b);
      }

      // 顶部三部位标签（头发 / 上衣 / 下装）+ 下方统一三行 30 色板（无自由取色器）
      const colorPanel = el('div', 'pf-color-panel');
      const tabBar = el('div', 'pf-color-tabs');
      for (const sp of colorParts) {
        const btn = el('button', 'pf-color-tab');
        btn.type = 'button';
        btn.dataset.part = sp.key;
        const dot = el('span', 'pf-tab-dot');
        btn.append(dot, document.createTextNode(sp.label));
        btn.onclick = () => {
          activeColorPart = sp.key;
          syncColorControls();
        };
        tabEls[sp.key] = { btn, dot };
        tabBar.appendChild(btn);
      }

      const swatchGrid = el('div', 'pf-swatch-grid');
      for (const hex of CAMPUS_COLOR_PALETTE) {
        const sw = el('button', 'pf-swatch');
        sw.type = 'button';
        sw.dataset.hex = hex.toLowerCase();
        sw.style.background = hex;
        sw.setAttribute('aria-label', hex);
        sw.onclick = () => {
          const partMeta = colorParts.find((x) => x.key === activeColorPart) || colorParts[0];
          draft = buildCampusOutfit(draft.hdCharId, {
            customHairColor: draft.customHairColor,
            customShirtColor: draft.customShirtColor,
            customPantsColor: draft.customPantsColor,
            [partMeta.field]: hex,
          });
          applyDraftLive();
        };
        swBtns.push(sw);
        swatchGrid.appendChild(sw);
      }

      colorPanel.append(tabBar, swatchGrid);

      resetColBtn.onclick = () => {
        draft = buildCampusOutfit(draft.hdCharId, {});
        applyDraftLive();
      };
      syncColorControls();

      gridWrap.append(grid, colorPanel);
      layout.append(stageCol, gridWrap);
      c.appendChild(layout);

      const msg = el('div', 'msg');
      const saveBtn = el('button', 'primary', '保存着装');
      saveBtn.type = 'button';
      saveBtn.onclick = async () => {
        saveBtn.disabled = true;
        try {
          await saveAndSyncOutfit(draft);
          saved = true;
          showProfile();
        } catch (e) {
          msg.style.color = '#ff8b85';
          msg.textContent = e.message;
          saveBtn.disabled = false;
        }
      };
      const avatarBgBtn = el('button', null, '证件照底色');
      avatarBgBtn.type = 'button';
      avatarBgBtn.onclick = () => showAvatar();
      const actions = el('div', 'pf-actions');
      actions.append(saveBtn, avatarBgBtn, backToProfileBtn());
      c.append(actions, msg);

      requestAnimationFrame(() => {
        if (document.body.contains(stageView)) {
          // 与学生卡一致：正对前方原地走路，不 360° 旋转
          pvHandle = mount3DHumanPreview(stageView, draft, { startYaw: 0, rotSpeed: 0, walkSpeed: 5.0, walkAmp: 0.42 });
        }
      });
    }, 'profile');
  }

  // ---- 学生卡证件照底色选择面板 ----
  function showAvatar() {
    if (isGuestMode()) {
      requireAuth('未注册游客无法保存证件照底色，请先注册或登录');
      return;
    }
    openModal((c) => {
      c.classList.add('wide');
      c.appendChild(headerEl('学生卡证件照底色'));

      let draftId = getSelectedAvatarPreset().id;
      const grid = el('div', 'pf-avatar-grid');
      const btns = [];
      for (const preset of AVATAR_PRESETS) {
        const b = el('button', preset.id === draftId ? 'pf-avatar-card on' : 'pf-avatar-card');
        b.type = 'button';
        b.dataset.avatarId = preset.id;
        const thumb = renderAvatarPresetCanvas(preset, currentOutfit, 120, 160);
        b.append(thumb, el('span', null, preset.name));
        b.onclick = () => {
          draftId = preset.id;
          btns.forEach(x => x.classList.toggle('on', x.dataset.avatarId === draftId));
        };
        btns.push(b);
        grid.appendChild(b);
      }
      c.appendChild(grid);

      const msg = el('div', 'msg');
      const go = el('button', 'primary', '保存证件照');
      go.type = 'button';
      go.onclick = async () => {
        go.disabled = true;
        const chosen = AVATAR_PRESETS.find(p => p.id === draftId) || AVATAR_PRESETS[0];
        const png = avatarPresetToPng(chosen, currentOutfit);
        saveAvatarLocal(chosen.id, png);
        if (hasServerSession) {
          try {
            me = { ...(await api('/api/avatar', { avatar: png })).user };
            showProfile();
          } catch (e) {
            msg.textContent = e.message;
            go.disabled = false;
          }
        } else {
          me.avatar = png;
          showProfile();
        }
      };
      const actions = el('div', 'pf-actions');
      actions.append(go, backToProfileBtn());
      c.append(actions, msg);
    }, 'profile');
  }

  // ---- 管理员审核 ----
  async function showAdmin() {
    let list = [];
    if (hasServerSession) {
      try { list = (await api('/api/admin/verifs')).list || []; } catch (e) { return showBanner(e.message); }
    }
    openModal((c) => {
      c.classList.add('wide');
      c.appendChild(headerEl(`审核认证（${list.length}）`));
      if (!list.length) c.appendChild(el('div', 'meta', '没有待审核的申请。'));
      for (const v of list) {
        const d = el('div', 'post');
        d.appendChild(el('div', 't', `${v.name}  ID ${v.gid}`));
        const im = new Image();
        im.src = v.img;
        im.style.cssText = 'max-width:100%;max-height:240px;display:block;margin:6px 0;border:1px solid #888';
        d.appendChild(im);
        for (const [label, res] of [['在校生', 'student'], ['校友', 'alumni'], ['驳回', 'reject']]) {
          const b = el('button', res === 'reject' ? null : 'primary', label);
          b.onclick = async () => {
            try { await api('/api/admin/verify', { name: v.name, result: res }); showAdmin(); } catch (e) { showBanner(e.message); }
          };
          d.appendChild(b);
        }
        c.appendChild(d);
      }
      c.appendChild(backToProfileBtn());
    });
  }

  // ---- AI 助手「肖肖学姐」本地 API 配置存储与通用 OpenAI 兼容调用引擎 ----
  const LOCAL_AI_CFG_KEY = 'campus3d_ai_api_cfg_v1';
  const AI_API_PRESETS = [
    { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
    { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { name: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    { name: '智谱GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  ];
  let aiApiCfg = {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
  };
  const syncAiCfgToVirtualHuman = () => {
    if (!hasServerSession || !apiAvailable || isGuestMode()) return;
    const vs = me ? (me.v || me.vstatus || 'none') : 'none';
    if (vs !== 'student' && vs !== 'alumni') return;
    const base = String(aiApiCfg.baseUrl || '').trim();
    const key = String(aiApiCfg.apiKey || '').trim();
    const model = String(aiApiCfg.model || '').trim() || 'deepseek-chat';
    if (key && /^https:\/\//i.test(base)) {
      api('/api/vc/vh/me', { aiMode: 'owner_key', aiBaseUrl: base, aiModel: model, aiApiKey: key }, 'PUT').catch(() => {});
    } else if (!key) {
      api('/api/vc/vh/me', { aiMode: 'public', aiBaseUrl: base || 'https://api.deepseek.com/v1', aiModel: model }, 'PUT').catch(() => {});
    }
  };

  const saveAiApiCfg = () => {
    if (isGuestMode()) return;
    scopedSetItem(LOCAL_AI_CFG_KEY, JSON.stringify(aiApiCfg));
    syncAiCfgToVirtualHuman();
  };

  function resolveChatCompletionsUrl(rawBase) {
    const u = String(rawBase || '').trim().replace(/\/+$/, '');
    if (!u) return 'https://api.deepseek.com/v1/chat/completions';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v\d+$/i.test(u) || /\/openai$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  async function requestXiaoxiaoCompletion(messages, cfgOverride = null, maxTokens = 500) {
    const cfg = cfgOverride || aiApiCfg;
    const apiKey = String(cfg.apiKey || '').trim();
    const model = String(cfg.model || '').trim();
    const endpoint = resolveChatCompletionsUrl(cfg.baseUrl);
    if (!apiKey) throw new Error('尚未填写 API Key，请先在系统设置中填入密钥');
    if (!model) throw new Error('尚未填写模型名称（如 deepseek-chat）');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    let resp;
    try {
      resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: 0.75,
          stream: false,
        }),
        signal: ctrl.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('请求超时（35s），请检查网络或接口地址');
      throw new Error(`网络或跨域请求失败（请检查接口地址是否正确并支持 HTTPS 跨域访问）：${err.message || err}`);
    }
    clearTimeout(timer);

    const rawText = await resp.text();
    let data = null;
    try { data = JSON.parse(rawText); } catch {}
    if (!resp.ok) {
      const serverMsg = data?.error?.message || data?.message || rawText.slice(0, 140) || `HTTP ${resp.status}`;
      if (resp.status === 401) throw new Error(`HTTP 401 鉴权失败（API Key 无效或已过期）：${serverMsg}`);
      if (resp.status === 402) throw new Error(`HTTP 402 账户余额不足：${serverMsg}`);
      if (resp.status === 404) throw new Error(`HTTP 404 接口路径或模型名称不存在：${serverMsg}`);
      if (resp.status === 429) throw new Error(`HTTP 429 请求过于频繁或额度受限：${serverMsg}`);
      throw new Error(`HTTP ${resp.status}：${serverMsg}`);
    }
    const reply = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.output?.text ?? data?.reply;
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new Error('接口已连通，但未解析到有效文本回复，请检查模型名称是否正确');
    }
    return reply.trim();
  }

  // ---- 右上角展开式系统设置面板（合并镜头/视角 + 画质 / 光线 / 速度 / 语言 / 折叠 AI API / 账号与版本，实时看 3D 画面变化不占全屏） ----
  function showSettings(fromProfile = false, opts = {}) {
    if (!settingsDropdown || !settingsDropdownBody) return;
    trackFeature('ui_settings');
    if (modalOpen) closeModal();
    closeXiaoxiaoChat();
    closeForumDrawer();
    closeLangDropdown();
    const mapEl = document.getElementById('map');
    if (mapEl && mapEl.classList.contains('show')) {
      document.getElementById('map-close-btn')?.click();
    }

    runSettingsCleanups();
    const touchUI = isMobileTouchUI();
    const clickMoveRowTitle = pillClickMove?.closest('.cam-dd-row')?.querySelector('.cam-dd-title');
    if (clickMoveRowTitle) {
      const rawCmTitle = touchUI ? '点地移动' : '鼠标操作';
      clickMoveRowTitle.dataset.i18nZh = rawCmTitle;
      clickMoveRowTitle.textContent = tr(rawCmTitle);
    }
    const c = settingsDropdownBody;
    c.textContent = '';

    const makeGroup = (labelText) => {
      const g = el('div', 'set-dd-group');
      g.appendChild(el('div', 'set-dd-lbl', labelText));
      return g;
    };

    // 1. 画面画质（普通 / 优质 / 极致 HD-2D）
    const gQual = makeGroup('画面画质');
    const curQual = getQuality ? getQuality() : (settings.quality || 'high');
    const rowQual = el('div', 'set-seg-row');
    const qualBtns = [];
    for (const [k, label] of [['normal', '普通'], ['high', '优质'], ['ultra', '极致']]) {
      const b = el('button', `set-seg-btn${curQual === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.quality = k;
        saveSettings();
        if (setQuality) setQuality(k);
        qualBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      qualBtns.push(b);
      rowQual.appendChild(b);
    }
    gQual.appendChild(rowQual);
    c.appendChild(gQual);

    // 1.5 🔋 省电模式（方案 B：锁30帧、关FXAA二次后处理、降DPR至0.95、降阴影分辨率，实时零刷新生效）
    const gPwr = makeGroup('🔋 省电模式');
    const curPwr = getPowerSave ? !!getPowerSave() : !!settings.powerSave;
    const rowPwr = el('div', 'set-seg-row');
    const pwrBtns = [];
    for (const [val, label] of [[false, '关闭'], [true, '开启']]) {
      const b = el('button', `set-seg-btn${curPwr === val ? ' on' : ''}`, label);
      b.type = 'button';
      b.dataset.powerSaveOpt = val ? '1' : '0';
      b._v = val;
      b.onclick = () => {
        settings.powerSave = val;
        saveSettings();
        if (setPowerSave) setPowerSave(val);
        pwrBtns.forEach(x => x.classList.toggle('on', x._v === val));
      };
      pwrBtns.push(b);
      rowPwr.appendChild(b);
    }
    gPwr.appendChild(rowPwr);
    gPwr.appendChild(el('div', 'set-dd-hint', 'PC/手机通用：锁30帧、关MSAA/FXAA与水面实时倒影，显著降温省电'));
    c.appendChild(gPwr);

    // 2. 光线时段（前 3 项：白天 / 黄昏 / 夜晚；细竖线分隔；后 2 项：晴天 / 下雪 独立天气切换）
    const gTime = makeGroup('光线时段');
    const rowTime = el('div', 'set-seg-row five-split');
    const timeBtns = [];
    const curTpRaw = getTimePreset ? getTimePreset() : (settings.timePreset || 'day');
    const curTp = (curTpRaw === 'sunset' || curTpRaw === 'night') ? curTpRaw : 'day';
    for (const [k, label] of [['day', '白天'], ['sunset', '黄昏'], ['night', '夜晚']]) {
      const b = el('button', `set-seg-btn${curTp === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.timePreset = k;
        saveSettings();
        setTimePreset(k);
        timeBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      timeBtns.push(b);
      rowTime.appendChild(b);
    }
    const timeWeatherSep = el('span', 'set-seg-divider');
    timeWeatherSep.setAttribute('aria-hidden', 'true');
    rowTime.appendChild(timeWeatherSep);
    const weatherBtns = [];
    const curSnow = getSnowEnabled ? !!getSnowEnabled() : settings.snowMode !== false;
    for (const [val, label] of [[false, '晴天'], [true, '下雪']]) {
      const b = el('button', `set-seg-btn${curSnow === val ? ' on' : ''}`, label);
      b.type = 'button';
      b._v = val;
      b.onclick = () => {
        const prev = getSnowEnabled ? !!getSnowEnabled() : settings.snowMode !== false;
        settings.snowMode = val;
        saveSettings();
        if (setSnowEnabled) setSnowEnabled(val, true);
        weatherBtns.forEach(x => x.classList.toggle('on', x._v === val));
        if (prev !== val) {
          showBanner(val ? '已切换为下雪天气' : '已切换为晴天');
        }
      };
      weatherBtns.push(b);
      rowTime.appendChild(b);
    }
    gTime.appendChild(rowTime);
    c.appendChild(gTime);

    // 3. 跑步速度（默认中等 = 原默认速度，左右分设更慢一档与更快一档）
    const gSpd = makeGroup('跑步速度');
    const rowSpd = el('div', 'set-seg-row');
    const spdBtns = [];
    const curSpdKey = settings.speed === 'swift' ? 'fast' : (settings.speed === 'slow' || settings.speed === 'fast' ? settings.speed : 'std');
    for (const [k, label] of [['slow', '较慢'], ['std', '中等'], ['fast', '较快']]) {
      const b = el('button', `set-seg-btn${curSpdKey === k ? ' on' : ''}`, label);
      b.type = 'button';
      b._k = k;
      b.onclick = () => {
        settings.speed = k;
        saveSettings();
        player.setSpeedMode(k);
        spdBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      spdBtns.push(b);
      rowSpd.appendChild(b);
    }
    gSpd.appendChild(rowSpd);
    c.appendChild(gSpd);

    // 4. 界面语言（CN / EN / FR，已登录账号自动云端同步）
    const gLang = makeGroup('界面语言');
    const rowLang = el('div', 'set-seg-row');
    const langBtns = [];
    for (const [k, label] of [['zh', '中文'], ['en', 'English'], ['fr', 'Français']]) {
      const b = el('button', `set-seg-btn${getLang() === k ? ' on' : ''}`, label);
      b.type = 'button';
      b.dataset.i18nSkip = '1';
      b._k = k;
      b.onclick = () => {
        switchCampusLang(k);
        langBtns.forEach(x => x.classList.toggle('on', x._k === k));
      };
      langBtns.push(b);
      rowLang.appendChild(b);
    }
    gLang.appendChild(rowLang);
    c.appendChild(gLang);
    onSettingsCleanup(onLangChange((curL) => {
      langBtns.forEach(x => x.classList.toggle('on', x._k === curL));
    }));

    // 4.5 自定义按键（PC 端显示键盘按键设置 + 触控布局；移动端仅显示触控按键位置，避免出现 WASD/滚轮键）
    const gKb = makeGroup('操作按键');
    if (!touchUI) {
      const kbBtn = el('button', 'set-seg-btn set-kb-btn');
      kbBtn.id = 'btn-open-keybinds';
      kbBtn.type = 'button';
      const kbSummary = el('span', 'set-kb-summary');
      const syncKbSummary = () => {
        const mv = getMoveKeysCompactLabel();
        const ob = tr(formatKeyCode(getBind('orbitMouse')));
        kbSummary.textContent = isDefaultKeybinds() ? `${mv} · ${ob}` : `${tr('已自定义')} · ${mv}`;
        kbSummary.classList.toggle('custom', !isDefaultKeybinds());
      };
      syncKbSummary();
      kbBtn.append(
        el('span', 'set-kb-lbl', '⌨️ 自定义按键'),
        el('span', 'set-kb-right'),
      );
      kbBtn.lastChild.append(kbSummary, el('span', 'set-kb-chev', '›'));
      kbBtn.onclick = () => {
        closeSettingsDropdown();
        showKeybindsModal();
      };
      gKb.appendChild(kbBtn);
      onSettingsCleanup(onKeybindsChange(syncKbSummary));
      onSettingsCleanup(onLangChange(syncKbSummary));
    }

    // 4.6 触控自定义按键位置（方向键 / 交互键 / 交互副键）
    const tlBtn = el('button', 'set-seg-btn set-kb-btn');
    tlBtn.id = 'btn-open-touch-layout';
    tlBtn.type = 'button';
    const tlSummary = el('span', 'set-kb-summary');
    const syncTlSummary = () => {
      const isCust = hasCustomTouchLayout();
      tlSummary.textContent = isCust ? tr('已自定义') : tr('默认位置');
      tlSummary.classList.toggle('custom', isCust);
    };
    syncTlSummary();
    tlBtn.append(
      el('span', 'set-kb-lbl', '📐 自定义按键位置'),
      el('span', 'set-kb-right'),
    );
    tlBtn.lastChild.append(tlSummary, el('span', 'set-kb-chev', '›'));
    tlBtn.onclick = () => {
      closeSettingsDropdown();
      openTouchLayoutEditor({ showBanner });
    };
    gKb.appendChild(tlBtn);

    c.appendChild(gKb);
    onSettingsCleanup(onTouchLayoutChange(syncTlSummary));
    onSettingsCleanup(onLangChange(syncTlSummary));

    // 5. AI 助手「肖肖学姐」API 接入设置（默认折叠保持右上角面板小巧清爽，点击或从肖肖学姐跳转时自动展开）
    const apiAcc = el('div', `set-acc${opts.expandApi ? ' open' : ''}`);
    const apiAccBtn = el('button', 'set-acc-btn');
    apiAccBtn.type = 'button';
    apiAccBtn.setAttribute('aria-expanded', opts.expandApi ? 'true' : 'false');
    apiAccBtn.append(
      el('span', null, 'API 设置'),
      el('span', 'set-acc-chev', '▾'),
    );
    const apiAccPanel = el('div', 'set-acc-panel');
    apiAccBtn.onclick = () => {
      const nextOpen = !apiAcc.classList.contains('open');
      apiAcc.classList.toggle('open', nextOpen);
      apiAccBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    };

    if (isGuestMode()) {
      const btnGoAuth = el('button', 'set-seg-btn primary', '🔑 前往注册 / 登录');
      btnGoAuth.type = 'button';
      btnGoAuth.style.width = '100%';
      btnGoAuth.onclick = () => {
        closeSettingsDropdown();
        showLogin(false, () => showSettings(false, { expandApi: true }));
      };
      apiAccPanel.appendChild(btnGoAuth);
    } else {
      const apiBox = el('div', 'api-cfg-box');
      const presetRow = el('div', 'api-preset-row');
      presetRow.appendChild(el('span', null, '快捷模板：'));

      const fUrl = el('div', 'api-field-row');
      fUrl.appendChild(el('label', null, 'API 接口地址 (Base URL)'));
      const inpUrl = el('input');
      inpUrl.type = 'text';
      inpUrl.placeholder = '例如 https://api.deepseek.com/v1';
      inpUrl.value = aiApiCfg.baseUrl;
      fUrl.appendChild(inpUrl);

      const fKey = el('div', 'api-field-row');
      fKey.appendChild(el('label', null, 'API Key（仅保存在本机浏览器）'));
      const keyLine = el('div', 'api-key-line');
      const inpKey = el('input');
      inpKey.type = 'password';
      inpKey.placeholder = '填入你自己的 sk-... 密钥';
      inpKey.value = aiApiCfg.apiKey;
      inpKey.autocomplete = 'off';
      const btnEye = el('button', 'api-eye-btn', '显示');
      btnEye.type = 'button';
      btnEye.onclick = () => {
        const isPw = inpKey.type === 'password';
        inpKey.type = isPw ? 'text' : 'password';
        btnEye.textContent = isPw ? '隐藏' : '显示';
      };
      keyLine.append(inpKey, btnEye);
      fKey.appendChild(keyLine);

      const fModel = el('div', 'api-field-row');
      fModel.appendChild(el('label', null, '模型名称 (Model)'));
      const inpModel = el('input');
      inpModel.type = 'text';
      inpModel.placeholder = '例如 deepseek-chat / qwen-plus / gpt-4o-mini';
      inpModel.value = aiApiCfg.model;
      fModel.appendChild(inpModel);

      for (const preset of AI_API_PRESETS) {
        const chip = el('button', 'api-preset-chip', preset.name);
        chip.type = 'button';
        chip.onclick = () => {
          inpUrl.value = preset.baseUrl;
          inpModel.value = preset.model;
          aiApiCfg.baseUrl = preset.baseUrl;
          aiApiCfg.model = preset.model;
          saveAiApiCfg();
        };
        presetRow.appendChild(chip);
      }

      const syncInputsToCfg = () => {
        aiApiCfg.baseUrl = inpUrl.value.trim() || 'https://api.deepseek.com/v1';
        aiApiCfg.apiKey = inpKey.value.trim();
        aiApiCfg.model = inpModel.value.trim() || 'deepseek-chat';
        saveAiApiCfg();
      };
      for (const inp of [inpUrl, inpKey, inpModel]) {
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        inp.addEventListener('keyup', (e) => e.stopPropagation());
        inp.addEventListener('change', syncInputsToCfg);
      }

      const statusBox = el('div', 'api-test-status');
      const actRow = el('div', 'set-seg-row two');
      const btnSaveApi = el('button', 'set-seg-btn', '💾 保存设置');
      btnSaveApi.type = 'button';
      btnSaveApi.onclick = () => {
        syncInputsToCfg();
        statusBox.className = 'api-test-status ok';
        statusBox.textContent = '✅ API 设置已保存，打开大地图点击「肖肖学姐」即可对话！';
      };

      const btnTestApi = el('button', 'set-seg-btn primary', '🔌 测试接入');
      btnTestApi.type = 'button';
      btnTestApi.onclick = async () => {
        syncInputsToCfg();
        btnTestApi.disabled = true;
        statusBox.className = 'api-test-status info';
        statusBox.textContent = `⏳ 正在连接 ${resolveChatCompletionsUrl(aiApiCfg.baseUrl)} 测试模型 ${aiApiCfg.model}…`;
        const t0 = performance.now();
        try {
          const reply = await requestXiaoxiaoCompletion([
            { role: 'system', content: '你是北航学院路校区的AI助手肖肖学姐，请用20字以内热情回复“接入成功”并打个招呼。' },
            { role: 'user', content: '测试API接入是否成功' },
          ], aiApiCfg, 60);
          const ms = Math.round(performance.now() - t0);
          statusBox.className = 'api-test-status ok';
          statusBox.textContent = `✅ 接入成功（耗时 ${ms}ms）！肖肖学姐回复：「${reply}」`;
        } catch (err) {
          statusBox.className = 'api-test-status err';
          statusBox.textContent = `❌ 接入失败：${err.message || err}`;
        } finally {
          btnTestApi.disabled = false;
        }
      };

      actRow.append(btnSaveApi, btnTestApi);
      apiBox.append(presetRow, fUrl, fKey, fModel, actRow, statusBox);
      apiAccPanel.appendChild(apiBox);
    }
    apiAcc.append(apiAccBtn, apiAccPanel);
    c.appendChild(apiAcc);

    // 6. 账号与安全邮箱
    if (hasServerSession) {
      const gAcc = makeGroup('账号与邮箱');
      gAcc.appendChild(el('div', 'set-dd-meta set-dd-acc-meta', `👤 登录账号：${me.account || me.name} · ID：${me.name}`));
      gAcc.appendChild(el('div', 'set-dd-meta', me.email ? `📧 已绑定邮箱：${me.email}` : '📧 尚未绑定邮箱（绑定后支持邮箱验证码登录与找回密码）'));
      if (me.canLegacyReset) {
        const legacyBtn = el('button', 'set-seg-btn primary legacy-reset-entry-btn', '🔄 重置账号与 ID（剩 1 次）');
        legacyBtn.type = 'button';
        legacyBtn.onclick = () => {
          closeSettingsDropdown();
          showLegacyAccountResetModal();
        };
        gAcc.appendChild(legacyBtn);
      }
      const rowAcc = el('div', 'set-seg-row two');
      const bindBtn = el('button', `set-seg-btn${me.emailBound ? '' : ' primary'}`, me.emailBound ? '📧 更换邮箱' : '📧 绑定邮箱');
      bindBtn.type = 'button';
      bindBtn.onclick = () => {
        closeSettingsDropdown();
        showEmailBindModal(true);
      };
      const outBtn = el('button', 'set-seg-btn', '🚪 退出登录');
      outBtn.type = 'button';
      outBtn.onclick = () => {
        closeSettingsDropdown();
        doLogout();
      };
      rowAcc.append(bindBtn, outBtn);
      gAcc.appendChild(rowAcc);
      if (me?.role === 'admin') {
        const wbBtn = el('button', 'set-seg-btn primary', '📊 打开运营与审核工作台');
        wbBtn.type = 'button';
        wbBtn.style.marginTop = '6px';
        wbBtn.onclick = () => {
          closeSettingsDropdown();
          window.open('/api/feishu/workbench?tab=analytics', '_blank', 'noopener');
        };
        gAcc.appendChild(wbBtn);
      }
      if (me?.role === 'admin' || me?.cocreator) {
        const stBtn = el('button', 'set-seg-btn primary', me?.role === 'admin' ? '🏗️ 打开三校区共创工作台' : '🏗️ 打开三校区共创工作台（共创者）');
        stBtn.type = 'button';
        stBtn.style.marginTop = '6px';
        stBtn.onclick = () => {
          closeSettingsDropdown();
          window.open('/api/studio-cloud/page', '_blank', 'noopener');
        };
        gAcc.appendChild(stBtn);
      }
      c.appendChild(gAcc);
    }

    if (fromProfile) {
      const backBtn = el('button', 'set-seg-btn', '返回学生卡');
      backBtn.type = 'button';
      backBtn.onclick = () => {
        closeSettingsDropdown();
        showProfile();
      };
      c.appendChild(backBtn);
    }

    const verInfo = window.__CAMPUS_VERSION__;
    const foot = el('div', 'set-dd-foot');
    foot.appendChild(el('span', null, `QQ群：YOUR_COMMUNITY_GROUP${verInfo?.version ? ` · ${verInfo.version}` : ''}`));
    if (typeof window.__openCampusChangelog === 'function') {
      const clBtn = el('button', 'settings-ver-link', '版本更新记录');
      clBtn.type = 'button';
      clBtn.onclick = () => window.__openCampusChangelog();
      foot.appendChild(clBtn);
    }
    c.appendChild(foot);

    syncCamPillsUI();
    settingsDropdown.classList.add('open');
    if (btnSettings) btnSettings.setAttribute('aria-expanded', 'true');
    syncDockActive();

    if (settingsDropdownScroll) {
      if (opts.expandApi) {
        requestAnimationFrame(() => {
          apiAcc.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      } else {
        settingsDropdownScroll.scrollTop = 0;
      }
    }
  }

  function showKeybindsModal() {
    trackFeature('ui_keybinds');
    let listeningId = null;
    let noticeText = '';
    let noticeKind = ''; // '' | 'ok' | 'warn' | 'err'

    openModal((c) => {
      c.classList.add('kb-modal-card');
      c.appendChild(headerEl('⌨️ 自定义按键设置'));

      const tip = el('div', 'kb-tip', '点击任意按键后按下新键即可修改（冲突自动互换，ESC 取消；Mac 触控板支持双指左右滑转视角）');
      const notice = el('div', 'kb-notice');
      const body = el('div', 'kb-sections');

      const GROUPS = [
        { id: 'move', title: '移动与漫游' },
        { id: 'action', title: '交互与快捷键' },
        { id: 'camera', title: '视角与镜头控制' },
      ];

      const foot = el('div', 'kb-foot');
      const btnReset = el('button', 'kb-btn-reset', '恢复默认按键');
      btnReset.id = 'btn-kb-reset';
      btnReset.type = 'button';
      const btnDone = el('button', 'kb-btn-done', '完成');
      btnDone.id = 'btn-kb-done';
      btnDone.type = 'button';
      btnDone.onclick = () => closeModal();
      foot.append(btnReset, btnDone);

      c.append(tip, notice, body, foot);

      const syncNotice = () => {
        notice.textContent = noticeText ? tr(noticeText) : '';
        notice.className = `kb-notice${noticeKind ? ` ${noticeKind}` : ''}`;
      };

      const persistToSettings = () => {
        settings.keybinds = getKeybinds();
        saveSettings();
      };

      const render = () => {
        body.textContent = '';
        const cur = getKeybinds();
        for (const grp of GROUPS) {
          const items = KEYBIND_SCHEMA.filter((s) => s.group === grp.id);
          if (!items.length) continue;
          const sec = el('div', 'kb-sec');
          sec.appendChild(el('div', 'kb-sec-title', grp.title));
          const list = el('div', 'kb-list');

          for (const item of items) {
            const row = el('div', 'kb-row');
            const isModified = cur[item.id] !== DEFAULT_KEYBINDS[item.id];
            const lblWrap = el('div', 'kb-row-lbl');
            if (isModified) lblWrap.appendChild(el('span', 'kb-mod-dot'));
            lblWrap.appendChild(el('span', null, item.label));
            row.appendChild(lblWrap);

            if (item.type === 'mouse') {
              const segs = el('div', 'kb-mouse-segs');
              for (const opt of MOUSE_ORBIT_OPTIONS) {
                const mb = el('button', `kb-mouse-btn${cur[item.id] === opt.code ? ' on' : ''}`, opt.label);
                mb.type = 'button';
                mb.dataset.kbMouse = opt.code;
                mb.onclick = (ev) => {
                  ev.stopPropagation();
                  listeningId = null;
                  const r = setBind(item.id, opt.code);
                  if (r.ok && r.changed) {
                    persistToSettings();
                    noticeKind = 'ok';
                    noticeText = `✅ 旋转视角已改为：${tr(opt.label)}`;
                  }
                  render();
                };
                segs.appendChild(mb);
              }
              row.appendChild(segs);
            } else {
              const isListening = listeningId === item.id;
              const cap = el('button', `kb-cap${isListening ? ' listening' : ''}${isModified ? ' modified' : ''}`);
              cap.type = 'button';
              cap.dataset.kbId = item.id;
              if (isListening) {
                cap.textContent = tr('请按任意键…');
              } else {
                cap.dataset.i18nSkip = '1';
                cap.textContent = formatKeyCode(cur[item.id]);
              }
              cap.onclick = (ev) => {
                ev.stopPropagation();
                if (listeningId === item.id) {
                  listeningId = null;
                  noticeKind = '';
                  noticeText = '';
                } else {
                  listeningId = item.id;
                  noticeKind = 'warn';
                  noticeText = `⌨️ 请按下「${tr(item.label)}」的新按键（ESC 取消）`;
                }
                render();
              };
              row.appendChild(cap);
            }
            list.appendChild(row);
          }

          sec.appendChild(list);
          body.appendChild(sec);
        }

        btnReset.disabled = isDefaultKeybinds();
        syncNotice();
      };

      btnReset.onclick = (ev) => {
        ev.stopPropagation();
        listeningId = null;
        resetKeybinds();
        persistToSettings();
        noticeKind = 'ok';
        noticeText = '✅ 已恢复默认按键';
        showBanner('已恢复默认按键');
        render();
      };

      // 点击弹窗内空白区域取消正在录入的按键状态
      const onCardClick = (ev) => {
        if (!listeningId) return;
        if (ev.target instanceof Element && ev.target.closest('.kb-cap')) return;
        listeningId = null;
        noticeKind = '';
        noticeText = '';
        render();
      };
      c.addEventListener('click', onCardClick);

      // 接入全局捕获监听首位：优先级高于全局 ESC 关弹窗与游戏内快捷键，杜绝穿透
      const onCaptureKeyDown = (e) => {
        if (!listeningId) return false;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return true;

        if (e.code === 'Escape' || e.key === 'Escape') {
          listeningId = null;
          noticeKind = '';
          noticeText = '已取消按键录入';
          render();
          return true;
        }

        const code = resolveEventKeyCode(e) || e.code || '';
        if (!isValidKeyCode(code)) {
          noticeKind = 'err';
          noticeText = '⚠️ 该系统保留键不可绑定，请更换其他按键';
          syncNotice();
          return true;
        }

        const targetItem = KEYBIND_SCHEMA.find((s) => s.id === listeningId);
        const res = setBind(listeningId, code);
        listeningId = null;
        if (!res.ok) {
          noticeKind = 'err';
          noticeText = '⚠️ 按键设置失败，请重试';
          render();
          return true;
        }

        persistToSettings();
        const keyLabel = formatKeyCode(code);
        if (res.swappedId) {
          const swappedItem = KEYBIND_SCHEMA.find((s) => s.id === res.swappedId);
          noticeKind = 'ok';
          noticeText = `✅ 「${tr(targetItem?.label || '')}」→ ${keyLabel}（已与「${tr(swappedItem?.label || '')}」互换）`;
        } else {
          noticeKind = 'ok';
          noticeText = `✅ 「${tr(targetItem?.label || '')}」已设为 ${keyLabel}`;
        }
        render();
        return true;
      };

      keybindCaptureHandler = onCaptureKeyDown;
      onModalCleanup(() => {
        listeningId = null;
        if (keybindCaptureHandler === onCaptureKeyDown) keybindCaptureHandler = null;
        c.removeEventListener('click', onCardClick);
      });

      render();
    }, 'settings');
  }

  if (btnProfile) {
    btnProfile.onclick = () => {
      const justClosedSettings = (performance.now() - settingsClosedAtPointerMs) < 350;
      if (modalOpen && activeModalKind === 'profile') closeModal();
      else if (isBladeOpen('profile')) {
        if (!justClosedSettings) closeBlade('profile');
      } else {
        showProfile();
      }
    };
  }
  if (btnSettings) {
    btnSettings.onclick = (e) => {
      e.stopPropagation();
      if (isSettingsOpen()) closeSettingsDropdown();
      else showSettings(false);
    };
  }
  if (btnSettingsClose) {
    btnSettingsClose.onclick = (e) => {
      e.stopPropagation();
      closeSettingsDropdown();
    };
  }

  // ==================================================
  // 2B. 右侧贴边展开校园建筑多层级论坛系统（一级为建筑，下设任意多级子版块，手动编辑 forum-config.js 即可扩展）
  // ==================================================
  const forumNodeMap = new Map();
  const forumBuildings = [];
  const forumFlatNodes = [];
  {
    const indexNodes = (list, depth, ancestors) => {
      const out = [];
      if (!Array.isArray(list)) return out;
      for (const raw of list) {
        if (!raw || !raw.id || !raw.name) continue;
        const id = String(raw.id).trim();
        if (forumNodeMap.has(id)) continue;
        const node = {
          id,
          name: String(raw.name).trim(),
          desc: raw.desc ? String(raw.desc).trim() : '',
          icon: raw.icon ? String(raw.icon).trim() : '',
          depth,
          ancestors: [...ancestors],
          children: [],
          descendantIds: [id],
        };
        forumNodeMap.set(id, node);
        forumFlatNodes.push(node);
        if (Array.isArray(raw.children) && raw.children.length) {
          node.children = indexNodes(raw.children, depth + 1, [...ancestors, node]);
          for (const ch of node.children) {
            node.descendantIds.push(...ch.descendantIds);
          }
        }
        out.push(node);
      }
      return out;
    };
    forumBuildings.push(...indexNodes(FORUM_BUILDING_TREE, 0, []));
  }

  const forumCounts = new Map();
  let forumState = {
    mode: 'browse',   // 'browse' | 'post' | 'compose'
    nodeId: null,     // null = 全部建筑一级根目录；否则为当前所在层级节点 id
    includeSub: true, // 父层级默认聚合显示全部下级子版块帖子
    offset: 0,
    postId: null,
    searchQuery: '',
  };

  const formatAgo = (ts) => {
    const sec = Math.max(0, (Date.now() - Number(ts || 0)) / 1000);
    if (sec < 60) return '刚刚';
    if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
    if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
    if (sec < 2592000) return `${Math.floor(sec / 86400)} 天前`;
    return new Date(ts).toLocaleDateString();
  };

  function getForumNodeTotalPosts(node) {
    if (!node) {
      let sum = 0;
      for (const b of forumBuildings) sum += getForumNodeTotalPosts(b);
      return sum;
    }
    let total = 0;
    for (const id of node.descendantIds) total += (forumCounts.get(id) || 0);
    return total;
  }

  function getRelativeBoardLabel(boardId, fromNode) {
    const target = forumNodeMap.get(boardId);
    if (!target) return '';
    if (fromNode && target.id === fromNode.id) return '';
    const trail = [...target.ancestors, target];
    if (!fromNode) return trail.map((n) => n.name).join(' › ');
    const idx = trail.findIndex((n) => n.id === fromNode.id);
    const sub = idx >= 0 ? trail.slice(idx + 1) : trail;
    return sub.map((n) => n.name).join(' › ');
  }

  async function refreshForumCounts() {
    try {
      const r = await api('/api/boards');
      forumCounts.clear();
      if (r && Array.isArray(r.boards)) {
        for (const b of r.boards) {
          forumCounts.set(b.id, Number(b.n) || 0);
        }
      }
    } catch {}
  }

  const loadVirtualCommunityChunk = createLazyChunkLoader({
    primaryImport: () => import('./community-ui.js'),
    targetPathRe: /^(?:\/chunks\/community-ui-[A-Za-z0-9_-]+\.js|\/demo3d\/community\/community-ui\.js)$/,
    devFallbackRel: './community/community-ui.js',
    validateModule: (mod) => typeof mod?.createVirtualCommunityUI === 'function',
  });
  let virtualCommunity = null;
  let virtualCommunityPromise = null;
  let pendingForumTarget = null;
  let hasPendingForumOpen = false;
  let pendingForumOpenPromise = null;

  function isForumOpen() {
    return !!(virtualCommunity && virtualCommunity.isOpen());
  }

  function ensureVirtualCommunity() {
    if (virtualCommunity) return Promise.resolve(virtualCommunity);
    if (!virtualCommunityPromise) {
      virtualCommunityPromise = loadVirtualCommunityChunk().then(({ createVirtualCommunityUI }) => {
        if (!virtualCommunity) {
          virtualCommunity = createVirtualCommunityUI({
            api,
            showBanner,
            getMe: () => (hasServerSession && me ? { id: me.id, name: me.name, vstatus: me.v || me.vstatus || 'none', role: me.role } : null),
            isGuest: () => isGuestMode(),
            requireAuth: (msg, cb) => { closeForumDrawer(); requireAuth(msg, cb); },
            openVerify: () => { closeForumDrawer(); showVerif(); },
            getPlayerOutfit: () => ({ ...currentOutfit }),
            getTimePreset: () => (getTimePreset ? getTimePreset() : settings.timePreset),
            getQuality: () => (getQuality ? getQuality() : settings.quality),
            getPowerSave: () => (getPowerSave ? !!getPowerSave() : !!settings.powerSave),
            getClickMove: () => (getClickMove ? !!getClickMove() : !!settings.clickMove),
            decodeSkinHash: async (hash) => {
              if (!hash) return null;
              if (skinOutfitCache.has(hash)) return skinOutfitCache.get(hash);
              const j = await fetch(`/api/skin/${hash}`).then((r) => r.json());
              if (!j || !j.skin) return null;
              const im = await loadImg(j.skin);
              const outfit = decodeSkinToOutfit(im);
              skinOutfitCache.set(hash, outfit);
              return outfit;
            },
            getLocalAiCfg: () => ({ ...aiApiCfg }),
            callLocalAiCompletion: requestXiaoxiaoCompletion,
            sendWsPacket: (pkt) => sendWS(pkt),
            openMyProfile: (tab = 'info') => {
              if (tab === 'info' && isBladeOpen('profile') && profileBladeMode !== 'other') {
                closeBlade('profile');
              } else {
                showProfile({ tab });
              }
            },
            openUserProfile: (uid) => showUserProfile(uid),
            toggleFriendsPanel: () => toggleFriendsPanel(),
            getFriendBadgeState: () => ({
              pending: Number(friendsState.pendingCount || me?.pendingFriendRequests || 0),
              online: Number(friendsState.onlineFriendCount || 0),
            }),
            openShooterGame: () => openShooterFromPlaza(),
            openNekketsuGame: (modeId = 0) => openNekketsuFromPlaza(modeId),
            openBeijing1Game: () => openBeijing1FromPlaza(),
            onOpenChange: (isOpen) => {
              syncBladeStackDOM();
              syncDockActive();
              if (isOpen) {
                if (clearMovementKeys) clearMovementKeys();
                if (player.isRiding && player.isRiding()) player.dismountVehicle();
              }
            },
          });
          if (typeof window !== 'undefined') {
            window.__campusCommunity = virtualCommunity;
            window.__openCampusForum = (t = null) => openForumDrawerSafe(t);
          }
        }
        return virtualCommunity;
      }).catch((err) => {
        virtualCommunityPromise = null;
        console.error('[CampusCommunity] lazy load failed:', err);
        const touchUI = isMobileTouchUI();
        showBanner(err?.chunkNotFound
          ? (touchUI ? '页面已热更，请刷新页面后重进' : '页面已热更，请按 F5 刷新页面后重进')
          : (touchUI ? '虚拟社区加载失败，请重试或刷新页面' : '虚拟社区加载失败，请重试或按 F5 刷新页面'));
        throw err;
      });
    }
    return virtualCommunityPromise;
  }

  function openForumDrawer(target = null) {
    trackFeature('ui_community');
    closeXiaoxiaoChat();
    closeSettingsDropdown();
    closeLangDropdown();
    if (isSinglePageBladeMode()) closeAllBlades();
    if (modalOpen) closeModal();
    if (virtualCommunity) {
      virtualCommunity.open(target);
      syncBladeStackDOM();
      return Promise.resolve(virtualCommunity);
    }
    pendingForumTarget = target;
    hasPendingForumOpen = true;
    if (!pendingForumOpenPromise) {
      showBanner('正在加载虚拟社区…');
      pendingForumOpenPromise = ensureVirtualCommunity().then((vc) => {
        const finalTarget = pendingForumTarget;
        const shouldOpen = hasPendingForumOpen;
        pendingForumTarget = null;
        hasPendingForumOpen = false;
        pendingForumOpenPromise = null;
        if (shouldOpen) {
          vc.open(finalTarget);
          syncBladeStackDOM();
        }
        return vc;
      }).catch((err) => {
        pendingForumTarget = null;
        hasPendingForumOpen = false;
        pendingForumOpenPromise = null;
        throw err;
      });
    } else if (!bannerEl?.classList.contains('show')) {
      showBanner('正在加载虚拟社区…');
    }
    return pendingForumOpenPromise;
  }

  function openForumDrawerSafe(target = null) {
    return openForumDrawer(target).catch(() => null);
  }

  if (typeof window !== 'undefined') {
    window.__openCampusForum = (target = null) => openForumDrawerSafe(target);
    window.__campusRailActions = {
      openPlaza: () => openForumDrawerSafe({ mode: 'plaza' }),
      openBeijing1: () => openBeijing1FromPlaza(),
      openClubHub: () => openForumDrawerSafe({ mode: 'club_hub' }),
      openVhStudio: () => openForumDrawerSafe({ mode: 'vh_studio' }),
      openClub: (clubId) => openForumDrawerSafe({ clubId }),
      toggleFriends: () => toggleFriendsPanel(),
      openProfile: (tab = 'info') => {
        if (tab === 'info' && isBladeOpen('profile') && profileBladeMode !== 'other') {
          closeBlade('profile');
        } else {
          showProfile({ tab });
        }
      },
      closeAllBlades: () => closeAllBlades(),
      syncBlades: () => syncBladeStackDOM(),
      getMyClubs: () => (virtualCommunity?.getMyClubs?.() || []),
      getFriendBadgeState: () => ({
        pending: Number(friendsState.pendingCount || me?.pendingFriendRequests || 0),
        online: Number(friendsState.onlineFriendCount || 0),
      }),
    };
  }

  function closeForumDrawer() {
    hasPendingForumOpen = false;
    pendingForumTarget = null;
    if (virtualCommunity && virtualCommunity.isOpen()) {
      virtualCommunity.close();
    }
    syncBladeStackDOM();
    syncDockActive();
  }

  function renderForumBreadcrumbs(curNode, extraLabel = '') {
    if (!fdCrumbEl) return;
    fdCrumbEl.textContent = '';

    const rootBtn = el('button', `fd-crumb-btn${!curNode && !extraLabel ? ' curr' : ''}`, '全部建筑');
    rootBtn.type = 'button';
    if (curNode || extraLabel) {
      rootBtn.onclick = () => {
        forumState.mode = 'browse';
        forumState.nodeId = null;
        forumState.offset = 0;
        renderForumDrawer();
      };
    }
    fdCrumbEl.appendChild(rootBtn);

    if (curNode) {
      const chain = [...curNode.ancestors, curNode];
      chain.forEach((nd, i) => {
        fdCrumbEl.appendChild(el('span', 'fd-crumb-sep', '›'));
        const isLast = (i === chain.length - 1) && !extraLabel;
        const b = el('button', `fd-crumb-btn${isLast ? ' curr' : ''}`, nd.name);
        b.type = 'button';
        if (!isLast) {
          b.onclick = () => {
            forumState.mode = 'browse';
            forumState.nodeId = nd.id;
            forumState.offset = 0;
            renderForumDrawer();
          };
        }
        fdCrumbEl.appendChild(b);
      });
    }

    if (extraLabel) {
      fdCrumbEl.appendChild(el('span', 'fd-crumb-sep', '›'));
      fdCrumbEl.appendChild(el('span', 'fd-crumb-btn curr', extraLabel));
    }
  }

  function buildNodeCard(nd, showFullPath = false) {
    const card = el('button', nd.id === 'feedback' ? 'fd-node-card feedback' : 'fd-node-card');
    card.type = 'button';
    const info = el('div', 'fd-node-info');
    const titleRow = el('div', 'fd-node-name');
    const prefix = nd.icon || (nd.depth === 0 ? '🏢' : (nd.children.length ? '📂' : '📌'));
    const labelTxt = showFullPath && nd.ancestors.length
      ? `${nd.ancestors.map(a => a.name).join(' › ')} › ${nd.name}`
      : nd.name;
    titleRow.textContent = `${prefix} ${labelTxt}`;
    info.appendChild(titleRow);
    if (nd.id === 'feedback' && nd.desc) {
      info.appendChild(el('div', 'fd-node-desc', nd.desc));
    }

    const right = el('div', 'fd-node-right');
    if (nd.children.length) {
      right.appendChild(el('span', 'fd-pill', `${nd.children.length} 子层`));
    }
    const totalN = getForumNodeTotalPosts(nd);
    if (totalN > 0) {
      right.appendChild(el('span', 'fd-pill hot', `${totalN} 帖`));
    }
    right.appendChild(el('span', 'fd-arrow', '›'));

    card.append(info, right);
    card.onclick = () => {
      forumState.mode = 'browse';
      forumState.nodeId = nd.id;
      forumState.offset = 0;
      forumState.searchQuery = '';
      renderForumDrawer();
    };
    return card;
  }

  async function renderForumBrowse(curNode) {
    if (!fdBodyEl || !fdToolbarEl) return;
    fdToolbarEl.textContent = '';
    fdBodyEl.textContent = '';

    // A) 顶层一级：全部校园建筑列表
    if (!curNode) {
      renderForumBreadcrumbs(null);
      const listWrap = el('div', 'fd-node-list');
      for (const b of forumBuildings) {
        listWrap.appendChild(buildNodeCard(b, false));
      }
      fdBodyEl.appendChild(listWrap);
      return;
    }

    // B) 建筑内任意层级（支持无限多级下钻：下级版块目录 + 当前/聚合帖子列表）
    renderForumBreadcrumbs(curNode);

    const leftActs = el('div');
    leftActs.style.cssText = 'display:flex;align-items:center;gap:5px;';
    const btnUp = el('button', 'fd-btn sm', '← 上一级');
    btnUp.type = 'button';
    btnUp.onclick = () => {
      const parent = curNode.ancestors.length ? curNode.ancestors[curNode.ancestors.length - 1] : null;
      forumState.mode = 'browse';
      forumState.nodeId = parent ? parent.id : null;
      forumState.offset = 0;
      renderForumDrawer();
    };
    leftActs.appendChild(btnUp);

    if (curNode.children.length > 0) {
      const btnScope = el('button', `fd-btn sm${forumState.includeSub ? ' on' : ''}`, forumState.includeSub ? '含全部下级' : '仅看本层');
      btnScope.type = 'button';
      btnScope.onclick = () => {
        forumState.includeSub = !forumState.includeSub;
        forumState.offset = 0;
        renderForumDrawer();
      };
      leftActs.appendChild(btnScope);
    }

    const btnCompose = el('button', 'fd-btn primary sm', curNode.id === 'feedback' ? '✏️ 留个言' : '✏️ 发新帖');
    btnCompose.type = 'button';
    btnCompose.onclick = () => {
      if (isGuestMode()) {
        showBanner('请先登录账号后再发帖');
        showLogin(false, () => {
          forumState.mode = 'compose';
          renderForumDrawer();
        });
        return;
      }
      forumState.mode = 'compose';
      renderForumDrawer();
    };
    fdToolbarEl.append(leftActs, btnCompose);

    // 1) 若当前节点还有下级子层级，先展示可继续下钻的子版块列表
    if (curNode.children.length > 0) {
      const sec = el('div', 'fd-sec-title');
      sec.appendChild(el('span', null, `下级分区（${curNode.children.length}）`));
      fdBodyEl.appendChild(sec);
      const subList = el('div', 'fd-node-list');
      for (const ch of curNode.children) {
        subList.appendChild(buildNodeCard(ch, false));
      }
      fdBodyEl.appendChild(subList);
    }

    // 2) 拉取并展示帖子列表
    const postSec = el('div', 'fd-sec-title');
    postSec.appendChild(el('span', null, curNode.children.length > 0 && forumState.includeSub ? '本建筑及下级最新帖子' : '本版帖子'));
    fdBodyEl.appendChild(postSec);

    const loadingEl = el('div', 'fd-empty', '正在加载帖子…');
    fdBodyEl.appendChild(loadingEl);

    const reqNodeId = curNode.id;
    const reqOffset = forumState.offset;
    const reqSub = curNode.children.length > 0 && forumState.includeSub ? '1' : '0';
    try {
      const data = await api(`/api/boards/${encodeURIComponent(reqNodeId)}?offset=${reqOffset}&sub=${reqSub}`);
      if (forumState.mode !== 'browse' || forumState.nodeId !== reqNodeId) return;
      loadingEl.remove();

      const posts = (data && Array.isArray(data.posts)) ? data.posts : [];
      if (!posts.length) {
        fdBodyEl.appendChild(el(
          'div',
          'fd-empty',
          curNode.id === 'feedback'
            ? '欢迎给站长留言提建议或反馈问题，点击右上「✏️ 留个言」即可发布！'
            : '这里还没有帖子，点击右上「✏️ 发新帖」抢沙发吧！'
        ));
      } else {
        for (const p of posts) {
          const item = el('div', 'fd-post-card');
          const tRow = el('div', 'fd-post-title');
          if (p.pinned) tRow.appendChild(el('span', 'fd-pin', '置顶'));
          const subLabel = getRelativeBoardLabel(p.board, curNode);
          if (subLabel) tRow.appendChild(el('span', 'fd-subtag', subLabel));
          tRow.appendChild(document.createTextNode(p.title));
          item.appendChild(tRow);

          if (p.excerpt) {
            item.appendChild(el('div', 'fd-post-excerpt', p.excerpt));
          }
          const meta = el('div', 'fd-meta');
          meta.appendChild(el('span', null, `${p.name} · ${formatAgo(p.last)}`));
          meta.appendChild(el('span', null, `💬 ${p.rc || 0}`));
          item.appendChild(meta);

          item.onclick = () => {
            forumState.mode = 'post';
            forumState.postId = p.id;
            renderForumDrawer();
          };
          fdBodyEl.appendChild(item);
        }

        if (reqOffset > 0 || data.more) {
          const pager = el('div', 'fd-row-acts');
          if (reqOffset > 0) {
            const pv = el('button', 'fd-btn sm', '上一页');
            pv.type = 'button';
            pv.onclick = () => {
              forumState.offset = Math.max(0, reqOffset - 30);
              renderForumDrawer();
            };
            pager.appendChild(pv);
          }
          if (data.more) {
            const nx = el('button', 'fd-btn sm', '下一页');
            nx.type = 'button';
            nx.onclick = () => {
              forumState.offset = reqOffset + 30;
              renderForumDrawer();
            };
            pager.appendChild(nx);
          }
          fdBodyEl.appendChild(pager);
        }
      }
    } catch (e) {
      if (forumState.mode === 'browse' && forumState.nodeId === reqNodeId) {
        loadingEl.textContent = e.message || '加载失败，请稍后重试';
      }
    }
  }

  function renderForumCompose(curNode) {
    if (!fdBodyEl || !fdToolbarEl || !curNode) return;
    if (isGuestMode()) {
      showLogin(false, () => renderForumDrawer());
      return;
    }
    fdToolbarEl.textContent = '';
    fdBodyEl.textContent = '';
    renderForumBreadcrumbs(curNode, '发新帖');

    const backBtn = el('button', 'fd-btn sm', '← 返回版块');
    backBtn.type = 'button';
    backBtn.onclick = () => {
      forumState.mode = 'browse';
      renderForumDrawer();
    };
    fdToolbarEl.appendChild(backBtn);

    // 支持在当前建筑下直接选择任意子层级发帖
    let targetBoardSelect = null;
    if (curNode.children.length > 0) {
      const fBoard = el('div', 'fd-form-field');
      fBoard.appendChild(el('label', null, '发布到哪个层级版块'));
      targetBoardSelect = el('select', 'fd-select');
      const appendOpt = (nd, relDepth) => {
        const opt = el('option');
        opt.value = nd.id;
        const indent = relDepth > 0 ? `${'　'.repeat(relDepth - 1)}├ ` : '';
        opt.textContent = `${indent}${nd.name}`;
        targetBoardSelect.appendChild(opt);
        for (const ch of nd.children) appendOpt(ch, relDepth + 1);
      };
      appendOpt(curNode, 0);
      fBoard.appendChild(targetBoardSelect);
      fdBodyEl.appendChild(fBoard);
    }

    const fTitle = el('div', 'fd-form-field');
    fTitle.appendChild(el('label', null, '标题（最多 30 字）'));
    const inpTitle = el('input', 'fd-input');
    inpTitle.type = 'text';
    inpTitle.maxLength = 30;
    inpTitle.placeholder = '一句话概括你要分享或求助的内容';
    fTitle.appendChild(inpTitle);

    const fText = el('div', 'fd-form-field');
    fText.appendChild(el('label', null, '正文内容（最多 500 字）'));
    const inpText = el('textarea', 'fd-textarea');
    inpText.maxLength = 500;
    inpText.placeholder = '写下详细内容…';
    const cntEl = el('div', 'fd-count', '0 / 500');
    inpText.oninput = () => { cntEl.textContent = `${inpText.value.length} / 500`; };
    fText.append(inpText, cntEl);

    for (const inp of [inpTitle, inpText]) {
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      inp.addEventListener('keyup', (e) => e.stopPropagation());
    }

    const errEl = el('div', 'fd-err');
    const acts = el('div', 'fd-row-acts');
    const btnPub = el('button', 'fd-btn primary', '发布帖子');
    btnPub.type = 'button';
    const btnCancel = el('button', 'fd-btn', '取消');
    btnCancel.type = 'button';
    btnCancel.onclick = () => {
      forumState.mode = 'browse';
      renderForumDrawer();
    };

    btnPub.onclick = async () => {
      const boardId = targetBoardSelect ? targetBoardSelect.value : curNode.id;
      const title = inpTitle.value.trim();
      const text = inpText.value.trim();
      if (!title) { errEl.textContent = '请先填写标题'; inpTitle.focus(); return; }
      if (!text) { errEl.textContent = '请填写帖子正文'; inpText.focus(); return; }
      btnPub.disabled = true;
      errEl.textContent = '';
      try {
        const r = await api(`/api/boards/${encodeURIComponent(boardId)}/posts`, { title, text });
        await refreshForumCounts();
        showBanner('帖子已发布');
        forumState.nodeId = boardId;
        forumState.mode = 'post';
        forumState.postId = r.post.id;
        renderForumDrawer();
      } catch (e) {
        errEl.textContent = e.message || '发布失败';
        btnPub.disabled = false;
      }
    };

    acts.append(btnPub, btnCancel);
    fdBodyEl.append(fTitle, fText, acts, errEl);
  }

  async function renderForumPostDetail(postId) {
    if (!fdBodyEl || !fdToolbarEl) return;
    fdToolbarEl.textContent = '';
    fdBodyEl.textContent = '';

    const backBtn = el('button', 'fd-btn sm', '← 返回帖子列表');
    backBtn.type = 'button';
    backBtn.onclick = () => {
      forumState.mode = 'browse';
      renderForumDrawer();
    };
    fdToolbarEl.appendChild(backBtn);

    const loadingEl = el('div', 'fd-empty', '正在加载帖子详情…');
    fdBodyEl.appendChild(loadingEl);

    try {
      const data = await api(`/api/posts/${postId}`);
      if (forumState.mode !== 'post' || forumState.postId !== postId) return;
      loadingEl.remove();

      const p = data.post;
      const bNode = forumNodeMap.get(p.board) || (forumState.nodeId ? forumNodeMap.get(forumState.nodeId) : null);
      renderForumBreadcrumbs(bNode, '帖子详情');

      const box = el('div', 'fd-detail-box');
      const tRow = el('div', 'fd-post-title');
      if (p.pinned) tRow.appendChild(el('span', 'fd-pin', '置顶'));
      tRow.appendChild(document.createTextNode(p.title));
      box.appendChild(tRow);
      box.appendChild(el('div', 'fd-meta', `${p.name} · ${formatAgo(p.created)}${p.hidden ? ' · 已隐藏' : ''}`));
      const bodyTxt = el('div', 'fd-detail-text', p.text);
      box.appendChild(bodyTxt);

      // 作者 / 管理员 / 举报操作栏
      if (!isGuestMode() && me) {
        const opRow = el('div', 'fd-row-acts');
        if (p.mine || me.role === 'admin') {
          const delBtn = el('button', 'fd-btn sm', '删除');
          delBtn.type = 'button';
          delBtn.onclick = async () => {
            if (!confirm(tr('确定删除这篇帖子吗？'))) return;
            try {
              await api(`/api/posts/${p.id}`, undefined, 'DELETE');
              await refreshForumCounts();
              showBanner('帖子已删除');
              forumState.mode = 'browse';
              renderForumDrawer();
            } catch (e) {
              showBanner(e.message || '删除失败');
            }
          };
          opRow.appendChild(delBtn);
        }
        if (me.role === 'admin') {
          const pinBtn = el('button', 'fd-btn sm', p.pinned ? '取消置顶' : '置顶');
          pinBtn.type = 'button';
          pinBtn.onclick = async () => {
            try {
              await api(`/api/posts/${p.id}/pin`, { on: !p.pinned });
              renderForumDrawer();
            } catch (e) {
              showBanner(e.message || '操作失败');
            }
          };
          opRow.appendChild(pinBtn);
          if (p.hidden) {
            const resBtn = el('button', 'fd-btn sm', '恢复显示');
            resBtn.type = 'button';
            resBtn.onclick = async () => {
              try {
                await api(`/api/posts/${p.id}/restore`, {});
                renderForumDrawer();
              } catch (e) {
                showBanner(e.message || '恢复失败');
              }
            };
            opRow.appendChild(resBtn);
          }
        }
        if (!p.mine) {
          const repBtn = el('button', 'fd-btn sm', '举报');
          repBtn.type = 'button';
          repBtn.onclick = async () => {
            if (!confirm(tr('举报这篇帖子？多人举报后将自动隐藏。'))) return;
            try {
              await api(`/api/posts/${p.id}/report`, {});
              repBtn.disabled = true;
              repBtn.textContent = '已举报';
            } catch (e) {
              showBanner(e.message || '举报失败');
            }
          };
          opRow.appendChild(repBtn);
        }
        if (opRow.childNodes.length) box.appendChild(opRow);
      }
      fdBodyEl.appendChild(box);

      // 回复列表
      const replies = data.replies || [];
      const repSec = el('div', 'fd-sec-title');
      repSec.appendChild(el('span', null, replies.length ? `全部回复（${replies.length}）` : '暂无回复'));
      fdBodyEl.appendChild(repSec);

      for (let i = 0; i < replies.length; i++) {
        const r = replies[i];
        const rItem = el('div', 'fd-reply-item');
        rItem.appendChild(el('div', 'fd-meta', `#${i + 1} ${r.name} · ${formatAgo(r.created)}`));
        rItem.appendChild(el('div', 'fd-reply-text', r.text));
        fdBodyEl.appendChild(rItem);
      }

      // 回复输入框
      const replyWrap = el('div', 'fd-form-field');
      replyWrap.style.marginTop = '10px';
      if (isGuestMode()) {
        const loginToReply = el('button', 'fd-btn primary', '🔑 登录后参与回复');
        loginToReply.type = 'button';
        loginToReply.onclick = () => showLogin(false, () => renderForumDrawer());
        replyWrap.appendChild(loginToReply);
      } else {
        const ta = el('textarea', 'fd-textarea');
        ta.style.minHeight = '64px';
        ta.maxLength = 200;
        ta.placeholder = '写下你的回复（最多 200 字）…';
        ta.addEventListener('keydown', (e) => e.stopPropagation());
        ta.addEventListener('keyup', (e) => e.stopPropagation());
        const errEl = el('div', 'fd-err');
        const sendRep = el('button', 'fd-btn primary', '发送回复');
        sendRep.type = 'button';
        sendRep.style.marginTop = '6px';
        sendRep.onclick = async () => {
          const text = ta.value.trim();
          if (!text) { errEl.textContent = '请先输入回复内容'; ta.focus(); return; }
          sendRep.disabled = true;
          errEl.textContent = '';
          try {
            await api(`/api/posts/${p.id}/replies`, { text });
            renderForumDrawer();
          } catch (e) {
            errEl.textContent = e.message || '回复失败';
            sendRep.disabled = false;
          }
        };
        replyWrap.append(ta, sendRep, errEl);
      }
      fdBodyEl.appendChild(replyWrap);
    } catch (e) {
      loadingEl.textContent = e.message || '帖子不存在或已删除';
    }
  }

  function renderForumDrawer() {
    if (!isForumOpen()) return;
    const curNode = forumState.nodeId ? (forumNodeMap.get(forumState.nodeId) || null) : null;
    if (forumState.mode === 'compose' && curNode) {
      renderForumCompose(curNode);
    } else if (forumState.mode === 'post' && forumState.postId) {
      renderForumPostDetail(forumState.postId);
    } else {
      forumState.mode = 'browse';
      renderForumBrowse(curNode);
    }
  }

  // ---- 校园共创弹窗（提交 BUG / 提交建议 / 提交实景素材，图文上传直达后台） ----
  function compressBugImageFile(file, opts = {}) {
    const maxDataLen = Number(opts.maxDataLen) || (1.7 * 1024 * 1024);
    const maxDim0 = Number(opts.maxDim) || 1600;
    const initQ = Number(opts.quality) || 0.86;
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || '')) {
        reject(new Error('仅支持图片文件（JPG / PNG / WebP）'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片格式无法解析'));
        img.onload = () => {
          try {
            const render = (limit, qual) => {
              const scale = Math.min(1, limit / Math.max(img.width || 1, img.height || 1));
              const w = Math.max(1, Math.round((img.width || 1) * scale));
              const h = Math.max(1, Math.round((img.height || 1) * scale));
              const cvs = document.createElement('canvas');
              cvs.width = w;
              cvs.height = h;
              const ctx = cvs.getContext('2d');
              ctx.fillStyle = '#0c1824';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              return cvs.toDataURL('image/jpeg', qual);
            };
            let dataUrl = render(maxDim0, initQ);
            if (dataUrl.length > maxDataLen) dataUrl = render(Math.min(1280, maxDim0), 0.78);
            if (dataUrl.length > maxDataLen) dataUrl = render(960, 0.72);
            if (dataUrl.length > maxDataLen) dataUrl = render(760, 0.65);
            resolve(dataUrl);
          } catch {
            reject(new Error('图片压缩失败'));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const BUG_RECEIPTS_KEY = 'campus3d_bug_receipts_v1';
  const MAT_RECEIPTS_KEY = 'campus3d_mat_receipts_v1';
  let bugUnreadCount = 0;
  let bugHistoryCache = [];
  let activeBugHistoryRefresh = null;

  function loadReceiptsByKey(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x) => x && Number.isInteger(Number(x.id)) && Number(x.id) > 0 && typeof x.token === 'string' && x.token.length >= 8)
        .slice(0, 30)
        .map((x) => ({ id: Number(x.id), token: x.token }));
    } catch {
      return [];
    }
  }

  function saveReceiptByKey(storageKey, id, token) {
    const rid = Number(id);
    const tok = String(token || '').trim();
    if (!Number.isInteger(rid) || rid <= 0 || tok.length < 8) return;
    try {
      const prev = loadReceiptsByKey(storageKey).filter((x) => x.id !== rid);
      prev.unshift({ id: rid, token: tok });
      localStorage.setItem(storageKey, JSON.stringify(prev.slice(0, 30)));
    } catch {}
  }

  const loadBugReceipts = () => loadReceiptsByKey(BUG_RECEIPTS_KEY);
  const saveBugReceipt = (id, token) => saveReceiptByKey(BUG_RECEIPTS_KEY, id, token);
  const loadMatReceipts = () => loadReceiptsByKey(MAT_RECEIPTS_KEY);
  const saveMatReceipt = (id, token) => saveReceiptByKey(MAT_RECEIPTS_KEY, id, token);

  function syncBugUnreadBadge() {
    if (!btnBugReport) return;
    const n = Math.max(0, Number(bugUnreadCount || 0));
    btnBugReport.classList.toggle('has-bug-unread', n > 0);
    if (n > 0) {
      btnBugReport.setAttribute('data-unread', n > 9 ? '9+' : String(n));
    } else {
      btnBugReport.removeAttribute('data-unread');
    }
  }

  async function fetchMyBugReports({ silent = false } = {}) {
    if (!apiAvailable) return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    const bugReceipts = loadBugReceipts();
    const matReceipts = loadMatReceipts();
    if (isGuestMode() && !bugReceipts.length && !matReceipts.length) {
      bugHistoryCache = [];
      bugUnreadCount = 0;
      syncBugUnreadBadge();
      return { list: [], unreadCount: 0 };
    }
    try {
      const [bugRes, matRes] = await Promise.all([
        (!isGuestMode() || bugReceipts.length)
          ? api('/api/bug-report/mine', { receipts: bugReceipts }).catch(() => ({ list: [], unreadCount: 0 }))
          : Promise.resolve({ list: [], unreadCount: 0 }),
        (!isGuestMode() || matReceipts.length)
          ? api('/api/materials/mine', { receipts: matReceipts }).catch(() => ({ list: [], unreadCount: 0 }))
          : Promise.resolve({ list: [], unreadCount: 0 }),
      ]);
      const bugList = (Array.isArray(bugRes?.list) ? bugRes.list : []).map((x) => ({
        ...x,
        kind: x.category === '提交建议' ? 'suggest' : 'bug',
      }));
      const matList = (Array.isArray(matRes?.list) ? matRes.list : []).map((x) => ({
        ...x,
        kind: 'material',
      }));
      bugHistoryCache = [...bugList, ...matList]
        .sort((a, b) => (Number(b.created || 0) - Number(a.created || 0)) || (Number(b.id || 0) - Number(a.id || 0)))
        .slice(0, 60);
      bugUnreadCount = Number(bugRes?.unreadCount || 0) + Number(matRes?.unreadCount || 0);
      syncBugUnreadBadge();
      return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    } catch (e) {
      if (!silent) throw e;
      return { list: bugHistoryCache, unreadCount: bugUnreadCount };
    }
  }

  async function markMyBugRepliesRead(bugIds = [], matIds = []) {
    if (!apiAvailable) return;
    const bugReceipts = loadBugReceipts();
    const matReceipts = loadMatReceipts();
    try {
      const tasks = [];
      if ((bugIds.length || !matIds.length) && (!isGuestMode() || bugReceipts.length)) {
        tasks.push(api('/api/bug-report/read', { ids: bugIds, receipts: bugReceipts }).catch(() => null));
      }
      if ((matIds.length || !bugIds.length) && (!isGuestMode() || matReceipts.length)) {
        tasks.push(api('/api/materials/read', { ids: matIds, receipts: matReceipts }).catch(() => null));
      }
      await Promise.all(tasks);
      bugHistoryCache = bugHistoryCache.map((it) => ({ ...it, hasUnreadReply: false }));
      bugUnreadCount = 0;
      syncBugUnreadBadge();
    } catch {}
  }

  function fmtBugTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function openBugImgLightbox(src) {
    if (!src) return;
    const ov = el('div', 'bug-img-lightbox');
    const im = document.createElement('img');
    im.src = src;
    im.alt = 'BUG 截图预览';
    const closeBtn = el('button', 'bug-img-lb-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', tr('关闭'));
    const destroy = () => { ov.remove(); };
    closeBtn.onclick = destroy;
    ov.onclick = (e) => { if (e.target === ov) destroy(); };
    ov.append(closeBtn, im);
    document.body.appendChild(ov);
  }

  // ---- 违规举报弹窗（举报违规发言 / 违规 ID / 游戏内作弊，后台核实属实后仅首位执法者获 +1 执法金点） ----
  function openViolationReportModal(preset = {}) {
    if (isGuestMode()) {
      requireAuth('请先登录后再提交违规举报（核实属实后可获得 +1 执法金点）', () => openViolationReportModal(preset));
      return;
    }
    closePlayerContextMenu();
    closeSettingsDropdown();
    closeLangDropdown();
    openModal((card) => {
      card.classList.add('bug-modal-card', 'vr-modal-card');
      card.appendChild(headerEl('🚨 举报违规行为'));

      const tabRow = el('div', 'bug-tabs');
      const tabForm = el('button', 'bug-tab-btn active', '🚨 提交举报');
      tabForm.type = 'button';
      const tabMine = el('button', 'bug-tab-btn', '📋 我的举报记录');
      tabMine.type = 'button';
      tabRow.append(tabForm, tabMine);
      card.appendChild(tabRow);

      const paneForm = el('div', 'bug-pane');
      const paneMine = el('div', 'bug-pane');
      paneMine.hidden = true;
      card.append(paneForm, paneMine);

      const ruleTip = el('div', 'vr-rule-tip', '✨ 核实确有其事后，仅【首位】有效举报者奖励 +1 执法金点（满 5 点获金名+1 分钟起飞，满 50 点获「校园卫士」）');
      paneForm.appendChild(ruleTip);

      let selCat = ['chat', 'bad_id', 'cheat'].includes(preset.category) ? preset.category : 'chat';
      const catRow = el('div', 'vr-cat-row');
      const catDefs = [
        ['chat', '违规发言'],
        ['bad_id', '违规 ID/资料'],
        ['cheat', '游戏内作弊'],
      ];
      const catBtns = new Map();
      for (const [cid, lbl] of catDefs) {
        const b = el('button', `cocreate-mode-btn${selCat === cid ? ' active' : ''}`, lbl);
        b.type = 'button';
        b.onclick = () => {
          selCat = cid;
          for (const [k, btn] of catBtns) btn.classList.toggle('active', k === selCat);
        };
        catBtns.set(cid, b);
        catRow.appendChild(b);
      }
      paneForm.appendChild(catRow);

      const fTarget = el('div', 'bug-field');
      fTarget.appendChild(el('div', 'bug-field-head', '被举报玩家 ID *'));
      const targetInp = el('input', 'vr-input');
      targetInp.type = 'text';
      targetInp.maxLength = 36;
      targetInp.placeholder = '输入被举报玩家的 ID / 昵称或 8 位校园号…';
      targetInp.value = String(preset.targetName || '').trim();
      targetInp.addEventListener('keydown', (e) => e.stopPropagation());
      targetInp.addEventListener('keyup', (e) => e.stopPropagation());
      fTarget.appendChild(targetInp);
      paneForm.appendChild(fTarget);

      const fEv = el('div', 'bug-field');
      fEv.appendChild(el('div', 'bug-field-head', '违规内容 / 证据说明 *'));
      const touchUI = isMobileTouchUI();
      const evTa = el('textarea', 'bug-textarea');
      evTa.maxLength = 1200;
      evTa.placeholder = tr(touchUI
        ? '请填写违规发言原文、违规 ID 说明或作弊行为经过（可附截图）…'
        : '请填写违规发言原文、违规 ID 说明或作弊行为经过（支持直接 Ctrl+V 粘贴截图）…');
      evTa.value = String(preset.evidence || '').trim();
      evTa.addEventListener('keydown', (e) => e.stopPropagation());
      evTa.addEventListener('keyup', (e) => e.stopPropagation());
      fEv.appendChild(evTa);
      paneForm.appendChild(fEv);

      const vrImgs = [];
      const fImg = el('div', 'bug-field');
      fImg.appendChild(el('div', 'bug-field-head', '补充截图（可选，最多 2 张）'));
      const upBar = el('div', 'bug-upload-bar');
      const fInp = document.createElement('input');
      fInp.type = 'file'; fInp.accept = 'image/*'; fInp.multiple = true; fInp.hidden = true;
      const btnPick = el('button', 'bug-upload-btn', '选择截图');
      btnPick.type = 'button';
      btnPick.onclick = () => fInp.click();
      const upHint = el('span', 'bug-upload-hint', touchUI ? '支持相册选图（0/2）' : '支持选图或 Ctrl+V 粘贴（0/2）');
      const thumbs = el('div', 'bug-thumbs');
      upBar.append(btnPick, upHint, fInp);
      fImg.append(upBar, thumbs);
      paneForm.appendChild(fImg);

      const renderVrThumbs = () => {
        thumbs.textContent = '';
        upHint.textContent = tr(touchUI
          ? `支持相册选图（${vrImgs.length}/2）`
          : `支持选图或 Ctrl+V 粘贴（${vrImgs.length}/2）`);
        vrImgs.forEach((dataUrl, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = dataUrl;
          const rm = el('button', 'bug-thumb-rm', '×');
          rm.type = 'button';
          rm.onclick = () => { vrImgs.splice(idx, 1); renderVrThumbs(); };
          item.append(im, rm);
          thumbs.appendChild(item);
        });
      };
      const addVrFiles = async (files) => {
        for (const f of Array.from(files || [])) {
          if (vrImgs.length >= 2) break;
          if (!f || !/^image\//.test(f.type || '')) continue;
          try {
            const url = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = reject;
              r.readAsDataURL(f);
            });
            if (url) vrImgs.push(url);
          } catch {}
        }
        renderVrThumbs();
      };
      fInp.onchange = () => { addVrFiles(fInp.files); fInp.value = ''; };
      card.addEventListener('paste', (e) => {
        const files = [];
        for (const it of Array.from(e.clipboardData?.items || [])) {
          if (it.kind === 'file' && /^image\//.test(it.type)) {
            const f = it.getAsFile();
            if (f) files.push(f);
          }
        }
        if (files.length) addVrFiles(files);
      });

      const errEl = el('div', 'err');
      paneForm.appendChild(errEl);

      const acts = el('div', 'bug-acts');
      const btnCancel = el('button', 'bug-cancel-btn', '取消');
      btnCancel.type = 'button';
      btnCancel.onclick = closeModal;
      const btnSubmit = el('button', 'bug-submit-btn', '🚨 提交举报');
      btnSubmit.type = 'button';
      btnSubmit.onclick = async () => {
        errEl.textContent = '';
        const targetName = targetInp.value.trim();
        const evidence = evTa.value.trim();
        if (!targetName) { errEl.textContent = tr('请填写被举报玩家 ID'); return; }
        if (evidence.length < 4) { errEl.textContent = tr('请至少填写 4 个字的违规说明'); return; }
        btnSubmit.disabled = true;
        btnSubmit.textContent = tr('提交中…');
        try {
          const r = await api('/api/violation-report', {
            category: selCat,
            targetName,
            evidence,
            images: vrImgs.slice(0, 2),
            campus: activeCampusId,
          });
          showBanner(`举报已提交 (#${r.id || ''})`);
          vrImgs.length = 0;
          evTa.value = '';
          renderVrThumbs();
          switchTab('mine');
        } catch (e) {
          errEl.textContent = tr(e?.message || '提交失败，请稍后重试');
        } finally {
          btnSubmit.disabled = false;
          btnSubmit.textContent = tr('🚨 提交举报');
        }
      };
      acts.append(btnCancel, btnSubmit);
      paneForm.appendChild(acts);

      const mineList = el('div', 'bug-hist-list');
      paneMine.appendChild(mineList);

      async function loadMyViolations() {
        mineList.textContent = '';
        mineList.appendChild(el('div', 'bug-hist-empty', '正在加载举报记录…'));
        try {
          const r = await fetch('/api/violation-report/mine', { credentials: 'same-origin' }).then((x) => x.json());
          const rows = Array.isArray(r?.list) ? r.list : [];
          mineList.textContent = '';
          if (!rows.length) {
            mineList.appendChild(el('div', 'bug-hist-empty', '你还没有提交过违规举报记录'));
            return;
          }
          for (const it of rows) {
            const box = el('div', 'bug-hist-item');
            const stTxt = it.status === 'verified'
              ? (it.rewarded ? '✅ 已核实 · 获 +1 金点' : '✅ 已核实（首位已领奖）')
              : (it.status === 'rejected' ? '❌ 已驳回' : '⏳ 待后台核实');
            const head = el('div', 'bug-hist-top');
            head.append(
              el('span', 'bug-hist-cat', `${it.categoryLabel} · ${it.targetName}`),
              el('span', `bug-hist-st ${it.status === 'verified' ? 'ok' : (it.status === 'rejected' ? 'rej' : 'open')}`, stTxt)
            );
            box.append(head, el('div', 'bug-hist-body', it.evidence || ''));
            if (it.adminNote) {
              box.appendChild(el('div', 'bug-hist-note', `后台核实：${it.adminNote}`));
            }
            mineList.appendChild(box);
          }
        } catch {
          mineList.textContent = '';
          mineList.appendChild(el('div', 'bug-hist-empty', '读取举报记录失败'));
        }
      }

      function switchTab(t) {
        const isMine = t === 'mine';
        tabForm.classList.toggle('active', !isMine);
        tabMine.classList.toggle('active', isMine);
        paneForm.hidden = isMine;
        paneMine.hidden = !isMine;
        if (isMine) loadMyViolations();
      }
      tabForm.onclick = () => switchTab('form');
      tabMine.onclick = () => switchTab('mine');
    }, 'violation');
  }

  // ---- 点击 3D 虚拟小人或头顶名牌弹出互动菜单（查看信息 / 密聊 / 举报 ID / 举报作弊） ----
  const playerCtxMenuEl = (() => {
    const m = document.createElement('div');
    m.id = 'player-ctx-menu';
    m.className = 'player-ctx-menu';
    m.hidden = true;
    document.body.appendChild(m);
    return m;
  })();
  let _ctxMenuOpenAt = 0;

  function closePlayerContextMenu() {
    if (playerCtxMenuEl && !playerCtxMenuEl.hidden) {
      playerCtxMenuEl.hidden = true;
      playerCtxMenuEl.textContent = '';
    }
  }

  playerCtxMenuEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  window.addEventListener('pointerdown', (e) => {
    if (playerCtxMenuEl.hidden) return;
    if (performance.now() - _ctxMenuOpenAt < 80) return;
    if (!playerCtxMenuEl.contains(e.target)) closePlayerContextMenu();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePlayerContextMenu();
  });

  // 统一打开任意同学个人主页（点世界聊天 ID、点路上玩家本体或头顶名均直达学生卡主页）
  async function openProfileByUserIdOrName(userId, name) {
    closePlayerContextMenu();
    closeChatMsgPopover();
    const uid = Number(userId) || 0;
    if (uid > 0) {
      showUserProfile(uid);
      return;
    }
    const cleanName = String(name || '').trim();
    if (!cleanName || cleanName === '访客') {
      showBanner('访客无个人主页');
      return;
    }
    for (const o of others.values()) {
      if (o.userId > 0 && String(o.name || '').trim().toLowerCase() === cleanName.toLowerCase()) {
        showUserProfile(o.userId);
        return;
      }
    }
    try {
      const r = await fetch(`/api/friends/search?q=${encodeURIComponent(cleanName)}`, { credentials: 'same-origin' }).then((x) => x.json());
      const hit = (r?.users || []).find((u) => String(u.name || '').toLowerCase() === cleanName.toLowerCase()) || r?.users?.[0];
      if (hit && hit.id) showUserProfile(hit.id);
      else showBanner('未查到该用户主页');
    } catch {
      showBanner('请先登录查看主页');
    }
  }

  function showRemotePlayerContextMenu(entry, clientX, clientY) {
    if (!entry) return;
    closeChatMsgPopover();
    _ctxMenuOpenAt = performance.now();
    playerCtxMenuEl.textContent = '';
    const isGuestTarget = !entry.userId && (!entry.name || entry.name === '访客');
    const dispName = isGuestTarget ? tr('访客') : entry.name;

    const head = el('div', 'pcm-head');
    head.appendChild(el('span', 'pcm-name', dispName));
    if (entry.patrol?.gd) head.appendChild(el('span', 'pcm-badge guardian', '🛡️ 校园卫士'));
    else if (isGuestTarget) head.appendChild(el('span', 'pcm-badge', '访客'));
    playerCtxMenuEl.appendChild(head);

    const addItem = (ico, label, cls, onClick) => {
      const b = el('button', `pcm-item ${cls || ''}`);
      b.type = 'button';
      b.append(el('span', 'pcm-ico', ico), el('span', 'pcm-lbl', label));
      b.onclick = (e) => {
        e.stopPropagation();
        closePlayerContextMenu();
        onClick();
      };
      playerCtxMenuEl.appendChild(b);
    };

    addItem('👤', '查看信息', '', async () => {
      if (entry.userId > 0) {
        showUserProfile(entry.userId);
        return;
      }
      if (isGuestTarget) {
        showBanner('该玩家为未登录访客，暂无个人主页信息');
        return;
      }
      try {
        const r = await fetch(`/api/friends/search?q=${encodeURIComponent(entry.name)}`, { credentials: 'same-origin' }).then((x) => x.json());
        const hit = (r?.users || []).find((u) => String(u.name || '').toLowerCase() === String(entry.name || '').toLowerCase()) || r?.users?.[0];
        if (hit && hit.id) showUserProfile(hit.id);
        else showBanner(`暂未查到「${entry.name}」的注册账号信息`);
      } catch {
        showBanner('查看信息失败，请先登录');
      }
    });

    addItem('💬', '密聊', '', () => {
      if (isGuestTarget) {
        showBanner('对方为未登录访客，暂时无法发送私聊');
        return;
      }
      openPrivateChatPrompt(entry.name);
    });

    addItem('🏷️', '举报 ID', 'danger', () => {
      openViolationReportModal({
        category: 'bad_id',
        targetName: isGuestTarget ? '' : entry.name,
        evidence: isGuestTarget ? '' : `举报玩家「${entry.name}」的 ID 存在违规内容：`,
      });
    });

    addItem('🎮', '举报作弊', 'danger', () => {
      openViolationReportModal({
        category: 'cheat',
        targetName: isGuestTarget ? '' : entry.name,
        evidence: isGuestTarget ? '' : `举报玩家「${entry.name}」在校园内存在异常/作弊行为：`,
      });
    });

    // 冬季雪景期间，点击在线同学菜单可直接扔雪球
    const snowOnNow = (getSnowEnabled ? !!getSnowEnabled() : settings.snowMode !== false) && activeCampusId === 'xueyuanlu';
    if (snowOnNow && typeof onThrowSnowballAtRemote === 'function') {
      addItem('❄️', '扔雪球', '', () => {
        onThrowSnowballAtRemote(entry);
      });
    }

    // 若为认证同学且在 1 人身位内且目标处于警报/吸烟状态，同步提供一键抓捕项
    if (isVerifiedBuaaNow() && patrolCtrl && entry.patrol && (entry.patrol.al || entry.patrol.sm)) {
      const d = Math.hypot((entry.wx || 0) - player.position.x, (entry.wz || 0) - player.position.z);
      if (d <= 2.6) {
        addItem('🚨', entry.patrol.sm ? '抓捕吸烟' : '抓捕违纪', 'arrest', () => {
          patrolCtrl.requestArrest(entry.id);
        });
      }
    }

    playerCtxMenuEl.hidden = false;
    const mw = 172;
    const mh = playerCtxMenuEl.offsetHeight || 190;
    const left = Math.max(10, Math.min(window.innerWidth - mw - 10, clientX + 10));
    const top = Math.max(10, Math.min(window.innerHeight - mh - 10, clientY - 12));
    playerCtxMenuEl.style.left = `${left}px`;
    playerCtxMenuEl.style.top = `${top}px`;
  }

  const _pickRay = new THREE.Raycaster();
  const _pickNdc = new THREE.Vector2();
  const _pickP0 = new THREE.Vector3();
  const _pickP1 = new THREE.Vector3();

  function findRemotePlayerAtScreen(clientX, clientY, { isTouch = false } = {}) {
    if (parallelWorldMode || photoModeActive || !others.size) return null;
    const cam = getCamera();
    if (!cam) return null;
    cam.updateMatrixWorld();
    const rect = overheadLayer?.getBoundingClientRect?.();
    const viewL = rect && rect.width >= 10 ? rect.left : 0;
    const viewT = rect && rect.height >= 10 ? rect.top : 0;
    const viewW = rect && rect.width >= 10 ? rect.width : (cachedOverheadW || window.innerWidth);
    const viewH = rect && rect.height >= 10 ? rect.height : (cachedOverheadH || window.innerHeight);
    if (viewW < 10 || viewH < 10) return null;
    const lx = clientX - viewL;
    const ly = clientY - viewT;

    // 1) 优先做精确 3D 射线拾取（命中角色本体或骑乘载具）
    _pickNdc.set((lx / viewW) * 2 - 1, -(ly / viewH) * 2 + 1);
    _pickRay.setFromCamera(_pickNdc, cam);
    const hits = _pickRay.intersectObjects(remoteGroup.children, true);
    if (hits.length) {
      let cur = hits[0].object;
      while (cur && cur !== remoteGroup) {
        for (const o of others.values()) {
          if (cur === o.mesh || (o.vehicleCtrl && cur === o.vehicleCtrl.group)) {
            return o;
          }
        }
        cur = cur.parent;
      }
    }

    // 2) 屏幕胶囊投影兜底拾取（正交 2.5D / 远景 / 手机手指点选零落空）
    let best = null;
    let bestScore = Infinity;
    for (const o of others.values()) {
      if (!o.inited || !o.mesh.visible) continue;
      const baseY = o.gy ?? 0.08;
      _pickP0.set(o.wx, baseY + 0.1, o.wz).project(cam);
      _pickP1.set(o.wx, baseY + 1.48, o.wz).project(cam);
      if (_pickP0.z > 1 || _pickP0.z < -1) continue;
      const x0 = (_pickP0.x * 0.5 + 0.5) * viewW;
      const yBot = (-_pickP0.y * 0.5 + 0.5) * viewH;
      const yTop = (-_pickP1.y * 0.5 + 0.5) * viewH;
      const cy = (yBot + yTop) * 0.5;
      const halfH = Math.max(isTouch ? 38 : 22, Math.abs(yBot - yTop) * (isTouch ? 0.68 : 0.58));
      const halfW = Math.max(isTouch ? 34 : 18, halfH * (isTouch ? 0.78 : 0.65));
      const dx = Math.abs(lx - x0);
      const dy = Math.abs(ly - cy);
      if (dx <= halfW && dy <= halfH) {
        const sc = Math.hypot(dx, dy);
        if (sc < bestScore) { bestScore = sc; best = o; }
      }
    }
    return best;
  }

  function openRemoteProfile(entry) {
    if (!entry) return false;
    openProfileByUserIdOrName(entry.userId, entry.name);
    return true;
  }

  function tryPickRemotePlayer(clientX, clientY, opts) {
    const hit = findRemotePlayerAtScreen(clientX, clientY, opts);
    if (!hit) return false;
    openProfileByUserIdOrName(hit.userId, hit.name);
    return true;
  }

  function showBugReportModal(initialTab = '') {
    if (modalOpen && activeModalKind === 'bug' && !initialTab) {
      closeModal();
      return;
    }
    trackFeature('ui_bug_report');
    closeSettingsDropdown();
    closeLangDropdown();
    openModal((card) => {
      card.classList.add('bug-modal-card', 'cocreate-v2');

      let activeView = initialTab === 'history'
        ? 'history'
        : (initialTab === 'submit' ? 'submit' : (bugUnreadCount > 0 ? 'history' : 'submit'));
      let activeMode = initialTab === 'material' ? 'material' : (initialTab === 'suggest' ? 'suggest' : 'bug');

      // 极简单行顶栏：左侧标题/返回 + 右侧轻量「我的记录」胶囊 + 关闭按钮（不用 h3，彻底避开旧像素弹窗 h3 边框）
      const head = el('div', 'cc-head');
      const headTitle = el('button', 'cc-title-btn', tr('共创'));
      headTitle.type = 'button';
      const headRight = el('div', 'cc-head-right');
      const btnHist = el('button', 'cc-hist-pill');
      btnHist.type = 'button';
      const btnHistLbl = el('span', null, tr('我的记录'));
      const tabHistBadge = el('span', 'bug-tab-badge');
      tabHistBadge.hidden = true;
      btnHist.append(btnHistLbl, tabHistBadge);
      const btnClose = el('button', 'cc-close-btn', '×');
      btnClose.type = 'button';
      btnClose.setAttribute('aria-label', tr('关闭'));
      btnClose.onclick = closeModal;
      headRight.append(btnHist, btnClose);
      head.append(headTitle, headRight);
      card.appendChild(head);

      const paneSubmit = el('div', 'bug-pane cc-pane-submit');
      const paneHist = el('div', 'bug-pane cc-pane-hist');
      card.append(paneSubmit, paneHist);

      // 唯一一行完美 3 等分分段切换器（报 BUG / 提建议 / 传实拍）
      const modeRow = el('div', 'cocreate-modes cc-seg');
      const btnModeBug = el('button', 'cocreate-mode-btn', tr('🐛 报 BUG'));
      btnModeBug.type = 'button';
      const btnModeSug = el('button', 'cocreate-mode-btn', tr('💡 提建议'));
      btnModeSug.type = 'button';
      const btnModeMat = el('button', 'cocreate-mode-btn', tr('📷 传实拍'));
      btnModeMat.type = 'button';
      modeRow.append(btnModeBug, btnModeSug, btnModeMat);
      paneSubmit.appendChild(modeRow);

      const curZone = (typeof getZoneName === 'function' && player?.position)
        ? (getZoneName(player.position.x, player.position.z) || '')
        : '';
      const curPosX = player?.position ? Number(player.position.x.toFixed(2)) : null;
      const curPosY = player?.position ? Number(player.position.y.toFixed(2)) : null;
      const curPosZ = player?.position ? Number(player.position.z.toFixed(2)) : null;
      const curYaw = typeof player?.yaw === 'number' ? Number(player.yaw.toFixed(3)) : null;
      const curPos = curPosX != null && curPosZ != null
        ? `${curPosX.toFixed(1)}, ${curPosZ.toFixed(1)}`
        : '';
      const curVp = `${window.innerWidth}×${window.innerHeight}`;
      const bugTouchUI = isMobileTouchUI();

      // ---- 视图 A: 报 BUG / 提建议（1 个输入框 + 整块可点上传条，零废话选项） ----
      const bugWrap = el('div', 'cocreate-sub');
      const bugImgs = [];

      const taWrap = el('div', 'cc-ta-wrap');
      const ta = el('textarea', 'bug-textarea cc-textarea');
      ta.maxLength = 1500;
      ta.rows = 4;
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      ta.addEventListener('keyup', (e) => e.stopPropagation());
      const cntEl = el('span', 'cc-char-float', '');
      cntEl.hidden = true;
      ta.oninput = () => {
        const len = ta.value.length;
        cntEl.hidden = len < 1200;
        if (len >= 1200) cntEl.textContent = `${len}/1500`;
      };
      taWrap.append(ta, cntEl);
      bugWrap.appendChild(taWrap);

      const upBox = el('div', 'bug-upload-box cc-drop');
      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.accept = 'image/*';
      fileInp.multiple = true;
      fileInp.hidden = true;
      const upTrigger = el('button', 'cc-drop-trigger');
      upTrigger.type = 'button';
      const upHint = el('span', 'cc-drop-txt', tr('+ 添加截图（选填，最多 3 张）'));
      upTrigger.appendChild(upHint);
      upTrigger.onclick = () => fileInp.click();
      const thumbsEl = el('div', 'bug-thumbs cc-thumbs');
      upBox.append(upTrigger, thumbsEl, fileInp);
      bugWrap.appendChild(upBox);

      const collectBugDiagMeta = () => {
        let bundleHash = '';
        try {
          const sc = Array.from(document.querySelectorAll('script[src]')).find((s) => /app\.[0-9a-f]+\.js|main\.js/i.test(s.getAttribute('src') || ''));
          if (sc) bundleHash = String(sc.getAttribute('src') || '').split('/').pop().split('?')[0].slice(0, 48);
        } catch {}
        let sceneMode = 'campus';
        let communityState = null;
        try {
          if (virtualCommunity && typeof virtualCommunity.isOpen === 'function' && virtualCommunity.isOpen()) {
            sceneMode = 'community';
            const st = virtualCommunity.debug?.getState?.();
            if (st && typeof st === 'object') {
              communityState = {
                view: String(st.view || '').slice(0, 24),
                clubId: Number(st.clubId || 0) || 0,
                clubName: String(st.clubName || '').slice(0, 32),
                spaceMode: String(st.spaceMode || '').slice(0, 16),
                editing: !!st.editing,
              };
            }
          } else if (window.__campusShooter?.isActive?.()) {
            sceneMode = 'shooter';
          } else if (player?.position && player.position.x > 1100) {
            sceneMode = 'interior';
          }
        } catch {}
        let vehicle = 'foot';
        try {
          if (player?.vehicle) {
            if (player.vehicle.isPassenger) vehicle = 'passenger';
            else if (player.vehicle.isCar) vehicle = `car:${player.vehicle.carKind || 'sedan'}`;
            else if (player.vehicle.isScooter) vehicle = 'scooter';
            else vehicle = 'bike';
          }
        } catch {}
        const openUi = [];
        try {
          if (bladeEls.profile?.classList.contains('open')) openUi.push('profile');
          if (bladeEls.friends?.classList.contains('open')) openUi.push('friends');
          if (settingsDropdown?.classList.contains('open')) openUi.push('settings');
          if (isXiaoxiaoOpen()) openUi.push('xiaoxiao');
          if (forumDrawer?.classList.contains('open')) openUi.push('forum');
          if (document.getElementById('map')?.classList.contains('open')) openUi.push('map');
        } catch {}
        return {
          zone: curZone,
          pos: curPos,
          posY: curPosY,
          viewport: curVp,
          dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
          device: typeof getDeviceType === 'function' ? getDeviceType() : '',
          orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
          quality: getQuality ? getQuality() : (settings.quality || ''),
          viewMode: getViewMode ? getViewMode() : (settings.viewMode || ''),
          projection: getProjection ? getProjection() : (settings.projection || ''),
          lang: getLang(),
          appVersion: String(window.__CAMPUS_VERSION__?.version || '').slice(0, 24),
          bundleHash,
          sceneMode,
          communityState,
          vehicle,
          action: String(player?.activeAction || '').slice(0, 24),
          openUi,
          wsOnline: Boolean(typeof ws !== 'undefined' && ws && ws.readyState === 1),
          ua: navigator.userAgent || '',
          jsErrors: bugDiagJsErrors.slice(-BUG_DIAG_MAX_JS),
          apiFails: bugDiagApiFails.slice(-BUG_DIAG_MAX_API),
        };
      };
      paneSubmit.appendChild(bugWrap);

      // ---- 视图 B: 传实拍（一句话提示 + 一大块可点拍照/选图区 + 轻巧一行补充） ----
      const matWrap = el('div', 'cocreate-sub');
      matWrap.hidden = true;
      const matImgs = [];

      const matTip = el('div', 'cc-mat-tip', `📍 ${curZone || '当前校园'} · 站在对应位置上传实拍，勿含隐私涉密`);
      matWrap.appendChild(matTip);

      const matUpBox = el('div', 'bug-upload-box cc-drop cc-drop-lg');
      const matFileInp = document.createElement('input');
      matFileInp.type = 'file';
      matFileInp.accept = 'image/*';
      matFileInp.multiple = true;
      matFileInp.hidden = true;
      const matTrigger = el('button', 'cc-drop-trigger cc-drop-hero');
      matTrigger.type = 'button';
      const matHeroIco = el('span', 'cc-hero-ico', '📷');
      const matUpHint = el('span', 'cc-drop-txt', tr('点这里选择现场照片（最多 9 张）'));
      matTrigger.append(matHeroIco, matUpHint);
      matTrigger.onclick = () => matFileInp.click();
      const matThumbsEl = el('div', 'bug-thumbs cc-thumbs');
      matUpBox.append(matTrigger, matThumbsEl, matFileInp);
      matWrap.appendChild(matUpBox);

      const matTa = el('input', 'cc-mat-input');
      matTa.type = 'text';
      matTa.maxLength = 300;
      matTa.placeholder = tr('简单写一下地点或建筑名（选填）');
      matTa.addEventListener('keydown', (e) => e.stopPropagation());
      matTa.addEventListener('keyup', (e) => e.stopPropagation());
      matWrap.appendChild(matTa);
      paneSubmit.appendChild(matWrap);

      const errEl = el('div', 'bug-err');
      paneSubmit.appendChild(errEl);

      function renderBugThumbs() {
        thumbsEl.textContent = '';
        const left = 3 - bugImgs.length;
        upHint.textContent = bugImgs.length
          ? (left > 0 ? tr(`+ 继续添加截图（${bugImgs.length}/3）`) : tr('已选满 3 张截图'))
          : tr(bugTouchUI ? '+ 添加截图（选填，最多 3 张）' : '+ 添加截图（选填，可点选或粘贴）');
        upTrigger.disabled = bugImgs.length >= 3;
        bugImgs.forEach((src, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = src;
          im.alt = `附图 ${idx + 1}`;
          const del = el('button', 'bug-thumb-del', '×');
          del.type = 'button';
          del.setAttribute('aria-label', '删除图片');
          del.onclick = (e) => { e.stopPropagation(); bugImgs.splice(idx, 1); renderBugThumbs(); };
          item.append(im, del);
          thumbsEl.appendChild(item);
        });
      }

      function renderMatThumbs() {
        matThumbsEl.textContent = '';
        matUpBox.classList.toggle('has-imgs', matImgs.length > 0);
        matUpHint.textContent = matImgs.length
          ? (matImgs.length < 9 ? tr(`+ 继续添加照片（${matImgs.length}/9）`) : tr('已选满 9 张照片'))
          : tr('点这里选择现场照片（最多 9 张）');
        matTrigger.disabled = matImgs.length >= 9;
        matImgs.forEach((src, idx) => {
          const item = el('div', 'bug-thumb');
          const im = document.createElement('img');
          im.src = src;
          im.alt = `素材照片 ${idx + 1}`;
          const del = el('button', 'bug-thumb-del', '×');
          del.type = 'button';
          del.setAttribute('aria-label', '删除图片');
          del.onclick = (e) => { e.stopPropagation(); matImgs.splice(idx, 1); renderMatThumbs(); };
          item.append(im, del);
          matThumbsEl.appendChild(item);
        });
      }

      async function addBugImageFiles(fileList) {
        errEl.textContent = '';
        for (const f of Array.from(fileList || [])) {
          if (bugImgs.length >= 3) {
            errEl.textContent = tr('最多上传 3 张截图');
            break;
          }
          try {
            const dataUrl = await compressBugImageFile(f);
            bugImgs.push(dataUrl);
          } catch (e) {
            errEl.textContent = tr(e?.message || '图片处理失败');
          }
        }
        renderBugThumbs();
      }

      async function addMatImageFiles(fileList) {
        errEl.textContent = '';
        for (const f of Array.from(fileList || [])) {
          if (matImgs.length >= 9) {
            errEl.textContent = tr('最多上传 9 张照片');
            break;
          }
          try {
            const dataUrl = await compressBugImageFile(f, { maxDataLen: 700 * 1024, maxDim: 1400, quality: 0.82 });
            matImgs.push(dataUrl);
          } catch (e) {
            errEl.textContent = tr(e?.message || '图片处理失败');
          }
        }
        renderMatThumbs();
      }

      fileInp.onchange = () => {
        if (fileInp.files && fileInp.files.length) addBugImageFiles(fileInp.files);
        fileInp.value = '';
      };
      upBox.ondragover = (e) => { e.preventDefault(); upBox.classList.add('dragover'); };
      upBox.ondragleave = () => upBox.classList.remove('dragover');
      upBox.ondrop = (e) => {
        e.preventDefault();
        upBox.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) addBugImageFiles(e.dataTransfer.files);
      };

      matFileInp.onchange = () => {
        if (matFileInp.files && matFileInp.files.length) addMatImageFiles(matFileInp.files);
        matFileInp.value = '';
      };
      matUpBox.ondragover = (e) => { e.preventDefault(); matUpBox.classList.add('dragover'); };
      matUpBox.ondragleave = () => matUpBox.classList.remove('dragover');
      matUpBox.ondrop = (e) => {
        e.preventDefault();
        matUpBox.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) addMatImageFiles(e.dataTransfer.files);
      };

      const onPaste = (e) => {
        if (activeView !== 'submit') return;
        const items = e.clipboardData?.items;
        if (!items) return;
        const pasted = [];
        for (const it of items) {
          if (it.type && it.type.startsWith('image/')) {
            const f = it.getAsFile();
            if (f) pasted.push(f);
          }
        }
        if (pasted.length) {
          e.preventDefault();
          if (activeMode === 'material') addMatImageFiles(pasted);
          else addBugImageFiles(pasted);
        }
      };
      window.addEventListener('paste', onPaste);
      onModalCleanup(() => {
        window.removeEventListener('paste', onPaste);
        activeBugHistoryRefresh = null;
      });

      // 极简底栏：左侧低调举报链接 + 右侧大号提交按钮
      const acts = el('div', 'bug-actions cc-footer');
      const btnRepLink = el('button', 'cc-report-link', tr('🚨 举报违规'));
      btnRepLink.type = 'button';
      btnRepLink.onclick = () => openViolationReportModal({ category: 'cheat' });
      const btnSubmit = el('button', 'btn primary cc-submit-btn', '提交');
      btnSubmit.type = 'button';

      function syncModeUI() {
        errEl.textContent = '';
        btnModeBug.classList.toggle('on', activeMode === 'bug');
        btnModeSug.classList.toggle('on', activeMode === 'suggest');
        btnModeMat.classList.toggle('on', activeMode === 'material');
        bugWrap.hidden = activeMode === 'material';
        matWrap.hidden = activeMode !== 'material';
        if (activeMode === 'bug') {
          ta.placeholder = tr('遇到什么问题了？简单写下经过就行…');
          btnSubmit.textContent = tr('提交反馈');
        } else if (activeMode === 'suggest') {
          ta.placeholder = tr('想加什么新功能或优化哪里？直接写下来…');
          btnSubmit.textContent = tr('提交建议');
        } else {
          btnSubmit.textContent = tr('上传实拍');
        }
      }

      btnModeBug.onclick = () => { activeMode = 'bug'; syncModeUI(); requestAnimationFrame(() => ta.focus()); };
      btnModeSug.onclick = () => { activeMode = 'suggest'; syncModeUI(); requestAnimationFrame(() => ta.focus()); };
      btnModeMat.onclick = () => { activeMode = 'material'; syncModeUI(); };

      btnSubmit.onclick = async () => {
        errEl.textContent = '';
        if (activeMode === 'material') {
          if (!matImgs.length) {
            errEl.textContent = tr('请先选择至少 1 张照片');
            return;
          }
          btnSubmit.disabled = true;
          btnSubmit.textContent = tr('上传中…');
          try {
            const res = await api('/api/materials', {
              zone: curZone,
              posX: curPosX,
              posY: curPosY,
              posZ: curPosZ,
              yaw: curYaw,
              description: matTa.value.trim(),
              images: matImgs,
            });
            if (res?.id && res?.receiptToken) {
              saveMatReceipt(res.id, res.receiptToken);
            }
            matTa.value = '';
            matImgs.length = 0;
            renderMatThumbs();
            btnSubmit.disabled = false;
            syncModeUI();
            showBanner(`✅ 实拍已提交，审核通过后会在这里通知你`);
            await switchView('history', true);
          } catch (e) {
            errEl.textContent = e?.message || tr('提交失败，请稍后重试');
            btnSubmit.disabled = false;
            syncModeUI();
          }
          return;
        }

        const isSug = activeMode === 'suggest';
        const text = ta.value.trim();
        if (text.length < 4) {
          errEl.textContent = tr('请再多写几个字（至少 4 字）');
          ta.focus();
          return;
        }
        btnSubmit.disabled = true;
        btnSubmit.textContent = tr('提交中…');
        try {
          const payload = {
            category: isSug ? '提交建议' : '提交BUG',
            content: text,
            images: bugImgs,
            meta: !isSug ? collectBugDiagMeta() : { zone: curZone, pos: curPos, viewport: curVp },
          };
          const res = await api('/api/bug-report', payload);
          if (res?.id && res?.receiptToken) {
            saveBugReceipt(res.id, res.receiptToken);
          }
          ta.value = '';
          cntEl.hidden = true;
          bugImgs.length = 0;
          renderBugThumbs();
          btnSubmit.disabled = false;
          syncModeUI();
          showBanner(`✅ 已收到你的${isSug ? '建议' : '反馈'}，处理后会通知你`);
          await switchView('history', true);
        } catch (e) {
          errEl.textContent = e?.message || tr('提交失败，请稍后重试');
          btnSubmit.disabled = false;
          syncModeUI();
        }
      };
      acts.append(btnRepLink, btnSubmit);
      paneSubmit.appendChild(acts);
      renderBugThumbs();
      renderMatThumbs();
      syncModeUI();

      // ---- 极简「我的记录」视图 ----
      const histListEl = el('div', 'bug-hist-list');
      paneHist.appendChild(histListEl);

      function syncHistTabBadge() {
        const cnt = bugHistoryCache.length;
        btnHistLbl.textContent = activeView === 'history'
          ? tr('发起共创')
          : (cnt > 0 ? `${tr('我的记录')} (${cnt})` : tr('我的记录'));
        if (bugUnreadCount > 0 && activeView !== 'history') {
          tabHistBadge.hidden = false;
          tabHistBadge.textContent = String(bugUnreadCount);
        } else {
          tabHistBadge.hidden = true;
          tabHistBadge.textContent = '';
        }
      }

      function renderHistoryList(items, loading = false, errMsg = '') {
        histListEl.textContent = '';
        syncHistTabBadge();
        if (loading) {
          histListEl.appendChild(el('div', 'bug-hist-empty', '正在加载…'));
          return;
        }
        if (errMsg) {
          histListEl.appendChild(el('div', 'bug-hist-empty', errMsg));
          return;
        }
        const list = Array.isArray(items) ? items : [];
        if (!list.length) {
          histListEl.appendChild(el('div', 'bug-hist-empty', '还没有提交记录'));
          return;
        }
        const stMeta = (item) => {
          if (item.kind === 'material') {
            if (item.status === 'approved') return { cls: 'approved', txt: '已采纳' };
            if (item.status === 'todo') return { cls: 'todo', txt: '已排期' };
            if (item.status === 'rejected') return { cls: 'rejected', txt: '未通过' };
            return { cls: 'pending', txt: '审核中' };
          }
          if (item.status === 'resolved') return { cls: 'resolved', txt: '已处理' };
          if (item.status === 'todo') return { cls: 'todo', txt: '已排期' };
          if (item.status === 'ignored') return { cls: 'ignored', txt: '已阅' };
          return { cls: 'open', txt: '处理中' };
        };
        for (const item of list) {
          const isMat = item.kind === 'material';
          const isSug = item.kind === 'suggest';
          const cardIt = el('div', `bug-hist-item${item.hasUnreadReply ? ' unread' : ''}`);
          const top = el('div', 'bug-hist-top');
          const left = el('div', 'bug-hist-id');
          left.append(el('span', null, isMat ? '📷 实拍' : (isSug ? '💡 建议' : '🐛 BUG')));
          const st = stMeta(item);
          left.append(el('span', `bug-hist-status ${st.cls}`, st.txt));
          if (item.rewardedBounce) left.append(el('span', 'bug-hist-status approved', '🦘 +30s弹跳'));
          if (item.rewardedPoint) left.append(el('span', 'bug-hist-status pending', '⭐ +1积分'));
          if (item.hasUnreadReply) left.append(el('span', 'bug-hist-new', '新回复'));
          const right = el('span', 'bug-hist-time', fmtBugTime(item.created));
          top.append(left, right);
          cardIt.appendChild(top);

          if (isMat) {
            if (item.zone) cardIt.appendChild(el('div', 'bug-hist-loc', `📍 ${item.zone}`));
            if (item.description) cardIt.appendChild(el('div', 'bug-hist-content', item.description));
          } else {
            cardIt.appendChild(el('div', 'bug-hist-content', item.content));
          }

          if (Array.isArray(item.imageUrls) && item.imageUrls.length) {
            const imgWrap = el('div', 'bug-hist-imgs');
            for (const u of item.imageUrls) {
              const im = document.createElement('img');
              im.src = u;
              im.alt = isMat ? '实拍照片' : '附图';
              im.onclick = () => openBugImgLightbox(u);
              imgWrap.appendChild(im);
            }
            cardIt.appendChild(imgWrap);
          }

          if (isMat) {
            if (item.status !== 'pending' || item.reviewNote) {
              const repBox = el('div', 'bug-hist-replies');
              const rItem = el('div', 'bug-hist-reply');
              const noteTxt = item.reviewNote || (item.status === 'approved' ? '已采纳，感谢参与校园共创！' : '本次未通过，欢迎换角度重拍提交。');
              rItem.appendChild(el('div', 'bug-hist-reply-body', `回复：${noteTxt}`));
              repBox.appendChild(rItem);
              cardIt.appendChild(repBox);
            }
          } else {
            const reps = Array.isArray(item.replies) ? item.replies : [];
            if (reps.length) {
              const repBox = el('div', 'bug-hist-replies');
              for (const rp of reps) {
                const rItem = el('div', 'bug-hist-reply');
                rItem.appendChild(el('div', 'bug-hist-reply-body', `回复：${rp.content}`));
                repBox.appendChild(rItem);
              }
              cardIt.appendChild(repBox);
            }
          }
          histListEl.appendChild(cardIt);
        }
      }

      async function loadAndRenderHistory(markRead = true) {
        renderHistoryList(bugHistoryCache, !bugHistoryCache.length);
        try {
          const data = await fetchMyBugReports({ silent: false });
          const unreadBugIds = (data.list || []).filter((x) => x.kind !== 'material' && x.hasUnreadReply).map((x) => x.id);
          const unreadMatIds = (data.list || []).filter((x) => x.kind === 'material' && x.hasUnreadReply).map((x) => x.id);
          renderHistoryList(data.list || [], false);
          if (markRead && (unreadBugIds.length || unreadMatIds.length)) {
            await markMyBugRepliesRead(unreadBugIds, unreadMatIds);
            syncHistTabBadge();
          }
        } catch (e) {
          renderHistoryList([], false, e?.message || tr('加载记录失败'));
        }
      }

      activeBugHistoryRefresh = () => {
        if (activeView === 'history') loadAndRenderHistory(true);
        else fetchMyBugReports({ silent: true }).then(() => syncHistTabBadge());
      };

      async function switchView(nextView, forceReload = false) {
        activeView = nextView === 'history' ? 'history' : 'submit';
        paneSubmit.hidden = activeView !== 'submit';
        paneHist.hidden = activeView !== 'history';
        headTitle.textContent = activeView === 'history' ? tr('← 返回') : tr('共创');
        headTitle.classList.toggle('is-back', activeView === 'history');
        syncHistTabBadge();
        if (activeView === 'history') {
          await loadAndRenderHistory(true);
        } else {
          if (forceReload) await fetchMyBugReports({ silent: true });
          syncHistTabBadge();
          if (activeMode !== 'material') requestAnimationFrame(() => ta.focus());
        }
      }

      headTitle.onclick = () => { if (activeView === 'history') switchView('submit'); };
      btnHist.onclick = () => { switchView(activeView === 'history' ? 'submit' : 'history'); };

      syncHistTabBadge();
      if (activeView === 'history') {
        switchView('history', true);
      } else {
        switchView('submit', false);
        fetchMyBugReports({ silent: true }).then(() => syncHistTabBadge());
      }
    }, 'bug');
  }

  if (btnBugReport) {
    btnBugReport.onclick = (e) => {
      e.stopPropagation();
      showBugReportModal();
    };
  }

  if (btnForum) {
    btnForum.onclick = () => {
      if (isForumOpen()) closeForumDrawer();
      else openForumDrawerSafe();
    };
  }

  // 顶栏引导小气泡统一排布管理（社区「小游戏在这里」/ 设置「调视角和透视方式」/ 共创「提交BUG/建议/共创校园」，阶梯错层零遮挡）
  const dockGuideItems = [
    {
      btn: btnForum,
      tipEl: document.getElementById('forum-minigame-tip'),
      goBtn: document.getElementById('forum-minigame-tip-go'),
      closeBtn: document.getElementById('forum-minigame-tip-close'),
      storageKey: 'campus3d_hide_forum_game_tip_v2',
      onGo: () => {
        trackFeature('ui_minigame_tip');
        if (!isForumOpen()) openForumDrawerSafe();
      },
    },
    {
      btn: btnBugReport,
      tipEl: document.getElementById('cocreate-guide-tip'),
      goBtn: document.getElementById('cocreate-guide-tip-go'),
      closeBtn: document.getElementById('cocreate-guide-tip-close'),
      storageKey: 'campus3d_hide_cocreate_guide_tip_v2',
      onGo: () => {
        trackFeature('ui_cocreate_tip');
        showBugReportModal();
      },
    },
    {
      btn: btnSettings,
      tipEl: document.getElementById('settings-view-tip'),
      goBtn: document.getElementById('settings-view-tip-go'),
      closeBtn: document.getElementById('settings-view-tip-close'),
      storageKey: 'campus3d_hide_settings_view_tip_v2',
      onGo: () => {
        trackFeature('ui_settings_tip');
        showSettings(false);
      },
    },
  ];
  function layoutDockGuideBubbles() {
    const visible = dockGuideItems.filter((it) => it.tipEl && !it.tipEl.hidden && it.btn);
    if (!visible.length) return;
    const isNarrow = window.innerWidth <= 520;
    const baseGap = isNarrow ? 7 : 9;
    const rowStep = isNarrow ? 30 : 34;
    const vw = window.innerWidth || 1280;
    visible.forEach((it, slot) => {
      const tipEl = it.tipEl;
      const btnRect = it.btn.getBoundingClientRect();
      if (!btnRect || btnRect.width <= 0) return;
      const op = tipEl.offsetParent || hudDockEl || document.body;
      const opRect = op.getBoundingClientRect();
      const tipW = tipEl.offsetWidth || 120;
      const targetTopVp = btnRect.bottom + baseGap + slot * rowStep;
      const desiredRightVp = Math.min(vw - 8, btnRect.right + 4);
      const desiredLeftVp = Math.max(8, Math.min(vw - 8 - tipW, desiredRightVp - tipW));
      const btnCenterVp = btnRect.left + btnRect.width / 2;
      const arrowX = Math.max(10, Math.min(tipW - 10, Math.round(btnCenterVp - desiredLeftVp)));
      const stemH = slot > 0 ? Math.max(0, Math.round(targetTopVp - btnRect.bottom - 5)) : 0;
      tipEl.style.setProperty('--tip-left', `${Math.round(desiredLeftVp - opRect.left)}px`);
      tipEl.style.setProperty('--tip-top', `${Math.round(targetTopVp - opRect.top)}px`);
      tipEl.style.setProperty('--arrow-x', `${arrowX}px`);
      tipEl.style.setProperty('--stem-h', `${stemH}px`);
    });
  }
  for (const it of dockGuideItems) {
    if (it.tipEl) it.tipEl.hidden = true;
  }
  const dockGuideQueue = dockGuideItems.filter((it) => {
    if (!it.tipEl) return false;
    try { return localStorage.getItem(it.storageKey) !== '1'; } catch { return true; }
  });
  let dockGuideIdx = -1;
  let dockGuideTimer = null;

  function dismissCurrentDockGuide(advance = true, persistDismiss = false) {
    if (dockGuideTimer) { clearTimeout(dockGuideTimer); dockGuideTimer = null; }
    const cur = dockGuideIdx >= 0 ? dockGuideQueue[dockGuideIdx] : null;
    if (cur && cur.tipEl) {
      cur.tipEl.hidden = true;
      // 仅当用户主动点击关闭或点击前往时才记住永久隐藏；5 秒超时自动消失不写永久关闭标记，刷新后仍可顺延提示
      if (persistDismiss) {
        try { localStorage.setItem(cur.storageKey, '1'); } catch {}
      }
    }
    if (advance) showNextDockGuide();
  }

  function showNextDockGuide() {
    if (dockGuideTimer) { clearTimeout(dockGuideTimer); dockGuideTimer = null; }
    dockGuideIdx += 1;
    while (dockGuideIdx < dockGuideQueue.length) {
      const it = dockGuideQueue[dockGuideIdx];
      let done = false;
      try { done = localStorage.getItem(it.storageKey) === '1'; } catch {}
      if (!done && it.tipEl) {
        it.tipEl.hidden = false;
        requestAnimationFrame(() => layoutDockGuideBubbles());
        dockGuideTimer = setTimeout(() => {
          dismissCurrentDockGuide(true, false);
        }, 5000);
        return;
      }
      dockGuideIdx += 1;
    }
  }

  for (const it of dockGuideItems) {
    if (!it.tipEl) continue;
    it.tipEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (it.closeBtn) {
      it.closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dockGuideQueue[dockGuideIdx] === it) {
          dismissCurrentDockGuide(true, true);
        } else {
          it.tipEl.hidden = true;
          try { localStorage.setItem(it.storageKey, '1'); } catch {}
        }
      });
    }
    if (it.goBtn) {
      it.goBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dockGuideQueue[dockGuideIdx] === it) dismissCurrentDockGuide(true, true);
        else {
          it.tipEl.hidden = true;
          try { localStorage.setItem(it.storageKey, '1'); } catch {}
        }
        it.onGo();
      });
    }
  }
  if (dockGuideQueue.length) {
    const startDockGuideSeq = () => {
      if (dockGuideIdx >= 0) return;
      showNextDockGuide();
    };
    const isBootDone = () => {
      if (window.__campusBootReady) return true;
      const el = document.getElementById('boot-loader');
      return !el || el.classList.contains('done');
    };
    if (!isBootDone()) {
      const waitBoot = setInterval(() => {
        if (isBootDone()) {
          clearInterval(waitBoot);
          setTimeout(startDockGuideSeq, 400);
        }
      }, 200);
    } else {
      setTimeout(startDockGuideSeq, 400);
    }
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => layoutDockGuideBubbles()).catch(() => {});
  }
  window.addEventListener('resize', () => layoutDockGuideBubbles(), { passive: true });
  if (fdCloseBtn) fdCloseBtn.onclick = closeForumDrawer;
  if (fdRefreshBtn) {
    fdRefreshBtn.onclick = () => {
      refreshForumCounts().then(() => renderForumDrawer());
    };
  }
  if (forumDrawer) {
    // 阻止论坛面板内的滚动与拖拽指针透传给底层 3D 场景相机
    for (const evt of ['pointerdown', 'pointermove', 'wheel']) {
      forumDrawer.addEventListener(evt, (e) => e.stopPropagation());
    }
  }
  if (settingsDropdown) {
    syncCamPillsUI();
    settingsDropdown.addEventListener('pointerdown', (e) => e.stopPropagation());
    settingsDropdown.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    if (pillViewMode) {
      pillViewMode.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getViewMode ? getViewMode() : settings.viewMode;
        const next = sideEl
          ? (sideEl.dataset.side === 'right' ? 'free' : 'iso25d')
          : (cur === 'free' ? 'iso25d' : 'free');
        settings.viewMode = next;
        saveSettings();
        if (setViewMode) setViewMode(next, false);
        syncCamPillsUI();
      };
    }
    if (pillProjection) {
      pillProjection.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getProjection ? getProjection() : settings.projection;
        const next = sideEl
          ? (sideEl.dataset.side === 'right' ? 'persp' : 'ortho')
          : (cur === 'persp' ? 'ortho' : 'persp');
        settings.projection = next;
        saveSettings();
        if (setProjection) setProjection(next, false);
        syncCamPillsUI();
      };
    }
    if (pillClickMove) {
      pillClickMove.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const cur = getClickMove ? !!getClickMove() : !!settings.clickMove;
        const next = sideEl ? (sideEl.dataset.side === 'right') : !cur;
        settings.clickMove = next;
        saveSettings();
        if (setClickMove) setClickMove(next, false);
        syncCamPillsUI();
      };
    }
    if (pillUiVisible) {
      pillUiVisible.onclick = (e) => {
        e.stopPropagation();
        const sideEl = e.target.closest('[data-side]');
        const wantPhoto = sideEl ? (sideEl.dataset.side === 'right') : !photoModeActive;
        setPhotoMode(wantPhoto);
      };
    }
    if (btnPhotoDockEl) {
      btnPhotoDockEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setPhotoMode(!photoModeActive);
      });
    }
    // 照相模式退出监听：再点底部照相键 / Esc 退出（输入聊天、做动作或点击底部交互键均不会误退）
    window.addEventListener('keydown', (e) => {
      if (!photoModeActive) return;
      if (e.key !== 'Escape') return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) {
        ae.blur();
        return;
      }
      setPhotoMode(false);
    }, true);
    window.addEventListener('pointerdown', (e) => {
      if (!isSettingsOpen()) return;
      const t = e.target;
      if (settingsDropdown.contains(t) || (btnSettings && btnSettings.contains(t))) return;
      settingsClosedAtPointerMs = performance.now();
      closeSettingsDropdown();
    }, true);
  }

  if (btnLang && langDropdown) {
    syncLangUI();
    btnLang.onclick = (e) => {
      e.stopPropagation();
      const willOpen = !langDropdown.classList.contains('open');
      if (willOpen) {
        closeCamDropdown();
        syncLangUI();
        langDropdown.classList.add('open');
        btnLang.setAttribute('aria-expanded', 'true');
      } else {
        langDropdown.classList.remove('open');
        btnLang.setAttribute('aria-expanded', 'false');
      }
      syncDockActive();
    };
    langDropdown.addEventListener('click', (e) => {
      const opt = e.target.closest('.lang-opt[data-lang]');
      if (!opt) return;
      e.stopPropagation();
      const chosen = opt.dataset.lang;
      closeLangDropdown();
      if (chosen && chosen !== getLang()) {
        switchCampusLang(chosen);
      }
    });
    window.addEventListener('pointerdown', (e) => {
      if (!langDropdown.classList.contains('open')) return;
      const t = e.target;
      if (langDropdown.contains(t) || btnLang.contains(t)) return;
      closeLangDropdown();
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && langDropdown.classList.contains('open')) {
        closeLangDropdown();
      }
    });
  }

  // ==================================================
  // 3. 左上角小地图下方时钟条已按用户要求移除（仅保留存在元素时的兼容更新）
  // ==================================================
  {
    const clkEl = document.getElementById('clk');
    const dateEl = document.getElementById('date');
    const wkEl = document.getElementById('wk');
    if (clkEl || dateEl || wkEl) {
      const WK = '日一二三四五六';
      const pad = (n) => String(n).padStart(2, '0');
      const tickClock = () => {
        const d = new Date();
        if (clkEl) clkEl.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        if (dateEl) dateEl.textContent = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
        if (wkEl) wkEl.textContent = `星期${WK[d.getDay()]}`;
      };
      tickClock();
      setInterval(tickClock, 1000);
    }
  }

  // ==================================================
  // 4. 3D 实时多人联机（/__online WebSocket）+ 头顶气泡与举牌投影
  // ==================================================
  const remoteGroup = new THREE.Group();
  remoteGroup.name = 'Online_Remote_Players';
  scene.add(remoteGroup);
  const REMOTE_DETAIL_DISTANCE_SQ = 85 * 85;
  const hideRemoteOverhead = (remote) => {
    const wrap = remote.domEl?.wrap;
    if (wrap && wrap.style.display !== 'none') wrap.style.display = 'none';
  };
  const isRemoteBeyondDetailRange = (wx, wz) => {
    if (!player?.position) return false;
    const dx = wx - player.position.x;
    const dz = wz - player.position.z;
    return dx * dx + dz * dz > REMOTE_DETAIL_DISTANCE_SQ;
  };
  const disableRemoteRealtimeShadows = (root) => {
    root?.traverse?.((node) => {
      if (!node.isMesh) return;
      node.castShadow = false;
      node.receiveShadow = false;
    });
  };

  const others = new Map();
  // 其他校园卫士原地停放中的专属执勤车（同校区可见，停留 60s，非本人严禁骑走）
  const otherParkedPatrolBikes = new Map(); // ownerClientId -> { id, ownerName, x, y, z, yaw, ctrl, group }

  function clearOtherParkedPatrolBikes() {
    for (const b of otherParkedPatrolBikes.values()) {
      if (b.group && b.group.parent) b.group.parent.remove(b.group);
    }
    otherParkedPatrolBikes.clear();
  }

  function upsertOtherParkedPatrolBike(info) {
    if (!info || !Number.isFinite(info.id) || info.id === myId) return;
    const prev = otherParkedPatrolBikes.get(info.id);
    if (prev && prev.group && prev.group.parent) prev.group.parent.remove(prev.group);
    const ctrl = createRideableVehicleMesh({ isScooter: true, policeLivery: true, scale: 1.0 });
    ctrl.group.position.set(Number(info.x) || 0, Number(info.y) || 0.08, Number(info.z) || 0);
    ctrl.group.rotation.set(0, Number(info.yaw) || 0, 0);
    disableRemoteRealtimeShadows(ctrl.group);
    remoteGroup.add(ctrl.group);
    otherParkedPatrolBikes.set(info.id, {
      id: info.id,
      ownerName: String(info.n || '校园卫士'),
      x: Number(info.x) || 0,
      y: Number(info.y) || 0.08,
      z: Number(info.z) || 0,
      yaw: Number(info.yaw) || 0,
      ctrl,
      group: ctrl.group,
    });
  }

  function removeOtherParkedPatrolBike(ownerId) {
    const prev = otherParkedPatrolBikes.get(ownerId);
    if (!prev) return;
    if (prev.group && prev.group.parent) prev.group.parent.remove(prev.group);
    otherParkedPatrolBikes.delete(ownerId);
  }

  function findNearbyOtherParkedPatrolBike(x, y, z, maxDist = 2.4) {
    let best = null;
    let bestD = Infinity;
    for (const b of otherParkedPatrolBikes.values()) {
      if (Math.abs((b.y ?? 0.08) - y) > 2.4) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = { id: b.id, ownerName: b.ownerName, x: b.x, y: b.y, z: b.z, dist: d };
      }
    }
    return best;
  } // id -> { id, name, wx, wz, targetX, targetZ, yaw, targetYaw, walkPhase, mesh, skinH, sign, say, sayAt, domEl }
  const skinOutfitCache = new Map(); // hash -> outfit
  const pendingOutfits = new Map();
  const selfState = { say: null, sayAt: 0, sign: '', domEl: null };
  const SAY_MS = 6000;

  let ws = null;
  let myId = null;
  let onlineCount = null;
  let lastSentKey = '';
  let retryMs = 1000;
  let hbTimer = null;
  let wsRetryTimer = null;
  let pendingSnowCraft = false;

  let lastOnlineConn = false;
  let parallelWorldMode = false;
  function setParallelWorldMode(active) {
    parallelWorldMode = !!active;
    remoteGroup.visible = !parallelWorldMode;
    if (overheadLayer) {
      overheadLayer.style.display = parallelWorldMode ? 'none' : '';
    }
    if (!parallelWorldMode) {
      sendPos(true);
    }
  }
  function syncHudOnlineFriendCounts() {
    if (!hudOnlineEl) return;
    const loggedIn = hasServerSession && !isGuestMode();
    const totalFr = Number(friendsState.totalFriendCount || 0);
    const onFr = Number(friendsState.onlineFriendCount || 0);
    if (hudFriendCountEl) {
      hudFriendCountEl.textContent = loggedIn ? String(totalFr) : '--';
    }
    if (lastOnlineConn && Number.isFinite(onlineCount)) {
      if (loggedIn) {
        setI18nAttr(hudOnlineEl, 'title', `全校在线 ${onlineCount} 人 · 好友 ${totalFr} 人（${onFr} 人在线）· 点击打开好友页面`);
        setI18nAttr(hudOnlineEl, 'aria-label', `全校在线 ${onlineCount} 人，好友 ${totalFr} 人，点击打开好友页面`);
        setI18nText(hudOnlineTipEl, `在线 ${onlineCount} · 好友 ${totalFr}`);
      } else {
        setI18nAttr(hudOnlineEl, 'title', `当前全校在线 ${onlineCount} 人 · 登录后查看好友`);
        setI18nAttr(hudOnlineEl, 'aria-label', `当前在线 ${onlineCount} 人，点击打开好友页面`);
        setI18nText(hudOnlineTipEl, `在线 ${onlineCount} · 好友`);
      }
    }
  }
  function syncOnlineCountUI(count, connected) {
    lastOnlineConn = !!connected;
    if (!hudOnlineEl || !hudOnlineCountEl) return;
    if (connected && Number.isFinite(count) && count >= 0) {
      onlineCount = Math.max(0, Math.round(count));
      hudOnlineEl.classList.add('connected');
      hudOnlineCountEl.textContent = String(onlineCount);
      syncHudOnlineFriendCounts();
    } else {
      onlineCount = null;
      hudOnlineEl.classList.remove('connected');
      hudOnlineCountEl.textContent = '--';
      syncHudOnlineFriendCounts();
      setI18nAttr(hudOnlineEl, 'title', '正在连接实时联机服务…');
      setI18nAttr(hudOnlineEl, 'aria-label', '正在连接实时联机服务');
      setI18nText(hudOnlineTipEl, '联机连接中…');
    }
  }
  syncOnlineCountUI(null, false);
  if (hudOnlineEl) {
    hudOnlineEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const justClosedSettings = (performance.now() - settingsClosedAtPointerMs) < 350;
      if (!(ws && ws.readyState === 1)) wakeWS();
      if (isBladeOpen('friends') && justClosedSettings) return;
      toggleFriendsPanel();
    });
  }

  function worldToServerTile(wx, wz) {
    const isAlt = activeCampusId === 'shahe' || activeCampusId === 'hangzhou' || activeCampusId === 'baimahu';
    const ox = isAlt ? 600 : OX;
    const oz = isAlt ? 600 : OZ;
    const gx = Math.max(0, Math.min(4000, Math.round((wx + ox) / TILE_M)));
    const gy = Math.max(0, Math.min(4000, Math.round((wz + oz) / TILE_M)));
    return [gx, gy];
  }
  function serverTileToWorld(gx, gy) {
    const isAlt = activeCampusId === 'shahe' || activeCampusId === 'hangzhou' || activeCampusId === 'baimahu';
    const ox = isAlt ? 600 : OX;
    const oz = isAlt ? 600 : OZ;
    return [gx * TILE_M - ox, gy * TILE_M - oz];
  }
  function yawToFace(yaw) {
    // 0=+Z(下), 1=+X(右), 2=-Z(上), 3=-X(左)
    const a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (a < Math.PI * 0.25 || a >= Math.PI * 1.75) return 0;
    if (a < Math.PI * 0.75) return 1;
    if (a < Math.PI * 1.25) return 2;
    return 3;
  }
  function faceToYaw(f) {
    return [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5][f] ?? 0;
  }

  function applyRemoteOutfit(entry, hash) {
    if (!hash) return;
    if (skinOutfitCache.has(hash)) {
      applyOutfitToHuman(entry.mesh, skinOutfitCache.get(hash));
      return;
    }
    // 同一套校服的请求和解码共用一次，避免同学集中进房时重复加载。
    if (!pendingOutfits.has(hash)) {
      pendingOutfits.set(hash, fetch(`/api/skin/${hash}`)
        .then(r => r.json())
        .then(j => (j.skin ? loadImg(j.skin) : null))
        .then((im) => {
          if (!im) return null;
          const outfit = decodeSkinToOutfit(im);
          skinOutfitCache.set(hash, outfit);
          return outfit;
        })
        .finally(() => pendingOutfits.delete(hash)));
    }
    pendingOutfits.get(hash).then((outfit) => {
      if (outfit && others.get(entry.id) === entry && entry.skinH === hash) applyOutfitToHuman(entry.mesh, outfit);
    }).catch(() => {});
  }

  function applyOutfitToHuman(human, outfit) {
    disposeRemotePoseGeometry(human);
    applyPixelHumanOutfit(human, outfit);
    disableRemoteRealtimeShadows(human);
  }

  function createOverheadDom(isMe = false) {
    const wrap = el('div', 'oh-tag');
    const bub = el('div', 'oh-bubble');
    bub.style.display = 'none';
    const status = el('div', 'oh-status');
    status.style.display = 'none';
    const sg = el('div', 'oh-sign');
    sg.style.display = 'none';
    const title = el('div', 'oh-title');
    title.style.display = 'none';
    const hpBar = el('div', 'snow-hp-bar');
    hpBar.hidden = true;
    const hpSegs = [];
    for (let i = 0; i < 5; i++) {
      const seg = el('span', 'snow-hp-seg');
      hpBar.appendChild(seg);
      hpSegs.push(seg);
    }
    const nm = el('div', isMe ? 'oh-name me' : 'oh-name');
    const dots = el('div', 'oh-dots');
    dots.style.display = 'none';
    wrap.append(bub, status, sg, title, hpBar, nm, dots);
    overheadLayer.appendChild(wrap);
    return { wrap, bub, status, sg, title, hpBar, hpSegs, nm, dots, _dotsKey: '' };
  }
  selfState.domEl = createOverheadDom(true);

  function spawnRemote(id, name = '访客') {
    const mesh = createPixelHuman3D({ ...DEFAULT_OUTFIT, planarShadow: false });
    disableRemoteRealtimeShadows(mesh);
    remoteGroup.add(mesh);
    const domEl = createOverheadDom(false);
    const entry = {
      id,
      userId: 0,
      name,
      wx: 0,
      wz: 0,
      gy: 0.08,
      elev: 0,
      targetElev: 0,
      targetX: 0,
      targetZ: 0,
      yaw: 0,
      targetYaw: 0,
      walkPhase: 0,
      action: '',
      actionTime: 0,
      patrol: null,
      inited: false,
      mesh,
      skinH: 0,
      sign: '',
      say: null,
      sayAt: 0,
      snowHp: 5,
      snowHitTimer: 0,
      domEl,
    };
    if (domEl && domEl.nm) {
      domEl.nm.classList.add('clickable-remote');
      domEl.nm.title = '点击查看个人主页';
      domEl.nm.addEventListener('pointerdown', (e) => e.stopPropagation());
      domEl.nm.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openProfileByUserIdOrName(entry.userId, entry.name);
      });
    }
    others.set(id, entry);
    return entry;
  }

  function parseRemoteRideAction(act) {
    const s = String(act || '').trim().toLowerCase();
    const mp = /^rp:(\d+):([1-3])$/.exec(s);
    if (mp) {
      return {
        key: s,
        isPassenger: true,
        driverId: Number(mp[1]),
        seat: Number(mp[2]),
        isCar: false,
        carKind: '',
        isScooter: false,
        colorHex: 0,
        maxSeats: 0,
        seatCount: 0,
      };
    }
    const mc = /^rc:([sumndbg]):([0-9a-f]{6})(?::([1-4]))?$/.exec(s);
    if (mc) {
      return {
        key: `rc:${mc[1]}:${mc[2]}`,
        isPassenger: false,
        driverId: 0,
        seat: 0,
        isCar: true,
        carKind: CAR_CODE_TO_KIND[mc[1]] || 'sedan',
        isScooter: false,
        colorHex: parseInt(mc[2], 16) >>> 0,
        maxSeats: 4,
        seatCount: Number(mc[3] || 1),
      };
    }
    const m = /^r([bs]):([0-9a-f]{6})(?::([1-2]))?$/.exec(s);
    if (!m) return null;
    return {
      key: `r${m[1]}:${m[2]}`,
      isPassenger: false,
      driverId: 0,
      seat: 0,
      isCar: false,
      carKind: '',
      isScooter: m[1] === 's',
      colorHex: parseInt(m[2], 16) >>> 0,
      maxSeats: 2,
      seatCount: Number(m[3] || 1),
    };
  }

  let _passengerMissingSec = 0;

  player.onPassengerLeave = () => {
    lastSentKey = '';
    sendWS({ t: 'vleave_veh' });
  };

  function findNearbyJoinableVehicle(x, y, z) {
    let best = null;
    let bestDist = Infinity;
    for (const o of others.values()) {
      if (!o.inited || !o.vehicleCtrl || o.isPassenger) continue;
      // 校园卫士执勤车仅供单人执勤，不能搭载乘客
      if (o.patrol?.gd && o.vehicleCtrl.isScooter) continue;
      if (Math.abs((o.gy ?? 0.08) - y) > 2.4) continue;
      let surfDist = Infinity;
      if (o.vehicleCtrl.isCar) {
        const meta = getCarKindMeta(o.vehicleCtrl.carKind || 'sedan');
        const cosY = Math.cos(o.yaw || 0);
        const sinY = Math.sin(o.yaw || 0);
        const rx = x - o.wx;
        const rz = z - o.wz;
        const lx = rx * cosY - rz * sinY;
        const lz = rx * sinY + rz * cosY;
        surfDist = Math.hypot(Math.max(0, Math.abs(lx) - meta.wid * 0.5), Math.max(0, Math.abs(lz) - meta.len * 0.5));
        if (surfDist > 2.35) continue;
      } else {
        surfDist = Math.hypot(x - o.wx, z - o.wz);
        if (surfDist > 2.4) continue;
      }
      if (surfDist < bestDist) {
        bestDist = surfDist;
        const maxSeats = o.carMaxSeats || (o.vehicleCtrl.isCar ? 4 : 2);
        const seatCount = o.carSeatCount || 1;
        best = {
          driverId: o.id,
          driverName: o.name || '访客',
          isCar: !!o.vehicleCtrl.isCar,
          carKind: o.vehicleCtrl.carKind || '',
          isScooter: !o.vehicleCtrl.isCar && !!o.vehicleCtrl.isScooter,
          seatCount,
          maxSeats,
          full: seatCount >= maxSeats,
          x: o.wx,
          z: o.wz,
          dist: surfDist,
        };
      }
    }
    return best;
  }

  function requestJoinVehicle(driverId) {
    if (!ws || ws.readyState !== 1) return false;
    const idNum = Number(driverId);
    if (!Number.isInteger(idNum) || idNum <= 0) return false;
    sendWS({ t: 'vjoin_veh', d: idNum });
    return true;
  }

  function despawnRemote(id) {
    const entry = others.get(id);
    if (!entry) return;
    remoteGroup.remove(entry.mesh);
    disposeRemotePoseGeometry(entry.mesh, true);
    if (entry.vehicleCtrl && entry.vehicleCtrl.group) {
      remoteGroup.remove(entry.vehicleCtrl.group);
    }
    if (entry.domEl?.wrap) entry.domEl.wrap.remove();
    others.delete(id);
  }

  function sendWS(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  let lastSentElevDm = 0;
  function sendPos(hello) {
    if (!ws || ws.readyState !== 1) return;
    const [gx, gy] = worldToServerTile(player.position.x, player.position.z);
    const f = yawToFace(player.facingYaw);
    const zName = getZoneName ? String(getZoneName(player.position.x, player.position.z) || '').trim().slice(0, 24) : '';
    const act = player.getNetworkAction ? player.getNetworkAction() : (player.getAction ? player.getAction() : '');
    const cid = activeCampusId || 'xueyuanlu';
    const rawElevDm = Math.max(0, Math.min(800, Math.round(player.position.y * 10)));
    const elevDm = rawElevDm >= 4 ? rawElevDm : 0;
    const key = `${cid},${gx},${gy},${f},${zName},${act},${elevDm}`;
    if (!hello && key === lastSentKey) return;
    lastSentKey = key;
    const includeH = elevDm > 0 || lastSentElevDm > 0;
    lastSentElevDm = elevDm;
    sendWS({
      t: (hello || !myId) ? 'hi' : 'mv',
      c: cid, x: gx, y: gy, f,
      ...(zName ? { z: zName } : {}),
      ...(act ? { a: act } : { a: '' }),
      ...(includeH ? { h: elevDm } : {}),
    });
  }

  function setActiveCampus(cid) {
    const next = cid || 'xueyuanlu';
    if (next === activeCampusId) return;
    activeCampusId = next;
    clearAllRemotes();
    lastSentKey = '';
    if (ws && ws.readyState === 1) {
      sendPos(true);
    }
  }

  function isSelfRemote(id, name) {
    if (myId != null && id === myId) return true;
    if (hasServerSession && me && me.name && name && String(name).trim().toLowerCase() === String(me.name).trim().toLowerCase()) {
      return true;
    }
    return false;
  }

  function clearAllRemotes() {
    for (const id of [...others.keys()]) despawnRemote(id);
  }

  function purgeSelfRemotes() {
    for (const [id, entry] of [...others.entries()]) {
      if (isSelfRemote(id, entry.name)) despawnRemote(id);
    }
  }

  function onWSMessage(m) {
    const now = performance.now();
    if (m.t === 'w') {
      myId = m.id;
      purgeSelfRemotes();
      if (m.cd && typeof m.cd === 'object') {
        if (Number.isFinite(Number(m.cd.world))) chatCdMs.world = Math.max(0, Number(m.cd.world));
        if (Number.isFinite(Number(m.cd.map))) chatCdMs.map = Math.max(0, Number(m.cd.map));
        chatCdMs.nearby = 0;
        chatCdMs.pm = 0;
      }
      if (typeof m.c === 'number') syncOnlineCountUI(m.c, true);
      if (pendingSnowCraft) {
        pendingSnowCraft = false;
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'craft' });
      }
    } else if (m.t === 'n') {
      if (typeof m.c === 'number') syncOnlineCountUI(m.c, true);
    } else if (m.t === 'ch' && Array.isArray(m.list)) {
      loadCampusChatHistory(m.list);
    } else if (m.t === 'b') {
      const target = m.id === myId ? selfState : others.get(m.id);
      if (target) { target.say = m.s; target.sayAt = now; }
      const msgCh = (m.ch === 'map' || m.ch === 'nearby') ? m.ch : 'world';
      const isMeMsg = m.id === myId;
      if (isMeMsg && chatCdMs[msgCh] > 0) {
        chatCdUntil[msgCh] = Date.now() + chatCdMs[msgCh];
      }
      const senderName = m.n || (isMeMsg ? (me?.name || '我') : (others.get(m.id)?.name || '同学'));
      appendCampusChatMessage({
        kind: 'public',
        channel: msgCh,
        name: senderName,
        text: m.s,
        ts: m.ts || Date.now(),
        isMe: isMeMsg,
      });
    } else if (m.t === 'pm') {
      const isMePm = (me && me.id && Number(m.fromId) === Number(me.id)) || (!!me?.name && m.from === me.name);
      const fromName = String(m.from || '同学');
      const toName = String(m.to || '同学');
      const partnerName = isMePm ? toName : fromName;
      lastPmPartner = partnerName;
      recordRecentPmPartner(partnerName);
      appendCampusChatMessage({
        kind: 'pm',
        channel: 'pm',
        from: fromName,
        fromGid: String(m.fromGid || ''),
        to: toName,
        toGid: String(m.toGid || ''),
        name: fromName,
        text: m.s,
        ts: m.ts || Date.now(),
        isMe: isMePm,
      });
      if (!isMePm && !chatOpen) {
        showBanner(`💬 收到「${fromName}」的私聊（点底栏聊天回复）`);
      }
    } else if (m.t === 'pm_check') {
      pmCheckInFlight = false;
      if (pmCheckTimer) { clearTimeout(pmCheckTimer); pmCheckTimer = null; }
      if (m.ok && m.to) {
        if (chatChannel === 'pm') {
          pmTarget = String(m.to).trim();
          if (chatInputEl) {
            chatInputEl.value = '';
            chatInputEl.focus();
          }
          syncChatChannelUI();
        }
      } else {
        showBanner(m.m || '用户不在线');
        if (chatOpen && chatInputEl) chatInputEl.focus();
      }
    } else if (m.t === 'ol' && Array.isArray(m.list)) {
      wsOnlineDirectory = m.list.filter((x) => x && x.n).map((x) => ({
        id: Number(x.id || 0),
        name: String(x.n || ''),
        gid: String(x.g || ''),
      }));
      if (chatOpen) syncChatPmAssistUI();
    } else if (m.t === 'vr' || m.t === 'vb' || m.t === 'vch' || m.t === 'vp') {
      if (virtualCommunity) virtualCommunity.handleWsPacket(m);
      if (m.t === 'vp' && isFriendsPanelOpen()) {
        refreshFriendsState().then(() => { if (isFriendsPanelOpen()) renderFriendsBladeBody(); });
      }
    } else if (m.t === 'renamed' && m.n) {
      if (me && !me.isGuest) {
        me = { ...me, name: m.n, pendingNameRequest: null, nameVerified: 1 };
        syncProfileBtnTip();
        nekketsuHub?.syncAuthState?.();
        refreshFriendsState();
        const setAccEl = settingsDropdown?.querySelector('.set-dd-acc-meta');
        if (setAccEl) setAccEl.textContent = `👤 登录账号：${me.account || me.name} · ID：${me.name}`;
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
      if (m.m) showBanner(m.m);
    } else if (m.t === 'name_rejected') {
      if (me && !me.isGuest) {
        me = {
          ...me,
          pendingNameRequest: null,
          lastNameReview: {
            status: 'rejected',
            newName: m.newName || '',
            reviewNote: m.note || '',
            reviewedAt: Date.now(),
          },
        };
        if (isBladeOpen('profile') && profileBladeMode === 'self-view') renderProfileBladeSelf(false);
      }
      if (m.m) showBanner(m.m);
    } else if (m.t === 'bug_reply') {
      if (m.m) showBanner(m.m);
      if (activeBugHistoryRefresh) activeBugHistoryRefresh();
      else fetchMyBugReports({ silent: true });
    } else if (m.t === 'e' && m.m) {
      if (m.code === 'need_verify' && me && !me.isGuest && typeof m.v === 'string') {
        me = { ...me, v: m.v };
        syncChatInputPlaceholder();
      } else if (m.code === 'chat_cd' && m.ch && Number(m.remSec) > 0) {
        chatCdUntil[m.ch] = Date.now() + Number(m.remSec) * 1000;
        if (chatInputEl && !chatInputEl.value && lastSubmittedDraft) {
          chatInputEl.value = lastSubmittedDraft;
        }
      }
      showBanner(m.m);
    } else if (m.t === 's') {
      if (m.n) {
        for (const idStr in m.n) {
          const id = Number(idStr);
          const [nm, sk, sg, pt, uid] = m.n[idStr];
          if (isSelfRemote(id, nm)) {
            despawnRemote(id);
            continue;
          }
          const entry = others.get(id) || spawnRemote(id, nm);
          entry.name = nm || '访客';
          entry.sign = sg || '';
          entry.patrol = (pt && typeof pt === 'object') ? pt : null;
          if (Number(uid) > 0) entry.userId = Number(uid);
          if (entry.skinH !== sk) {
            entry.skinH = sk;
            applyRemoteOutfit(entry, sk);
          }
        }
      }
      for (const row of (m.u || [])) {
        const [id, gx, gy, f, act, elevDm] = row;
        const existing = others.get(id);
        if (isSelfRemote(id, existing?.name)) {
          despawnRemote(id);
          continue;
        }
        const entry = existing || spawnRemote(id, '访客');
        const [wx, wz] = serverTileToWorld(gx, gy);
        const jump = !entry.inited || Math.hypot(wx - entry.wx, wz - entry.wz) > 10;
        entry.targetX = wx;
        entry.targetZ = wz;
        entry.targetYaw = faceToYaw(f);
        entry.targetElev = Number.isFinite(elevDm) ? (elevDm * 0.1) : 0;
        const nextAct = typeof act === 'string' ? act : '';
        if (entry.action !== nextAct) {
          entry.action = nextAct;
          entry.actionTime = 0;
        }
        if (jump) {
          entry.wx = wx;
          entry.wz = wz;
          entry.elev = entry.targetElev;
          entry.yaw = entry.targetYaw;
          entry.inited = true;
        }
      }
      for (const id of (m.g || [])) despawnRemote(id);
    } else if (patrolCtrl && patrolCtrl.handleWsPacket(m)) {
      return;
    } else if (m.t === 'vseat') {
      if (m.ok) {
        const spec = parseRemoteRideAction(m.a);
        if (spec && !spec.isPassenger) {
          _passengerMissingSec = 0;
          const drv = others.get(m.d);
          player.enterPassengerVehicle({
            driverId: m.d,
            seat: m.seat || 1,
            maxSeats: m.max || spec.maxSeats || 4,
            seatCount: m.count || 2,
            isCar: spec.isCar,
            carKind: spec.carKind || 'sedan',
            isScooter: spec.isScooter,
            driverName: m.dn || '',
            colorHex: spec.colorHex,
            x: (drv && drv.inited) ? drv.wx : null,
            y: (drv && drv.inited) ? (drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08)) : null,
            z: (drv && drv.inited) ? drv.wz : null,
            yaw: (drv && drv.inited) ? (drv.yaw || 0) : null,
          });
          if (drv && drv.inited) {
            player.syncPassengerTransform(drv.wx, drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08), drv.wz, drv.yaw || 0, drv.steerLean || 0, drv.speedRatio || 0);
          }
          const touchUI = isMobileTouchUI();
          showBanner(tr(spec.isCar
            ? (touchUI ? '🚗 已上车搭乘，点「下车」下车' : '🚗 已上车搭乘，按 F 下车')
            : (spec.isScooter
              ? (touchUI ? '🛵 已坐上电动车后座，点「下车」下车' : '🛵 已坐上电动车后座，按 F 下车')
              : (touchUI ? '🚲 已坐上自行车后座，点「下车」下车' : '🚲 已坐上自行车后座，按 F 下车'))));
        }
      } else {
        if (m.reason === 'full') {
          showBanner(tr(m.max === 2 ? '🚲 后座已满员（最多 2 人）' : '🚗 车上已满员（最多 4 人）'));
        } else if (m.reason === 'too_far') {
          showBanner(tr('车辆已驶远，靠近后再试'));
        } else if (m.reason === 'no_veh_ban') {
          const remSec = Math.ceil((Number(m.remMs) || 0) / 1000);
          showBanner(`🟥 违纪惩罚中，${formatPatrolTime(remSec)} 内禁止使用或搭乘任何载具`);
        } else if (m.reason === 'alarm_no_veh') {
          const remSec = Math.max(1, Math.ceil((Number(m.remMs) || 0) / 1000));
          showBanner(`红名期间禁止使用交通工具（剩 ${remSec}s）`);
        } else if (m.reason === 'patrol_no_passenger') {
          showBanner('执勤车不可带人');
        }
      }
    } else if (m.t === 'patrol_bikes_sync') {
      clearOtherParkedPatrolBikes();
      const list = Array.isArray(m.list) ? m.list : [];
      for (let i = 0; i < list.length; i++) upsertOtherParkedPatrolBike(list[i]);
    } else if (m.t === 'patrol_bike_park') {
      if (m.bike) upsertOtherParkedPatrolBike(m.bike);
    } else if (m.t === 'patrol_bike_unpark') {
      removeOtherParkedPatrolBike(Number(m.id) || 0);
    } else if (m.t === 'snow_sync') {
      if (typeof onSnowSyncList === 'function') {
        try { onSnowSyncList(Array.isArray(m.list) ? m.list : []); } catch {}
      }
      const hps = (m.hps && typeof m.hps === 'object') ? m.hps : null;
      for (const [oid, o] of others.entries()) {
        const val = hps && Object.prototype.hasOwnProperty.call(hps, oid) ? Number(hps[oid]) : 5;
        o.snowHp = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.floor(val))) : 5;
      }
    } else if (m.t === 'snow_me') {
      if (typeof onSnowSelfState === 'function') {
        try { onSnowSelfState(m); } catch {}
      }
      if (actionTrayOpen) syncPatrolActionButtons();
    } else if (m.t === 'snow_hp') {
      const rem = others.get(Number(m.id));
      if (rem && Number.isFinite(Number(m.hp))) {
        rem.snowHp = Math.max(0, Math.min(5, Math.floor(Number(m.hp))));
      }
    } else if (m.t === 'snow_shoveled') {
      if (m.ok) {
        showBanner(m.onRoad ? '已铲除车行道上的雪人' : '已铲除雪人', 2200);
      } else if (m.m) {
        showBanner(m.m, 2400);
      }
    } else if (m.t === 'snow') {
      if (typeof onSnowNetworkEvent === 'function') {
        try {
          onSnowNetworkEvent(m, {
            myConnId: myId,
            findRemoteById: (rid) => others.get(rid) || null,
          });
        } catch {}
      }
    } else if (m.t === 'vseats') {
      const cnt = Math.max(1, Number(m.count || 1));
      const maxS = Math.max(2, Number(m.max || 4));
      if (player.vehicle && (m.d === myId || (player.vehicle.isPassenger && player.vehicle.driverId === m.d))) {
        player.vehicle.seatCount = cnt;
        player.vehicle.maxSeats = maxS;
        player.vehicle.seats = Array.isArray(m.seats) ? m.seats : [];
        if (typeof player.onVehicleChange === 'function') {
          try { player.onVehicleChange(player.vehicle, player.vehicle); } catch {}
        }
      }
      const drv = others.get(m.d);
      if (drv) {
        drv.carSeatCount = cnt;
        drv.carMaxSeats = maxS;
      }
    } else if (m.t === 'veject') {
      if (player.isPassenger && player.isPassenger() && (!m.d || player.vehicle.driverId === m.d)) {
        player.exitPassengerVehicle({ notifyServer: false });
        showBanner(tr('司机已下车，你已安全下车'));
      }
    }
  }

  function detachAndCloseWS(code = 1000) {
    if (player.isPassenger && player.isPassenger()) {
      player.exitPassengerVehicle({ notifyServer: false });
    }
    if (wsRetryTimer) {
      clearTimeout(wsRetryTimer);
      wsRetryTimer = null;
    }
    if (hbTimer) {
      clearInterval(hbTimer);
      hbTimer = null;
    }
    const prev = ws;
    ws = null;
    if (prev) {
      prev.onopen = null;
      prev.onmessage = null;
      prev.onclose = null;
      prev.onerror = null;
      try { if (prev.readyState <= 1) prev.close(code); } catch {}
    }
  }

  function connectWS() {
    if (!('WebSocket' in window)) return;
    detachAndCloseWS(1000);
    const qs = `vid=${encodeURIComponent(getVisitorId())}&dev=${encodeURIComponent(getDeviceType())}`;
    const url = `${location.protocol === 'https:' ? 'wss://' : 'ws://'}${location.host}/__online?${qs}`;
    let sock;
    try { sock = new WebSocket(url); } catch { scheduleWS(); return; }
    ws = sock;
    sock.onopen = () => {
      if (sock !== ws) return;
      retryMs = 1000;
      lastSentKey = '';
      sendPos(true);
      if (hbTimer) clearInterval(hbTimer);
      hbTimer = setInterval(() => {
        if (sock !== ws) return;
        sendWS({ t: 'hb' });
      }, 15000);
    };
    sock.onmessage = (e) => {
      if (sock !== ws) return;
      try { onWSMessage(JSON.parse(e.data)); } catch {}
    };
    sock.onclose = (ev) => {
      if (sock !== ws) return;
      ws = null;
      if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
      clearAllRemotes();
      myId = null;
      syncOnlineCountUI(null, false);
      // 4001 表示同账号在更新连接/另一标签页上线，避免双标签互踢死循环；切回本页 focus/visible 时自动重连
      if (ev && ev.code === 4001) return;
      scheduleWS();
    };
    sock.onerror = () => {};
  }
  function scheduleWS() {
    if (wsRetryTimer) clearTimeout(wsRetryTimer);
    wsRetryTimer = setTimeout(() => {
      wsRetryTimer = null;
      connectWS();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  }
  function wakeWS() {
    if (!ws || ws.readyState > 1) {
      if (wsRetryTimer) { clearTimeout(wsRetryTimer); wsRetryTimer = null; }
      retryMs = 300;
      connectWS();
    } else if (ws.readyState === 1) {
      sendWS({ t: 'hb' });
      lastSentKey = '';
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistPlayerState(true, true);
    else wakeWS();
  });
  window.addEventListener('online', wakeWS);
  window.addEventListener('focus', wakeWS);
  window.addEventListener('pagehide', () => {
    persistPlayerState(true, true);
    detachAndCloseWS(1000);
  });
  setInterval(() => {
    if (!document.hidden && hasServerSession) persistPlayerState(false, false);
  }, 4000);

  const online = {
    reconnect() {
      retryMs = 300;
      detachAndCloseWS(1000);
      clearAllRemotes();
      myId = null;
      syncOnlineCountUI(null, false);
      connectWS();
    },
    say(text, ch = 'world') {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'say', ch: (ch === 'map' || ch === 'nearby') ? ch : 'world', s: text });
      return true;
    },
    whisper(to, text) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'pm', to, s: text });
      return true;
    },
    checkPrivateTarget(to) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      sendWS({ t: 'pm_check', to });
      return true;
    },
    requestOnlineList() {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      const nowMs = Date.now();
      if (nowMs - lastOlReqAt < 1200) return true;
      lastOlReqAt = nowMs;
      sendWS({ t: 'ol' });
      return true;
    },
    sign(text) {
      if (!ws || ws.readyState !== 1 || !myId) return false;
      selfState.sign = String(text || '').trim().slice(0, 20);
      sendWS({ t: 'sign', s: selfState.sign });
      return true;
    },
    skinChanged() {
      sendWS({ t: 'skin' });
    },
    actionChanged(act) {
      lastSentKey = '';
      sendWS({ t: 'act', a: String(act || '') });
    },
    getRemoteList() {
      const arr = [];
      for (const o of others.values()) {
        if (!o.inited) continue;
        const dist = Math.round(Math.hypot(o.wx - player.position.x, o.wz - player.position.z));
        const cachedOutfit = o.skinH ? skinOutfitCache.get(o.skinH) || null : null;
        const nm = o.name || '访客';
        arr.push({
          id: o.id,
          x: o.wx,
          z: o.wz,
          wx: o.wx,
          wz: o.wz,
          gy: o.gy ?? 0.08,
          dist,
          name: nm,
          isGuest: nm === '访客',
          outfit: cachedOutfit,
          patrol: o.patrol || null,
          vehicleCtrl: o.vehicleCtrl || null,
          isPassenger: !!o.isPassenger,
        });
      }
      return arr;
    },
  };

  function isVerifiedBuaaNow() {
    if (!hasServerSession || !me || me.isGuest) return false;
    if (me.role === 'admin') return true;
    const vs = me.v || me.vstatus || 'none';
    return vs === 'student' || vs === 'alumni';
  }

  // ---- 校园秩序执法 / 禁行区警报 / 抓捕奖励 / 起飞 / 吸烟 / 弹跳 / 牵手同行 ----
  const patrolStatusHudEl = (() => {
    const bar = document.createElement('div');
    bar.id = 'patrol-status-hud';
    bar.className = 'patrol-status-hud';
    bar.hidden = true;
    document.body.appendChild(bar);
    return bar;
  })();

  let patrolCtrl = null;
  let _patrolHudTick = 0;
  let _lastPatrolHudHtml = '';

  const hudPatrolDotsEl = document.getElementById('hud-patrol-dots');
  let _lastHudDotsKey = '';
  let _claimFlyAnimLock = false;

  // 点数满 5 点时点击小地图下方圆点：展开动作栏，5 颗流光能量球沿弧线飞入「起飞」按钮并 +1min！
  function playPointsToFlyAnimation() {
    if (!patrolCtrl || !hudPatrolDotsEl) return;
    if (_claimFlyAnimLock) return;
    const pts = Math.max(0, Math.floor(patrolCtrl.state.points || 0));
    if (pts < 5) {
      showBanner(`差 ${5 - pts} 点可充能`);
      return;
    }
    _claimFlyAnimLock = true;
    setTimeout(() => { _claimFlyAnimLock = false; }, 650);

    // 1) 记录 5 颗起点圆球屏幕坐标（优先取点亮的圆点）
    const litDots = Array.from(hudPatrolDotsEl.querySelectorAll('.oh-dot.is-gold, .oh-dot.is-green'));
    const fallbackRect = hudPatrolDotsEl.getBoundingClientRect();
    const starts = [];
    for (let i = 0; i < 5; i++) {
      const dotEl = litDots[litDots.length - 1 - i] || litDots[i];
      const r = dotEl ? dotEl.getBoundingClientRect() : fallbackRect;
      starts.push({
        x: r.left + r.width * 0.5,
        y: r.top + r.height * 0.5,
        isGreen: i === 0 || (dotEl && dotEl.classList.contains('is-green')),
      });
    }

    // 2) 自动展开动作栏，精准瞄准「起飞」按键
    if (!actionTrayOpen) setActionTrayOpen(true);
    requestAnimationFrame(() => {
      const flyTarget = document.querySelector('#action-tray [data-action="patrol_fly"]') || document.getElementById('btn-action-dock');
      const trRect = flyTarget ? flyTarget.getBoundingClientRect() : { left: window.innerWidth * 0.5, top: window.innerHeight - 60, width: 60, height: 30 };
      const tx = trRect.left + trRect.width * 0.5;
      const ty = trRect.top + trRect.height * 0.5;

      let landed = 0;
      starts.forEach((stPt, idx) => {
        const orb = document.createElement('span');
        orb.className = `patrol-fly-orb${stPt.isGreen ? ' is-green' : ''}`;
        document.body.appendChild(orb);
        const delay = idx * 52;
        const dur = 500 + idx * 24;
        // 抛物弧线控制点：略向外上方/中弧弯曲，飞向底部「起飞」更灵动
        const ctrlX = (stPt.x + tx) * 0.5 + (idx - 2) * 28;
        const ctrlY = Math.min(stPt.y, ty) - 24 + idx * 18;
        const t0 = performance.now() + delay;

        const step = (nowMs) => {
          const elapsed = nowMs - t0;
          if (elapsed < 0) {
            orb.style.opacity = '0';
            requestAnimationFrame(step);
            return;
          }
          const p = Math.min(1, elapsed / dur);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) * 0.5;
          const inv = 1 - ease;
          const x = inv * inv * stPt.x + 2 * inv * ease * ctrlX + ease * ease * tx;
          const y = inv * inv * stPt.y + 2 * inv * ease * ctrlY + ease * ease * ty;
          const sc = 0.85 + Math.sin(p * Math.PI) * 0.55;
          orb.style.opacity = String(p > 0.88 ? Math.max(0, (1 - p) / 0.12) : 1);
          orb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(2)})`;
          if (p < 1) {
            requestAnimationFrame(step);
          } else {
            orb.remove();
            landed += 1;
            if (landed === starts.length) {
              // 全部 5 颗能量球抵达「起飞」：服务端正式扣除 5 点并 +1min，按钮金光闪烁 + 上浮 +1min！
              patrolCtrl.claimFlyFromPoints();
              if (flyTarget) {
                flyTarget.classList.remove('claim-flash');
                void flyTarget.offsetWidth;
                flyTarget.classList.add('claim-flash');
                setTimeout(() => flyTarget.classList.remove('claim-flash'), 620);
                const pop = document.createElement('span');
                pop.className = 'patrol-fly-plus';
                pop.textContent = '+1min';
                pop.style.left = `${Math.round(tx)}px`;
                pop.style.top = `${Math.round(trRect.top - 4)}px`;
                document.body.appendChild(pop);
                setTimeout(() => pop.remove(), 920);
              }
            }
          }
        };
        requestAnimationFrame(step);
      });
    });
  }

  if (hudPatrolDotsEl) {
    hudPatrolDotsEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    hudPatrolDotsEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playPointsToFlyAnimation();
    });
  }

  function syncPatrolStatusHud() {
    if (!patrolCtrl || !patrolStatusHudEl) return;
    const st = patrolCtrl.state;
    // 左上角小地图正下方显示本人的巡逻 10 格点槽（第 5、10 格绿色；右侧直接显示当前精确总点数，每满 5 点点击结算 -5 飞向「起飞」+1min）
    if (hudPatrolDotsEl) {
      const pCount = st && st.points > 0 ? Math.floor(st.points) : 0;
      const dKey = String(pCount);
      if (dKey !== _lastHudDotsKey) {
        _lastHudDotsKey = dKey;
        if (pCount > 0) {
          const hasUnder = pCount > 10;
          const rem = pCount % 10;
          const litCount = rem === 0 ? 10 : rem;
          let dh = '<span class="hud-patrol-dots-row">';
          for (let i = 1; i <= 10; i++) {
            const lit = i <= litCount;
            const cls = lit
              ? ((i === 5 || i === 10) ? 'oh-dot is-green' : 'oh-dot is-gold')
              : (hasUnder ? 'oh-dot is-under' : 'oh-dot');
            dh += `<span class="${cls}"></span>`;
          }
          dh += '</span>';
          dh += `<span class="oh-dot-num">${pCount}</span>`;
          hudPatrolDotsEl.innerHTML = dh;
          const canClaim = pCount >= 5;
          hudPatrolDotsEl.classList.toggle('can-claim', canClaim);
          hudPatrolDotsEl.title = tr(canClaim
            ? `当前 ${pCount} 点 · 点击消耗 5 点充能 +1min 起飞时间`
            : `执法金点：${pCount}/5（满 5 点可点击充能 +1min 起飞时间）`);
          hudPatrolDotsEl.hidden = false;
        } else {
          hudPatrolDotsEl.innerHTML = '';
          hudPatrolDotsEl.classList.remove('can-claim');
          hudPatrolDotsEl.title = '';
          hudPatrolDotsEl.hidden = true;
        }
      }
    }
    // 严格只保留唯一顶部提示条：按最高优先级挑 1 条巡逻常驻状态交给统一 #banner 渲染，彻底杜绝双条叠加冗余 UI
    let nextPersist = null;
    if (st.faintRemSec > 0) {
      nextPersist = { text: `眩晕 ${Math.ceil(st.faintRemSec)}s`, tone: 'dizzy', btnLabel: '', btnAct: '' };
    } else if (patrolCtrl.isAlarmed()) {
      const txt = st.alarmInZone
        ? '禁行区警报中'
        : `警报 ${formatCompactActionTime(st.alarmRemSec)}`;
      nextPersist = { text: txt, tone: 'alarm', btnLabel: '', btnAct: '' };
    } else if (st.noSmokeRemSec > 0) {
      nextPersist = { text: `无烟罚走 ${formatCompactActionTime(st.noSmokeRemSec)}`, tone: 'penalty', btnLabel: '', btnAct: '' };
    } else if (st.noVehRemSec > 0) {
      nextPersist = { text: `禁车 ${formatCompactActionTime(st.noVehRemSec)}`, tone: 'penalty', btnLabel: '', btnAct: '' };
    } else if (st.smokingRemSec > 0) {
      nextPersist = { text: `吸烟中 ${Math.ceil(st.smokingRemSec)}s`, tone: '', btnLabel: '', btnAct: '' };
    } else if (patrolCtrl.isCarrying()) {
      nextPersist = { text: `牵手 ${st.carryPartnerName || '同学'}`, tone: 'carry', btnLabel: '松手', btnAct: 'stop-carry' };
    } else if (patrolCtrl.isCarried()) {
      nextPersist = { text: `被 ${st.carriedByName || '同学'} 牵手`, tone: 'carry', btnLabel: '松手', btnAct: 'stop-carry' };
    } else if (patrolCtrl.isFlying()) {
      nextPersist = { text: `起飞中 ${formatCompactActionTime(st.flySec)}`, tone: 'fly', btnLabel: '停飞', btnAct: 'stop-fly' };
    } else if (patrolCtrl.isBouncing()) {
      nextPersist = { text: `弹跳中 ${formatCompactActionTime(st.bounceSec)}`, tone: 'bounce', btnLabel: '关闭', btnAct: 'stop-bounce' };
    } else if (st.smellRemSec > 0) {
      nextPersist = { text: `烟味 ${formatCompactActionTime(st.smellRemSec)}`, tone: 'smell', btnLabel: '', btnAct: '' };
    }
    const pKey = nextPersist ? `${nextPersist.tone}|${nextPersist.btnAct}|${nextPersist.text}` : '';
    if (pKey === _lastPatrolHudHtml) return;
    _lastPatrolHudHtml = pKey;
    _bannerPersist = nextPersist;
    if (patrolStatusHudEl) patrolStatusHudEl.hidden = true;
    renderUnifiedBanner(false);
  }

  patrolStatusHudEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  patrolStatusHudEl.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('.ps-mini-btn') : null;
    if (!btn || !patrolCtrl) return;
    e.stopPropagation();
    const act = btn.dataset.ps;
    if (act === 'stop-fly') patrolCtrl.toggleFly(player.isRiding && player.isRiding());
    else if (act === 'stop-bounce') patrolCtrl.toggleBounce(player.isRiding && player.isRiding());
    else if (act === 'stop-carry') patrolCtrl.stopCarry();
  });

  // 吸烟完成时：自动展开动作栏，暖金能量球从「吸烟」飞入「捶地」按钮并触发闪烁 + 上浮 +3！
  function playSmokeToPoundAnimation(addedCount = POUND_GRANT_COUNT) {
    if (!actionTrayOpen) setActionTrayOpen(true);
    requestAnimationFrame(() => {
      const srcEl = document.querySelector('#action-tray [data-action="patrol_smoke"]') || document.getElementById('btn-action-dock');
      const dstEl = document.querySelector('#action-tray [data-action="patrol_pound"]') || document.getElementById('btn-action-dock');
      if (!srcEl || !dstEl) return;
      const sr = srcEl.getBoundingClientRect();
      const dr = dstEl.getBoundingClientRect();
      const sx = sr.left + sr.width * 0.5;
      const sy = sr.top + sr.height * 0.5;
      const tx = dr.left + dr.width * 0.5;
      const ty = dr.top + dr.height * 0.5;
      let landed = 0;
      const count = 4;
      for (let i = 0; i < count; i++) {
        const orb = document.createElement('span');
        orb.className = 'patrol-fly-orb';
        document.body.appendChild(orb);
        const delay = i * 55;
        const dur = 420 + i * 24;
        const ctrlX = (sx + tx) * 0.5 + (i - 1.5) * 14;
        const ctrlY = Math.min(sy, ty) - 48 - i * 8;
        const t0 = performance.now() + delay;
        const step = (nowMs) => {
          const elapsed = nowMs - t0;
          if (elapsed < 0) { orb.style.opacity = '0'; requestAnimationFrame(step); return; }
          const p = Math.min(1, elapsed / dur);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) * 0.5;
          const inv = 1 - ease;
          const x = inv * inv * sx + 2 * inv * ease * ctrlX + ease * ease * tx;
          const y = inv * inv * sy + 2 * inv * ease * ctrlY + ease * ease * ty;
          const sc = 0.8 + Math.sin(p * Math.PI) * 0.5;
          orb.style.opacity = String(p > 0.86 ? Math.max(0, (1 - p) / 0.14) : 1);
          orb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(2)})`;
          if (p < 1) requestAnimationFrame(step);
          else {
            orb.remove();
            landed += 1;
            if (landed === count) {
              dstEl.classList.remove('claim-flash-fly');
              void dstEl.offsetWidth;
              dstEl.classList.add('claim-flash-fly');
              setTimeout(() => dstEl.classList.remove('claim-flash-fly'), 640);
              const pop = document.createElement('span');
              pop.className = 'patrol-fly-plus';
              pop.textContent = `+${Math.round(addedCount)}`;
              pop.style.left = `${Math.round(tx)}px`;
              pop.style.top = `${Math.round(dr.top - 4)}px`;
              document.body.appendChild(pop);
              setTimeout(() => pop.remove(), 940);
            }
          }
        };
        requestAnimationFrame(step);
      }
    });
  }

  patrolCtrl = createCampusPatrolClient({
    sendWS,
    isWsConnected: () => !!(ws && ws.readyState === 1),
    showBanner,
    onForceDismount: () => {
      if (player.isRiding && player.isRiding()) {
        player.dismountVehicle({ instant: false });
      }
    },
    onZoneReject: (rx, rz) => {
      if (Number.isFinite(rx) && Number.isFinite(rz)) {
        player.teleport(rx, rz, player.facingYaw);
        if (typeof getGroundY === 'function') {
          player.position.y = getGroundY(rx, rz, player.position.y);
        }
      }
    },
    onGuardianLiverySync: (isGuardian) => {
      if (player.setVehiclePoliceLivery) player.setVehiclePoliceLivery(isGuardian);
      if (!isGuardian && player.clearParkedPatrolBike) player.clearParkedPatrolBike({ fade: true, notify: true });
    },
    onActionForce: (actId) => {
      if (actId) {
        if (actId === 'redcard' && player.isRiding && player.isRiding()) return;
        if (player.setAction) player.setAction(actId, { toggle: false });
      } else {
        const cur = player.getAction ? player.getAction() : '';
        if (cur === 'smoke' || cur === 'faint' || cur === 'fly' || cur === 'pound' || cur === 'redcard') {
          if (player.clearAction) player.clearAction();
        }
      }
      syncActionDockUI();
    },
    onSmokeDone: (addedCount) => {
      playSmokeToPoundAnimation(addedCount);
    },
    onPoundEmpty: () => {
      const btn = document.querySelector('#action-tray [data-action="patrol_smoke"]');
      if (!btn) return;
      btn.classList.remove('is-guide-flash');
      void btn.offsetWidth;
      btn.classList.add('is-guide-flash');
      clearTimeout(btn._guideFlashTimer);
      btn._guideFlashTimer = setTimeout(() => {
        btn.classList.remove('is-guide-flash');
      }, 2600);
    },
    onBounceEmpty: () => {
      const btn = document.getElementById('btn-bug-report');
      if (!btn) return;
      btn.classList.remove('is-guide-flash');
      void btn.offsetWidth;
      btn.classList.add('is-guide-flash');
      clearTimeout(btn._guideFlashTimer);
      btn._guideFlashTimer = setTimeout(() => {
        btn.classList.remove('is-guide-flash');
      }, 2600);
    },
    onFlyEmpty: () => {
      const dot = document.querySelector('#action-tray [data-action="patrol_fly"] .patrol-info-dot');
      if (!dot) return;
      dot.classList.remove('is-guide-flash');
      void dot.offsetWidth;
      dot.classList.add('is-guide-flash');
      clearTimeout(dot._guideFlashTimer);
      dot._guideFlashTimer = setTimeout(() => {
        dot.classList.remove('is-guide-flash');
      }, 3000);
    },
    onStateChange: () => {
      syncPatrolStatusHud();
      if (actionTrayOpen) syncPatrolActionButtons();
    },
  });

  player.onFallFaint = (dropH) => {
    if (patrolCtrl) patrolCtrl.triggerFallFaint(dropH);
  };
  player.onFlyAutoLand = (isRoof) => {
    if (patrolCtrl && patrolCtrl.isFlying()) {
      patrolCtrl.stopFlySilent();
      syncActionDockUI();
      showBanner(isRoof ? '已落至屋顶' : '已落地');
    }
  };
  player.onParkedPatrolBikeChange = (info) => {
    if (ws && ws.readyState === 1) {
      if (info) sendWS({ t: 'patrol_park_bike', x: info.x, y: info.y, z: info.z, yaw: info.yaw });
      else sendWS({ t: 'patrol_unpark_bike' });
    }
  };

  // ---- 底部居中上拉式校园聊天轻浮条（与动作、照相模式无缝并排；支持世界/地图/附近/私聊、最近3位私聊快捷切换、独立冷却与时间点击复制） ----
  const chatDockEl = document.getElementById('chat-dock');
  const chatHandleEl = document.getElementById('chat-handle');
  const chatPanelEl = document.getElementById('chat-panel');
  const chatPaneEl = document.getElementById('chat-pane');
  const chatHistoryEl = document.getElementById('chat-history');
  const chatPmSuggestEl = document.getElementById('chat-pm-suggest');
  const chatPmBarEl = document.getElementById('chat-pm-bar');
  const chatPmBarToEl = document.getElementById('chat-pm-bar-to');
  const chatPmBarChgEl = document.getElementById('chat-pm-bar-chg');
  const chatPmBarXEl = document.getElementById('chat-pm-bar-x');
  const chatChannelBtnEl = document.getElementById('chat-channel-btn');
  const chatChannelLblEl = document.getElementById('chat-channel-lbl');
  const chatChannelMenuEl = document.getElementById('chat-channel-menu');
  const chatInputRowEl = document.getElementById('chat-input-row');
  const chatInputEl = document.getElementById('chat-input');
  const chatSendBtnEl = document.getElementById('chat-send-btn');
  const chatUnreadEl = document.getElementById('chat-unread-badge');
  const actionDockEl = document.getElementById('action-dock');
  const btnActionDockEl = document.getElementById('btn-action-dock');
  const bottomDockToggleEl = document.getElementById('bottom-dock-toggle');
  const actionTrayEl = document.getElementById('action-tray');

  const CHAT_CHANNELS = [
    { id: 'world', label: '世界', cdHint: '10s' },
    { id: 'map', label: '地图', cdHint: '5s' },
    { id: 'nearby', label: '附近', cdHint: '可见·无CD' },
    { id: 'pm', label: '私聊', cdHint: '无CD' },
  ];
  const CHAT_CH_LABEL = { world: '世界', map: '地图', nearby: '附近', pm: '私聊' };
  const RECENT_PM_KEY = 'campus_recent_pm_v1';

  let chatOpen = false;
  let actionTrayOpen = false;
  let lastBottomTab = 'chat';
  let chatUnread = 0;
  let chatUnreadHasPm = false;
  let lastPmPartner = '';
  let recentPmPartners = [];
  let chatChannelMenuOpen = false;
  let pmCheckInFlight = false;
  let pmCheckTimer = null;
  let lastSubmittedDraft = '';
  const chatCdMs = { world: 10000, map: 5000, nearby: 0, pm: 0 };
  const chatCdUntil = { world: 0, map: 0, nearby: 0, pm: 0 };
  let lastOlReqAt = 0;
  let wsOnlineDirectory = [];
  let pmSuggestItems = [];
  let pmSuggestIndex = 0;
  let chatVerifyChecking = false;
  const chatMessages = [];

  function loadRecentPmPartners() {
    if (isGuestMode()) { recentPmPartners = []; return; }
    try {
      const raw = JSON.parse(scopedGetItem(RECENT_PM_KEY) || '[]');
      if (Array.isArray(raw)) {
        const selfLow = String(me?.name || '').trim().toLowerCase();
        const seen = new Set();
        recentPmPartners = [];
        for (const item of raw) {
          const nm = String(item || '').trim();
          const low = nm.toLowerCase();
          if (!nm || nm === '访客' || (selfLow && low === selfLow) || seen.has(low)) continue;
          seen.add(low);
          recentPmPartners.push(nm);
          if (recentPmPartners.length >= 3) break;
        }
        if (recentPmPartners[0] && !lastPmPartner) lastPmPartner = recentPmPartners[0];
      }
    } catch { recentPmPartners = []; }
  }

  function recordRecentPmPartner(name) {
    const nm = String(name || '').trim();
    if (!nm || nm === '访客') return;
    const low = nm.toLowerCase();
    const selfLow = String(me?.name || '').trim().toLowerCase();
    if (selfLow && low === selfLow) return;
    recentPmPartners = [nm, ...recentPmPartners.filter((x) => x.toLowerCase() !== low)].slice(0, 3);
    if (!isGuestMode()) {
      try { scopedSetItem(RECENT_PM_KEY, JSON.stringify(recentPmPartners)); } catch {}
    }
    if (chatChannelMenuOpen) renderChatChannelMenu();
  }

  function copyTextToClipboard(text) {
    const s = String(text ?? '');
    if (!s) return Promise.resolve(false);
    if (window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(s).then(() => true).catch(() => fallbackCopyText(s));
    }
    return Promise.resolve(fallbackCopyText(s));
  }

  function fallbackCopyText(s) {
    try {
      const ta = document.createElement('textarea');
      ta.value = s;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:2em;height:2em;padding:0;border:0;opacity:0;';
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      try { ta.setSelectionRange(0, s.length); } catch {}
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch {
      return false;
    }
  }

  // 未认证/游客在聊天栏底部展示轻量提示条（切至私聊时自动隐退，认证通过后完全隐藏）
  let chatVerifyBarEl = null;
  let chatVerifyBarTxtEl = null;
  let chatVerifyBarBtnEl = null;
  if (chatPaneEl && chatInputRowEl) {
    chatVerifyBarEl = el('div', 'chat-verify-bar');
    chatVerifyBarEl.id = 'chat-verify-bar';
    chatVerifyBarEl.hidden = true;
    chatVerifyBarTxtEl = el('span', 'chat-verify-bar-txt');
    chatVerifyBarBtnEl = el('button', 'chat-verify-bar-btn');
    chatVerifyBarBtnEl.type = 'button';
    chatVerifyBarBtnEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isGuestMode()) {
        requireAuth('登录并完成北航身份认证后即可在公屏发言', () => {
          syncChatInputPlaceholder();
        });
      } else {
        showVerif();
      }
    });
    chatVerifyBarEl.append(chatVerifyBarTxtEl, chatVerifyBarBtnEl);
    chatPaneEl.insertBefore(chatVerifyBarEl, chatInputRowEl);
  }

  function formatChatTime(ts) {
    const d = new Date(ts || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `[${hh}:${mm}]`;
  }

  function syncChatUnreadUI() {
    if (!chatUnreadEl) return;
    if (chatUnread > 0 && !chatOpen) {
      chatUnreadEl.hidden = false;
      chatUnreadEl.textContent = chatUnread > 99 ? '99+' : String(chatUnread);
      chatUnreadEl.classList.toggle('has-pm', chatUnreadHasPm);
    } else {
      chatUnreadEl.hidden = true;
      chatUnreadEl.textContent = '0';
      chatUnreadEl.classList.remove('has-pm');
    }
  }

  function syncChatVerifyBar() {
    if (!chatVerifyBarEl || !chatVerifyBarTxtEl || !chatVerifyBarBtnEl) return;
    const inPm = chatChannel === 'pm' || !!(chatInputEl && parseChatSlashCommand(chatInputEl.value));
    if (isVerifiedUser() || inPm) {
      chatVerifyBarEl.hidden = true;
      return;
    }
    if (isGuestMode()) {
      chatVerifyBarTxtEl.textContent = tr('登录并完成北航认证后可公屏发言');
      chatVerifyBarBtnEl.textContent = tr('登录 / 认证');
      chatVerifyBarBtnEl.hidden = false;
    } else {
      const vs = me?.v || me?.vstatus || 'none';
      if (vs === 'pending') {
        chatVerifyBarTxtEl.textContent = tr('身份认证审核中 · 通过后可公屏发言（可切私聊）');
        chatVerifyBarBtnEl.hidden = true;
      } else {
        chatVerifyBarTxtEl.textContent = tr('未认证仅可浏览公屏与私聊');
        chatVerifyBarBtnEl.textContent = tr('去认证');
        chatVerifyBarBtnEl.hidden = false;
      }
    }
    chatVerifyBarEl.hidden = false;
  }

  function syncChatInputPlaceholder() {
    setI18nAttr(chatInputEl, 'placeholder', getChatInputPlaceholder());
    syncChatVerifyBar();
    if (!chatMessages.length) renderCampusChatHistory(false);
  }

  function setChatChannelMenuOpen(next) {
    const want = !!next && chatOpen;
    chatChannelMenuOpen = want;
    if (chatChannelBtnEl) chatChannelBtnEl.setAttribute('aria-expanded', want ? 'true' : 'false');
    if (!chatChannelMenuEl) return;
    if (want) {
      renderChatChannelMenu();
      chatChannelMenuEl.hidden = false;
    } else {
      chatChannelMenuEl.hidden = true;
    }
  }

  function renderChatChannelMenu() {
    if (!chatChannelMenuEl) return;
    chatChannelMenuEl.textContent = '';
    for (const ch of CHAT_CHANNELS) {
      const btn = el('button', `chat-ch-opt ch-${ch.id}${chatChannel === ch.id && (ch.id !== 'pm' || !pmTarget) ? ' active' : ''}`);
      btn.type = 'button';
      btn.setAttribute('role', 'menuitemradio');
      btn.setAttribute('aria-checked', chatChannel === ch.id ? 'true' : 'false');
      const left = el('span', 'chat-ch-opt-l');
      left.append(el('span', `chat-ch-dot ch-${ch.id}`), el('span', 'chat-ch-opt-name', tr(ch.label)));
      const right = el('span', 'chat-ch-opt-cd', tr(ch.cdHint));
      btn.append(left, right);
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        selectChatChannel(ch.id, '');
      });
      chatChannelMenuEl.appendChild(btn);
    }
    if (recentPmPartners.length > 0) {
      chatChannelMenuEl.appendChild(el('div', 'chat-ch-sep'));
      chatChannelMenuEl.appendChild(el('div', 'chat-ch-recent-hd', tr('最近私聊')));
      for (const partner of recentPmPartners.slice(0, 3)) {
        const isAct = chatChannel === 'pm' && pmTarget.toLowerCase() === partner.toLowerCase();
        const rb = el('button', `chat-ch-opt chat-ch-recent-opt${isAct ? ' active' : ''}`);
        rb.type = 'button';
        rb.setAttribute('role', 'menuitem');
        const left = el('span', 'chat-ch-opt-l');
        left.append(el('span', 'chat-ch-dot ch-pm'), el('span', 'chat-ch-opt-name', partner));
        const right = el('span', 'chat-ch-opt-cd', tr('密聊'));
        rb.append(left, right);
        rb.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          selectChatChannel('pm', partner);
        });
        chatChannelMenuEl.appendChild(rb);
      }
    }
  }

  function syncChatChannelUI() {
    if (chatChannelBtnEl) {
      chatChannelBtnEl.className = `chat-ch-btn ch-${chatChannel}`;
    }
    if (chatChannelLblEl) {
      chatChannelLblEl.textContent = tr(CHAT_CH_LABEL[chatChannel] || '世界');
    }
    if (chatSendBtnEl) {
      const awaitingId = chatChannel === 'pm' && !pmTarget;
      chatSendBtnEl.textContent = tr(awaitingId ? '确认' : '发送');
    }
    setI18nAttr(chatInputEl, 'placeholder', getChatInputPlaceholder());
    syncChatPmAssistUI();
  }

  function selectChatChannel(chId, targetName = '') {
    const nextCh = (chId === 'map' || chId === 'nearby' || chId === 'pm') ? chId : 'world';
    setChatChannelMenuOpen(false);
    if (nextCh === 'pm') {
      if (isGuestMode()) {
        requireAuth('登录后即可发送校园私聊消息', () => {
          syncChatInputPlaceholder();
          selectChatChannel('pm', targetName);
        });
        return;
      }
      chatChannel = 'pm';
      const clean = String(targetName || '').trim();
      pmTarget = clean;
      if (chatInputEl) {
        if (!clean) chatInputEl.value = '';
        else if (chatInputEl.value.trim().startsWith('/') || chatInputEl.value.trim().startsWith('／')) chatInputEl.value = '';
        chatInputEl.focus();
      }
      online.requestOnlineList();
    } else {
      chatChannel = nextCh;
      prevPublicChannel = nextCh;
      pmTarget = '';
      if (chatInputEl) chatInputEl.focus();
    }
    syncChatChannelUI();
  }

  if (chatChannelBtnEl) {
    chatChannelBtnEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setChatChannelMenuOpen(!chatChannelMenuOpen);
    });
  }
  window.addEventListener('pointerdown', (e) => {
    if (!chatChannelMenuOpen) return;
    if (chatChannelMenuEl?.contains(e.target) || chatChannelBtnEl?.contains(e.target)) return;
    setChatChannelMenuOpen(false);
  });

  // 解析 /ID 私聊指令（保留快捷输入兼容）：支持 /昵称 消息、/8位数字ID 消息、/r 回复
  function parseChatSlashCommand(raw) {
    const s = String(raw == null ? '' : raw);
    const trimmedStart = s.replace(/^\s+/, '');
    if (!trimmedStart.startsWith('/') && !trimmedStart.startsWith('／')) return null;
    const rest = trimmedStart.slice(1);
    if (!rest) return { stage: 'pick', query: '', target: '', body: '', isReply: false };
    const spIdx = rest.search(/\s/);
    if (spIdx < 0) {
      return { stage: 'pick', query: rest, target: rest, body: '', isReply: rest.toLowerCase() === 'r' };
    }
    const token = rest.slice(0, spIdx);
    const body = rest.slice(spIdx + 1).trim();
    if (token.toLowerCase() === 'r') {
      const replyTo = lastPmPartner || recentPmPartners[0] || '';
      if (replyTo) {
        return { stage: 'compose', query: token, target: replyTo, body, isReply: true };
      }
      return { stage: 'no-reply', query: token, target: '', body, isReply: true };
    }
    return { stage: 'compose', query: token, target: token, body, isReply: false };
  }

  function getPmCandidateList(query) {
    const q = String(query || '').trim().toLowerCase();
    const selfNameLow = String(me?.name || '').toLowerCase();
    const selfUid = Number(me?.id || 0);
    const map = new Map();
    const upsert = (name, gid, isFriend) => {
      const nm = String(name || '').trim();
      if (!nm || nm === '访客') return;
      const key = nm.toLowerCase();
      if (selfNameLow && key === selfNameLow) return;
      const prev = map.get(key);
      if (prev) {
        if (gid && !prev.gid) prev.gid = String(gid);
        if (isFriend) prev.isFriend = true;
      } else {
        map.set(key, { name: nm, gid: String(gid || ''), isFriend: !!isFriend });
      }
    };
    if (Array.isArray(friendsState?.friends)) {
      for (const f of friendsState.friends) {
        if (f && f.presence?.online && Number(f.id) !== selfUid) upsert(f.name, f.gid, true);
      }
    }
    for (const u of wsOnlineDirectory) {
      if (u && Number(u.id) !== selfUid) upsert(u.name, u.gid, false);
    }
    for (const r of online.getRemoteList()) {
      if (r && r.name) upsert(r.name, '', false);
    }
    let arr = Array.from(map.values());
    if (q) {
      arr = arr.filter((x) => x.name.toLowerCase().includes(q) || (x.gid && x.gid.includes(q)));
    }
    arr.sort((a, b) => {
      if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
      if (q) {
        const aPre = a.name.toLowerCase().startsWith(q) || a.gid.startsWith(q);
        const bPre = b.name.toLowerCase().startsWith(q) || b.gid.startsWith(q);
        if (aPre !== bPre) return aPre ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    return arr.slice(0, 6);
  }

  function applyPmTargetToInput(targetName, keepBody = '') {
    if (!chatInputEl) return;
    const cleanTarget = String(targetName || '').trim();
    if (!cleanTarget) return;
    chatChannel = 'pm';
    pmTarget = cleanTarget;
    chatInputEl.value = keepBody || '';
    chatInputEl.focus();
    const len = chatInputEl.value.length;
    try { chatInputEl.setSelectionRange(len, len); } catch {}
    syncChatChannelUI();
  }

  function hideChatPmSuggest() {
    pmSuggestItems = [];
    pmSuggestIndex = 0;
    if (chatPmSuggestEl) {
      chatPmSuggestEl.hidden = true;
      chatPmSuggestEl.textContent = '';
    }
  }

  function renderChatPmSuggest(query) {
    if (!chatPmSuggestEl) return;
    const list = getPmCandidateList(query);
    pmSuggestItems = list;
    if (pmSuggestIndex >= list.length) pmSuggestIndex = 0;
    chatPmSuggestEl.textContent = '';
    if (list.length) {
      list.forEach((cand, idx) => {
        const opt = el('button', `chat-pm-opt${idx === pmSuggestIndex ? ' active' : ''}`);
        opt.type = 'button';
        opt.setAttribute('role', 'option');
        opt.setAttribute('aria-selected', idx === pmSuggestIndex ? 'true' : 'false');
        const left = el('span', 'chat-pm-opt-l');
        left.append(el('span', 'chat-pm-dot'), el('span', 'chat-pm-opt-name', cand.name));
        const right = el('span', 'chat-pm-opt-r');
        if (cand.gid) right.appendChild(el('span', 'chat-pm-opt-gid', cand.gid));
        if (cand.isFriend) right.appendChild(el('span', 'chat-pm-opt-fr', '好友'));
        opt.append(left, right);
        opt.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          applyPmTargetToInput(cand.name);
        });
        chatPmSuggestEl.appendChild(opt);
      });
    } else if (!query) {
      chatPmSuggestEl.appendChild(el('div', 'chat-pm-hint', tr('请输入私聊对象的昵称 ID 或 8 位校园号，回车确认')));
    } else {
      chatPmSuggestEl.hidden = true;
      return;
    }
    chatPmSuggestEl.hidden = false;
  }

  function syncChatPmAssistUI() {
    if (!chatInputEl) return;
    const cmd = parseChatSlashCommand(chatInputEl.value);
    const inPm = chatChannel === 'pm' || !!cmd;
    if (chatInputRowEl) chatInputRowEl.classList.toggle('is-pm-mode', inPm);
    syncChatVerifyBar();
    if (!chatOpen) {
      hideChatPmSuggest();
      if (chatPmBarEl) chatPmBarEl.hidden = true;
      return;
    }
    if (chatChannel === 'pm') {
      if (!pmTarget) {
        online.requestOnlineList();
        const q = chatInputEl.value.trim().replace(/^[/／]+/, '');
        if (q || wsOnlineDirectory.length > 0 || online.getRemoteList().length > 0) {
          renderChatPmSuggest(q);
        } else {
          hideChatPmSuggest();
        }
        if (chatPmBarEl && chatPmBarToEl) {
          setI18nText(chatPmBarToEl, '请先输入对方 ID（昵称或校园号）');
          if (chatPmBarChgEl) chatPmBarChgEl.hidden = true;
          chatPmBarEl.hidden = false;
        }
      } else {
        hideChatPmSuggest();
        if (chatPmBarEl && chatPmBarToEl) {
          setI18nText(chatPmBarToEl, `发送给：${pmTarget}`);
          if (chatPmBarChgEl) chatPmBarChgEl.hidden = false;
          chatPmBarEl.hidden = false;
        }
      }
      return;
    }
    if (!cmd) {
      hideChatPmSuggest();
      if (chatPmBarEl) chatPmBarEl.hidden = true;
      return;
    }
    if (cmd.stage === 'pick') {
      online.requestOnlineList();
      if (chatPmBarEl) chatPmBarEl.hidden = true;
      renderChatPmSuggest(cmd.query);
    } else if (cmd.stage === 'compose') {
      hideChatPmSuggest();
      if (chatPmBarEl && chatPmBarToEl) {
        setI18nText(
          chatPmBarToEl,
          cmd.isReply ? `快速回复：${cmd.target}` : `发送给：${cmd.target}`,
        );
        if (chatPmBarChgEl) chatPmBarChgEl.hidden = true;
        chatPmBarEl.hidden = false;
      }
    } else if (cmd.stage === 'no-reply') {
      hideChatPmSuggest();
      if (chatPmBarEl && chatPmBarToEl) {
        setI18nText(chatPmBarToEl, '暂无最近私聊对象，请直接输入对方 ID');
        if (chatPmBarChgEl) chatPmBarChgEl.hidden = true;
        chatPmBarEl.hidden = false;
      }
    }
  }

  function openPrivateChatPrompt(targetName = '') {
    if (isGuestMode()) {
      requireAuth('登录后即可发送校园私聊消息', () => {
        syncChatInputPlaceholder();
        openPrivateChatPrompt(targetName);
      });
      return;
    }
    if (isForumOpen()) closeForumDrawer();
    if (isSinglePageBladeMode() && hasAnyBladeOpen()) closeAllBlades();
    setChatOpen(true);
    selectChatChannel('pm', targetName);
  }

  function renderCampusChatHistory(forceScrollBottom = false) {
    if (!chatHistoryEl) return;
    const nearBottom = forceScrollBottom || (chatHistoryEl.scrollHeight - chatHistoryEl.scrollTop - chatHistoryEl.clientHeight < 36);
    chatHistoryEl.textContent = '';
    if (!chatMessages.length) {
      const emptyTip = isGuestMode()
        ? '暂无聊天消息，登录并完成北航身份认证后可发言'
        : (isVerifiedUser()
          ? '暂无聊天消息，点击左侧切换世界 / 地图 / 附近 / 私聊'
          : '暂无聊天消息，完成北航身份认证后可公屏发言，或切换私聊');
      chatHistoryEl.appendChild(el('div', 'chat-empty', emptyTip));
      return;
    }
    for (const item of chatMessages) {
      const isPm = item.kind === 'pm';
      const ch = isPm ? 'pm' : ((item.channel === 'map' || item.channel === 'nearby') ? item.channel : 'world');
      const cls = isPm
        ? (item.isMe ? 'chat-msg pm me' : 'chat-msg pm')
        : (item.isMe ? `chat-msg ch-${ch} me` : `chat-msg ch-${ch}`);
      const row = el('div', cls);

      // 聊天时间加半角 []，点击时间区域一键复制消息内容
      const timeEl = el('span', 'chat-msg-time clickable', formatChatTime(item.ts));
      timeEl.title = tr('点击复制这条聊天内容');
      timeEl.setAttribute('role', 'button');
      timeEl.setAttribute('tabindex', '0');
      const doCopy = (e) => {
        e.stopPropagation();
        e.preventDefault();
        copyTextToClipboard(item.text).then((ok) => {
          showBanner(ok ? '已复制聊天内容' : '复制失败，请手动选中复制');
        });
      };
      timeEl.onclick = doCopy;
      timeEl.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') doCopy(e); };
      row.appendChild(timeEl);

      if (isPm) {
        row.appendChild(el('span', 'chat-pm-tag', tr('私聊')));
        const partner = item.isMe ? item.to : item.from;
        const label = tr(item.isMe ? `我 → ${item.to}：` : `${item.from} → 我：`);
        const nmEl = el('span', 'chat-msg-name clickable', label);
        nmEl.title = tr(`点击查看 ${partner} 个人主页`);
        nmEl.onclick = (e) => {
          e.stopPropagation();
          openProfileByUserIdOrName(item.userId || 0, partner);
        };
        row.appendChild(nmEl);
      } else {
        row.appendChild(el('span', `chat-ch-tag ch-${ch}`, tr(CHAT_CH_LABEL[ch] || '世界')));
        const canClick = !item.isMe && item.name && item.name !== '访客';
        const dispName = item.name === '访客' ? tr('访客') : item.name;
        const nmEl = el('span', canClick ? 'chat-msg-name clickable' : 'chat-msg-name', getLang() === 'zh' ? `${dispName}：` : `${dispName}:`);
        if (canClick) {
          nmEl.title = tr(`点击查看 ${item.name} 个人主页`);
          nmEl.onclick = (e) => {
            e.stopPropagation();
            openProfileByUserIdOrName(item.userId || 0, item.name);
          };
        }
        row.appendChild(nmEl);
      }
      // 聊天正文保持纯粹可复制文本，不再弹出「密聊/举报」菜单
      row.appendChild(el('span', 'chat-msg-text', item.text));
      chatHistoryEl.appendChild(row);
    }
    if (nearBottom) {
      chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
    }
  }

  function loadCampusChatHistory(list) {
    if (!Array.isArray(list)) return;
    const seen = new Set(chatMessages.map((x) => `${x.kind || 'public'}|${x.channel || 'world'}|${x.ts}|${x.name}|${x.text}`));
    let added = false;
    for (const r of list) {
      if (!r || !r.s) continue;
      const ch = (r.ch === 'map' || r.ch === 'nearby') ? r.ch : 'world';
      const nm = String(r.n || '同学');
      const txt = String(r.s);
      const ts = Number(r.ts) || Date.now();
      const key = `public|${ch}|${ts}|${nm}|${txt}`;
      if (seen.has(key)) continue;
      seen.add(key);
      chatMessages.push({
        kind: 'public',
        channel: ch,
        name: nm,
        text: txt,
        ts,
        isMe: !isGuestMode() && !!me?.name && nm === me.name,
      });
      added = true;
    }
    if (chatMessages.length > 80) chatMessages.splice(0, chatMessages.length - 80);
    if (added) renderCampusChatHistory(true);
  }

  function appendCampusChatMessage(item) {
    if (!item || !item.text) return;
    const isPm = item.kind === 'pm';
    const ch = isPm ? 'pm' : ((item.channel === 'map' || item.channel === 'nearby') ? item.channel : 'world');
    chatMessages.push({
      kind: isPm ? 'pm' : 'public',
      channel: ch,
      from: String(item.from || item.name || '同学'),
      fromGid: String(item.fromGid || ''),
      to: String(item.to || ''),
      toGid: String(item.toGid || ''),
      name: String(item.name || item.from || '同学'),
      text: String(item.text),
      ts: Number(item.ts) || Date.now(),
      isMe: !!item.isMe,
    });
    if (chatMessages.length > 80) chatMessages.splice(0, chatMessages.length - 80);
    if (!chatOpen && !item.isMe) {
      chatUnread++;
      if (isPm) chatUnreadHasPm = true;
      syncChatUnreadUI();
    }
    renderCampusChatHistory(!!item.isMe);
  }

  function syncBottomDockContainer() {
    const anyOpen = chatOpen || actionTrayOpen;
    const activeTab = actionTrayOpen ? 'action' : (chatOpen ? 'chat' : '');
    document.body.classList.toggle('chat-open', chatOpen);
    document.body.classList.toggle('action-open', actionTrayOpen);
    if (chatDockEl) {
      chatDockEl.classList.remove('dragging');
      chatDockEl.classList.toggle('open', anyOpen);
      if (activeTab) chatDockEl.dataset.dockTab = activeTab;
      else delete chatDockEl.dataset.dockTab;
    }
    if (chatPanelEl) {
      chatPanelEl.style.height = '';
      chatPanelEl.setAttribute('aria-hidden', anyOpen ? 'false' : 'true');
    }
    if (chatPaneEl) chatPaneEl.hidden = !chatOpen;
    if (actionTrayEl) actionTrayEl.hidden = !actionTrayOpen;
    if (actionDockEl) actionDockEl.classList.toggle('open', actionTrayOpen);
    if (chatHandleEl) {
      chatHandleEl.setAttribute('aria-expanded', chatOpen ? 'true' : 'false');
      setI18nAttr(chatHandleEl, 'title', chatOpen ? '点击或下拉收起聊天框' : '点击或上拉打开聊天框');
    }
    if (btnActionDockEl) {
      btnActionDockEl.setAttribute('aria-expanded', actionTrayOpen ? 'true' : 'false');
    }
    if (bottomDockToggleEl) {
      bottomDockToggleEl.setAttribute('aria-expanded', anyOpen ? 'true' : 'false');
      setI18nAttr(bottomDockToggleEl, 'title', anyOpen ? '收起面板' : '展开面板');
    }
  }

  function setChatOpen(nextOpen) {
    const want = !!nextOpen;
    if (want && !chatOpen) trackFeature('ui_chat_open');
    chatOpen = want;
    if (want) lastBottomTab = 'chat';
    if (want && actionTrayOpen) actionTrayOpen = false;
    if (!want) setChatChannelMenuOpen(false);
    syncBottomDockContainer();
    if (chatOpen) {
      chatUnread = 0;
      chatUnreadHasPm = false;
      syncChatUnreadUI();
      syncChatChannelUI();
      renderCampusChatHistory(true);
    } else {
      hideChatPmSuggest();
      if (chatPmBarEl) chatPmBarEl.hidden = true;
      if (chatInputEl && document.activeElement === chatInputEl) {
        chatInputEl.blur();
      }
    }
  }

  if (chatPmBarChgEl && chatInputEl) {
    chatPmBarChgEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pmTarget = '';
      chatInputEl.value = '';
      chatInputEl.focus();
      online.requestOnlineList();
      syncChatChannelUI();
    });
  }

  if (chatPmBarXEl && chatInputEl) {
    chatPmBarXEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const cmd = parseChatSlashCommand(chatInputEl.value);
      chatChannel = prevPublicChannel || 'world';
      pmTarget = '';
      if (cmd) chatInputEl.value = cmd.body || '';
      chatInputEl.focus();
      syncChatChannelUI();
    });
  }

  // 移动端软键盘弹起实时感知（visualViewport），自动抬升底部聊天框/社团输入栏并隐藏底栏防遮挡
  if (typeof window !== 'undefined' && window.visualViewport) {
    const syncVirtualKeyboardInset = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const kbH = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const kbOpen = kbH > 90;
      document.documentElement.style.setProperty('--kb-h', `${kbOpen ? kbH : 0}px`);
      document.body.classList.toggle('kb-open', kbOpen);
    };
    window.visualViewport.addEventListener('resize', syncVirtualKeyboardInset);
    window.visualViewport.addEventListener('scroll', syncVirtualKeyboardInset);
    window.addEventListener('focusout', () => setTimeout(syncVirtualKeyboardInset, 120));
  }

  if (chatDockEl) {
    chatDockEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    chatDockEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }

  if (chatHandleEl && chatPanelEl && chatDockEl) {
    let draggingChat = false;
    let dragPointerId = null;
    let dragStartY = 0;
    let dragStartChatOpen = false;
    let dragStartAnyOpen = false;
    let dragBaseH = 0;
    let dragMoved = false;
    const getExpandedPanelHeight = () => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      if (vh <= 540 && vw > vh) return Math.min(156, Math.round(vh * 0.40));
      if (vw <= 600 && vh > vw) return Math.min(220, Math.round(vh * 0.34));
      return Math.min(198, Math.round(vh * 0.30));
    };
    chatHandleEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      draggingChat = true;
      dragPointerId = e.pointerId;
      dragStartY = e.clientY;
      dragStartChatOpen = chatOpen;
      dragStartAnyOpen = chatOpen || actionTrayOpen;
      dragBaseH = dragStartAnyOpen ? (chatPanelEl.getBoundingClientRect().height || getExpandedPanelHeight()) : 0;
      dragMoved = false;
      try { chatHandleEl.setPointerCapture(e.pointerId); } catch {}
    });
    const onChatDragMove = (e) => {
      if (!draggingChat || (dragPointerId !== null && e.pointerId !== dragPointerId)) return;
      const dy = dragStartY - e.clientY;
      if (!dragMoved && Math.abs(dy) > 5) {
        dragMoved = true;
        if (!dragStartAnyOpen) {
          if (chatPaneEl) chatPaneEl.hidden = false;
          if (actionTrayEl) actionTrayEl.hidden = true;
        }
        chatDockEl.classList.add('dragging');
      }
      if (dragMoved) {
        const maxH = getExpandedPanelHeight();
        chatPanelEl.style.height = `${Math.round(Math.max(0, Math.min(maxH, dragBaseH + dy)))}px`;
      }
    };
    const endChatDrag = (e, canceled = false) => {
      if (!draggingChat || (dragPointerId !== null && e.pointerId !== dragPointerId)) return;
      draggingChat = false;
      const pid = dragPointerId;
      dragPointerId = null;
      try { if (pid !== null) chatHandleEl.releasePointerCapture(pid); } catch {}
      chatDockEl.classList.remove('dragging');
      chatPanelEl.style.height = '';
      if (canceled) { syncBottomDockContainer(); return; }
      if (!dragMoved) { setChatOpen(!dragStartChatOpen); return; }
      const dy = dragStartY - e.clientY;
      if (dragStartAnyOpen) {
        if (dy <= -24) {
          actionTrayOpen = false;
          setChatOpen(false);
        } else {
          syncBottomDockContainer();
        }
      } else {
        setChatOpen(dy > 24);
      }
    };
    window.addEventListener('pointermove', onChatDragMove);
    window.addEventListener('pointerup', (e) => endChatDrag(e, false));
    window.addEventListener('pointercancel', (e) => endChatDrag(e, true));
  }

  if (chatInputEl) {
    chatInputEl.addEventListener('focus', () => {
      if (clearMovementKeys) clearMovementKeys();
      syncChatPmAssistUI();
    });
    chatInputEl.addEventListener('input', () => {
      pmSuggestIndex = 0;
      syncChatPmAssistUI();
    });
    chatInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const suggestOpen = !!(chatPmSuggestEl && !chatPmSuggestEl.hidden && pmSuggestItems.length > 0);
      const curQuery = chatChannel === 'pm' && !pmTarget
        ? chatInputEl.value.trim().replace(/^[/／]+/, '')
        : (parseChatSlashCommand(chatInputEl.value)?.query || '');
      if (suggestOpen && e.key === 'ArrowDown') {
        e.preventDefault();
        pmSuggestIndex = (pmSuggestIndex + 1) % pmSuggestItems.length;
        renderChatPmSuggest(curQuery);
        return;
      }
      if (suggestOpen && e.key === 'ArrowUp') {
        e.preventDefault();
        pmSuggestIndex = (pmSuggestIndex - 1 + pmSuggestItems.length) % pmSuggestItems.length;
        renderChatPmSuggest(curQuery);
        return;
      }
      if (suggestOpen && e.key === 'Tab') {
        e.preventDefault();
        const pick = pmSuggestItems[pmSuggestIndex] || pmSuggestItems[0];
        if (pick) applyPmTargetToInput(pick.name);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (chatChannelMenuOpen) {
          setChatChannelMenuOpen(false);
        } else if (chatPmSuggestEl && !chatPmSuggestEl.hidden) {
          hideChatPmSuggest();
        } else {
          chatInputEl.blur();
        }
      }
    });
    chatInputEl.addEventListener('keyup', (e) => e.stopPropagation());
  }

  if (chatInputRowEl && chatInputEl) {
    chatInputRowEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      setChatChannelMenuOpen(false);
      const raw = chatInputEl.value;
      const text = raw.trim();
      if (!text) {
        chatInputEl.focus();
        return;
      }
      if (isGuestMode()) {
        requireAuth('登录并完成北航身份认证后即可发言', () => {
          syncChatChannelUI();
          setChatOpen(true);
          setTimeout(() => chatInputEl.focus(), 100);
        });
        return;
      }
      // 1) 私聊模式：第一次输入的是对方 ID，验证在线后锁定对象；之后直接发密聊（无 CD）
      if (chatChannel === 'pm') {
        if (!pmTarget) {
          const cleanId = text.replace(/^[/／]+/, '').split(/\s+/)[0].trim();
          if (!cleanId) {
            showBanner('请输入私聊对象 ID');
            chatInputEl.focus();
            return;
          }
          if (pmCheckInFlight) return;
          if (!online.checkPrivateTarget(cleanId)) {
            wakeWS();
            showBanner('正在连接校园联机聊天，请稍后再试');
            return;
          }
          pmCheckInFlight = true;
          if (pmCheckTimer) clearTimeout(pmCheckTimer);
          pmCheckTimer = setTimeout(() => { pmCheckInFlight = false; pmCheckTimer = null; }, 4000);
          return;
        }
        if (!online.whisper(pmTarget, text)) {
          wakeWS();
          showBanner('正在连接校园联机聊天，请稍后再试');
          return;
        }
        chatInputEl.value = '';
        syncChatPmAssistUI();
        return;
      }
      // 2) 兼容 /ID 消息 快捷指令（绝不漏发到公屏）
      const pmCmd = parseChatSlashCommand(raw);
      if (pmCmd) {
        if (pmCmd.stage === 'no-reply') {
          showBanner('暂无可回复的私聊对象，请先切换私聊输入对方 ID');
          chatInputEl.focus();
          return;
        }
        if (pmCmd.stage === 'pick') {
          const pickName = pmSuggestItems[pmSuggestIndex]?.name || pmCmd.target;
          if (pickName) {
            selectChatChannel('pm', '');
            if (!online.checkPrivateTarget(pickName)) {
              wakeWS();
              showBanner('正在连接校园联机聊天，请稍后再试');
            } else {
              pmCheckInFlight = true;
            }
          } else {
            selectChatChannel('pm', '');
          }
          return;
        }
        if (!pmCmd.body) {
          showBanner('请输入私聊内容');
          chatInputEl.focus();
          return;
        }
        if (!online.whisper(pmCmd.target, pmCmd.body)) {
          wakeWS();
          showBanner('正在连接校园联机聊天，请稍后再试');
          return;
        }
        chatInputEl.value = '';
        syncChatPmAssistUI();
        return;
      }
      // 3) 世界 / 地图 / 附近：校验北航校园身份认证
      if (!isVerifiedUser()) {
        if (chatVerifyChecking) return;
        chatVerifyChecking = true;
        try {
          if (apiAvailable) {
            try {
              const fresh = await api('/api/me');
              if (fresh && fresh.user) {
                me = { ...fresh.user };
                syncChatChannelUI();
              }
            } catch {}
          }
          if (!isVerifiedUser()) {
            const vs = me?.v || me?.vstatus || 'none';
            if (vs === 'pending') {
              showBanner('你的校园身份认证正在审核中，通过后即可在公屏发言');
            } else {
              showBanner('未认证账号不能在公屏发言，请先完成北航校园身份认证');
              showVerif();
            }
            return;
          }
        } finally {
          chatVerifyChecking = false;
        }
      }
      // 4) 分频道冷却检查（世界 10s / 地图 5s / 附近无 CD）；冷却中在通用提示位置显示「冷却中 x 秒后可发出」
      const cdUntil = chatCdUntil[chatChannel] || 0;
      if (cdUntil > Date.now()) {
        const remSec = Math.max(1, Math.ceil((cdUntil - Date.now()) / 1000));
        showBanner(`冷却中 ${remSec} 秒后可发出`);
        return;
      }
      lastSubmittedDraft = text;
      if (!online.say(text, chatChannel)) {
        wakeWS();
        showBanner('正在连接校园联机聊天，请稍后再试');
        return;
      }
      chatInputEl.value = '';
      syncChatPmAssistUI();
    });
  }

  renderCampusChatHistory(false);
  syncChatChannelUI();
  syncChatUnreadUI();
  const _isLocalDevChat = typeof window !== 'undefined' && (window.location?.hostname === '127.0.0.1' || window.location?.hostname === 'localhost');
  if (_isLocalDevChat) {
    window.__campusChat = {
      open: () => setChatOpen(true),
      close: () => setChatOpen(false),
      toggle: () => setChatOpen(!chatOpen),
      isOpen: () => chatOpen,
      getCount: () => chatMessages.length,
      getMessages: () => chatMessages.map((x) => ({ ...x })),
      startPm: (target = '') => openPrivateChatPrompt(target),
      setChannel: (ch, target = '') => selectChatChannel(ch, target),
      getChannel: () => chatChannel,
      getPmTarget: () => pmTarget,
      getRecentPm: () => recentPmPartners.slice(),
      getCdState: () => ({ ms: { ...chatCdMs }, until: { ...chatCdUntil } }),
      setPhotoMode: (on) => setPhotoMode(on),
      isPhotoMode: () => photoModeActive,
    };
  }

  // ---- 3D 方块小人互动动作面板（与聊天共用同一外框，坐下 / 表演 / 跳舞 / 招手 / 鼓掌 / 欢呼 / 鞠躬 / 躺平，支持快捷键 B / 1-8 与联机实时同步） ----
  function setActionTrayOpen(nextOpen) {
    const want = !!nextOpen;
    actionTrayOpen = want;
    if (want) lastBottomTab = 'action';
    if (want && chatOpen) {
      chatOpen = false;
      setChatChannelMenuOpen(false);
      hideChatPmSuggest();
      if (chatPmBarEl) chatPmBarEl.hidden = true;
      if (chatInputEl && document.activeElement === chatInputEl) {
        chatInputEl.blur();
      }
    }
    syncBottomDockContainer();
    if (actionTrayOpen) renderActionTray();
  }

  function syncActionDockUI() {
    const curAct = player.getAction ? player.getAction() : '';
    const meta = getCharacterActionMeta(curAct);
    if (actionDockEl) actionDockEl.classList.toggle('has-active', Boolean(meta));
    if (btnActionDockEl) {
      const lblEl = btnActionDockEl.querySelector('.action-handle-lbl');
      if (lblEl) {
        const zh = meta ? meta.label : '动作';
        lblEl.dataset.i18nZh = zh;
        lblEl.textContent = tr(zh);
      }
    }
    if (actionTrayOpen) renderActionTray();
  }

  let _patrolBtnRefs = null;

  function formatCompactActionTime(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    if (s <= 60) return `${s}s`;
    if (s % 60 === 0) return `${s / 60}min`;
    return `${Math.floor(s / 60)}m${s % 60}s`;
  }

  function syncPatrolActionButtons() {
    if (!_patrolBtnRefs) return;
    const {
      flyBtn, flySub, smokeBtn, smokeSub, bounceBtn, bounceSub, poundBtn, poundSub,
      snowShovelBtn, snowShovelSub, snowCraftBtn, snowCraftSub, snowThrowBtn, snowThrowSub,
    } = _patrolBtnRefs;
    if (patrolCtrl) {
      const st = patrolCtrl.state;
      const curAct = player.getAction ? player.getAction() : '';
      if (flyBtn && flySub) {
        const flying = patrolCtrl.isFlying();
        const hasTime = st.flySec > 0.05;
        flyBtn.classList.toggle('active', flying);
        flyBtn.classList.toggle('has-time', hasTime);
        flyBtn.classList.toggle('is-empty', !hasTime);
        flySub.textContent = hasTime
          ? formatCompactActionTime(st.flySec)
          : `${st.points % 5}/5`;
        flyBtn.title = hasTime
          ? `起飞（剩余 ${formatCompactActionTime(st.flySec)}，仅飞行时扣时，停飞暂停；当前能量 ${st.points} 点）`
          : `暂无起飞时间！抓捕室外吸烟违纪满 5 点即可获得 1 分钟起飞时间（当前 ${st.points} 点）`;
      }
      if (smokeBtn && smokeSub) {
        const smoking = st.smokingRemSec > 0;
        const noSmoke = st.noSmokeRemSec > 0;
        const onCd = st.smokeCdRemSec > 0;
        smokeBtn.classList.toggle('active', smoking);
        smokeBtn.classList.toggle('is-cooling', !smoking && (noSmoke || onCd));
        if (smoking) smokeSub.textContent = `${Math.ceil(st.smokingRemSec)}s`;
        else if (noSmoke) smokeSub.textContent = `禁${formatCompactActionTime(st.noSmokeRemSec)}`;
        else if (onCd) smokeSub.textContent = formatCompactActionTime(st.smokeCdRemSec);
        else smokeSub.textContent = '';
        smokeBtn.title = tr('吸烟（CD 10分钟，读条15秒不可打断，完成后获3次捶地并附带1分钟烟味，周围10米同学会捂鼻；被抓将贴红牌举无烟校园牌3分钟且只能走路）');
      }
      if (bounceBtn && bounceSub) {
        const bouncing = patrolCtrl.isBouncing();
        const hasTime = st.bounceSec > 0.05;
        bounceBtn.classList.toggle('active', bouncing);
        bounceBtn.classList.toggle('has-time', hasTime);
        bounceBtn.classList.toggle('is-empty', !hasTime);
        bounceSub.textContent = hasTime
          ? formatCompactActionTime(st.bounceSec)
          : '0s';
        bounceBtn.title = hasTime
          ? tr(`弹跳 BUFF（剩余 ${formatCompactActionTime(st.bounceSec)}，仅开启时扣时，关闭暂停）`)
          : tr('暂无弹跳 BUFF！提交 BUG 反馈或共创素材，被采纳即获 30 秒弹跳时间');
      }
      if (poundBtn && poundSub) {
        const pounding = curAct === 'pound';
        const cnt = Math.max(0, Math.floor(st.poundCount || 0));
        poundBtn.classList.toggle('active', pounding);
        poundBtn.classList.toggle('has-time', cnt > 0);
        poundBtn.classList.toggle('is-empty', cnt <= 0 && !pounding);
        poundSub.textContent = pounding ? tr('捶地中') : String(cnt);
        poundBtn.title = cnt > 0
          ? tr(`捶地（剩余 ${cnt} 次）：跪地不断捶打地面痛苦后悔`)
          : tr('暂无「捶地」次数！完成一次室外「吸烟」动作即可获得 3 次');
      }
    }
    const sf = getSnowFightHudState ? getSnowFightHudState() : null;
    if (snowShovelBtn && snowShovelSub) {
      const shCd = sf ? (sf.shovelCdSec || 0) : 0;
      const shTxt = shCd > 0 ? formatCompactActionTime(shCd) : '';
      if (snowShovelSub.textContent !== shTxt) snowShovelSub.textContent = shTxt;
      snowShovelBtn.classList.toggle('is-cooling', shCd > 0);
      snowShovelBtn.title = shCd > 0
        ? `铲雪人冷却中（剩余 ${formatCompactActionTime(shCd)}，CD 5 分钟）`
        : '铲除挡在一级车行道上的雪人（CD 5 分钟）';
    }
    if (snowCraftBtn && snowCraftSub) {
      const balls = sf ? sf.balls : 0;
      const maxBalls = sf ? sf.maxBalls : 3;
      const cdSec = sf ? sf.craftCdSec : 0;
      const isCooling = balls < maxBalls && cdSec > 0;
      const craftSubTxt = isCooling ? `${balls}/${maxBalls} · ${cdSec}s` : `${balls}/${maxBalls}`;
      if (snowCraftSub.textContent !== craftSubTxt) snowCraftSub.textContent = craftSubTxt;
      snowCraftBtn.classList.toggle('is-cooling', isCooling);
      snowCraftBtn.classList.toggle('is-full', balls >= maxBalls);
      snowCraftBtn.title = balls >= maxBalls
        ? `雪球已满（${balls}/${maxBalls}），选中目标后点「扔雪球」`
        : (isCooling
          ? `搓雪球冷却中（${cdSec}s，当前 ${balls}/${maxBalls}）`
          : `搓雪球（当前 ${balls}/${maxBalls}，30 秒 1 个，最多带 ${maxBalls} 个）`);
    }
    if (snowThrowBtn && snowThrowSub) {
      const hasTgt = !!(sf && sf.hasTarget);
      const balls = sf ? sf.balls : 0;
      const maxBalls = sf ? sf.maxBalls : 3;
      const throwSubTxt = `${balls}/${maxBalls}`;
      if (snowThrowSub.textContent !== throwSubTxt) snowThrowSub.textContent = throwSubTxt;
      snowThrowBtn.classList.toggle('has-target', hasTgt);
      snowThrowBtn.classList.toggle('active', hasTgt && balls > 0);
      snowThrowBtn.classList.toggle('is-empty', balls <= 0);
      snowThrowBtn.title = balls <= 0
        ? '暂无雪球，请先点击「搓雪球」'
        : (hasTgt
          ? `向选中目标扔雪球（当前 ${balls}/${maxBalls}）`
          : `点击同学或行人选中目标后扔雪球（当前 ${balls}/${maxBalls}）`);
    }
  }

  function renderActionTray() {
    if (!actionTrayEl) return;
    const curAct = player.getAction ? player.getAction() : '';
    actionTrayEl.textContent = '';
    for (const act of CHARACTER_ACTIONS) {
      const b = el('button', `action-btn${curAct === act.id ? ' active' : ''}`);
      b.type = 'button';
      b.dataset.action = act.id;
      b.title = tr(act.label);
      b.append(
        el('span', 'action-btn-lbl', tr(act.label)),
      );
      b.onclick = (e) => {
        e.stopPropagation();
        triggerCharacterAction(act.id, { toggle: true });
      };
      actionTrayEl.appendChild(b);
    }

    // 玩法说明居中悬浮窗（起飞 / 吸烟 / 堆雪人 / 打雪仗各自独立精简，雪景说明纯文字无图标）
    const openPatrolRuleModal = (topic = 'fly') => {
      let ov = document.getElementById('patrol-rule-modal');
      if (!ov) {
        ov = el('div', 'patrol-rule-overlay');
        ov.id = 'patrol-rule-modal';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.innerHTML = `
          <div class="patrol-rule-card">
            <div class="patrol-rule-head">
              <span class="patrol-rule-modal-title"></span>
              <button type="button" class="patrol-rule-close" aria-label="关闭">×</button>
            </div>
            <div class="patrol-rule-body">
              <div class="patrol-rule-pane" data-pane="fly">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 攒能量点</div>
                  <div class="patrol-rule-txt">认证同学靠近室外吸烟者点「抓捕」亮红牌 +1 点（禁行区开车抓捕已关闭，全校道路与广场均可自由骑行驾车）。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 满 5 点充能起飞</div>
                  <div class="patrol-rule-txt">每满 5 点，点击左上角小地图下方点数即可充能 +60s 起飞时长。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">3. 飞行与牵手</div>
                  <div class="patrol-rule-txt" id="patrol-rule-fly-ctrl">电脑按住 Space 升起、C / Ctrl 下降，手机按住「升起 / 下降」，触底自动落地；可上屋顶漫步，飞行中靠近同学可牵手带飞 1 人。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">4. 金名与「校园卫士」</div>
                  <div class="patrol-rule-txt">满 5 点解锁金名；满 50 点获「校园卫士」，骑电车变为执勤摩托（全场畅行、下车停留 1 分钟仅本人可骑回）。每次违纪扣除 5 点。</div>
                </div>
              </div>
              <div class="patrol-rule-pane" data-pane="smoke">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 室外吸烟得捶地</div>
                  <div class="patrol-rule-txt">仅限室外，冷却 10 分钟，持续 15 秒不可打断，吸完得 +3 次捶地动作次数。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 烟味与捂鼻反应</div>
                  <div class="patrol-rule-txt">吸完烟后会附带 1 分钟「烟味」状态，周围 10 米内的同学和行人都会自动捂着鼻子。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">3. 被抓红牌处罚</div>
                  <div class="patrol-rule-txt">吸烟属违纪，发起扣除 5 点；15 秒内被认证同学亮红牌抓捕，将中断并脸贴红牌、举「无烟校园」牌 3 分钟（仅限走路）。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">4. 共创得弹跳与二段跳</div>
                  <div class="patrol-rule-txt" id="patrol-rule-bounce-ctrl">提交 BUG 反馈、建议或共创素材被采纳后可获 +30s 弹跳时长；开启后脚底出现旋风气流，单按跳跃/空格一段跳，空中再按触发前空翻二段跳。</div>
                </div>
              </div>
              <div class="patrol-rule-pane" data-pane="snowman">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 放置与装扮</div>
                  <div class="patrol-rule-txt">仅限学院路室外雪地。点击雪人可在旁边装扮眼镜、红/蓝围巾与礼帽/毛线帽，头顶署名显示 3 秒后渐隐。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 数量与时长</div>
                  <div class="patrol-rule-txt">每人最多 5 个，堆第 6 个会融化第 1 个；每个存活 3 分钟。</div>
                </div>
              </div>
              <div class="patrol-rule-pane" data-pane="snowshovel">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 清理车行道</div>
                  <div class="patrol-rule-txt">靠近挡在一级车行道上的雪人可点此铲除；自己堆的雪人在任意位置均可铲除。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 冷却时长</div>
                  <div class="patrol-rule-txt">每次铲除雪人冷却 5 分钟。</div>
                </div>
              </div>
              <div class="patrol-rule-pane" data-pane="snowball">
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">1. 搓球与扔球</div>
                  <div class="patrol-rule-txt">点「搓雪球」攒雪球（30 秒 1 个，最多带 3 个）；点击同学或行人脚底出现选择圈后，点「扔雪球」即可砸出（再点同一同学可打开个人主页加好友）。</div>
                </div>
                <div class="patrol-rule-item">
                  <div class="patrol-rule-tit">2. 血条与昏倒</div>
                  <div class="patrol-rule-txt">首次被砸显 5 格血条，30 秒回 1 格；归 0 昏倒，起身回满并带 10 秒保护。</div>
                </div>
              </div>
            </div>
          </div>
        `;
        ov.addEventListener('pointerdown', (e) => e.stopPropagation());
        ov.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
        ov.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.target === ov) closeModal();
        });
        const closeModal = () => { ov.classList.remove('open'); };
        ov.querySelector('.patrol-rule-close')?.addEventListener('click', (e) => {
          e.stopPropagation();
          closeModal();
        });
        const selectPane = (tab) => {
          const titleMap = {
            fly: '起飞与执法',
            smoke: '吸烟与捶地',
            snowman: '堆雪人',
            snowshovel: '铲雪人',
            snowball: '打雪仗',
          };
          const useTab = Object.prototype.hasOwnProperty.call(titleMap, tab) ? tab : 'fly';
          const tEl = ov.querySelector('.patrol-rule-modal-title');
          const rawTitle = titleMap[useTab];
          if (tEl) {
            tEl.dataset.i18nZh = rawTitle;
            tEl.textContent = tr(rawTitle);
          }
          const touchUI = isMobileTouchUI();
          const flyCtrlEl = ov.querySelector('#patrol-rule-fly-ctrl');
          if (flyCtrlEl) {
            const rawFlyCtrl = touchUI
              ? '按住右侧「升起 / 下降」控制高度，触底自动落地；可上屋顶漫步，飞行中靠近同学可牵手带飞 1 人。'
              : '电脑按住 Space 升起、C / Ctrl 下降，手机按住「升起 / 下降」，触底自动落地；可上屋顶漫步，飞行中靠近同学可牵手带飞 1 人。';
            flyCtrlEl.dataset.i18nZh = rawFlyCtrl;
            flyCtrlEl.textContent = tr(rawFlyCtrl);
          }
          const bounceCtrlEl = ov.querySelector('#patrol-rule-bounce-ctrl');
          if (bounceCtrlEl) {
            const rawBounceCtrl = touchUI
              ? '提交 BUG 反馈、建议或共创素材被采纳后可获 +30s 弹跳时长；开启后脚底出现旋风气流，点按「跳跃」一段跳，空中再点触发前空翻二段跳。'
              : '提交 BUG 反馈、建议或共创素材被采纳后可获 +30s 弹跳时长；开启后脚底出现旋风气流，单按跳跃/空格一段跳，空中再按触发前空翻二段跳。';
            bounceCtrlEl.dataset.i18nZh = rawBounceCtrl;
            bounceCtrlEl.textContent = tr(rawBounceCtrl);
          }
          ov.querySelectorAll('.patrol-rule-pane').forEach((pn) => pn.classList.toggle('active', pn.dataset.pane === useTab));
          if (window.__CAMPUS_I18N__?.translateNodeTree) {
            window.__CAMPUS_I18N__.translateNodeTree(ov);
          }
        };
        ov._selectTab = selectPane;
        window.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && ov.classList.contains('open')) closeModal();
        });
        document.body.appendChild(ov);
      }
      ov._selectTab?.(topic);
      ov.classList.add('open');
    };

    // 第 3 行（4 格严齐 4×3，窗口尺寸不变）：🪽 起飞 / 🚬 吸烟 / 🦘 弹跳 / 👊 捶地
    const mkPatrolBtn = (id, lblText, extraCls, onClick, infoTopic = '') => {
      const b = el('button', `action-btn action-btn-patrol ${extraCls}`);
      b.type = 'button';
      b.dataset.action = id;
      const lbl = el('span', 'action-btn-lbl', lblText);
      const sub = el('span', 'action-btn-timer', '');
      b.append(lbl, sub);
      if (infoTopic) {
        const info = el('span', 'patrol-info-dot', '!');
        info.title = '玩法说明';
        info.setAttribute('role', 'button');
        info.setAttribute('aria-label', `${lblText}玩法说明`);
        info.addEventListener('pointerdown', (e) => e.stopPropagation());
        info.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearTimeout(info._guideFlashTimer);
          info.classList.remove('is-guide-flash');
          openPatrolRuleModal(infoTopic);
        });
        b.appendChild(info);
      }
      b.onclick = (e) => {
        e.stopPropagation();
        onClick();
      };
      actionTrayEl.appendChild(b);
      return { btn: b, sub };
    };

    const fly = mkPatrolBtn('patrol_fly', '起飞', 'patrol-fly', () => {
      patrolCtrl?.toggleFly(player.isRiding && player.isRiding());
      syncPatrolActionButtons();
    }, 'fly');
    const smoke = mkPatrolBtn('patrol_smoke', '吸烟', 'patrol-smoke', () => {
      patrolCtrl?.requestSmoke(player.isRiding && player.isRiding(), player.position.x >= 1100);
      syncPatrolActionButtons();
    }, 'smoke');
    const bounce = mkPatrolBtn('patrol_bounce', '弹跳', 'patrol-bounce', () => {
      patrolCtrl?.toggleBounce(player.isRiding && player.isRiding());
      syncPatrolActionButtons();
    });
    const pound = mkPatrolBtn('patrol_pound', '捶地', 'patrol-pound', () => {
      const already = (player.getAction ? player.getAction() : '') === 'pound';
      patrolCtrl?.requestPound(player.isRiding && player.isRiding(), already);
      syncPatrolActionButtons();
    });

    _patrolBtnRefs = {
      flyBtn: fly.btn, flySub: fly.sub,
      smokeBtn: smoke.btn, smokeSub: smoke.sub,
      bounceBtn: bounce.btn, bounceSub: bounce.sub,
      poundBtn: pound.btn, poundSub: pound.sub,
    };
    syncPatrolActionButtons();

    // 第 4 行（限定雪景动作：堆雪人 / 铲雪人 / 搓雪球 / 扔雪球，4 列与上方严齐、无图标，均带「限定」角标 + 「!」玩法说明）
    actionTrayEl.classList.add('has-snow-row');
    const snowRow = el('div', 'action-snow-row');
    const mkSnowBtn = (id, lblText, infoTopic, onClick, { withSub = false } = {}) => {
      const b = el('button', 'action-btn action-btn-snow');
      b.type = 'button';
      b.dataset.action = id;
      b.title = `${lblText}（限定）`;
      const lbl = el('span', 'action-btn-lbl', tr(lblText));
      const sub = withSub ? el('span', 'action-btn-timer', '') : null;
      const badge = el('span', 'action-limited-badge', tr('限定'));
      const info = el('span', 'patrol-info-dot', '!');
      info.title = '玩法说明';
      info.setAttribute('role', 'button');
      info.setAttribute('aria-label', `${lblText}玩法说明`);
      info.addEventListener('pointerdown', (e) => e.stopPropagation());
      info.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPatrolRuleModal(infoTopic);
      });
      if (sub) b.append(lbl, sub, badge, info);
      else b.append(lbl, badge, info);
      b.onclick = (e) => {
        e.stopPropagation();
        onClick();
      };
      snowRow.appendChild(b);
      return { btn: b, lbl, sub };
    };
    mkSnowBtn('snow_build', '堆雪人', 'snowman', () => {
      if (typeof onBuildSnowman === 'function') onBuildSnowman();
    });
    const snowShovel = mkSnowBtn('snow_shovel', '铲雪人', 'snowshovel', () => {
      if (typeof onShovelSnowman === 'function') {
        onShovelSnowman();
        syncPatrolActionButtons();
      }
    }, { withSub: true });
    const snowCraft = mkSnowBtn('snow_craft', '搓雪球', 'snowball', () => {
      if (typeof onCraftSnowball === 'function') {
        onCraftSnowball();
        syncPatrolActionButtons();
      }
    }, { withSub: true });
    const snowThrow = mkSnowBtn('snow_throw', '扔雪球', 'snowball', () => {
      if (typeof onThrowSnowball === 'function') {
        const res = onThrowSnowball();
        if (res === 'aim' && isMobileTouchUI()) setActionTrayOpen(false);
        syncPatrolActionButtons();
      } else if (typeof onSnowballAction === 'function') {
        onSnowballAction();
        syncPatrolActionButtons();
      } else if (typeof onStartSnowballAim === 'function') {
        if (onStartSnowballAim()) setActionTrayOpen(false);
      }
    }, { withSub: true });
    actionTrayEl.appendChild(snowRow);
    _patrolBtnRefs.snowShovelBtn = snowShovel.btn;
    _patrolBtnRefs.snowShovelSub = snowShovel.sub;
    _patrolBtnRefs.snowCraftBtn = snowCraft.btn;
    _patrolBtnRefs.snowCraftSub = snowCraft.sub;
    _patrolBtnRefs.snowThrowBtn = snowThrow.btn;
    _patrolBtnRefs.snowThrowSub = snowThrow.sub;
    syncPatrolActionButtons();
  }

  function triggerCharacterAction(actionId, opts = { toggle: true }) {
    if (!player || player.qteLocked) return '';
    if (patrolCtrl && (patrolCtrl.isSmoking() || patrolCtrl.isFainted() || patrolCtrl.isCarried())) {
      showBanner(tr('当前状态无法切换动作'));
      return '';
    }
    if (player.isRiding && player.isRiding()) {
      showBanner(tr('使用载具时无法发出动作'));
      return '';
    }
    if (actionId === 'smoke') {
      patrolCtrl?.requestSmoke(false);
      return 'smoke';
    }
    if (actionId === 'fly') {
      patrolCtrl?.toggleFly(false);
      return patrolCtrl?.isFlying() ? 'fly' : '';
    }
    if (actionId === 'pound') {
      const already = (player.getAction ? player.getAction() : '') === 'pound';
      patrolCtrl?.requestPound(false, already);
      return already ? '' : 'pound';
    }
    if (patrolCtrl?.isFlying()) {
      patrolCtrl.stopFlySilent();
    }
    const prev = player.getAction ? player.getAction() : '';
    const next = player.setAction ? player.setAction(actionId, opts) : '';
    if (next && next !== prev) {
      trackFeature('ui_action_emote');
      const meta = getCharacterActionMeta(next);
      if (meta) showBanner(tr(meta.label));
    }
    syncActionDockUI();
    return next;
  }

  function triggerActionByIndex(idx) {
    const act = CHARACTER_ACTIONS[idx];
    if (!act) return '';
    return triggerCharacterAction(act.id, { toggle: true });
  }

  player.onActionChange = (act) => {
    syncActionDockUI();
    online.actionChanged(act);
  };

  if (actionDockEl) {
    actionDockEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    actionDockEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }
  if (btnActionDockEl) {
    btnActionDockEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setActionTrayOpen(!actionTrayOpen);
    });
  }
  if (bottomDockToggleEl) {
    bottomDockToggleEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (chatOpen || actionTrayOpen) {
        actionTrayOpen = false;
        setChatOpen(false);
      } else if (lastBottomTab === 'action') {
        setActionTrayOpen(true);
      } else {
        setChatOpen(true);
      }
    });
  }
  if (_isLocalDevChat) {
    window.__campusActions = {
      list: () => CHARACTER_ACTIONS.map((a) => ({ id: a.id, icon: a.icon, label: a.label, key: a.key })),
      trigger: (id, opts) => triggerCharacterAction(id, opts || { toggle: false }),
      stop: () => player.clearAction(),
      get: () => (player.getAction ? player.getAction() : ''),
      open: () => setActionTrayOpen(true),
      close: () => setActionTrayOpen(false),
      toggle: () => setActionTrayOpen(!actionTrayOpen),
      isOpen: () => actionTrayOpen,
    };
  }

  // ---- 账号本地状态同步 & AI 助手「肖肖学姐」子模块挂载 ----
  function loadAuthenticatedLocalState() {
    if (isGuestMode()) return;
    loadRecentPmPartners();
    try {
      const rawSet = JSON.parse(scopedGetItem(LOCAL_SET_KEY) || '{}');
      Object.assign(settings, DEFAULT_SET, rawSet);
      if (!rawSet._default3dPerspV3) {
        settings.viewMode = 'free';
        settings.projection = 'persp';
        settings._default3dV2 = true;
        settings._default3dPerspV3 = true;
        _migratedDefault3dPersp = true;
        saveSettings();
      }
      settings.artStyle = 'hd';
      settings.quality = (settings.quality === 'normal' || settings.quality === 'ultra') ? settings.quality : 'high';
      settings.powerSave = rawSet.powerSave === true;
      settings.projection = settings.projection === 'ortho' ? 'ortho' : 'persp';
      settings.viewMode = settings.viewMode === 'iso25d' ? 'iso25d' : 'free';
      settings.clickMove = rawSet.clickMove === true;
      if (!['day', 'sunset', 'night'].includes(settings.timePreset)) {
        settings.timePreset = 'day';
      }
      settings.snowMode = rawSet.snowMode !== false;
      settings.follow = true;
      if (settings.speed === 'swift') settings.speed = 'fast';
      if (settings.speed !== 'slow' && settings.speed !== 'std' && settings.speed !== 'fast') settings.speed = 'std';
      player.setSpeedMode(settings.speed);
      setTimePreset(settings.timePreset);
      if (setQuality) setQuality(settings.quality, true);
      if (setPowerSave) setPowerSave(settings.powerSave, true);
      if (setProjection) setProjection(settings.projection, true);
      if (setViewMode) setViewMode(settings.viewMode, true);
      if (setClickMove) setClickMove(settings.clickMove, true);
      if (setSnowEnabled) setSnowEnabled(settings.snowMode, true);
      if (rawSet.keybinds && typeof rawSet.keybinds === 'object') {
        applyKeybindsObject(rawSet.keybinds, { persist: true });
      }
      syncCamPillsUI();
    } catch {}

    try {
      const savedOutfit = JSON.parse(scopedGetItem(LOCAL_OUTFIT_KEY) || 'null');
      if (savedOutfit && typeof savedOutfit === 'object' && typeof savedOutfit.hdCharId === 'number' && CAMPUS_13_OUTFITS[savedOutfit.hdCharId]) {
        currentOutfit = buildCampusOutfit(savedOutfit.hdCharId, {
          customHairColor: savedOutfit.customHairColor || '',
          customShirtColor: savedOutfit.customShirtColor || '',
          customPantsColor: savedOutfit.customPantsColor || '',
        });
        player.setOutfit(currentOutfit);
      }
    } catch {}

    try {
      const savedAv = JSON.parse(scopedGetItem(LOCAL_AVATAR_KEY) || 'null');
      if (savedAv && typeof savedAv.id === 'string' && AVATAR_PRESETS.some((p) => p.id === savedAv.id)) {
        selectedAvatarId = savedAv.id;
      }
    } catch {}

    aiApiCfg = { baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
    try {
      const savedAi = JSON.parse(scopedGetItem(LOCAL_AI_CFG_KEY) || 'null');
      if (savedAi && typeof savedAi === 'object') {
        if (typeof savedAi.baseUrl === 'string' && savedAi.baseUrl.trim()) aiApiCfg.baseUrl = savedAi.baseUrl.trim();
        if (typeof savedAi.apiKey === 'string') aiApiCfg.apiKey = savedAi.apiKey.trim();
        if (typeof savedAi.model === 'string' && savedAi.model.trim()) aiApiCfg.model = savedAi.model.trim();
      }
    } catch {}

    xiaoxiaoUI?.loadLocalCache();
  }

  function resetGuestLocalState() {
    Object.assign(settings, DEFAULT_SET);
    player.setSpeedMode(settings.speed);
    setTimePreset(settings.timePreset);
    if (setQuality) setQuality(settings.quality, true);
    if (setPowerSave) setPowerSave(!!settings.powerSave, true);
    if (setProjection) setProjection(settings.projection, true);
    if (setViewMode) setViewMode(settings.viewMode, true);
    if (setClickMove) setClickMove(!!settings.clickMove, true);
    if (setSnowEnabled) setSnowEnabled(settings.snowMode !== false, true);
    syncCamPillsUI();

    currentOutfit = getCampusOutfitById(0);
    selectedAvatarId = AVATAR_PRESETS[0].id;
    savedAvatarPng = null;
    player.setOutfit(currentOutfit);

    aiApiCfg = { baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
    xiaoxiaoUI?.resetGuest();
  }

  xiaoxiaoUI = initCampusXiaoxiaoUI({
    btnXiaoxiao,
    isGuestMode,
    getMe: () => me,
    getAiApiCfg: () => aiApiCfg,
    scopedGetItem,
    scopedSetItem,
    requestCompletion: requestXiaoxiaoCompletion,
    renderMeAvatarCanvas: () => renderAvatarPresetCanvas(getSelectedAvatarPreset(), currentOutfit, 40, 40),
    showBanner,
    requireAuth,
    isModalOpen: () => modalOpen,
    closeModal,
    closeForumDrawer,
    closeCamDropdown,
    closeLangDropdown,
    syncDockActive,
    clearMovementKeys,
    showSettings,
  });

  // ESC 依次关闭弹窗、设置下拉、最左抽页、肖肖学姐聊天窗或社区；按 / 快速打开聊天并预填 / 私聊指令；按移动键自动关闭好友/个人抽页并立即自由移动
  window.addEventListener('keydown', (e) => {
    if (keybindCaptureHandler && keybindCaptureHandler(e)) return;
    if (openBlades.length > 0 && !modalOpen && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && e.keyCode !== 229 && isDirectionKeyCode(e.code)) {
      const isEditableNode = (n) => !!(n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable));
      const inEditable = isEditableNode(document.activeElement) || isEditableNode(e.target);
      const inBladeFormMode =
        (isBladeOpen('friends') && friendsSubTab === 'add') ||
        (isBladeOpen('profile') && profileBladeMode === 'self-edit');
      if (!inEditable && !inBladeFormMode) {
        closeAllBlades();
      }
    }
    if ((e.key === '/' || (e.code === 'Slash' && !e.shiftKey)) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const ae = document.activeElement;
      const inEditable = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable);
      const mapOpen = !!document.getElementById('map-overlay')?.classList.contains('open');
      if (!inEditable && !modalOpen && !isForumOpen() && !isXiaoxiaoOpen() && !isBladeBlockingCampus() && !mapOpen && !document.body.classList.contains('qte-active')) {
        e.preventDefault();
        e.stopPropagation();
        openPrivateChatPrompt('');
        return;
      }
    }
    if (e.key === 'Escape') {
      if (modalOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal();
        return;
      }
      if (isSettingsOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeSettingsDropdown();
        return;
      }
      if (hasAnyBladeOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeTopmostBlade();
        return;
      }
      if (isXiaoxiaoOpen()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (xiaoxiaoUI?.isMemoryOpen()) { xiaoxiaoUI.closeMemory(); return; }
        closeXiaoxiaoChat();
        return;
      }
      if (isForumOpen()) { closeForumDrawer(); return; }
      if (actionTrayOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setActionTrayOpen(false);
        return;
      }
      if (player.getAction && player.getAction()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        player.clearAction();
      }
    }
  }, true);

  // ---- 每帧更新远程 3D 玩家动画与头顶 2D 气泡/名牌/举牌投影 ----
  const _proj = new THREE.Vector3();
  const _smokeSmellSources = [];
  let sendTick = 0;

  function projectOverhead(dom, worldX, headY, worldZ, nameText, sayText, sayAlpha, signText, cam, viewW, viewH, pt = null, snowHp = 5) {
    const hasPatrolTag = !!(pt && (pt.dz || pt.ns || pt.sm || pt.gd || pt.p > 0));
    const showSnowHp = Number.isFinite(snowHp) && snowHp < 5;
    const showAny = !!(nameText || (sayText && sayAlpha > 0) || signText || hasPatrolTag || showSnowHp);
    if (!showAny) {
      dom.wrap.style.display = 'none';
      return;
    }
    _proj.set(worldX, headY, worldZ).project(cam);
    if (_proj.z > 1 || _proj.z < -1 || _proj.x < -1.15 || _proj.x > 1.15 || _proj.y < -1.15 || _proj.y > 1.15) {
      dom.wrap.style.display = 'none';
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * viewW;
    const sy = (-_proj.y * 0.5 + 0.5) * viewH;
    if (dom.wrap.style.display !== 'flex') dom.wrap.style.display = 'flex';
    const transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(-50%, -100%)`;
    if (dom.lastTransform !== transform) {
      dom.wrap.style.transform = transform;
      dom.lastTransform = transform;
    }
    // 绝大多数帧名牌文本和状态不变，跳过重复的 DOM 写入和样式计算。
    if (!pt && !sayText && !showSnowHp && dom.plainName === nameText && dom.plainSign === signText) return;
    dom.plainName = (!pt && !sayText && !showSnowHp) ? nameText : null;
    dom.plainSign = signText;

    // 极简克制 5 格打雪仗血条（满血隐藏，仅受损时显示在名牌正上方）
    if (dom.hpBar && dom.hpSegs) {
      if (showSnowHp) {
        const hp = Math.max(0, Math.min(5, Math.floor(snowHp)));
        dom.hpBar.hidden = false;
        dom.hpBar.classList.toggle('is-mid', hp <= 3 && hp > 1);
        dom.hpBar.classList.toggle('is-low', hp <= 1);
        for (let i = 0; i < dom.hpSegs.length; i++) {
          dom.hpSegs[i].classList.toggle('on', i < hp);
        }
      } else {
        dom.hpBar.hidden = true;
      }
    }

    // 头顶状态图标（眩晕 / 吸烟中；禁烟惩罚改由角色 3D 手举「无烟校园」标语牌呈现）
    if (dom.status) {
      let stTxt = '';
      let stCls = 'oh-status';
      if (pt?.dz) { stTxt = tr('💫 眩晕'); stCls = 'oh-status is-dizzy'; }
      else if (pt?.sm) { stTxt = tr('🚬 吸烟中'); stCls = 'oh-status is-smoking'; }
      if (stTxt) {
        dom.status.style.display = 'inline-flex';
        if (dom.status.className !== stCls) dom.status.className = stCls;
        if (dom.status.textContent !== stTxt) dom.status.textContent = stTxt;
      } else {
        dom.status.style.display = 'none';
      }
    }

    // 50 点「校园卫士」头顶称号（无框纯文字，与头顶 ID 同款描边风格）
    if (dom.title) {
      if (pt?.gd) {
        const gdTxt = tr('校园卫士');
        dom.title.style.display = 'inline-flex';
        if (dom.title.textContent !== gdTxt) dom.title.textContent = gdTxt;
      } else {
        dom.title.style.display = 'none';
      }
    }

    if (nameText) {
      dom.nm.style.display = 'block';
      const wantAlarm = !!(pt?.al || pt?.sm);
      const wantGold = !wantAlarm && !!pt?.gn;
      dom.nm.classList.toggle('is-alarm', wantAlarm);
      dom.nm.classList.toggle('is-gold', wantGold);
      if (dom.nm.textContent !== nameText) dom.nm.textContent = nameText;
    } else {
      dom.nm.style.display = 'none';
    }

    // 金点已统一移至左上角小地图下方显示，头顶 ID 仅保留原样与上方无框小字称号
    if (dom.dots) {
      dom.dots.style.display = 'none';
      if (dom._dotsKey) { dom._dotsKey = ''; dom.dots.textContent = ''; }
    }

    if (signText) {
      dom.sg.style.display = 'block';
      if (dom.sg.textContent !== signText) dom.sg.textContent = signText;
    } else {
      dom.sg.style.display = 'none';
    }
    if (sayText && sayAlpha > 0) {
      dom.bub.style.display = 'block';
      dom.bub.style.opacity = sayAlpha.toFixed(2);
      if (dom.bub.textContent !== sayText) dom.bub.textContent = sayText;
    } else {
      dom.bub.style.display = 'none';
    }
  }

  function calcSayAlpha(entry, now) {
    if (!entry.say) return 0;
    const age = now - entry.sayAt;
    if (age > SAY_MS) { entry.say = null; return 0; }
    return age > SAY_MS - 800 ? (SAY_MS - age) / 800 : 1;
  }

  let cachedOverheadW = (overheadLayer && overheadLayer.clientWidth) || window.innerWidth;
  let cachedOverheadH = (overheadLayer && overheadLayer.clientHeight) || window.innerHeight;
  const syncOverheadViewport = () => {
    cachedOverheadW = (overheadLayer && overheadLayer.clientWidth) || window.innerWidth;
    cachedOverheadH = (overheadLayer && overheadLayer.clientHeight) || window.innerHeight;
  };
  window.addEventListener('resize', syncOverheadViewport);

  function update(dt) {
    if (parallelWorldMode) return;
    const cam = getCamera();
    if (cam) cam.updateMatrixWorld();

    sendTick += dt;
    if (sendTick >= 0.12) {
      sendTick = 0;
      sendPos(false);
    }

    const viewW = cachedOverheadW || window.innerWidth;
    const viewH = cachedOverheadH || window.innerHeight;
    const now = performance.now();

    if (patrolCtrl) {
      patrolCtrl.update(dt, {
        campusId: activeCampusId,
        x: player.position.x,
        z: player.position.z,
        vehicle: player.vehicle || null,
      });
      if (player.setRedCard) player.setRedCard(patrolCtrl.hasRedCard());
      if (player.setNoSmokeSign) player.setNoSmokeSign(patrolCtrl.isWalkOnly() && !(player.isRiding && player.isRiding()));
      if (player.setSmokeSmell) player.setSmokeSmell(patrolCtrl.hasSmell());
      if (player.setFlyActive) player.setFlyActive(patrolCtrl.isFlying());
      player.bounceActive = patrolCtrl.isBouncing();
      player.walkOnly = patrolCtrl.isWalkOnly();
      player.patrolLocked = patrolCtrl.isSmoking() || patrolCtrl.isFainted();
      // 兜底防昏倒/吸烟动作卡死：一旦服务端或本地倒计时归零，立刻解除 faint/smoke 动作恢复自由行动
      if (!patrolCtrl.isFainted() && player.getAction && player.getAction() === 'faint') {
        if (player.clearAction) player.clearAction();
      }
      if (!patrolCtrl.isSmoking() && player.getAction && player.getAction() === 'smoke') {
        if (player.clearAction) player.clearAction();
      }
      player.carryRole = patrolCtrl.isCarrying() ? 'leader' : (patrolCtrl.isCarried() ? 'partner' : '');
      _patrolHudTick += dt;
      if (_patrolHudTick >= 0.22) {
        _patrolHudTick = 0;
        syncPatrolStatusHud();
        if (actionTrayOpen) syncPatrolActionButtons();
      }
    }

    // 远程停放中的其他校园卫士执勤车警灯爆闪更新
    if (otherParkedPatrolBikes.size) {
      const tStrobe = now * 0.001;
      for (const pb of otherParkedPatrolBikes.values()) {
        if (pb.ctrl && typeof pb.ctrl.updateStrobe === 'function') pb.ctrl.updateStrobe(tStrobe);
      }
    }

    // 汇总全图当前所有「烟味」散发源（含本人与其他联机玩家），用于 10 米内同学与行人自动触发捂鼻动作
    _smokeSmellSources.length = 0;
    const SMELL_R2 = SMOKE_SMELL_RADIUS_M * SMOKE_SMELL_RADIUS_M;
    const selfIndoor = player.position.x >= 1100;
    if (patrolCtrl && patrolCtrl.hasSmell()) {
      _smokeSmellSources.push({
        id: 'self',
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        indoor: selfIndoor,
      });
    }
    for (const o of others.values()) {
      if (!o.inited || !o.patrol?.sl) continue;
      _smokeSmellSources.push({
        id: o.id,
        x: o.wx,
        y: o.gy ?? 0.08,
        z: o.wz,
        indoor: o.wx >= 1100,
      });
    }
    const isNearOtherSmell = (excludeId, x, y, z, indoor) => {
      for (let si = 0; si < _smokeSmellSources.length; si++) {
        const s = _smokeSmellSources[si];
        if (s.id === excludeId || s.indoor !== indoor) continue;
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz <= SMELL_R2 && Math.abs(y - s.y) <= 3.5) return true;
      }
      return false;
    };
    if (player.setNoseCover) {
      player.setNoseCover(isNearOtherSmell('self', player.position.x, player.position.y, player.position.z, selfIndoor));
    }

    // 远程联机 3D 玩家平滑插值 + 步态/骑行/驾车/交互动作/红牌/警车涂装/飞行高程/牵手同行动画（Pass 1）
    const remotePassengers = [];
    const remoteCarried = [];
    for (const o of others.values()) {
      if (!o.inited) continue;
      const farAtStart = isRemoteBeyondDetailRange(o.wx, o.wz);
      const resting = !o.patrol && !o.action && !o.snowHitTimer && !_smokeSmellSources.length
        && (farAtStart || (o.targetX - o.wx) ** 2 + (o.targetZ - o.wz) ** 2 <= 0.08 ** 2);
      setRemoteRestPose(o.mesh, resting);
      if (!farAtStart) {
        setPixelHumanRedCard(o.mesh, !!o.patrol?.rc);
        setPixelHumanNoSmokeSign(o.mesh, !!o.patrol?.ns && !o.vehicleCtrl);
        updateSmokeSmellWisps(o.mesh, !!o.patrol?.sl && !o.vehicleCtrl, dt);
      }
      if (o.patrol && o.patrol.cb > 0) {
        if (o.vehicleCtrl && o.vehicleCtrl.group) {
          remoteGroup.remove(o.vehicleCtrl.group);
          o.vehicleCtrl = null;
          o.vehicleKey = '';
        }
        remoteCarried.push(o);
        continue;
      }
      const rideSpec = parseRemoteRideAction(o.action);
      if (rideSpec && rideSpec.isPassenger) {
        o.isPassenger = true;
        o.passengerDriverId = rideSpec.driverId;
        o.passengerSeat = rideSpec.seat;
        if (o.vehicleCtrl && o.vehicleCtrl.group) {
          remoteGroup.remove(o.vehicleCtrl.group);
          o.vehicleCtrl = null;
          o.vehicleKey = '';
        }
        remotePassengers.push(o);
        continue;
      }
      o.isPassenger = false;
      o.passengerDriverId = 0;
      o.passengerSeat = 0;

      if (rideSpec) {
        o.carSeatCount = rideSpec.seatCount || 1;
        o.carMaxSeats = rideSpec.maxSeats || (rideSpec.isCar ? 4 : 2);
        const wantPolice = !!(rideSpec.isScooter && o.patrol?.gd);
        if (!o.vehicleCtrl || o.vehicleKey !== rideSpec.key) {
          if (o.vehicleCtrl && o.vehicleCtrl.group) {
            remoteGroup.remove(o.vehicleCtrl.group);
          }
          const vc = rideSpec.isCar
            ? createDrivableCarMesh({
                kind: rideSpec.carKind,
                colorHex: rideSpec.colorHex,
                scale: 1.0,
              })
            : createRideableVehicleMesh({
                isScooter: rideSpec.isScooter,
                colorHex: rideSpec.colorHex,
                scale: 1.0,
                policeLivery: wantPolice,
              });
          disableRemoteRealtimeShadows(vc.group);
          applyCampusPixelShading(vc.group);
          remoteGroup.add(vc.group);
          o.vehicleCtrl = vc;
          o.vehicleKey = rideSpec.key;
          o.rideCrank = 0;
          o.steerLean = 0;
          o.mesh.visible = !rideSpec.isCar;
          o.mesh.rotation.order = rideSpec.isCar ? 'XYZ' : 'YXZ';
        } else if (o.vehicleCtrl.setPoliceLivery && o.vehicleCtrl.policeLivery !== wantPolice) {
          o.vehicleCtrl.setPoliceLivery(wantPolice);
          disableRemoteRealtimeShadows(o.vehicleCtrl.group);
          if (wantPolice) applyCampusPixelShading(o.vehicleCtrl.group);
        }
      } else if (o.vehicleCtrl) {
        if (o.vehicleCtrl.group) remoteGroup.remove(o.vehicleCtrl.group);
        o.vehicleCtrl = null;
        o.vehicleKey = '';
        o.carSeatCount = 0;
        o.carMaxSeats = 0;
        o.steerLean = 0;
        o.mesh.visible = true;
        o.mesh.rotation.order = 'XYZ';
        o.mesh.rotation.z = 0;
      }

      const prevX = o.wx;
      const prevZ = o.wz;
      const dx = o.targetX - o.wx;
      const dz = o.targetZ - o.wz;
      const dist = Math.hypot(dx, dz);
      const step = Math.min(1, dt * 8.5);
      o.wx += dx * step;
      o.wz += dz * step;
      const movedDist = Math.hypot(o.wx - prevX, o.wz - prevZ);
      o.elev = (o.elev || 0) + ((o.targetElev || 0) - (o.elev || 0)) * Math.min(1, dt * 10);
      const baseGy = getGroundY ? getGroundY(o.wx, o.wz, o.elev) : 0.08;
      const gy = (o.elev > baseGy + 0.15) ? o.elev : baseGy;
      o.gy = gy;
      o.mesh.position.set(o.wx, gy, o.wz);
      const moveYaw = dist > 0.12 ? Math.atan2(dx, dz) : o.targetYaw;
      const nextYaw = smoothYaw(o.yaw, moveYaw, dt * (o.vehicleCtrl?.isCar ? 7.5 : 12));

      if (farAtStart) {
        o.yaw = nextYaw;
        o.mesh.visible = !o.vehicleCtrl?.isCar;
        o.mesh.rotation.set(0, o.yaw, o.vehicleCtrl && !o.vehicleCtrl.isCar ? (o.steerLean || 0) : 0);
        if (o.vehicleCtrl?.group) {
          o.vehicleCtrl.group.position.set(o.wx, gy, o.wz);
          o.vehicleCtrl.group.rotation.set(0, o.yaw, o.steerLean || 0);
        }
        hideRemoteOverhead(o);
        continue;
      }

      const limbs = o.mesh.userData.limbs;
      let remHeadOff = 0;
      if (o.vehicleCtrl) {
        let dYaw = nextYaw - o.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const yawRate = dYaw / Math.max(dt, 1e-4);
        o.yaw = nextYaw;
        o.speedRatio = Math.min(1, movedDist / Math.max(dt * (o.vehicleCtrl.isCar ? 14 : 10), 0.04));
        if (o.vehicleCtrl.isCar) {
          o.mesh.visible = false;
          const steerA = Math.max(-0.42, Math.min(0.42, yawRate * 0.12));
          const rollA = Math.max(-0.055, Math.min(0.055, yawRate * 0.014)) * Math.min(1, movedDist / Math.max(dt * 6, 0.02));
          o.steerLean = (o.steerLean || 0) + (rollA - (o.steerLean || 0)) * (1 - Math.exp(-10 * dt));
          o.vehicleCtrl.group.position.set(o.wx, gy, o.wz);
          o.vehicleCtrl.group.rotation.set(0, o.yaw, 0);
          o.vehicleCtrl.updateMotion(movedDist, steerA, o.steerLean, 0, movedDist < 0.005);
          remHeadOff = getActionHeadOffset('drive_car', o.vehicleCtrl.carKind || 'sedan');
        } else {
          o.mesh.visible = true;
          const targetLean = Math.max(-0.22, Math.min(0.22, -yawRate * 0.045)) * Math.min(1, movedDist / Math.max(dt * 4, 0.02));
          o.steerLean = (o.steerLean || 0) + (targetLean - (o.steerLean || 0)) * (1 - Math.exp(-10 * dt));
          o.mesh.rotation.set(0, o.yaw, o.steerLean);
          o.vehicleCtrl.group.position.set(o.wx, gy, o.wz);
          o.vehicleCtrl.group.rotation.set(0, o.yaw, o.steerLean);
          if (!o.vehicleCtrl.isScooter && movedDist > 0.002) {
            o.rideCrank = ((o.rideCrank || 0) + movedDist * 3.1) % (Math.PI * 200);
          }
          o.vehicleCtrl.updateMotion(movedDist, o.rideCrank || 0);
          applyRidePose(limbs, o.vehicleCtrl.isScooter, o.rideCrank || 0, o.speedRatio, {
            steerLean: o.steerLean,
            isSilhouette: false,
          });
          remHeadOff = getActionHeadOffset(o.vehicleCtrl.isScooter ? 'ride_scooter' : 'ride_bike');
        }
      } else {
        o.mesh.visible = true;
        o.yaw = nextYaw;
        o.mesh.rotation.set(0, o.yaw, 0);
        const isRemFly = o.action === 'fly' || !!o.patrol?.fl;
        const isRemLockAct = o.action === 'smoke' || o.action === 'faint' || !!o.patrol?.sm || !!o.patrol?.dz;
        const isRemSkate = o.action === 'skate';
        if (!isRemSkate) setIceSkatesVisible(limbs, false);
        if (isRemFly) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'fly', o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset('fly');
        } else if (isRemLockAct) {
          o.actionTime = (o.actionTime || 0) + dt;
          const lAct = (o.patrol?.dz || o.action === 'faint') ? 'faint' : 'smoke';
          applyActionPose(limbs, lAct, o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset(lAct);
        } else if (isRemSkate) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, 'skate', o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset('skate');
        } else if (dist > 0.08) {
          o.walkPhase += dt * 9.5;
          applyStridePose(limbs, o.walkPhase, 0.62, dist > 3.5);
        } else if (o.action) {
          o.actionTime = (o.actionTime || 0) + dt;
          applyActionPose(limbs, o.action, o.actionTime, { isSilhouette: false });
          remHeadOff = getActionHeadOffset(o.action);
        } else if (!resting) {
          resetNeutralPose(limbs);
        }
        if (o.patrol?.cl > 0) {
          applyHandHoldOverlay(limbs, 'leader', isRemFly);
        } else if (o.patrol?.ns) {
          applyHoldNoSmokeSignOverlay(limbs);
        } else if (!isRemFly && !isRemLockAct && !o.action && isNearOtherSmell(o.id, o.wx, gy, o.wz, o.wx >= 1100)) {
          applyNoseCoverOverlay(limbs, now * 0.001 + (Number(o.id) % 13) * 0.7);
        }
        if (o.snowHitTimer > 0) {
          o.snowHitTimer = Math.max(0, o.snowHitTimer - dt);
          applySnowHitOverlay(limbs, o.snowHitTimer, 2.6, false);
        } else if (limbs._snowHitFx?.group?.visible) {
          applySnowHitOverlay(limbs, 0, 2.6, false);
        }
      }

      const sayA = calcSayAlpha(o, now);
      let remoteDispName = (o.name && o.name !== '访客') ? o.name : tr('访客');
      if (o.vehicleCtrl && o.carSeatCount > 1) {
        remoteDispName = `${remoteDispName} (${o.carSeatCount}/${o.carMaxSeats || (o.vehicleCtrl.isCar ? 4 : 2)})`;
      }
      const remSignOff = (o.patrol?.ns && !o.vehicleCtrl) ? 0.56 : 0;
      projectOverhead(o.domEl, o.wx, gy + 1.62 + remHeadOff + remSignOff, o.wz, remoteDispName, o.say, sayA, o.sign, cam, viewW, viewH, o.patrol, o.snowHp ?? 5);
    }

    // Pass 2B：更新手拉手被携带远端同伴（紧贴领航者右手边 0.62m 同步起飞/弹跳）
    for (let ci = 0; ci < remoteCarried.length; ci++) {
      const o = remoteCarried[ci];
      const ldrId = o.patrol?.cb || 0;
      let ldr = null;
      if (myId != null && ldrId === myId && patrolCtrl?.isCarrying()) {
        ldr = {
          wx: player.position.x,
          wz: player.position.z,
          gy: player.position.y,
          yaw: player.facingYaw,
          isFly: !!player.flyActive,
          isMoving: !!player.isMoving,
          walkPhase: player.walkPhase || 0,
        };
      } else {
        const ro = others.get(ldrId);
        if (ro && ro.inited) {
          ldr = {
            wx: ro.wx,
            wz: ro.wz,
            gy: ro.gy ?? 0.08,
            yaw: ro.yaw || 0,
            isFly: !!(ro.patrol?.fl || ro.action === 'fly'),
            isMoving: Math.hypot((ro.targetX || ro.wx) - ro.wx, (ro.targetZ || ro.wz) - ro.wz) > 0.08,
            walkPhase: ro.walkPhase || 0,
          };
        }
      }
      const sayA = calcSayAlpha(o, now);
      if (ldr) {
        const px = ldr.wx + Math.cos(ldr.yaw) * 0.62;
        const pz = ldr.wz - Math.sin(ldr.yaw) * 0.62;
        o.wx = px; o.wz = pz; o.gy = ldr.gy; o.yaw = ldr.yaw;
        o.mesh.visible = true;
        o.mesh.position.set(px, ldr.gy, pz);
        o.mesh.rotation.order = 'XYZ';
        o.mesh.rotation.set(0, ldr.yaw, 0);
        if (isRemoteBeyondDetailRange(px, pz)) {
          hideRemoteOverhead(o);
          continue;
        }
        const limbs = o.mesh.userData.limbs;
        o.actionTime = (o.actionTime || 0) + dt;
        if (ldr.isFly) {
          applyActionPose(limbs, 'fly', o.actionTime, { isSilhouette: false });
          applyHandHoldOverlay(limbs, 'partner', true);
        } else if (ldr.isMoving) {
          applyStridePose(limbs, ldr.walkPhase, 0.66, false);
          applyHandHoldOverlay(limbs, 'partner', false);
        } else {
          resetNeutralPose(limbs);
          applyHandHoldOverlay(limbs, 'partner', false);
        }
        const remoteDispName = (o.name && o.name !== '访客') ? o.name : tr('访客');
        projectOverhead(o.domEl, px, ldr.gy + 1.62 + (ldr.isFly ? 0.16 : 0), pz, remoteDispName, o.say, sayA, o.sign, cam, viewW, viewH, o.patrol, o.snowHp ?? 5);
      } else {
        o.mesh.visible = false;
        if (o.domEl?.wrap) o.domEl.wrap.style.display = 'none';
      }
    }

    // 本人被他人手拉手携带时 60FPS 同步位置与牵手姿态
    if (patrolCtrl && patrolCtrl.isCarried()) {
      const ldr = others.get(patrolCtrl.state.carriedById);
      if (ldr && ldr.inited) {
        const yaw = ldr.yaw || 0;
        const px = ldr.wx + Math.cos(yaw) * 0.62;
        const pz = ldr.wz - Math.sin(yaw) * 0.62;
        const py = ldr.gy ?? 0.08;
        const ldrFly = !!(ldr.patrol?.fl || ldr.action === 'fly');
        const ldrMov = Math.hypot((ldr.targetX || ldr.wx) - ldr.wx, (ldr.targetZ || ldr.wz) - ldr.wz) > 0.08;
        player.syncCarryTransform(px, py, pz, yaw, ldrFly, ldr.walkPhase || 0, ldrMov);
      }
    }

    // Pass 2：更新同乘远端乘客（汽车内隐藏并复用车顶气泡；单车/电车后座显示可见坐姿紧贴后座！）
    for (let pi = 0; pi < remotePassengers.length; pi++) {
      const o = remotePassengers[pi];
      const drvId = o.passengerDriverId;
      let drv = null;
      if (myId != null && drvId === myId && player.isDrivingVehicle && player.isDrivingVehicle()) {
        drv = {
          wx: player.position.x,
          wz: player.position.z,
          gy: player.position.y,
          yaw: player.facingYaw,
          steerLean: player.vehicle?.steerLean || 0,
          speedRatio: Math.min(1, (player._curSpeed || 0) / 14),
          isCar: !!player.vehicle?.isCar,
          carKind: player.vehicle?.carKind || 'sedan',
          isScooter: !!player.vehicle?.isScooter,
        };
      } else {
        const ro = others.get(drvId);
        if (ro && ro.inited && ro.vehicleCtrl) {
          drv = {
            wx: ro.wx,
            wz: ro.wz,
            gy: ro.gy ?? (getGroundY ? getGroundY(ro.wx, ro.wz) : 0.08),
            yaw: ro.yaw || 0,
            steerLean: ro.steerLean || 0,
            speedRatio: ro.speedRatio || 0,
            isCar: !!ro.vehicleCtrl.isCar,
            carKind: ro.vehicleCtrl.carKind || 'sedan',
            isScooter: !!ro.vehicleCtrl.isScooter,
          };
        }
      }
      const sayA = calcSayAlpha(o, now);
      if (drv) {
        o.wx = drv.wx;
        o.wz = drv.wz;
        o.gy = drv.gy;
        o.yaw = drv.yaw;
        if (isRemoteBeyondDetailRange(drv.wx, drv.wz)) {
          if (drv.isCar) {
            o.mesh.visible = false;
          } else {
            o.mesh.visible = true;
            o.mesh.position.set(drv.wx, drv.gy, drv.wz);
            o.mesh.rotation.order = 'YXZ';
            o.mesh.rotation.set(0, drv.yaw, drv.steerLean || 0);
          }
          hideRemoteOverhead(o);
          continue;
        }
        if (drv.isCar) {
          o.mesh.visible = false;
          if (sayA > 0.02) {
            const headOff = getActionHeadOffset('drive_car', drv.carKind) + 0.36;
            const remoteDispName = (o.name && o.name !== '访客') ? o.name : tr('访客');
            projectOverhead(o.domEl, drv.wx, drv.gy + 1.62 + headOff, drv.wz, remoteDispName, o.say, sayA, '', cam, viewW, viewH);
          } else if (o.domEl?.wrap) {
            o.domEl.wrap.style.display = 'none';
          }
        } else {
          o.mesh.visible = true;
          o.mesh.position.set(drv.wx, drv.gy, drv.wz);
          o.mesh.rotation.order = 'YXZ';
          o.mesh.rotation.set(0, drv.yaw, drv.steerLean || 0);
          applyPillionPose(o.mesh.userData.limbs, drv.isScooter, drv.speedRatio || 0, { steerLean: drv.steerLean || 0 });
          const headOff = getActionHeadOffset(drv.isScooter ? 'ride_scooter' : 'ride_bike') + 0.34;
          const sinY = Math.sin(drv.yaw), cosY = Math.cos(drv.yaw);
          const remoteDispName = (o.name && o.name !== '访客') ? o.name : tr('访客');
          projectOverhead(o.domEl, drv.wx - sinY * 0.48, drv.gy + 1.62 + headOff, drv.wz - cosY * 0.48, remoteDispName, o.say, sayA, o.sign, cam, viewW, viewH);
        }
      } else {
        o.mesh.visible = false;
        if (o.domEl?.wrap) o.domEl.wrap.style.display = 'none';
      }
    }

    // 本人作为乘客时 60FPS 丝滑锁定跟随司机车体（司机离场/超时自动安全下车）
    if (player.isPassenger && player.isPassenger()) {
      const drv = others.get(player.vehicle.driverId);
      if (drv && drv.inited && drv.vehicleCtrl) {
        _passengerMissingSec = 0;
        const gy = drv.gy ?? (getGroundY ? getGroundY(drv.wx, drv.wz) : 0.08);
        player.syncPassengerTransform(drv.wx, gy, drv.wz, drv.yaw || 0, drv.steerLean || 0, drv.speedRatio || 0);
        if (drv.carSeatCount && drv.carSeatCount !== player.vehicle.seatCount) {
          player.vehicle.seatCount = drv.carSeatCount;
          if (typeof player.onVehicleChange === 'function') {
            try { player.onVehicleChange(player.vehicle, player.vehicle); } catch {}
          }
        }
      } else {
        _passengerMissingSec += dt;
        if (_passengerMissingSec > 0.85) {
          _passengerMissingSec = 0;
          player.exitPassengerVehicle({ notifyServer: true });
          showBanner(tr('司机已下车，你已安全下车'));
        }
      }
    } else {
      _passengerMissingSec = 0;
    }

    // 自己头顶常驻显示用户 ID（已登录显示账号名，未登录显示“访客”），以及气泡与举牌（随坐下/躺平/骑行/驾车等动作自动调整头顶高度）
    const selfSayA = calcSayAlpha(selfState, now);
    let selfName = (me && !me.isGuest && me.name) ? me.name : tr('访客');
    let selfActId = player.getAction ? player.getAction() : '';
    let selfSeatMode = player.actionSeatMode || '';
    let hideSelfOverhead = false;
    if (player.isRiding && player.isRiding() && player.vehicle) {
      if (player.vehicle.isPassenger && player.vehicle.isCar && selfSayA <= 0.02) {
        hideSelfOverhead = true;
      }
      if (!player.vehicle.isPassenger && (player.vehicle.seatCount || 1) > 1) {
        selfName = `${selfName} (${player.vehicle.seatCount}/${player.vehicle.maxSeats || (player.vehicle.isCar ? 4 : 2)})`;
      }
      if (player.vehicle.isCar) {
        selfActId = 'drive_car';
        selfSeatMode = player.vehicle.carKind || 'sedan';
      } else {
        selfActId = player.vehicle.isScooter ? 'ride_scooter' : 'ride_bike';
      }
    }
    if (hideSelfOverhead && selfState.domEl?.wrap) {
      selfState.domEl.wrap.style.display = 'none';
    } else {
      const selfActHeadOff = getActionHeadOffset(selfActId, selfSeatMode);
      const isPillionSelf = !!(player.isPassenger && player.isPassenger() && !player.vehicle?.isCar);
      const pillOff = isPillionSelf ? 0.48 : 0;
      const sx = player.position.x - Math.sin(player.facingYaw) * pillOff;
      const sz = player.position.z - Math.cos(player.facingYaw) * pillOff;
      const selfSignOff = (patrolCtrl && patrolCtrl.isWalkOnly() && !(player.isRiding && player.isRiding())) ? 0.56 : 0;
      projectOverhead(
        selfState.domEl,
        sx,
        player.position.y + 1.62 + selfActHeadOff + selfSignOff + (isPillionSelf ? 0.34 : 0),
        sz,
        selfName,
        selfState.say,
        selfSayA,
        selfState.sign,
        cam,
        viewW,
        viewH,
        patrolCtrl ? patrolCtrl.getSelfPublicBadge() : null,
        getSelfSnowHp ? getSelfSnowHp() : 5
      );
    }

    if (nekketsuHub) nekketsuHub.update(dt);
  }

  // 虚拟广场侧栏按需拉起「无畏北航」、「热血北航」与「北京一号」（主界面顶栏不再放游戏按键）
  const loadNekketsuHubChunk = createLazyChunkLoader({
    primaryImport: () => import('../../minigames-system/brawler/buaa-nekketsu-modal.js'),
    targetPathRe: /^(?:\/chunks\/buaa-nekketsu-modal-[A-Za-z0-9_-]+\.js|\/demo3d\/nekketsu\/buaa-nekketsu-modal\.js)$/,
    devFallbackRel: './nekketsu/buaa-nekketsu-modal.js',
    validateModule: (mod) => typeof mod?.initBuaaNekketsuHub === 'function',
  });
  let nekketsuHub = null;
  let nekketsuLoadPromise = null;
  function ensureNekketsuHubLoaded() {
    if (nekketsuHub) return Promise.resolve(nekketsuHub);
    if (!nekketsuLoadPromise) {
      nekketsuLoadPromise = loadNekketsuHubChunk().then(({ initBuaaNekketsuHub }) => {
        if (!nekketsuHub) {
          nekketsuHub = initBuaaNekketsuHub({
            getNickname: () => (me && !me.isGuest && me.name ? me.name : tr('访客')),
            getOutfit: () => ({ ...currentOutfit }),
            getNearbyPlayers: () => {
              const list = [];
              for (const o of others.values()) {
                if (!o.inited) continue;
                list.push({ id: o.id, name: o.name || '同学', dist: Math.hypot((o.wx || 0) - player.position.x, (o.wz || 0) - player.position.z) });
              }
              return list.sort((a, b) => a.dist - b.dist).slice(0, 12);
            },
            isGuest: () => isGuestMode(),
            getStorageSuffix: () => userStorageSuffix(),
            clearMovementKeys,
            showBanner,
          });
        }
        return nekketsuHub;
      }).catch((err) => {
        nekketsuLoadPromise = null;
        console.error('[NekketsuHub] lazy load failed:', err);
        throw err;
      });
    }
    return nekketsuLoadPromise;
  }
  function openNekketsuFromPlaza(modeId = 0) {
    trackFeature('game_nekketsu');
    closeSettingsDropdown();
    closeLangDropdown();
    closeForumDrawer();
    const targetMode = Number.isInteger(modeId) && modeId >= 0 && modeId <= 3 ? modeId : 0;
    ensureNekketsuHubLoaded()
      .then((hub) => hub?.openLobby?.(targetMode))
      .catch((e) => {
        const touchUI = isMobileTouchUI();
        showBanner(e?.chunkNotFound
          ? (touchUI ? '页面已热更，请刷新页面后重进' : '页面已热更，请按 F5 刷新页面后重进')
          : (touchUI ? '加载「热血北航」失败，请重试或刷新页面' : '加载「热血北航」失败，请重试或按 F5 刷新页面'));
      });
  }
  function openBeijing1FromPlaza() {
    showBanner('该模块未包含在开源套件中');
  }
  function openShooterFromPlaza() {
    // 无畏北航已按学校要求下线（保留源码，禁止拉起模块与大厅）
    showBanner('「无畏北航」已下线');
  }

  onLangChange(() => {
    syncLangUI();
    syncProfileBtnTip();
    syncChatInputPlaceholder();
    syncOnlineCountUI(onlineCount, lastOnlineConn);
    syncXiaoxiaoSubtitle();
    syncActionDockUI();
    syncBottomDockContainer();
    syncFriendsSubTabUI();
    renderCampusChatHistory(false);
    syncChatPmAssistUI();
    _lastHudDotsKey = '';
    syncPatrolStatusHud();
    renderUnifiedBanner(true);
    requestAnimationFrame(() => layoutDockGuideBubbles());
  });

  // 启动时查询服务器会话：若已登录则自动恢复玩家账号、专属语言偏好、专属本地设置、上次下线位置与视角、以及云端 3D 穿搭；未登录则为纯游客模式
  api('/api/me')
    .then(async (r) => {
      apiAvailable = true;
      if (r && r.captcha) setAliyunCaptchaConfig(r.captcha);
      if (r && r.user) {
        hasServerSession = true;
        me = { ...r.user };
        applyAccountLang(me);
        syncProfileBtnTip();
        syncChatInputPlaceholder();
        loadAuthenticatedLocalState();
        restoreAuthenticatedPlayerState(me);
        await syncServerSkin(me);
        nekketsuHub?.syncAuthState?.();
        refreshFriendsState();
        fetchMyBugReports({ silent: true });
      } else {
        hasServerSession = false;
        me = { ...GUEST_ME };
        syncProfileBtnTip();
        syncChatInputPlaceholder();
        resetGuestLocalState();
        nekketsuHub?.syncAuthState?.();
        fetchMyBugReports({ silent: true });
      }
    })
    .catch(() => {
      apiAvailable = false;
    });
  initCampusAnalytics();
  connectWS();

  function toggleProjection() {
    if (!setProjection) return;
    const cur = getProjection ? getProjection() : settings.projection;
    const next = cur === 'ortho' ? 'persp' : 'ortho';
    settings.projection = next;
    saveSettings();
    setProjection(next, false);
  }

  const _isLocalDevUi = typeof window !== 'undefined' && (window.location?.hostname === '127.0.0.1' || window.location?.hostname === 'localhost');
  if (_isLocalDevUi) {
    window.__campusFriends = {
      openProfile: (tab = 'info') => showProfile({ tab }),
      openUserProfile: (uid) => showUserProfile(uid),
      openFriendsPanel,
      closeFriendsPanel,
      toggleFriendsPanel,
      refreshFriends: refreshFriendsState,
      getState: () => ({ ...friendsState, panelOpen: isFriendsPanelOpen() }),
    };
    window.__campusBlades = {
      open: (id, opts) => {
        if (id === 'profile') return showProfile(opts);
        if (id === 'friends') return openFriendsPanel(opts);
        if (id === 'community') return openForumDrawerSafe();
        return openBlade(id, opts);
      },
      close: (id) => (id === 'community' ? closeForumDrawer() : closeBlade(id)),
      toggle: (id) => {
        if (id === 'community') return isForumOpen() ? closeForumDrawer() : openForumDrawerSafe();
        if (isBladeOpen(id)) closeBlade(id);
        else window.__campusBlades.open(id);
      },
      closeAll: () => closeAllBlades(),
      getOpen: () => [...openBlades],
      getMax: () => getMaxVisibleBlades(),
    };
  }

  initTouchLayoutSystem();

  return {
    update,
    showBanner,
    toggleProjection,
    syncViewModeSetting: (mode) => {
      const next = mode === 'iso25d' ? 'iso25d' : 'free';
      settings.viewMode = next;
      saveSettings();
      syncCamPillsUI();
    },
    isUIOpen: () => modalOpen || isBladeBlockingCampus() || isXiaoxiaoOpen() || isForumOpen() || isTouchLayoutEditorOpen() || !!(nekketsuHub && nekketsuHub.isOpen()),
    isCommunityOpen: () => isForumOpen(),
    openCommunity: () => openForumDrawerSafe(),
    getRemotePlayers: () => online.getRemoteList(),
    openSettings: () => showSettings(false),
    openProfile: (opts) => showProfile(opts),
    openUserProfile: (uid) => showUserProfile(uid),
    openFriendsPanel,
    closeFriendsPanel,
    toggleFriendsPanel,
    openChat: () => setChatOpen(true),
    closeChat: () => setChatOpen(false),
    triggerAction: triggerCharacterAction,
    triggerActionByIndex,
    toggleActionTray: () => setActionTrayOpen(!actionTrayOpen),
    isLoggedIn: () => !!hasServerSession,
    getMe: () => (hasServerSession && me ? { id: me.id, name: me.name, vstatus: me.v || me.vstatus || 'none' } : null),
    setParallelWorldMode,
    setActiveCampus,
    persistStateNow: (force = true) => persistPlayerState(force, false),
    findNearbyJoinableVehicle,
    findNearbyOtherParkedPatrolBike,
    requestJoinVehicle,
    getMyOnlineId: () => myId,
    getSmokeSmellSources: () => _smokeSmellSources,
    patrol: patrolCtrl,
    isVerifiedBuaa: isVerifiedBuaaNow,
    findRemotePlayerAtScreen,
    openRemoteProfile,
    tryPickRemotePlayer,
    syncActionButtons: () => syncPatrolActionButtons(),
    closePlayerContextMenu,
    isOnline: () => !!(ws && ws.readyState === 1),
    sendSnowman: (spec) => sendWS({ t: 'snow', k: 'man', ...spec }),
    sendSnowmanDeco: (spec) => sendWS({ t: 'snow', k: 'deco', ...spec }),
    sendSnowShovel: (spec) => sendWS({ t: 'snow', k: 'shovel', ...spec }),
    sendSnowCraft: () => {
      if (ws && ws.readyState === 1 && myId) {
        pendingSnowCraft = false;
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'craft' });
        return true;
      }
      pendingSnowCraft = true;
      wakeWS();
      return false;
    },
    sendSnowballThrow: (spec) => {
      if (ws && ws.readyState === 1) {
        lastSentKey = '';
        sendPos(false);
        sendWS({ t: 'snow', k: 'throw', ...spec });
        return true;
      }
      return false;
    },
    openViolationReportModal,
    openTouchLayoutEditor: () => openTouchLayoutEditor({ showBanner }),
  };
}
