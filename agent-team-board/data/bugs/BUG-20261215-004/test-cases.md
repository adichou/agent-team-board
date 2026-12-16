# BUG-20261215-004 测试用例

## 用例统计

- **本单新登记红灯用例：3 例**（SC-01 / SC-02 / SC-03，对应 EXPECT-01 / EXPECT-02 / EXPECT-03），全部为尚未实现的新行为（动手前的依赖一致性核对），已在条目工作区实跑确认真实红灯、且 lint 0 错 0 警。测试文件：`scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs`（入口分区 bin/tasks，经模拟 Agent 在内存 Git 世界驱动真实 atb CLI 的 `loop mergeback` 与 `loop fulltest --rerun` 命令；npm 边界用可配置命令账本观测发起与否；依赖漂移由夹具按真实 npm 锁文件形状写入 package-lock.json 与 node_modules/<包>/package.json）。
- 执行命令：`npm run lint` 与 `node --test scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs`。分析登记时实跑：lint 通过（退出码 0）；3 例全部红灯——SC-01 失败在「漂移后 --rerun 仍发起了 npm test（2 次 ≠ 1 次）」，SC-02 / SC-03 失败在「dev 被合回改写（核对未拦）」，均为预期中的红灯（断言目标尚未实现），不是装配问题。开发实现后复跑（2026-12-15）：lint 通过（0 错 0 警），3 例全部转绿；受影响的既有合回 / 全量测试 / 定时任务关联用例已按「用例影响说明」复核通过（清单见 design.md 实施记录）。
- EXPECT-04（一致时照常执行）与 EXPECT-05（无清单 / 无锁文件跳过核对）为既有行为保持或防御性规格，当前 dev 上已成立，不设红灯用例（各预期组内写明豁免理由）；开发实现后由既有回归与本文件说明核对。

### 用例影响说明（影响推导与核查范围）

本单尚未改任何业务代码，无既有用例受影响。实现阶段的注意点（提前交底，按被改入口反查）：核对插入 `f_runRoundFullTest`（batch.mjs）与 `f_mergeBack` / `f_mergeBackAsync`（worktree.mjs）入口后，**调用这些入口的全部既有用例**都会经过核对逻辑——夹具世界若有清单与锁文件、且 node_modules 与锁文件不符，会被核对误拦。核查结论：既有测试夹具（如 dev-loop-fulltest 系列、worktree 生命周期系列）的项目根普遍只有最小 package.json、**没有锁文件**，按 EXPECT-05 跳过核对，不受影响；开发实现后应跑这些关联文件复核（这正是 EXPECT-05 必须实现的原因：没有它，核对会把存量夹具大面积拦红）。检索口径：按 `i_mergeBack` / `i_mergeBackAsync` / `f_runRoundFullTest` 的测试调用点反查（grep 全 scripts/tests），清单已留档于场景登记。

## 场景登记

对象「依赖一致性核对」经过以下通道到达用户，逐通道登记（Bug 条目无规格清单，场景无法以 SPEC 编号闭合——核验器已知缺口，同 BUG-20261215-002 / BUG-20261215-005 口径，各场景经「未覆盖范围」的 UC 项留账验收去向；括注 README EXPECT 编号只作阅读指引）：

- SCEN-01 串行合回（`atb loop mergeback` → `i_retryAutoCommit` → `f_mergeBack`，README 预期 EXPECT-02）：核对不通过时该条不合回、测试零发起、报错点名四要素。（处置：UC-02）
- SCEN-02 上报即合回（并发度 1，回执内联 `i_mergeBack`，README 预期 EXPECT-02）：与 SCEN-01 同一合回内核、同一核对调用点，行为一致。（处置：UC-03）
- SCEN-03 异步合回（看板空闲补做 / 确认续做 → `f_mergeBackAsync`，README 预期 EXPECT-02）：孪生入口同样在流程前核对，行为一致。（处置：UC-03）
- SCEN-04 autocommit 重试（`atb run autocommit` → `i_mergeBack`，README 预期 EXPECT-02）：同一内核，行为一致。（处置：UC-03）
- SCEN-05 合回后自动发起全量测试（`i_loopMergeback` → `f_runRoundFullTest`，README 预期 EXPECT-01）：核对不通过时不发起测试；一致时照常发起。（处置：UC-04）
- SCEN-06 显式复测（`atb loop fulltest --rerun` → `f_runRoundFullTest(force)`，README 预期 EXPECT-01）：核对不通过时不发起测试并点名四要素。（处置：UC-01）
- SCEN-07 定时全量测试（cron 定时任务两段编排，README 预期 EXPECT-01）：核对不通过时不执行测试段。（处置：UC-05）
- SCEN-08 发布前 main 全量测试（隔离目录检出后自行 npm install）：node_modules 由当次安装生成、天然一致，不属于漂移通道，核对对它不适用，README 预期行为未将其列入通道。（处置：UC-06）

四道检查适用说明：步骤一（影响通道）已按上节列全并逐通道登记；步骤二（控件清单）不适用——本单不新增、不改动任何界面控件，提示经 CLI 输出与既有留痕通道呈现；步骤三（测试数据真实形状）已落实——夹具的 package-lock.json 用真实 npm lockfileVersion 3 的 packages 映射形状，node_modules/<包>/package.json 与真实安装产物同构；步骤四（调用链）见 design.md「根因分析」。

## 未覆盖范围

- UC-01 显式复测通道（SCEN-06）的依赖核对拦截与放行（README 预期 EXPECT-01）（结论：由本单红灯用例 SC-01 守护——Bug 条目场景无法以 SPEC 编号闭合，对应关系在此留账；SC-01 实现后已转绿，验收达成）。
- UC-02 串行合回通道（SCEN-01）的依赖核对拦截（README 预期 EXPECT-02）（结论：由本单红灯用例 SC-02 守护——同 UC-01 口径留账；SC-02 实现后已转绿，验收达成）。
- UC-03 上报即合回、异步合回、autocommit 重试通道（SCEN-02 / SCEN-03 / SCEN-04）的专用用例（README 预期 EXPECT-02）（结论：不另设——三者与 SCEN-01 同一合回内核、同一核对调用点，行为一致性由实现位置保证（孪生入口各自调用同一检查），同受 EXPECT-02 行为规格约束；SC-02 的断言即该行为样本；开发实现后把上述通道的既有关联用例列入复核范围）。
- UC-04 合回后自动发起全量测试通道（SCEN-05）的专用用例（README 预期 EXPECT-01）（结论：不另设——该通道与 SCEN-06 共用 `f_runRoundFullTest` 同一核对调用点；SC-01 基线段（一致时合回后自动发起恰好一次）即其放行验证，拦截形态由 SC-01 漂移段与 SC-02 覆盖（合回被拦时测试自然零发起）；开发实现后随 dev-loop-fulltest 既有用例复核）。
- UC-05 定时全量测试通道（SCEN-07）的专用用例（README 预期 EXPECT-01）（结论：不另设——cron 两段编排经独立触发器与运行链路，装配成本高，而核对行为与 SCEN-05 / SCEN-06 完全同一规格（同一检查函数、同四要素提示），差异只在触发器；由实现共用检查函数保证，开发收口时 cron 关联既有用例随实现复核）。
- UC-06 发布前 main 全量测试通道（SCEN-08）：node_modules 由隔离目录当次安装生成、天然一致，不属于漂移通道，核对不适用（结论：不处理——无对应用例；其安装失败已有既有明确报错，不因本单改变）。
- EXPECT-05 中「锁文件解析失败按无锁文件跳过」的子场景：属防御性规格的边界细则（见 design.md 风险与边界），红灯用例不覆盖，随实现评审核对。

## 具体用例

### EXPECT-01 发起全量测试前核对：不一致时不执行，提示点名包、两个版本与修复命令

预期文字（与 README 逐字一致）：**EXPECT-01 发起全量测试前核对：不一致时不执行，提示点名包、两个版本与修复命令**。前置环境：主工作区的 node_modules 里某依赖实际安装版本与锁文件声明不一致（如声明 1.2.0、实装 1.1.0）。用户操作：触发 ATB 发起项目根全量测试的任一通道（合回后自动发起、`atb loop fulltest --rerun` 复测、定时全量测试）。预期结果：ATB 不发起测试命令（npm 进程不被拉起），以明确报错结束；提示里点名四件事——哪个包、实际安装的版本、锁文件声明的版本、修复命令（npm install / npm ci）。验收条件：测试命令零发起（可用命令账本核对）；提示内容可让人不查资料就知道执行什么命令能修复；修好后同一入口可正常发起测试。

##### SC-01 实装版本漂移后复测入口拦下并点名四要素

- 前置数据：内存 Git 世界项目根（package.json 声明 demo-pkg@1.2.0、锁文件 packages 映射声明 node_modules/demo-pkg@1.2.0、node_modules 实装 1.2.0）；1 条已计划条目经完整上报成为待合回；npm test 装配为退出码 0。
- 真实入口操作：`loop mergeback`（基线：一致时合回成功、自动发起一次 npm test）→ 把 node_modules/demo-pkg/package.json 实装版本改写为 0.9.0（直接修改核对读取的实装清单，形状与真实安装产物一致）→ `loop fulltest --rerun`。
- 明确预期：漂移后 --rerun 不再发起 npm test（账本保持 1 次）；命令输出点名 demo-pkg、0.9.0、1.2.0 与修复命令 npm install / npm ci。
- 独立观测：npm 命令账本（发起次数、工作目录）为外部命令观测面，不经被测代码自报；提示文本取命令 stdout 与 stderr。
- 当前状态：**已转绿**（开发实现依赖核对后复跑通过；登记时为红灯——漂移后 --rerun 仍发起了 npm test，2 次 ≠ 1 次，提示断言未到）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs",
  "method": "testRerunBlockedByDependencyMismatch"
}
```

### EXPECT-02 收口合回前核对：不一致时不合回，提示同 EXPECT-01

预期文字（与 README 逐字一致）：**EXPECT-02 收口合回前核对：不一致时不合回，提示同 EXPECT-01**。前置环境：同 EXPECT-01 的不一致状态，且有待合回条目。用户操作：执行收口合回（串行合回 `atb loop mergeback`、上报即合回、看板空闲补做等通道）。预期结果：合回不执行——dev 分支没有新提交、工作区不动；失败与点名提示（包名、实际安装版本、锁文件声明版本、修复命令）按既有合回失败口径留痕可查。验收条件：dev HEAD 前后不变；提示与 EXPECT-01 同口径；依赖修复后重新合回可正常完成。

##### SC-02 实装版本不一致时串行合回被拦下并点名四要素

- 前置数据：同 SC-01 的项目根形状，但 node_modules 实装版本为 1.1.0（夹具期即制造漂移）；1 条已计划条目经完整上报成为待合回。
- 真实入口操作：`loop mergeback`（串行合回通道，SCEN-01）。
- 明确预期：dev 无新提交；npm test 零发起；命令输出点名 demo-pkg、1.1.0、1.2.0 与修复命令。
- 独立观测：dev HEAD 经 Git 句柄独立读取（操作前后各一次）；npm 命令账本；命令输出。
- 当前状态：**已转绿**（开发实现依赖核对后复跑通过；登记时为红灯——合回未拦，dev HEAD 被改写）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs",
  "method": "testMergebackBlockedByDependencyMismatch"
}
```

### EXPECT-03 依赖目录未安装时提示先安装

预期文字（与 README 逐字一致）：**EXPECT-03 依赖目录未安装时提示先安装**。前置环境：清单与锁文件声明了某依赖，但项目根 node_modules 里没有它的目录（新克隆后未安装、安装中断等）。用户操作：同 EXPECT-01 / EXPECT-02 的任一入口。预期结果：不往下执行，提示点名该包未安装并给出安装命令（npm install / npm ci），而不是放行后报一堆「找不到模块」。验收条件：提示在测试或合回动手前给出；修复安装后入口恢复正常。

##### SC-03 依赖目录缺失时提示先安装并拦下合回

- 前置数据：同 SC-02 的项目根形状，但 node_modules 里没有 demo-pkg 目录（夹具期不创建）；1 条已计划条目经完整上报成为待合回。
- 真实入口操作：`loop mergeback`（串行合回通道）。
- 明确预期：dev 无新提交；npm test 零发起；命令输出点名 demo-pkg 未安装并给出 npm install / npm ci。
- 独立观测：dev HEAD 前后对照、npm 命令账本、命令输出。
- 当前状态：**已转绿**（开发实现依赖核对后复跑通过；登记时为红灯——合回未拦，dev HEAD 被改写）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs",
  "method": "testMissingDependencyPromptsInstall"
}
```

### EXPECT-04 依赖一致时照常执行，不增加多余输出

预期文字（与 README 逐字一致）：**EXPECT-04 依赖一致时照常执行，不增加多余输出**。前置环境：node_modules 实装版本与锁文件声明一致。用户操作：同 EXPECT-01 / EXPECT-02 的任一入口。预期结果：与现行行为完全一致——全量测试照常发起、收口合回照常执行，核对不产生额外输出或步骤。验收条件：既有用例（合回后全量测试、收口合回类）在本改动后行为与输出不变。

豁免专用用例：该预期是既有行为的保持，当前 dev 已成立（本单尚未改任何业务代码）——不满足「尚未实现的新行为」红灯条件，不登记 code-ref 引用；SC-01 的基线段（一致时合回成功且 npm test 恰好发起一次）即该预期的可执行放行验证，随 SC-01 实现转绿后长期保持；合回与全量测试的完整既有行为由 dev-loop-fulltest-bug-20261212-010（7 例）、worktree 生命周期与收口系列既有用例回归承接，开发实现后按「用例影响说明」复核这些关联文件。

### EXPECT-05 没有 package.json 或没有锁文件的项目不做这项核对

预期文字（与 README 逐字一致）：**EXPECT-05 没有 package.json 或没有锁文件的项目不做这项核对**。前置环境：项目没有 package.json，或没有 package-lock.json（如非 Node 项目、未生成锁文件的仓库）。用户操作：同 EXPECT-01 / EXPECT-02 的任一入口。预期结果：跳过这项核对，一切照旧，不报错、不提示——不影响非 Node 项目使用 ATB。验收条件：此类项目的全量测试与收口合回行为与本改动之前一致。

豁免专用用例：当前 dev 上本就没有核对行为，该预期天然成立，无「尚未实现的新行为」可登记红灯；它的真实价值在实现之后——防止核对把无锁文件项目（含全部既有测试夹具）误拦，属防御性规格。开发实现后，既有夹具类用例（无锁文件世界）能继续全绿即是对该预期最真实的回归验证，不另设专用用例。
