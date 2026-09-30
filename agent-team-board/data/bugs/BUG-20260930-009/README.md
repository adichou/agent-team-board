# BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示，ASC 测试内容留空

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260929-004（updateBetaInfo 按不存在的 Build relationship `betaBuildDetails` 写 What's New，必然失败）为主因；REQ-20260930-003（fire-and-forget 一次性同步、失败不重试）与 BUG-20260930-008（删除 What's New 展示区与手动「同步到 ASC」按钮，失败状态界面不可见、无重试入口）为加重因素
- 创建：2026-09-30T12:46:47.442Z

## 现象

ASC TestFlight 构建详情页「测试内容」（What to Test）空白，而看板 `beta.whatsNew` 已解析到 CHANGELOG 当前版本小节文本——文本没有写进 ASC，且界面上没有任何失败提示。

实例：cam-media-man 项目 BLD-20260930-001（版本 1.1.0 / 构建 1790731970），运行数据两次落账同一失败（2026-09-30 08:36 与 13:07，间隔 4.5 小时，排除时序窗口）：

```json
"infoSync": { "state": "failed",
              "error": "同步失败：构建无 TestFlight 明细资源（稍后重试）",
              "at": "2026-09-30T08:36:03.519Z" }
```

## 复现步骤

1. 对项目发起内测推送，构建上传后 ASC 处理为 VALID（内测中）。
2. 看板执行 `syncWhatsNewFromChangelog` → `updateBetaInfo`（scripts/lib/beta-flow.mjs）：代码读取 Build 的 `relationships.betaBuildDetails`——**ASC Build 资源上不存在该 relationship**（实测该构建 relationships 为 `betaBuildLocalizations` / `buildBetaDetail` 等，无 `betaBuildDetails`），判定分支恒命中「构建无 TestFlight 明细资源（稍后重试）」，`infoSync.state = failed`。
3. 打开内测页：What's New 展示区与手动「同步到 ASC」按钮已随 BUG-20260930-008 删除，失败状态无任何展示，也无法手动重试。
4. 打开 ASC TestFlight 构建详情页「测试详细信息」→「测试内容」为空白。

## 期望行为

- What's New 按正确通路写入：What to Test 位于 `betaBuildLocalizations`（attributes: locale / whatsNew）——构建下无 localization 时 POST `/v1/betaBuildLocalizations` 创建，已有则 PATCH `/v1/betaBuildLocalizations/{id}` 更新。
- 同步失败在界面上可见（至少保留一条失败提示或状态入口），且可重试（自动延迟重试或恢复手动同步入口；服务端 `POST /api/build/version/beta/info` 仍在，仅界面入口被删）。
- 构建就绪后 What to Test 最终被写入，内容与 CHANGELOG 当前版本小节一致；重新上传的新构建同样适用。
