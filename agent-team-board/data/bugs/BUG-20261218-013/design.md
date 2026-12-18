# 设计 — BUG-20261218-013 受管项目的服务进程与 atb 命令行可以来自不同构建（beta / default）且无一致性校验

> 由 Agent 在 /dev 开发前补充，人可随时批注。分析轮（2026-12-18）已完成根因定位与规格设计，见 README「期望行为（规格）」「根因」「修复方案要点」；本文记录归因、实现取向与边界。

## 引入来源（源单）

- 引入来源：REQ-20261212-001（编号经条目清单核验存在）。loop mergeback 把「合回前验证 + 合回 + 全量测试发起与判定」集中到独立命令，命令入口不限制执行构建，项目账本也不记录执行方；提示词里裸 `atb loop mergeback` / `atb loop fulltest` 指令随 REQ-20261216-011（并发调度）进入合回子代理提示词，把构建选择交给 PATH（`/usr/local/bin/atb` → 旧全局版）。`/api/health` 的 version 写死 0.1.1 随 REQ-20260902-003（serve 命令与健康接口初版）引入（git -S 追溯至 6f2ead600）。两份构建并存本身早于此（REQ-20261206-002 beta/default 双模式使其成为显式形态），但「旧构建静默执行关键判定」的伤害路径由上述单号的机制固化。

## 根因分析

见 README「根因」（五点调用链分析：构建无身份、模式≠构建、serve 新旧判定语义失真、调度执行入口无校验、提示词入口交给 PATH）。补充实现侧事实：

- `scripts/lib/project-resolve.mjs` 已有 `i_isAtbProjectRoot(root)`（按项目根 package.json name 判定），EXPECT-02 的「项目是 ATB 本体项目」复用该口径并加 scripts/atb.mjs 存在性，不另造第二套判定。
- `scripts/atb.mjs` f_probeHealth 已有经 lite-http 门面的健康探测形态（serve 探活同机制），EXPECT-03 的端口探测复用该机制。
- `scripts/tests/lib/lite-board.mjs` / `installed-atb.mjs` 等夹具已证明：测试世界的真实仓库根被黑名单排除、命令经 mock agent 走内存世界——本单红灯用例全部可以黑盒到达，无需 Mock 业务函数。

## 方案

1. **构建身份**（新 lib，建议 `scripts/lib/build-consistency.mjs`）：`i_buildIdentityOf(entryPath)` → `{ root, commit, dirty }`——root 为入口脚本所在 `scripts/` 上级目录的 realpath；commit / dirty 经 lite-child_process 门面在该目录执行 `git rev-parse HEAD` / `git status --porcelain` 取得，失败置 null。`i_sameBuildRoot(a, b)` 按真实路径比对。/api/health 装配期计算一次并下发（build 字段），version 改读构建自身 package.json（读不到 null）。
2. **调度执行校验**：`i_assertBuildConsistencyFor(projectRoot, identity)` 在四个入口（loop mergeback、run autocommit、串行上报即合回的回执、loop fulltest --rerun）执行验证 / git 写操作前调用：项目是本体项目 → 比对项目构建根；否则经 lite-http 探测 8888 / 7777 `/api/health`，对 projects 含项目根的服务比对 `build.root`；不一致抛 i_AtbError（文案含两侧 root、commit/dirty 取到的部分、服务端口、修正方式），探测不到 / 不在列表 / 同源一律放行。校验在 loop mergeback 里位于实施互斥与相位落账之前，拒绝不留任何相位与账本痕迹。
3. **提示词入口**：f_generatePrompt 的 mergeback / fulltest 动作行 `atb …` 改为 `node ${atbPath} …`（atbPath 参数已存在，与调度核对入口行同源）；串行模式（并发度 = 1）无这些动作行，不受影响。

**开源选型（REQ-20260909-015）**：本单为自研行为约束，无新增外部能力需求——构建身份取自 git 与路径、健康探测复用既有 lite-http 门面，无需引入开源库；未使用开源库，不创建 licenses.md。

## 风险与边界

- **误伤面**：校验只对「本体项目」与「缺省端口服务列表命中项目」两类组合拒绝；全部既有测试世界（demo 项目、无服务）与显式非缺省端口部署均放行（README 放行边界 EXPECT-05 + 影响面反查表）。
- **探测副作用**：未 t_mock lite-http 的既有用例在修复后会向本机 8888 / 7777 发两次真实回环请求（连接拒绝即返回，毫秒级）；如全量日志出现相关干扰，开发轮可再评估是否需要给共享夹具统一 t_mock——本单红灯用例自身全部 t_mock，不触真实端口。
- **测试世界 git 身份为 null**：lite 世界取不到构建 commit/dirty，红灯用例只断言 root 与文案要素，不断言 commit/dirty 内容（规格允许 null）。
- **同版本号新旧**：构建身份按代码位置区分，不尝试判断「谁更新」；拒绝逻辑只判同源与否，新旧判断（serve 场景）不在本单。
- **本单不做**：serve 复用判定的跨构建失真（建议单独登记）、项目 → 服务实例持久绑定、beta 准入策略、notice 短入口改造（README「未覆盖范围」「待人工确认」）。

## 实施记录（开发轮，2026-12-18）

**落码点位**（与分析轮方案的对应与两处必要偏差）：

- 新增 scripts/lib/build-consistency.mjs（叶子：core-base + litenvi 门面，不导入 core / batch 避免依赖环）：`i_executingBuildIdentity()` 按本模块自身位置推导构建根（scripts/ 上级 realpath，进程内惰性缓存）+ git 提交 / 脏标记（lite-child_process，取不到 null）+ package.json 真实版本；`i_assertDispatchBuildConsistency(dataDir, { action })` 做本体项目比对与缺省端口服务探测（lite-http，1.5 秒超时、连接拒绝即无服务），不一致抛带 `buildConsistency` 标记的 i_AtbError。本体项目判定与 project-resolve 的 i_isAtbProjectRoot 同口径（清单名 agent-team-board）加 scripts/atb.mjs 存在性（statSync 判在位——litenvi 内存卷对符号链接路径的 existsSync 恒为 false，不用 existsSync）；不直接 import project-resolve 是为了避免经 core 拉进整条编排链构成导入环，判定字段与缺失处理逐字对齐。同 dataDir 校验通过过一次即进程内缓存（串行合回 N 条不重复 2N 次端口探测；拒绝不缓存，修正后同进程重试会重新判定）。
- **同仓库检出宽限**（开发轮上报时实测发现的必要补充）：本体项目分支在「构建根同源」之外再加「同一 git 仓库的检出」宽限（git rev-parse --git-common-dir 一致）——条目工作区是主仓的 git worktree，工作区构建收口把本单改动合回主仓 dev 是认领工作流的基础动作（本单首次 report 的系统收口提交即被无宽限的校验拦下，挂起后修正）；共享同一 .git 的检出共享同一份分支历史，不属于「另一份代码操作别的项目」的事故场景。跨仓库（全局安装版对源码检出版）不宽限仍拒绝，事故场景的拦截不受影响。
- batch.mjs：`i_loopMergeback` / `i_loopFulltest`（仅 --rerun，归档留痕不发起测试不在范围）/ `i_retryAutoCommit` 函数开头校验（先于任何验证与 git 写）；`i_finishRun` 的无工作区 reported 分支（i_autoCommitForRun 快照归因同样写 dev）提交前校验；f_generatePrompt 并发块三行裸 `atb` 改 `node ${atbPath}`。
- worktree.mjs：**校验点落在两孪生合回体（f_mergeBack / f_mergeBackAsync）的「合回前验证通过、即将写 dev」时刻**——这是相对分析轮方案要点 2 的一处必要细化：SC-02 的装配期依赖首回合回照常执行合回前验证（lint 账本恰 1 次）而 SC-03 要求同一入口的回执被拒，两者唯一兼容点就是「验证失败时不拦（合回本就不会发生、没有 dev 写入）、验证通过即将写 dev 才拦」。两孪生外层兜底 catch 对带 buildConsistency 标记的错误原样重抛（回执拒绝 / 命令非 0）——若转成 f_fail 留痕，回执照常通过，SC-03 即被破坏。
- async 化连锁：合回体含异步探测后 f_mergeBack 变 async；f_withCloseoutLock 改 `Promise.resolve().then(action).finally(释放锁)`（原 `try { return action() } finally` 会在 Promise 建立即释放锁，收口互斥失效）；i_mergeBack 变 async，全部调用方（batch 的 i_finishRun / i_retryAutoCommit、manual-closeout 的手动收口与 cron 空闲补做）加 await。手动收口与 cron 补做的「永不抛错」契约保持：构建不一致的拒绝在两通道按「合回失败」同一形态挂起（工作区保留、reason 点名两侧构建根），人工用正确构建重试即闭环；批量通道（回执 / autocommit / mergeback）整体拒绝非 0 退出。
- server.mjs：/api/health 下发 `build: { root, commit, dirty }`、version 改读构建自身 package.json（读不到 null），既有字段不变。

**验证结果**（明细见 test-report.md）：

- 本单 9 条用例登记时 7 红 2 绿（SC-01 ~ SC-04、SC-06、SC-07 红；护栏 G1 / G2 绿），修复后全绿。
- `npm run lint`（eslint . --max-warnings 0）0 错误 0 警告。
- 关联既有用例回归 9 组共 135 例全绿（fulltest / autocommit / 提示词 / 并发 / mergeback 重跑 / env-atbdir / swift 路由 / loop 面板 / board 健康装配等，明细见 test-report.md）。
- 已知失败对比：主干遗留 11 条稳定失败（cron / deferred-mergeback 等 7 个文件，BUG-20261218-017 待修）修复前后同批对比——18 tests / 11 fail → 18 tests / 11 fail，无变化。
- 实跑验证（真实环境）：临时真实项目完整走 loop prompt → loop next → claim → report → receipt → 用提示词生成的 `node <绝对入口> loop mergeback` 实际执行——退出码 0、merged 1 条、全量测试自动发起并真实通过（开发机 8888 / 7777 真实看板在跑、projects 不含临时项目 → 探测放行，EXPECT-03 真实探测路径与 EXPECT-04 入口可执行性同时验证）；另以第二份构建（含修复的临时检出）对本体检出执行 `loop fulltest --rerun`，退出码 1，文案点名两侧构建根（git 提交 / 脏标记）与修正方式（EXPECT-02 真实拒绝路径验证）。

**过程残留（如实记录）**：异构拒绝实测第一轮误用了 `git worktree add` 检出（只含已提交内容、不含本单修改）——旧代码无校验对本体检出真实发起了一次全量测试，中途终止后在本仓工作区 runtime/dispatch/loop.json 留下 phase=fulltest / fulltestRun=running 残留；已用 `atb loop abort`（合法命令）终止本轮（aborted=true 留痕）。残留属应用数据、不进 git，不影响收口合回（合回不经 loop 相位）；后续在本项目重新开轮时由人工正常调度覆盖。
