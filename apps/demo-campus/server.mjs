#!/usr/bin/env node
/**
 * Zero-dependency Node 20+ Full-UI & Real-Time Multiplayer Server for Campus Open Suite.
 * - Serves `apps/demo-campus/public/` at `/`, plus `/packages/*`, `/vendor/*`, `/docs/*`
 * - Auto-discovers drop-in maps (`/api/maps`) and community pixel outfits (`/api/outfits`)
 * - Full native RFC 6455 WebSocket multiplayer engine (`/__online`):
 *   real-time 3D position/yaw/elevation/action sync, overhead chat bubbles, private messages,
 *   signboards, live online directory, and 3D outfit sync (`/api/skin` + `/api/skin/:hash`).
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const APP_DIR = path.dirname(__filename);
const REPO_ROOT = path.resolve(APP_DIR, '..', '..');
const PUBLIC_DIR = path.join(APP_DIR, 'public');
const INDEX_FILE = path.join(PUBLIC_DIR, 'index.html');
const PORT = parseInt(process.argv[2] || process.env.PORT || '8123', 10) || 8123;
const HOST = process.env.HOST || '0.0.0.0';

// 直接读取提交号，避免服务账号与仓库属主不同时触发 Git 的 safe.directory 检查。
function resolveAssetBuildId() {
  const gitDir = path.join(REPO_ROOT, '.git');
  try {
    const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    let hash = head;
    if (head.startsWith('ref:')) {
      const refPath = head.slice(4).trim();
      if (!refPath.startsWith('refs/') || refPath.includes('..') || refPath.includes('\\')) {
        throw new Error('无效的 Git 引用路径');
      }
      try {
        hash = fs.readFileSync(path.join(gitDir, refPath), 'utf8').trim();
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        const packed = fs.readFileSync(path.join(gitDir, 'packed-refs'), 'utf8');
        for (const line of packed.split(/\r?\n/)) {
          const [oid, ref] = line.split(/\s+/);
          if (ref === refPath) {
            hash = oid;
            break;
          }
        }
      }
    }
    if (/^[a-f0-9]{40}$/i.test(hash)) {
      const id = hash.slice(0, 8).toLowerCase();
      if (/^[a-f0-9]{7,12}$/.test(id)) return id;
    }
  } catch {
    // 无 Git 元数据或无读取权限时，使用部署指定的版本或本次启动时间。
  }
  const id = (process.env.ASSET_BUILD_ID || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 32);
  return id && id !== '.' && id !== '..' ? id : Date.now().toString(36);
}

const ASSET_BUILD_ID = resolveAssetBuildId();
const ASSET_PREFIX = '/v/' + ASSET_BUILD_ID;
const VERSIONED_ASSET_RE = /^\/v\/[A-Za-z0-9._-]{1,32}(\/.*)$/;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

const pad2 = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY = fmtDate(new Date());
const TOMORROW = fmtDate(new Date(Date.now() + 86400 * 1000));
const NEXT_WEEK = fmtDate(new Date(Date.now() + 4 * 86400 * 1000));

const SAMPLE_EVENTS = [
  {
    id: 'sanya4-evt-1', campusId: 'sanya-sizhong', campus: 'sanya-sizhong', poiId: 'podium',
    title: '三亚四中校园漫游联机开放日', subtitle: '欢迎校友与同学们在大操场主席台集合拍照',
    organizer: '三亚四中校园漫游共创', category: 'club', eventDate: TODAY, timeRange: '全天开放',
    venue: '田径操场 · 主席台与升旗台', locationText: '田径操场 · 主席台与升旗台',
    content: '换上三亚四中夏季/秋冬校服，在主席台、校训墙、篮球场和小门林荫道自由联机打卡聊天！',
    x: -16, z: -17, status: 'approved',
  },
  {
    id: 'sanya4-evt-2', campusId: 'sanya-sizhong', campus: 'sanya-sizhong', poiId: 'basketball',
    title: '课余篮球场约球与小门林荫道打卡', subtitle: '综合楼南侧篮球场 · 自由组队',
    organizer: '三亚四中校友运动角', category: 'sports', eventDate: TOMORROW, timeRange: '17:00 - 19:00',
    venue: '综合楼与宿舍楼之间 · 室外篮球场', locationText: '综合楼与宿舍楼之间 · 室外篮球场',
    content: '放学后约上老同学来篮球场逛一圈，也可以去小门「书」字文化墙和电动车棚留影。',
    x: -18.5, z: 22.8, status: 'approved',
  },
  {
    id: 'demo-evt-1', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'main_hall',
    title: '开源 3D 校园引擎与水彩渲染分享会', subtitle: 'Open Campus Tech Guild · 面向全校开放',
    organizer: 'Open Campus Tech Guild', category: 'lecture', eventDate: TODAY, timeRange: '14:30 - 16:30',
    venue: '中心图书馆 · 学术报告厅', locationText: '中心图书馆 · 学术报告厅',
    content: '现场拆解 #768 物理建筑玻璃、零闪烁 CozyTrees 与插卡式多校区扩展机制。',
    x: 0, z: -10, status: 'approved',
  },
  {
    id: 'demo-evt-2', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'pond_park',
    title: '镜湖日落音乐与 128×128 像素换装游园会', subtitle: 'Student Arts Collective · 亲水挑台',
    organizer: 'Student Arts Collective', category: 'club', eventDate: TOMORROW, timeRange: '17:00 - 19:30',
    venue: '镜湖亲水公园 · 东木挑台', locationText: '镜湖亲水公园 · 东木挑台',
    content: '黄昏草坪不插电弹唱 + 社区插卡像素校服现场征集评选。',
    x: -22, z: 22, status: 'approved',
  },
  {
    id: 'demo-evt-3', campusId: 'starter-template', campus: 'xueyuanlu', poiId: 'basketball',
    title: '秋季 3v3 校园篮球友谊赛', subtitle: 'Athletics Association · 标准蓝绿球场',
    organizer: 'Athletics Association', category: 'sports', eventDate: NEXT_WEEK, timeRange: '18:30 - 20:30',
    venue: '标准篮球场 · 1 号场地', locationText: '标准篮球场 · 1 号场地',
    content: '跨院系自由组队 3v3 友谊赛，欢迎现场围观助威。',
    x: -46, z: -22, status: 'approved',
  },
];

const DEMO_CLUBS = [
  { id: 1, name: '三亚四中校友联机社', slug: 'sanya4-alumni', category: 'club', memberCount: 48, desc: '三亚市第四中学 3D 校园漫游、老照片共创与同窗相聚空间' },
  { id: 2, name: '开源校园工坊社', slug: 'open-campus-guild', category: 'tech', memberCount: 42, desc: '水彩像素 3D 渲染、插卡地图包与 AI 建图工作流共创社团' },
  { id: 3, name: '像素校服设计社', slug: 'pixel-fashion-lab', category: 'art', memberCount: 29, desc: '128×128 Q 版角色穿搭与校园校服配色设计社团' },
];

const DEMO_BOARDS = [
  { id: 'main_hall', name: '操场与主席台', postsCount: 3, desc: '校园打卡、老照片回忆与同窗留言' },
  { id: 'pond_park', name: '综合楼与教学区', postsCount: 2, desc: '班级回忆录、校训打卡与校园日常' },
  { id: 'basketball', name: '篮球场与宿舍区', postsCount: 1, desc: '约球组队与小门林荫道漫游' },
];

// =========================================================================
// 轻量校友会话、皮肤存储与密码哈希（零外部依赖，支持免门槛即进即聊 + 改昵称 + 同步 3D 校服）
// =========================================================================
let nextUserId = 1;
const sessions = new Map();       // sid -> userId
const usersById = new Map();      // userId -> userObj
const usersByAccount = new Map(); // lower(account) -> userObj
const skinStore = new Map();      // hash -> data:image/png;base64,...
const MAX_SKINS = 500;
const MAX_BODY_BYTES = 512 * 1024;
const GZIP_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);
const gzipAsync = promisify(zlib.gzip);
const MAX_GZIP_CACHE_FILE_BYTES = 8 * 1024 * 1024;
const MAX_GZIP_CACHE_BYTES = 32 * 1024 * 1024;
const staticGzipCache = new Map();
const staticCacheInFlight = new Map();
let staticGzipCacheBytes = 0;
let indexCache = null;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(os.tmpdir(), 'sanya-sizhong-campus-data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const SKIN_FILE = path.join(DATA_DIR, 'skins.json');
let saveTimer = null;
let saving = false;
let stateDirty = false;
let skinsDirty = false;

// 分批序列化，避免一次生成数十 MB 的字符串挡住联机消息。写完再原子替换旧文件。
async function* jsonChunks(fields) {
  let chunk = '{';
  let first = true;
  for (const [key, value] of Object.entries(fields)) {
    chunk += (first ? '' : ',') + JSON.stringify(key) + ':';
    first = false;
    if (!Array.isArray(value)) {
      chunk += JSON.stringify(value);
      continue;
    }
    chunk += '[';
    for (let i = 0; i < value.length; i++) {
      chunk += (i ? ',' : '') + JSON.stringify(value[i]);
      if (chunk.length >= 64 * 1024) {
        yield Buffer.from(chunk);
        chunk = '';
      }
    }
    chunk += ']';
  }
  yield Buffer.from(chunk + '}');
}

async function writeSnapshot(file, fields) {
  const tmp = file + '.' + process.pid + '.tmp';
  await fsp.writeFile(tmp, jsonChunks(fields));
  await fsp.rename(tmp, file);
}

function schedulePersistState(withSkins = false) {
  stateDirty = true;
  if (withSkins) skinsDirty = true;
  if (saving || saveTimer) return;
  saveTimer = setTimeout(flushState, 1500);
  saveTimer.unref();
}

async function flushState() {
  saveTimer = null;
  saving = true;
  try {
    await fsp.mkdir(DATA_DIR, { recursive: true });
    // 旧存档迁移时先落盘皮肤，成功后才允许从主存档去掉原图。
    if (skinsDirty) {
      skinsDirty = false;
      try {
        await writeSnapshot(SKIN_FILE, { skins: [...skinStore] });
      } catch (err) {
        skinsDirty = true;
        throw err;
      }
    }
    if (!skinsDirty) {
      stateDirty = false;
      await writeSnapshot(STATE_FILE, {
        nextUserId,
        users: [...usersById.values()].slice(-2000).map((u) => ({ ...u })),
        sessions: [...sessions].slice(-4000),
        chatHistory: chatHistory.slice(-MAX_CHAT_HISTORY),
      });
    }
  } catch (err) {
    stateDirty = true;
    console.error('校园存档写入失败，将重试：', err.code || err.message);
  } finally {
    saving = false;
    if (stateDirty || skinsDirty) schedulePersistState();
  }
}

async function readSnapshot(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function loadPersistedState() {
  const raw = await readSnapshot(STATE_FILE);
  if (Number.isInteger(raw?.nextUserId) && raw.nextUserId > nextUserId) nextUserId = raw.nextUserId;
  if (Array.isArray(raw?.users)) {
    for (const u of raw.users) {
      if (!u?.id) continue;
      usersById.set(u.id, u);
      if (u.account) usersByAccount.set(String(u.account).toLowerCase(), u);
    }
  }
  if (Array.isArray(raw?.sessions)) {
    for (const [sid, uid] of raw.sessions) {
      if (sid && usersById.has(uid)) sessions.set(sid, uid);
    }
  }
  if (Array.isArray(raw?.chatHistory)) chatHistory.push(...raw.chatHistory.slice(-MAX_CHAT_HISTORY));

  const saved = await readSnapshot(SKIN_FILE);
  const skins = Array.isArray(saved?.skins) ? saved.skins : raw?.skins;
  if (Array.isArray(skins)) {
    for (const [hash, uri] of skins.slice(-MAX_SKINS)) {
      if (hash && typeof uri === 'string') skinStore.set(hash, uri);
    }
  }
  if (Array.isArray(raw?.skins)) schedulePersistState(!Array.isArray(saved?.skins));
}

function hashPassword(password, salt = crypto.randomBytes(8).toString('hex')) {
  const key = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${key}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function parseCookies(req) {
  const out = Object.create(null);
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    gid: u.gid,
    account: u.account,
    name: u.name,
    v: u.v,
    vstatus: u.v,
    role: u.role,
    skin: u.skin || '',
    avatar: u.avatar || '',
    realName: u.realName || '',
    gender: u.gender || '',
    college: u.college || '三亚市第四中学',
    gradYear: u.gradYear || '2026级',
    signature: u.signature || '厚德 博学 求实 创新',
    bio: u.bio || '',
  };
}

function createAutoUser(customName = '') {
  const id = nextUserId++;
  const rand4 = String(1000 + ((id * 137 + Math.floor(Math.random() * 899)) % 9000));
  const name = customName || `四中同学_${rand4}`;
  const u = {
    id,
    gid: `S4-${String(id).padStart(4, '0')}`,
    account: `s4_${id}`,
    passwordHash: '',
    name,
    v: 'student',
    role: 'user',
    skin: '',
    avatar: '',
    realName: '',
    gender: '',
    college: '三亚市第四中学',
    gradYear: '2026级',
    signature: '厚德 博学 求实 创新',
    bio: '',
    state: null,
    createdAt: Date.now(),
  };
  usersById.set(id, u);
  usersByAccount.set(u.account.toLowerCase(), u);
  schedulePersistState();
  return u;
}

function isHttpsReq(req) {
  const xf = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return xf === 'https' || Boolean(req?.socket?.encrypted);
}

function issueSessionCookie(res, userId, req = null) {
  const sid = crypto.randomBytes(18).toString('hex');
  sessions.set(sid, userId);
  schedulePersistState();
  const sec = isHttpsReq(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `s4_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${sec}`);
  return sid;
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const sid = cookies.s4_sid;
  if (!sid) return null;
  const uid = sessions.get(sid);
  if (!uid) return null;
  return usersById.get(uid) || null;
}

function getOrCreateSessionUser(req, res) {
  let u = getSessionUser(req);
  if (!u) {
    u = createAutoUser();
    if (res) issueSessionCookie(res, u.id, req);
  }
  return u;
}

function storeSkinData(dataUri) {
  const s = String(dataUri || '');
  if (!s.startsWith('data:image/png;base64,') || s.length > 256 * 1024) return '';
  const hash = crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
  if (skinStore.has(hash)) return hash;
  if (skinStore.size >= MAX_SKINS) {
    const firstKey = skinStore.keys().next().value;
    if (firstKey) skinStore.delete(firstKey);
  }
  skinStore.set(hash, s);
  schedulePersistState(true);
  return hash;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function safeResolve(baseDir, reqRelPath) {
  const full = path.resolve(baseDir, '.' + reqRelPath);
  if (full !== baseDir && !full.startsWith(baseDir + path.sep)) return null;
  return full;
}

async function listCompressibleStaticFiles(rootDir) {
  const files = [];
  const pending = [rootDir];
  while (pending.length) {
    const current = pending.pop();
    let entries;
    try { entries = await fsp.readdir(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        // Three.js 的入口和核心模块位于 vendor/three/build。
        if (!['.git', 'node_modules', 'raw_assets', 'dist'].includes(entry.name)) pending.push(fullPath);
      } else if (entry.isFile() && GZIP_EXTS.has(path.extname(entry.name).toLowerCase())) {
        files.push(fullPath);
      }
    }
  }
  return files;
}

async function getStaticCacheEntry(filePath, stat) {
  if (stat.size > MAX_GZIP_CACHE_FILE_BYTES) return null;
  const signature = `${stat.size}:${stat.mtimeMs}`;
  const cached = staticGzipCache.get(filePath);
  if (cached?.signature === signature) {
    staticGzipCache.delete(filePath);
    staticGzipCache.set(filePath, cached);
    return cached;
  }
  const inflight = staticCacheInFlight.get(filePath);
  if (inflight?.signature === signature) return inflight.promise;

  const promise = (async () => {
    const raw = await fsp.readFile(filePath);
    const compressed = await gzipAsync(raw, { level: 6 });
    if (staticCacheInFlight.get(filePath)?.signature !== signature) return null;
    const oldEntry = staticGzipCache.get(filePath);
    const oldSize = oldEntry?.gzip?.length || 0;
    if (oldEntry) {
      staticGzipCache.delete(filePath);
      staticGzipCacheBytes -= oldSize;
    }
    while (staticGzipCacheBytes + compressed.length > MAX_GZIP_CACHE_BYTES) {
      const [oldest, entry] = staticGzipCache.entries().next().value;
      staticGzipCache.delete(oldest);
      staticGzipCacheBytes -= entry.gzip.length;
    }
    const entry = {
      signature,
      etag: `W/"${crypto.createHash('sha256').update(raw).digest('hex')}"`,
      gzip: compressed,
    };
    staticGzipCache.set(filePath, entry);
    staticGzipCacheBytes += compressed.length;
    return entry;
  })();
  staticCacheInFlight.set(filePath, { signature, promise });
  try {
    return await promise;
  } finally {
    if (staticCacheInFlight.get(filePath)?.promise === promise) staticCacheInFlight.delete(filePath);
  }
}

async function buildIndexCacheEntry() {
  const template = await fsp.readFile(INDEX_FILE, 'utf8');
  const importMapTag = /<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/i;
  const match = template.match(importMapTag);
  if (!match) throw new Error('首页缺少 importmap');
  const importMap = JSON.parse(match[1]);
  // 相对路径引入的 Three.js 仍指向同一份 vendor，业务模块则按构建版本加载。
  importMap.imports[`${ASSET_PREFIX}/vendor/`] = '/vendor/';
  importMap.imports['/packages/'] = `${ASSET_PREFIX}/packages/`;
  const html = template
    .replace('href="/packages/community-system/client/theme.css"', `href="${ASSET_PREFIX}/packages/community-system/client/theme.css"`)
    .replace('src="/main.js"', `src="${ASSET_PREFIX}/main.js"`)
    .replace(importMapTag, () => `<script type="importmap">${JSON.stringify(importMap)}</script>`);
  const raw = Buffer.from(html, 'utf8');
  return {
    raw,
    etag: `W/"${crypto.createHash('sha256').update(raw).digest('hex')}"`,
    gzip: await gzipAsync(raw, { level: 6 }),
  };
}

// 预热和并发访问共享改写后的首页，不能复用磁盘原文的 ETag 或压缩数据。
function getIndexCacheEntry(stat) {
  const signature = `${stat.size}:${stat.mtimeMs}:${ASSET_BUILD_ID}`;
  if (indexCache?.signature === signature) return indexCache.promise;
  const promise = buildIndexCacheEntry().catch((err) => {
    if (indexCache?.promise === promise) indexCache = null;
    throw err;
  });
  indexCache = { signature, promise };
  return promise;
}

async function prewarmStaticGzipCache() {
  const roots = [PUBLIC_DIR, path.join(REPO_ROOT, 'packages'), path.join(REPO_ROOT, 'vendor'), path.join(REPO_ROOT, 'docs')];
  const files = (await Promise.all(roots.map(listCompressibleStaticFiles))).flat();
  let cursor = 0;
  const workers = Array.from({ length: Math.min(2, files.length) }, async () => {
    while (cursor < files.length) {
      const filePath = files[cursor++];
      try {
        const stat = await fsp.stat(filePath);
        if (filePath === INDEX_FILE) await getIndexCacheEntry(stat);
        else await getStaticCacheEntry(filePath, stat);
      } catch {}
    }
  });
  await Promise.all(workers);
  console.log(`Static gzip cache ready: ${staticGzipCache.size} files, ${Math.round(staticGzipCacheBytes / 1024)} KiB`);
}

function acceptsGzip(header) {
  let wildcard = false;
  for (const item of String(header || '').toLowerCase().split(',')) {
    const [coding, ...params] = item.trim().split(/\s*;\s*/);
    if (coding !== 'gzip' && coding !== '*') continue;
    const qParam = params.find((param) => param.trim().startsWith('q='));
    const allowed = !qParam || Number(qParam.slice(2)) > 0;
    if (coding === 'gzip') return allowed;
    wildcard = allowed;
  }
  return wildcard;
}

function matchesEtag(header, etag) {
  if (!header || !etag) return false;
  const normalized = etag.replace(/^W\//, '');
  return String(header).split(',').some((candidate) => {
    const token = candidate.trim();
    return token === '*' || token.replace(/^W\//, '') === normalized;
  });
}

function discoverDropInMaps() {
  const mapsRoot = path.join(REPO_ROOT, 'packages', 'map-system', 'maps');
  const out = [];
  if (!fs.existsSync(mapsRoot)) return out;
  for (const dirent of fs.readdirSync(mapsRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory() || dirent.name.startsWith('.') || dirent.name.startsWith('_')) continue;
    const mapDir = path.join(mapsRoot, dirent.name);
    const manifestPath = path.join(mapDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const id = String(m.id || dirent.name).trim().toLowerCase();
      const entryRel = String(m.entry || './index.js').trim();
      const entryFull = path.resolve(mapDir, entryRel);
      if (!entryFull.startsWith(mapDir + path.sep) || !fs.existsSync(entryFull)) continue;
      const normRel = path.relative(REPO_ROOT, entryFull).replace(/\\/g, '/');
      out.push({
        id,
        name: String(m.name || id),
        description: String(m.description || ''),
        author: String(m.author || 'Community'),
        version: String(m.version || '1.0.0'),
        exportName: String(m.exportName || 'buildWorld'),
        moduleUrl: `${ASSET_PREFIX}/${normRel}`,
      });
    } catch {}
  }
  out.sort((a, b) => (a.id === 'sanya-sizhong' ? -1 : b.id === 'sanya-sizhong' ? 1 : a.id === 'starter-template' ? -1 : b.id === 'starter-template' ? 1 : a.id.localeCompare(b.id)));
  return out;
}

function discoverDropInOutfits() {
  const outfitsRoot = path.join(REPO_ROOT, 'packages', 'avatar-studio', 'outfits');
  const out = [];
  if (!fs.existsSync(outfitsRoot)) return out;
  for (const dirent of fs.readdirSync(outfitsRoot, { withFileTypes: true })) {
    if (!dirent.isFile() || !dirent.name.endsWith('.json') || dirent.name.startsWith('_')) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(outfitsRoot, dirent.name), 'utf8'));
      if (!parsed || !parsed.id || !parsed.cfg || typeof parsed.cfg !== 'object') continue;
      out.push(parsed);
    } catch {}
  }
  out.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return out;
}

function sendJson(res, obj, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(JSON.stringify(obj));
}

// =========================================================================
// 原生 RFC 6455 WebSocket 编解码 + 3D 多人联机实时同步引擎（/__online）
// =========================================================================
function encodeWsFrame(payloadBuf, opcode = 0x1) {
  const buf = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(String(payloadBuf), 'utf8');
  const len = buf.length;
  let hdr;
  if (len < 126) {
    hdr = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    hdr = Buffer.alloc(4);
    hdr[0] = 0x80 | opcode;
    hdr[1] = 126;
    hdr.writeUInt16BE(len, 2);
  } else {
    hdr = Buffer.alloc(10);
    hdr[0] = 0x80 | opcode;
    hdr[1] = 127;
    hdr.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([hdr, buf]);
}

function decodeWsFrames(buffer, maxPayload = 8192) {
  const frames = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let pos = offset + 2;
    if (payloadLen === 126) {
      if (pos + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(pos);
      pos += 2;
    } else if (payloadLen === 127) {
      if (pos + 8 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(pos);
      if (bigLen > BigInt(maxPayload)) return { frames, rest: Buffer.alloc(0), error: 'PAYLOAD_TOO_LARGE' };
      payloadLen = Number(bigLen);
      pos += 8;
    }
    if (payloadLen > maxPayload) return { frames, rest: Buffer.alloc(0), error: 'PAYLOAD_TOO_LARGE' };
    const maskBytes = masked ? 4 : 0;
    if (pos + maskBytes + payloadLen > buffer.length) break;
    const payload = Buffer.allocUnsafe(payloadLen);
    if (masked) {
      const m0 = buffer[pos], m1 = buffer[pos + 1], m2 = buffer[pos + 2], m3 = buffer[pos + 3];
      const dataStart = pos + 4;
      for (let i = 0; i < payloadLen; i++) {
        const mk = (i & 3) === 0 ? m0 : (i & 3) === 1 ? m1 : (i & 3) === 2 ? m2 : m3;
        payload[i] = buffer[dataStart + i] ^ mk;
      }
    } else {
      buffer.copy(payload, 0, pos, pos + payloadLen);
    }
    frames.push({ opcode, payload });
    offset = pos + maskBytes + payloadLen;
  }
  return { frames, rest: offset > 0 ? buffer.subarray(offset) : buffer, error: null };
}

let nextConnId = 1;
const wsClients = new Map(); // connId -> clientState
const dirtyPeerIds = new Set();
const WS_HIGH_WATER = 256 * 1024;
const chatHistory = [];      // 最近 50 条公屏聊天记录
const MAX_CHAT_HISTORY = 50;

function sendWsPacket(client, obj) {
  if (!client || client.dead || !client.socket || client.socket.destroyed) return;
  if (client.socket.writableLength > WS_HIGH_WATER) return;
  try {
    client.socket.write(encodeWsFrame(JSON.stringify(obj), 0x1));
  } catch {
    cleanupWsClient(client);
  }
}

function broadcastOnlineCount() {
  const pkt = encodeWsFrame(JSON.stringify({ t: 'n', c: wsClients.size }), 0x1);
  for (const c of wsClients.values()) {
    if (!c.dead && c.socket && !c.socket.destroyed) {
      try { c.socket.write(pkt); } catch {}
    }
  }
}

function syncUserProfileToWs(user) {
  if (!user) return;
  for (const c of wsClients.values()) {
    if (!c.dead && c.userId === user.id && (c.name !== user.name || c.skin !== (user.skin || ''))) {
      c.name = user.name;
      c.skin = user.skin || '';
      c.nv += 1;
      queuePeerSnapshot(c);
    }
  }
}

function cleanupWsClient(client) {
  if (!client || client.dead) return;
  client.dead = true;
  wsClients.delete(client.id);
  dirtyPeerIds.delete(client.id);
  try { client.socket?.destroy(); } catch {}
  // 通知所有曾看到该玩家的客户端立刻移除其 3D 小人
  const goneBuf = encodeWsFrame(JSON.stringify({ t: 's', g: [client.id] }), 0x1);
  for (const other of wsClients.values()) {
    if (other.dead) continue;
    if (other.seenPeers.has(client.id)) {
      other.seenPeers.delete(client.id);
      try { other.socket.write(goneBuf); } catch {}
    }
  }
  broadcastOnlineCount();
}

function queuePeerSnapshot(client) {
  if (client.ready && !client.dead) dirtyPeerIds.add(client.id);
}

// 每个源玩家在一批内只生成一次位置和名片，同一窗口内只保留最终状态。
function flushPeerSnapshots() {
  if (!dirtyPeerIds.size) return;
  const dirtyPeers = [];
  for (const id of dirtyPeerIds) {
    const peer = wsClients.get(id);
    if (!peer?.ready || peer.dead) continue;
    const prev = peer.snapshot;
    const pos = prev?.pos;
    const unchanged = pos && pos[1] === peer.x && pos[2] === peer.y && pos[3] === peer.f
      && pos[4] === peer.a && pos[5] === peer.h;
    peer.snapshot = {
      pos: unchanged ? pos : [id, peer.x, peer.y, peer.f, peer.a, peer.h],
      info: prev?.nv === peer.nv ? prev.info : [peer.name, peer.skin, peer.sign, null, peer.userId],
      nv: peer.nv,
    };
    dirtyPeers.push(peer);
  }
  dirtyPeerIds.clear();

  for (const viewer of wsClients.values()) {
    if (!viewer.ready || viewer.dead) continue;
    // 慢连接不累积逐帧消息，也不提前更新已发送记录；恢复后只补一份最新快照。
    if (viewer.socket.writableLength > WS_HIGH_WATER) {
      viewer.needsFullSync = true;
      if (!viewer.waitingDrain) {
        viewer.waitingDrain = true;
        viewer.socket.once('drain', () => {
          viewer.waitingDrain = false;
          if (viewer.needsFullSync) queuePeerSnapshot(viewer);
        });
      }
      continue;
    }

    const fullSync = viewer.needsFullSync;
    const peers = fullSync ? wsClients.values() : dirtyPeers;
    const pkt = { t: 's' };
    for (const peer of peers) {
      if (peer === viewer || !peer.ready || peer.dead) continue;
      if (peer.campus !== viewer.campus) {
        if (viewer.seenPeers.delete(peer.id)) (pkt.g ??= []).push(peer.id);
        continue;
      }
      const seen = viewer.seenPeers.get(peer.id);
      const next = peer.snapshot;
      if (fullSync || seen?.pos !== next.pos) (pkt.u ??= []).push(next.pos);
      if (fullSync || seen?.info !== next.info) (pkt.n ??= {})[peer.id] = next.info;
      viewer.seenPeers.set(peer.id, next);
    }
    viewer.needsFullSync = false;
    if (pkt.u || pkt.n || pkt.g) sendWsPacket(viewer, pkt);
  }
}

const syncTimer = setInterval(flushPeerSnapshots, 150);
syncTimer.unref();

function handleWsMessage(c, m) {
  if (!m || typeof m !== 'object') return;
  const now = Date.now();
  c.lastSeen = now;

  if (m.t === 'hb') return;

  if (m.t === 'hi' || m.t === 'mv') {
    const gx = Math.max(0, Math.min(4000, Math.round(Number(m.x) || 0)));
    const gy = Math.max(0, Math.min(4000, Math.round(Number(m.y) || 0)));
    const f = Math.max(0, Math.min(3, Math.round(Number(m.f) || 0)));
    const h = Math.max(0, Math.min(800, Math.round(Number(m.h) || 0)));
    const act = typeof m.a === 'string' ? m.a.trim().slice(0, 36) : c.a;
    const camp = typeof m.c === 'string' && m.c.trim() ? m.c.trim().slice(0, 32) : c.campus;
    const campusChanged = c.campus !== camp;
    const wasReady = c.ready;
    const changed = gx !== c.x || gy !== c.y || f !== c.f || act !== c.a || h !== c.h || campusChanged;
    c.campus = camp;
    c.x = gx;
    c.y = gy;
    c.f = f;
    c.a = act;
    c.h = h;
    if (typeof m.z === 'string') c.zone = m.z.trim().slice(0, 24);
    c.ready = true;
    if (!wasReady || campusChanged || m.t === 'hi') c.needsFullSync = true;
    if (changed || c.needsFullSync) queuePeerSnapshot(c);
    return;
  }

  if (m.t === 'act') {
    const nextAction = typeof m.a === 'string' ? m.a.trim().slice(0, 36) : '';
    if (c.a !== nextAction) {
      c.a = nextAction;
      queuePeerSnapshot(c);
    }
    return;
  }

  if (m.t === 'sign') {
    const nextSign = String(m.s || '').trim().slice(0, 20);
    if (c.sign !== nextSign) {
      c.sign = nextSign;
      c.nv += 1;
      queuePeerSnapshot(c);
    }
    return;
  }

  if (m.t === 'skin') {
    const u = usersById.get(c.userId);
    if (u && c.skin !== (u.skin || '')) {
      c.skin = u.skin || '';
      c.nv += 1;
      queuePeerSnapshot(c);
    }
    return;
  }

  if (m.t === 'say') {
    const text = String(m.s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    if (!text) return;
    const ch = (m.ch === 'map' || m.ch === 'nearby') ? m.ch : 'world';
    const msgObj = { t: 'b', id: c.id, n: c.name, ch, s: text, ts: now };
    if (ch !== 'nearby') {
      chatHistory.push({ id: c.id, n: c.name, ch, s: text, ts: now });
      if (chatHistory.length > MAX_CHAT_HISTORY) chatHistory.shift();
      schedulePersistState();
    }
    const rawBuf = encodeWsFrame(JSON.stringify(msgObj), 0x1);
    for (const o of wsClients.values()) {
      if (o.dead || !o.ready) continue;
      if (ch === 'map' && o.campus !== c.campus) continue;
      if (ch === 'nearby' && (o.campus !== c.campus || Math.hypot(o.x - c.x, o.y - c.y) > 26)) continue;
      try { o.socket.write(rawBuf); } catch {}
    }
    return;
  }

  if (m.t === 'ol') {
    const list = [];
    for (const o of wsClients.values()) {
      if (o.dead) continue;
      const u = usersById.get(o.userId);
      list.push({ id: o.userId || o.id, n: o.name, g: u?.gid || '' });
    }
    sendWsPacket(c, { t: 'ol', list });
    return;
  }

  if (m.t === 'pm_check') {
    const targetName = String(m.to || '').trim();
    const hit = [...wsClients.values()].find((o) => !o.dead && o.name.toLowerCase() === targetName.toLowerCase());
    if (hit) {
      sendWsPacket(c, { t: 'pm_check', ok: true, to: hit.name });
    } else {
      sendWsPacket(c, { t: 'pm_check', ok: false, m: `「${targetName}」当前不在线` });
    }
    return;
  }

  if (m.t === 'pm') {
    const targetName = String(m.to || '').trim();
    const text = String(m.s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120);
    if (!targetName || !text) return;
    const hit = [...wsClients.values()].find((o) => !o.dead && o.name.toLowerCase() === targetName.toLowerCase());
    if (!hit) {
      sendWsPacket(c, { t: 'e', m: `「${targetName}」当前不在线` });
      return;
    }
    const fromUser = usersById.get(c.userId);
    const toUser = usersById.get(hit.userId);
    const pkt = {
      t: 'pm',
      from: c.name,
      fromId: c.userId || c.id,
      fromGid: fromUser?.gid || '',
      to: hit.name,
      toGid: toUser?.gid || '',
      s: text,
      ts: now,
    };
    sendWsPacket(c, pkt);
    if (hit.id !== c.id) sendWsPacket(hit, pkt);
  }
}

// 超时回收与位置推送分开，空闲时不扫描玩家配对。
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const c of [...wsClients.values()]) {
    if (!c.dead && now - c.lastSeen > 180_000) {
      cleanupWsClient(c);
    }
  }
}, 5000);
cleanupTimer.unref();

// 25 秒原生 WebSocket Ping 保活（防止云平台反向代理 / 微信 60s 空闲断连）
const pingTimer = setInterval(() => {
  const pingFrame = encodeWsFrame(Buffer.from('hb'), 0x9);
  for (const c of wsClients.values()) {
    if (!c.dead && c.socket && !c.socket.destroyed) {
      try { c.socket.write(pingFrame); } catch {}
    }
  }
}, 25_000);
pingTimer.unref?.();

// =========================================================================
// HTTP 路由与静态文件服务
// =========================================================================
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  const method = (req.method || 'GET').toUpperCase();

  // Core, Cloud Healthcheck & Plug-in Discovery APIs
  if (p === '/healthz' || p === '/api/health') {
    return sendJson(res, {
      ok: true,
      suite: 'campus-open-suite',
      campus: 'sanya-sizhong',
      version: '1.2.0',
      buildId: ASSET_BUILD_ID,
      multiplayer: true,
      online: wsClients.size,
      uptimeSec: Math.round(process.uptime()),
    });
  }
  if (p === '/api/maps') return sendJson(res, { ok: true, maps: discoverDropInMaps() });
  if (p === '/api/outfits') return sendJson(res, { ok: true, outfits: discoverDropInOutfits() });
  if (p === '/api/events') {
    const cid = String(url.searchParams.get('campusId') || '').trim().toLowerCase();
    const list = cid ? SAMPLE_EVENTS.filter((e) => e.campusId === cid) : SAMPLE_EVENTS;
    return sendJson(res, { ok: true, events: list, canAdmin: false });
  }

  // 自动免注册会话：任何进入校园的校友即刻拥有可聊天/可换装/可改名的实时联机身份
  if (p === '/api/me') {
    const u = getOrCreateSessionUser(req, res);
    return sendJson(res, { ok: true, user: publicUser(u), loggedIn: true, demoMode: false, multiplayer: true });
  }

  if (p === '/api/register' && method === 'POST') {
    const body = await readJsonBody(req);
    const account = String(body.account || '').trim();
    const name = String(body.name || account || '').trim();
    const password = String(body.password || '');
    if (!/^[A-Za-z0-9_.-]{3,20}$/.test(account)) {
      return sendJson(res, { ok: false, error: '账号需为 3~20 位字母/数字/下划线' }, 400);
    }
    if (!/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(name)) {
      return sendJson(res, { ok: false, error: '昵称需为 2~12 个中英文/数字/下划线' }, 400);
    }
    if (usersByAccount.has(account.toLowerCase())) {
      return sendJson(res, { ok: false, error: '该账号已被注册，请直接登录' }, 409);
    }
    const u = createAutoUser(name);
    u.account = account;
    u.passwordHash = password ? hashPassword(password) : '';
    usersByAccount.set(account.toLowerCase(), u);
    schedulePersistState();
    issueSessionCookie(res, u.id, req);
    return sendJson(res, { ok: true, user: publicUser(u), autoVerified: true });
  }

  if (p === '/api/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    let u = usersByAccount.get(account.toLowerCase());
    if (!u) {
      // 局域网/校园联机便捷模式：直接用输入账号名创建新身份登录
      const safeName = /^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(account) ? account : '';
      u = createAutoUser(safeName);
      if (account) {
        u.account = account;
        usersByAccount.set(account.toLowerCase(), u);
      }
      u.passwordHash = password ? hashPassword(password) : '';
    } else if (u.passwordHash && !verifyPassword(password, u.passwordHash)) {
      return sendJson(res, { ok: false, error: '密码不正确' }, 401);
    }
    issueSessionCookie(res, u.id);
    syncUserProfileToWs(u);
    return sendJson(res, { ok: true, user: publicUser(u) });
  }

  if (p === '/api/logout' && method === 'POST') {
    const cookies = parseCookies(req);
    if (cookies.s4_sid && sessions.delete(cookies.s4_sid)) schedulePersistState();
    res.setHeader('Set-Cookie', 's4_sid=; Path=/; HttpOnly; Max-Age=0');
    return sendJson(res, { ok: true });
  }

  if (p === '/api/profile' && method === 'POST') {
    const u = getOrCreateSessionUser(req, res);
    const body = await readJsonBody(req);
    if (typeof body.name === 'string') {
      const nextName = body.name.trim();
      if (!/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(nextName)) {
        return sendJson(res, { ok: false, error: 'ID（昵称）需为 2~12 个字' }, 400);
      }
      u.name = nextName;
    }
    if (typeof body.realName === 'string') u.realName = body.realName.trim().slice(0, 20);
    if (typeof body.gender === 'string') u.gender = body.gender.trim().slice(0, 10);
    if (typeof body.college === 'string') u.college = body.college.trim().slice(0, 32);
    if (typeof body.gradYear === 'string') u.gradYear = body.gradYear.trim().slice(0, 20);
    if (typeof body.signature === 'string') u.signature = body.signature.trim().slice(0, 48);
    if (typeof body.bio === 'string') u.bio = body.bio.trim().slice(0, 200);
    schedulePersistState();
    syncUserProfileToWs(u);
    return sendJson(res, { ok: true, user: publicUser(u) });
  }

  // 3D 校服与换装实时同步接口（/api/skin + /api/skin/:hash）
  if (p === '/api/skin' && method === 'POST') {
    const u = getOrCreateSessionUser(req, res);
    const body = await readJsonBody(req);
    const hash = storeSkinData(body.skin);
    if (hash) {
      u.skin = hash;
      schedulePersistState();
      syncUserProfileToWs(u);
    }
    return sendJson(res, { ok: true, hash, user: publicUser(u) });
  }
  if (p.startsWith('/api/skin/') && method === 'GET') {
    const hash = p.slice('/api/skin/'.length).replace(/[^a-f0-9]/gi, '');
    const skin = skinStore.get(hash) || '';
    return sendJson(res, { ok: !!skin, skin });
  }
  if (p === '/api/avatar' && method === 'POST') {
    const u = getOrCreateSessionUser(req, res);
    const body = await readJsonBody(req);
    if (typeof body.avatar === 'string' && body.avatar.length <= 256 * 1024) {
      u.avatar = body.avatar;
      schedulePersistState();
    }
    return sendJson(res, { ok: true, user: publicUser(u) });
  }

  if (p.startsWith('/api/user/') || p.startsWith('/api/profile/')) {
    const key = decodeURIComponent(p.split('/').pop() || '').trim();
    const numId = Number(key);
    let target = Number.isInteger(numId) && numId > 0 ? usersById.get(numId) : null;
    if (!target) {
      for (const u of usersById.values()) {
        if (u.name.toLowerCase() === key.toLowerCase()) { target = u; break; }
      }
    }
    return sendJson(res, { ok: !!target, user: publicUser(target) });
  }

  if (p === '/api/friends') return sendJson(res, { ok: true, friends: [], incoming: [], outgoing: [] });
  if (p === '/api/boards') return sendJson(res, { ok: true, boards: DEMO_BOARDS });
  if (p === '/api/state') {
    const u = getSessionUser(req);
    if (u && method === 'POST') {
      u.state = await readJsonBody(req);
      schedulePersistState();
    }
    return sendJson(res, { ok: true, state: u?.state || null });
  }
  if (p === '/api/lang') return sendJson(res, { ok: true });
  if (p === '/api/bug-report/mine' || p === '/api/materials/mine' || p === '/api/violation-report/mine') {
    return sendJson(res, { ok: true, items: [], unread: 0 });
  }
  if (p === '/api/studio-cloud/page') {
    return sendJson(res, { ok: true, items: discoverDropInOutfits(), total: discoverDropInOutfits().length, page: 1 });
  }
  if (p === '/api/vc/bootstrap') {
    return sendJson(res, { ok: true, clubs: DEMO_CLUBS, myClubs: [], plaza: { online: Math.max(1, wsClients.size) }, demoMode: false });
  }
  if (p === '/api/vc/clubs') return sendJson(res, { ok: true, clubs: DEMO_CLUBS });
  if (p === '/api/vc/plaza') return sendJson(res, { ok: true, rooms: [], featuredClubs: DEMO_CLUBS });
  if (p === '/api/vc/props' || p === '/api/vc/room-templates') return sendJson(res, { ok: true, items: [], templates: [] });
  if (p.startsWith('/api/')) return sendJson(res, { ok: true, items: [] });

  const assetPath = VERSIONED_ASSET_RE.exec(p)?.[1] ?? p;
  const isIndex = p === '/' || p === '/index.html';
  let filePath = null;
  if (isIndex) {
    // 首次访问主页即签发 HttpOnly 会话 Cookie，确保后续并发的 /api/me 与 /__online WebSocket 共享同一玩家身份
    getOrCreateSessionUser(req, res);
    filePath = INDEX_FILE;
  } else if (assetPath.startsWith('/packages/') || assetPath.startsWith('/vendor/') || assetPath.startsWith('/docs/')) {
    filePath = safeResolve(REPO_ROOT, assetPath);
  } else {
    filePath = safeResolve(PUBLIC_DIR, assetPath);
  }

  let stat = null;
  try {
    if (filePath) stat = await fsp.stat(filePath);
  } catch {}
  if (!filePath || !stat?.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const cacheControl = assetPath.startsWith('/vendor/') ? 'public, max-age=86400' : 'no-cache';
  const compressible = GZIP_EXTS.has(ext);
  const wantsGzip = compressible && acceptsGzip(req.headers['accept-encoding']);
  let cacheEntry = null;
  if (isIndex) {
    try {
      cacheEntry = await getIndexCacheEntry(stat);
    } catch (err) {
      console.error('生成版本化首页失败：', err.message);
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('Internal Server Error');
    }
  } else if (compressible) {
    try { cacheEntry = await getStaticCacheEntry(filePath, stat); } catch {}
  }
  const etag = cacheEntry?.etag || `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'ETag': etag,
    'Last-Modified': stat.mtime.toUTCString(),
    ...(compressible ? { 'Vary': 'Accept-Encoding' } : {}),
  };
  if ((method === 'GET' || method === 'HEAD') && matchesEtag(req.headers['if-none-match'], etag)) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const body = wantsGzip ? cacheEntry?.gzip : cacheEntry?.raw;
  if (body) {
    res.writeHead(200, {
      ...headers,
      ...(wantsGzip ? { 'Content-Encoding': 'gzip' } : {}),
      'Content-Length': body.length,
    });
    res.end(method === 'HEAD' ? undefined : body);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (method === 'HEAD') return res.end();
  fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
});

// RFC 6455 WebSocket 实时联机升级通道（/__online）
server.on('upgrade', (req, socket) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/__online') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay?.(true);

  const sessionUser = getSessionUser(req) || createAutoUser();
  const id = nextConnId++;
  const client = {
    id,
    socket,
    dead: false,
    ready: false,
    needsFullSync: true,
    userId: sessionUser.id,
    name: sessionUser.name,
    skin: sessionUser.skin || '',
    sign: '',
    campus: 'xueyuanlu',
    x: 275,
    y: 406,
    f: 0,
    a: '',
    h: 0,
    zone: '',
    nv: 1,
    lastSeen: Date.now(),
    seenPeers: new Map(),
    snapshot: null,
    waitingDrain: false,
    rxBuf: Buffer.alloc(0),
  };
  wsClients.set(id, client);

  sendWsPacket(client, { t: 'w', id, c: wsClients.size, n: client.name, cd: { world: 0, map: 0 } });
  if (chatHistory.length) {
    sendWsPacket(client, { t: 'ch', list: chatHistory.slice(-30) });
  }
  broadcastOnlineCount();

  socket.on('data', (chunk) => {
    if (client.dead) return;
    client.rxBuf = client.rxBuf.length ? Buffer.concat([client.rxBuf, chunk]) : chunk;
    if (client.rxBuf.length > 32 * 1024) {
      cleanupWsClient(client);
      return;
    }
    const { frames, rest, error } = decodeWsFrames(client.rxBuf, 8192);
    client.rxBuf = rest;
    if (error) {
      cleanupWsClient(client);
      return;
    }
    for (const fr of frames) {
      if (fr.opcode === 0x8) {
        try { socket.write(encodeWsFrame(Buffer.alloc(0), 0x8)); } catch {}
        cleanupWsClient(client);
        return;
      }
      if (fr.opcode === 0x9) {
        try { socket.write(encodeWsFrame(fr.payload, 0xA)); } catch {}
        continue;
      }
      if (fr.opcode === 0xA) {
        client.lastSeen = Date.now();
        continue;
      }
      if (fr.opcode === 0x1) {
        try {
          const msg = JSON.parse(fr.payload.toString('utf8'));
          handleWsMessage(client, msg);
        } catch {}
      }
    }
  });

  socket.on('close', () => cleanupWsClient(client));
  socket.on('end', () => cleanupWsClient(client));
  socket.on('error', () => cleanupWsClient(client));
});

function getLanIPv4List() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const info of (list || [])) {
      if (info && info.family === 'IPv4' && !info.internal) {
        out.push(info.address);
      }
    }
  }
  return out;
}

async function startServer() {
  await loadPersistedState();
  server.listen(PORT, HOST, () => {
    // 先开放健康检查；预热与首批玩家请求共用压缩任务。
    prewarmStaticGzipCache().catch((err) => console.error('静态资源预热失败：', err.message));
    console.log(`Campus Open Suite Multiplayer Server listening:`);
    console.log(`  Local:   http://127.0.0.1:${PORT}/`);
    if (HOST === '0.0.0.0') {
      for (const ip of getLanIPv4List()) {
        console.log(`  Network: http://${ip}:${PORT}/`);
      }
    }
  });
}

startServer().catch((err) => {
  console.error('Campus server startup failed:', err?.stack || err);
  process.exitCode = 1;
});
