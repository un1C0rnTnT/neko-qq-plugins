import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

export const PROPOSAL_KINDS = Object.freeze(['memory', 'persona', 'feature', 'code', 'other']);
export const PROPOSAL_STATUSES = Object.freeze(['pending', 'accepted', 'rejected', 'done']);
export const REPLIED_STATUSES = Object.freeze(['accepted', 'rejected', 'done']);
export const WAKE_NOTICE_SCOPES = Object.freeze(['owner_private', 'all']);

export const KIND_LABELS = Object.freeze({
  memory: '记忆',
  persona: '人设',
  feature: '功能',
  code: '底层/代码',
  other: '其他',
});

export const STATUS_LABELS = Object.freeze({
  pending: '待审',
  accepted: '已采纳',
  rejected: '不采纳',
  done: '已实现',
});

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  allowInGroup: true,
  wakeNoticeScope: 'owner_private',
  maxPending: 50,
  maxTotal: 300,
  ownerQq: '',
});

const LOCK_TIMEOUT_MS = 3000;
const LOCK_RETRY_MS = 15;
const STALE_LOCK_MS = 5000;
const MAX_SEEN_SESSIONS = 200;

const corruptFingerprints = new Map();

export function resolveRealHomeDir() {
  let cur = MODULE_DIR;
  for (let i = 0; i < 8; i += 1) {
    if (path.basename(cur) === '.gemini') {
      return path.dirname(cur);
    }
    const parent = path.dirname(cur);
    if (!parent || parent === cur) break;
    cur = parent;
  }
  const candidates = [process.env.USERPROFILE, os.homedir(), process.env.HOME].filter(Boolean);
  for (const dir of candidates) {
    if (!String(dir).includes('plugin-sandbox-home')) return dir;
  }
  return os.homedir();
}

export function getDataPaths() {
  const override = String(process.env.CAT_PROPOSALS_DATA_DIR || '').trim();
  const dataDir = override
    ? path.resolve(override)
    : path.join(resolveRealHomeDir(), '.gemini', 'cat-proposals');
  return {
    realHome: resolveRealHomeDir(),
    dataDir,
    proposalsFile: path.join(dataDir, 'proposals.json'),
    seenFile: path.join(dataDir, 'proposal-reply-seen.json'),
    seenLockFile: path.join(dataDir, 'proposal-reply-seen.lock'),
    configFile: path.join(dataDir, 'config.json'),
    lockFile: path.join(dataDir, 'proposals.lock'),
  };
}

function clampInt(val, fallback, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function cleanSingleLine(val, maxLen) {
  const text = String(val ?? '').replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

export function cleanMultiLine(val, maxLen) {
  const text = String(val ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

export function normalizeKind(raw) {
  const k = String(raw ?? '').trim().toLowerCase();
  return PROPOSAL_KINDS.includes(k) ? k : 'other';
}

export function normalizeStatus(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return PROPOSAL_STATUSES.includes(s) ? s : 'pending';
}

export function normalizeConfig(raw = {}) {
  const scope = String(raw.wakeNoticeScope ?? DEFAULT_CONFIG.wakeNoticeScope).trim();
  return {
    enabled: raw.enabled !== false,
    allowInGroup: raw.allowInGroup !== false,
    wakeNoticeScope: WAKE_NOTICE_SCOPES.includes(scope) ? scope : DEFAULT_CONFIG.wakeNoticeScope,
    maxPending: clampInt(raw.maxPending, DEFAULT_CONFIG.maxPending, 5, 200),
    maxTotal: clampInt(raw.maxTotal, DEFAULT_CONFIG.maxTotal, 50, 1000),
    ownerQq: cleanSingleLine(raw.ownerQq ?? '', 32),
  };
}

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const rand = crypto.randomBytes(4).toString('hex');
  const tmpPath = `${filePath}.${process.pid}.${rand}.tmp`;
  const content = `${JSON.stringify(data, null, 2)}\n`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

export function readSharedConfig() {
  const { configFile } = getDataPaths();
  try {
    if (fs.existsSync(configFile)) {
      const parsed = JSON.parse(fs.readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''));
      return normalizeConfig(parsed);
    }
  } catch {}
  return normalizeConfig({});
}

export function writeSharedConfig(patch = {}) {
  const { configFile } = getDataPaths();
  const current = readSharedConfig();
  const next = normalizeConfig({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) });
  atomicWriteJson(configFile, next);
  return next;
}

export function checkSubmitPermission(sessionKey = '', cfg = null) {
  const effective = cfg ? normalizeConfig(cfg) : readSharedConfig();
  if (effective.enabled === false) {
    return { allowed: false, reason: '改进提议箱当前已被管理员关闭新提交（历史记录仍可查看）。' };
  }
  const key = String(sessionKey || '').trim();
  if (!key) return { allowed: true, fromChat: 'desktop' };
  if (effective.allowInGroup === false) {
    if (/(?:^|:)group:/i.test(key)) {
      return { allowed: false, reason: '管理员当前已禁止群聊提交改进提议，请在主人私聊或桌面端提交。' };
    }
    if (effective.ownerQq) {
      const expected = `qq:private:${effective.ownerQq}`.toLowerCase();
      if (key.toLowerCase() !== expected) {
        return { allowed: false, reason: '管理员当前仅允许指定主人私聊或桌面端提交改进提议。' };
      }
      return { allowed: true, fromChat: cleanSingleLine(key, 120) };
    }
    if (!/^(?:qq|wechat):private:/i.test(key)) {
      return { allowed: false, reason: '管理员当前已收紧提交范围，仅允许私聊或桌面端提交改进提议。' };
    }
    return { allowed: true, fromChat: cleanSingleLine(key, 120) };
  }
  return { allowed: true, fromChat: cleanSingleLine(key, 120) };
}

function sleepSync(ms) {
  try {
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Fallback spin wait
    }
  }
}

export function withFileLock(lockFile, fn, { timeoutMs = LOCK_TIMEOUT_MS, staleMs = STALE_LOCK_MS } = {}) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const token = `${process.pid}:${Date.now()}:${crypto.randomBytes(6).toString('hex')}`;
  const deadline = Date.now() + timeoutMs;
  let acquired = false;
  while (!acquired) {
    let fd = null;
    try {
      fd = fs.openSync(lockFile, 'wx');
      fs.writeFileSync(fd, `${token}\n`, 'utf8');
      acquired = true;
    } catch (err) {
      const code = err?.code;
      if (code !== 'EEXIST' && code !== 'EPERM' && code !== 'EACCES') {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch {}
        }
        throw err;
      }
      if (code === 'EEXIST') {
        try {
          const st = fs.statSync(lockFile);
          if (Date.now() - st.mtimeMs > staleMs) {
            try { fs.unlinkSync(lockFile); } catch {}
            continue;
          }
        } catch (statErr) {
          if (statErr?.code === 'ENOENT') continue;
        }
      }
      if (Date.now() >= deadline) {
        const lockErr = new Error('等待提议箱写入锁超时，请稍后重试。');
        lockErr.code = 'EPROPOSALS_LOCK_TIMEOUT';
        throw lockErr;
      }
      sleepSync(LOCK_RETRY_MS);
    } finally {
      if (fd !== null) {
        try { fs.closeSync(fd); } catch {}
      }
    }
  }
  try {
    return fn(token);
  } finally {
    try {
      const current = fs.readFileSync(lockFile, 'utf8').trim();
      if (current === token) {
        fs.unlinkSync(lockFile);
      }
    } catch {}
  }
}

function backupCorruptFileOnce(proposalsFile, reason) {
  let fingerprint = 'unknown';
  try {
    const st = fs.statSync(proposalsFile);
    fingerprint = `${Math.round(st.mtimeMs)}:${st.size}`;
  } catch {}
  const prev = corruptFingerprints.get(proposalsFile);
  if (prev && prev.fingerprint === fingerprint && prev.backupPath && fs.existsSync(prev.backupPath)) {
    return prev.backupPath;
  }
  const iso = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${proposalsFile}.corrupt-${iso}`;
  try {
    fs.copyFileSync(proposalsFile, backupPath);
    corruptFingerprints.set(proposalsFile, { fingerprint, backupPath, reason });
    return backupPath;
  } catch {
    return '';
  }
}

function normalizeStoredItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kind = normalizeKind(raw.kind);
  const status = normalizeStatus(raw.status);
  const rawId = cleanSingleLine(raw.id, 32);
  const id = /^[a-zA-Z0-9_-]{1,32}$/.test(rawId) ? rawId : crypto.randomBytes(4).toString('hex');
  const title = cleanSingleLine(raw.title, 80);
  const detail = cleanMultiLine(raw.detail, 4000);
  if (!title || !detail) return null;
  const reviewedAt = Number.isFinite(Number(raw.reviewedAt)) && Number(raw.reviewedAt) > 0
    ? Math.round(Number(raw.reviewedAt))
    : null;
  return {
    id,
    at: Number.isFinite(Number(raw.at)) && Number(raw.at) > 0 ? Math.round(Number(raw.at)) : 0,
    kind,
    kindLabel: KIND_LABELS[kind],
    title,
    detail,
    rationale: cleanMultiLine(raw.rationale ?? '', 800),
    fromChat: cleanSingleLine(raw.fromChat ?? '', 120),
    model: cleanSingleLine(raw.model ?? '', 120),
    status,
    reviewedAt,
    reviewNote: cleanMultiLine(raw.reviewNote ?? '', 500),
  };
}

export function readProposalsState() {
  const { proposalsFile } = getDataPaths();
  let rawText;
  try {
    rawText = fs.readFileSync(proposalsFile, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') {
      corruptFingerprints.delete(proposalsFile);
      return { healthy: true, corrupt: false, state: { version: 1, items: [] } };
    }
    const reason = `读取失败: ${err?.message || err}`;
    const backupPath = backupCorruptFileOnce(proposalsFile, reason);
    return { healthy: false, corrupt: true, reason, backupPath, state: { version: 1, items: [] } };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText.replace(/^\uFEFF/, ''));
  } catch (err) {
    const reason = `JSON 解析失败: ${err?.message || err}`;
    const backupPath = backupCorruptFileOnce(proposalsFile, reason);
    return { healthy: false, corrupt: true, reason, backupPath, state: { version: 1, items: [] } };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.items)) {
    const reason = '文件结构异常（缺少 items 数组）';
    const backupPath = backupCorruptFileOnce(proposalsFile, reason);
    return { healthy: false, corrupt: true, reason, backupPath, state: { version: 1, items: [] } };
  }

  corruptFingerprints.delete(proposalsFile);
  const items = parsed.items.map(normalizeStoredItem).filter(Boolean);
  return {
    healthy: true,
    corrupt: false,
    state: { version: 1, items },
  };
}

export function computeProposalCounts(items = []) {
  const counts = {
    total: items.length,
    pending: 0,
    accepted: 0,
    rejected: 0,
    done: 0,
  };
  for (const item of items) {
    if (item && Object.hasOwn(counts, item.status)) {
      counts[item.status] += 1;
    }
  }
  return counts;
}

function pruneItems(items, maxTotal) {
  if (items.length <= maxTotal) return items;
  const next = [...items];
  // 优先从最旧端淘汰已归档条目（done / rejected）
  for (let i = next.length - 1; i >= 0 && next.length > maxTotal; i -= 1) {
    if (next[i].status === 'done' || next[i].status === 'rejected') {
      next.splice(i, 1);
    }
  }
  // 仍超上限则从尾部裁剪最旧条目
  if (next.length > maxTotal) {
    next.length = maxTotal;
  }
  return next;
}

export function appendProposal({
  kind = 'other',
  title = '',
  detail = '',
  rationale = '',
  fromChat = '',
  model = '',
  config = null,
} = {}) {
  const cleanTitle = cleanSingleLine(title, 80);
  const cleanDetail = cleanMultiLine(detail, 4000);
  if (!cleanTitle) return { ok: false, error: '提议标题（title）不能为空。' };
  if (!cleanDetail) return { ok: false, error: '提议详情（detail）不能为空。' };
  const normKind = normalizeKind(kind);
  const cleanRationale = cleanMultiLine(rationale, 800);
  const cleanFromChat = cleanSingleLine(fromChat, 120);
  const cleanModel = cleanSingleLine(model, 120);
  const cfg = config ? normalizeConfig(config) : readSharedConfig();
  const { proposalsFile, lockFile } = getDataPaths();

  try {
    return withFileLock(lockFile, () => {
      const readRes = readProposalsState();
      if (!readRes.healthy) {
        return {
          ok: false,
          corrupt: true,
          backupPath: readRes.backupPath,
          error: `提议箱数据文件损坏（${readRes.reason}），已备份且拒绝写入以保护原文件。`,
        };
      }
      const items = readRes.state.items;
      const dup = items.find((item) => item.status === 'pending' && item.kind === normKind && item.title === cleanTitle);
      if (dup) {
        return {
          ok: false,
          duplicate: true,
          existingId: dup.id,
          error: `已存在相同的待审提议（#${dup.id}：${dup.title}），请勿重复提交。`,
        };
      }
      const pendingCount = items.reduce((acc, item) => acc + (item.status === 'pending' ? 1 : 0), 0);
      if (pendingCount >= cfg.maxPending) {
        return {
          ok: false,
          limitReached: true,
          error: `待审提议已达上限（${pendingCount}/${cfg.maxPending}），请等待管理员审阅后再提交。`,
        };
      }

      const existingIds = new Set(items.map((item) => item.id));
      let id = crypto.randomBytes(4).toString('hex');
      while (existingIds.has(id)) {
        id = crypto.randomBytes(4).toString('hex');
      }

      const entry = {
        id,
        at: Date.now(),
        kind: normKind,
        kindLabel: KIND_LABELS[normKind],
        title: cleanTitle,
        detail: cleanDetail,
        rationale: cleanRationale,
        fromChat: cleanFromChat,
        model: cleanModel,
        status: 'pending',
        reviewedAt: null,
        reviewNote: '',
      };
      const nextItems = pruneItems([entry, ...items], cfg.maxTotal);
      atomicWriteJson(proposalsFile, { version: 1, items: nextItems });
      return { ok: true, item: entry, counts: computeProposalCounts(nextItems) };
    });
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function reviewProposal({ id = '', status = '', reviewNote = '' } = {}) {
  const cleanId = cleanSingleLine(id, 32);
  if (!cleanId) return { ok: false, error: '缺少提议 ID。' };
  const rawStatus = String(status ?? '').trim().toLowerCase();
  if (!PROPOSAL_STATUSES.includes(rawStatus)) {
    return { ok: false, error: `非法状态：${status}（仅支持 ${PROPOSAL_STATUSES.join(' / ')}）。` };
  }
  const cleanNote = cleanMultiLine(reviewNote, 500);
  const { proposalsFile, lockFile } = getDataPaths();

  try {
    return withFileLock(lockFile, () => {
      const readRes = readProposalsState();
      if (!readRes.healthy) {
        return {
          ok: false,
          corrupt: true,
          backupPath: readRes.backupPath,
          error: `提议箱数据文件损坏（${readRes.reason}），已备份且拒绝写入以保护原文件。`,
        };
      }
      const items = readRes.state.items;
      const idx = items.findIndex((item) => item.id === cleanId);
      if (idx === -1) {
        return { ok: false, error: `未找到提议 #${cleanId}。` };
      }
      const updated = {
        ...items[idx],
        status: rawStatus,
        reviewedAt: rawStatus === 'pending' ? null : Date.now(),
        reviewNote: cleanNote,
      };
      items[idx] = updated;
      atomicWriteJson(proposalsFile, { version: 1, items });
      return { ok: true, item: updated, counts: computeProposalCounts(items) };
    });
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function listProposals({ id = '', status = 'all', kind = 'all', limit = 50, truncateNotesAfter = -1 } = {}) {
  const readRes = readProposalsState();
  if (!readRes.healthy) {
    return {
      ok: false,
      healthy: false,
      corrupt: true,
      reason: readRes.reason,
      backupPath: readRes.backupPath,
      counts: computeProposalCounts([]),
      items: [],
    };
  }
  const allItems = readRes.state.items;
  const counts = computeProposalCounts(allItems);
  const cleanId = cleanSingleLine(id, 32);
  let filtered = allItems;
  if (cleanId) {
    filtered = allItems.filter((item) => item.id === cleanId);
  } else {
    const cleanStatus = String(status || 'all').trim().toLowerCase();
    if (cleanStatus && cleanStatus !== 'all' && PROPOSAL_STATUSES.includes(cleanStatus)) {
      filtered = filtered.filter((item) => item.status === cleanStatus);
    }
    const cleanKind = String(kind || 'all').trim().toLowerCase();
    if (cleanKind && cleanKind !== 'all' && PROPOSAL_KINDS.includes(cleanKind)) {
      filtered = filtered.filter((item) => item.kind === cleanKind);
    }
  }
  const safeLimit = clampInt(limit, 50, 1, 1000);
  const sliced = filtered.slice(0, safeLimit).map((item, idx) => {
    if (!cleanId && truncateNotesAfter >= 0 && idx >= truncateNotesAfter && item.reviewNote.length > 160) {
      return { ...item, reviewNote: `${item.reviewNote.slice(0, 160)}…` };
    }
    return item;
  });
  return {
    ok: true,
    healthy: true,
    corrupt: false,
    counts,
    items: sliced,
  };
}

function readSeenMap(seenFile) {
  try {
    if (fs.existsSync(seenFile)) {
      const parsed = JSON.parse(fs.readFileSync(seenFile, 'utf8').replace(/^\uFEFF/, ''));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {}
  return {};
}

function pruneSeenMap(map) {
  const entries = Object.entries(map).filter(([k, v]) => k && Number.isFinite(Number(v)));
  if (entries.length <= MAX_SEEN_SESSIONS) {
    return Object.fromEntries(entries.map(([k, v]) => [k, Math.round(Number(v))]));
  }
  entries.sort((a, b) => Number(b[1]) - Number(a[1]));
  return Object.fromEntries(entries.slice(0, MAX_SEEN_SESSIONS).map(([k, v]) => [k, Math.round(Number(v))]));
}

export function takeProposalReplyNotice(sessionKey) {
  const key = String(sessionKey || '').trim();
  if (!key) return null;
  const readRes = readProposalsState();
  if (!readRes.healthy) return null;

  const repliedItems = readRes.state.items.filter(
    (item) => REPLIED_STATUSES.includes(item.status) && Number(item.reviewedAt) > 0,
  );
  const top = repliedItems.reduce((max, item) => Math.max(max, Number(item.reviewedAt) || 0), 0);

  const { seenFile, seenLockFile } = getDataPaths();
  try {
    return withFileLock(seenLockFile, () => {
      const seenMap = readSeenMap(seenFile);
      if (!Object.hasOwn(seenMap, key)) {
        seenMap[key] = top;
        try {
          atomicWriteJson(seenFile, pruneSeenMap(seenMap));
        } catch {}
        return null;
      }

      const prev = Number(seenMap[key]) || 0;
      const fresh = repliedItems.filter((item) => Number(item.reviewedAt) > prev);
      if (!fresh.length) return null;

      seenMap[key] = Math.max(prev, top);
      try {
        atomicWriteJson(seenFile, pruneSeenMap(seenMap));
      } catch {}
      return { count: fresh.length, lastAt: Math.max(prev, top) };
    }, { timeoutMs: 500, staleMs: 3000 });
  } catch {
    return null;
  }
}
