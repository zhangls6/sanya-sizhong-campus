import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  MAP_PARCEL_BOUNDS,
  MAP_PARCEL_W,
  MAP_PARCEL_D,
  GTA_MAP_FILTERS,
  OVERVIEW_LANDMARKS,
  CATEGORY_POIS,
  MAP_ROAD_LABELS,
  MAP_CAT_STYLE,
  EVENT_VENUE_PRESETS,
  REAL_CAMPUS_EVENTS_FALLBACK,
  resolveVenuePreset,
  formatDateKey,
  getCampusEventGroups,
  getEventRangeSubtitle,
  getEventRangeCounts,
} from './map-schema.js';
import { getActiveTempCampusEvents } from './map-events-hook.js';
import { isMobileTouchUI } from '../../art-engine/src/campus-keybinds.js';
import {
  SHAHE_MAP_PARCEL_BOUNDS,
  SHAHE_MAP_PARCEL_W,
  SHAHE_MAP_PARCEL_D,
  SHAHE_TELEPORTS,
  SHAHE_OVERVIEW_LANDMARKS,
  SHAHE_CATEGORY_POIS,
  SHAHE_ROAD_LABELS,
} from './map-registry.js';
import {
  HANGZHOU_MAP_PARCEL_BOUNDS,
  HANGZHOU_MAP_PARCEL_W,
  HANGZHOU_MAP_PARCEL_D,
  HANGZHOU_TELEPORTS,
  HANGZHOU_OVERVIEW_LANDMARKS,
  HANGZHOU_CATEGORY_POIS,
  HANGZHOU_ROAD_LABELS,
} from './map-registry.js';
import {
  BAIMAHU_QUAD_YAW,
  BAIMAHU_MAP_PARCEL_BOUNDS,
  BAIMAHU_MAP_PARCEL_W,
  BAIMAHU_MAP_PARCEL_D,
  BAIMAHU_TELEPORTS,
  BAIMAHU_OVERVIEW_LANDMARKS,
  BAIMAHU_CATEGORY_POIS,
  BAIMAHU_ROAD_LABELS,
} from './map-registry.js';
import { tr, onLangChange } from '../../community-system/client/i18n.js';
import { findNoVehicleZone } from '../../minigames-system/patrol-qte/campus-patrol.js';
import { matchesBind } from '../../art-engine/src/campus-keybinds.js';
import { trackFeature } from '../../art-engine/src/campus-analytics.js';

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTsShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

async function compressImageFile(file, maxDim = 1400, quality = 0.84) {
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('读取图片失败'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('图片格式无法解析'));
    im.src = dataUrl;
  });
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('图片尺寸无效');
  if (w > maxDim || h > maxDim) {
    const r = Math.min(maxDim / w, maxDim / h);
    w = Math.max(1, Math.round(w * r));
    h = Math.max(1, Math.round(h * r));
  }
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  let out = cv.toDataURL('image/jpeg', quality);
  if (out.length > 1.8 * 1024 * 1024) {
    out = cv.toDataURL('image/jpeg', 0.68);
  }
  return out;
}

async function eventApiReq(path, body = null) {
  const opts = body
    ? {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-campus': '1' },
        body: JSON.stringify(body),
      }
    : { method: 'GET', credentials: 'same-origin' };
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
  return data;
}

// 仿 GTA 极简纯白剪影分类图标
const GTA_FILTER_ICONS = {
  all: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5L20.5 20.5L12 16.2L3.5 20.5Z"/></svg>`,
  dorm: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 10.5V7a1 1 0 0 1 2 0v3h14.5A2.5 2.5 0 0 1 22 12.5V19h-2v-2.5H4V19H2v-8.5h1zm4.5-1.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm3.5-1h6.5A2.5 2.5 0 0 1 20 10.5v.5H11V8z"/></svg>`,
  admin: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5L2 7.5v2h20v-2L12 2.5zM4 11v7h2.5v-7H4zm4.8 0v7h2.4v-7H8.8zm4.4 0v7h2.4v-7h-2.4zm4.3 0v7H20v-7h-2.5zM2 19.5V21.5h20v-2H2z"/></svg>`,
  study: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 5.2C5.4 4.4 8.7 4.7 11.2 6.3V19.6C8.8 18.2 5.6 17.9 3 18.6V5.2zm18 0C18.6 4.4 15.3 4.7 12.8 6.3V19.6C15.2 18.2 18.4 17.9 21 18.6V5.2z"/></svg>`,
  dining: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.5 2v7.2c0 1.2-.8 2.2-1.8 2.6V22H3.8V11.8c-1-.4-1.8-1.4-1.8-2.6V2h1.6v6h1.1V2h1.2v6H7V2h.5zm9.7 0c2 0 3.3 2.1 3.3 5.2 0 2.6-1 4.4-2.4 5V22h-2.2V12.2c-1.4-.6-2.4-2.4-2.4-5 0-3.1 1.5-5.2 3.7-5.2z"/></svg>`,
  leisure: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h12.5v6a4.5 4.5 0 0 1-4.5 4.5H8.5A4.5 4.5 0 0 1 4 15V9zm13.8 1.2h1.5a2.7 2.7 0 0 1 0 5.4h-1.5v-1.7h1.4a1 1 0 0 0 0-2h-1.4v-1.7zM3 20.6h14.5V22H3v-1.4zM8.2 3.2c-.9 1.1-.8 2.2 0 3.3l1.3-.9c-.4-.6-.4-1.1.1-1.7l-1.4-.7zm3.8 0c-.9 1.1-.8 2.2 0 3.3l1.3-.9c-.4-.6-.4-1.1.1-1.7L12 3.2z"/></svg>`,
  service: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 4.5A1.5 1.5 0 0 1 4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-15zm6 3.5a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 9 8zm-3.2 8.2h6.4c0-1.9-1.4-3-3.2-3s-3.2 1.1-3.2 3zm8.2-7h4.5v1.6H14V9.2zm0 3.2h4.5V14H14v-1.6zm0 3.2h3.2v1.6H14v-1.6z"/></svg>`,
  life: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM2.5 3H5l2.3 10.2A2 2 0 0 0 9.2 15h8.6a2 2 0 0 0 1.9-1.4L21.5 6.5H6.8l-.6-2.5H2.5V3z"/></svg>`,
};

export function initCampusMapSystem({
  campus,
  getCampus = null,
  player,
  gameUI,
  CAMPUS_TELEPORTS,
  getUnifiedGroundY,
  getCurrentZoneName,
  clearMovementKeys,
  captureCameraViewSnapshot,
  getControls,
  getTpBeamEffect,
  getActiveCampus = null,
  onSwitchCampus = null,
}) {
  const normalizeCampus = (cid) => (cid === 'shahe' || cid === 'hangzhou' || cid === 'baimahu') ? cid : 'xueyuanlu';
  const getActiveCampusId = () => normalizeCampus(typeof getActiveCampus === 'function' ? getActiveCampus() : 'xueyuanlu');
  const getActiveCampusObj = () => (typeof getCampus === 'function' ? getCampus() : campus);
  let viewCampus = getActiveCampusId();

  const campusSegEl = document.getElementById('map-campus-seg');
  const mapShaheWipBar = document.getElementById('map-shahe-wip-bar');
  const mapShaheWipTag = document.getElementById('map-shahe-wip-tag');
  const mapShaheWipCocreate = document.getElementById('map-shahe-wip-cocreate');

  function getMapSpec(cid = viewCampus) {
    if (cid === 'baimahu') {
      return {
        campusId: 'baimahu',
        bounds: BAIMAHU_MAP_PARCEL_BOUNDS,
        w: BAIMAHU_MAP_PARCEL_W,
        d: BAIMAHU_MAP_PARCEL_D,
        landmarks: BAIMAHU_OVERVIEW_LANDMARKS,
        pois: BAIMAHU_CATEGORY_POIS,
        roadLabels: BAIMAHU_ROAD_LABELS,
        teleports: BAIMAHU_TELEPORTS,
        ringNorth: '孔家河',
        ringWest: '时代大道',
        ringEast: '南边山',
        ringSouth: '白马湖',
      };
    }
    if (cid === 'hangzhou') {
      return {
        campusId: 'hangzhou',
        bounds: HANGZHOU_MAP_PARCEL_BOUNDS,
        w: HANGZHOU_MAP_PARCEL_W,
        d: HANGZHOU_MAP_PARCEL_D,
        landmarks: HANGZHOU_OVERVIEW_LANDMARKS,
        pois: HANGZHOU_CATEGORY_POIS,
        roadLabels: HANGZHOU_ROAD_LABELS,
        teleports: HANGZHOU_TELEPORTS,
        ringNorth: '李家港路',
        ringWest: '瓶仓大道',
        ringEast: '紫塍路',
        ringSouth: '双红桥街',
      };
    }
    if (cid === 'shahe') {
      return {
        campusId: 'shahe',
        bounds: SHAHE_MAP_PARCEL_BOUNDS,
        w: SHAHE_MAP_PARCEL_W,
        d: SHAHE_MAP_PARCEL_D,
        landmarks: SHAHE_OVERVIEW_LANDMARKS,
        pois: SHAHE_CATEGORY_POIS,
        roadLabels: SHAHE_ROAD_LABELS,
        teleports: SHAHE_TELEPORTS,
        ringNorth: '高教园中街',
        ringWest: '沙河西三路',
        ringEast: '北沙河中路',
        ringSouth: '高教园南三街',
      };
    }
    const activeObj = getActiveCampusObj();
    if (activeObj && activeObj.mapSpec && activeObj.mapSpec.bounds) {
      return activeObj.mapSpec;
    }
    return {
      campusId: 'starter-template',
      bounds: MAP_PARCEL_BOUNDS,
      w: MAP_PARCEL_W,
      d: MAP_PARCEL_D,
      landmarks: OVERVIEW_LANDMARKS,
      pois: CATEGORY_POIS,
      roadLabels: MAP_ROAD_LABELS,
      teleports: CAMPUS_TELEPORTS,
      ringNorth: '北环林荫大道',
      ringWest: '校园西路',
      ringEast: '东环林荫路',
      ringSouth: '南门迎宾大道',
    };
    }
  const mmBox = document.getElementById('mm');
  const mmCanvas = document.getElementById('mmc');
  const mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;

  const mapModal = document.getElementById('map');
  const mapStageEl = document.getElementById('map-stage');
  const miniCanvas = document.getElementById('mini');
  const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
  const gtaBarEl = document.getElementById('map-gta-bar');
  const filterPillEl = document.getElementById('map-filter-pill');
  const eventsBackdropEl = document.getElementById('map-ev-backdrop');
  const eventsPanelEl = document.getElementById('map-events-panel');
  const eventsTabsEl = document.getElementById('map-ev-tabs');
  const eventsSubEl = document.getElementById('map-ev-sub');
  const eventsListEl = document.getElementById('map-events-list');
  const eventsToggleBtn = document.getElementById('map-ev-toggle');
  const eventsMobileCloseBtn = document.getElementById('map-ev-close-mobile');
  const submitOpenBtn = document.getElementById('map-ev-submit-btn');
  const adminOpenBtn = document.getElementById('map-ev-admin-btn');
  const closeBtn = document.getElementById('map-close-btn');
  const zoomDockEl = document.getElementById('map-zoom-dock');
  const zoomInBtn = document.getElementById('map-zoom-in');
  const zoomOutBtn = document.getElementById('map-zoom-out');
  const zoomResetBtn = document.getElementById('map-zoom-reset');

  // 投稿弹窗 / 管理员后台弹窗 / 海报灯箱 DOM
  const subModalEl = document.getElementById('ev-submit-modal');
  const subCloseBtn = document.getElementById('ev-sub-close');
  const subCancelBtn = document.getElementById('ev-sub-cancel');
  const subFormEl = document.getElementById('ev-sub-form');
  const subCampusSegEl = document.getElementById('ev-sub-campus-seg');
  const subVenueInput = document.getElementById('ev-sub-venue');
  const subVenueDatalist = document.getElementById('ev-venue-datalist');
  const subTitleInput = document.getElementById('ev-sub-title');
  const subDateInput = document.getElementById('ev-sub-date');
  const subTimeInput = document.getElementById('ev-sub-time');
  const subContentInput = document.getElementById('ev-sub-content');
  const subContactInput = document.getElementById('ev-sub-contact');
  const subFilesInput = document.getElementById('ev-sub-files');
  const subPreviewsEl = document.getElementById('ev-sub-previews');
  const subMsgEl = document.getElementById('ev-sub-msg');
  const subSendBtn = document.getElementById('ev-sub-send');

  const admModalEl = document.getElementById('ev-admin-modal');
  const admCloseBtn = document.getElementById('ev-adm-close');
  const admTabsEl = document.getElementById('ev-adm-tabs');
  const admBodyEl = document.getElementById('ev-adm-body');
  const cntPendingEl = document.getElementById('ev-cnt-pending');
  const cntPublishedEl = document.getElementById('ev-cnt-published');
  const cntApprovedEl = document.getElementById('ev-cnt-approved');
  const cntRejectedEl = document.getElementById('ev-cnt-rejected');

  const lightboxEl = document.getElementById('ev-lightbox');
  const lightboxImgEl = document.getElementById('ev-lb-img');
  const lightboxCloseBtn = document.getElementById('ev-lb-close');

  // 活动详情页弹窗 DOM
  const detModalEl = document.getElementById('ev-detail-modal');
  const detHeroEl = document.getElementById('ev-det-hero');
  const detBadgesEl = document.getElementById('ev-det-badges');
  const detTitleEl = document.getElementById('ev-det-title');
  const detSubtitleEl = document.getElementById('ev-det-subtitle');
  const detMetaEl = document.getElementById('ev-det-meta');
  const detBodyEl = document.getElementById('ev-det-body');
  const detCloseBtn = document.getElementById('ev-det-close');
  const detOkBtn = document.getElementById('ev-det-ok');
  const detLocateBtn = document.getElementById('ev-det-locate');
  const detTpBtn = document.getElementById('ev-det-tp');
  let activeDetailCtx = null; // { ev, grp }

  // 地图底图预加载（学院路首屏预加载；沙河/杭州按需懒加载；加载完成后直接 drawImage 原图，避免离屏大 Canvas 被 ANGLE 回收变黑）
  let _starterParcelCanvas = null;
  function buildStarterParcelCanvas() {
    if (_starterParcelCanvas) return _starterParcelCanvas;
    const CW = 950;
    const CH = 735;
    const cv = document.createElement('canvas');
    cv.width = CW;
    cv.height = CH;
    const ctx = cv.getContext('2d');
    const b = MAP_PARCEL_BOUNDS;
    const tx = (wx) => ((wx - b.minX) / MAP_PARCEL_W) * CW;
    const ty = (wz) => ((wz - b.minZ) / MAP_PARCEL_D) * CH;
    const sx = CW / MAP_PARCEL_W;
    const sy = CH / MAP_PARCEL_D;

    // 1) Crisp watercolor campus lawn base
    ctx.fillStyle = '#9fd392';
    ctx.fillRect(0, 0, CW, CH);

    // 2) Asphalt road grid + sidewalks
    ctx.fillStyle = '#d4d8d2';
    ctx.fillRect(tx(-86), ty(50.8), 172 * sx, 14.4 * sy);
    ctx.fillRect(tx(52), ty(-36), 12 * sx, 92 * sy);
    ctx.fillStyle = '#3b4a56';
    ctx.fillRect(tx(-84), ty(53), 168 * sx, 10 * sy);
    ctx.fillRect(tx(54), ty(-34), 8 * sx, 87 * sy);
    // Crosswalk stripes at south gate
    ctx.fillStyle = '#eef4f8';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(tx(i * 1.3 - 0.35), ty(54), 0.7 * sx, 8 * sy);
    }

    // 3) Central paved plaza
    ctx.fillStyle = '#e7e5dc';
    ctx.fillRect(tx(-18), ty(-10), 36 * sx, 62 * sy);
    ctx.strokeStyle = '#c8c4b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx(-18), ty(-10), 36 * sx, 62 * sy);

    // 4) Organic mirror-lake pond & wooden deck
    ctx.fillStyle = '#73c1de';
    ctx.beginPath();
    ctx.ellipse(tx(-38.5), ty(22), 16.8 * sx, 16.2 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d5d9d2';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#b98d5c';
    ctx.fillRect(tx(-24.2), ty(18.4), 4.8 * sx, 7.2 * sy);

    // 5) Curved east garden stroll path & west meadow
    ctx.fillStyle = '#85c37e';
    ctx.beginPath();
    ctx.ellipse(tx(36), ty(22), 14.5 * sx, 18.2 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dfd9c7';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tx(18), ty(22));
    ctx.bezierCurveTo(tx(28), ty(15), tx(39), ty(28), tx(52), ty(22));
    ctx.stroke();

    // 6) Standard basketball court
    ctx.fillStyle = '#257bb0';
    ctx.fillRect(tx(-61), ty(-31), 30 * sx, 18 * sy);
    ctx.fillStyle = '#389b79';
    ctx.fillRect(tx(-58.5), ty(-29), 25 * sx, 14 * sy);
    ctx.strokeStyle = '#f2f7fa';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx(-58.5), ty(-29), 25 * sx, 14 * sy);

    // 7) Buildings (Academic Library & Cultural Red-Brick Pavilion)
    ctx.fillStyle = '#d8dee4';
    ctx.fillRect(tx(-22), ty(-34), 44 * sx, 24 * sy);
    ctx.strokeStyle = '#314454';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(tx(-22), ty(-34), 44 * sx, 24 * sy);
    ctx.fillStyle = '#c86a52';
    ctx.fillRect(tx(28), ty(-28), 18 * sx, 16 * sy);
    ctx.strokeRect(tx(28), ty(-28), 18 * sx, 16 * sy);

    _starterParcelCanvas = cv;
    return cv;
  }

  let _parcelReady = false;
  const _parcelImg = new Image();
  _parcelImg.decoding = 'async';

  let _shaheParcelReady = false;
  let _shaheParcelLoading = false;
  const _shaheParcelImg = new Image();
  function ensureShaheParcelLoaded() {}

  let _hangzhouParcelReady = false;
  let _hangzhouParcelLoading = false;
  const _hangzhouParcelImg = new Image();
  function ensureHangzhouParcelLoaded() {}

  let _baimahuParcelReady = false;
  let _baimahuParcelLoading = false;
  const _baimahuParcelImg = new Image();
  function ensureBaimahuParcelLoaded() {}

  function ensureCampusParcelLoaded(cid) {
    if (cid === 'shahe') ensureShaheParcelLoaded();
    else if (cid === 'hangzhou') ensureHangzhouParcelLoaded();
    else if (cid === 'baimahu') ensureBaimahuParcelLoaded();
  }

  let _baimahuParcelCanvas = null;
  function buildBaimahuParcelCanvas() {
    if (_baimahuParcelCanvas) return _baimahuParcelCanvas;
    const CW = 840;
    const CH = 880;
    const cv = document.createElement('canvas');
    cv.width = CW;
    cv.height = CH;
    const ctx = cv.getContext('2d');
    const b = BAIMAHU_MAP_PARCEL_BOUNDS;
    const tx = (wx) => ((wx - b.minX) / BAIMAHU_MAP_PARCEL_W) * CW;
    const ty = (wz) => ((wz - b.minZ) / BAIMAHU_MAP_PARCEL_D) * CH;
    const sc = CW / BAIMAHU_MAP_PARCEL_W;

    // 1) 深青底色 + 江南白马湖/孔家河蓝绿水系
    ctx.fillStyle = '#072f3e';
    ctx.fillRect(0, 0, CW, CH);
    ctx.fillStyle = '#73c1de';
    ctx.fillRect(tx(-142), ty(-155), (360) * sc, (415) * sc);

    // 2) 外围西/东/北/南陆地
    ctx.fillStyle = '#89c394';
    ctx.fillRect(0, 0, tx(-140), CH);
    ctx.fillRect(tx(206), 0, CW - tx(206), CH);
    ctx.fillRect(0, 0, CW, ty(-140));
    ctx.fillRect(0, ty(248), tx(92), CH - ty(248));

    // 3) 西半岛 & 东半岛温暖米白主岛
    const drawPoly = (pts, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach(([x, z], i) => (i === 0 ? ctx.moveTo(tx(x), ty(z)) : ctx.lineTo(tx(x), ty(z))));
      ctx.closePath();
      ctx.fill();
    };
    drawPoly([[-20,-124],[34,-106],[84,-66],[96,-22],[88,34],[68,92],[24,118],[-38,126],[-92,112],[-116,54],[-112,-8],[-94,-72],[-64,-112]], '#f2efe3');
    drawPoly([[104,-8],[148,4],[194,12],[202,82],[202,168],[194,246],[138,246],[118,202],[108,134],[100,62]], '#f2efe3');
    // 西岸南岸绿带
    drawPoly([[-108,-4],[-104,52],[-86,102],[-34,118],[22,108],[50,78],[8,92],[-44,96],[-84,72],[-96,22],[-92,-32]], '#96d39f');

    // 4) 主路（时代大道高架 + 炬航弄无缝连公寓东路 + 3 座跨河桥，与 3D 场景 1:1 严合！）
    ctx.fillStyle = '#0d3646';
    ctx.fillRect(tx(-159), 0, 22 * sc, CH);
    ctx.fillRect(tx(178.5), ty(2), 11 * sc, 246 * sc);
    // 炬航弄（沿 quad 局部 lz = -84, lx ∈ [-115, +166]，中心 world (63.0, -61.1)）
    ctx.save();
    ctx.translate(tx(63.0), ty(-61.1));
    ctx.rotate(-BAIMAHU_QUAD_YAW);
    ctx.fillRect(-140.5 * sc, -5.8 * sc, 281 * sc, 11.6 * sc);
    ctx.restore();
    // 南跨河公路桥
    ctx.fillRect(tx(82), ty(222.5), 64 * sc, 11 * sc);
    // 步行景桥
    ctx.save();
    ctx.translate(tx(92), ty(22));
    ctx.rotate(-0.22);
    ctx.fillStyle = '#e5e2d8';
    ctx.fillRect(-17 * sc, -3.2 * sc, 34 * sc, 6.4 * sc);
    ctx.restore();

    // 5) 旋转 -29° 的标志性五塔+圆形白石拱廊红砖合院（Canvas 坐标系向下为 +Z，因此旋转角度 = +29°！）
    ctx.save();
    ctx.translate(tx(0), ty(0));
    ctx.rotate(-BAIMAHU_QUAD_YAW);
    // 圆形拱廊与中央草坪水镜
    ctx.fillStyle = '#dedad0';
    ctx.beginPath(); ctx.arc(0, 0, 38.6 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#92d29b';
    ctx.beginPath(); ctx.arc(0, 0, 31.2 * sc, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#73c1de';
    ctx.fillRect(-5.5 * sc, -5.5 * sc, 11 * sc, 11 * sc);
    // 正门镜面水池
    ctx.fillRect(-11 * sc, -68.5 * sc, 22 * sc, 9.5 * sc);
    // 五座红砖科研塔楼 + 报告厅 + 双白拱门
    ctx.fillStyle = '#d86252';
    for (const [lx, lz, w, d] of [
      [-56, -24, 34, 30], [-56, 22, 34, 30], [0, 64, 40, 34],
      [56, -24, 34, 30], [56, 22, 34, 30], [-56, -58, 32, 26],
      [-36, 54, 22, 18], [36, 54, 22, 18],
    ]) {
      ctx.fillRect((lx - w * 0.5) * sc, (lz - d * 0.5) * sc, w * sc, d * sc);
    }
    ctx.restore();

    // 6) 东半岛文体馆/食堂、红砖学生公寓 1-4 号与蓝绿篮球场
    ctx.save();
    ctx.translate(tx(122), ty(28));
    ctx.rotate(-BAIMAHU_QUAD_YAW);
    ctx.fillStyle = '#4aa8b4';
    ctx.fillRect(-15 * sc, -13 * sc, 30 * sc, 26 * sc);
    ctx.restore();
    ctx.fillStyle = '#e67880';
    ctx.fillRect(tx(141), ty(22), 26 * sc, 32 * sc);
    ctx.fillStyle = '#ee9b47';
    for (const dz of [84, 124, 162]) ctx.fillRect(tx(116), ty(dz - 7.2), 48 * sc, 14.5 * sc);
    ctx.fillRect(tx(141), ty(185.5), 22 * sc, 17 * sc);
    ctx.fillStyle = '#2587bc';
    ctx.fillRect(tx(151), ty(208), 22 * sc, 32 * sc);
    ctx.fillStyle = '#46b593';
    ctx.fillRect(tx(154), ty(211), 16 * sc, 26 * sc);

    _baimahuParcelCanvas = cv;
    return cv;
  }

  let _parcelPlaceholder = null;
  function getPlaceholderParcel(fill = '#ebeedc') {
    if (!_parcelPlaceholder) {
      _parcelPlaceholder = document.createElement('canvas');
      _parcelPlaceholder.width = 16;
      _parcelPlaceholder.height = 16;
    }
    const ctx = _parcelPlaceholder.getContext('2d');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 16, 16);
    return _parcelPlaceholder;
  }

  function getParcelCanvas(cid = viewCampus) {
    if (_parcelReady && _parcelImg.naturalWidth > 0) return _parcelImg;
    return buildStarterParcelCanvas();
  }

  // 合并临时活动模组与线上/兜底活动（若临时活动开关关闭，自动 0 残留移除）
  function mergeWithTempEvents(baseList) {
    const temps = getActiveTempCampusEvents();
    const base = Array.isArray(baseList) ? baseList : [];
    if (!temps.length) return base.slice();
    const seenIds = new Set(temps.map((t) => t.id));
    const seenTitles = new Set(temps.map((t) => `${t.eventDate}::${t.title}`));
    return [
      ...temps,
      ...base.filter((e) => !seenIds.has(e.id) && !seenTitles.has(`${e.eventDate}::${e.title}`)),
    ];
  }

  // 全屏大地图交互状态
  let preMapCamSnapshot = null;
  let mapWheelGuardUntil = 0;
  let activeFilter = 'all';         // GTA 左侧分类过滤
  let liveEvents = mergeWithTempEvents(REAL_CAMPUS_EVENTS_FALLBACK);
  let isEventAdmin = false;
  let pendingSubCount = 0;
  let userPickedRange = false;
  let activeEventRange = 'day';     // 右侧 DAY / WEEK / MONTH（始终默认优先 DAY 当天）
  let activeEventGroups = getCampusEventGroups('day', liveEvents);
  let focusedVenueId = null;        // 当前点击放大高亮的活动场馆 ID
  let focusAnimStart = 0;
  let hoveredPin = null;            // { label, lx, lz, tpKey, isEvent, num }
  let hoveredCursor = null;

  // 投稿弹窗与审核后台状态
  let subCampus = 'xueyuanlu';
  let subImages = [];
  let subSubmitting = false;
  let admActiveTab = 'pending';
  let admDataCache = { submissions: [], published: [], counts: { pending: 0, approved: 0, rejected: 0, published: 0 } };
  let admEditEventId = null;

  // 平滑缩放 & 拖拽镜头状态（panX/panY 为相对安全区默认中心的 CSS 偏移，zoom 为倍率）
  let camZoom = 1.0, targetZoom = 1.0;
  let camPanX = 0, targetPanX = 0;
  let camPanY = 0, targetPanY = 0;
  let mapAnimRaf = 0;

  let isDragging = false;
  let dragStartX = 0, dragStartY = 0;
  let dragBasePanX = 0, dragBasePanY = 0;
  let dragMovedDist = 0;

  // 缓存最近一次绘制的活动标与普通标屏幕位置（用于精准悬停/点击命中）
  let renderedEventPins = [];
  let renderedPoiPins = [];

  function getMapAnchorPlayerPos() {
    let mapX = player.position.x;
    let mapZ = player.position.z;
    let inInterior = false;
    const curCampus = getActiveCampusObj();
    if (curCampus && curCampus.interiorBounds) {
      for (const ib of curCampus.interiorBounds) {
        if (mapX >= ib.minX - 2 && mapX <= ib.maxX + 2 && mapZ >= ib.minZ - 2 && mapZ <= ib.maxZ + 2 && ib.mapAnchor) {
          mapX = ib.mapAnchor.x;
          mapZ = ib.mapAnchor.z;
          inInterior = true;
          break;
        }
      }
    }
    return { x: mapX, z: mapZ, inInterior };
  }

  function findSafeTeleportSpot(wx, wz) {
    if (!player._blocked(wx, wz, getUnifiedGroundY(wx, wz))) return [wx, wz];
    for (let r = 4; r <= 48; r += 4) {
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const tx = wx + Math.cos(ang) * r;
        const tz = wz + Math.sin(ang) * r;
        if (!player._blocked(tx, tz, getUnifiedGroundY(tx, tz))) return [tx, tz];
      }
    }
    return [wx, wz];
  }

  function isMapOpen() {
    return !!(mapModal && mapModal.classList.contains('show'));
  }

  function isWheelGuarded() {
    return isMapOpen() || isEventDetailOpen() || performance.now() < mapWheelGuardUntil;
  }

  function getStageViewportMetrics() {
    const cssW = Math.max(260, Math.round((mapStageEl && mapStageEl.clientWidth) || window.innerWidth || 1280));
    const cssH = Math.max(260, Math.round((mapStageEl && mapStageEl.clientHeight) || window.innerHeight || 800));
    const isNarrow = cssW <= 860;
    const isMobilePortrait = cssW <= 860 && cssH > cssW;
    const topbarEl = document.getElementById('map-topbar');
    const topSt = topbarEl ? getComputedStyle(topbarEl) : null;
    const saL = topSt ? Math.max(0, (parseFloat(topSt.left) || 12) - 12) : 0;
    const saR = (isNarrow && topSt) ? Math.max(0, (parseFloat(topSt.right) || 12) - 12) : 0;
    const topbarB = (topbarEl && topbarEl.offsetHeight > 0) ? (topbarEl.offsetTop + topbarEl.offsetHeight) : 46;
    const evPanelW = (!isNarrow)
      ? ((eventsPanelEl && eventsPanelEl.offsetWidth > 0) ? eventsPanelEl.offsetWidth : (cssW <= 1180 ? 272 : 320))
      : 0;
    let padL, padR, padT, padB;
    const isWipView = viewCampus === 'shahe' || viewCampus === 'hangzhou' || viewCampus === 'baimahu';
    const shaheWipExtraT = (isWipView && mapShaheWipBar && !mapShaheWipBar.hidden) ? 54 : 0;
    if (isMobilePortrait) {
      padL = Math.round(saL + (cssW > 600 ? 28 : 18));
      padR = Math.round(saR + (cssW > 600 ? 28 : 18));
      padT = Math.max(62, Math.round(topbarB + 16)) + shaheWipExtraT;
      const gtaReserve = (gtaBarEl && gtaBarEl.offsetHeight > 0 && gtaBarEl.offsetTop > cssH * 0.5)
        ? (cssH - gtaBarEl.offsetTop)
        : 68;
      padB = Math.max(114, Math.round(gtaReserve + 50));
    } else if (isNarrow) {
      const gtaRight = (gtaBarEl && gtaBarEl.offsetWidth > 0) ? (gtaBarEl.offsetLeft + gtaBarEl.offsetWidth) : (saL + 54);
      padL = Math.max(66, Math.round(gtaRight + 16));
      padR = Math.max(64, Math.round(saR + 62));
      padT = Math.max(54, Math.round(topbarB + 14)) + shaheWipExtraT;
      padB = 22;
    } else {
      const gtaRight = (gtaBarEl && gtaBarEl.offsetWidth > 0) ? (gtaBarEl.offsetLeft + gtaBarEl.offsetWidth) : 74;
      padL = Math.max(98, Math.round(gtaRight + 24));
      padR = Math.round(evPanelW + 86);
      padT = Math.max(68, Math.round(topbarB + 22)) + shaheWipExtraT;
      padB = 26;
    }
    const availW = Math.max(150, cssW - padL - padR);
    const availH = Math.max(170, cssH - padT - padB);
    const spec = getMapSpec(viewCampus);
    const parcelAspect = spec.w / spec.d;
    let baseW = availW;
    let baseH = baseW / parcelAspect;
    if (baseH > availH) {
      baseH = availH;
      baseW = baseH * parcelAspect;
    }
    const centerX = padL + availW * 0.5;
    const centerY = padT + availH * 0.5;
    return { cssW, cssH, isNarrow, isMobilePortrait, topbarB, evPanelW, saL, saR, padL, padR, padT, padB, baseW, baseH, centerX, centerY };
  }

  function clampTargetCamera() {
    targetZoom = THREE.MathUtils.clamp(targetZoom, 0.85, 2.75);
    const m = getStageViewportMetrics();
    const availW = Math.max(160, m.cssW - m.padL - m.padR);
    const availH = Math.max(180, m.cssH - m.padT - m.padB);
    const drawW = m.baseW * targetZoom;
    const drawH = m.baseH * targetZoom;
    // 防止缩放聚焦靠东/靠西建筑时把整块校园过度拖离视野中央导致大片黑边
    const maxPanX = Math.max(24, (drawW - availW) * 0.5 + 48);
    const maxPanY = Math.max(24, (drawH - availH) * 0.5 + 48);
    targetPanX = THREE.MathUtils.clamp(targetPanX, -maxPanX, maxPanX);
    targetPanY = THREE.MathUtils.clamp(targetPanY, -maxPanY, maxPanY);
  }

  function ensureMapAnimLoop() {
    if (mapAnimRaf || !isMapOpen()) return;
    const tick = () => {
      mapAnimRaf = 0;
      if (!isMapOpen()) return;
      const dz = targetZoom - camZoom;
      const dx = targetPanX - camPanX;
      const dy = targetPanY - camPanY;
      const moving = Math.abs(dz) > 0.0015 || Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35;
      if (moving) {
        camZoom += dz * 0.22;
        camPanX += dx * 0.22;
        camPanY += dy * 0.22;
      } else {
        camZoom = targetZoom;
        camPanX = targetPanX;
        camPanY = targetPanY;
      }
      drawExpandedBigMap();
      if (moving || focusedVenueId) {
        mapAnimRaf = requestAnimationFrame(tick);
      }
    };
    mapAnimRaf = requestAnimationFrame(tick);
  }

  function stopMapAnimLoop() {
    if (mapAnimRaf) {
      cancelAnimationFrame(mapAnimRaf);
      mapAnimRaf = 0;
    }
  }

  function resetMapCamera(instant = false) {
    targetZoom = 1.0;
    targetPanX = 0;
    targetPanY = 0;
    if (instant) {
      camZoom = 1.0;
      camPanX = 0;
      camPanY = 0;
    } else {
      ensureMapAnimLoop();
    }
  }

  function focusWorldPoint(wx, wz, minZoom = 1.48) {
    const m = getStageViewportMetrics();
    const spec = getMapSpec(viewCampus);
    const u = (wx - spec.bounds.minX) / spec.w;
    const v = (wz - spec.bounds.minZ) / spec.d;
    targetZoom = Math.max(targetZoom, m.isNarrow ? Math.min(minZoom, 1.36) : minZoom);
    targetPanX = -(u - 0.5) * m.baseW * targetZoom;
    targetPanY = -(v - 0.5) * m.baseH * targetZoom;
    clampTargetCamera();
    ensureMapAnimLoop();
  }

  function teleportToVenueOrSpot(wx, wz, labelOverride = '', tpKey = null, targetCampus = viewCampus) {
    trackFeature('ui_map_teleport');
    const destCampus = normalizeCampus(targetCampus);
    const spec = getMapSpec(destCampus);
    const matchedTP = tpKey ? spec.teleports[tpKey] : null;
    const isDirectTP = !!(matchedTP && !matchedTP.overview && !matchedTP.isInterior);
    const resolvedX = isDirectTP ? matchedTP.x : wx;
    const resolvedZ = isDirectTP ? matchedTP.z : wz;
    if (gameUI?.patrol?.isAlarmed?.()) {
      if (gameUI?.showBanner) gameUI.showBanner('红名期间无法瞬移');
      return;
    }
    if (destCampus !== getActiveCampusId() && typeof onSwitchCampus === 'function') {
      closeBigMap(true);
      onSwitchCampus(destCampus, {
        x: resolvedX,
        z: resolvedZ,
        yaw: (matchedTP && Number.isFinite(matchedTP.yaw)) ? matchedTP.yaw : 0,
        tpKey,
        label: labelOverride || (matchedTP ? matchedTP.name : ''),
      });
      return;
    }
    const tpBeamEffect = getTpBeamEffect();
    const savedView = preMapCamSnapshot || captureCameraViewSnapshot();
    closeBigMap(true);
    if (isDirectTP) {
      tpBeamEffect.trigger({
        x: matchedTP.x,
        z: matchedTP.z,
        yaw: matchedTP.yaw || 0,
        camOff: matchedTP.camOff,
        zoneName: labelOverride || matchedTP.name,
        savedView,
      });
    } else {
      const [sx, sz] = findSafeTeleportSpot(wx, wz);
      tpBeamEffect.trigger({
        x: sx,
        z: sz,
        yaw: player.facingYaw,
        zoneName: labelOverride || getCurrentZoneName(sx, sz),
        savedView,
      });
    }
  }

  function syncCampusSwitchBarUI() {
    if (campusSegEl) {
      campusSegEl.querySelectorAll('.map-campus-btn').forEach((btn) => {
        const isOn = btn.dataset.campus === viewCampus;
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-selected', isOn ? 'true' : 'false');
      });
    }
    const isWipView = viewCampus === 'shahe' || viewCampus === 'hangzhou' || viewCampus === 'baimahu';
    if (mapShaheWipBar) {
      mapShaheWipBar.hidden = true;
    }
    if (mapModal) {
      mapModal.classList.toggle('viewing-shahe', isWipView);
    }
  }

  function setMapViewCampus(nextCampus, resetCam = true) {
    const cid = normalizeCampus(nextCampus);
    ensureCampusParcelLoaded(cid);
    viewCampus = cid;
    focusedVenueId = null;
    hoveredPin = null;
    hoveredCursor = null;
    syncCampusSwitchBarUI();
    renderGtaBar();
    updateFilterPill();
    renderEventCards();
    if (resetCam) resetMapCamera(true);
    if (isMapOpen()) drawExpandedBigMap();
  }

  // ========================
  // 1. 左侧仿 GTA 地图快捷键分类栏构建与联动
  // ========================
  function updateFilterPill() {
    if (!filterPillEl) return;
    if (activeFilter === 'all') {
      filterPillEl.classList.remove('show');
      filterPillEl.innerHTML = '';
      return;
    }
    const meta = GTA_MAP_FILTERS.find((f) => f.id === activeFilter);
    const list = (getMapSpec(viewCampus).pois[activeFilter]) || [];
    filterPillEl.classList.add('show');
    filterPillEl.innerHTML = `
      <span class="mfp-dot" style="background:${meta?.accent || '#62dcff'}"></span>
      <span class="mfp-txt">${meta?.label || ''} · ${list.length}处</span>
      <button type="button" class="mfp-clear" title="恢复全校总览">显示全部</button>
    `;
    const clr = filterPillEl.querySelector('.mfp-clear');
    if (clr) clr.addEventListener('click', () => setActiveFilter('all'));
  }

  function setActiveFilter(id) {
    const next = (id !== 'all' && activeFilter === id) ? 'all' : id;
    activeFilter = next;
    if (gtaBarEl) {
      gtaBarEl.querySelectorAll('.gta-btn').forEach((btn) => {
        const isOn = btn.dataset.filter === activeFilter;
        btn.classList.toggle('active', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      });
    }
    updateFilterPill();
    // 选中具体分类时，如果焦点在某个无关活动场馆且缩得太近，可平滑拉回全览以便一眼看清该类全部点位
    if (activeFilter !== 'all') {
      const pois = getMapSpec(viewCampus).pois[activeFilter] || [];
      if (pois.length === 1) {
        focusWorldPoint(pois[0].lx, pois[0].lz, 1.38);
      } else {
        resetMapCamera(false);
      }
    }
    drawExpandedBigMap();
  }

  function renderGtaBar() {
    if (!gtaBarEl) return;
    const spec = getMapSpec(viewCampus);
    gtaBarEl.innerHTML = GTA_MAP_FILTERS.map((f, idx) => {
      const count = f.id === 'all' ? spec.landmarks.length : (spec.pois[f.id]?.length || 0);
      const isOn = f.id === activeFilter;
      const keyHint = idx === 0 ? '0' : String(idx);
      const btnTitle = isMobileTouchUI() ? `${f.label}：${f.desc}` : `${f.label}：${f.desc}（快捷键 ${keyHint}）`;
      return `
        <button type="button" class="gta-btn${isOn ? ' active' : ''}" data-filter="${f.id}"
          style="--gta-accent:${f.accent}" aria-pressed="${isOn ? 'true' : 'false'}"
          title="${btnTitle}">
          <span class="gta-bar-strip" aria-hidden="true"></span>
          <span class="gta-ico">${GTA_FILTER_ICONS[f.id] || ''}</span>
          <span class="gta-lbl">${f.label}</span>
          <span class="gta-pip" aria-hidden="true"></span>
          <span class="gta-tip" role="tooltip">
            <b>${f.label}</b><small>${f.desc} (${count})</small>
          </span>
        </button>
      `;
    }).join('');
    gtaBarEl.querySelectorAll('.gta-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setActiveFilter(btn.dataset.filter);
      });
    });
    updateFilterPill();
  }

  // ========================
  // 2. 右侧 DAY / WEEK / MONTH 真实校园活动卡片 + 「提供活动信息 +」投稿 + 管理员审核后台
  // ========================
  function openPosterLightbox(src) {
    if (!lightboxEl || !lightboxImgEl || !src) return;
    lightboxImgEl.src = src;
    lightboxEl.classList.add('show');
    lightboxEl.setAttribute('aria-hidden', 'false');
  }

  function closePosterLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove('show');
    lightboxEl.setAttribute('aria-hidden', 'true');
    if (lightboxImgEl) lightboxImgEl.removeAttribute('src');
  }

  if (lightboxCloseBtn) lightboxCloseBtn.addEventListener('click', closePosterLightbox);
  if (lightboxEl) {
    lightboxEl.addEventListener('click', (e) => {
      if (e.target === lightboxEl) closePosterLightbox();
    });
  }

  // ---- 活动详情页弹窗（点击任意活动条目或现场按 Space/F 打开） ----
  function isEventDetailOpen() {
    return !!(detModalEl && detModalEl.classList.contains('show'));
  }

  function closeEventDetail() {
    if (!detModalEl) return;
    detModalEl.classList.remove('show');
    detModalEl.setAttribute('aria-hidden', 'true');
    activeDetailCtx = null;
    const controls = getControls();
    const tpBeamEffect = getTpBeamEffect();
    if (!isMapOpen() && controls && (!tpBeamEffect || !tpBeamEffect.isActive())) {
      controls.enabled = true;
    }
  }

  function openEventDetail(ev, grp = null) {
    if (!detModalEl || !ev) return;
    trackFeature('ui_events_panel');
    clearMovementKeys();
    const controls = getControls();
    if (controls) controls.enabled = false;

    const venueName = (grp && grp.venue) || ev.venue || '学院路校区';
    const onMap = grp ? !!grp.onMap : (ev.campus !== 'shahe' && ev.lx != null && ev.lz != null);
    const lx = grp ? grp.lx : ev.lx;
    const lz = grp ? grp.lz : ev.lz;
    const tpKey = (grp && grp.tpKey) || ev.tpKey || null;
    const venueId = (grp && grp.venueId) || `${ev.campus === 'shahe' ? 'shahe' : 'xueyuanlu'}_${venueName}`;
    activeDetailCtx = { ev, grp, venueName, onMap, lx, lz, tpKey, venueId };

    const detail = ev.detail || null;
    if (detHeroEl) detHeroEl.classList.toggle('starlight', !!(detail && detail.posterBlocks));

    if (detBadgesEl) {
      const badges = [];
      if (ev.badge) badges.push(`<span class="ev-det-badge accent">${escHtml(ev.badge)}</span>`);
      if (ev.themeTag) badges.push(`<span class="ev-det-badge">${escHtml(ev.themeTag)}</span>`);
      if (ev.organizer) badges.push(`<span class="ev-det-badge">${escHtml(ev.organizer)}</span>`);
      else badges.push(`<span class="ev-det-badge">${ev.campus === 'shahe' ? '沙河校区' : '学院路校区'}</span>`);
      detBadgesEl.innerHTML = badges.join('');
    }
    if (detTitleEl) detTitleEl.textContent = (detail && detail.heroTitle) || ev.shortTitle || ev.title || '校园活动';
    if (detSubtitleEl) {
      const sub = (detail && detail.heroSubtitle) || ev.subVenue || '';
      detSubtitleEl.textContent = sub;
      detSubtitleEl.hidden = !sub;
    }

    if (detMetaEl) {
      const dateText = (detail && detail.dateLabel) || ev.dateStr || [ev.eventDate, ev.timeRange].filter(Boolean).join(' ') || '以现场通知为准';
      const locText = (detail && detail.location) || [venueName, ev.subVenue].filter(Boolean).join(' · ');
      const orgText = (detail && detail.organizer) || ev.organizer || '';
      detMetaEl.innerHTML = `
        <span class="ev-det-meta-item">📅 <b>时间：</b>${escHtml(dateText)}</span>
        <span class="ev-det-meta-item">📍 <b>地点：</b>${escHtml(locText)}</span>
        ${orgText ? `<span class="ev-det-meta-item">💙 <b>主办：</b>${escHtml(orgText)}</span>` : ''}
      `;
    }

    if (detBodyEl) {
      const parts = [];
      if (detail && Array.isArray(detail.posterBlocks) && detail.posterBlocks.length) {
        const blocksHtml = detail.posterBlocks.map((blk) => {
          const textHtml = (blk.lines || []).map((line) => escHtml(line)).join('<br>');
          if (blk.type === 'lead') return `<p class="ev-det-lead">${textHtml}</p>`;
          if (blk.type === 'highlight') return `<div class="ev-det-hi">${textHtml}</div>`;
          if (blk.type === 'closing') return `<p class="ev-det-closing">${textHtml}</p>`;
          return `<p class="ev-det-para">${textHtml}</p>`;
        }).join('');
        parts.push(`
          <section class="ev-det-poster-sheet">
            <div class="ev-det-poster-head">
              <span class="ev-det-poster-theme">♥ ${escHtml(ev.themeTag || ev.shortTitle || ev.title)}</span>
              <span class="ev-det-poster-org">${escHtml(detail.organizer || ev.organizer || '')}</span>
            </div>
            ${blocksHtml}
          </section>
        `);
        if (detail.boothTips) {
          parts.push(`<div class="ev-det-tip">⛺ <b>现场参与提示：</b>${escHtml(detail.boothTips)}</div>`);
        }
      } else {
        const desc = ev.description || '欢迎前往活动现场了解详情。';
        parts.push(`<p class="ev-det-plain-desc">${escHtml(desc)}</p>`);
      }
      if (detail && Array.isArray(detail.qrCodes) && detail.qrCodes.length) {
        const qrCardsHtml = detail.qrCodes.map((qr) => `
          <div class="ev-det-qr-card">
            <div class="ev-det-qr-title">${escHtml(qr.title || '扫码参与')}</div>
            <button type="button" class="ev-det-qr-frame" data-det-poster="${escHtml(qr.src)}" title="点击放大二维码">
              <img class="ev-det-qr-img" src="${escHtml(qr.src)}" alt="${escHtml(qr.title || '活动二维码')}" loading="lazy">
            </button>
            ${qr.caption ? `<div class="ev-det-qr-cap">${escHtml(qr.caption)}</div>` : ''}
          </div>
        `).join('');
        parts.push(`
          <section class="ev-det-qr-section">
            <div class="ev-det-qr-head">📱 扫码参与活动（点击二维码可放大扫描）</div>
            <div class="ev-det-qr-grid">${qrCardsHtml}</div>
          </section>
        `);
      }
      const detImgUrls = Array.isArray(ev.imageUrls) && ev.imageUrls.length
        ? ev.imageUrls
        : (ev.posterUrl ? [ev.posterUrl] : []);
      if (detImgUrls.length) {
        for (let idx = 0; idx < detImgUrls.length; idx++) {
          const u = detImgUrls[idx];
          parts.push(`<img class="ev-det-poster-img" src="${escHtml(u)}" alt="活动海报${idx + 1}" data-det-poster="${escHtml(u)}">`);
        }
      }
      detBodyEl.innerHTML = parts.join('');
      detBodyEl.scrollTop = 0;
      detBodyEl.querySelectorAll('[data-det-poster]').forEach((el) => {
        el.addEventListener('click', () => openPosterLightbox(el.dataset.detPoster));
      });
    }

    if (detLocateBtn) detLocateBtn.hidden = !(onMap && isMapOpen());
    if (detTpBtn) detTpBtn.hidden = !onMap;

    detModalEl.classList.add('show');
    detModalEl.setAttribute('aria-hidden', 'false');
  }

  function openEventDetailById(eventId) {
    const ev = liveEvents.find((item) => item.id === eventId) || getActiveTempCampusEvents().find((item) => item.id === eventId);
    if (!ev) return false;
    openEventDetail(ev, null);
    return true;
  }

  if (detCloseBtn) detCloseBtn.addEventListener('click', closeEventDetail);
  if (detOkBtn) detOkBtn.addEventListener('click', closeEventDetail);
  if (detModalEl) {
    detModalEl.addEventListener('wheel', (e) => e.stopPropagation());
    detModalEl.addEventListener('click', (e) => {
      if (e.target === detModalEl) closeEventDetail();
    });
  }
  if (detLocateBtn) {
    detLocateBtn.addEventListener('click', () => {
      const ctx = activeDetailCtx;
      closeEventDetail();
      if (ctx && ctx.onMap) {
        if (activeEventGroups.some((g) => g.venueId === ctx.venueId && g.onMap)) {
          focusEventVenue(ctx.venueId, true);
        } else if (ctx.lx != null && ctx.lz != null) {
          focusWorldPoint(ctx.lx, ctx.lz, 1.52);
        }
      }
    });
  }
  if (detTpBtn) {
    detTpBtn.addEventListener('click', () => {
      const ctx = activeDetailCtx;
      closeEventDetail();
      if (ctx && ctx.onMap) {
        teleportToVenueOrSpot(ctx.lx, ctx.lz, ctx.venueName, ctx.tpKey);
      }
    });
  }

  function syncAdminBtn() {
    if (!adminOpenBtn) return;
    adminOpenBtn.hidden = !isEventAdmin;
    if (isEventAdmin) {
      adminOpenBtn.innerHTML = pendingSubCount > 0
        ? `审核后台 <span class="ev-admin-dot">${pendingSubCount}</span>`
        : '审核后台';
    }
  }

  function syncEventTabsUI() {
    if (!eventsTabsEl) return;
    eventsTabsEl.querySelectorAll('.ev-tab').forEach((btn) => {
      const on = btn.dataset.range === activeEventRange;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  let lastEventsFetchAt = 0;
  async function fetchLiveEvents() {
    lastEventsFetchAt = Date.now();
    try {
      const data = await eventApiReq('/api/events');
      if (Array.isArray(data.events)) {
        liveEvents = mergeWithTempEvents(data.events);
      }
      isEventAdmin = !!data.isAdmin;
      pendingSubCount = Number(data.pendingCount) || 0;
      syncAdminBtn();
      renderEventCards();
      if (isMapOpen()) drawExpandedBigMap();
    } catch {
      // 本地纯静态离线预览时保留本地真实活动与临时活动兜底
      liveEvents = mergeWithTempEvents(REAL_CAMPUS_EVENTS_FALLBACK);
      syncAdminBtn();
      renderEventCards();
    }
  }

  window.addEventListener('focus', () => {
    if (isMapOpen() && Date.now() - lastEventsFetchAt > 4000) fetchLiveEvents();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isMapOpen() && Date.now() - lastEventsFetchAt > 4000) fetchLiveEvents();
  });

  function focusEventVenue(venueId, scrollCard = false) {
    const grp = activeEventGroups.find((g) => g.venueId === venueId);
    if (!grp || !grp.onMap || grp.lx == null || grp.lz == null) return;
    focusedVenueId = grp.venueId;
    focusAnimStart = performance.now();
    // 同步高亮右侧卡片
    if (eventsListEl) {
      eventsListEl.querySelectorAll('.ev-card').forEach((el) => {
        const hit = el.dataset.venueId === focusedVenueId;
        el.classList.toggle('focused', hit);
        if (hit && scrollCard) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }
    // 移动端点击活动地址时自动收起抽屉，确保立刻看到地图上放大的数字标
    const m = getStageViewportMetrics();
    if (m.isNarrow) {
      setEventsPanelOpen(false);
    }
    focusWorldPoint(grp.lx, grp.lz, 1.52);
    ensureMapAnimLoop();
    drawExpandedBigMap();
  }

  function renderEventCards() {
    const counts = getEventRangeCounts(liveEvents);
    // 始终优先默认展示 DAY（当天），不再自动切到 WEEK/MONTH
    syncEventTabsUI();

    activeEventGroups = getCampusEventGroups(activeEventRange, liveEvents, new Date(), viewCampus);
    if (focusedVenueId && !activeEventGroups.some((g) => g.venueId === focusedVenueId && g.onMap)) {
      focusedVenueId = null;
    }

    const totalEvents = activeEventGroups.reduce((s, g) => s + g.events.length, 0);
    const onMapCount = activeEventGroups.filter((g) => g.onMap).length;
    const otherCampusCount = activeEventGroups.filter((g) => g.campus !== viewCampus).reduce((s, g) => s + g.events.length, 0);

    if (eventsSubEl) {
      const baseSub = getEventRangeSubtitle(activeEventRange);
      if (totalEvents === 0) {
        eventsSubEl.textContent = `${baseSub} · 暂无已登记活动`;
      } else {
        const parts = [`共 ${totalEvents} 场`];
        const curName = '当前园区';
        const othName = '其他校区';
        if (onMapCount > 0) parts.push(`${curName} ${onMapCount} 处`);
        if (otherCampusCount > 0) parts.push(`${othName} ${otherCampusCount} 场`);
        eventsSubEl.textContent = `${baseSub} · ${parts.join(' · ')}`;
      }
    }
    if (eventsToggleBtn) {
      eventsToggleBtn.textContent = `活动 (${totalEvents})`;
    }
    if (!eventsListEl) return;

    if (!activeEventGroups.length) {
      const jumpBtns = [];
      if (activeEventRange !== 'week' && counts.week > 0) {
        jumpBtns.push(`<button type="button" class="ev-empty-jump" data-jump-range="week">查看近 7 天 (${counts.week})</button>`);
      }
      if (activeEventRange !== 'month' && counts.month > 0) {
        jumpBtns.push(`<button type="button" class="ev-empty-jump" data-jump-range="month">查看近 30 天 (${counts.month})</button>`);
      }
      eventsListEl.innerHTML = `
        <div class="ev-empty">
          <div>当前时段暂无已登记的真实校园活动</div>
          ${jumpBtns.length ? `<div class="ev-empty-actions">${jumpBtns.join('')}</div>` : ''}
        </div>
      `;
      eventsListEl.querySelectorAll('.ev-empty-jump').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          userPickedRange = true;
          setEventRange(btn.dataset.jumpRange);
        });
      });
      return;
    }

    eventsListEl.innerHTML = activeEventGroups.map((g, gIdx) => {
      const isFocused = g.onMap && g.venueId === focusedVenueId;
      const rowsHtml = g.events.map((ev, eIdx) => {
        const tagHtml = (ev.badge || ev.themeTag)
          ? `<div class="ev-item-tags">${ev.badge ? `<span class="ev-item-badge">${escHtml(ev.badge)}</span>` : ''}${ev.themeTag ? `<span class="ev-item-badge warm">${escHtml(ev.themeTag)}</span>` : ''}</div>`
          : '';
        return `
        <div class="ev-item" data-ev-g="${gIdx}" data-ev-i="${eIdx}" role="button" tabindex="0" title="点击查看活动详情">
          <div class="ev-item-top">
            <div class="ev-item-title">${escHtml(ev.title)}</div>
            <button type="button" class="ev-item-detail-btn" data-ev-g="${gIdx}" data-ev-i="${eIdx}">详情 ›</button>
          </div>
          ${tagHtml}
          <div class="ev-item-time">${escHtml(ev.dateStr)}${ev.subVenue ? ` · ${escHtml(ev.subVenue)}` : ''}</div>
        </div>
      `;
      }).join('');

      if (g.onMap) {
        return `
          <article class="ev-card${isFocused ? ' focused' : ''}" data-venue-id="${escHtml(g.venueId)}" data-on-map="1">
            <div class="ev-card-head" role="button" tabindex="0" title="点击放大地图上的 ${g.num} 号标定位「${escHtml(g.venue)}」">
              <span class="ev-num-badge">${g.num}</span>
              <span class="ev-venue-name">${escHtml(g.venue)}</span>
              <span class="ev-loc-hint">定位</span>
              <button type="button" class="ev-tp-mini" data-tp-venue="${escHtml(g.venueId)}" title="直接传送到${escHtml(g.venue)}">传送 ▸</button>
            </div>
            <div class="ev-card-body">${rowsHtml}</div>
          </article>
        `;
      }
      return `
        <article class="ev-card offmap" data-venue-id="${escHtml(g.venueId)}" data-on-map="0">
          <div class="ev-card-head">
            <span class="ev-shahe-badge">${g.campus === 'shahe' ? '沙河' : '校内'}</span>
            <span class="ev-venue-name">${escHtml(g.venue)}</span>
            <span class="ev-offmap-tag">${g.campus === 'shahe' ? '跨校区' : '待定坐标'}</span>
          </div>
          <div class="ev-card-body">${rowsHtml}</div>
        </article>
      `;
    }).join('');

    eventsListEl.querySelectorAll('.ev-card[data-on-map="1"]').forEach((card) => {
      const vid = card.dataset.venueId;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.ev-tp-mini') || e.target.closest('.ev-poster-chip') || e.target.closest('.ev-item')) return;
        e.stopPropagation();
        focusEventVenue(vid, false);
      });
    });

    eventsListEl.querySelectorAll('.ev-item').forEach((itemEl) => {
      const openFromEl = (e) => {
        e.stopPropagation();
        const gi = Number(itemEl.dataset.evG);
        const ei = Number(itemEl.dataset.evI);
        const grp = activeEventGroups[gi];
        const ev = grp && grp.events ? grp.events[ei] : null;
        if (ev) openEventDetail(ev, grp);
      };
      itemEl.addEventListener('click', openFromEl);
      itemEl.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          openFromEl(e);
        }
      });
    });

    eventsListEl.querySelectorAll('.ev-tp-mini').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const grp = activeEventGroups.find((g) => g.venueId === btn.dataset.tpVenue);
        if (grp && grp.onMap) teleportToVenueOrSpot(grp.lx, grp.lz, grp.venue, grp.tpKey);
      });
    });

    eventsListEl.querySelectorAll('.ev-poster-chip').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPosterLightbox(btn.dataset.posterUrl);
      });
    });
  }

  function setEventRange(range, fromUser = false) {
    if (range !== 'day' && range !== 'week' && range !== 'month') return;
    if (fromUser) userPickedRange = true;
    activeEventRange = range;
    syncEventTabsUI();
    renderEventCards();
    if (isMapOpen()) drawExpandedBigMap();
  }

  if (eventsTabsEl) {
    eventsTabsEl.querySelectorAll('.ev-tab').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setEventRange(btn.dataset.range, true);
      });
    });
  }

  function setEventsPanelOpen(open) {
    if (!eventsPanelEl) return;
    const next = Boolean(open);
    if (next) renderEventCards();
    eventsPanelEl.classList.toggle('open', next);
    if (eventsBackdropEl) {
      eventsBackdropEl.classList.toggle('show', next);
      eventsBackdropEl.setAttribute('aria-hidden', next ? 'false' : 'true');
    }
    if (eventsToggleBtn) {
      eventsToggleBtn.classList.toggle('active', next);
      eventsToggleBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
    }
  }

  if (eventsToggleBtn && eventsPanelEl) {
    eventsToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setEventsPanelOpen(!eventsPanelEl.classList.contains('open'));
    });
  }

  if (eventsMobileCloseBtn && eventsPanelEl) {
    eventsMobileCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setEventsPanelOpen(false);
    });
  }

  if (eventsBackdropEl) {
    eventsBackdropEl.addEventListener('click', (e) => {
      e.stopPropagation();
      setEventsPanelOpen(false);
    });
  }

  // ---- 2.5 「提供活动信息 +」投稿弹窗逻辑 ----
  function populateVenueDatalist() {
    if (!subVenueDatalist) return;
    const list = EVENT_VENUE_PRESETS.filter((v) => v.campus === subCampus);
    subVenueDatalist.innerHTML = list.map((v) => `<option value="${escHtml(v.venue)}"></option>`).join('');
  }

  function setSubMsg(text, type = '') {
    if (!subMsgEl) return;
    subMsgEl.textContent = text || '';
    subMsgEl.className = 'ev-form-msg' + (type ? ' ' + type : '');
  }

  function renderSubImagePreviews() {
    if (!subPreviewsEl) return;
    subPreviewsEl.innerHTML = subImages.map((src, idx) => `
      <div class="ev-thumb-box">
        <img src="${src}" alt="待上传活动图片 ${idx + 1}" data-preview-idx="${idx}">
        <button type="button" class="ev-thumb-del" data-del-idx="${idx}" aria-label="移除图片">×</button>
      </div>
    `).join('');
    subPreviewsEl.querySelectorAll('img[data-preview-idx]').forEach((im) => {
      im.addEventListener('click', () => openPosterLightbox(im.src));
    });
    subPreviewsEl.querySelectorAll('button[data-del-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delIdx);
        if (idx >= 0 && idx < subImages.length) {
          subImages.splice(idx, 1);
          renderSubImagePreviews();
        }
      });
    });
  }

  function openSubmitModal() {
    if (!subModalEl) return;
    subCampus = 'xueyuanlu';
    subImages = [];
    if (subFormEl) subFormEl.reset();
    if (subCampusSegEl) {
      subCampusSegEl.querySelectorAll('.ev-seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.campus === subCampus);
      });
    }
    populateVenueDatalist();
    renderSubImagePreviews();
    setSubMsg('');
    subModalEl.classList.add('show');
    subModalEl.setAttribute('aria-hidden', 'false');
  }

  function closeSubmitModal() {
    if (!subModalEl) return;
    subModalEl.classList.remove('show');
    subModalEl.setAttribute('aria-hidden', 'true');
  }

  if (submitOpenBtn) {
    submitOpenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSubmitModal();
    });
  }
  if (subCloseBtn) subCloseBtn.addEventListener('click', closeSubmitModal);
  if (subCancelBtn) subCancelBtn.addEventListener('click', closeSubmitModal);
  if (subModalEl) {
    subModalEl.addEventListener('wheel', (e) => e.stopPropagation());
    subModalEl.addEventListener('click', (e) => {
      if (e.target === subModalEl) closeSubmitModal();
    });
  }

  if (subCampusSegEl) {
    subCampusSegEl.querySelectorAll('.ev-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        subCampus = btn.dataset.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
        subCampusSegEl.querySelectorAll('.ev-seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.campus === subCampus);
        });
        if (subVenueInput) {
          if (subCampus === 'shahe' && !subVenueInput.value.trim()) subVenueInput.value = '沙河校区';
          else if (subCampus === 'xueyuanlu' && subVenueInput.value.trim() === '沙河校区') subVenueInput.value = '';
        }
        populateVenueDatalist();
      });
    });
  }

  if (subFilesInput) {
    subFilesInput.addEventListener('change', async () => {
      const files = Array.from(subFilesInput.files || []);
      subFilesInput.value = '';
      if (!files.length) return;
      let hadErr = false;
      setSubMsg('正在压缩图片…');
      for (const f of files) {
        if (subImages.length >= 3) {
          setSubMsg('最多上传 3 张活动图片', 'err');
          hadErr = true;
          break;
        }
        try {
          const compressed = await compressImageFile(f, 1400, 0.84);
          subImages.push(compressed);
        } catch (err) {
          setSubMsg(err.message || '有图片解析失败，请换一张 JPG/PNG 图', 'err');
          hadErr = true;
        }
      }
      renderSubImagePreviews();
      if (subMsgEl && !hadErr) setSubMsg('');
    });
  }

  if (subFormEl) {
    subFormEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (subSubmitting) return;
      const title = (subTitleInput?.value || '').trim();
      const venue = (subVenueInput?.value || '').trim();
      const eventDate = (subDateInput?.value || '').trim();
      const timeRange = (subTimeInput?.value || '').trim();
      const content = (subContentInput?.value || '').trim();
      const contact = (subContactInput?.value || '').trim();

      if (!title && !content && subImages.length === 0) {
        setSubMsg('请至少填写活动名称/文字说明，或上传一张活动海报截图。', 'err');
        return;
      }

      subSubmitting = true;
      if (subSendBtn) subSendBtn.disabled = true;
      setSubMsg('正在提交至后台…');
      try {
        await eventApiReq('/api/events/submit', {
          campus: subCampus,
          venue,
          title,
          eventDate,
          timeRange,
          content,
          contact,
          images: subImages,
        });
        setSubMsg('已提交至后台！管理员核实活动真实存在后就会挂到校园地图上。', 'ok');
        subImages = [];
        renderSubImagePreviews();
        if (subFormEl) subFormEl.reset();
        if (isEventAdmin) fetchLiveEvents();
        setTimeout(() => closeSubmitModal(), 1300);
      } catch (err) {
        setSubMsg(err.message || '提交失败，请稍后重试', 'err');
      } finally {
        subSubmitting = false;
        if (subSendBtn) subSendBtn.disabled = false;
      }
    });
  }

  // ---- 2.6 管理员审核 & 一键挂上地图后台逻辑 ----
  function buildVenueSelectOptions(campus, currentVenue = '') {
    const presets = EVENT_VENUE_PRESETS.filter((v) => v.campus === campus);
    const matched = resolveVenuePreset(campus, currentVenue);
    const opts = ['<option value="">-- 选择预设楼宇（自动定位坐标） --</option>'];
    for (const p of presets) {
      const sel = matched && matched.id === p.id ? ' selected' : '';
      opts.push(`<option value="${escHtml(p.id)}"${sel}>${escHtml(p.venue)}</option>`);
    }
    return opts.join('');
  }

  function updateAdmCountsUI() {
    const c = admDataCache.counts || {};
    if (cntPendingEl) cntPendingEl.textContent = String(c.pending || 0);
    if (cntPublishedEl) cntPublishedEl.textContent = String(c.published || 0);
    if (cntApprovedEl) cntApprovedEl.textContent = String(c.approved || 0);
    if (cntRejectedEl) cntRejectedEl.textContent = String(c.rejected || 0);
    pendingSubCount = Number(c.pending) || 0;
    syncAdminBtn();
  }

  function buildAdmUploaderHtml(labelText) {
    return `
      <div class="ev-field">
        <span>${escHtml(labelText)}</span>
        <div class="ev-adm-upbox" tabindex="0">
          <div class="ev-adm-upbar">
            <button type="button" class="ev-btn-edit ev-adm-uppick">📷 选择 / 上传图片</button>
            <span class="ev-adm-upcnt">已选 0/3 张（JPG/PNG/WebP，自动压缩）</span>
          </div>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
          <div class="ev-adm-uplist"></div>
        </div>
      </div>
    `;
  }

  function bindAdmUploader(boxEl, { initialKeep = [], max = 3 } = {}) {
    const keepList = initialKeep.map((x) => ({ name: x.name, url: x.url }));
    const newList = [];
    const inp = boxEl.querySelector('input[type="file"]');
    const pickBtn = boxEl.querySelector('.ev-adm-uppick');
    const cntEl = boxEl.querySelector('.ev-adm-upcnt');
    const listEl = boxEl.querySelector('.ev-adm-uplist');

    function render() {
      const total = keepList.length + newList.length;
      if (cntEl) cntEl.textContent = `已选 ${total}/${max} 张（JPG/PNG/WebP，自动压缩）`;
      if (pickBtn) pickBtn.disabled = total >= max;
      const items = [];
      keepList.forEach((it, i) => {
        items.push(`
          <div class="ev-adm-upitem">
            <img src="${escHtml(it.url)}" alt="已有配图" data-lb="${escHtml(it.url)}">
            <span class="ev-adm-uptag">已有</span>
            <button type="button" class="ev-adm-updel" data-rm-keep="${i}" title="移除此图">×</button>
          </div>
        `);
      });
      newList.forEach((dataUrl, i) => {
        items.push(`
          <div class="ev-adm-upitem">
            <img src="${escHtml(dataUrl)}" alt="新增配图" data-lb="${escHtml(dataUrl)}">
            <span class="ev-adm-uptag">新增</span>
            <button type="button" class="ev-adm-updel" data-rm-new="${i}" title="移除此图">×</button>
          </div>
        `);
      });
      listEl.innerHTML = items.join('');
      listEl.querySelectorAll('img[data-lb]').forEach((im) => {
        im.addEventListener('click', () => openPosterLightbox(im.dataset.lb));
      });
      listEl.querySelectorAll('[data-rm-keep]').forEach((b) => {
        b.addEventListener('click', () => { keepList.splice(Number(b.dataset.rmKeep), 1); render(); });
      });
      listEl.querySelectorAll('[data-rm-new]').forEach((b) => {
        b.addEventListener('click', () => { newList.splice(Number(b.dataset.rmNew), 1); render(); });
      });
    }

    async function addFiles(files) {
      for (const f of Array.from(files || [])) {
        if (keepList.length + newList.length >= max) {
          alert(`每条活动最多上传 ${max} 张配图`);
          break;
        }
        try {
          const compressed = await compressImageFile(f, 1280, 0.82);
          newList.push(compressed);
        } catch (err) {
          alert(err.message || '图片处理失败');
        }
      }
      render();
    }

    if (pickBtn && inp) pickBtn.addEventListener('click', () => inp.click());
    if (inp) {
      inp.addEventListener('change', async () => {
        const files = Array.from(inp.files || []);
        inp.value = '';
        if (files.length) await addFiles(files);
      });
    }
    boxEl.addEventListener('paste', async (e) => {
      const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
      const imgs = items.filter((it) => it.type && it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
      if (imgs.length) {
        e.preventDefault();
        await addFiles(imgs);
      }
    });

    render();
    return {
      getState: () => ({
        keepImages: keepList.map((x) => x.name),
        newImages: newList.slice(),
        total: keepList.length + newList.length,
      }),
    };
  }

  function renderAdminBody() {
    if (!admBodyEl) return;

    if (admActiveTab === 'create') {
      admBodyEl.innerHTML = `
        <form id="ev-adm-create-form" class="ev-adm-card">
          <div class="ev-adm-card-head"><span>直接发布已核实的校园活动到地图</span></div>
          <div class="ev-adm-grid">
            <label class="ev-field">
              <span>校区</span>
              <select name="campus">
                <option value="xueyuanlu">学院路校区</option>
                <option value="shahe">沙河校区</option>
              </select>
            </label>
            <label class="ev-field">
              <span>预设地点（自动填地图坐标）</span>
              <select name="preset">${buildVenueSelectOptions('xueyuanlu', '知行北楼')}</select>
            </label>
            <label class="ev-field">
              <span>显示建筑名 *</span>
              <input type="text" name="venue" required maxlength="60" value="知行北楼">
            </label>
            <label class="ev-field">
              <span>细分场地 / 楼层教室（选填）</span>
              <input type="text" name="subVenue" maxlength="60" placeholder="如：晨兴剧场（知行北楼2层）">
            </label>
            <label class="ev-field">
              <span>活动日期 *</span>
              <input type="date" name="eventDate" required value="${formatDateKey(new Date(), 0)}">
            </label>
            <label class="ev-field">
              <span>时间段</span>
              <input type="text" name="timeRange" maxlength="40" placeholder="如：14:00–15:30">
            </label>
          </div>
          <label class="ev-field">
            <span>活动名称 *</span>
            <input type="text" name="title" required maxlength="80" placeholder="填写活动完整名称">
          </label>
          <label class="ev-field">
            <span>活动详细内容 / 说明（选填，支持换行，最多 2000 字）</span>
            <textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、亮点、报名方式等"></textarea>
          </label>
          ${buildAdmUploaderHtml('活动海报 / 配图（选填，最多 3 张，支持多选或直接粘贴图片）')}
          <div id="ev-adm-create-msg" class="ev-form-msg"></div>
          <div class="ev-adm-acts">
            <span></span>
            <button type="submit" class="ev-btn-approve">立即发布到地图</button>
          </div>
        </form>
      `;
      const form = admBodyEl.querySelector('#ev-adm-create-form');
      const campusSel = form.querySelector('select[name="campus"]');
      const presetSel = form.querySelector('select[name="preset"]');
      const venueInp = form.querySelector('input[name="venue"]');
      const msgEl = form.querySelector('#ev-adm-create-msg');
      const upCtrl = bindAdmUploader(form.querySelector('.ev-adm-upbox'), { max: 3 });

      campusSel.addEventListener('change', () => {
        const cp = campusSel.value;
        presetSel.innerHTML = buildVenueSelectOptions(cp, cp === 'shahe' ? '沙河校区' : '知行北楼');
        if (cp === 'shahe') venueInp.value = '沙河校区';
        else if (venueInp.value === '沙河校区') venueInp.value = '知行北楼';
      });
      presetSel.addEventListener('change', () => {
        const p = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value);
        if (p) venueInp.value = p.venue;
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const campus = campusSel.value;
        const venue = venueInp.value.trim();
        const preset = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value) || resolveVenuePreset(campus, venue);
        try {
          await eventApiReq('/api/admin/events/create', {
            campus,
            venue,
            subVenue: form.querySelector('input[name="subVenue"]').value.trim(),
            lx: preset ? preset.lx : null,
            lz: preset ? preset.lz : null,
            tpKey: preset ? preset.tpKey : null,
            title: form.querySelector('input[name="title"]').value.trim(),
            eventDate: form.querySelector('input[name="eventDate"]').value.trim(),
            timeRange: form.querySelector('input[name="timeRange"]').value.trim(),
            description: form.querySelector('textarea[name="description"]').value.trim(),
            posterImages: upCtrl.getState().newImages,
          });
          msgEl.textContent = '已成功挂上校园地图！';
          msgEl.className = 'ev-form-msg ok';
          await fetchLiveEvents();
          await loadAdminData('published');
        } catch (err) {
          msgEl.textContent = err.message || '发布失败';
          msgEl.className = 'ev-form-msg err';
        }
      });
      return;
    }

    if (admActiveTab === 'published') {
      const list = admDataCache.published || [];
      if (!list.length) {
        admBodyEl.innerHTML = `<div class="ev-empty">当前没有已上线的校园活动。</div>`;
        return;
      }
      admBodyEl.innerHTML = list.map((ev) => {
        const evImgUrls = Array.isArray(ev.imageUrls) && ev.imageUrls.length
          ? ev.imageUrls
          : (ev.posterUrl ? [ev.posterUrl] : []);
        if (admEditEventId === ev.id) {
          const cp = ev.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
          return `
            <form class="ev-adm-card ev-adm-edit-card" data-edit-event-form="${ev.id}">
              <div class="ev-adm-card-head">
                <span>✏️ 编辑已上线活动 #${ev.id}</span>
                <button type="button" class="ev-btn-sub" data-cancel-edit="1">取消</button>
              </div>
              <div class="ev-adm-grid">
                <label class="ev-field">
                  <span>校区</span>
                  <select name="campus">
                    <option value="xueyuanlu"${cp === 'xueyuanlu' ? ' selected' : ''}>学院路校区</option>
                    <option value="shahe"${cp === 'shahe' ? ' selected' : ''}>沙河校区</option>
                  </select>
                </label>
                <label class="ev-field">
                  <span>预设地点（自动填地图坐标）</span>
                  <select name="preset">${buildVenueSelectOptions(cp, ev.venue)}</select>
                </label>
                <label class="ev-field">
                  <span>显示建筑名 *</span>
                  <input type="text" name="venue" required maxlength="60" value="${escHtml(ev.venue)}">
                </label>
                <label class="ev-field">
                  <span>细分场地 / 楼层教室（选填）</span>
                  <input type="text" name="subVenue" maxlength="60" value="${escHtml(ev.subVenue || '')}" placeholder="如：晨兴剧场（知行北楼2层）">
                </label>
                <label class="ev-field">
                  <span>活动日期 *</span>
                  <input type="date" name="eventDate" required value="${escHtml(ev.eventDate || formatDateKey(new Date(), 0))}">
                </label>
                <label class="ev-field">
                  <span>时间段</span>
                  <input type="text" name="timeRange" maxlength="40" value="${escHtml(ev.timeRange || '')}" placeholder="如：14:00–15:30">
                </label>
              </div>
              <label class="ev-field">
                <span>活动名称 *</span>
                <input type="text" name="title" required maxlength="80" value="${escHtml(ev.title)}">
              </label>
              <label class="ev-field">
                <span>活动详细内容 / 说明（支持换行，最多 2000 字）</span>
                <textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、亮点、报名方式等">${escHtml(ev.description || '')}</textarea>
              </label>
              ${buildAdmUploaderHtml('活动海报 / 配图（可删除旧图或新增上传，最多共 3 张）')}
              <div class="ev-form-msg" data-edit-msg></div>
              <div class="ev-adm-acts">
                <button type="button" class="ev-btn-sub" data-cancel-edit="1">取消</button>
                <button type="submit" class="ev-btn-approve">💾 保存修改</button>
              </div>
            </form>
          `;
        }
        const descHtml = ev.description ? `<div class="ev-adm-raw-text">${escHtml(ev.description)}</div>` : '';
        const thumbsHtml = evImgUrls.length
          ? `<div class="ev-adm-imgs">${evImgUrls.map((u, idx) => `<img src="${escHtml(u)}" alt="活动配图${idx + 1}" title="点击查看大图">`).join('')}</div>`
          : '';
        return `
          <div class="ev-adm-card">
            <div class="ev-pub-row ev-pub-row-flat">
              <div class="ev-pub-info">
                <div class="ev-pub-title">${escHtml(ev.title)}</div>
                <div class="ev-pub-meta">
                  ${ev.campus === 'shahe' ? '【沙河校区】' : '【学院路】'}${escHtml(ev.venue)}${ev.subVenue ? ' · ' + escHtml(ev.subVenue) : ''} ｜ ${escHtml(ev.eventDate)} ${escHtml(ev.timeRange)}${evImgUrls.length ? ` ｜ 📷 ${evImgUrls.length}张图` : ''}
                </div>
              </div>
              <div class="ev-pub-btns">
                <button type="button" class="ev-btn-edit" data-edit-event="${ev.id}">✏️ 编辑</button>
                <button type="button" class="ev-btn-danger" data-del-event="${ev.id}">下架删除</button>
              </div>
            </div>
            ${descHtml}
            ${thumbsHtml}
          </div>
        `;
      }).join('');
      admBodyEl.querySelectorAll('.ev-adm-imgs img').forEach((im) => {
        im.addEventListener('click', () => openPosterLightbox(im.src));
      });
      admBodyEl.querySelectorAll('.ev-poster-chip').forEach((b) => {
        b.addEventListener('click', () => openPosterLightbox(b.dataset.posterUrl));
      });
      admBodyEl.querySelectorAll('button[data-edit-event]').forEach((b) => {
        b.addEventListener('click', () => {
          admEditEventId = Number(b.dataset.editEvent);
          renderAdminBody();
        });
      });
      admBodyEl.querySelectorAll('button[data-cancel-edit]').forEach((b) => {
        b.addEventListener('click', () => {
          admEditEventId = null;
          renderAdminBody();
        });
      });
      const editForm = admBodyEl.querySelector('form[data-edit-event-form]');
      if (editForm) {
        const evId = Number(editForm.dataset.editEventForm);
        const evObj = list.find((x) => x.id === evId);
        const campusSel = editForm.querySelector('select[name="campus"]');
        const presetSel = editForm.querySelector('select[name="preset"]');
        const venueInp = editForm.querySelector('input[name="venue"]');
        const msgEl = editForm.querySelector('[data-edit-msg]');
        const initKeep = (evObj && Array.isArray(evObj.images) && evObj.images.length)
          ? evObj.images.map((fname, idx) => ({ name: fname, url: (evObj.imageUrls && evObj.imageUrls[idx]) || `/api/event-media/${fname}` }))
          : [];
        const editUpCtrl = bindAdmUploader(editForm.querySelector('.ev-adm-upbox'), { initialKeep: initKeep, max: 3 });

        campusSel.addEventListener('change', () => {
          const cp = campusSel.value;
          presetSel.innerHTML = buildVenueSelectOptions(cp, cp === 'shahe' ? '沙河校区' : venueInp.value);
          if (cp === 'shahe') venueInp.value = '沙河校区';
          else if (venueInp.value === '沙河校区') venueInp.value = '知行北楼';
        });
        presetSel.addEventListener('change', () => {
          const p = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value);
          if (p) venueInp.value = p.venue;
        });
        editForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const campus = campusSel.value;
          const venue = venueInp.value.trim();
          const preset = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value) || resolveVenuePreset(campus, venue);
          const st = editUpCtrl.getState();
          const payload = {
            id: evId,
            campus,
            venue,
            subVenue: editForm.querySelector('input[name="subVenue"]').value.trim(),
            title: editForm.querySelector('input[name="title"]').value.trim(),
            eventDate: editForm.querySelector('input[name="eventDate"]').value.trim(),
            timeRange: editForm.querySelector('input[name="timeRange"]').value.trim(),
            description: editForm.querySelector('textarea[name="description"]').value.trim(),
            keepImages: st.keepImages,
            newImages: st.newImages,
          };
          if (campus === 'shahe') {
            payload.lx = null; payload.lz = null; payload.tpKey = null;
          } else if (preset) {
            payload.lx = preset.lx; payload.lz = preset.lz; payload.tpKey = preset.tpKey;
          }
          try {
            await eventApiReq('/api/admin/events/update', payload);
            admEditEventId = null;
            await fetchLiveEvents();
            await loadAdminData('published');
          } catch (err) {
            msgEl.textContent = err.message || '保存失败';
            msgEl.className = 'ev-form-msg err';
          }
        });
      }
      admBodyEl.querySelectorAll('button[data-del-event]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = Number(b.dataset.delEvent);
          if (!confirm('确定从地图上删除这条活动吗？')) return;
          try {
            await eventApiReq('/api/admin/events/delete', { id });
            if (admEditEventId === id) admEditEventId = null;
            await fetchLiveEvents();
            await loadAdminData('published');
          } catch (err) {
            alert(err.message || '删除失败');
          }
        });
      });
      return;
    }

    const subs = admDataCache.submissions || [];
    if (!subs.length) {
      const tip = admActiveTab === 'pending' ? '暂时没有待审核的活动投稿。' : '该分类下暂无记录。';
      admBodyEl.innerHTML = `<div class="ev-empty">${tip}</div>`;
      return;
    }

    admBodyEl.innerHTML = subs.map((s) => {
      const imgsHtml = s.imageUrls.length
        ? `<div class="ev-adm-imgs">${s.imageUrls.map((u, idx) => (s.status === 'pending'
          ? `<div class="ev-adm-subimg"><img src="${escHtml(u)}" alt="投稿图${idx + 1}" title="点击查看大图"><label class="ev-adm-subchk"><input type="checkbox" name="attachSubImg" value="${idx}"${idx === 0 ? ' checked' : ''}> 公开展示</label></div>`
          : `<img src="${escHtml(u)}" alt="投稿图${idx + 1}" title="点击查看大图">`)).join('')}</div>`
        : '';
      const rawHtml = s.content ? `<div class="ev-adm-raw-text">${escHtml(s.content)}</div>` : '';

      if (s.status !== 'pending') {
        return `
          <div class="ev-adm-card">
            <div class="ev-adm-card-head">
              <span>#${s.id} · ${escHtml(s.submitterName)} · ${formatTsShort(s.created)}</span>
              <span>${s.status === 'approved' ? '已核实上线' : '已驳回'}</span>
            </div>
            <div class="ev-pub-meta">${s.campus === 'shahe' ? '沙河校区' : '学院路校区'} · ${escHtml(s.venue || '未填地点')} · ${escHtml(s.title || '未填标题')} · ${escHtml(s.eventDate)} ${escHtml(s.timeRange)}</div>
            ${rawHtml}
            ${imgsHtml}
          </div>
        `;
      }

      const initCampus = s.campus === 'shahe' ? 'shahe' : 'xueyuanlu';
      const initVenue = s.venue || (initCampus === 'shahe' ? '沙河校区' : '知行北楼');

      return `
        <form class="ev-adm-card" data-sub-id="${s.id}">
          <div class="ev-adm-card-head">
            <span>投稿 #${s.id} · 来自：${escHtml(s.submitterName)}</span>
            <span>${formatTsShort(s.created)}</span>
          </div>
          ${rawHtml}
          ${imgsHtml}
          <div class="ev-adm-grid">
            <label class="ev-field">
              <span>校区</span>
              <select name="campus">
                <option value="xueyuanlu"${initCampus === 'xueyuanlu' ? ' selected' : ''}>学院路校区</option>
                <option value="shahe"${initCampus === 'shahe' ? ' selected' : ''}>沙河校区</option>
              </select>
            </label>
            <label class="ev-field">
              <span>预设地点（自动填地图坐标）</span>
              <select name="preset">${buildVenueSelectOptions(initCampus, initVenue)}</select>
            </label>
            <label class="ev-field">
              <span>显示建筑名 *</span>
              <input type="text" name="venue" required maxlength="60" value="${escHtml(initVenue)}">
            </label>
            <label class="ev-field">
              <span>细分场地 / 教室（选填）</span>
              <input type="text" name="subVenue" maxlength="60" placeholder="如：晨兴剧场（知行北楼2层）">
            </label>
            <label class="ev-field">
              <span>活动日期 *（YYYY-MM-DD）</span>
              <input type="date" name="eventDate" required value="${escHtml(s.eventDate || formatDateKey(new Date(), 0))}">
            </label>
            <label class="ev-field">
              <span>时间段</span>
              <input type="text" name="timeRange" maxlength="40" value="${escHtml(s.timeRange)}" placeholder="如：14:00–15:30">
            </label>
          </div>
          <label class="ev-field">
            <span>上线活动名称 *</span>
            <input type="text" name="title" required maxlength="80" value="${escHtml(s.title)}" placeholder="核实后填写正式活动名称">
          </label>
          <label class="ev-field">
            <span>上线活动详细内容 / 简介（可编辑，最多 2000 字）</span>
            <textarea name="description" rows="4" maxlength="2000" placeholder="填写活动详情、参与方式、报名说明等">${escHtml(s.content || '')}</textarea>
          </label>
          ${buildAdmUploaderHtml('补充上传活动海报 / 配图（与上方勾选投稿图合计最多 3 张）')}
          <div class="ev-form-msg" data-sub-msg></div>
          <div class="ev-adm-acts">
            <button type="button" class="ev-btn-danger" data-reject-sub="${s.id}">驳回</button>
            <button type="submit" class="ev-btn-approve">核实通过并挂上地图</button>
          </div>
        </form>
      `;
    }).join('');

    admBodyEl.querySelectorAll('.ev-adm-imgs img').forEach((im) => {
      im.addEventListener('click', () => openPosterLightbox(im.src));
    });

    admBodyEl.querySelectorAll('form[data-sub-id]').forEach((form) => {
      const id = Number(form.dataset.subId);
      const campusSel = form.querySelector('select[name="campus"]');
      const presetSel = form.querySelector('select[name="preset"]');
      const venueInp = form.querySelector('input[name="venue"]');
      const msgEl = form.querySelector('[data-sub-msg]');
      const upBox = form.querySelector('.ev-adm-upbox');
      const upCtrl = upBox ? bindAdmUploader(upBox, { max: 3 }) : null;

      campusSel.addEventListener('change', () => {
        const cp = campusSel.value;
        presetSel.innerHTML = buildVenueSelectOptions(cp, cp === 'shahe' ? '沙河校区' : venueInp.value);
        if (cp === 'shahe') venueInp.value = '沙河校区';
        else if (venueInp.value === '沙河校区') venueInp.value = '知行北楼';
      });
      presetSel.addEventListener('change', () => {
        const p = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value);
        if (p) venueInp.value = p.venue;
      });

      form.querySelector('button[data-reject-sub]')?.addEventListener('click', async () => {
        if (!confirm('确定驳回这条活动投稿吗？')) return;
        try {
          await eventApiReq('/api/admin/events/reject', { id });
          await loadAdminData(admActiveTab);
        } catch (err) {
          msgEl.textContent = err.message || '驳回失败';
          msgEl.className = 'ev-form-msg err';
        }
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const campus = campusSel.value;
        const venue = venueInp.value.trim();
        const preset = EVENT_VENUE_PRESETS.find((x) => x.id === presetSel.value) || resolveVenuePreset(campus, venue);
        const attachPosterIndices = Array.from(form.querySelectorAll('input[name="attachSubImg"]:checked')).map((el) => Number(el.value));
        const newImages = upCtrl ? upCtrl.getState().newImages : [];
        if (attachPosterIndices.length + newImages.length > 3) {
          msgEl.textContent = '勾选投稿图与补充上传图合计不能超过 3 张';
          msgEl.className = 'ev-form-msg err';
          return;
        }
        try {
          await eventApiReq('/api/admin/events/approve', {
            id,
            campus,
            venue,
            subVenue: form.querySelector('input[name="subVenue"]').value.trim(),
            lx: preset ? preset.lx : null,
            lz: preset ? preset.lz : null,
            tpKey: preset ? preset.tpKey : null,
            title: form.querySelector('input[name="title"]').value.trim(),
            eventDate: form.querySelector('input[name="eventDate"]').value.trim(),
            timeRange: form.querySelector('input[name="timeRange"]').value.trim(),
            description: form.querySelector('textarea[name="description"]').value.trim(),
            attachPosterIndices,
            newImages,
          });
          await fetchLiveEvents();
          await loadAdminData(admActiveTab);
        } catch (err) {
          msgEl.textContent = err.message || '上线失败';
          msgEl.className = 'ev-form-msg err';
        }
      });
    });
  }

  async function loadAdminData(tab = admActiveTab) {
    admActiveTab = tab;
    if (admTabsEl) {
      admTabsEl.querySelectorAll('.ev-adm-tab').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === admActiveTab);
      });
    }
    if (admActiveTab === 'create') {
      renderAdminBody();
      return;
    }
    if (admBodyEl) admBodyEl.innerHTML = `<div class="ev-empty">正在读取后台数据…</div>`;
    try {
      const qStatus = ['pending', 'approved', 'rejected'].includes(admActiveTab) ? admActiveTab : 'pending';
      const data = await eventApiReq(`/api/admin/events/submissions?status=${qStatus}`);
      admDataCache = data;
      updateAdmCountsUI();
      renderAdminBody();
    } catch (err) {
      if (admBodyEl) admBodyEl.innerHTML = `<div class="ev-empty">${escHtml(err.message || '读取失败，请确认已使用管理员账号登录')}</div>`;
    }
  }

  function openAdminEvents() {
    if (!isMapOpen()) openBigMap();
    if (!admModalEl) return;
    admModalEl.classList.add('show');
    admModalEl.setAttribute('aria-hidden', 'false');
    loadAdminData('pending');
  }

  function closeAdminEvents() {
    if (!admModalEl) return;
    admModalEl.classList.remove('show');
    admModalEl.setAttribute('aria-hidden', 'true');
  }

  if (adminOpenBtn) {
    adminOpenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openAdminEvents();
    });
  }
  if (admCloseBtn) admCloseBtn.addEventListener('click', closeAdminEvents);
  if (admModalEl) {
    admModalEl.addEventListener('wheel', (e) => e.stopPropagation());
    admModalEl.addEventListener('click', (e) => {
      if (e.target === admModalEl) closeAdminEvents();
    });
  }
  if (admTabsEl) {
    admTabsEl.querySelectorAll('.ev-adm-tab').forEach((btn) => {
      btn.addEventListener('click', () => loadAdminData(btn.dataset.tab));
    });
  }

  // ========================
  // 3. 绘制辅助：纯平无阴影分类圆点 & 活动圆圈数字标（1,2,3,4,5 纯平零阴影，点击流畅放大提示位置）
  // ========================
  function drawCategoryPin(ctx, x, y, cat, r, isHovered = false, customColor = null) {
    const st = MAP_CAT_STYLE[cat] || MAP_CAT_STYLE.study;
    const fill = customColor || st.fill;
    ctx.save();
    if (isHovered) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r + 4.0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    if (st.shape === 'diamond') {
      const d = r * 1.15;
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEventNumberBadge(ctx, x, y, grp, isFocused, isHovered, nowMs) {
    ctx.save();
    let scale = 1.0;
    if (isFocused) {
      const elapsed = Math.max(0, (nowMs - focusAnimStart) / 1000);
      // 弹性平滑放大（约 1.75× 醒目放大，纯平无阴影特效）
      const pop = elapsed < 0.30
        ? 1.0 + 0.85 * Math.sin(Math.min(1, elapsed / 0.30) * Math.PI * 0.65)
        : 1.75 + 0.06 * Math.sin(elapsed * 4.2);
      scale = pop;

      // 纯平干净提示外环（无阴影、无模糊发光，与全游航蓝青主题一致）
      const ringPhase = (elapsed * 0.9) % 1;
      const ringR = 16 + ringPhase * 24;
      const ringAlpha = (1 - ringPhase) * 0.62;
      ctx.strokeStyle = `rgba(42, 168, 214, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isHovered) {
      scale = 1.22;
    }

    const r = 10.8 * scale;
    // 纯平北航航蓝圆底 + 纯白外圈（零阴影、零模糊特效，与整体青石深海 UI 统一且在橙色建筑上高对比）
    ctx.fillStyle = isFocused ? '#1c96c8' : '#187ca6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = isFocused ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 居中清晰白字数字 1, 2, 3, 4, 5...
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(r * 1.15)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(grp.num), x, y + 0.6);

    // 放大选中态时在数字标上方显示无框纯净建筑提示文字（无装饰细线边、无阴影）
    if (isFocused) {
      const tip = tr(`${grp.venue} · 点击传送`);
      ctx.font = '800 12.5px "Microsoft YaHei", "PingFang SC", sans-serif';
      const tw = ctx.measureText(tip).width;
      const bw = tw + 18;
      const bh = 24;
      const bx = x - bw * 0.5;
      const by = y - r - bh - 8;
      ctx.fillStyle = 'rgba(13, 33, 46, 0.94)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 4);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.fillStyle = '#eaf6fc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tip, x, by + bh * 0.5 + 0.5);
    }
    ctx.restore();
    return r;
  }

  // ========================
  // 4. 左上角小地图渲染（纯净无半路地块 + 附近地标 + N 指北标 + 玩家箭标）
  // ========================
  function drawMinimapRadar() {
    if (!mmCtx || !mmCanvas) return;
    const activeCid = getActiveCampusId();
    const spec = getMapSpec(activeCid);
    const parcel = getParcelCanvas(activeCid);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssSize = Math.max(90, Math.round(mmCanvas.clientWidth || 124));
    const targetSize = Math.round(cssSize * dpr);
    if (mmCanvas.width !== targetSize || mmCanvas.height !== targetSize) {
      mmCanvas.width = targetSize;
      mmCanvas.height = targetSize;
    }

    const W = cssSize;
    const H = cssSize;
    mmCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mePos = getMapAnchorPlayerPos();

    const baseSpan = activeCid === 'baimahu' ? 175 : (activeCid === 'shahe' ? 280 : (activeCid === 'hangzhou' ? 250 : 215));
    const maxFitSpan = Math.max(40, Math.min(spec.w, spec.d) * 0.94);
    const radarSpan = Math.min(baseSpan, maxFitSpan);
    const halfSpan = radarSpan * 0.5;
    const viewMinX = THREE.MathUtils.clamp(mePos.x - halfSpan, spec.bounds.minX, Math.max(spec.bounds.minX, spec.bounds.maxX - radarSpan));
    const viewMinZ = THREE.MathUtils.clamp(mePos.z - halfSpan, spec.bounds.minZ, Math.max(spec.bounds.minZ, spec.bounds.maxZ - radarSpan));

    const parcelW = parcel.naturalWidth || parcel.width || 16;
    const parcelH = parcel.naturalHeight || parcel.height || 16;
    const sx = ((viewMinX - spec.bounds.minX) / spec.w) * parcelW;
    const sy = ((viewMinZ - spec.bounds.minZ) / spec.d) * parcelH;
    const sw = (radarSpan / spec.w) * parcelW;
    const sh = (radarSpan / spec.d) * parcelH;

    mmCtx.fillStyle = '#0d1d29';
    mmCtx.fillRect(0, 0, W, H);
    mmCtx.imageSmoothingEnabled = true;
    mmCtx.imageSmoothingQuality = 'high';
    mmCtx.drawImage(parcel, sx, sy, sw, sh, 0, 0, W, H);

    const px = THREE.MathUtils.clamp(((mePos.x - viewMinX) / radarSpan) * W, 8, W - 8);
    const py = THREE.MathUtils.clamp(((mePos.z - viewMinZ) / radarSpan) * H, 8, H - 8);

    // 附近地标短签（最多 4 个，优先一级地标并顺补二级建筑，零重叠）
    const placedMini = [
      { x0: px - 10, y0: py - 10, x1: px + 10, y1: py + 10 },
      { x0: W - 21, y0: 0, x1: W, y1: 21 },
    ];
    let miniLabelCount = 0;
    mmCtx.font = '800 8.8px "Microsoft YaHei", "PingFang SC", sans-serif';
    for (const targetTier of [1, 2]) {
      for (let i = 0; i < spec.landmarks.length && miniLabelCount < 4; i++) {
        const lm = spec.landmarks[i];
        if (lm.tier !== targetTier) continue;
        const rawLx = ((lm.lx - viewMinX) / radarSpan) * W;
        const rawLy = ((lm.lz - viewMinZ) / radarSpan) * H;
        if (rawLx < 4 || rawLx > W - 4 || rawLy < 6 || rawLy > H - 6) continue;
        const lblText = tr(lm.label);
        const tw = mmCtx.measureText(lblText).width;
        const lx = THREE.MathUtils.clamp(rawLx, tw * 0.5 + 4, W - tw * 0.5 - 4);
        const ly = THREE.MathUtils.clamp(rawLy, 10, H - 9);
        const bx0 = lx - tw * 0.5 - 2, bx1 = lx + tw * 0.5 + 2;
        const by0 = ly - 5.5, by1 = ly + 5.5;
        let hit = false;
        for (const b of placedMini) {
          if (bx0 < b.x1 && bx1 > b.x0 && by0 < b.y1 && by1 > b.y0) { hit = true; break; }
        }
        if (hit) continue;
        placedMini.push({ x0: bx0, y0: by0, x1: bx1, y1: by1 });
        miniLabelCount++;
        mmCtx.save();
        mmCtx.textAlign = 'center';
        mmCtx.textBaseline = 'middle';
        mmCtx.lineJoin = 'round';
        mmCtx.miterLimit = 2;
        mmCtx.strokeStyle = '#363d45';
        mmCtx.lineWidth = 2.2;
        mmCtx.strokeText(lblText, lx, ly);
        mmCtx.fillStyle = targetTier === 1 ? '#ffffff' : '#e4f4ff';
        mmCtx.fillText(lblText, lx, ly);
        mmCtx.restore();
      }
    }

    // 附近在线玩家蓝点
    const remotes = gameUI.getRemotePlayers ? gameUI.getRemotePlayers() : [];
    for (const rp of remotes) {
      const rx = ((rp.x - viewMinX) / radarSpan) * W;
      const ry = ((rp.z - viewMinZ) / radarSpan) * H;
      if (rx < -4 || rx > W + 4 || ry < -4 || ry > H + 4) continue;
      mmCtx.fillStyle = '#5cd8f8';
      mmCtx.strokeStyle = '#0f2433';
      mmCtx.lineWidth = 1.4;
      mmCtx.beginPath();
      mmCtx.arc(rx, ry, 3.0, 0, Math.PI * 2);
      mmCtx.fill();
      mmCtx.stroke();
    }

    // 主角方向箭标
    mmCtx.fillStyle = 'rgba(255, 232, 138, 0.45)';
    mmCtx.beginPath();
    mmCtx.arc(px, py, 8.2, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.save();
    mmCtx.translate(px, py);
    mmCtx.rotate(-player.facingYaw + Math.PI);
    mmCtx.fillStyle = mePos.inInterior ? '#5cd8f8' : '#e84d3d';
    mmCtx.strokeStyle = '#ffffff';
    mmCtx.lineWidth = 1.5;
    mmCtx.beginPath();
    mmCtx.moveTo(0, -7.8);
    mmCtx.lineTo(4.2, 4.4);
    mmCtx.lineTo(0, 2.0);
    mmCtx.lineTo(-4.2, 4.4);
    mmCtx.closePath();
    mmCtx.fill();
    mmCtx.stroke();
    mmCtx.fillStyle = '#fff8dc';
    mmCtx.beginPath();
    mmCtx.arc(0, -0.4, 1.5, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.restore();

    // 右上角极简 N 指北标
    mmCtx.save();
    mmCtx.fillStyle = 'rgba(11, 28, 40, 0.72)';
    mmCtx.strokeStyle = 'rgba(148, 222, 248, 0.55)';
    mmCtx.lineWidth = 1;
    mmCtx.beginPath();
    mmCtx.arc(W - 12, 12, 8.2, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.stroke();
    mmCtx.fillStyle = '#8be9ff';
    mmCtx.font = '800 8.5px "Segoe UI", sans-serif';
    mmCtx.textAlign = 'center';
    mmCtx.textBaseline = 'middle';
    mmCtx.fillText('N', W - 12, 12.4);
    mmCtx.restore();
  }

  // ========================
  // 5. 全屏沉浸式大地图渲染（完整纯平圆角地块 + 分类点位 + 活动圆圈数字标 1,2,3,4... + 缩放平移）
  // ========================
  function getParcelScreenRect(m) {
    const drawW = m.baseW * camZoom;
    const drawH = m.baseH * camZoom;
    const drawX = m.centerX - drawW * 0.5 + camPanX;
    const drawY = m.centerY - drawH * 0.5 + camPanY;
    return { drawX, drawY, drawW, drawH };
  }

  function screenToWorld(clientX, clientY) {
    const rect = miniCanvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const m = getStageViewportMetrics();
    const p = getParcelScreenRect(m);
    const spec = getMapSpec(viewCampus);
    const u = (sx - p.drawX) / p.drawW;
    const v = (sy - p.drawY) / p.drawH;
    const inside = u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02;
    const wx = spec.bounds.minX + THREE.MathUtils.clamp(u, 0.005, 0.995) * spec.w;
    const wz = spec.bounds.minZ + THREE.MathUtils.clamp(v, 0.005, 0.995) * spec.d;
    return { sx, sy, wx, wz, inside };
  }

  function drawExpandedBigMap() {
    if (!miniCtx || !miniCanvas || !mapStageEl) return;
    const spec = getMapSpec(viewCampus);
    const isSameCampus = viewCampus === getActiveCampusId();
    const parcel = getParcelCanvas(viewCampus);
    const m = getStageViewportMetrics();
    if (mapShaheWipBar && !mapShaheWipBar.hidden) {
      mapShaheWipBar.style.top = `${Math.max(52, Math.round(m.topbarB + 8))}px`;
      mapShaheWipBar.style.left = `${Math.round(m.centerX)}px`;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(m.cssW * dpr);
    const targetH = Math.round(m.cssH * dpr);
    if (miniCanvas.width !== targetW || miniCanvas.height !== targetH) {
      miniCanvas.width = targetW;
      miniCanvas.height = targetH;
    }

    const ctx = miniCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1) 全屏深青蓝图底幕（微光径向背景 + 细腻工程坐标暗格）
    const bgGrad = ctx.createRadialGradient(m.centerX, m.centerY, 40, m.centerX, m.centerY, Math.max(m.cssW, m.cssH) * 0.72);
    bgGrad.addColorStop(0, '#10293a');
    bgGrad.addColorStop(0.58, '#091a26');
    bgGrad.addColorStop(1, '#06111a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, m.cssW, m.cssH);

    // 极轻蓝图网格线（零干扰，凸显全屏战术导览感）
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 198, 232, 0.055)';
    ctx.lineWidth = 1;
    const gridStep = 44;
    ctx.beginPath();
    for (let gx = (m.centerX % gridStep); gx < m.cssW; gx += gridStep) {
      ctx.moveTo(gx, 0); ctx.lineTo(gx, m.cssH);
    }
    for (let gy = (m.centerY % gridStep); gy < m.cssH; gy += gridStep) {
      ctx.moveTo(0, gy); ctx.lineTo(m.cssW, gy);
    }
    ctx.stroke();
    ctx.restore();

    const p = getParcelScreenRect(m);
    const worldToScreen = (wx, wz) => [
      p.drawX + ((wx - spec.bounds.minX) / spec.w) * p.drawW,
      p.drawY + ((wz - spec.bounds.minZ) / spec.d) * p.drawH,
    ];

    // 2) 四周补齐均匀完整的一圈外围道路
    const roadRim = Math.max(11, Math.min(28, (m.isNarrow ? 12.5 : 16.5) * Math.sqrt(camZoom)));
    const outerX = p.drawX - roadRim;
    const outerY = p.drawY - roadRim;
    const outerW = p.drawW + roadRim * 2;
    const outerH = p.drawH + roadRim * 2;
    const outerR = Math.min(20, Math.max(10, 14 * Math.sqrt(camZoom)));
    const innerR = Math.min(8, Math.max(4, 5 * Math.sqrt(camZoom)));

    // 整张大地图纯平深青外环路底框
    ctx.save();
    ctx.fillStyle = '#04303e';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(outerX, outerY, outerW, outerH, outerR);
    else ctx.rect(outerX, outerY, outerW, outerH);
    ctx.fill();
    ctx.restore();

    // 内层纯净校园地块
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p.drawX, p.drawY, p.drawW, p.drawH, innerR);
    else ctx.rect(p.drawX, p.drawY, p.drawW, p.drawH);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(parcel, p.drawX, p.drawY, p.drawW, p.drawH);

    // 3) 校园内部主干道路名（严丝合缝嵌在深青主干道中线，统一白色描深灰边）
    ctx.save();
    const rdFont = Math.max(7.2, Math.min(11.5, (m.isNarrow ? 7.4 : 8.6) * Math.sqrt(camZoom)));
    ctx.font = `700 ${rdFont.toFixed(1)}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = '#363d45';
    ctx.lineWidth = 1.4;
    ctx.fillStyle = '#ffffff';
    for (const rd of spec.roadLabels) {
      const [rx, ry] = worldToScreen(rd.wx, rd.wz);
      const rdText = tr(rd.text);
      ctx.save();
      ctx.translate(rx, ry);
      if (rd.rot) ctx.rotate(rd.rot);
      ctx.strokeText(rdText, 0, 0.5);
      ctx.fillText(rdText, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();

    // 当选中特定 GTA 分类时，给底图加一层极轻冷色调罩层，让该分类点位瞬间脱颖而出
    if (activeFilter !== 'all') {
      ctx.fillStyle = 'rgba(8, 24, 36, 0.14)';
      ctx.fillRect(p.drawX, p.drawY, p.drawW, p.drawH);
    }
    ctx.restore(); // 结束地块裁切

    // 3.5) 外围整圈道路上叠加清晰的外环路名（学院路/沙河自动切换），统一白色描深灰边
    ctx.save();
    const rimFont = Math.max(7.8, Math.min(11.5, (m.isNarrow ? 8.0 : 9.4) * Math.sqrt(camZoom)));
    ctx.font = `700 ${rimFont.toFixed(1)}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = '#363d45';
    ctx.lineWidth = 1.4;
    ctx.fillStyle = '#ffffff';
    if (spec.ringNorth) {
      const northRingText = tr(spec.ringNorth);
      ctx.strokeText(northRingText, p.drawX + p.drawW * 0.5, outerY + roadRim * 0.5 + 0.5);
      ctx.fillText(northRingText, p.drawX + p.drawW * 0.5, outerY + roadRim * 0.5 + 0.5);
    }
    if (spec.ringSouth) {
      const southRingText = tr(spec.ringSouth);
      ctx.strokeText(southRingText, p.drawX + p.drawW * 0.5, p.drawY + p.drawH + roadRim * 0.5 + 0.5);
      ctx.fillText(southRingText, p.drawX + p.drawW * 0.5, p.drawY + p.drawH + roadRim * 0.5 + 0.5);
    }
    if (spec.ringWest) {
      const westRdText = tr(spec.ringWest);
      ctx.save();
      ctx.translate(outerX + roadRim * 0.5, p.drawY + p.drawH * 0.5);
      ctx.rotate(-Math.PI * 0.5);
      ctx.strokeText(westRdText, 0, 0.5);
      ctx.fillText(westRdText, 0, 0.5);
      ctx.restore();
    }
    if (spec.ringEast) {
      const eastRdText = tr(spec.ringEast);
      ctx.save();
      ctx.translate(p.drawX + p.drawW + roadRim * 0.5, p.drawY + p.drawH * 0.5);
      ctx.rotate(Math.PI * 0.5);
      ctx.strokeText(eastRdText, 0, 0.5);
      ctx.fillText(eastRdText, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();

    // 4) 在线玩家蓝点（仅查看当前所在校区时绘制）
    if (isSameCampus) {
      const remotes = gameUI.getRemotePlayers ? gameUI.getRemotePlayers() : [];
      for (const rp of remotes) {
        const [rx, ry] = worldToScreen(rp.x, rp.z);
        if (rx < -12 || rx > m.cssW + 12 || ry < -12 || ry > m.cssH + 12) continue;
        ctx.fillStyle = '#5cd8f8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx, ry, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5) 预留当前活动场馆数字标（1,2,3,4...）与主角箭标占位，确保普通文字标绝不挡住数字圆圈
    const placedBoxes = [];
    const mePos = getMapAnchorPlayerPos();
    const [meX, meY] = worldToScreen(mePos.x, mePos.z);
    if (isSameCampus) {
      placedBoxes.push({ x0: meX - 13, y0: meY - 13, x1: meX + 13, y1: meY + 13 });
    }

    renderedEventPins = [];
    for (const grp of activeEventGroups) {
      if (!grp.onMap || grp.num == null || grp.lx == null || grp.lz == null) continue;
      const [ex, ey] = worldToScreen(grp.lx, grp.lz);
      const isFoc = grp.venueId === focusedVenueId;
      const rr = isFoc ? 23 : 13;
      placedBoxes.push({ x0: ex - rr, y0: ey - rr, x1: ex + rr, y1: ey + rr });
      renderedEventPins.push({ grp, x: ex, y: ey, r: rr });
    }

    // 6) 绘制地标点位：三档字阶 + 局部轻微避让，在 1.0× 总览下尽可能完整标注全校建筑，放大后精细展开全部三级点位
    renderedPoiPins = [];
    const filterMeta = GTA_MAP_FILTERS.find((f) => f.id === activeFilter);
    const zoomFontBoost = Math.min(1.16, Math.pow(Math.max(1, camZoom), 0.18));

    const drawPoiLabel = (item, opts) => {
      const [rawX, rawY] = worldToScreen(item.lx, item.lz);
      if (rawX < p.drawX - 24 || rawX > p.drawX + p.drawW + 24 || rawY < p.drawY - 24 || rawY > p.drawY + p.drawH + 24) {
        return false;
      }
      const isHovered = hoveredPin && !hoveredPin.isEvent && hoveredPin.label === item.label;
      const dispLabel = tr(item.label);
      const tier = opts.tier || 1;
      const baseFs = m.isNarrow
        ? (tier === 1 ? 10.2 : (tier === 2 ? 9.0 : 8.4))
        : (tier === 1 ? 11.2 : (tier === 2 ? 9.8 : 9.1));
      const fontSize = Number((baseFs * zoomFontBoost).toFixed(1));
      const pinR = m.isNarrow
        ? (tier === 1 ? 3.0 : (tier === 2 ? 2.4 : 2.0))
        : (tier === 1 ? 3.4 : (tier === 2 ? 2.6 : 2.2));
      const strokeW = tier === 1 ? (m.isNarrow ? 2.3 : 2.7) : (m.isNarrow ? 2.0 : 2.3);
      ctx.font = `${tier === 1 ? 800 : 700} ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      const tw = ctx.measureText(dispLabel).width;
      const gap = tier === 1 ? 3.2 : 2.5;
      const totalW = pinR * 2 + gap + tw;
      const totalH = Math.max(fontSize + 2.8, pinR * 2 + 1.5);

      let cx = THREE.MathUtils.clamp(rawX, p.drawX + totalW * 0.5 + 6, p.drawX + p.drawW - totalW * 0.5 - 6);
      let cy = THREE.MathUtils.clamp(rawY, p.drawY + totalH * 0.5 + 6, p.drawY + p.drawH - totalH * 0.5 - 6);

      const collides = (tx, ty, pad) => {
        const bx0 = tx - totalW * 0.5 - 1.0, bx1 = tx + totalW * 0.5 + 1.0;
        const by0 = ty - totalH * 0.5 - 0.6, by1 = ty + totalH * 0.5 + 0.6;
        for (let k = 0; k < placedBoxes.length; k++) {
          const b = placedBoxes[k];
          if (bx0 < b.x1 + pad && bx1 > b.x0 - pad && by0 < b.y1 + pad && by1 > b.y0 - pad) return true;
        }
        return false;
      };

      if (collides(cx, cy, opts.padCheck)) {
        if (opts.forceShow) {
          const shifts = [[0, -22], [0, 22], [-42, 0], [42, 0], [0, -34], [0, 34], [-58, -16], [58, -16]];
          let placed = false;
          for (const [ox, oy] of shifts) {
            const tx = THREE.MathUtils.clamp(cx + ox, p.drawX + totalW * 0.5 + 6, p.drawX + p.drawW - totalW * 0.5 - 6);
            const ty = THREE.MathUtils.clamp(cy + oy, p.drawY + totalH * 0.5 + 6, p.drawY + p.drawH - totalH * 0.5 - 6);
            if (!collides(tx, ty, 0.8)) {
              cx = tx; cy = ty; placed = true; break;
            }
          }
          if (!placed) {
            cy = Math.max(p.drawY + totalH * 0.5 + 6, cy - 24);
          }
        } else if (opts.nudge) {
          // 轻微就近偏移（≤14px），确保密集宿舍与楼群建筑名尽量不漏标且仍紧贴建筑本身
          const shifts = [[0, -10], [0, 10], [-14, 0], [14, 0], [0, -15], [0, 15], [-16, -9], [16, 9]];
          let placed = false;
          for (const [ox, oy] of shifts) {
            const tx = THREE.MathUtils.clamp(cx + ox, p.drawX + totalW * 0.5 + 6, p.drawX + p.drawW - totalW * 0.5 - 6);
            const ty = THREE.MathUtils.clamp(cy + oy, p.drawY + totalH * 0.5 + 6, p.drawY + p.drawH - totalH * 0.5 - 6);
            if (!collides(tx, ty, opts.padCheck)) {
              cx = tx; cy = ty; placed = true; break;
            }
          }
          if (!placed) return false;
        } else {
          return false;
        }
      }

      placedBoxes.push({
        x0: cx - totalW * 0.5 - 1.0,
        y0: cy - totalH * 0.5 - 0.6,
        x1: cx + totalW * 0.5 + 1.0,
        y1: cy + totalH * 0.5 + 0.6,
      });

      const pinX = cx - totalW * 0.5 + pinR;
      const textX = pinX + pinR + gap;

      drawCategoryPin(ctx, pinX, cy, item.cat, pinR, isHovered, opts.accentColor);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      // 地图地标文字统一采用纯白字体 + 锐利深灰描边，在任意橙/绿/粉/浅灰/深青底图上清晰可读
      ctx.strokeStyle = isHovered ? '#232a30' : '#323a42';
      ctx.lineWidth = isHovered ? strokeW + 0.5 : strokeW;
      ctx.strokeText(dispLabel, textX, cy + 0.5);
      ctx.fillStyle = isHovered ? '#fff6c4' : (tier === 3 ? '#e8f5ff' : '#ffffff');
      ctx.fillText(dispLabel, textX, cy + 0.5);
      ctx.restore();

      renderedPoiPins.push({ ...item, tpKey: item.tpKey ?? item.teleport, x: cx, y: cy, r: Math.max(14, totalW * 0.45) });
      return true;
    };

    if (activeFilter === 'all') {
      for (const lm of spec.landmarks) {
        if (lm.tier !== 1) continue;
        drawPoiLabel(lm, { tier: 1, padCheck: 0.8, nudge: true, forceShow: false });
      }
      if (!m.isNarrow || camZoom >= 1.15) {
        for (const lm of spec.landmarks) {
          if (lm.tier !== 2) continue;
          drawPoiLabel(lm, { tier: 2, padCheck: 0.6, nudge: true, forceShow: false });
        }
      }
      if ((!m.isNarrow && camZoom >= 1.0) || (m.isNarrow && camZoom >= 1.32)) {
        const pad3 = camZoom >= 1.25 ? 0.5 : 1.4;
        for (const lm of spec.landmarks) {
          if (lm.tier !== 3) continue;
          drawPoiLabel(lm, { tier: 3, padCheck: pad3, nudge: camZoom >= 1.25, forceShow: false });
        }
      }
    } else {
      const pois = spec.pois[activeFilter] || [];
      for (const item of pois) {
        drawPoiLabel(item, {
          tier: 1,
          padCheck: 1.0,
          accentColor: filterMeta?.accent,
          forceShow: true,
        });
      }
    }

    // 7) 绘制与右侧活动卡片 100% 同步的圆圈数字标（1, 2, 3, 4...）—— 始终置于最顶层
    const nowMs = performance.now();
    // 先画未聚焦的，再画当前聚焦放大的（确保放大圆标与建筑提示气泡压在最顶层）
    let focusedDraw = null;
    for (const ep of renderedEventPins) {
      if (ep.grp.venueId === focusedVenueId) {
        focusedDraw = ep;
        continue;
      }
      const isHov = hoveredPin && hoveredPin.isEvent && hoveredPin.venueId === ep.grp.venueId;
      ep.r = drawEventNumberBadge(ctx, ep.x, ep.y, ep.grp, false, isHov, nowMs);
    }
    if (focusedDraw) {
      const isHov = hoveredPin && hoveredPin.isEvent && hoveredPin.venueId === focusedDraw.grp.venueId;
      focusedDraw.r = drawEventNumberBadge(ctx, focusedDraw.x, focusedDraw.y, focusedDraw.grp, true, isHov, nowMs);
    }

    // 8) 主角醒目珊瑚红方向箭标（仅查看当前所在校区时绘制）
    if (isSameCampus && meX >= -24 && meX <= m.cssW + 24 && meY >= -24 && meY <= m.cssH + 24) {
      ctx.fillStyle = 'rgba(255, 232, 138, 0.48)';
      ctx.beginPath();
      ctx.arc(meX, meY, 12.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(meX, meY);
      ctx.rotate(-player.facingYaw + Math.PI);
      ctx.shadowColor = 'rgba(10, 24, 36, 0.42)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.2;
      ctx.fillStyle = mePos.inInterior ? '#5cd8f8' : '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -11.4);
      ctx.lineTo(5.6, 6.0);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-5.6, 6.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.arc(0, -0.6, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9) 整张地图右上角纯平指北标（无装饰细线边，手机竖屏避让顶部活动按钮）
    const compRightGuard = m.isMobilePortrait ? (18 + (m.saR || 0)) : (m.isNarrow ? (24 + (m.saR || 0)) : ((m.evPanelW || 320) + 18));
    const compX = Math.min(m.cssW - compRightGuard, outerX + outerW - 20);
    const compY = Math.max(m.isMobilePortrait ? (m.padT + 4) : 24, outerY + 20);
    ctx.save();
    ctx.fillStyle = 'rgba(11, 28, 40, 0.82)';
    ctx.beginPath();
    ctx.arc(compX, compY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8be9ff';
    ctx.font = '800 11.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', compX, compY + 0.5);
    ctx.restore();

    // 9.5) 缩放控制坞（桌面与 4:3 横屏竖排贴合地图右缘外部；手机竖屏与 3:4 竖屏化为紧凑横排条停靠在地图右下与底部分类坞之间）
    let portraitDockTop = 0;
    let portraitDockLeft = 0;
    if (zoomDockEl) {
      const dockW = zoomDockEl.offsetWidth || (m.isMobilePortrait ? 118 : (m.isNarrow ? 38 : 42));
      const dockH = zoomDockEl.offsetHeight || (m.isMobilePortrait ? 34 : (m.isNarrow ? 94 : 104));
      if (m.isMobilePortrait) {
        const gtaTop = (gtaBarEl && gtaBarEl.offsetTop > 0) ? gtaBarEl.offsetTop : (m.cssH - 68);
        const dockLeft = Math.min(m.cssW - dockW - 10 - (m.saR || 0), Math.max(10 + (m.saL || 0), outerX + outerW - dockW));
        const dockTop = Math.min(gtaTop - dockH - 10, Math.max(m.padT, outerY + outerH + 10));
        zoomDockEl.style.left = `${Math.round(dockLeft)}px`;
        zoomDockEl.style.top = `${Math.round(dockTop)}px`;
        portraitDockTop = dockTop;
        portraitDockLeft = dockLeft;
      } else {
        const maxRightEdge = m.isNarrow ? (m.cssW - 10 - (m.saR || 0)) : (m.cssW - (m.evPanelW || 320) - 10);
        const idealLeft = outerX + outerW + 10;
        const dockLeft = (idealLeft + dockW <= maxRightEdge)
          ? Math.max(m.padL + 10, idealLeft)
          : Math.min(maxRightEdge - dockW, Math.max(m.padL + 6, outerX + outerW - dockW - 8));
        const dockTop = Math.min(m.cssH - dockH - 14, Math.max(54, m.padT + 8, outerY + outerH - dockH));
        zoomDockEl.style.left = `${Math.round(dockLeft)}px`;
        zoomDockEl.style.top = `${Math.round(dockTop)}px`;
      }
    }

    // 9.8) 手机竖屏地图左下轻提示（与右侧横排缩放条齐平，填补留白、指引直观）
    if (m.isMobilePortrait && portraitDockTop > 0 && portraitDockLeft > 150) {
      ctx.save();
      ctx.font = '400 11px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(154, 208, 232, 0.76)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tipX = Math.max(12, outerX + 2);
      const tipY = portraitDockTop + 16;
      ctx.fillText('点按任意地点传送 · 双指缩放', tipX, tipY);
      ctx.restore();
    }

    // 10) 底部轻盈悬停交互提示（纯平无装饰细线边）
    if (hoveredPin || hoveredCursor) {
      let tipText = isMobileTouchUI()
        ? '点按地图任意位置即可传送 · 双指缩放 / 拖拽平移'
        : '点击地图任意位置即可传送 · 滚轮缩放 / 拖拽平移';
      if (hoveredPin && hoveredPin.isEvent) {
        tipText = hoveredPin.venueId === focusedVenueId
          ? `再次点击直接传送至 · ${hoveredPin.label}`
          : `点击查看活动建筑 · ${hoveredPin.num}号 ${hoveredPin.label}`;
      } else if (hoveredPin) {
        tipText = `点击传送至 · ${hoveredPin.label}`;
      }
      ctx.save();
      ctx.font = '700 11.5px "Microsoft YaHei", "PingFang SC", sans-serif';
      const tw = ctx.measureText(tipText).width;
      const bw = tw + 22;
      const bh = 25;
      const bx = m.centerX - bw * 0.5;
      const by = m.cssH - bh - 12;
      ctx.fillStyle = 'rgba(10, 26, 38, 0.88)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 6);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.fillStyle = '#e8f8ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tipText, m.centerX, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }

  // ========================
  // 6. 大地图鼠标 / 触控命中、滚轮缩放与拖拽平移交互
  // ========================
  function hitTestMapCanvas(clientX, clientY) {
    const pos = screenToWorld(clientX, clientY);
    // 1) 优先命中圆圈活动数字标（1, 2, 3, 4...）
    for (let i = renderedEventPins.length - 1; i >= 0; i--) {
      const ep = renderedEventPins[i];
      const hitR = Math.max(16, ep.r + 5);
      if (Math.hypot(pos.sx - ep.x, pos.sy - ep.y) <= hitR) {
        return {
          ...pos,
          pin: {
            isEvent: true,
            venueId: ep.grp.venueId,
            num: ep.grp.num,
            label: ep.grp.venue,
            lx: ep.grp.lx,
            lz: ep.grp.lz,
            tpKey: ep.grp.tpKey,
          },
        };
      }
    }
    // 2) 次优先命中当前渲染的分类/总览地标
    let bestPoi = null, bestD = 26;
    for (const poi of renderedPoiPins) {
      const d = Math.hypot(pos.sx - poi.x, pos.sy - poi.y);
      if (d < Math.min(bestD, Math.max(18, poi.r))) {
        bestD = d;
        bestPoi = { isEvent: false, ...poi };
      }
    }
    return { ...pos, pin: bestPoi };
  }

  if (miniCanvas) {
    miniCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isMapOpen()) return;
      const factor = e.deltaY < 0 ? 1.16 : (1 / 1.16);
      const nextZoom = THREE.MathUtils.clamp(targetZoom * factor, 0.85, 2.75);
      if (Math.abs(nextZoom - targetZoom) < 0.001) return;
      const rect = miniCanvas.getBoundingClientRect();
      const m = getStageViewportMetrics();
      const mx = (e.clientX - rect.left) - m.centerX;
      const my = (e.clientY - rect.top) - m.centerY;
      const ratio = nextZoom / targetZoom;
      targetPanX = mx - (mx - targetPanX) * ratio;
      targetPanY = my - (my - targetPanY) * ratio;
      targetZoom = nextZoom;
      clampTargetCamera();
      ensureMapAnimLoop();
    }, { passive: false });

    const activePointers = new Map();
    let pinchStartDist = 0;
    let pinchBaseZoom = 1.0;
    let pinchBasePanX = 0;
    let pinchBasePanY = 0;
    let pinchMidX = 0;
    let pinchMidY = 0;
    let hadPinchGesture = false;

    miniCanvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { miniCanvas.setPointerCapture(e.pointerId); } catch {}
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        pinchStartDist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        pinchBaseZoom = targetZoom;
        pinchBasePanX = targetPanX;
        pinchBasePanY = targetPanY;
        const rect = miniCanvas.getBoundingClientRect();
        const m = getStageViewportMetrics();
        pinchMidX = (pts[0].x + pts[1].x) * 0.5 - rect.left - m.centerX;
        pinchMidY = (pts[0].y + pts[1].y) * 0.5 - rect.top - m.centerY;
        isDragging = false;
        hadPinchGesture = true;
        return;
      }
      if (activePointers.size === 1) {
        hadPinchGesture = false;
        isDragging = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragBasePanX = targetPanX;
        dragBasePanY = targetPanY;
        dragMovedDist = 0;
      }
    });

    miniCanvas.addEventListener('pointermove', (e) => {
      if (!isMapOpen()) return;
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const nextZoom = THREE.MathUtils.clamp(pinchBaseZoom * (dist / pinchStartDist), 0.85, 2.75);
        const ratio = nextZoom / pinchBaseZoom;
        const rect = miniCanvas.getBoundingClientRect();
        const m = getStageViewportMetrics();
        const curMidX = (pts[0].x + pts[1].x) * 0.5 - rect.left - m.centerX;
        const curMidY = (pts[0].y + pts[1].y) * 0.5 - rect.top - m.centerY;
        targetZoom = nextZoom;
        targetPanX = curMidX - (pinchMidX - pinchBasePanX) * ratio;
        targetPanY = curMidY - (pinchMidY - pinchBasePanY) * ratio;
        clampTargetCamera();
        camZoom = targetZoom;
        camPanX = targetPanX;
        camPanY = targetPanY;
        drawExpandedBigMap();
        return;
      }
      if (isDragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        dragMovedDist = Math.hypot(dx, dy);
        if (dragMovedDist > 3) {
          targetPanX = dragBasePanX + dx;
          targetPanY = dragBasePanY + dy;
          clampTargetCamera();
          camPanX = targetPanX;
          camPanY = targetPanY;
          drawExpandedBigMap();
        }
        return;
      }
      if (e.pointerType === 'touch') return;
      const hit = hitTestMapCanvas(e.clientX, e.clientY);
      const nextPin = hit.pin;
      const prevKey = hoveredPin ? `${hoveredPin.isEvent}:${hoveredPin.label}` : '';
      const nextKey = nextPin ? `${nextPin.isEvent}:${nextPin.label}` : '';
      const hadCur = !!hoveredCursor;
      hoveredCursor = hit.inside ? { x: hit.wx, z: hit.wz } : null;
      if (prevKey !== nextKey || hadCur !== !!hoveredCursor) {
        hoveredPin = nextPin;
        miniCanvas.style.cursor = nextPin ? 'pointer' : (hit.inside ? 'crosshair' : 'grab');
        drawExpandedBigMap();
      }
    });

    const finishPointer = (e, isCancel = false) => {
      activePointers.delete(e.pointerId);
      try { miniCanvas.releasePointerCapture(e.pointerId); } catch {}
      if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        isDragging = true;
        dragStartX = rem.x;
        dragStartY = rem.y;
        dragBasePanX = targetPanX;
        dragBasePanY = targetPanY;
        dragMovedDist = 999;
        return;
      }
      if (hadPinchGesture) {
        if (activePointers.size === 0) hadPinchGesture = false;
        isDragging = false;
        return;
      }
      if (!isDragging) return;
      isDragging = false;
      if (isCancel || dragMovedDist > 6) return;

      const hit = hitTestMapCanvas(e.clientX, e.clientY);
      if (hit.pin && hit.pin.isEvent) {
        // 首次点击数字标：放大聚焦并滚动高亮右侧对应卡片；已聚焦后再次点击：直接传送
        if (focusedVenueId === hit.pin.venueId) {
          teleportToVenueOrSpot(hit.pin.lx, hit.pin.lz, hit.pin.label, hit.pin.tpKey);
        } else {
          focusEventVenue(hit.pin.venueId, true);
        }
        return;
      }
      if (hit.pin) {
        teleportToVenueOrSpot(hit.pin.lx, hit.pin.lz, hit.pin.label, hit.pin.tpKey);
        return;
      }
      if (hit.inside) {
        teleportToVenueOrSpot(hit.wx, hit.wz, '', null);
      }
    };

    miniCanvas.addEventListener('pointerup', (e) => finishPointer(e, false));
    miniCanvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
    miniCanvas.addEventListener('pointerleave', () => {
      if (hoveredPin || hoveredCursor) {
        hoveredPin = null;
        hoveredCursor = null;
        if (isMapOpen()) drawExpandedBigMap();
      }
    });
  }

  // 顶部缩放 & 关闭按钮绑定
  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      targetZoom = THREE.MathUtils.clamp(targetZoom * 1.25, 0.85, 2.75);
      clampTargetCamera();
      ensureMapAnimLoop();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      targetZoom = THREE.MathUtils.clamp(targetZoom / 1.25, 0.85, 2.75);
      clampTargetCamera();
      ensureMapAnimLoop();
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      focusedVenueId = null;
      if (eventsListEl) eventsListEl.querySelectorAll('.ev-card.focused').forEach((el) => el.classList.remove('focused'));
      resetMapCamera(false);
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBigMap(false);
    });
  }
  if (campusSegEl) {
    campusSegEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.map-campus-btn');
      if (!btn) return;
      e.stopPropagation();
      const target = normalizeCampus(btn.dataset.campus);
      if (target !== viewCampus) {
        setMapViewCampus(target, true);
      }
    });
  }
  if (mapShaheWipCocreate) {
    mapShaheWipCocreate.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBigMap(false);
      const bugBtn = document.getElementById('btn-bug-report');
      if (bugBtn) bugBtn.click();
    });
  }

  function openBigMap() {
    if (!mapModal) return;
    trackFeature('ui_map');
    clearMovementKeys();
    const tpBeamEffect = getTpBeamEffect();
    if (!tpBeamEffect || !tpBeamEffect.isActive()) {
      preMapCamSnapshot = captureCameraViewSnapshot();
    }
    const controls = getControls();
    if (controls) controls.enabled = false;
    viewCampus = getActiveCampusId();
    ensureCampusParcelLoaded(viewCampus);
    focusedVenueId = null;
    hoveredPin = null;
    hoveredCursor = null;
    // 每次打开地图默认优先显示 DAY（当天活动）
    activeEventRange = 'day';
    userPickedRange = false;
    setEventsPanelOpen(false);
    syncCampusSwitchBarUI();
    syncEventTabsUI();
    resetMapCamera(true);
    renderGtaBar();
    updateFilterPill();
    renderEventCards();
    mapModal.classList.add('show');
    drawExpandedBigMap();
    requestAnimationFrame(() => { if (isMapOpen()) drawExpandedBigMap(); });
    fetchLiveEvents();
  }

  function closeBigMap(keepControlsLocked = false) {
    if (!mapModal) return;
    closePosterLightbox();
    closeEventDetail();
    closeSubmitModal();
    closeAdminEvents();
    stopMapAnimLoop();
    focusedVenueId = null;
    hoveredPin = null;
    hoveredCursor = null;
    setEventsPanelOpen(false);
    mapModal.classList.remove('show');
    mapWheelGuardUntil = performance.now() + 420;
    const tpBeamEffect = getTpBeamEffect();
    const controls = getControls();
    if (!keepControlsLocked && controls && (!tpBeamEffect || !tpBeamEffect.isActive())) {
      controls.enabled = true;
    }
  }

  function handleMapKeyDown(e) {
    if (
      (window.__campusXiaoxiao && typeof window.__campusXiaoxiao.isOpen === 'function' && window.__campusXiaoxiao.isOpen()) ||
      document.getElementById('post_ui')?.classList.contains('show')
    ) {
      return false;
    }
    if (e.code === 'Escape' && isEventDetailOpen()) {
      e.preventDefault();
      if (lightboxEl && lightboxEl.classList.contains('show')) {
        closePosterLightbox();
      } else {
        closeEventDetail();
      }
      return true;
    }
    if (!isMapOpen()) return false;
    if (e.code === 'Escape') {
      if (lightboxEl && lightboxEl.classList.contains('show')) {
        e.preventDefault();
        closePosterLightbox();
        return true;
      }
      if (subModalEl && subModalEl.classList.contains('show')) {
        e.preventDefault();
        closeSubmitModal();
        return true;
      }
      if (admModalEl && admModalEl.classList.contains('show')) {
        e.preventDefault();
        closeAdminEvents();
        return true;
      }
      if (eventsPanelEl && eventsPanelEl.classList.contains('open') && getStageViewportMetrics().isNarrow) {
        e.preventDefault();
        setEventsPanelOpen(false);
        return true;
      }
    }
    if ((subModalEl && subModalEl.classList.contains('show')) || (admModalEl && admModalEl.classList.contains('show')) || isEventDetailOpen()) {
      return false;
    }
    if (e.code === 'Escape' || matchesBind(e.code, 'map')) {
      e.preventDefault();
      closeBigMap(false);
      return true;
    }
    // 快捷键 0~7 切换仿 GTA 左侧分类
    const m = /^Digit([0-7])$/.exec(e.code);
    if (m) {
      const idx = Number(m[1]);
      if (GTA_MAP_FILTERS[idx]) {
        e.preventDefault();
        setActiveFilter(GTA_MAP_FILTERS[idx].id);
        return true;
      }
    }
    return false;
  }

  if (mmBox) mmBox.addEventListener('click', openBigMap);
  window.addEventListener('resize', () => {
    if (isMapOpen()) {
      clampTargetCamera();
      drawExpandedBigMap();
    }
    drawMinimapRadar();
  });

  // 初始化左侧 GTA 分类栏 & 右侧真实活动卡片，并异步拉取后端实时活动
  renderGtaBar();
  renderEventCards();
  fetchLiveEvents();
  onLangChange(() => {
    syncCampusSwitchBarUI();
    renderGtaBar();
    renderEventCards();
    drawMinimapRadar();
    if (isMapOpen()) drawExpandedBigMap();
  });

  function setActiveCampus(cid) {
    const next = normalizeCampus(cid);
    ensureCampusParcelLoaded(next);
    viewCampus = next;
    syncCampusSwitchBarUI();
    renderGtaBar();
    updateFilterPill();
    renderEventCards();
    drawMinimapRadar();
    if (isMapOpen()) drawExpandedBigMap();
  }

  return {
    isMapOpen,
    openBigMap,
    closeBigMap,
    isEventDetailOpen,
    openEventDetailById,
    closeEventDetail,
    drawMinimapRadar,
    drawExpandedBigMap,
    isWheelGuarded,
    handleMapKeyDown,
    setActiveFilter,
    setMapViewCampus,
    setActiveCampus,
    setEventRange: (r) => setEventRange(r, true),
    focusEventVenue,
    openSubmitModal,
    openAdminEvents,
    refreshEvents: fetchLiveEvents,
  };
}
