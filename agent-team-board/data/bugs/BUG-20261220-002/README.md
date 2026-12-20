# BUG-20261220-002 全量测试 50 个用例红灯：项目识别为 TypeScript 后，分析回执的技术栈一致性检查拒绝了本仓库的 .mjs 夹具用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T23:38:12.786Z
- 范围版本：2026-12-20 第二次分析，按人工答复重新界定（见「范围怎么变的」）

## 问题现象

一句话：**本仓的测试夹具在造「TypeScript 项目」「混合栈项目」时，是直接复制本仓真实的 package.json 来当假项目清单的；REQ-20261218-014 合回后，本仓清单里多了 `"atb": { "language": "js" }` 这句显式声明，夹具把它一起抄了进去，于是假项目不再被识别成 TypeScript 项目，原本验证 TS / 混合栈行为的 6 个既有用例在 dev 上变红。**

背景交代（这条 Bug 的来历）：

- 本单最初登记的现象是「dev 全量测试约 50 例红灯」。根因是 BUG-20261217-017 给 `atb refine done` 加了一道技术栈一致性检查，并把本仓识别成 TypeScript 项目（因为本仓清单声明了 typescript 依赖），于是所有经它核验 `.mjs` 用例的既有测试一起红。
- 修法落在 REQ-20261218-014：package.json 可以用 `"atb": { "language": "js" }` 显式声明项目语言，本仓清单已这样声明。合回后原先那 50 例已全部恢复绿灯（核对证据见「原 50 例红灯的核对结论」）。
- 但 014 的声明带来了一个新的连带问题，就是本单一句话所说的夹具继承问题。

受影响的 6 个既有用例（证据：主仓 `agent-team-board/runtime/dispatch/fulltest-2026-12-20T05-37-53-420Z.log`，被测提交 c1a54c5f6 含 014；2026-12-20 在本单工作区 dev 代码上复测结果一致）：

| 测试文件 | 用例 | 红灯时看到的现象 |
| --- | --- | --- |
| scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs | SC-01 TS项目分析领取提示标注TypeScript并写明生成约定 | 领取提示的技术栈标注是「Node.js」，断言要求含 TypeScript |
| 同上 | SC-02 TS项目开发调度提示词写明同一生成约定 | 调度提示词技术栈标注是「Node.js」，断言要求含 TypeScript |
| 同上 | SC-03 混合栈项目技术栈标注并存且生成约定并存 | 标注是「Node.js + Swift」，缺 TypeScript |
| scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs | SC-02-01 TS项目命中js与ts且主栈为ts | 标注是「Node.js」，断言要求含 TypeScript |
| 同上 | SC-02-03 混合项目全部命中且主栈为swift | 标注是「Node.js + Swift」，缺 TypeScript |
| scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs | SC-02 TS项目提示语言显示名与配置按栈取值 | 提示按纯 JS 栈取值，与 TS 栈预期不符 |

6 例的失败类型都是断言失败（`ERR_ASSERTION`），不是环境或加载错误；用例的业务断言本身没有写错，错的是夹具的前置数据。

## 复现步骤

1. 准备环境：本仓 dev 分支（含 REQ-20261218-014 的三个收口提交 016795da5b / 3b248944d3 / cf4122ebb9），工作区执行 `npm ci`。
2. 在仓库根分别执行：
   - `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`
   - `node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`
   - `node --test scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs`
3. 观察结果：三个文件合计 21 例中 6 例失败，就是上表那 6 例；报错信息里能看到技术栈标注是「Node.js」或「Node.js + Swift」。
4. 跑全量 `npm test` 也能看到同样 6 例（2026-12-20 实测见 test-cases.md「核对记录」）。

## 预期行为

- **EXPECT-01（规格 SPEC-01）从本仓清单复制出来的夹具清单不继承 atb.language，TS / 混合栈夹具重新被识别为对应技术栈，6 个既有用例恢复绿灯**

### EXPECT-01 从本仓清单复制出来的夹具清单不继承 atb.language，TS / 混合栈夹具重新被识别为对应技术栈，6 个既有用例恢复绿灯

修法只动测试夹具，不动业务源码：三个夹具在复制本仓 package.json 之后，删掉复制来的 `atb` 段（`delete manifest.atb`），让假项目的语言只由夹具自己的参数决定（是否声明 typescript、是否附 Package.swift）。断言一字不改。

适用条件：Node 项目、测试夹具从本仓真实清单复制出假项目清单、夹具场景依赖「按 typescript 依赖自动识别为 TypeScript」。用户可见结果：无（纯测试侧修订，不改看板与 CLI 行为）。数据结果：6 例恢复绿灯，全量测试不再因夹具继承声明而失败。

## 规格

- **SPEC-01 夹具语言不继承宿主仓声明**：从本仓 package.json 复制出假项目清单的测试夹具，必须去掉复制来的 `atb` 段，使夹具项目语言只由夹具参数决定；TS / 混合栈夹具重新被识别为 TypeScript / 混合栈，stack-aware-prompts SC-01/02/03、lang-router SC-02-01/SC-02-03、lint-hint-stack SC-02 共 6 个既有用例恢复绿灯，业务断言不改。

## 范围怎么变的

人工答复（confirm-answers.md 的 q1）：保留 002 并继续，不用 `--no-red-tests`，范围以 014 合回后的 dev 全量测试为准重新界定。逐项核对后的归属：

| 事项 | 归属 | 说明 |
| --- | --- | --- |
| 017 门槛行为本身 | BUG-20261220-001 | 本单不涉及 |
| `refine-stack-mismatch-bug-2026121717` 的 SC-01 / SC-02（2 例） | BUG-20261220-001 | 人工答复写明该文件的修订归 001；它同样是夹具继承了 `atb.language`（现象：refine done 本应拒绝却退出码 0），修法与 SPEC-01 相同 |
| stack-aware-prompts SC-01/02/03、lang-router SC-02-01/SC-02-03、lint-hint-stack SC-02（6 例） | **本单（BUG-20261220-002）** | 即 SPEC-01 |
| 本仓清单显式声明 `atb.language = js` | REQ-20261218-014（SC-20，已合回） | 本单原定的守护用例已并入，不再重复登记 |
| cron-lint-npm-run SC-LN-02 与 014 SC-14 的规格冲突 | BUG-20261220-007 | 两条规格对同一场景要求相反，需人工裁决 |
| retire-batch-settings SC-07、release-skipped-npm SC-03 | 不属本单 | 界面时序的间歇红灯，与语言识别无关（多次日志里时红时绿） |

## 原 50 例红灯的核对结论

逐项对照三份日志（均在主仓 `agent-team-board/runtime/dispatch/` 下）：

- 合回前（`fulltest-2026-12-20T05-15-10-245Z.log`，被测提交 1707348b8）：2380 例，失败 51。其中 50 例是 017 门槛直接或连带造成，分布在 14 个测试文件（逐文件清单见 test-cases.md「已核对」节）；另 1 例是 retire-batch-settings SC-07 的间歇红灯，与本单无关。
- 合回后首轮（`fulltest-2026-12-20T05-37-53-420Z.log`，被测提交 c1a54c5f6）：2400 例，失败 11。原来的 50 例已不在失败名单里；11 例 = 夹具继承 `atb.language` 的 8 例（本单 6 例 + 归 001 的 2 例）+ release-skipped-npm SC-03（界面定位器撞名，间歇）+ retire-batch-settings SC-07（间歇）+ cron-lint-npm-run SC-LN-02（归 BUG-20261220-007）。
- 修正夹具后（`fulltest-2026-12-20T05-48-47-813Z.log`，被测提交 d7c80db066，带着 dev 工作区未提交的 8 例夹具修正）：2400 例，失败 2，只剩 SC-07 与 SC-LN-02。

结论：原先 50 例已随 014 全部转绿，不需要再修订；那 8 例夹具修正覆盖了全部因继承声明而红的用例，没有发现其他遗漏的受影响用例（反查依据见 test-cases.md「核对记录」）。注意这 8 例修正在 dev 工作区尚未提交——本单负责把其中 6 例的修法正式落地，另 2 例由 001 落地。

本单工作区（dev 0c371cfc9 已提交代码、不带任何未提交修正）全量复测：2400 例，失败 14。除上面 11 例外还有 5 例：deferred-mergeback-server-timer 1 例、release-stability SC-05 / SC-06 / SC-08。这 5 例由 BUG-20261219-016（cron 改经 `npm run lint` 执行）引起，与语言识别无关，主仓 dev 工作区已有未提交的夹具修正，不归本单。

## 界面设计

不涉及界面改动：本单只修订测试夹具，不改看板页面布局与控件。

### 界面展示

不涉及界面改动。

## 待人工确认

- 本单与 BUG-20261220-001 会各改各的夹具文件（本单 3 个文件，001 的 `refine-stack-mismatch-bug-2026121717` 1 个文件），互不重叠。dev 工作区里那份未提交的 8 例修正，由哪一单、以什么方式入库：待确认（本单只落地自己范围内的 6 例，不替 001 处理它的文件）。
- 主仓 dev 工作区里 deferred-mergeback-server-timer 与 release-stability 两个文件各有一份未提交的夹具修正（共 5 例，由 BUG-20261219-016 引起，与语言识别无关），已提交的 dev 上仍红；由哪一单入库：待确认。
- 两例界面间歇红灯（retire-batch-settings SC-07、release-skipped-npm SC-03）不在本单范围，是否另行登记：待确认。
