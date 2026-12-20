# 测试用例

## 用例统计

修订 3 条既有配置用例。旧用例共用 1.2.0 预期，本单更新为 1.3.0，保留清单格式和本地链接检查。锁文件用例补充正式包路径检查。

复工轮（2026-12-19，dev-loop-15）按人工决策追加修订 REQ-20261202-002 的 SC-03 探针用例（scripts/tests/config/eslint.config.test.mjs），并授权修复 2 处既有用例的裸 setImmediate 让路写法（写法共 2 处，涉及 3 条用例：命令行用例 SC-01 / SC-02 共用同一排空辅助，界面用例 SC-13 各自改写）；上报时被已确认用例保护闸门拦下，按闸门口径交回分析补登记。分析轮（2026-12-19，refine-25，run-20261219-032006-4e53）把这 4 条修订逐项登记进下方「受影响用例说明」，不新增本单用例，条目用例数与 README 规格均不变。

再分析轮（2026-12-19，refine-4，run-20261219-085304-5073）：人工退回（缺失原因「验收标准待补充」）。本轮把 SPEC-02 的验收口径按 hold 第 1 轮人工决策 q1/q3 补写进 README 与本文件——lint 达标线明确为「本单改动文件与关联测试文件零诊断」，全仓遗留违规归属 REQ-20261217-001；全量测试除与本单无关的既有并发偶发外须通过。不改用例清单与断言，SC-01～SC-03 及其引用不变；本轮无新登记红灯用例。

### 受影响用例说明（4 条既有用例按人工决策修订，2026-12-19 分析轮登记）

插件 1.3.0 起全局定时器规则（`atb/no-blacklist-module-imports` 的定时器检出，规则面来自 REQ-20261217-001）把「测试代码里裸 setTimeout / setImmediate」一律报为 error。这改变了 1 条既有用例的旧预期、暴露了 3 条既有用例共 2 处的合入回归写法，合计修订 4 条其他条目的已确认用例。开发轮（dev-loop-15）已按人工决策修订并在工作区验证通过；因改动的是认领时已有的用例正文，上报须先经分析登记——本分析轮（refine-25，run-20261219-032006-4e53）逐项登记如下，修订依据为 hold 第 1 轮问题 2 与问题 3 的人工答复（2026-12-18 作答，留痕 `runtime/holds/decisions/REQ-20261217-009.md`）。4 条都是其他条目的用例，不进本单登记引用（不新增 code-ref 引用块）；本单 README 规格、下方三条登记用例（SC-01～SC-03）与其断言口径不变。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261202-002 SC-03 测试代码直接用真实定时器推进场景被报为 error | scripts/tests/config/eslint.config.test.mjs / testRealTimerInTestReported | 该单 SPEC-02「真实定时器禁令」的探针边界：原「竞赛与让路不报」的放行面退役，「测试代码里的裸定时器一律报出」成为新的正确行为 | Promise.race 内裸 setTimeout 与裸 setImmediate 让路两处探针输入由「零诊断」改为「各报 1 条 error」；真实定时器闸门行由恰好 1 条 error 改为 2 条（原真实定时器禁令 + 新全局定时器规则），其 clearTimeout 行另报 1 条 | 合规写法统一改走 lite-timer 门面（保持零诊断）；新增边界违规探针把「竞赛与让路的裸定时器各报 1 条」钉成回归防线；闸门行断言改为 3 条 error（闸门行 2 条 + clearTimeout 行 1 条）。经 hold 第 1 轮问题 3 人工授权（2026-12-18），不另立条目，用例单号仍为 REQ-20261202-002 | `node --test --test-name-pattern "测试代码直接用真实定时器推进场景被报为 error" scripts/tests/config/eslint.config.test.mjs` → 1 例通过（2026-12-19 实测） |
| BUG-20261218-018 SC-01 无清理记录时如实拒绝并提示，不伪报成功 | scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs / testNoCleanupRecordRefusesWithoutSuccessLie | 用例行为不变：拒绝形态、退出码与提示断言原样保留；只改共享排空辅助 f_settle 的等待写法 | 让路等待由裸 setImmediate 轮次改为 lite-timer 门面（`t_mock` 冻结时钟 + `t_advanceMs(0)` 推进轮次，`t.after` 还原）；孤儿拒绝照常落定，断言预期值不变 | 该处裸 setImmediate 是 BUG-20261218-018 合入带回的回归（晚于迁移条目 REQ-20261212-004 的清零验收），被插件 1.3.0 全局定时器规则拦截；经 hold 第 1 轮问题 2 人工授权按迁移条目已定口径改走 lite-timer 的 setTimeout(…, 0)，不另开单 | `node --test scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` → 4 例全过（2026-12-19 实测） |
| BUG-20261218-018 SC-02 无清理记录时 --json 不输出空成功对象 | 同上文件 / testNoCleanupRecordJsonRefusesCleanly | 同 SC-01：行为不变，只改共享排空辅助的等待写法 | 同 SC-01（同一 f_settle 辅助；调用点随辅助签名改为 f_settle(t)） | 同 SC-01（同一决策与口径） | 同 SC-01 命令 → 4 例全过含本例 |
| BUG-20261202-007 SC-13 中断后再次复验可完整走完 | scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs / testReverifyAfterInterruptCompletes | 用例行为不变：中断后复验完整走查的断言原样保留；只改持有者死亡探测循环的让路写法 | 探测循环每轮让路由裸 setImmediate 改为 liteTimer.setTimeout(resolve, 0)；该文件时钟未冻结，lite-timer 未 mock 时零延时透传事件循环，等待语义不变 | 同上（同源回归 + 插件 1.3.0 拦截 + hold 第 1 轮问题 2 授权），改走 lite-timer，不另开单 | `node --test --test-name-pattern "中断后再次复验可完整走完" scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` → 1 例通过（2026-12-19 实测） |

四条用例所在文件 ESLint 零诊断（连同 scripts/tests/config/package.test.mjs，`npx eslint --max-warnings 0 <四个测试文件>` 退出码 0，2026-12-19 实测）。修订只动上述用例正文与其直接调用的排空辅助，其余断言未动；REQ-20261202-002、BUG-20261202-007、BUG-20261218-018 三个条目自身的用例文档不随本单改动（人工决策定为「在本单记录、不另立条目」），后续如需对齐由各自条目的轮次处理。

| 编号 | 名称 | 文件 | 方法 |
| --- | --- | --- | --- |
| SC-01 | 清单生态依赖只写 npm 精确正式版本 | scripts/tests/config/package.test.mjs | testManifestEcosystemDependenciesUseNpmExactVersions |
| SC-02 | 清单登记键含五部分约定内容 | scripts/tests/config/package.test.mjs | testManifestRegistryKeyHasFiveSections |
| SC-03 | 锁文件没有本地链接残留且与清单一致 | scripts/tests/config/package.test.mjs | testLockfileHasNpmEntriesWithoutLocalLinks |

运行命令 `node --test scripts/tests/config/package.test.mjs`。上述三例预计因 1.2.0 基线失败，实际升级后需通过。

### SPEC-01 将根清单中的 litenvi-node 与 atb-eslint-plugin 精确锁定为 1.3.0，保留各自依赖分组，仅更新这两个直接依赖，并同步清单的依赖登记。

##### SC-01 清单生态依赖只写 npm 精确正式版本

读取真实清单，两个现有依赖分组均应声明 1.3.0。

```code-ref-js
{"path": "scripts/tests/config/package.test.mjs", "method": "testManifestEcosystemDependenciesUseNpmExactVersions"}
```

##### SC-02 清单登记键含五部分约定内容

读取真实清单的登记键，两条依赖登记均应写明 1.3.0。

```code-ref-js
{"path": "scripts/tests/config/package.test.mjs", "method": "testManifestRegistryKeyHasFiveSections"}
```

### SPEC-02 锁文件根声明与清单一致，两个直接依赖解析至 npm 注册表的 1.3.0 正式包，干净安装后本单改动文件与关联测试文件 lint 零诊断、关联用例与全量测试通过（全仓遗留违规按 2026-12-18 人工决策 q1 口径处置，见下方验收标准）。

##### SC-03 锁文件没有本地链接残留且与清单一致

读取真实清单与锁文件，根声明一致，直接依赖条目为 1.3.0，来源为相应的 npm 正式包。

```code-ref-js
{"path": "scripts/tests/config/package.test.mjs", "method": "testLockfileHasNpmEntriesWithoutLocalLinks"}
```

## 人工核验

升级前确认版本已发布及迁移已合回，安装或核验失败时停止交付。

实跑结果：上述三条用例均因基线尚为 1.2.0 报红，其余同文件用例通过。关联文件 ESLint 通过。

### 实跑结果（2026-12-19 升级执行轮，dev-loop-3）

前置条件核验通过：litenvi-node 与 atb-eslint-plugin 的 1.3.0 均已在 npm 官方源可查；定时器迁移 REQ-20261212-004 已合入（状态 merged）。随后按清单「//」键登记的步骤执行 `npm install <包名>@1.3.0 --save-exact`（分两步）、同步登记键、`npm ci` 干净安装，安装后两个直接依赖均为 1.3.0 正式包。

- 三条关联用例（SC-01 / SC-02 / SC-03）升级后全部通过，`scripts/tests/config/package.test.mjs` 同文件 10 例全绿；插件 1.3.0 保留的 litenvi-node 1.2.0 间接依赖符合 README 允许口径。
- **lint 未达零错误（14 处，全部由 1.3.0 新启用的规则报出，升级前不存在）**：
  - 12 处 `atb/no-unregistered-browser-global-export`（1.3.0 新规则，来自插件的 REQ-20261217-001）：分布在 scripts/web 的 bridge.mjs、http.mjs、build.js、case-ref.js、commands.js、diff-view.js、i18n.js、md-rich.js。本仓同名条目 REQ-20261217-001「接入页面全局写入检查并整改看板浏览器桥接」还是 submitted，其说明写明「使用包含该规则的版本后验收」——即排在本升级单之后处理。
  - 2 处 `atb/no-blacklist-module-imports`（1.3.0 起该规则检出全局定时器裸调用）：两份测试文件里的裸 `setImmediate` 让路写法（BUG-20261218-018 合入引入，晚于迁移条目的清零验收）。litenvi-node 的 lite-timer 未导出 setImmediate，可按迁移条目已定口径改为 lite-timer 的 `setTimeout(…, 0)` 让路。
  - 完整清单见执行账本 `runtime/dispatch/runs/run-20261219-1229/lint-after-upgrade-1.3.0.txt`。
- **全量测试 2281 例通过 2278 例**，3 例失败中：
  - 1 例由升级引起：`REQ-20261202-002 SC-03`（scripts/tests/config/eslint.config.test.mjs）的探针断言「Promise.race 里的裸 setTimeout 与 setImmediate 让出不报」，1.3.0 新全局定时器规则改变了这个现状（探针第 19、20 行各得 1 条 error）。修订该例预期属于改动其他条目的已确认用例，待人工定处置。
  - 2 例与升级无关：`retire-batch-settings-req-20261124-004` 的 SC-07 / SC-08，单跑该文件 8 例全绿，属全量并发下的负载偶发（既有稳定性问题，与 v2.0.1 发布前登记过的同类先例一致）。

**结论：依赖升级本体（SPEC-01 与 SPEC-02 的清单锁文件部分）已完成并验证；SPEC-02 的「lint 零错误、全量测试通过」验收按当前条目分工无法在本单内独立达成，已声明待人工决策（hold），升级现场保留在工作区。**

### 实跑结果（2026-12-19 复工执行轮，dev-loop-15，run-20261219-1238）

三项人工决策（hold 第 1 轮）均已作答并按决策继续实施：

- **q2 修复**：2 处裸 setImmediate 让路按迁移条目已定口径改走 lite-timer——`worktree-cleanup-cli-bug-20261218-018` 的排空辅助改为 t_mock 装配 + `t_advanceMs(0)` 轮次（满足 lite 门面装配纪律，tickAsync 口径下孤儿拒绝照常落定），`worktree-reverify-async-bug-20261202-007` SC-13 的持有者死亡探测改为 `liteTimer.setTimeout(resolve, 0)`（该文件时钟未冻结，原生透传语义不变）。两文件单跑分别 4/4、8/8 全过。
- **q3 修订**：REQ-20261202-002 SC-03 探针预期按新规则行为修订（见「受影响用例说明」），修订后该文件 32 例全绿；新增的边界违规探针把「竞赛与让路的裸定时器各报 1 条」锁定为回归防线。
- **关联用例**：`npm ci` 干净安装后（litenvi-node 与 atb-eslint-plugin 均解析至 npm 注册表 1.3.0 正式包，插件保留的 litenvi-node 1.2.0 间接依赖符合 README 允许口径），本单 3 条关联用例通过，`package.test.mjs` 同文件 10 例全绿。

验证口径与结果（人工决策 q1 的 lint 口径：本单改动文件与关联测试文件零诊断）：

- **lint**：本单改动与关联测试文件零诊断；全仓余 12 处 `atb/no-unregistered-browser-global-export`（scripts/web 8 文件，1.3.0 新规则报出的既有写法），按 q1 决策归属 REQ-20261217-001（submitted，排本单之后整改），不修改 lint 配置、不登记白名单。原 2 处定时器违规已清零。完整清单见执行账本 `runtime/dispatch/runs/run-20261219-1238/lint-after-fixes-1.3.0.txt`。
- **全量测试**：2281 例通过 2280 例。唯一失败为 `retire-batch-settings-req-20261124-004` SC-07（全量并发下的既有负载偶发，与上轮 SC-07/SC-08 同源；该文件单跑 8 例全绿，见 `runtime/dispatch/runs/run-20261219-1238/retire-batch-settings-solo.txt`），与本单改动无关。
- **界面用例稳定性复核**：本单修改的界面用例文件 `worktree-reverify-async-bug-20261202-007` 单跑循环 3 轮全部通过（各 8/8），并与同族相邻文件 `worktree-drawer-req-20261125-005` 并行跑一次通过（合计 20/20）。

**结论：升级本体与三项人工决策处置全部完成并验证；SPEC-02 验收按 q1 决策口径达成（本单文件零诊断、全量测试除既有偶发外全过，偶发已单跑复核并如实记录）。**

### 实跑结果（2026-12-19 复工上报轮，dev-loop-26，run-20261219-1248）

分析轮（refine-25）把 4 条修订登记进本文档后条目复工。本轮未改动任何代码与用例，工作分支现场与上一执行轮一致（清单与锁文件 1.3.0、4 条用例修订在位），复跑验证确认仍然全绿：

- **关联用例**：`node --test scripts/tests/config/package.test.mjs` → 10 例全过（含 SC-01 / SC-02 / SC-03）。
- **受影响用例**：`eslint.config.test.mjs` 32 例全过（含修订后的 REQ-20261202-002 SC-03）；`worktree-cleanup-cli-bug-20261218-018.test.mjs` 4 例全过；`worktree-reverify-async-bug-20261202-007.test.mjs` 8 例全过（含改走 lite-timer 的 SC-13）。
- **lint**：本单四个关联测试文件单独跑 `npx eslint --max-warnings 0` 退出码 0（零诊断）；全仓 `npm run lint` 仍为 12 处 `atb/no-unregistered-browser-global-export`（scripts/web 8 文件的既有写法，与上一执行轮清单完全一致），按 q1 决策归属 REQ-20261217-001，本单不处理。完整输出见执行账本 `runtime/dispatch/runs/run-20261219-1248/lint-after-fixes-1.3.0-devloop26.txt`。

**结论：复工轮复跑验证全部通过，与上一执行轮结果一致，条目具备上报条件。**

### 实跑结果（2026-12-19 再复工复验轮，run-20261219-1268）

条目经人工退回补验收口径后复工（分析轮 refine-4 已把 q1/q3 口径写进 README 与本文件）。本轮零代码改动，复跑验证与上一执行轮一致：

- **前置与依赖**：清单与锁文件均锁 litenvi-node 1.3.0 与 atb-eslint-plugin 1.3.0（插件保留的 litenvi-node 1.2.0 间接依赖符合允许口径）；4 条受影响用例修订在位。
- **关联用例**：`node --test scripts/tests/config/package.test.mjs` → 10 例全过（含 SC-01 / SC-02 / SC-03）；`eslint.config.test.mjs` 修订探针例通过；`worktree-cleanup-cli-bug-20261218-018.test.mjs` 4 例全过；`worktree-reverify-async-bug-20261202-007.test.mjs` SC-13 例通过。
- **lint**：本单 4 个关联测试文件 `npx eslint --max-warnings 0` 退出码 0（零诊断）；全仓遗留 12 处 `atb/no-unregistered-browser-global-export`（scripts/web 8 文件既有写法）按 q1 决策归属 REQ-20261217-001，本单不处理。

**结论：按 q1 口径验收达成，条目具备上报条件。**
