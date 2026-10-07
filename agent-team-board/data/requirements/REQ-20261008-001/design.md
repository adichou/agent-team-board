# 设计 — REQ-20261008-001 插件自身源码写入门禁支持非 dev/main 分支豁免

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

2026-10-08：用户在 codex/tdd-mock 分支希望创建 scripts/tests/reqirement 下的控件入口测试。现有 state-guard 对该路径只检查插件源码归属与认领锁，不检查分支，校验结果为 exit 2。用户明确要求新建需求，将非 dev/main 豁免覆盖到插件自身源码。

REQ-20260924-005 中原有分支豁免仅针对被管理项目业务源码，并明确排除插件自身源码。本单调整这个边界，不宣称旧方案已经实施。

## 方案

### 分支与门禁矩阵

| 目标插件工作区分支 | 无有效认领锁 | 有有效认领锁 |
| --- | --- | --- |
| dev / main | 继续拒绝源码写入 | 沿用既有源码写入规则 |
| 其他明确本地分支 | 豁免源码写入的锁要求 | 沿用既有规则，无需额外分支限制 |
| 非 Git / detached HEAD / 判定失败或超时 | 不获得豁免，继续拒绝源码写入 | 沿用既有源码写入规则 |

dev/main 为精确本地分支名，不以名称包含 dev/main 判断，codex/dev-tool 等名称仍属于其他分支。detached HEAD 不按普通分支名 HEAD 豁免。

### 判定顺序

1. 状态文件直写、人工专属操作与提交门禁继续独立判断；不能以源码分支豁免提前返回整次工具调用成功。
2. 复用现有写目标识别及 realpath 祖先归一，识别目标是否落入插件源码保护范围。
3. 对实际源码写目标定位所属插件 Git 工作区；新建文件从最近存在祖先归一，独立 worktree 按该 worktree 的 HEAD 判定，软链接按实际写入落点判定。
4. 查询明确的本地符号分支，区分 detached HEAD 与失败；保留查询时限，结果不得跨工具调用长期缓存。
5. 明确非 dev/main 时仅跳过该写目标的认领锁检查；其余情况继续用既有有效锁判定。
6. Bash 含多个源码写目标时分别核验；无法可靠定位的目标或分支继续保守处理，不根据命令文本中的分支名称猜测。

### 影响范围

- scripts/state-guard.mjs：file 与 Bash 源码保护入口共享分支判定；不能移除状态或提交拦截。
- scripts/tests/：新增带本单编号的守卫测试，覆盖分支矩阵、真实 Git worktree 与路径归属。
- 根 AGENTS.md / AGENTS_en.md、skills/agent-team-board/SKILL.md 及实际关联说明：同步特性分支源码写入例外，保留人工状态与提交收尾边界；中英文文档同步。
- 如需更新 REQ-20260924-005 的关联说明，仅修改条目用户文档，不改变其状态。

### 开源选型说明

计划复用现有 Node 与 Git 能力进行局部门禁调整，不新增 npm 依赖。引入额外库的成本高于直接复用已有路径归一、命令解析与锁检测；实际开发若改变选型，补充版本及许可记录。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 不能用调用方仓库的特性分支为实际 dev/main 插件源码获得豁免，也不能把其他 worktree 的分支当作目标分支。
- 分支豁免允许特性分支直接写码，不允许自动把条目置为 accepted/planned/done、直接修改 runtime/status 或绕过提交通道。
- 对锁的现有约束与语义保持不变；不得通过删除或伪造锁来获得写入权限。
- 源码写入豁免不代表 report 可以自动提交没有归属的改动；收尾仍遵循现有归因及提交规则。
- 查询与执行之间的人工并发切分支仍存在时序边界；至少每次工具调用按目标实时判定，不持久复用旧分支结果。

## 当前进度

2026-10-08 已实施（zcode-batch-102-1）：state-guard.mjs 落地分支豁免——`pluginRootNormOf` 归一（realpath / 最近存在祖先回溯，返回 relPosix + 归一绝对落点 absNorm），`pluginSourceHitAbsOf` 合并「命中插件源码保护范围」判定；`gitBranchOfPluginWorkspace` 从写目标归一落点最近上溯 `.git`（worktree 的 `.git` 文件重定向到私有 gitdir）纯 fs 读取 HEAD 符号分支，`isValidGitBranchName` 按 git check-ref-format 保守校验，非 Git / detached HEAD / HEAD 损坏缺失一律 null（fail-closed）；file 模式 `denyIfSourceLocked` 与 Bash 模式 `bashRewritesPluginSource`（逐写目标）在无锁时先问分支豁免再拦。分支查询无子进程面（纯 fs，每次工具调用新进程、进程内按工作区根去重，不跨调用缓存）。文档同步：根 AGENTS.md / AGENTS_en.md、skills/agent-team-board/SKILL.md、REQ-20260924-005 README 关联说明。测试见 test-cases.md 红绿记录与 test-report.md。
