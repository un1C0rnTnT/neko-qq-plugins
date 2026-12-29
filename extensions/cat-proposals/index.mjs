import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProposalsPanelHtml } from './panel.mjs';
import {
  KIND_LABELS,
  appendProposal,
  getDataPaths,
  listProposals,
  normalizeConfig,
  readSharedConfig,
  resolveRealHomeDir,
  reviewProposal,
  takeProposalReplyNotice,
  writeSharedConfig,
} from './agy-plugin/scripts/proposals-store.mjs';

const EXT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED_AGY_PLUGIN_DIR = path.join(EXT_DIR, 'agy-plugin');
const MCP_SERVER_ALLOW_KEY = 'cat-proposals_proposals';
const PLUGIN_VERSION = '1.0.0';

function copyDirRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      count += copyDirRecursive(srcPath, dstPath);
    } else if (ent.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

export function formatReplyNoticeLine(count) {
  const safeCount = Math.max(1, Math.round(Number(count) || 0));
  return `（提醒）你有 ${safeCount} 条改进提议已被回复，可用 get_my_proposals 查看，不想看不用管。`;
}

export function createCatProposalsExtension(deps = {}) {
  const realHome = deps.realHome || resolveRealHomeDir();
  const targetAgyPluginDir = deps.targetAgyPluginDir
    || path.join(realHome, '.gemini', 'config', 'plugins', 'cat-proposals');
  const hostConfigPath = deps.hostConfigPath
    || path.join(realHome, '.gemini', 'agy-hakimipara', 'config.json');

  function getEffectiveConfig(ctxCfg) {
    if (ctxCfg && typeof ctxCfg === 'object') {
      return normalizeConfig({ ...readSharedConfig(), ...ctxCfg });
    }
    return readSharedConfig();
  }

  function inspectEnvironment() {
    const installedManifest = readJsonSafe(path.join(targetAgyPluginDir, 'plugin.json'));
    const hostCfg = readJsonSafe(hostConfigPath);
    const allowedList = Array.isArray(hostCfg?.security?.allowedExternalMcpServers)
      ? hostCfg.security.allowedExternalMcpServers
      : [];
    const mcpAllowed = allowedList.includes(MCP_SERVER_ALLOW_KEY);
    const listRes = listProposals({ status: 'all', limit: 1000 });
    return {
      installed: Boolean(installedManifest),
      installedVersion: installedManifest?.version || '',
      targetAgyPluginDir,
      hostConfigPath,
      mcpAllowed,
      mcpAllowKey: MCP_SERVER_ALLOW_KEY,
      storeHealthy: listRes.healthy,
      corruptReason: listRes.reason || '',
      backupPath: listRes.backupPath || '',
      counts: listRes.counts,
      dataDir: getDataPaths().dataDir,
    };
  }

  return {
    menuGroup: '实用工具',
    menuAliases: ['提议箱', '提案'],
    menuCommands: [
      {
        cmd: '/提议状态',
        usage: '/提议状态',
        desc: '查看改进提议箱各状态统计与最近待审标题（仅管理员）',
        scope: 'all',
        ownerOnly: true,
      },
    ],

    settings: [
      {
        key: 'enabled',
        label: '允许提交新改进提议',
        type: 'boolean',
        default: true,
        description: '关闭后仅拒绝新提交，历史记录与控制台审阅仍可正常使用。',
      },
      {
        key: 'allowInGroup',
        label: '允许在群聊中提交改进提议',
        type: 'boolean',
        default: true,
        description: '关闭后仅主人私聊与桌面端可提交新提议。',
      },
      {
        key: 'wakeNoticeScope',
        label: '新回复唤醒提醒范围',
        type: 'select',
        default: 'owner_private',
        options: [
          { value: 'owner_private', label: '仅主人私聊提醒（推荐，不向群聊泄露元信息）' },
          { value: 'all', label: '所有会话各自按高水位提醒' },
        ],
        description: '管理员审批提议后，下一次对应会话唤醒时注入一条 ≤55 字的轻提醒。',
      },
      {
        key: 'maxPending',
        label: '待审提议积压上限',
        type: 'number',
        default: 50,
        min: 5,
        max: 200,
        step: 5,
        description: '待审数量达到该上限时拒绝新提交，防止队列无限堆积。',
      },
      {
        key: 'maxTotal',
        label: '历史提议总保留上限',
        type: 'number',
        default: 300,
        min: 50,
        max: 1000,
        step: 50,
        description: '超过上限时优先淘汰最旧的已实现/不采纳归档记录。',
      },
      {
        key: 'ownerQq',
        label: '可选：锁定主人 QQ 号',
        type: 'text',
        default: '',
        placeholder: '留空则由控制台识别主人私聊',
        description: '当关闭群聊提交时，用于在 MCP 侧进一步锁定仅该 QQ 私聊可提交。',
      },
    ],

    onConfigChange: async ({ config }) => {
      writeSharedConfig(config || {});
    },

    commands: {
      '/提议状态': async ({ isOwner, config, getConfig }) => {
        if (isOwner !== true) {
          return { handled: true, reply: '仅管理员可查看改进提议状态。' };
        }
        const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
        const res = listProposals({ status: 'all', limit: 1000 });
        const lines = [];
        if (!res.healthy) {
          lines.push(`⚠️ 数据文件损坏：${res.reason}${res.backupPath ? `（已备份至 ${res.backupPath}）` : ''}`);
        }
        lines.push(`【猫猫改进提议箱】开关：${cfg.enabled ? '开启' : '关闭'} · 群聊提交：${cfg.allowInGroup ? '允许' : '禁止'} · 提醒范围：${cfg.wakeNoticeScope === 'all' ? '全部会话' : '仅主人私聊'}`);
        lines.push(`统计：待审 ${res.counts.pending}/${cfg.maxPending} · 已采纳 ${res.counts.accepted} · 已实现 ${res.counts.done} · 不采纳 ${res.counts.rejected} · 总计 ${res.counts.total}`);
        const recentPending = res.items.filter((item) => item.status === 'pending').slice(0, 5);
        if (recentPending.length > 0) {
          lines.push('最近待审：');
          for (const item of recentPending) {
            lines.push(`- [${KIND_LABELS[item.kind] || item.kind}] #${item.id} ${item.title}`);
          }
        } else if (res.healthy) {
          lines.push('当前没有待审提议。');
        }
        return { handled: true, reply: lines.join('\n') };
      },
    },

    hooks: {
      onBeforeWake: async ({ sessionKey, reason, isOwnerSession, config, getConfig }) => {
        const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
        const key = String(sessionKey || '').trim();
        const blocks = [];

        if (reason === 'bootstrap') {
          const canSubmit = cfg.enabled && (cfg.allowInGroup || /^qq:private:/i.test(key) && isOwnerSession === true);
          const sessionHint = key ? `调用时请透传 sessionKey="${key}"。` : '';
          blocks.push(
            canSubmit
              ? `【改进提议箱】MCP 服务 ${MCP_SERVER_ALLOW_KEY} 提供 submit_proposal（提交建议，仅进待审不自动生效）与 get_my_proposals（只读查询回复）。${sessionHint}仅在确有重要改进点时使用，提交后无需刻意播报。`
              : `【改进提议箱】MCP 服务 ${MCP_SERVER_ALLOW_KEY} 提供 get_my_proposals（只读查询提议记录与回复）。当前会话未开放提交新提议。`,
          );
        }

        const allowNotice = key && (
          cfg.wakeNoticeScope === 'all'
          || (isOwnerSession === true && /^qq:private:/i.test(key))
        );
        if (allowNotice) {
          const notice = takeProposalReplyNotice(key);
          if (notice && notice.count > 0) {
            blocks.push(formatReplyNoticeLine(notice.count));
          }
        }

        if (!blocks.length) return { skip: false };
        return { skip: false, extraPrompt: blocks.join('\n\n') };
      },
    },

    setupGuide: async ({ config, getConfig }) => {
      const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
      const env = inspectEnvironment();
      return {
        title: '猫猫改进提议箱（只提不改）',
        summary: '提供双端共享的改进提议队列：猫猫可通过 MCP 工具提交建议或查看回执，管理员在下方审阅台审批状态与备注，绝不会自动改动配置、人设或代码。',
        notice: `提醒策略：${cfg.wakeNoticeScope === 'all' ? '全部会话按高水位提醒' : '仅主人私聊轻提醒'} ｜ 共享目录：${env.dataDir}`,
        panelAction: 'renderPanel',
        panelTitle: '改进提议审阅台',
        panelHeight: 740,
        checks: [
          {
            id: 'agy-plugin',
            label: '配套 AGY MCP 插件',
            status: env.installed ? (env.installedVersion === PLUGIN_VERSION ? 'ok' : 'warn') : 'missing',
            detail: env.installed
              ? `已安装 v${env.installedVersion} -> ${env.targetAgyPluginDir}`
              : '尚未安装至 ~/.gemini/config/plugins/cat-proposals',
            actionId: 'installAgyPlugin',
            actionLabel: env.installed ? '重新同步安装' : '一键安装',
          },
          {
            id: 'mcp-allowlist',
            label: '宿主外部 MCP 放行',
            status: env.mcpAllowed ? 'ok' : 'warn',
            detail: env.mcpAllowed
              ? `已包含 "${MCP_SERVER_ALLOW_KEY}"`
              : `请将 "${MCP_SERVER_ALLOW_KEY}" 加入 config.json 的 security.allowedExternalMcpServers`,
          },
          {
            id: 'store-health',
            label: '数据文件健康状态',
            status: env.storeHealthy ? 'ok' : 'error',
            detail: env.storeHealthy
              ? 'proposals.json 正常'
              : `已损坏：${env.corruptReason}${env.backupPath ? `（备份：${env.backupPath}）` : ''}`,
          },
          {
            id: 'queue-counts',
            label: '当前提议队列',
            status: 'info',
            detail: `待审 ${env.counts.pending} / ${cfg.maxPending} · 已采纳 ${env.counts.accepted} · 已实现 ${env.counts.done} · 总计 ${env.counts.total}`,
          },
        ],
      };
    },

    actions: {
      installAgyPlugin: {
        label: '一键安装配套 AGY 插件 (cat-proposals)',
        description: '将随包附带的 agy-plugin/ 安装至 ~/.gemini/config/plugins/cat-proposals 并同步共享配置。',
        run: async ({ config, getConfig }) => {
          if (!fs.existsSync(BUNDLED_AGY_PLUGIN_DIR)) {
            return { ok: false, error: '未找到随包附带的 agy-plugin 目录。' };
          }
          const filesCopied = copyDirRecursive(BUNDLED_AGY_PLUGIN_DIR, targetAgyPluginDir);
          const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
          const shared = writeSharedConfig(cfg);
          return {
            ok: true,
            installedTo: targetAgyPluginDir,
            filesCopied,
            sharedConfig: shared,
            nextStep: `请在 config.json 的 security.allowedExternalMcpServers 中加入 "${MCP_SERVER_ALLOW_KEY}"，并重启/重载 Antigravity 使 MCP 工具生效。`,
          };
        },
      },

      checkStatus: {
        label: '检查安装与队列状态',
        description: '查看配套插件安装态、MCP 放行态、各状态计数与共享数据目录。',
        run: async ({ config, getConfig }) => ({
          ok: true,
          config: getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config),
          ...inspectEnvironment(),
        }),
      },

      renderPanel: {
        label: '渲染改进提议审阅台',
        hidden: true,
        run: async () => ({ ok: true, html: buildProposalsPanelHtml() }),
      },

      listProposals: {
        label: '列出提议记录',
        hidden: true,
        run: async ({ payload, config, getConfig }) => {
          const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
          const res = listProposals({
            id: payload?.id || '',
            status: payload?.status || 'all',
            kind: payload?.kind || 'all',
            limit: payload?.limit || 1000,
          });
          return {
            ...res,
            config: cfg,
          };
        },
      },

      reviewProposal: {
        label: '审阅提议',
        hidden: true,
        run: async ({ payload }) => reviewProposal({
          id: payload?.id || '',
          status: payload?.status || '',
          reviewNote: payload?.reviewNote || '',
        }),
      },

      createManualProposal: {
        label: '手动创建提议',
        hidden: true,
        run: async ({ payload, config, getConfig }) => {
          const cfg = getEffectiveConfig(typeof getConfig === 'function' ? getConfig() : config);
          return appendProposal({
            kind: payload?.kind || 'other',
            title: payload?.title || '',
            detail: payload?.detail || '',
            rationale: payload?.rationale || '',
            fromChat: 'console-manual',
            config: cfg,
          });
        },
      },
    },
  };
}

export default createCatProposalsExtension();
