## Context

分支 `subcutaneous-refact`（皮下重构）已建立 blackbox 迁移惯例（REQ-20261025-001/-002/-004/-005）。现存 15 个顶层旧风格测试按用户指定口径收编：**页面可达的转 blackbox SC-* 用例；CLI 孪生与测试基建自检先挪 `scripts/tests/to-do/` 挂起；不新建 REQ 条目，全部挂 REQ-20261031-004 实施**。纯测试迁移，不改产品源码。

## A 组：页面可达 → blackbox SC-* 用例（12 个文件）

沿用 lite 链（lite-board.mjs + 各模块 util），新用例 JSDoc 注「场景 + 单号 REQ-20261031-004（来源 旧文件#旧用例名）」，文件头遵守固定三行格式，SC 序号续接各模块现有分段：

| 旧文件 | 去处 |
|---|---|
| bug-altool-auth-20260930-004 | 扩展 `build/build-beta-boundary.test.mjs`：lite 子进程门面捕获 xcrunAltool 参数断言 `--api-key/--api-issuer`；缺凭据页面报错 |
| bug-async-verify-20260915-008 | 进度条已被 confirms 承接；S2 verify 互斥 409、S3 重启 interrupted → 新 `tasks/verify-async.test.mjs`（重新 boot 同卷模拟重启） |
| bug-btn-disabled-visual-20260911-009 | 新 `site/disabled-controls.test.mjs`：页面断言禁用按钮 computed style + title 保留（CSS 正则转用户可见断言） |
| bug-caption-select-icon-size-20260910-017 | T1/T2 已被 requirements-list 承接；仅补 T3 图标盒尺寸页面断言后退役 |
| bug-copy-newline-boundary-20260915-012 | 扩展 requirements-detail（或 build-answer，以实际复制入口为准）：复制后读剪贴板断言末尾恰一个 LF |
| bug-drawer-notice-generic-20260922-001 | 扩展 requirements-detail：抽屉 notice 通用文案 + 切 EN + 页面无「ZCode 会话」字样 |
| bug-model-line-20260909-017 | 扩展 tasks/tasks.test.mjs：seed 旧账本 → 提示词无旧行 + 账本不回写（内存卷断言） |
| bug-revert-held-notice-20260914-014 | 扩展 requirements-holds：holds 视图无暂扣文案 + `/api/holds` JSON 无 pendingCommits 字段；已承接部分直接退役 |
| build-serve.test.mjs | 大部已被 build-log/workflows/edit/docs 承接；剩余 HTTP 边界（ref 400、limit 归一、lite-git 模拟非 git 拒绝）→ 新 `build/build-api-boundary.test.mjs`，然后退役 |
| build-store.test.mjs | 新 `build/build-store-boundary.test.mjs`：合并状态机/增删锁/删除矩阵全经 HTTP API + 内存卷断言；重启恢复用 lite 重新 boot；错误类型降级为 HTTP 状态码 + 可见文案 |
| build-publish-20260916-001 | 扩展 `build/build-publish.test.mjs`：store 隔离/配置校验/Finder 目录快照经 HTTP + 内存卷断言；「不导入旧发布 API」移入守卫 |
| bug-toast-i18n-selfmatch-20260912-004 | 新 `setting/i18n-toast.test.mjs`：切中文 → 重翻轮询 → toast 不叠加「已」、中英往返 |

## B/C 组：挪 `scripts/tests/to-do/` 挂起（不重写）

`claim-msg.test.mjs`、`bug-report-closeout-20260915-007.test.mjs`、`bug-leak-residue-20260914-013.test.mjs` 原样移入 `to-do/`，仅修正相对 import（`./` → `../`）保持可手工执行（同 to-do 现役惯例：不被任何聚合器发现）。台账 disposition 标 `todo-parked`。

## 台账与守卫（挂 REQ-20261031-004）

- 台账：`scripts/tests/lib/` 下新建本批 JSON（格式照 `retired-partial-tests.json`）：15 文件逐条 `{source, sha256, removed, cases:[{name, disposition: blackbox|todo-parked|static, targets, replacementNote}]}`
- 守卫：优先扩展已入 STATIC_ONLY 白名单的顶层 `static-constraints-req-20261031-004.test.mjs`（若结构不适合则新增独立静态守卫测试）：校验 15 旧文件已离开顶层（12 删 + 3 在 to-do/）、台账 targets 真实存在、承接 SC 注释含「来源」回填、build-publish 模块不导入旧发布 API

## 执行顺序

1. 精读既有 blackbox util/编号/守卫与台账格式 → 2. 逐用例清点写台账映射 → 3. A 组逐模块迁移（新旧并存先跑绿，确认断言等价）→ 4. B/C 挪 to-do/ → 5. 删除 A 组 12 个旧文件 → 6. 台账 + 守卫落盘

## 验证

- 单文件：`node scripts/tests/blackbox/<模块>/<文件>.test.mjs`
- 全量：`node scripts/tests/blackbox.test.mjs` 后 `npm test` 全绿；守卫通过
- 发现与本次改动无关的既有红测试：如实报告，不顺手掩盖

## 不做的事

- 不改产品源码；不新建 REQ 条目；不自动 git commit / push；不把条目置为 done；不动模拟器