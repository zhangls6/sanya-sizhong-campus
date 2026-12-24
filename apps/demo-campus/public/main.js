/**
 * Campus Open Suite — Full-UI Open-Source Showcase Host (`apps/demo-campus/public/main.js`)
 *
 * Mounts the REAL FF-Flat full UI and connects all modular packages seamlessly:
 *   @campus-suite/contracts          (CampusWorldBridge + ActivityFeedClient)
 *   @campus-suite/art-engine         (PixelShading #768 Glass + PixelPass + GhibliSky + Perf + Occlusion)
 *   @campus-suite/world-kits         (Foliage uniforms + Starter Kits)
 *   @campus-suite/avatar-studio      (PlayerController + 128x128 Q-version avatar + community drop-in outfits)
 *   @campus-suite/map-system         (Pluggable CampusSwitcher + Real Minimap & Full-Screen GTA Map UI)
 *   @campus-suite/activities-system  (3D ActivityPinLayer + Real DAY/WEEK/MONTH Event Drawer)
 *   @campus-suite/community-system   (Real HUD Dock, Profile/3D Wardrobe, Friends, Virtual Community, Chat, Settings, i18n)
 */
import * as THREE from '/vendor/three/build/three.module.js';
import { OrbitControls } from '/vendor/three/examples/jsm/controls/OrbitControls.js';
import { createCampusWorldBridge, createActivityFeedClient } from '/packages/contracts/src/index.js';
import {
  applyCampusPixelShading,
  setPixelShadingMix,
  PIXEL_SHADING_UNIFORMS,
  createCampusGlassEnvBaker,
} from '/packages/art-engine/src/pixel-shading.js';
import { CampusPixelPass } from '/packages/art-engine/src/pixel-pass.js';
import { CampusGhibliSky } from '/packages/art-engine/src/campus-ghibli-sky.js';
import { batchAndFreezeStaticCampus, dedupeCampusMaterials } from '/packages/art-engine/src/campus-perf.js';
import { initCampusBuildingOcclusion } from '/packages/art-engine/src/campus-occlusion.js';
import { syncCampus3to2Uniforms } from '/packages/art-engine/src/campus-uniforms.js';
import { createPowerGovernor } from '/packages/art-engine/src/campus-power-governor.js';
import { PlayerController } from '/packages/avatar-studio/src/character.js';
import { discoverCommunityOutfits, listAllOutfits } from '/packages/avatar-studio/src/outfit-registry.js';
import { discoverCampusMaps } from '/packages/map-system/src/map-registry.js';
import { createCampusSwitcher } from '/packages/map-system/src/campus-switcher.js';
import { OVERVIEW_LANDMARKS, REAL_CAMPUS_EVENTS_FALLBACK, STARTER_TELEPORTS } from '/packages/map-system/src/map-schema.js';
import { initCampusMapSystem } from '/packages/map-system/src/campus-map-ui.js';
import { createActivityPinLayer } from '/packages/activities-system/src/activity-pin-layer.js';
import { initCampusGameUI } from '/packages/community-system/client/campus-online-ui.js';
import { installDomObserver, applyDomTranslations } from '/packages/community-system/client/i18n.js';
import { isMobileTouchUI } from '/packages/art-engine/src/campus-keybinds.js';
import { initTouchLayoutSystem } from '/packages/art-engine/src/campus-touch-layout.js';

const TIME_PRESETS = {
  day: {
    bg: 0xe6ece9, fogNear: 340, fogFar: 1100,
    sunColor: 0xfff5e0, sunInt: 2.15, sunPos: [95, 138, 72],
    hemiSky: 0xf4f8ff, hemiGnd: 0x7c7668, hemiInt: 0.96, exp: 1.04,
  },
  sunset: {
    bg: 0xe8ba9e, fogNear: 340, fogFar: 1100,
    sunColor: 0xff9b48, sunInt: 2.22, sunPos: [-135, 52, 74],
    hemiSky: 0xffc8a0, hemiGnd: 0x6e567a, hemiInt: 0.92, exp: 1.00,
  },
  night: {
    bg: 0x162238, fogNear: 260, fogFar: 920,
    sunColor: 0x8eb4e8, sunInt: 0.72, sunPos: [-85, 110, -70],
    hemiSky: 0x4b6896, hemiGnd: 0x1d2638, hemiInt: 0.62, exp: 0.96,
  },
};

const ART_STYLE_LIST = [
  { id: 'watercolor', label: '水彩像素（推荐）' },
  { id: 'pixel', label: '纯像素线条' },
  { id: 'flat', label: '原色扁平' },
];
const PROJECTION_LIST = [
  { id: 'persp', label: '普通透视' },
  { id: 'ortho', label: '平行透视' },
];
const VIEW_MODE_LIST = [
  { id: '3d', label: '3D 自由视角' },
  { id: '25d', label: '2.5D 俯角' },
];

async function boot() {
  window.__CUSTOM_PAGE_TITLE__ = '三亚市第四中学 · 3D 水彩像素校园漫游';
  installDomObserver();
  applyDomTranslations();

  const params = new URLSearchParams(location.search);
  const initialMap = (params.get('campus') || params.get('map') || 'sanya-sizhong').toLowerCase();

  const viewport = document.getElementById('viewport') || document.body;
  const touchCameraControls = isMobileTouchUI();
  const powerGovernor = createPowerGovernor({ isTouchDevice: touchCameraControls });
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let shadowDirty = true;
  let lastVehicle = null;
  renderer.domElement.addEventListener('webglcontextrestored', () => { shadowDirty = true; });
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(TIME_PRESETS.day.bg);
  scene.fog = new THREE.Fog(TIME_PRESETS.day.bg, 340, 1100);

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const perspCamera = new THREE.PerspectiveCamera(50, aspect, 0.25, 1800);
  const orthoHalfH = 42;
  const orthoCamera = new THREE.OrthographicCamera(-orthoHalfH * aspect, orthoHalfH * aspect, orthoHalfH, -orthoHalfH, 0.25, 1800);
  let activeCamera = perspCamera;
  let currentProjection = 'persp';
  let currentViewMode = '3d';
  let currentArtStyle = 'watercolor';
  let currentQuality = 'high';
  let powerSaveMode = false;
  let clickMoveEnabled = false;
  let snowEnabled = false;
  let orthoZoom = 0.85;
  let activeTime = 'day';
  let activeWorld = null;
  let activeCampusId = initialMap;

  const controls = new OrbitControls(perspCamera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = touchCameraControls ? 0.16 : 0.08;
  controls.rotateSpeed = touchCameraControls ? -0.55 : 1.0;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 3.0;
  controls.maxDistance = 420;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  renderer.domElement.style.touchAction = 'none';

  // 进楼时保留水平朝向，缩短跟随距离；出楼后恢复玩家原来的缩放。
  const outdoorMaxDistance = controls.maxDistance;
  const outdoorMaxPolar = controls.maxPolarAngle;
  const outdoorNear = perspCamera.near;
  let outdoorDistance = null;
  function leaveIndoorView(restoreZoom = true) {
    if (outdoorDistance === null) return;
    controls.maxDistance = outdoorMaxDistance;
    controls.maxPolarAngle = outdoorMaxPolar;
    if (restoreZoom) {
      perspCamera.position.sub(controls.target).setLength(outdoorDistance).add(controls.target);
    }
    outdoorDistance = null;
    perspCamera.near = outdoorNear;
    perspCamera.updateProjectionMatrix();
  }
  function updateFollowCamera() {
    const indoors = activeCamera === perspCamera && activeWorld?.isIndoors?.(player.position);
    if (indoors && outdoorDistance === null) {
      outdoorDistance = perspCamera.position.distanceTo(controls.target);
      controls.maxDistance = 5.2;
      controls.maxPolarAngle = Math.PI * 0.42;
    } else if (!indoors) {
      leaveIndoorView();
    }
    controls.update();
    if (indoors) {
      // 剖去相机和人物之间的前景墙体，避免逐帧射线遍历楼板与台阶实例。
      const distance = perspCamera.position.distanceTo(controls.target);
      const slope = (perspCamera.position.y - controls.target.y) / distance;
      // 近裁面不能越过画面底边的地面，否则会在脚下看到下一层。
      const bottomSlope = slope + Math.sqrt(Math.max(0, 1 - slope * slope)) * Math.tan(perspCamera.fov * Math.PI / 360);
      const groundDepth = (perspCamera.position.y - player.position.y) / bottomSlope;
      const near = Math.max(outdoorNear, Math.min(distance - 1.05, groundDepth - 0.06));
      if (Math.abs(perspCamera.near - near) > 0.001) {
        perspCamera.near = near;
        perspCamera.updateProjectionMatrix();
      }
    }
    activeCamera.updateMatrixWorld();
  }

  // 触屏设备检测与自定义触控布局初始化（隐藏底栏 PC 键位提示，显示手机摇杆）
  const syncTouchUiClass = () => {
    const touchOn = isMobileTouchUI();
    document.body.classList.toggle('is-touch-ui', touchOn);
    document.body.classList.toggle('has-pc-bar', !touchOn);
  };
  syncTouchUiClass();
  initTouchLayoutSystem();
  window.addEventListener('resize', syncTouchUiClass);

  const hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0x7c7668, 0.96);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.15);
  sunLight.position.set(95, 138, 72);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -110;
  sunLight.shadow.camera.right = 110;
  sunLight.shadow.camera.top = 110;
  sunLight.shadow.camera.bottom = -110;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 420;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const ghibliSky = new CampusGhibliSky(scene);
  const pixelPass = new CampusPixelPass(1, scene, activeCamera);
  const glassEnvBaker = createCampusGlassEnvBaker(renderer, scene, { size: 128, near: 1.5, far: 900 });
  let buildingOcclusion = null;

  let appliedSettings = '';
  function applyRenderSettings() {
    const quality = powerSaveMode ? 'normal' : currentQuality;
    const dpr = powerGovernor.computeOptimalDpr(window.innerWidth, quality, powerSaveMode);
    const settingsKey = [window.innerWidth, window.innerHeight, dpr, quality, powerSaveMode].join(':');
    if (appliedSettings === settingsKey) return;
    appliedSettings = settingsKey;
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (pixelPass.qualityTier !== quality) pixelPass.setQualityTier(quality);
    pixelPass.setPowerSave(powerSaveMode);
    pixelPass.setSize(window.innerWidth, window.innerHeight, dpr);

    const shadowSize = powerSaveMode
      ? (touchCameraControls ? 512 : 768)
      : (quality === 'ultra' ? 2048 : quality === 'normal' ? (touchCameraControls ? 768 : 1024) : (touchCameraControls ? 1024 : 2048));
    if (sunLight.shadow.mapSize.x !== shadowSize || sunLight.shadow.mapSize.y !== shadowSize) {
      sunLight.shadow.map?.dispose?.();
      sunLight.shadow.map = null;
      sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      sunLight.shadow.needsUpdate = true;
      shadowDirty = true;
    }
    powerGovernor.markActivity();
    powerGovernor.resetFrameClock();
  }
  applyRenderSettings();

  const getGlassEnvBakeConfig = () => {
    const b = activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -65, maxZ: 82 };
    return {
      key: `${activeCampusId}|${activeTime}|0|spring`,
      timePreset: activeTime,
      center: [(b.minX + b.maxX) * 0.5, 14, (b.minZ + b.maxZ) * 0.5],
      halfExtents: [Math.max(80, (b.maxX - b.minX) * 0.65), 60, Math.max(80, (b.maxZ - b.minZ) * 0.65)],
    };
  };

  // Auto-discover drop-in maps & community outfits before mounting
  await Promise.all([
    discoverCampusMaps('/api/maps'),
    discoverCommunityOutfits('/api/outfits'),
  ]);

  let player = null;
  let campusMap = null;
  let gameUI = null;
  const switcher = createCampusSwitcher({
    scene,
    onAfterSwitch: ({ id, world }) => {
      leaveIndoorView(false);
      activeCampusId = id;
      activeWorld = world;
      shadowDirty = true;
      if (world.bounds) {
        pixelPass.campusOutlineRect.set(world.bounds.minX - 25, world.bounds.maxX + 25, world.bounds.minZ - 25, world.bounds.maxZ + 25);
      }
      applyCampusPixelShading(world.root);
      setPixelShadingMix(currentArtStyle !== 'flat', currentArtStyle === 'watercolor');
      dedupeCampusMaterials([world.root]);
      batchAndFreezeStaticCampus({ campusRoot: world.root, extraStaticRoots: [] });
      if (buildingOcclusion?.dispose) buildingOcclusion.dispose();
      buildingOcclusion = initCampusBuildingOcclusion(scene, { campusRoot: world.root });
      if (player) {
        player.bounds = world.bounds || player.bounds;
        player.rebuildColliderGrid?.(world.colliders || []);
        const sp = world.defaultSpawn || { x: 0, y: 0.16, z: 36, yaw: Math.PI };
        player.teleport(sp.x, sp.z, sp.yaw ?? Math.PI);
        player.position.y = getUnifiedGroundY(sp.x, sp.z);
        const off = Array.isArray(sp.camOff) && sp.camOff.length === 3 ? sp.camOff : [-34, 24, 42];
        controls.target.set(sp.x, player.position.y + 0.98, sp.z);
        activeCamera.position.set(sp.x + off[0], player.position.y + off[1], sp.z + off[2]);
        controls.update();
      }
      if (gameUI?.setActiveCampus) gameUI.setActiveCampus(id);
      glassEnvBaker.requestBake(180);
    },
  });
  await switcher.switchTo(initialMap);

  const getUnifiedGroundY = (wx, wz, refY) => (
    typeof activeWorld?.getGroundY === 'function' ? activeWorld.getGroundY(wx, wz, refY) : 0.16
  );

  // Full playable 128x128 Q-version avatar controller (WASD, Shift sprint, actions, outfit studio)
  const sp0 = activeWorld?.defaultSpawn || { x: 0, y: 0.16, z: 36, yaw: Math.PI };
  player = new PlayerController(scene, activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -65, maxZ: 82 }, activeWorld?.colliders || [], {
    getGroundY: getUnifiedGroundY,
    isBlocked: (x, z, radius, y) => activeWorld?.isBlocked?.(x, z, radius, y) ?? false,
  });
  player.teleport(sp0.x, sp0.z, sp0.yaw ?? Math.PI);
  player.position.y = getUnifiedGroundY(sp0.x, sp0.z);

  const keys = new Set();
  const joyBaseEl = document.getElementById('joy-base');
  const joyKnobEl = document.getElementById('joy-knob');
  const mobileJumpBtn = document.getElementById('btn-m-interact');
  let activeJoyTouchId = null;
  let activeJoyMouse = false;

  const resetTouchJoy = () => {
    activeJoyTouchId = null;
    activeJoyMouse = false;
    player?.setTouchJoy?.(0, 0, 0, false, false);
    if (joyBaseEl) {
      joyBaseEl.classList.remove('active', 'running');
    }
    if (joyKnobEl) {
      joyKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  };

  const updateTouchJoyFromClient = (clientX, clientY) => {
    if (!joyBaseEl) return;
    const rect = joyBaseEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = Math.max(24, rect.width * 0.42);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const mag = Math.min(1, dist / maxR);
    const nx = dist > 1e-3 ? dx / dist : 0;
    const ny = dist > 1e-3 ? dy / dist : 0;
    const kx = nx * clamped;
    const ky = ny * clamped;
    const active = mag > 0.10;
    const running = mag >= 0.80;
    if (joyKnobEl) {
      joyKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0px)`;
    }
    joyBaseEl.classList.add('active');
    joyBaseEl.classList.toggle('running', running);
    if (active) player?.clearMoveGoal?.();
    player?.setTouchJoy?.(nx, ny, active ? mag : 0, running, active);
  };

  // 移动端左下角虚拟摇杆（多点触控安全：左手拖摇杆与右手单指转视角完全并行互不抢事件！）
  if (joyBaseEl) {
    joyBaseEl.addEventListener('touchstart', (e) => {
      if (activeJoyTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      activeJoyTouchId = t.identifier;
      updateTouchJoyFromClient(t.clientX, t.clientY);
    }, { passive: false });
    window.addEventListener('touchmove', (e) => {
      if (activeJoyTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === activeJoyTouchId) {
          e.preventDefault();
          updateTouchJoyFromClient(t.clientX, t.clientY);
          break;
        }
      }
    }, { passive: false });
    const endJoyTouch = (e) => {
      if (activeJoyTouchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === activeJoyTouchId) {
          resetTouchJoy();
          break;
        }
      }
    };
    window.addEventListener('touchend', endJoyTouch, { passive: true });
    window.addEventListener('touchcancel', endJoyTouch, { passive: true });

    // 兼容桌面调试/触控笔/鼠标直接拖拽摇杆
    joyBaseEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      activeJoyMouse = true;
      try { joyBaseEl.setPointerCapture(e.pointerId); } catch {}
      updateTouchJoyFromClient(e.clientX, e.clientY);
    });
    joyBaseEl.addEventListener('pointermove', (e) => {
      if (!activeJoyMouse || e.pointerType === 'touch') return;
      e.preventDefault();
      updateTouchJoyFromClient(e.clientX, e.clientY);
    });
    joyBaseEl.addEventListener('pointerup', (e) => {
      if (activeJoyMouse && e.pointerType !== 'touch') resetTouchJoy();
    });
    joyBaseEl.addEventListener('pointercancel', (e) => {
      if (activeJoyMouse && e.pointerType !== 'touch') resetTouchJoy();
    });
  }

  const triggerPlayerJump = () => {
    if (!player) return;
    if (player.jump?.()) return;
    // 未开启轻功弹跳 BUFF 时也允许普通轻快起跳（不锁死跳跃键）
    if (!player.flyActive && !player.vehicle && !player._airborne && Math.abs(player.velY || 0) < 0.35) {
      player.velY = 6.8;
      player._airborne = true;
      player._airTime = 0;
      player._jumpCount = 1;
      player._fallPeakY = player.position.y;
    }
  };

  // 右下角移动端跳跃键（普通轻跳 / 开启轻功后支持二段翻滚高跳）
  if (mobileJumpBtn) {
    const triggerJump = (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerPlayerJump();
    };
    mobileJumpBtn.addEventListener('touchstart', triggerJump, { passive: false });
    mobileJumpBtn.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') triggerJump(e);
    });
  }

  // 轻点地面自动走过去（手机触屏默认支持，短按不拖动时触发；摇杆或键盘随时打断）
  const groundRaycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.18);
  const tapHitPt = new THREE.Vector3();
  let tapStart = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button > 0) return;
    tapStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!tapStart || !e.isPrimary) return;
    const dist = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
    const dtTap = performance.now() - tapStart.t;
    tapStart = null;
    if (dist > 10 || dtTap > 320) return;
    if (!clickMoveEnabled && !isMobileTouchUI()) return;
    if (campusMap?.isMapOpen?.() || gameUI?.isUIOpen?.()) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    groundRaycaster.setFromCamera({ x: ndcX, y: ndcY }, activeCamera);
    groundPlane.constant = -getUnifiedGroundY(player.position.x, player.position.z, player.position.y);
    if (groundRaycaster.ray.intersectPlane(groundPlane, tapHitPt)) {
      const b = activeWorld?.bounds || { minX: -95, maxX: 95, minZ: -66, maxZ: 66 };
      const tx = THREE.MathUtils.clamp(tapHitPt.x, b.minX + 1.5, b.maxX - 1.5);
      const tz = THREE.MathUtils.clamp(tapHitPt.z, b.minZ + 1.5, b.maxZ - 1.5);
      player?.setMoveGoal?.(tx, tz, false);
    }
  });

  const clearMovementKeys = () => {
    keys.clear();
    resetTouchJoy();
    player?.clearMoveGoal?.();
  };
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    keys.add(e.code);
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code.startsWith('Arrow')) {
      player?.clearMoveGoal?.();
    }
    if (e.code === 'Space') {
      e.preventDefault();
      triggerPlayerJump();
    }
    if (e.code === 'KeyM' && campusMap) {
      e.preventDefault();
      if (campusMap.isMapOpen()) campusMap.closeBigMap(false);
      else campusMap.openBigMap();
    }
    if (e.code === 'KeyV') {
      setViewMode(currentViewMode === '3d' ? '25d' : '3d');
    }
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  window.addEventListener('blur', clearMovementKeys);

  const getCurrentZoneName = (wx, wz) => {
    const tps = activeWorld?.teleports ? Object.values(activeWorld.teleports) : null;
    const list = (tps && tps.length) ? tps : OVERVIEW_LANDMARKS;
    let best = '中心主广场';
    let bestD = Infinity;
    for (const lm of list) {
      const d = Math.hypot(wx - lm.x, wz - lm.z);
      if (d < bestD) { bestD = d; best = lm.name; }
    }
    return best;
  };

  function setTime(presetKey) {
    const k = TIME_PRESETS[presetKey] ? presetKey : 'day';
    activeTime = k;
    const p = TIME_PRESETS[k];
    scene.background.setHex(p.bg);
    scene.fog.color.setHex(p.bg);
    scene.fog.near = p.fogNear;
    scene.fog.far = p.fogFar;
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunInt;
    sunLight.position.set(...p.sunPos);
    shadowDirty = true;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGnd);
    hemiLight.intensity = p.hemiInt;
    renderer.toneMappingExposure = p.exp;
    if (PIXEL_SHADING_UNIFORMS?.uTimePreset) {
      PIXEL_SHADING_UNIFORMS.uTimePreset.value = k === 'night' ? 2 : (k === 'sunset' ? 1 : 0);
    }
    if (PIXEL_SHADING_UNIFORMS?.uSunDir) {
      PIXEL_SHADING_UNIFORMS.uSunDir.value.set(...p.sunPos).normalize();
    }
    ghibliSky.setTimePreset?.(k);
    syncCampus3to2Uniforms?.(k);
    if (k !== 'night') glassEnvBaker.requestBake(60);
  }

  function setProjection(mode, zoom = orthoZoom) {
    leaveIndoorView();
    currentProjection = mode === 'ortho' ? 'ortho' : 'persp';
    orthoZoom = zoom;
    const prevPos = activeCamera.position.clone();
    activeCamera = currentProjection === 'ortho' ? orthoCamera : perspCamera;
    activeCamera.position.copy(prevPos);
    if (activeCamera.isOrthographicCamera) {
      activeCamera.zoom = orthoZoom;
      activeCamera.updateProjectionMatrix();
    }
    controls.object = activeCamera;
    pixelPass.camera = activeCamera;
    controls.update();
  }

  function setViewMode(mode) {
    currentViewMode = mode === '25d' ? '25d' : '3d';
    const p = player.position;
    if (currentViewMode === '25d') {
      activeCamera.position.set(p.x - 36, p.y + 38, p.z + 42);
    } else {
      activeCamera.position.set(p.x - 32, p.y + 24, p.z + 40);
    }
    controls.target.set(p.x, p.y + 0.98, p.z);
    controls.update();
  }

  function setArtStyle(style) {
    currentArtStyle = style || 'watercolor';
    setPixelShadingMix(currentArtStyle !== 'flat', currentArtStyle === 'watercolor');
  }

  // Zero-coupling @campus-suite/contracts bridge
  const bridge = createCampusWorldBridge({
    getActiveCampus: () => ({ id: activeCampusId, name: activeCampusId, bounds: activeWorld?.bounds }),
    switchCampus: async (id) => {
      const res = await switcher.switchTo(id);
      syncMapSegButtons();
      return res;
    },
    teleportTo: ({ x = 0, y = 0.2, z = 0, yaw = player.facingYaw, camOff = [-34, 26, 44] } = {}) => {
      leaveIndoorView(false);
      const gy = getUnifiedGroundY(x, z, y);
      player.teleport(x, z, yaw);
      player.position.y = gy;
      controls.target.set(x, gy + 0.98, z);
      activeCamera.position.set(x + camOff[0], gy + camOff[1], z + camOff[2]);
      controls.update();
    },
    listPOIs: () => activeWorld?.mapSpec?.landmarks || OVERVIEW_LANDMARKS,
    getPlayerState: () => ({
      x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.facingYaw,
    }),
  });
  window.__campusBridge = bridge;

  // Populate dynamic drop-in map selector inside real #map topbar
  function syncMapSegButtons() {
    const seg = document.getElementById('map-campus-seg');
    if (!seg) return;
    const maps = switcher.listMaps();
    seg.innerHTML = maps.map((m) => `
      <button type="button" class="map-campus-btn ${m.id === activeCampusId ? 'active' : ''}" data-campus="${m.id}" role="tab" aria-selected="${m.id === activeCampusId}">
        ${m.name}${m.source === 'dropin' ? ' ★' : ''}
      </button>`).join('');
    seg.querySelectorAll('button[data-campus]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.campus;
        if (!targetId || targetId === activeCampusId) return;
        await bridge.switchCampus(targetId);
      });
    });
  }
  syncMapSegButtons();

  // Mount REAL FF-Flat Full UI (HUD dock, Profile/3D Wardrobe, Friends, Virtual Community, Settings, Chat, Actions)
  gameUI = initCampusGameUI({
    scene,
    player,
    getCamera: () => activeCamera,
    getGroundY: getUnifiedGroundY,
    getArtStyle: () => currentArtStyle,
    setArtStyle,
    getProjection: () => currentProjection,
    setProjection,
    projectionList: PROJECTION_LIST,
    getViewMode: () => currentViewMode,
    setViewMode,
    viewModeList: VIEW_MODE_LIST,
    getTimePreset: () => activeTime,
    setTimePreset: setTime,
    getQuality: () => currentQuality,
    setQuality: (q) => {
      currentQuality = (q === 'normal' || q === 'ultra') ? q : 'high';
      applyRenderSettings();
    },
    getPowerSave: () => powerSaveMode,
    setPowerSave: (v) => {
      powerSaveMode = !!v;
      applyRenderSettings();
    },
    getClickMove: () => clickMoveEnabled,
    setClickMove: (v) => { clickMoveEnabled = !!v; },
    getSnowEnabled: () => snowEnabled,
    setSnowEnabled: (v) => { snowEnabled = !!v; },
    getFollowPlayer: () => true,
    setFollowPlayer: () => {},
    artStyleList: ART_STYLE_LIST,
    clearMovementKeys,
    capturePlayerState: () => ({
      x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.facingYaw,
      projection: currentProjection, viewMode: currentViewMode,
    }),
    restorePlayerState: (st) => {
      if (!st) return false;
      if (st.projection) setProjection(st.projection, st.orthoZoom || orthoZoom);
      if (Number.isFinite(st.x) && Number.isFinite(st.z)) {
        const oldPosition = player.position.clone();
        player.teleport(st.x, st.z, Number.isFinite(st.yaw) ? st.yaw : player.facingYaw);
        player.position.y = getUnifiedGroundY(st.x, st.z, st.y);
        const offset = player.position.clone().sub(oldPosition);
        controls.target.add(offset);
        activeCamera.position.add(offset);
        return true;
      }
      return false;
    },
    isTeleporting: () => false,
    getZoneName: getCurrentZoneName,
    getActiveCampus: () => activeCampusId,
    switchCampus: (cid) => bridge.switchCampus(cid),
    teleportToCoords: (wx, wz) => {
      if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
      if (campusMap?.isMapOpen?.()) campusMap.closeBigMap(false);
      bridge.teleportTo({ x: wx, y: 0.2, z: wz });
      return true;
    },
  });

  // Mount REAL Minimap & Full-Screen GTA Campus Map + DAY/WEEK/MONTH Events UI
  // 演示端没有传送动画：地标使用预设视角，点选空地则沿用打开地图前的视角。
  const mapTeleport = {
    isActive: () => false,
    trigger({ x, z, yaw, camOff, savedView }) {
      if (!camOff && savedView) {
        const delta = savedView.pos.clone().sub(savedView.target);
        camOff = [delta.x, delta.y + 0.98, delta.z];
      }
      controls.enabled = true;
      bridge.teleportTo({ x, z, yaw, camOff });
    },
  };
  campusMap = initCampusMapSystem({
    campus: activeWorld,
    getCampus: () => activeWorld,
    player,
    gameUI,
    CAMPUS_TELEPORTS: activeWorld?.teleports || STARTER_TELEPORTS,
    getUnifiedGroundY,
    getCurrentZoneName,
    clearMovementKeys,
    captureCameraViewSnapshot: () => ({ pos: activeCamera.position.clone(), target: controls.target.clone() }),
    getControls: () => controls,
    getTpBeamEffect: () => mapTeleport,
    getActiveCampus: () => activeCampusId,
    onSwitchCampus: (cid) => bridge.switchCampus(cid),
  });

  document.getElementById('campus-pc-btn-map')?.addEventListener('click', () => {
    if (campusMap?.isMapOpen?.()) campusMap.closeBigMap(false);
    else campusMap?.openBigMap?.();
  });

  // Mount @campus-suite/activities-system 3D ActivityPinLayer through bridge
  const pinLayer = createActivityPinLayer({ scene, bridge, elevationY: 16 });
  const feedClient = createActivityFeedClient({ baseUrl: '/api/events', fallbackEvents: REAL_CAMPUS_EVENTS_FALLBACK });
  const events = await feedClient.listEvents({ campusId: activeCampusId });
  pinLayer.syncEvents(events);

  setTime('day');
  const initSp = activeWorld?.defaultSpawn || { x: 0, y: 0.2, z: 24, yaw: Math.PI, camOff: [-58, 42, 68] };
  const initOff = Array.isArray(initSp.camOff) && initSp.camOff.length === 3 ? initSp.camOff : [-58, 42, 68];
  bridge.teleportTo({ x: initSp.x, y: initSp.y ?? 0.2, z: initSp.z, camOff: initOff });
  if (Number.isFinite(initSp.yaw)) {
    player.teleport(initSp.x, initSp.z, initSp.yaw);
    player.position.y = getUnifiedGroundY(initSp.x, initSp.z);
  }
  gameUI?.setActiveCampus?.(activeCampusId);

  // Expose standard hooks for Workflow v3.3 gates & visual verification
  window.__campusMap = campusMap;
  window.__gameUI = gameUI;
  window.__campusPersist = {
    restore(st = {}) {
      leaveIndoorView(false);
      if (st.projection) setProjection(st.projection, st.orthoZoom || 0.85);
      const x = Number.isFinite(st.x) ? st.x : 0;
      const y = Number.isFinite(st.y) ? st.y : 0.2;
      const z = Number.isFinite(st.z) ? st.z : 0;
      const off = Array.isArray(st.camOff) && st.camOff.length === 3 ? st.camOff : [-45, 36, 55];
      player.teleport(x, z, Number.isFinite(st.yaw) ? st.yaw : player.facingYaw);
      player.position.y = getUnifiedGroundY(x, z, y);
      controls.target.set(x, y + 0.98, z);
      activeCamera.position.set(x + off[0], y + off[1], z + off[2]);
      activeCamera.lookAt(controls.target);
      controls.update();
    },
  };
  window.__pixelDebug = {
    scene,
    renderer,
    camera: activeCamera,
    controls,
    player,
    world: activeWorld,
    pixelPass,
    powerGovernor,
    ghibliSky,
    bridge,
    campusMap,
    gameUI,
    outfits: () => listAllOutfits(),
    setTime,
    setProjection,
    getCampus: () => activeCampusId,
  };

  window.addEventListener('resize', () => {
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    perspCamera.aspect = a;
    perspCamera.updateProjectionMatrix();
    orthoCamera.left = -orthoHalfH * a;
    orthoCamera.right = orthoHalfH * a;
    orthoCamera.updateProjectionMatrix();
    applyRenderSettings();
  });

  if (typeof window.__campusNotifyBootReady === 'function') window.__campusNotifyBootReady();

  let frameNo = 0;
  let lastT = performance.now();
  const sunDir = new THREE.Vector3();
  const emptyKeys = new Set();

  function animate(now) {
    requestAnimationFrame(animate);
    const budget = powerGovernor.evaluateFrameBudget({
      nowMs: now,
      frameNo,
      powerSaveMode,
      userMovingOrBusy: keys.size > 0 || player.touchJoy?.active || player.isMoving
        || !!player.moveGoal || player.jumpY > 0 || Math.abs(player.velY) > 0.01,
    });
    if (budget.skip) return;
    // 每四帧刷新一次的小地图等任务只计入实际绘制的帧。
    frameNo++;
    const dt = Math.min(budget.maxDtClamp, Math.max(0.001, (now - lastT) * 0.001));
    lastT = now;

    // 接入完整 PlayerController（含平滑步态动画、碰撞滑墙、跳跃、动作姿态与移动端摇杆）并同步跟随相机
    const px0 = player.position.x, py0 = player.position.y, pz0 = player.position.z;
    const uiBlocking = !!(campusMap?.isMapOpen?.() || gameUI?.isUIOpen?.());
    if (uiBlocking && player.touchJoy?.active) resetTouchJoy();
    player.update(dt, uiBlocking ? emptyKeys : keys, activeCamera);
    const dx = player.position.x - px0;
    const dy = player.position.y - py0;
    const dz = player.position.z - pz0;
    if (Math.abs(dx) > 1e-5 || Math.abs(dy) > 1e-5 || Math.abs(dz) > 1e-5) {
      controls.target.x += dx; controls.target.y += dy; controls.target.z += dz;
      activeCamera.position.x += dx; activeCamera.position.y += dy; activeCamera.position.z += dz;
    }

    updateFollowCamera();
    gameUI?.update?.(dt);
    sunDir.copy(sunLight.position).normalize();
    ghibliSky.update(activeCamera, now * 0.001, { sunDir, fogColor: scene.fog.color });
    pinLayer.update(now * 0.001);
    if (activeWorld?.update?.(dt, now * 0.001, player.position) === true) shadowDirty = true;
    if (frameNo % 4 === 1) campusMap?.drawMinimapRadar?.();
    if (campusMap?.isMapOpen?.()) campusMap?.drawExpandedBigMap?.();
    if (frameNo >= 2) glassEnvBaker.consumePending(getGlassEnvBakeConfig);
    if (buildingOcclusion && !window.__disableBuildingOcclusion) {
      if (buildingOcclusion.update(player.position, activeCamera, false)) shadowDirty = true;
    }
    // 仅对明确支持静态阴影的地图复用贴图。人物有独立平面影子，车辆行驶时恢复实时投影。
    const vehicle = player.vehicle || null;
    renderer.shadowMap.autoUpdate = !budget.isIdle && !budget.isUnfocused
      && (!activeWorld?.cacheStaticShadows || !!vehicle);
    if (shadowDirty || lastVehicle !== vehicle) renderer.shadowMap.needsUpdate = true;
    shadowDirty = false;
    lastVehicle = vehicle;
    pixelPass.render(renderer, activeCamera);
  }
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('DEMO_CAMPUS_BOOT_ERR:', err?.stack || err);
});
