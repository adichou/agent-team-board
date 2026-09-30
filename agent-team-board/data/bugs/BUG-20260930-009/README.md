# BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示，ASC 测试内容留空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-09-30T12:46:47.442Z

## 现象

现象：ASC TestFlight 构建详情页「测试内容」（What to Test）空白，而看板 beta.whatsNew 已解析到 CHANGELOG 当前版本小节文本。实例：cam-media-man BLD-20260930-001（1.1.0 / 构建 1790731970），infoSync 落账 failed：同步失败：构建无 TestFlight 明细资源（稍后重试）。根因方向：构建 VALID 后 syncWhatsNewFromChangelog 仅 fire-and-forget 执行一次，ASC 侧 betaBuildDetails 明细资源未就绪时写入失败不自动重试；且 BUG-20260930-008 删除内测页 What's New 展示区与手动「同步到 ASC」按钮后，失败状态在界面完全不可见、无任何重试入口。期望：同步失败可见且可重试（延迟自动重试或保留手动同步入口），保证构建就绪后 What to Test 最终被写入。

## 复现步骤

1.

## 期望行为
