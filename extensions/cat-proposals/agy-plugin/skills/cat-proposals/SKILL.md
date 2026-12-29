---
name: cat-proposals
description: 提交或查询猫猫改进提议箱（cat-proposals）中的改进建议与管理员审阅回执。仅在需要记录重要改进点或查看提案审批结果时使用。
---

# 猫猫改进提议箱（cat-proposals）

通过 MCP 服务 `cat-proposals_proposals` 提供两个工具：

1. `submit_proposal`：提交一条改进提议（分类支持 `memory` / `persona` / `feature` / `code` / `other`）。
   - 仅进入管理员待审区，**不会自动生效**，也绝不会修改任何配置、人设或代码。
   - 在 QQ 会话中调用时，请透传当前 `sessionKey`（例如 `qq:private:123456` 或 `qq:group:123456`）；桌面端可省略。
   - 仅在确实有值得记录的改进点时使用，提交后无需刻意播报流程。
2. `get_my_proposals`（只读）：查询历史提议状态统计与管理员审阅备注（`pending` / `accepted` / `rejected` / `done`）。
   - 支持按 `id` 单查或按 `status` 筛选。
   - 若工具返回数据文件损坏告警，如实告知管理员修复，不要误报为“暂无提议”。
