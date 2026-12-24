// hibuaa · 统一三语国际化运行时（CN / EN / FR）
// - 与 window.__CAMPUS_I18N__ 挂载共享，主包 app.js 与懒加载分包 nk.js / bj1.js 零重复打包即刻互通；
// - 通过 WeakMap 无损记录原始中文 DOM 文本与属性，支持 CN ↔ EN ↔ FR 任意往返瞬时热切换（无需刷新）；
// - 严格跳过用户发言/昵称/论坛正文等 UGC 区域，只翻译界面与操作元素，0 帧开销。

import { LANG_META, EXACT_DICT, PATTERN_RULES, NPC_DIALOGUES_BY_LANG } from './i18n-dict.js';

export { LANG_META };

export const LANG_STORAGE_KEY = 'campus3d_lang_v1';

const ZH_RE = /[\u4e00-\u9fff]/;

// 严格跳过用户生成内容（玩家昵称、聊天气泡内容、论坛帖子标题与正文回复、输入值、3D 渲染画布）
const SKIP_SELECTOR = [
  '[data-i18n-skip]',
  '#viewport',
  '.fd-post-title',
  '.fd-post-excerpt',
  '.fd-detail-title',
  '.fd-detail-text',
  '.fd-reply-text',
  '.fd-author',
  '.chat-msg-text',
  '.chat-msg-name',
  '.oh-name',
  '.oh-sign',
  '.oh-bubble:not(.oh-npc-bub)',
  '.clb-name',
  '.pf-name',
  '.nk-chat-user',
  '.nk-chat-txt',
  '.vc-msg-text',
  '.vc-msg-author',
  '.vc-msg-quote',
  '.vc-club-name',
  '.vc-vh-bubble',
  '.vc-oh-name',
  '.vc-oh-bubble',
  '.vc-oh-sign',
  '.vc-mem-name',
  '.vc-cc-slogan',
  '.vc-vis-last',
  '.vc-vis-line',
  '.vc-mem-summary',
  '.vc-mem-item-txt',
].join(',');

export function normalizeLang(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'en' || v.startsWith('en-')) return 'en';
  if (v === 'fr' || v.startsWith('fr-')) return 'fr';
  if (v === 'zh' || v === 'cn' || v.startsWith('zh-')) return 'zh';
  return null;
}

function readInitialLang() {
  try {
    const saved = normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
    if (saved) return saved;
  } catch {}
  return 'zh';
}

let currentLang = readInitialLang();
const listeners = new Set();

// WeakMap 无损存储原始中文，保证 CN ↔ EN ↔ FR 来回切换零漂移
const origTextMap = new WeakMap();
const origAttrMap = new WeakMap(); // Element -> { title, placeholder, aria-label, alt }
const trackedTextNodes = new Set();
const trackedAttrEls = new Set();

const TRANSLATED_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];

export function getLang() {
  return currentLang;
}
export function isZh() {
  return currentLang === 'zh';
}
export function isEn() {
  return currentLang === 'en';
}
export function isFr() {
  return currentLang === 'fr';
}

export function t(zh, en, fr = en) {
  if (currentLang === 'en') return en;
  if (currentLang === 'fr') return fr ?? en;
  return zh;
}

function lookupExact(trimmed, lang) {
  const entry = EXACT_DICT[trimmed];
  if (!entry) return null;
  return lang === 'fr' ? (entry[1] || entry[0]) : entry[0];
}

function translateCore(str, lang) {
  if (!str || lang === 'zh' || !ZH_RE.test(str)) return str;

  // 保留首尾空白
  const lead = str.match(/^\s*/)[0];
  const trail = str.match(/\s*$/)[0];
  const core = str.slice(lead.length, str.length - trail.length);
  if (!core) return str;

  // 1) 精确词典命中
  const exact = lookupExact(core, lang);
  if (exact !== null) return lead + exact + trail;

  // 2) 参数模板正则命中
  for (let i = 0; i < PATTERN_RULES.length; i++) {
    const [re, fn] = PATTERN_RULES[i];
    const m = re.exec(core);
    if (m) {
      const res = fn(m, (sub) => translateCore(sub, lang), lang);
      if (res != null) return lead + res + trail;
    }
  }

  // 3) 复合分隔符递归拆译（如 "图书馆 · 点击传送"、"知行北楼 / 晨兴剧场"）
  for (const sep of [' · ', ' | ', ' / ', ' — ', '：']) {
    if (core.includes(sep)) {
      const parts = core.split(sep);
      let anyChanged = false;
      const mapped = parts.map((p) => {
        const tp = translateCore(p, lang);
        if (tp !== p) anyChanged = true;
        return tp;
      });
      if (anyChanged) {
        const outSep = sep === '：' ? (lang === 'fr' ? ' : ' : ': ') : sep;
        return lead + mapped.join(outSep) + trail;
      }
    }
  }

  // 4) 括号附注拆译（如 "六号楼（办公楼）" 或 "新主楼(A座)"）
  const parenM = /^([^()（）]+?)([（(])([^()（）]+)([）)])$/.exec(core);
  if (parenM) {
    const a = translateCore(parenM[1].trim(), lang);
    const b = translateCore(parenM[3].trim(), lang);
    if (a !== parenM[1].trim() || b !== parenM[3].trim()) {
      return lead + `${a} (${b})` + trail;
    }
  }

  return str;
}

export function tr(text, lang = currentLang) {
  if (text == null) return '';
  const s = String(text);
  if (lang === 'zh' || !ZH_RE.test(s)) return s;
  return translateCore(s, lang);
}

export function getNpcDialoguesForLang(lang = currentLang) {
  if (lang === 'en') return NPC_DIALOGUES_BY_LANG.en;
  if (lang === 'fr') return NPC_DIALOGUES_BY_LANG.fr;
  return null;
}

function isSkippedElement(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'CODE') return true;
  if (el.closest && el.closest(SKIP_SELECTOR)) return true;
  return false;
}

let isApplyingDom = false;

function translateTextForParent(orig, parent, lang) {
  if (lang === 'zh') return orig;
  const ds = parent && parent.dataset;
  if (ds) {
    if (lang === 'fr' && ds.i18nFr) return ds.i18nFr;
    if (lang === 'en' && ds.i18nEn) return ds.i18nEn;
  }
  return tr(orig, lang);
}

function processTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const parent = node.parentElement;
  if (!parent || isSkippedElement(parent)) return;
  if (parent.tagName === 'TEXTAREA' || parent.tagName === 'INPUT') return;
  const val = node.nodeValue || '';
  if (!val.trim()) return;

  if (!origTextMap.has(node) && parent.dataset && parent.dataset.i18nZh) {
    origTextMap.set(node, parent.dataset.i18nZh);
    trackedTextNodes.add(node);
  }

  if (ZH_RE.test(val)) {
    origTextMap.set(node, val);
    trackedTextNodes.add(node);
    if (currentLang !== 'zh') {
      const translated = translateTextForParent(val, parent, currentLang);
      if (translated !== val) node.nodeValue = translated;
    }
  } else if (origTextMap.has(node)) {
    const orig = origTextMap.get(node);
    const desired = translateTextForParent(orig, parent, currentLang);
    if (val !== desired) node.nodeValue = desired;
  }
}

function processElementAttrs(el) {
  if (!el || el.nodeType !== 1 || isSkippedElement(el)) return;
  let store = origAttrMap.get(el);
  for (let i = 0; i < TRANSLATED_ATTRS.length; i++) {
    const attr = TRANSLATED_ATTRS[i];
    if (!el.hasAttribute(attr)) continue;
    const val = el.getAttribute(attr) || '';
    if (!val.trim()) continue;
    if (ZH_RE.test(val)) {
      if (!store) {
        store = {};
        origAttrMap.set(el, store);
        trackedAttrEls.add(el);
      }
      store[attr] = val;
      if (currentLang !== 'zh') {
        const translated = tr(val, currentLang);
        if (translated !== val) el.setAttribute(attr, translated);
      }
    } else if (store && store[attr]) {
      const orig = store[attr];
      const desired = currentLang === 'zh' ? orig : tr(orig, currentLang);
      if (val !== desired) el.setAttribute(attr, desired);
    }
  }
}

export function translateNodeTree(root) {
  if (!root || typeof document === 'undefined') return;
  const prev = isApplyingDom;
  isApplyingDom = true;
  try {
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType === 1) {
      if (isSkippedElement(root)) return;
      processElementAttrs(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
      let n = walker.nextNode();
      while (n) {
        if (n.nodeType === 3) processTextNode(n);
        else if (n.nodeType === 1) processElementAttrs(n);
        n = walker.nextNode();
      }
    }
  } finally {
    isApplyingDom = prev;
  }
}

export function applyDomTranslations() {
  if (typeof document === 'undefined') return;
  const meta = LANG_META[currentLang] || LANG_META.zh;
  document.documentElement.lang = meta.htmlLang;
  document.documentElement.dataset.lang = currentLang;
  document.title = (typeof window !== 'undefined' && window.__CUSTOM_PAGE_TITLE__) ? window.__CUSTOM_PAGE_TITLE__ : meta.title;

  const prev = isApplyingDom;
  isApplyingDom = true;
  try {
    // 1) 刷新已追踪节点（支持 EN ↔ FR ↔ CN 无损往返）
    for (const tn of trackedTextNodes) {
      if (!tn.isConnected) {
        trackedTextNodes.delete(tn);
        continue;
      }
      const orig = origTextMap.get(tn);
      if (!orig) continue;
      const desired = translateTextForParent(orig, tn.parentElement, currentLang);
      if (tn.nodeValue !== desired) tn.nodeValue = desired;
    }
    for (const el of trackedAttrEls) {
      if (!el.isConnected) {
        trackedAttrEls.delete(el);
        continue;
      }
      const store = origAttrMap.get(el);
      if (!store) continue;
      for (const attr of Object.keys(store)) {
        const orig = store[attr];
        const desired = currentLang === 'zh' ? orig : tr(orig, currentLang);
        if (el.getAttribute(attr) !== desired) el.setAttribute(attr, desired);
      }
    }
    // 2) 扫描当前文档中尚未追踪的 UI 文本节点（如刚挂载的弹窗或初始静态 HTML）
    if (currentLang !== 'zh' && document.body) {
      translateNodeTree(document.body);
    }
  } finally {
    isApplyingDom = prev;
  }
}

let observerInstalled = false;
export function installDomObserver() {
  if (observerInstalled || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  observerInstalled = true;
  const mo = new MutationObserver((mutations) => {
    if (isApplyingDom || currentLang === 'zh') return;
    isApplyingDom = true;
    try {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'characterData') {
          processTextNode(m.target);
        } else if (m.type === 'attributes') {
          processElementAttrs(m.target);
        } else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j++) {
            translateNodeTree(m.addedNodes[j]);
          }
        }
      }
    } finally {
      isApplyingDom = false;
    }
  });
  mo.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATED_ATTRS,
  });
}

export function setLang(nextLang, opts = {}) {
  const norm = normalizeLang(nextLang) || 'zh';
  const changed = norm !== currentLang;
  currentLang = norm;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, norm);
  } catch {}
  applyDomTranslations();
  if (changed || opts.forceNotify) {
    for (const fn of listeners) {
      try { fn(norm, opts); } catch {}
    }
  }
  return norm;
}

export function onLangChange(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

// 启动时自动初始化文档语言与 DOM 监听器，并挂载全局共享引用供懒加载分包共用
if (typeof window !== 'undefined') {
  const api = {
    getLang,
    setLang,
    isZh,
    isEn,
    isFr,
    t,
    tr,
    normalizeLang,
    onLangChange,
    applyDomTranslations,
    translateNodeTree,
    getNpcDialoguesForLang,
    LANG_META,
    LANG_STORAGE_KEY,
  };
  window.__CAMPUS_I18N__ = api;
  if (typeof document !== 'undefined') {
    const init = () => {
      installDomObserver();
      applyDomTranslations();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      init();
    }
  }
}
