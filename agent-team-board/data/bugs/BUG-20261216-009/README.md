# BUG-20261216-009 全量测试红灯：REQ-20261215-003 改包内 atb-req 技能 description 未同步宿主插件壳文件，SC-07 断言壳与包内一致失败

- 状态：以看板为准（2026-12-16 人工已接受）
- 归属：独立 Bug
- 引入来源：REQ-20261215-003（feat 提交 46ac09064 改包内 atb-req 技能 description 时未同步宿主插件壳文件；单号经 `atb show` 核验存在，状态 merged）
- 创建：2026-12-16T03:30:49.415Z

## 问题现象

一次全量测试（fulltest-2026-12-16T03-22-05-440Z.log，被测提交 c0ceee5f4）只失败 1 例：`scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 的 SC-07「宿主插件技能改壳且清单指向壳目录」（日志 859 行），失败断言是第 199 行「atb-req 壳与包内技能的 description 应一致」。上一轮全量（提交 80608102f）该用例还是通过的。

已复现，不是偶发：在本单工作区单跑该测试文件，7 例中仅 SC-07 失败，失败诊断显示两份文件 description 只差一处——包内 `skills/atb-req/SKILL.md` 已是「…「已计划」「已合入」…」，宿主插件壳 `plugin/skills/atb-req/SKILL.md` 还是旧文案「…「已计划」「待测试」…」。

影响：全量测试被这 1 例卡红，挡住依赖全量绿灯的收口流水；同时发给宿主插件的 atb-req 技能描述带着已经不存在的状态词——REQ-20261215-003 之后状态机里已没有「待测试」，宿主技能列表里用户按这份过时触发词匹配任务，会以为看板还有「待测试」档。

## 复现步骤

1. 准备：任一仓库工作区（dev 或本单工作区 `atb/BUG-20261216-009` 均可），先 `npm install` 装好依赖。
2. 从真实入口执行：`node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`（全量 `npm test` 同样会跑这条用例）。
3. 记录出现问题的位置及结果：SC-07 失败、其余 6 例通过，诊断信息是 description 逐字 diff——壳含「待测试」、包内含「已合入」，失败断言位于该文件第 199 行。
4. 定位差异来源：对比 `plugin/skills/atb-req/SKILL.md` 与 `skills/atb-req/SKILL.md` 第 3 行 frontmatter description，唯一差异是「待测试」与「已合入」两个词；atb-refine、atb-dev 两个壳已逐一核对，均与包内一致，仅 atb-req 一处失配。

## 预期行为

- **EXPECT-01 修复动作：壳文件 description 与包内对齐，只改这一行**——把 `plugin/skills/atb-req/SKILL.md` frontmatter description 里「已计划」「待测试」的「待测试」改为「已合入」，与包内 `skills/atb-req/SKILL.md` 逐字一致，其余字符一律不动。验收条件：两文件第 3 行 description 逐字相同；`git diff` 只含 `plugin/skills/atb-req/SKILL.md` 这一个文件、这一行；不修改测试，不修改 `scripts/` 与包内技能正文。
- **EXPECT-02 回归口径：复现命令恢复全绿**——按复现步骤第 2 条执行，同文件 7 例全部通过（SC-07 由红转绿）。验收条件：`node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 退出码 0；`npm run lint` 0 错误 0 警告；全量 `npm test` 不再有本单失败。
- **EXPECT-03 其他使用点不受影响**——修复不得波及其他交付物与既有行为：atb-refine、atb-dev 两个壳保持与包内一致（分析时已核对一致，修复后仍应一致）；包内 `skills/atb-req/SKILL.md` 不回退；看板运行时目录的技能副本（`agent-team-board/runtime/skills/`）由 atb 命令从包内技能刷新，不随本修复改动（主仓副本已核对为「已合入」）；npm 发布产物随下次发布自然带上修复后的壳。验收条件：`git diff` 范围与 EXPECT-01 一致；全量测试无新增失败；两份插件清单（`.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json`）与 `package.json` files 不需要任何改动——它们只透传壳文件，不复制内容。

### 界面设计（不涉及）

#### 界面展示

不涉及界面改动：本单只同步宿主插件技能描述文本里的一个触发词，不改看板任何区块、控件或状态反馈。
