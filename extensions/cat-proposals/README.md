# 猫猫改进提议箱（cat-proposals）

严格**只提不改**的改进提议箱扩展：允许猫猫在 QQ 或桌面端提交记忆、人设、功能或底层代码方面的改进建议，并查询管理员审阅备注；所有提议仅进入待审队列，绝不自动修改系统配置、人设或代码。

## 组件结构

- QQ 扩展入口：`index.mjs`（含 `/提议状态` 管理员指令、`onBeforeWake` 引导与 ≤55 字轻提醒、`setupGuide` 健康自检与动作）
- 审阅台面板：`panel.mjs`（自包含 HTML，零外链，`postMessage` 物理隔离 Token）
- 随包 AGY MCP 插件：`agy-plugin/`（`plugin.json`、`mcp_config.json`、`scripts/proposals-store.mjs`、`scripts/mcp-server.mjs`、`skills/cat-proposals/SKILL.md`）
- 共享数据目录：`<REAL_HOME>/.gemini/cat-proposals/`（可通过 `CAT_PROPOSALS_DATA_DIR` 覆盖，供测试隔离）

## 安装与启用

1. 在控制台扩展页点击 `cat-proposals` 的 **「一键安装配套 AGY 插件」**，将 `agy-plugin/` 复制至 `~/.gemini/config/plugins/cat-proposals`。
2. 在 `~/.gemini/agy-hakimipara/config.json` 的 `security.allowedExternalMcpServers` 中加入 `"cat-proposals_proposals"`。
3. 重启或重载 Antigravity 使 MCP 工具（`submit_proposal` / `get_my_proposals`）生效。

## 主要配置

- `enabled`（默认 `true`）：允许提交新提议；关闭后保留历史与审阅
- `allowInGroup`（默认 `true`）：允许群聊提交；关闭后仅主人私聊与桌面端可提交
- `wakeNoticeScope`（默认 `owner_private`）：仅主人私聊提醒新回复，或切换为 `all`
- `maxPending`（默认 `50`）/ `maxTotal`（默认 `300`）：积压上限与历史保留上限
- `ownerQq`（可选）：关闭群聊提交时，进一步锁定仅该 QQ 私聊可提交

## 安全与可靠性

- 仅存纯文本字段，无任何自动执行路径
- 跨进程写锁（`proposals.lock` + 僵死锁回收）与原子落盘
- 损坏文件单次 `.corrupt-*` 备份、拒写保护原文件、修复后自动恢复

## 许可

MIT License
