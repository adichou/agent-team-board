# 设计 — REQ-20261201-009 发布前在 main 分支跑全量测试，不通过时显示错误并自动提 Bug

> 由 Agent 在 /dev 开发前补充，人可随时批注。以下是分析阶段对照现有代码整理的实现思路与落点，供开发参考；具体取舍由开发决定，规格与用例以 README / test-cases.md 为准。

## 背景

「发布」步现在的执行链路是：`scripts/web/actions/build.mjs` 的 `doPublishConfirm` → `POST /api/build-publish/run/:id/start` → `scripts/lib/build-publish.mjs` 的 `i_start`，后者校验计划 token 后直接把版本计划置为已发布（配置了 npm 的项目先发 npm）。整条链路不跑任何测试。本单要在「校验通过」和「置为已发布」之间插入「在 main 的隔离工作树里跑全量测试」这一步，并把结果、失败详情和自动 Bug 反馈到页面。

## 方案

**1. 服务端：新增「main 全量测试」步骤**

落点在 `i_start`，建议拆成一个独立模块（例如 `scripts/lib/build-main-test.mjs`），职责只有三件事：建隔离工作树、装依赖并跑测试、清理。输入是项目根和 main 引用，输出是结构化结果（状态、用例数、耗时、失败清单、原始输出摘要），不碰版本计划状态。`i_start` 按顺序：校验 token → 跑这一步 → 通过才继续现有的置为已发布 / 发 npm；失败或作废则运行记 failed、回退确认锁（沿用 `f_rollbackConfirm`）。

几个要点：

- **什么时候跳过**：复用 `f_mainManifestOf(root)` 读 main 上的 `package.json`，没有清单或没有 `scripts.test` 就按 SPEC-08 跳过。读清单的函数目前是模块私有，需要开放或在它外面再包一层。
- **隔离工作树**：`git worktree add <项目目录外路径> main`。用户工作区本身就在 main 时，`worktree add main` 会被 git 拒绝（分支已检出），需要改用提交号加 `--detach`。安装依赖（`npm install` 或 `npm ci`）和跑测试（`npm test`）都通过现有的 `liteChildProcess` 门面（`execFile` + `cwd` 指向隔离目录），与 npm 发布用的同一条路，命令账本可观测。所有 git 调用走 `f_git`（lite-git 门面）。
- **清理**：放在 `finally`，无论通过、失败、作废、异常都执行 `git worktree remove --force <路径>`，再确认目录已不存在。
- **main 不能变**：开始测试前记下 main 的提交号，测试结束后再读一次，两者不同就按 SPEC-06 作废。现有 `i_plan` 已经用预检指纹（含 mainSha）做新鲜度校验，可以复用同一口径。
- **进度与离开再回来**：测试可能跑十几分钟。建议运行开始时就把运行记录写成进行中并带上「开始时间、阶段 = 测试中」，页面现有的 `releasePoll`（3 秒一轮）就能在离开再回来时把它渲染成「正在测试 · 已用 XmYs」。`start` 请求本身可以保持长请求（现有 npm 发布也是这样），页面按运行状态显示进度；用户刷新页面后请求丢失，但轮询仍能拿回最终结果。
- **超时**：给 `execFile` 传 `timeout`，时限从发布配置 `i_readConfig()` 的 `mainTestTimeoutMs` 读（缺省 1800000）。超时后子进程被终止、按失败处理，但失败清单为空，需要单独标记成「测试超时未完成」。
- **服务重启**：`i_recover` 现在把停在进行中的运行记 failed。要补的是：运行记录里有「测试中」进度时，失败原因写成 SPEC-07 的固定文案，并清掉进度字段，页面才不会显示假结果。
- **测试输出解析**：`npm test` 在非 TTY 下输出 `node --test` 的 TAP。定时任务模块 `scripts/lib/cron-tasks.mjs` 已有 `f_parseTapFailures`（解析 `not ok` 行），可以抽出来共用；用例数与耗时取 TAP 末尾的 `# tests` / `# duration_ms` 汇总行。

**2. 自动提 Bug**

定时任务的 `f_ensureAutoBug` 已经做了「待接受 + 创建留痕提交 + 追加到未完成的 Bug」。要做两处扩展后复用：

- 开放为可从发布模块调用（现在是模块私有）。
- 去重键支持「来源 + 版本号」：发布场景按 `版本号` 找未完成的自动 Bug，找到就追加，找不到才新建；标记与标题按 SPEC-04 / SPEC-07 的固定文案。定时任务自己的调用保持原口径不变。

创建 Bug 会走 `i_commitItemCreation`，在用户当前分支（dev）上留一笔创建提交，这是定时任务已有的行为，本单沿用。

**3. 前端**

- `scripts/web/actions/build.mjs` 的 `doPublishConfirm`：现在非 npm 项目确认后立刻关弹窗。改成确认后弹窗留在「进行中」态直到 `start` 请求返回（npm 项目已经是这样），再按返回的运行状态分流：成功 → 关弹窗 + 刷新结果面板；失败 / 作废 → 失败面板。
- `scripts/web/build.js` 的 `renderPublishConfirm` 新增「进行中」渲染（检查清单 + 「main 全量测试 正在测试 · 已用」）；`renderReleasePane` 的成功 / 失败面板加上「main 全量测试」一行、失败详情（按文件分组）和作废 / 超时 / 中断 / 跳过文案。
- 已用时间用现有页面定时器按开始时间算，不依赖服务端推送。
- 所有新文案同步进 `scripts/web/i18n.js`（中文为键，英文静态精确），并跑 i18n 相关测试。

**开源选型（REQ-20260909-015）**：本单不需要引入新的开源库——隔离工作树用 git 自带的 `worktree`，依赖安装与测试用项目自己的 npm 脚本，TAP 解析复用仓库内定时任务已有的实现。因此不创建 licenses.md。

## 风险与边界

- **`git worktree add` 的边界**：用户工作区就在 main、main 上有未推送提交、隔离目录父目录无写权限、仓库没有 main 分支（空仓库）——这些都要给出明确错误并走失败路径，不能静默当成「跳过」。
- **测试脚本本身有副作用**：在隔离目录里跑，不会污染用户工作区；但脚本若访问项目目录外的固定路径，隔离不了。这是项目自己的问题，README 已说明工作树是干净检出。
- **长时间占用**：测试期间该版本的发布运行处于进行中，`f_assertIdle` 会拦住同项目的其他发布启动，这是预期行为；看板服务重启会中断测试，按 SPEC-07 处理。
- **与 REQ-20261201-010 的衔接**：那一单要把发布改成多动作清单（测试 → 推 main → 推 dev → 置已发布 → 发 npm）。本单先把「测试」做成一个可单独调用的模块和一行结果，REQ-20261201-010 再把它并进动作清单，不重复实现。
- **既有用例不受影响**：现有发布用例的夹具 main 都没有 `scripts.test`，按 SPEC-08 跳过；见 test-cases.md 的用例影响说明。
