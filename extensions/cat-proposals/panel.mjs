export function buildProposalsPanelHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>猫猫改进提议审阅台</title>
<style>
  :root {
    --bg: #11161d;
    --surface: #18202a;
    --surface-2: #1f2a37;
    --border: rgba(148, 163, 184, 0.18);
    --text: #e5edf5;
    --muted: #93a4b8;
    --accent: #38bdf8;
    --amber: #f59e0b;
    --green: #22c55e;
    --red: #ef4444;
    --slate: #64748b;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px;
    background: var(--bg);
    color: var(--text);
    font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  .topbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 12px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
  }
  .chip.pending { border-color: rgba(245, 158, 11, 0.45); color: #fcd34d; }
  .chip.accepted { border-color: rgba(56, 189, 248, 0.45); color: #7dd3fc; }
  .chip.done { border-color: rgba(34, 197, 94, 0.45); color: #86efac; }
  .chip.rejected { border-color: rgba(148, 163, 184, 0.35); color: var(--muted); }
  .chip.flag-on { border-color: rgba(34, 197, 94, 0.4); color: #86efac; }
  .chip.flag-off { border-color: rgba(239, 68, 68, 0.45); color: #fca5a5; }
  .actions-bar { display: flex; gap: 6px; flex-wrap: wrap; }
  button {
    cursor: pointer;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12px;
    transition: opacity 0.15s, border-color 0.15s;
  }
  button:hover:not(:disabled) { border-color: var(--accent); }
  button:disabled { opacity: 0.48; cursor: not-allowed; }
  button.primary { background: rgba(56, 189, 248, 0.18); border-color: rgba(56, 189, 248, 0.5); color: #bae6fd; }
  button.ok { background: rgba(34, 197, 94, 0.16); border-color: rgba(34, 197, 94, 0.5); color: #bbf7d0; }
  button.warn { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.45); color: #fde68a; }
  button.danger { background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.45); color: #fecaca; }
  .notice {
    font-size: 12px;
    color: var(--muted);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 7px 10px;
    margin-bottom: 10px;
  }
  .corrupt-banner {
    display: none;
    background: rgba(239, 68, 68, 0.14);
    border: 1px solid rgba(239, 68, 68, 0.55);
    color: #fecaca;
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 10px;
    font-size: 12px;
    word-break: break-all;
  }
  .manual-box {
    display: none;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 12px;
  }
  .manual-box.open { display: block; }
  .form-row { display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
  input, select, textarea {
    background: #0d1218;
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 6px;
    padding: 6px 8px;
    font: inherit;
    font-size: 12px;
  }
  input:focus, select:focus, textarea:focus { outline: none; border-color: var(--accent); }
  textarea { width: 100%; resize: vertical; }
  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; }
  .tab {
    padding: 4px 10px;
    border-radius: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--muted);
  }
  .tab.active {
    background: rgba(56, 189, 248, 0.18);
    border-color: rgba(56, 189, 248, 0.55);
    color: #e0f2fe;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    margin-bottom: 10px;
  }
  .card-head {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }
  .card-title-wrap { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .card-title { font-weight: 600; font-size: 14px; color: #f1f5f9; word-break: break-word; }
  .badge {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 5px;
    font-size: 11px;
    background: rgba(148, 163, 184, 0.16);
    color: #cbd5e1;
  }
  .badge.kind-memory { background: rgba(168, 85, 247, 0.2); color: #e9d5ff; }
  .badge.kind-persona { background: rgba(236, 72, 153, 0.2); color: #fbcfe8; }
  .badge.kind-feature { background: rgba(56, 189, 248, 0.2); color: #bae6fd; }
  .badge.kind-code { background: rgba(245, 158, 11, 0.2); color: #fde68a; }
  .badge.status-pending { background: rgba(245, 158, 11, 0.2); color: #fde68a; }
  .badge.status-accepted { background: rgba(56, 189, 248, 0.2); color: #bae6fd; }
  .badge.status-done { background: rgba(34, 197, 94, 0.2); color: #bbf7d0; }
  .badge.status-rejected { background: rgba(100, 116, 139, 0.25); color: #cbd5e1; }
  .meta { font-size: 11px; color: var(--muted); }
  .detail {
    white-space: pre-wrap;
    word-break: break-word;
    background: rgba(13, 18, 24, 0.65);
    border: 1px solid rgba(148, 163, 184, 0.12);
    border-radius: 6px;
    padding: 8px 10px;
    margin: 6px 0;
  }
  .rationale {
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 12px;
    color: var(--muted);
    padding: 4px 8px;
    border-left: 2px solid rgba(56, 189, 248, 0.45);
    margin: 6px 0;
  }
  .review-prev {
    font-size: 12px;
    color: #cbd5e1;
    white-space: pre-wrap;
    word-break: break-word;
    margin: 6px 0;
  }
  .review-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-top: 6px;
  }
  details.backlog {
    margin-top: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: rgba(24, 32, 42, 0.55);
    padding: 8px 10px;
  }
  details.backlog summary {
    cursor: pointer;
    font-weight: 600;
    color: #7dd3fc;
    margin-bottom: 6px;
    user-select: none;
  }
  .empty {
    text-align: center;
    color: var(--muted);
    padding: 20px 10px;
    background: var(--surface);
    border: 1px dashed var(--border);
    border-radius: 8px;
  }
  .toast {
    display: none;
    font-size: 12px;
    margin-bottom: 8px;
    padding: 6px 10px;
    border-radius: 6px;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.4);
    color: #e0f2fe;
  }
  .toast.err {
    background: rgba(239, 68, 68, 0.14);
    border-color: rgba(239, 68, 68, 0.5);
    color: #fecaca;
  }
</style>
</head>
<body>
  <div class="topbar">
    <div class="chips" id="statusChips"></div>
    <div class="actions-bar">
      <button id="toggleManualBtn" class="primary">手动记一条</button>
      <button id="refreshBtn">刷新</button>
    </div>
  </div>

  <div class="notice">提案仅作记录，不会自动生效；审批动作只更新队列状态与备注，绝不会修改系统配置、人设或代码。</div>
  <div class="corrupt-banner" id="corruptBanner"></div>
  <div class="toast" id="toastBox"></div>

  <div class="manual-box" id="manualBox">
    <div class="form-row">
      <select id="mKind">
        <option value="feature">功能</option>
        <option value="memory">记忆</option>
        <option value="persona">人设</option>
        <option value="code">底层/代码</option>
        <option value="other">其他</option>
      </select>
      <input id="mTitle" maxlength="80" placeholder="标题（必填，≤80 字）" style="flex:1;min-width:180px;">
    </div>
    <textarea id="mDetail" rows="3" maxlength="4000" placeholder="详细内容（必填，支持多行，≤4000 字）"></textarea>
    <div style="height:6px;"></div>
    <textarea id="mRationale" rows="2" maxlength="800" placeholder="理由说明（可选，≤800 字）"></textarea>
    <div class="review-actions">
      <button id="mSubmitBtn" class="ok">提交至待审区</button>
      <button id="mCancelBtn">收起</button>
    </div>
  </div>

  <div class="filter-bar">
    <div class="tabs" id="statusTabs">
      <button class="tab active" data-status="pending">待审</button>
      <button class="tab" data-status="accepted">已采纳</button>
      <button class="tab" data-status="done">已实现</button>
      <button class="tab" data-status="rejected">不采纳</button>
      <button class="tab" data-status="all">全部</button>
    </div>
    <select id="kindFilter">
      <option value="all">全部分类</option>
      <option value="memory">记忆</option>
      <option value="persona">人设</option>
      <option value="feature">功能</option>
      <option value="code">底层/代码</option>
      <option value="other">其他</option>
    </select>
  </div>

  <div id="listRoot"></div>

<script>
let seq = 0;
const pendingCalls = new Map();
let activeStatus = 'pending';
let activeKind = 'all';
let acceptedBacklogOpen = false;
let lastData = null;

window.addEventListener('message', (ev) => {
  const d = ev.data || {};
  if (d.type === 'hakimi-ext-result' && pendingCalls.has(d.reqId)) {
    const fn = pendingCalls.get(d.reqId);
    pendingCalls.delete(d.reqId);
    fn(d);
  }
});

function callAction(action, payload = {}) {
  return new Promise((resolve) => {
    const reqId = 'cp_' + (++seq);
    pendingCalls.set(reqId, resolve);
    window.parent.postMessage({ type: 'hakimi-ext-action', reqId, action, payload }, '*');
  });
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function fmtTime(ms) {
  if (!ms) return '-';
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return '-';
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

const STATUS_LABEL = {
  pending: '待审',
  accepted: '已采纳',
  done: '已实现',
  rejected: '不采纳',
};

function showToast(msg, isErr = false) {
  const el = document.getElementById('toastBox');
  el.textContent = msg;
  el.className = 'toast' + (isErr ? ' err' : '');
  el.style.display = 'block';
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.style.display = 'none'; }, 3500);
}

function renderCard(item, corrupt) {
  const disabledAttr = corrupt ? ' disabled' : '';
  const btns = [];
  if (item.status === 'pending') {
    btns.push('<button class="primary" data-act="review" data-id="' + esc(item.id) + '" data-next="accepted"' + disabledAttr + '>采纳（待办）</button>');
    btns.push('<button class="danger" data-act="review" data-id="' + esc(item.id) + '" data-next="rejected"' + disabledAttr + '>不采纳</button>');
    btns.push('<button class="ok" data-act="review" data-id="' + esc(item.id) + '" data-next="done"' + disabledAttr + '>标为已实现</button>');
  } else if (item.status === 'accepted') {
    btns.push('<button class="ok" data-act="review" data-id="' + esc(item.id) + '" data-next="done"' + disabledAttr + '>标记已实现</button>');
    btns.push('<button class="warn" data-act="review" data-id="' + esc(item.id) + '" data-next="pending"' + disabledAttr + '>撤回待审</button>');
    btns.push('<button class="danger" data-act="review" data-id="' + esc(item.id) + '" data-next="rejected"' + disabledAttr + '>不采纳</button>');
  } else {
    btns.push('<button class="warn" data-act="review" data-id="' + esc(item.id) + '" data-next="pending"' + disabledAttr + '>重新打开（放回待审）</button>');
  }
  const prevMeta = item.reviewedAt
    ? '<div class="meta">上次审阅：' + esc(fmtTime(item.reviewedAt)) + '</div>'
    : '';
  const prevNote = item.reviewNote
    ? '<div class="review-prev"><b>上次备注：</b>' + esc(item.reviewNote) + '</div>'
    : '';
  const rationaleHtml = item.rationale
    ? '<div class="rationale"><b>理由：</b>' + esc(item.rationale) + '</div>'
    : '';
  return '<div class="card" data-card="' + esc(item.id) + '">'
    + '<div class="card-head">'
    + '<div class="card-title-wrap">'
    + '<span class="badge kind-' + esc(item.kind) + '">' + esc(item.kindLabel || item.kind) + '</span>'
    + '<span class="badge status-' + esc(item.status) + '">' + esc(STATUS_LABEL[item.status] || item.status) + '</span>'
    + '<span class="card-title">' + esc(item.title) + '</span>'
    + '</div>'
    + '<div class="meta">#' + esc(item.id) + ' · ' + esc(fmtTime(item.at)) + (item.fromChat ? ' · ' + esc(item.fromChat) : '') + '</div>'
    + '</div>'
    + '<div class="detail">' + esc(item.detail) + '</div>'
    + rationaleHtml
    + prevMeta
    + prevNote
    + '<textarea rows="2" maxlength="500" data-note="' + esc(item.id) + '" placeholder="给猫猫的审阅备注（可选，≤500 字）"' + disabledAttr + '>' + esc(item.reviewNote || '') + '</textarea>'
    + '<div class="review-actions">' + btns.join('') + '</div>'
    + '</div>';
}

function render(data) {
  lastData = data;
  const counts = data.counts || { total: 0, pending: 0, accepted: 0, done: 0, rejected: 0 };
  const cfg = data.config || {};
  const chips = [
    '<span class="chip pending">待审 ' + (counts.pending || 0) + '</span>',
    '<span class="chip accepted">已采纳 ' + (counts.accepted || 0) + '</span>',
    '<span class="chip done">已实现 ' + (counts.done || 0) + '</span>',
    '<span class="chip rejected">不采纳 ' + (counts.rejected || 0) + '</span>',
    '<span class="chip ' + (cfg.enabled === false ? 'flag-off' : 'flag-on') + '">提议箱：' + (cfg.enabled === false ? '已关' : '已开') + '</span>',
    '<span class="chip ' + (cfg.allowInGroup === false ? 'flag-off' : 'flag-on') + '">群聊：' + (cfg.allowInGroup === false ? '禁用' : '允许') + '</span>',
  ];
  document.getElementById('statusChips').innerHTML = chips.join('');

  const corrupt = Boolean(data.corrupt);
  const banner = document.getElementById('corruptBanner');
  if (corrupt) {
    banner.style.display = 'block';
    banner.textContent = '数据文件损坏：' + (data.reason || '未知错误')
      + (data.backupPath ? '（已备份至 ' + data.backupPath + '）' : '')
      + '。已禁用审批写入以保护原文件，请修复或移走损坏文件后刷新。';
  } else {
    banner.style.display = 'none';
  }
  document.getElementById('mSubmitBtn').disabled = corrupt;

  const allItems = Array.isArray(data.items) ? data.items : [];
  const byKind = activeKind === 'all' ? allItems : allItems.filter((it) => it.kind === activeKind);
  const root = document.getElementById('listRoot');

  if (activeStatus === 'pending') {
    const pendingList = byKind.filter((it) => it.status === 'pending');
    const acceptedList = byKind.filter((it) => it.status === 'accepted');
    let html = pendingList.length
      ? pendingList.map((it) => renderCard(it, corrupt)).join('')
      : '<div class="empty">当前没有待审提议。</div>';
    if (acceptedList.length > 0) {
      html += '<details class="backlog" id="acceptedBacklog"' + (acceptedBacklogOpen ? ' open' : '') + '>'
        + '<summary>已采纳待办（' + acceptedList.length + ' 条）</summary>'
        + acceptedList.map((it) => renderCard(it, corrupt)).join('')
        + '</details>';
    }
    root.innerHTML = html;
    const det = document.getElementById('acceptedBacklog');
    if (det) {
      det.addEventListener('toggle', () => { acceptedBacklogOpen = det.open; });
    }
  } else {
    const filtered = activeStatus === 'all' ? byKind : byKind.filter((it) => it.status === activeStatus);
    root.innerHTML = filtered.length
      ? filtered.map((it) => renderCard(it, corrupt)).join('')
      : '<div class="empty">当前筛选条件下没有提议记录。</div>';
  }

  root.querySelectorAll('button[data-act="review"]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-id');
      const nextStatus = btn.getAttribute('data-next');
      const card = btn.closest('.card');
      const noteEl = card ? card.querySelector('textarea[data-note]') : null;
      const reviewNote = noteEl ? noteEl.value : '';
      if (card) card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      const res = await callAction('reviewProposal', { id, status: nextStatus, reviewNote });
      if (res.ok && res.result && res.result.ok !== false) {
        showToast('已更新 #' + id + ' -> ' + (STATUS_LABEL[nextStatus] || nextStatus));
        await load();
      } else {
        const msg = (res.result && res.result.error) || res.error || '更新失败';
        showToast(msg, true);
        if (card) card.querySelectorAll('button').forEach((b) => { b.disabled = corrupt; });
      }
    };
  });
}

async function load() {
  const res = await callAction('listProposals', { status: 'all', kind: 'all', limit: 1000 });
  if (res.ok && res.result) {
    render(res.result);
  } else {
    showToast('加载失败：' + (res.error || '未知错误'), true);
  }
}

document.getElementById('statusTabs').querySelectorAll('button.tab').forEach((btn) => {
  btn.onclick = () => {
    activeStatus = btn.getAttribute('data-status');
    document.getElementById('statusTabs').querySelectorAll('button.tab').forEach((b) => b.classList.toggle('active', b === btn));
    if (lastData) render(lastData);
  };
});

document.getElementById('kindFilter').onchange = (ev) => {
  activeKind = ev.target.value || 'all';
  if (lastData) render(lastData);
};

document.getElementById('refreshBtn').onclick = load;
document.getElementById('toggleManualBtn').onclick = () => {
  document.getElementById('manualBox').classList.toggle('open');
};
document.getElementById('mCancelBtn').onclick = () => {
  document.getElementById('manualBox').classList.remove('open');
};
document.getElementById('mSubmitBtn').onclick = async () => {
  const btn = document.getElementById('mSubmitBtn');
  const kind = document.getElementById('mKind').value;
  const title = document.getElementById('mTitle').value;
  const detail = document.getElementById('mDetail').value;
  const rationale = document.getElementById('mRationale').value;
  btn.disabled = true;
  const res = await callAction('createManualProposal', { kind, title, detail, rationale });
  btn.disabled = Boolean(lastData && lastData.corrupt);
  if (res.ok && res.result && res.result.ok !== false) {
    document.getElementById('mTitle').value = '';
    document.getElementById('mDetail').value = '';
    document.getElementById('mRationale').value = '';
    document.getElementById('manualBox').classList.remove('open');
    showToast('已新建待审提议 #' + (res.result.item ? res.result.item.id : ''));
    await load();
  } else {
    showToast((res.result && res.result.error) || res.error || '提交失败', true);
  }
};

load();
</script>
</body>
</html>`;
}
