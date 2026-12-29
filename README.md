# neko-qq-plugins

适用于 `agy-hakimipara` 的 QQ 扩展插件合集。

## 插件列表

| 插件 | 版本 | 模块 | 权限 | 简介 |
| :--- | :--- | :--- | :--- | :--- |
| [followup-judge](./extensions/followup-judge)（对话保持意图判官） | 1.0.0 | `behavior` | `network` | 仅在群聊对话保持（`direct:followup`）期间介入，使用外接非思考模型（默认 DeepSeek）判断新消息是否延续当前对话，无关则 0 Token 拦截；未配 Key 或超时时自动降级本地启发式兜底。 |
| [cat-proposals](./extensions/cat-proposals)（猫猫改进提议箱） | 1.0.0 | `ops` | `filesystem` | 让猫猫通过 MCP 工具提交并回看记忆/人设/功能/底层改进提议，管理员在控制台独立面板集中审阅回复；自带随包 `agy-plugin/`。 |

## 安装方式

1. 下载或克隆本仓库：
   ```bash
   git clone https://github.com/un1C0rnTnT/neko-qq-plugins.git
   ```
2. 将需要的插件目录（例如 `extensions/followup-judge/`）完整复制到你的 `agy-hakimipara` 扩展目录（通常为 `~/.gemini/agy-hakimipara/extensions/`）。
3. 在控制台重载扩展或重启桥接进程，按需在对应插件的设置项中填写配置（如 `followup-judge` 的 API Key）。

## 许可协议

各插件遵循其各自目录下的 `LICENSE` 文件（当前收录插件均为 MIT License）。
