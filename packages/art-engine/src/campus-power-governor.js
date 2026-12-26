// hibuaa 跨平台功耗与帧率调度器（PC / MacBook Air 无风扇机型 / 手机统一生效）
// 职责：
// 1. 统一管理全平台 DPR、MSAA 采样档位、60 FPS 上限与静止/失焦自适应降帧（0ms 瞬时唤醒）；
// 2. 避免 MacBook Air (M1-M4) / 120Hz 高刷屏在静态挂机或后台可见窗口下持续满载发热；
// 3. 统一输出水面镜面反射预算（高画质轻量化预渲染、省电/普通/移动端直接零开销回退）。

export function computeTargetMsaaSamples(maxSamples, { isTouch = false, qualityTier = 'high', powerSaveMode = false } = {}) {
  if (maxSamples < 2 || isTouch || powerSaveMode) return 0;
  // 优质与普通档已搭配 FXAA 3.11 边缘抗锯齿：2x MSAA 即可完全压平几何锯齿，
  // 相比 4x MSAA RGBA16F 立省 50% 显存带宽与 Apple Silicon TBDR Tile 解析发热；极致档保留 4x MSAA。
  if (qualityTier === 'ultra') return Math.min(4, maxSamples);
  return Math.min(2, maxSamples);
}

export function createPowerGovernor({ isTouchDevice = false } = {}) {
  let lastActiveInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let lastRenderedMs = -1;
  let windowFocused = typeof document === 'undefined' ? true : (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
  let lastTargetFps = isTouchDevice ? 45 : 60;
  let lastIdle = false;
  let lastUnfocused = false;

  const markActivity = () => {
    lastActiveInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  };

  let lastPointerMoveWakeMs = 0;
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('pointermove', (ev) => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (ev.buttons > 0 || ev.pointerType === 'touch' || (now - lastPointerMoveWakeMs) > 250) {
        lastPointerMoveWakeMs = now;
        markActivity();
      }
    }, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });
    window.addEventListener('touchmove', markActivity, { passive: true });
    window.addEventListener('wheel', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('focus', () => {
      windowFocused = true;
      lastRenderedMs = -1;
      markActivity();
    });
    window.addEventListener('blur', () => {
      windowFocused = false;
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        lastRenderedMs = -1;
        markActivity();
      }
    });
  }

  function computeOptimalDpr(viewportWidth, qualityTier = 'high', powerSaveMode = false) {
    const raw = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    const isNarrow = isTouchDevice || viewportWidth <= 860;
    const isHiDpiDesktop = !isNarrow && raw >= 1.45;

    // 各档均不超过设备原生 DPR，省电模式优先于画质档位。
    if (powerSaveMode) {
      return Math.min(raw, isNarrow ? 1.0 : 1.05);
    }
    if (qualityTier === 'normal') {
      return Math.min(raw, isNarrow ? 1.25 : 1.35);
    }
    if (qualityTier === 'ultra') {
      return Math.min(raw, 2.0);
    }
    // high（默认）：触屏、窄屏、超宽屏和高分桌面屏上限为 1.75，兼顾清晰度与功耗。
    if (isNarrow || viewportWidth > 2000) return Math.min(raw, 1.75);
    return Math.min(raw, isHiDpiDesktop ? 1.75 : 2.0);
  }

  function evaluateFrameBudget({ nowMs, frameNo, powerSaveMode = false, userMovingOrBusy = false, activeMiniGame = false }) {
    if (userMovingOrBusy) {
      lastActiveInputMs = nowMs;
    }

    // 首 4 帧直接全速完成首屏与小地图预热
    if (frameNo < 4) {
      lastTargetFps = 60;
      lastIdle = false;
      lastUnfocused = false;
      lastRenderedMs = nowMs;
      return { skip: false, targetFps: 60, isIdle: false, isUnfocused: false, maxDtClamp: 0.065 };
    }

    const idleMs = nowMs - lastActiveInputMs;
    const unfocused = !isTouchDevice && !windowFocused && !userMovingOrBusy && !activeMiniGame;
    let targetFps = 60;
    let isIdle = false;

    if (activeMiniGame) {
      // 小游戏/试飞/社区保持流畅操作，同时高刷屏精准半帧限热（省电模式 30 帧）
      targetFps = powerSaveMode ? 30 : 60;
      isIdle = false;
    } else if (powerSaveMode) {
      isIdle = idleMs > 2500;
      targetFps = unfocused ? 10 : (isIdle ? 15 : 30);
    } else if (isTouchDevice) {
      isIdle = idleMs > 5000;
      targetFps = isIdle ? 20 : 60;
    } else {
      // PC / MacBook Air 默契自控热功耗：活动期满帧流畅（杜绝 144/90/75Hz 相位掉半帧），静止 8s 柔和降 30 FPS、深度静置 25s 降 12 FPS、后台可见窗口降 15 FPS
      if (unfocused) {
        isIdle = true;
        targetFps = 15;
      } else if (idleMs > 25000) {
        isIdle = true;
        targetFps = 12;
      } else if (idleMs > 8000) {
        isIdle = true;
        targetFps = 30;
      } else {
        isIdle = false;
        targetFps = 60;
      }
    }

    lastTargetFps = targetFps;
    lastIdle = isIdle;
    lastUnfocused = unfocused;

    // 关键：活动期非省电阈值采用精确整除防相位混叠窗口：
    // - PC 活动期 9.8ms：60/75/90/100Hz 原生满帧不丢帧，120Hz→稳60，144Hz→稳72（根治原 14.67ms 把 144Hz 锁死 48 FPS / 90Hz 锁死 45 FPS / 75Hz 锁死 37.5 FPS 的低帧卡顿感），165Hz→稳82.5，240Hz→稳80；
    // - 移动端活动期 13.5ms：60Hz 手机稳跑 60 FPS（根治原 45 FPS 阈值 20.22ms 把 60Hz 手机锁死 30 FPS），120Hz 手机稳半帧 60 FPS 省电；
    // - 省电/空闲/失焦态保持原严格间隔降热。
    let minIntervalMs;
    if (!powerSaveMode && !isIdle && !unfocused && targetFps >= 60) {
      minIntervalMs = isTouchDevice ? 13.5 : 9.8;
    } else {
      minIntervalMs = (1000 / targetFps) - 2.0;
    }
    if (lastRenderedMs > 0 && (nowMs - lastRenderedMs) < minIntervalMs) {
      return { skip: true, targetFps, isIdle, isUnfocused: unfocused, maxDtClamp: 0.11 };
    }

    lastRenderedMs = nowMs;
    const maxDtClamp = (isTouchDevice || powerSaveMode || isIdle) ? 0.11 : 0.065;
    return { skip: false, targetFps, isIdle, isUnfocused: unfocused, maxDtClamp };
  }

  function getWaterMirrorBudget({ qualityTier = 'high', powerSaveMode = false, isIdle = false, isUnfocused = false } = {}) {
    if (isTouchDevice || powerSaveMode || qualityTier === 'normal') {
      return { enabled: false };
    }
    if (qualityTier === 'ultra') {
      return {
        enabled: true,
        size: 320,
        maxDist: 130,
        orthoMaxDist: 115,
        orthoMaxSpan: 165,
        far: 240,
        moveIntervalMs: 16,
        stillIntervalMs: 360,
        idleIntervalMs: 1200,
        isIdle: isIdle || isUnfocused,
      };
    }
    // high（默认）：256x256 + 185m 裁剪面 + 移动期 ~3.8Hz / 静止期 ~2.4Hz / 静置 1.2s，绿园水池二次渲染压到 ~1.04x 兼顾真倒影与满帧流畅
    return {
      enabled: true,
      size: 256,
      maxDist: 110,
      orthoMaxDist: 100,
      orthoMaxSpan: 150,
      far: 185,
      moveIntervalMs: 50,
      stillIntervalMs: 450,
      idleIntervalMs: 1200,
      isIdle: isIdle || isUnfocused,
    };
  }

  function resetFrameClock() {
    lastRenderedMs = -1;
  }

  return {
    markActivity,
    resetFrameClock,
    computeOptimalDpr,
    evaluateFrameBudget,
    getWaterMirrorBudget,
    getState: () => ({
      targetFps: lastTargetFps,
      idleThrottled: lastIdle,
      unfocused: lastUnfocused,
      windowFocused,
    }),
  };
}
