# 设计 — BUG-20261205-001 认领重建工作区后测试基线不校正：dev 上他单改过的用例被误判为本单修改，上报被拦

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：BUG-20261201-006（已经 `atb list` 核验真实存在，状态 done）。该单实现「重新认领时把本单没动过的测试文件条目换成目标分支最新版本」的基线校正机制（test-baseline.mjs `f_refreshSyncedFiles`），但校正的触发条件依赖认领流程返回 `baselineSync`，而认领流程当时只给「复用」分支接上了这个返回值；「新建/重建」分支（worktree.mjs 第 308-353 行）漏接，校正形同未启用。BUG-20261128-007（退回已计划后基线不随 dev 更新）是同一症状的更早一环，本单是它在「重建」路径上的残留面。

## 根因分析

认领链路（core.mjs `i_claim`，第 1014 行与第 1030 行）：

1. `worktree = i_ensureWorktreeForClaim(...)` —— 两条路径行为不一致：
   - 「复用」分支（worktree.mjs 第 286-306 行）：同步 dev 成功后计算 `baselineSync = { priorHead, targetTip }` 并返回；
   - 「新建/重建」分支（第 308-353 行）：建工作分支 / `worktree add` / 硬重置到 dev 最新提交并同步后，只返回 `{ path, branch, state, bookmark, syncConflicts }`，没有 `baselineSync`。
2. `i_captureManualTreeSnapshot({ ..., baselineSync: worktree?.baselineSync })` → `i_captureTestBaseline(..., baselineSync)`：重建路径传入 null。
3. 非干净周期沿用上一份清单时走 `f_refreshSyncedFiles`（test-baseline.mjs 第 203-227 行），第 204 行 `if (!baselineSync) return previousFiles;` 直接返回旧清单——「目标分支改过、本单没动过的文件换成目标分支版本」「目标分支已删除的文件移出清单」两项校正都没有执行。
4. 上一轮收口合回成功后 `f_retryWorktreeCleanup` 已把工作区目录、工作区记录和工作分支一并删除（worktree.mjs 第 1217-1242 行），所以「收口成功 → 再次认领」必然走重建分支，触发面不是边角：每一条「完成一轮后又重新认领」的非干净周期条目都会走到。

后果：基线清单里留的是上一轮认领时的文件版本；dev 在两轮之间被他单改过的测试文件，上报时 `i_checkConfirmedCases`（case-protection.mjs 第 169-253 行）按「旧基线 vs dev 新版本」逐用例对照，把 dev 带入的改动判成「本单修改已确认用例」，误拦上报，且给出的恢复指引会回退他单已合入的改动。

## 方案

修复方向（供开发执行，具体以实现为准）：让「新建/重建」分支在同步成功后同样返回 `baselineSync`，与复用分支共用同一校正机制——

- 在重建分支 `i_syncWorktreeToDev` 成功后读取工作区 HEAD（重建后 HEAD 必为 targetTip：工作分支缺失时直接建在 targetTip，残留时已硬重置到 targetTip），构造 `{ priorHead: <当前 HEAD>, targetTip }` 随返回值带出；同步失败（冲突）时不带，与复用分支口径一致。
- `f_refreshSyncedFiles` 无需改动：它只使用 `targetTip` 与校正时工作区当前 HEAD 比对（priorHead 本就不参与判定），重建后 HEAD === targetTip 时，「工作区当前提交里的版本 = 目标分支版本」这一校正判据自然成立，改过/删除两类条目分别被校正、移出。

**开源选型（REQ-20260909-015）**：本单是仓库内部两分支返回值接线的缺陷修复，纯逻辑改动，不引入任何新依赖；评估过通用 Git/差异类开源库，均与本问题无关，无合适库可复用（自研理由：引入成本高于自研的原因——问题本身不涉及可外部化的通用能力）。

## 风险与边界

- 校正只影响「非干净周期 + 沿用上一份清单」的重新认领；干净周期（首次认领、驳回重开、新一轮分析后重新留存）按当前工作区重拍，与本修复无关。
- 不存在「把本单改动洗白」的窗口：重建时本单上一轮改动要么已随收口合回进 dev，要么随硬重置丢弃（SPEC-12 既有口径），校正判据「工作区当前提交 = 目标分支版本」始终以实际内容为准；认领后工作区里的未提交改动由快照脏路径排除（`snapshot.entries` 命中不校正）。
- 上报拦截的 `targetDeleted` 兜底（case-protection.mjs，删除场景已放行）与本次校正并存，校正后两处口径一致；护栏行为（干净周期重拍、复用分支现状、未校验/损坏口径）见 README「不可改变的既有行为」。
- 测试基线留存失败不阻断认领、上报保护语义不放宽——既有红线不变。
