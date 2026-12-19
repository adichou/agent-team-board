# BUG-20261219-009 用例文档

用例文件：`scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs`（黑盒：lite 链驱动生产服务与真实接口，git 调用经 lite-cmd-mgr 账本对 merge-base / rev-list 计数——第 2 轮修复把可达判定批量化为一次 rev-list 后，计数账本对两类查询都记账）。

## 用例统计

- 总用例数：4（登记红灯用例 3；护栏用例 1 不登记）。
- 按预期行为：
  - EXPECT-01 稳定性判定的 Git 查询次数有界（SC-1 / SC-5 / SC-7）：1 例，`testGitQueryCountBoundedAcrossVersionReads`。
  - EXPECT-02 判定不阻塞接口响应、期间详情可读（SC-2 / SC-6 / SC-8）：2 例，`testNewItemReturnsBeforeStabilityJudgment`、`testStatusTransitionReturnsBeforeStabilityJudgment`。
  - EXPECT-03 判定口径与失败安全侧保持不变（SC-3 / SC-4）：登记 1 例（`testStatusTransitionReturnsBeforeStabilityJudgment` 的口径断言）；护栏 1 例（`testMergedVerdictRulesPreserved`）不登记。
- 用例影响：全部为新增（本单此前无用例），未修改既有用例；BUG-20261219-001 的既有用例（release-stability-mergeback-bug-20261219-001.test.mjs）不受本单规格变化影响——它们验证的「判定结果落盘 / 自愈 / 发布检查创建」口径本单明确保持不变，只改变执行方式与耗时。
- 红灯依据：三个登记用例在当前实现上全部断言失败（实测：单次版本清单读取 174 次 merge-base；新建条目响应前同步执行 24 次；状态流转响应前同步执行 11 次），修复后应转绿。执行命令：`node --test scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs`。
- 第 2 轮修复后实测（2026-12-19）：第 1 轮曾把清扫延时写为从 lite-timer 门面导入 `setImmediate`，该门面不导出该名字，模块加载即抛 SyntaxError、守护进程起不来；已改为门面导出的 `setTimeout(…, 0)`（0ms 延时等效「响应后下一轮事件循环执行」，且不触全局定时器禁令）。修复后实测：本单 4 例全部通过（4/4），BUG-20261219-001 回归 7 例全部通过（7/7），`npm run lint` 无新增违规（既有 14 个 dev 基线违规与本单改动无关，已用 stash 对照确认）。

## 具体用例

### EXPECT-01 稳定性判定的 Git 查询次数有界，不随规模增长

##### SC-1 项目级 Git 查询次数不随版本数增加，运行路径不逐提交执行同步 Git 检查

规格原文：从真实版本状态接口读取单个和多个版本，项目级 Git 查询次数不随版本数增加，运行路径不逐提交执行同步 Git 检查。

前置：10 个已合入条目各带 2 条 dev 归属提交，2 个未发布版本计划（开板前装配）。操作：GET /api/build/state 读取两次，各在 merge-base 计数窗口内。预期：单次读取 merge-base 调用 ≤ 10（小常数），两次读取次数相同（当前实现实得 174 次，红灯）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testGitQueryCountBoundedAcrossVersionReads"
}
```

##### SC-5 五个入口全部覆盖：项目级 Git 查询次数不随版本数、条目数、关联提交数增长

规格原文：「影响范围」表中五个入口全部覆盖：项目级 Git 查询次数不随版本数、条目数、关联提交数增长。

版本读取入口（5 版本中影响最大的入口）由下方用例覆盖（2 个版本 × 20 条提交 → 174 次，红灯）；新建条目与状态流转两个入口分别在 EXPECT-02 的两个用例中以同一计数窗口覆盖（响应前同步执行 24 / 11 次，红灯）。豁免专用用例（服务启动、定时发布到期两入口）：两入口共用同一判定函数 `f_unstableReasons → i_itemMergedIntoDev`，判定收敛为项目级批量查询后自然满足「次数不随规模增长」，不再为每个入口重复装配整链用例；入口触发时机已有 REQ-20261215-004 / scheduled-release 既有用例护栏。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testGitQueryCountBoundedAcrossVersionReads"
}
```

##### SC-7 防回归：10 个与 1000 个条目的 Git 调用次数相同且不超过小常数

规格原文：用假 child_process 分别构造 10 个和 1000 个条目（各带若干关联提交），断言 Git 调用次数相同且不超过一个小常数。

实现口径：环境边界经 litenvi（lite-fs + lite-cmd-mgr git 账本）控制，效果等同假 child_process；同一用例内装配 10 条目 × 2 提交与 1000 条目 × 1 提交两个世界，断言两者读取版本清单的 merge-base 调用均 ≤ 10（当前 1000 条目世界远超，红灯）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testGitQueryCountBoundedAcrossVersionReads"
}
```

### EXPECT-02 判定不阻塞接口响应，期间条目详情可读

##### SC-2 用可控测试让版本查询等待 Git，条目详情在该查询完成前仍可返回

规格原文：用可控测试让版本查询等待 Git，条目详情在该查询完成前仍可返回。

可控机制：merge-base 计数窗口 + 判定延后窗口。用例在新建条目接口返回后立即读取新条目文档（条目详情的真实入口），断言 200 且内容含标题；配合「响应前零次 merge-base」断言，证明详情读取发生在稳定性判定等待 Git 完成之前（当前实现判定同步挡在响应前，红灯）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testNewItemReturnsBeforeStabilityJudgment"
}
```

##### SC-6 新建条目与条目状态流转接口在稳定性判定完成前即可返回

规格原文：新建条目与条目状态流转接口在稳定性判定完成前即可返回。

两个接口各一例：POST /api/new 与 POST /api/item/<编号>/status 分别在计数窗口内发出，断言响应成功且窗口内 merge-base 调用为 0；随后读版本清单核对判定最终仍落盘（判定不被取消，只是不挡响应）。当前实现两接口响应前分别同步执行 24 / 11 次 merge-base，红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testNewItemReturnsBeforeStabilityJudgment"
}
```

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testStatusTransitionReturnsBeforeStabilityJudgment"
}
```

##### SC-8 防回归：三个接口的最大心跳延迟低于 1 秒

规格原文：请求期间运行心跳计时器，新建条目、条目状态流转、版本状态三个接口的最大心跳延迟低于 1 秒（阈值宽松，真实违规为 30 秒级）。

黑盒等价口径：事件循环不被判定阻塞。用例以「响应前同步 merge-base 调用次数为 0」作可观察断言——当前实现判定同步跑在接口线程上（一次判定 4547 次同步子进程，30 秒级），心跳必然停摆；批量判定收敛后响应前零逐提交调用，心跳停摆即不可能发生。不单独起计时器断言毫秒级延迟（虚拟时钟世界无真实 30 秒窗口可测），以同步调用次数为零作为同一根因的确定性判据。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testNewItemReturnsBeforeStabilityJudgment"
}
```

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testStatusTransitionReturnsBeforeStabilityJudgment"
}
```

### EXPECT-03 判定口径与 Git 失败安全侧保持不变

##### SC-3 覆盖关联提交全部可达、部分可达、无关联提交及 Git 查询失败，保留现行合入判定和发布候选规则

规格原文：覆盖关联提交全部可达、部分可达、无关联提交及 Git 查询失败，保留现行合入判定和发布候选规则。

登记用例覆盖「口径保持」主断言：状态流转后读版本清单，原因恰好只列该已计划条目（判定结果与现行规则一致；当前实现因同步判定先于响应，红灯）。全部可达 / 部分可达 / 无关联提交 / Git 失败安全侧 / 恢复自愈五种边界由护栏用例 `testMergedVerdictRulesPreserved` 覆盖（当前实现下通过，属护栏不登记、不写 code-ref；修复时不得使其变红）。开发说明：BUG-20261219-009 修复把可达判定从逐提交 merge-base 批量化为一次 rev-list，护栏的 Git 失败注入同步改为命中可达性查询（rev-list / merge-base 均拦），断言语义（查询失败一律按未合入、解除后自愈）与预期清单不变。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs",
  "method": "testStatusTransitionReturnsBeforeStabilityJudgment"
}
```

##### SC-4 CLI 合回后读取版本状态可纠正陈旧判定，重复读取不重复创建发布检查需求

规格原文：CLI 合回后读取版本状态可纠正陈旧判定，重复读取不重复创建发布检查需求。

豁免专用用例：该行为由 BUG-20261219-001 条目已登记用例覆盖（scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs 的 SC-04「重试与重复读取不重复创建」与 SC-06「读取补判定自愈」），本单明确保持该口径不变（见 README 期望行为第三条），只改变判定耗时与执行方式，重复登记同一护栏无增量价值；开发时若改动判定执行方式，必须回归运行该文件全部用例。
