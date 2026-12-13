# 设计 — REQ-20261208-002 已接受的技能文档建议改为在「文档提交」时应用并提交

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布文档线的第 ③ 步「文档提交」原来只提交根目录发布文档；已接受的技能文档建议要到第 ④ 步「文档合并」才应用并提交。人工在 BLD-20261207-001 上实际操作时发现接受后点「提交」技能文档一字未动，决定把「应用并提交技能文档」挪到第 ③ 步，第 ④ 步只负责合进 main。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单未引入新的开源库——全部改动复用项目内既有函数（`i_applyAcceptedSkills` / `i_commitSkillDocs` / `i_recordDocsSkillsCommit` / `i_skillsMergeGate` 等），无需评估外部依赖，不创建 licenses.md。

**核心做法：共用同一个应用函数，两个入口调用（不写两份）。**

1. **`scripts/server.mjs`**
   - `i_applyAcceptedSkills(root, board, v, { validateOnly = false })`：从合并路由附近挪到 `POST /api/build/docs/commit` 定义之前（两处都能调用的位置）。应用逻辑本体（校验原文恰好出现一次、缺失类按位置插入 / 文末追加、`i_commitSkillDocs` 单独提交、`i_recordDocsSkillsCommit` 落账）保持原语义；新增 `validateOnly` 分支——执行到校验为止（stale 同样标过期并抛「原文已变化」），不写盘不提交，供提交入口在发布文档提交之前做校验。同一轮已应用过（`v.docsSkills.runId` 相同）时校验与应用都直接返回既有提交，不重复应用（SPEC-04）。
   - stale 抛错文案从「已暂停合并……再合并」改为中性的「已暂停应用、未改写任何文件；请重新核对 AI 技能核对后再提交或合并」（两个入口共用，测试断言的「原文已变化 / 文件路径 / 重新核对」三要素不变）。
   - `POST /api/build/docs/commit`（SPEC-01/02/05）：审核门禁与 `i_assertOnDev` 之后、`i_commitPublishDocs` 之前，先判 `skcApplicable`（最新一轮核对 `phase === 'done'` 且待处理数为 0——没做 / 进行中 / 中断 / 还有待决断建议时不拦、不应用）；可应用时先 `validateOnly` 校验（不过则整批停下，发布文档也不提交），发布文档落地后再调完整应用（写盘 + dev 单独提交 `docs: 技能文档 <计划号>`，两笔相邻、发布在前）。noop（重新提交空操作）与非 noop 两个返回分支都带 `skillsCommit`。
   - `POST /api/build/docs/merge`（SPEC-03）：门禁与调用不变，仅注释更新——提交时已应用过的轮次返回既有提交交给重放，核对后于提交才收尾的轮次在此兜底应用，行为与改动前一致。
2. **`scripts/web/actions/build.mjs`**
   - 新增纯函数 `skillsApplyPending(plan)`：最新一轮核对已收尾、还有已接受建议、且这一轮未应用（`plan.version.docsSkills.runId` 不是这一轮）→ true。
   - `commitControls` / `commitDocs`：「发布文档已提交」的短路按 `committed && !skillsApplyPending(plan)` 判定——有未应用的已接受建议时按钮保持「⑤ 提交」可点、点击发起请求（SPEC-05）；已应用轮次维持「⑤ 已提交 ✓」禁用与短路提示（SPEC-04）。
   - 提交成功 toast 仍含「文档已提交」，`data.skillsCommit` 存在时追加「；技能文档已应用（8 位短号）」（noop 分支同口径）。
   - 「AI 技能核对」按钮悬浮提示与决断注释改为提交时应用口径。
3. **`scripts/web/build.js`**（SPEC-06）
   - 技能块标题行下新增说明行 `.bld-skills-apply-note`「已接受的建议将在点「提交」时写入文件并提交」（有技能时常驻）。
   - 「接受」「全部采纳建议」按钮悬浮提示改为提交时应用口径。
   - 状态章升级：`skcAppliedChip`——建议 `decision === 'accepted'` 且属于当前已应用轮次（`docsSkills.runId === skillsCheck.runId`）时显示「✔ 已应用 + 8 位提交短号」（绿色，与「已接受」同色系）；新一轮未应用的建议仍显示「已接受」。
   - 过期说明文案改为「……提交已暂停，请重新核对。」。
   - 「文档合并」页说明文字未动（现状只讲 cherry-pick 重放与重试幂等，已满足「不再提应用」）。
4. **`scripts/web/i18n.js`**（SPEC-07）：技能块说明行、两个按钮悬浮提示、状态章「已应用」、过期说明、带技能短号的提交成功 toast（EN_DYNAMIC 两条）登记中英词条；文件路径、技能名、提交主题、短号不翻译。

## 风险与边界

- 校验在发布文档提交之前（SPEC-02 不产生「发布文档提交了、技能文档没提交」的半完成状态）；写盘提交在发布文档之后（相邻两笔、发布在前）。
- 提交不受技能核对门禁限制（核对没做 / 进行中 / 待决断时照常提交发布文档，技能文档由合并兜底，门禁不变）。
- 无技能项目：`skcApplicable` 恒 false（无 run）且应用函数入口即返回 null，提交与合并行为与改动前完全一样。

## 实施记录（2026-12-14 开发轮）

按 v2 模式实施完毕，lint 通过（`npm run lint` 0 错误 0 警告）。关联用例结果：

- `build-skills-commit-docs-req-20261208-002.test.mjs`：**4/4 通过**（SC-05～SC-08 全绿）。
- `build-skills-doc-req-20261201-007.test.mjs`：**11/12 通过**，SC-SKILL-06 挂在其第 458 行断言。

**SC-SKILL-06 第 458 行断言与同用例 seed 数据矛盾（用例自身有误，走交回分析）**：seed（同文件第 65 行）写 `skills/README.md` 内容为 `'# 技能目录说明\n'`（带尾换行），而断言期望 `'# 技能目录说明'`（无尾换行），严格相等恒假——与实现无关（lite-fs 写读原样存取、无换行规范化；本实现与改动前实现都不会改写这个范围外文件，文件保持 seed 原样）。旧实现下该用例红灯挡在预期 2（「dev 头两笔」断言），这条新断言从未真实执行过，属分析轮写入时的笔误。修法二选一（分析轮定）：断言期望补尾换行，或 seed 改为不带换行写入。完整测试输出见 `agent-team-board/runtime/dispatch/runs/run-20261214-1018/test-out-skills-doc.log`（绿：4/4 新用例，另存 test-out-skills-commit.log）。

除该断言外，SC-SKILL-06 的其余断言（提交前不改写、dev 相邻两笔、SKILL.md 替换、被拒绝文件不动、合并只重放、重试幂等、兜底世界）全部通过——11/12 中的挂点仅此一处。

## 分析轮修订（2026-12-14 交回分析核实）

上述笔误已核实成立并按第一种修法修订：seed（第 65 行）写的 `'# 技能目录说明\n'` 与本文件全部 seed 文件一致，是真实 markdown 文件形状（按分析方法步骤三「测试数据用真实形状」不应改 seed），故把第 458 行断言期望值改为同值含尾换行。main 侧第 471 行经 `f_git` 的 `stdout.trim()` 对比，无尾换行期望本来就正确，不动。用例方法名与 test-cases.md 引用块不变。

修订后真实执行（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261208-002）：

- `node --test scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs`：12/12 通过，SC-SKILL-06 转绿；
- `node --test scripts/tests/ui/build/build-skills-commit-docs-req-20261208-002.test.mjs`：4/4 通过；
- `npm run lint`：0 错误 0 警告。

README 规格与 SPEC-01～07 决议维持上一轮分析的人工确认成果，本轮只修用例数据错误，未删改任何验证标准。

## 第 2 轮开发核对（2026-12-14）

本轮进入停放保留的原工作区（分支 `atb/REQ-20261208-002`），按第 2 轮任务口径只做核对与补记录，无源码改动：

- 核对分析轮修订现场：工作区唯一未提交差异为 `scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` 第 458 行断言期望补尾换行（`'# 技能目录说明'` → `'# 技能目录说明\n'`），与分析轮修订记录一致；seed 未动，用例方法名与 test-cases.md 引用块未变。
- 关联用例复跑全绿：`node --test scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` 12/12 通过（SC-SKILL-01～12，含 SC-SKILL-06 转绿）；`node --test scripts/tests/ui/build/build-skills-commit-docs-req-20261208-002.test.mjs` 4/4 通过（SC-05～SC-08）。
- `npm run lint`：0 错误 0 警告。
- 七条规格（SPEC-01～07）实现维持第 1 轮成果，未再改动源码；本轮仅补写本实施记录。
