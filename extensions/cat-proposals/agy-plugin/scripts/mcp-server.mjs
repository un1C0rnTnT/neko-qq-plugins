/**
 * 猫猫改进提议箱 MCP Server（零外部依赖，纯 Node.js stdio JSON-RPC 2.0）
 * 暴露 2 个工具：submit_proposal / get_my_proposals
 */
import readline from 'node:readline';
import {
  KIND_LABELS,
  PROPOSAL_KINDS,
  PROPOSAL_STATUSES,
  STATUS_LABELS,
  appendProposal,
  checkSubmitPermission,
  listProposals,
  readSharedConfig,
} from './proposals-store.mjs';

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'submit_proposal',
    description: '向管理员待审区提交一条改进提议（记忆/人设/功能/底层代码/其他）。严格只提不改，不会自动修改任何配置、人设或代码；也无需在聊天里刻意播报流程。',
    inputSchema: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: [...PROPOSAL_KINDS],
          description: '提议分类：memory（记忆）、persona（人设）、feature（功能）、code（底层/代码）、other（其他）。',
        },
        title: {
          type: 'string',
          description: '简短标题（单行，必填，最多 80 字符）。',
        },
        detail: {
          type: 'string',
          description: '提议详细内容（保留换行，必填，最多 4000 字符）。',
        },
        rationale: {
          type: 'string',
          description: '可选：为什么建议这样做、解决了什么问题（最多 800 字符）。',
        },
        sessionKey: {
          type: 'string',
          description: '可选：在 QQ 会话中调用时请透传当前 sessionKey（例如 qq:private:123456 或 qq:group:123456）；桌面端可省略。',
        },
        model: {
          type: 'string',
          description: '可选：提交时使用的模型名称说明（最多 120 字符）。',
        },
      },
      required: ['kind', 'title', 'detail'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_my_proposals',
    description: '只读查询改进提议箱中的历史记录、各状态计数与管理员审阅备注。支持按 id 单查或按状态筛选。',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: '可选：指定查询某条提议的 8 位 ID；传 id 时返回完整审阅备注。',
        },
        status: {
          type: 'string',
          enum: ['all', ...PROPOSAL_STATUSES],
          description: '可选：按状态筛选（all / pending / accepted / rejected / done），默认 all。',
        },
        limit: {
          type: 'integer',
          description: '可选：最多返回条数（默认 50，最大 100）。',
        },
      },
      additionalProperties: false,
    },
  },
];

function invokeTool(name, args = {}) {
  if (name === 'submit_proposal') {
    const cfg = readSharedConfig();
    const perm = checkSubmitPermission(args.sessionKey || '', cfg);
    if (!perm.allowed) {
      return {
        isError: true,
        content: [{ type: 'text', text: perm.reason }],
      };
    }
    const res = appendProposal({
      kind: args.kind,
      title: args.title,
      detail: args.detail,
      rationale: args.rationale,
      fromChat: perm.fromChat,
      model: args.model,
      config: cfg,
    });
    if (!res.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: res.error }],
        structuredContent: res,
      };
    }
    const payload = {
      saved: true,
      id: res.item.id,
      kindLabel: res.item.kindLabel,
      note: '已进入管理员待审区，不会自动生效；也无需在聊天里刻意播报。',
    };
    return {
      content: [{ type: 'text', text: `已提交提议 #${payload.id}（${payload.kindLabel}）：${res.item.title}\n${payload.note}` }],
      structuredContent: payload,
    };
  }

  if (name === 'get_my_proposals') {
    const limit = Math.min(100, Math.max(1, Math.round(Number(args.limit) || 50)));
    const res = listProposals({
      id: args.id || '',
      status: args.status || 'all',
      limit,
      truncateNotesAfter: args.id ? -1 : 5,
    });
    if (!res.healthy) {
      const msg = `提议箱数据文件损坏（${res.reason}），请管理员检查修复${res.backupPath ? `（已备份至 ${res.backupPath}）` : ''}。`;
      return {
        isError: true,
        content: [{ type: 'text', text: msg }],
        structuredContent: res,
      };
    }
    const hint = '提示：accepted 表示管理员已采纳待办，done 表示已实现，rejected 表示不采纳，pending 表示尚未审阅。列表前 5 条或按 id 单查包含完整 reviewNote，其余截断至 160 字。';
    const lines = [
      `提议箱统计：待审 ${res.counts.pending} · 已采纳 ${res.counts.accepted} · 已实现 ${res.counts.done} · 不采纳 ${res.counts.rejected} · 总计 ${res.counts.total}`,
    ];
    if (!res.items.length) {
      lines.push('当前筛选条件下没有提议记录。');
    } else {
      for (const item of res.items) {
        const sLabel = STATUS_LABELS[item.status] || item.status;
        const kLabel = KIND_LABELS[item.kind] || item.kind;
        lines.push(`- #${item.id} [${kLabel} · ${sLabel}] ${item.title}${item.reviewNote ? ` | 备注：${item.reviewNote}` : ''}`);
      }
    }
    lines.push(hint);
    return {
      content: [{ type: 'text', text: lines.join('\n') }],
      structuredContent: {
        counts: res.counts,
        hint,
        items: res.items,
      },
    };
  }

  return { isError: true, content: [{ type: 'text', text: `未知工具：${name}` }] };
}

function dispatch(req) {
  const method = req?.method;
  const params = req?.params || {};
  if (method === 'initialize') {
    const pv = params.protocolVersion;
    return {
      protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(pv) ? pv : SUPPORTED_PROTOCOL_VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'cat-proposals', version: '1.0.0' },
    };
  }
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: TOOLS };
  if (method === 'tools/call') return invokeTool(params.name, params.arguments || {});
  const err = new Error(`Method not found: ${method}`);
  err.code = -32601;
  throw err;
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: String(err?.message || err) } })}\n`);
    return;
  }
  if (req.id === undefined || req.id === null) return;
  try {
    const result = dispatch(req);
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: req.id, result })}\n`);
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: req.id, error: { code: err?.code || -32000, message: String(err?.message || err) } })}\n`);
  }
});
