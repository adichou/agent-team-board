# 设计 — BUG-20261222-011 dev 全量测试存在 36 例既有失败：守卫夹具/hooks/mock-agent 集群、skills 打包文档、eslint.config 接线等

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261221-011（主簇引入：该单修复收口复验漏选 Swift Testing suite 内用例时，让 `scripts/lib/stack-support/swift/lintest-info.mjs` 新增 `import … from '../../code-scan.mjs'`——code-scan.mjs 由此进入守卫 state-guard.mjs 的传递导入闭包，而 mock-agent 夹具的副本清单未同步，守卫子进程在夹具世界启动即加载失败，宿主按「钩子运行失败」放行，26 例拦截类用例失真；提交 0c8399909，2026-12-22 00:29 合回）
- 其余分簇引入来源不同，逐簇归因见下方「根因分析」：
  - B 簇（4 例）：BUG-20261221-008（根文档收口默认翻转，实现提交 1579d56e7；root-doc-delete-reverify-bug-20261221-006 的用例比它早 26 分钟按旧默认编写，未同步修订）
  - C 簇（2 例）：REQ-20261221-005（实现提交 4aeb81d25 给 eslint.config.mjs 新增 stack-api-manifest-consistency 接线块，未同步 eslint.config.test.mjs 的自有追加移除清单）
  - D 簇（1 例）：BUG-20261221-008 / BUG-20261221-009（两单收口文档提交 fd22f27b6 / 9f24c77de 把完整单号写进随包分发的 skills 文档，违反 BUG-20261212-009 打包门禁；当时全量基线已红，新失败被淹没未被发现）
  - E 簇（1 例）：BUG-20261221-003（实现提交 7efe2861e 把发布第⑬步改为「等待人工上传」，manifest-language-downstream SC-16 仍断言运行自动收尾）
  - F 簇（1 例）：BUG-20261220-019（实现提交 ec8be8eb9 给提交索引后台轮询加 15 秒重建限频预算，project-init SC-PROJECT-24 的页面时钟联动断言没跟上）
  - G 簇（1 例）：负载敏感（confirm-multi-instance 在 REQ-20261222-006 单实例闸门装配下于全量负载失败、单跑复绿；创建时记录的 release-skipped-npm SC-03 与 feedback-channel SC-09 同类，本次全量未触发）
- 系统性背景（不是单一引入点）：v2 模式收口只跑 lint 与本单关联用例，共享夹具（mock-agent）、共享配置（eslint.config.mjs）与共享文档（skills/）被别的单改坏时，该单收口不报警；全量基线常红后新失败继续被淹没。恢复 0 失败基线是本单目的，v1/v2 验证范围约定本身不在本单修改范围。

## 根因分析

分析阶段证据：2026-12-22 晚在本单工作区（dev 快照 2ecde8c89）实跑全量 `npm test` 2498 例 / 36 失败（日志 /tmp/bug-20261222-011-fulltest.log）；36 例单文件复跑 35 例稳定复红、1 例（G 簇）复绿；守卫闭包用脚本按 import 链静态枚举比对（9 文件闭包 vs 8 文件副本清单，恰缺 1）；各簇归因经 git log 定位到具体提交并核实仍在 dev。分簇机理与调用链：

### A 簇：守卫夹具副本清单缺 code-scan.mjs（26 例）

- 调用链：hooks.json 的 Edit|Write|Bash|apply_patch 条目 → litenvi-node lite-ai-agent 宿主 `initAdapter` → 子进程执行 `scripts/state-guard.mjs` → 顶部 import commit-store.mjs → stack-support js/swift lintest-info.mjs → **code-scan.mjs（缺失）**。
- 夹具（scripts/tests/lib/mock-agent.mjs `f_ensureHookFixture` 的 MODULE_COPIES，8 项）把守卫闭包拷进临时插件根并符号链 node_modules；副本清单缺 code-scan.mjs 时守卫子进程启动即抛模块找不到，非 0 退出且退出码非 2，宿主（f_dispatch）只认退出码 2 / 结构化 deny 为拦截，其余按放行——守卫整体失真。
- 失真后的报错形态由 litenvi-node 1.3.0（依赖升级提交 8db92a433，2026-12-19 09:15 进清单与锁文件；同日 731ab8a6d 另把 atb-eslint-plugin 升到 1.3.0）的严格宿主工具语义决定：Write/Edit 对已存在文件强制「先 Read 再写」，apply_patch 严格匹配补丁上下文。于是「应拦截」的用例要么拿到 `blocked=false` 断言失败，要么工具效果真实执行后在工具层抛「File has not been read yet.」/「apply_patch：找不到补丁上下文」。
- 关键反证（证明严格语义不是独立根因）：hooks.test.mjs S4（放行路径 Edit，先 Read 再改）与 S5/S5c（Write 新建文件，路径不存在跳过读态校验）在同样环境下通过；夹具自检用例（guard-fixture-closure 系列）直接报出缺失清单项。
- 26 例分布：codex.test.mjs 1、guard-fixture-closure-branches 6、guard-fixture-closure 1、hooks.test.mjs 7（S1/S2/S3/S6/S7/S8/S10）、lite-ai-agent-req-20261126-004 3、merged-state-guard 2、mock-agent-init-adapter 6（SC-05/06/07/10/11/13）。

### B 簇：根文档删除随收口用例按旧默认编写（4 例）

- root-doc-delete-reverify-bug-20261221-006 用例提交 facf502fb（00:01）实现「合回后复验开始前先带回（指纹核对幂等）」；26 分钟后 BUG-20261221-008 实现提交 1579d56e7 翻转默认——未登记的未提交根文档改动（含删除，收口分组用 `git add -A` 暂存）随 doc 组进 dev，仅 `atb:root-docs-hold` 反向声明的才带回主仓。
- 用例仍断言旧默认（「主仓应恰好有一条 GUIDE_en.md 的未提交改动」实得 0），SC-01～SC-04 的复验前带回编排在新默认下不再发生。复验读 dev 检出，删除已随 doc 组先于复验进入 dev 时原死锁场景不复现；用例需按新默认重写预期，删除去向（dev doc 组、主仓零残留）与 `atb:root-docs-hold` 声明语义保持被测。

### C 簇：eslint.config 自有追加清单缺新接线块（2 例）

- REQ-20261221-005 实现提交 4aeb81d25 在 eslint.config.mjs 追加第二个 atb-local 块（`atb-local/stack-api-manifest-consistency`，files `scripts/lib/stack-support/**/*.mjs`）；eslint.config.test.mjs 的 `f_ownAdditionsRemoved()` 只移除四类已登记块（内部库边界、bin 关规则块、逐文件 globals、`no-stack-detection-outside-stack-support`），新块未入清单，deepEqual 比对插件工厂产出时多出一块。用例文件内既有「经 REQ-xxxx 修订」注释格式应续写本次修订记录。

### D 簇：打包 skills 文档含完整单号（1 例）

- SC-PACK-01（BUG-20261212-009 定的打包门禁）扫描发布清单携带的四个 skills 目录（atb-dev / atb-refine / atb-req / references），要求零完整单号命中（外部用户不需要 ATB 仓库内部单号）。BUG-20261221-008 / 009 收口文档提交（fd22f27b6 / 9f24c77de）在 4 个文件写入 5 处完整单号（closeout.md / batch.md 各 1 处 BUG-20261221-008，SKILL.md 2 处、v2.md 1 处 BUG-20261221-009）。当时全量已红，此失败混入基线未被发现——正是本单危害的实例。

### E 簇：发布第⑬步流程变化后用例未跟（1 例）

- BUG-20261221-003 实现（7efe2861e）：npm 目标发布运行第⑬步停 `manual-upload` 停态（上传命令持久化在步骤上），人工上传后经「查询版本」收口 succeeded；`i_updateRun` 置 `manual-upload` 的路径在 scripts/lib/build-publish.mjs。manifest-language-downstream SC-16（REQ-20261218-014，早于 003）以 `f_waitPublishFinished` 等 `succeeded|failed|canceled`，30 秒超时实得 `manual-upload`。

### F 簇：提交索引轮询限频预算后用例未跟（1 例）

- BUG-20261220-019 实现（ec8be8eb9）：`/api/commit/item-status` 的 git 扫描索引进程内缓存按 HEAD 失效，但后台轮询请求（poll=1）在 `ITEM_COMMIT_SCAN_POLL_BUDGET_MS`（15 秒）预算期内复用既有索引不重建（scripts/lib/git-flow.mjs `f_itemCommitGitScanAsync`）。project-init SC-PROJECT-24 用 page.clock.fastForward 推进页面时钟（不推进服务端真实时间），外部提交后 6.3 秒页面时间内后台轮询始终命中预算复用旧（空）索引，详情抽屉 `.commit-hash` 永不出现。019 自有用例（board-commit-scan-budget-bug-20261220-019）验证预算本身，两用例各自为绿，交集（预算约束下的页面联动）无人覆盖。

### G 簇：负载敏感（1 例 + 创建时记录 2 例）

- confirm-multi-instance「原实例退出后第二实例提示确认任务已中断」（scripts/tests/bin/tasks/confirm-multi-instance.test.mjs:671）：全量负载下点击「确认并继续」后，`runtime/confirms/tasks.json` 在 expect.poll 的 15 秒窗内未落盘，读谓词抛 ENOENT；单文件复跑稳定复绿（本轮实测）。REQ-20261222-006 分析轮已给该文件 6 处 serve spawn 配独立 `ATB_SERVER_REGISTRY` 登记路径，闸门冲突已排除；残余敏感点在确认继续流程的落盘时序与轮询谓词形态（谓词在文件缺失时抛错），机理留开发期在负载下复现归因。
- release-skipped-npm SC-03（按钮选择器 strict mode）、feedback-channel SC-09（200ms 计时阈值）：创建时两次实测偶发、单跑复绿，本轮全量未触发，按同口径加固。

### 已排除的方向（复盘记录）

- 依赖来源因素：链接本地 litenvi-node（--no-save）失败不变（REQ-20261222-005 实测）；本单全量用 npm 精确版本（litenvi-node 1.3.0 / atb-eslint-plugin 1.3.0）复现同清单。
- dev 领先提交影响：本单工作区基线 2ecde8c89 与 dev 仅差一个条目文档提交（BUG-20261222-012 收口 doc），不影响测试。
- AGENTS 约定文本簇（创建时记录的第 5 簇）：a606bf1a2（2026-12-22 20:10，REQ-20261221-005 收口）已补中英文约定文本，本次全量 SC-20 绿，不再是失败项，无需处置。

## 方案

按簇给出修复方向（开发阶段按此实施，先红后绿；用例修订不得削弱断言意图，不改 lint 规则 / 配置 / 忽略项）：

1. **A 簇（夹具闭包）**：MODULE_COPIES 补 `scripts/lib/code-scan.mjs`（静态枚举闭包 9 文件后逐一核对），同步更新 mock-agent.mjs 内副本清单维护注释；随后逐例复跑 26 例确认复绿。放行路径若仍有用例触到 litenvi-node 1.3.0 严格工具语义（先 Read 再写、补丁上下文逐字一致），按新语义修订用例装配；拦截类断言（blocked、原因文案、文件不变）不得放宽。当前实跑未发现纯放行路径失败（S4/S5/S5c 均绿），预计补一个文件即可恢复全簇。
2. **B 簇（删除随收口）**：按 008 新默认重写 SC-01～SC-04 预期——未声明根文档删除随 doc 组进 dev（含复验时序：doc 组先于复验进 dev）、主仓零残留；保留 `atb:root-docs-hold` 声明路径与复验失败 / 重试幂等 / dev 前进重验的分支覆盖。若实跑发现删除丢失（未进 dev 也未带回），修 worktree.mjs 实现而非改用例。
3. **C 簇（自有追加清单）**：`f_ownAdditionsRemoved()` 增加 `atb-local/stack-api-manifest-consistency` 块识别，按文件内既有格式续写「经 REQ-20261221-005 修订」注释；形态守护沿用 REQ-20261218-002 SC-07-02 口径为新块补同等守护（不放宽「除登记块外零自有追加」）。
4. **D 簇（打包文档无单号）**：改写 4 个文件里 5 处完整单号为行为描述（如「近期修订（无红灯声明与编号规格映射不再互锁）」），语义逐句保留；改完跑 SC-PACK-01 确认扫描清零。运行时副本（agent-team-board/runtime/skills/）不手改，随下次刷新生成。
5. **E 簇（发布第⑬步）**：SC-16 断言沿 003 流程重排——运行进入 `manual-upload`、第⑬步含上传命令与仓库地址（保持「显式 ts 走 npm 通道」原意图），再经查询打桩收口 succeeded；不把等待人工上传判为失败。
6. **F 簇（轮询限频）**：SC-PROJECT-24 联动断言改经预算外可观察路径（用户主动请求即时重建入口）或以预算口径重设等待条件；保留「签名不变不重建」「轮询零写请求」等既有断言；不用真实睡眠等预算。
7. **G 簇（负载加固）**：confirm-multi-instance 的状态读谓词改「文件存在才读」再等状态（可观察等待，不吞错）；release-skipped-npm SC-03 收紧按钮定位（范围限定到当前面板再断 count）；feedback-channel SC-09 用虚拟时钟 / 闸门替代 200ms 真实阈值。收口前全量 `npm test` 连续两次 0 失败作为本单总验收。

**开源选型（REQ-20260909-015）**：本单不引入任何新依赖——全部改动为测试夹具 / 用例装配与文档行文修订，无新能力需求，无合适或必需的开源库；不创建 licenses.md。

## 风险与边界

- **不越界修实现**：B / E / F 簇按「用例过期」处置的前提是行为与已合入规格（BUG-20261221-008 / 003 / 019）一致；开发期实跑若发现行为偏离规格（如删除丢失、`manual-upload` 不落上传命令），该簇升级为真实回归修实现，并在 test-report 里归因留痕。
- **守卫语义不放宽**：A 簇修复只补夹具副本，不改 state-guard 拦截逻辑、不改 hooks.json、不改 litenvi-node；宿主「钩子运行失败放行」语义属依赖契约，若要改为「失败即拦」应另行登记需求，不在本单夹带。
- **验收口径**：单跑只证明本单关联失败复绿；总验收以 dev 上全量 `npm test` 连续两次 0 失败为准（含 EXPECT-08 三例负载敏感用例），并以 `npm run lint` 0 错 0 警兜底静态检查。
- **36 例清单的时效**：清单基于 2026-12-22 晚基线；开发期若 dev 又合入新提交，以实跑为准逐例对照本单 test-cases.md 归因，新增失败不在本单范围、按登记流程另开单。

## 实施记录（开发阶段，dev-atb-5，run-20261222-1349）

按方案逐簇实施，全部改动只落在测试夹具 / 用例装配 / 随包 skills 文档行文，未触碰 eslint.config.mjs、hooks.json、litenvi-node 与任何业务实现：

1. **A 簇（夹具闭包）**：`scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 补 `scripts/lib/code-scan.mjs`（实施前重新静态枚举守卫传递 import 闭包核对：state-guard → commit-store（task-settings/core-base/js+swift lintest-info）→ js/package-info、swift/../../code-scan.mjs，闭包 9 文件恰缺此 1），副本清单维护注释同步更新（记录 BUG-20261204-001 首次与本次复发）。复跑守卫簇 7 文件 49 例全绿（26 例失败全数复绿），无放行路径用例触到严格工具语义（UC-02 预期成立，S4/S5/S5c 本就为绿）。
2. **B 簇（删除随收口）**：root-doc-delete-reverify 4 例（SC-01～SC-04）按 BUG-20261221-008 新默认修订预期——删除随 doc 组进 dev（`git show HEAD:<doc>` 非零）、主仓零未提交残留（porcelain 无该文件）、复验失败不回滚；复验序列、重试幂等、dev 前进重验的分支覆盖保留。实跑确认非数据丢失形态（删除确实进 dev 且主仓零残留），无需修 worktree.mjs 实现。
3. **C 簇（自有追加清单）**：eslint.config.test.mjs 的 `f_ownAdditionsRemoved()` 补 `atb-local/stack-api-manifest-consistency` 识别，SC-4.1 与 REQ-20261210-001 SC-05 的 JSDoc 按既有「经 REQ-xxxx 修订」格式续写 REQ-20261221-005 修订记录、deepEqual 消息同步；按 SC-07-02 同口径新增 1 例接线块形态守护用例（恰好一个、error、files 限 stack-support，已登记 test-cases.md SC-36 引用）。文件复跑 37 例全绿。
4. **D 簇（打包文档无单号）**：4 文件 5 处完整单号改为行为描述（v2.md 1、SKILL.md 2、batch.md 1、closeout.md 各处只去编号，语义逐句保留）；package.test.mjs 复跑 12 例全绿，SC-PACK-01 扫描零命中。
5. **E 簇（发布第⑬步）**：SC-16 断言沿 BUG-20261221-003 流程重排——运行停 `manual-upload` 判为正常停态（不再等自动收尾）、第⑬步 `manual` 且 `uploadCommand` 匹配 `npm publish … --registry …`、打开发布页签点「查询版本」（精确查询打桩回版本可见）收口 succeeded；「栈解析拿得到、不被拦、走 npm 通道」原意图保持，`f_waitPublishFinished` 停态集合扩 manual-upload。文件复跑 2 例全绿。
6. **F 簇（轮询限频）**：SC-PROJECT-24 联动断言改经预算外可观察路径——外部提交后收起再展开「提交状态」（展开读取不带 poll=1，服务端对 HEAD 变化即时重建）后断详情新 hash 与卡片联动；「签名不变不重建详情」「索引重读零 Git 提交追加」「轮询零写请求」既有断言保留；不用真实睡眠等预算。文件复跑 3 例全绿。
7. **G 簇（负载加固，3 例）**：confirm-multi-instance 目标用例的任务状态读谓词改「文件存在才读」（读不到返回 undefined 让 poll 继续等，不吞 ENOENT；poll 终态后的直接读取不受影响）；release-skipped-npm SC-03 顶栏入口改模块导航页签锚（`.module-nav [data-view="build"]`）、补传按钮断言限定在发布分区面板内（消除 strict mode 竞态）；feedback-channel SC-09 复制成功提示以剪贴板写入完成（expect.poll）为闸门、等待阈值由 2 秒放宽为同文件成功提示的 4 秒口径（创建时记录的「200ms 计时阈值」在当前用例中无显式对应断言，按同口径处理最短固定阈值点）。三文件复跑 13/4/12 例全绿。

**验证与边界**：分项验收全部完成（lint 与本单关联用例见 test-report.md）；「dev 上全量 npm test 连续两次 0 失败」的总验收按批量执行规范（v2：收口只跑 lint 与本单关联用例，不跑全量）由合回 dev 后承接，不在本工作区执行。界面用例稳定性复核已做：4 个改动的界面用例文件（manifest-language-downstream、project-init、release-skipped-npm、feedback-channel）各单跑循环 3 轮全部 0 失败，再各与相邻同族文件并行一轮（manifest-language 三文件 11 例、project 三文件 31 例、release 三文件 14 例、feedback/clipboard 三文件 24 例）全部 0 失败。

## 基线重落记录（交回分析轮，refine-17，run-20261222-223748-18f8）

开发轮上报被已确认用例保护拦下（8 处用例正文修改、3 处用例标题改名须分析轮落基线），工作区停放于书签 atb/parked/BUG-20261222-011。本轮在停放现场完成核对与基线重落，**未重做修复、未回退工作区改动**：

1. **停放现场核对（与已确认规格逐项对照）**：开发轮在停放提交 6f02ca184 中的全部用例修订与本单已确认规格一致——B 簇 4 例断言重写为「删除随 doc 组进 dev、主仓零残留、复验失败不回滚、重试幂等、dev 前进重验」（EXPECT-03 / BUG-20261221-008 新默认）；E 簇 SC-16 断言重排为「manual-upload 正常停态、第⑬步含 npm publish --registry 上传命令、查询打桩后收口 succeeded」（EXPECT-06 / BUG-20261221-003 流程）；F 簇 SC-PROJECT-24 联动断言改经预算外可观察路径（收起再展开「提交状态」，签名剪枝与零写请求断言保留）（EXPECT-07 / BUG-20261220-019 预算）；G 簇三例等待写法（文件存在才读、面板锚点收紧、阈值对齐 4 秒口径）与 C 簇移除清单及 JSDoc「经 REQ-xxxx 修订」续写均与各自规格一致；A 簇 MODULE_COPIES 补 code-scan.mjs 与 D 簇 4 文档去单号照旧保留。
2. **引用块核验**：test-cases.md 的 21 个 code-ref-js 引用块（20 例红灯登记 + 1 例开发新增形态守护）path+method 全部可解析到唯一具名用例；3 处「改名」只是用例标题文案（SC-01/02/03），回调方法名未变，引用块字段无需更新，与领取记录逐字一致（按再次分析合同不要求红灯）。
3. **新发现并修复 1 处负载敏感夹具缺陷（EXPECT-08 第 4 项，SCEN-09）**：基线重落验证时并发 15 文件复跑暴露 EXPECT-02 SC-18 偶发失败（2/2 并发失败、4/4 单跑通过），形态为放行命令 exit_code=0 而 output 为空串、JSON.parse 抛错。归因：litenvi-node 的 exec_command 会话按 outputRead 游标增量返回输出（i-ai-agent-tools.mjs f_collect），共享夹具 `scripts/tests/lib/mock-agent.mjs` 的 run（codex 分支）与 execCommand 轮询循环每轮覆盖返回值，命令输出落在首个收集窗口、进程退出拖过该窗口时末轮增量恰为空；单跑命令 1 秒窗口内完成故永不触发，A 簇修复恢复守卫拦截后该例才走到放行段暴露此竞态（主仓 dev 上该例失败形态仍是守卫失效的拦截断言失败，非同一原因）。修复：夹具两处轮询改逐轮累积输出（测试装配修订，不改用例正文与断言、不改 litenvi-node）；修复后并发 15 文件 2 轮 136 例全绿、lite-ai-agent 单跑 3 轮全绿。test-cases.md EXPECT-08 由 3 例扩为「3 例不登记红灯 + 1 例已登记用例的夹具加固」，README EXPECT-08 同步。
4. **验证结论**：`npm run lint` 0 错 0 警（eslint . --max-warnings 0，exit 0）；本单关联 15 文件并发复跑 2 轮均 136 例 / 0 失败（日志 /tmp/bug-011-assoc-r1.log、/tmp/bug-011-assoc-r2.log，本地临时）。**基线已重落**：11 例既有用例正文修订（B/E/F/G 簇）已由本轮核验并落进认领基线，EXPECT-08 扩为 4 项，开发可持本基线复工，无需重做任何修复。
