# 用例 — BUG-20261214-002

本单是静态检查配置类 Bug：BUG-20261212-004 提交带入的测试文件在浏览器回调里用 `document` 却没有全局声明，干净检出 `npm run lint` 报 no-undef。验证方式是让真实 ESLint 引擎按仓库真实配置检查该文件：修复前恰好报出这条 no-undef（红灯），补声明后零诊断（转绿），同时核对检查能力没有被修复动作换走。

## 用例统计

- 总用例数：1（本轮新登记红灯用例 1；护栏用例 0）
- 预期行为与用例对应：
  - EXPECT-01（干净检出 lint 通过，浏览器回调的 document 用法放行）→ SC-01 预期 1
  - EXPECT-02（修复不弱化 no-undef 检查）→ SC-01 预期 2（伴随断言）+ 既有守护用例 SC-4.3（全仓无 no-undef 豁免注释，scripts/tests/config/eslint.config.test.mjs 既有用例，不属本单新登记）
- 测试文件与方法：`scripts/tests/config/eslint.config.test.mjs` · `testSubmittedUiTestFileLintsClean`（SC-01，本轮新增，追加于文件末尾 BUG-20261214-002 分组注释下）
- 文件分区与入口说明：SC-01 放在 config 分区的根配置约定守护文件 `eslint.config.test.mjs`（eslint.config.mjs → eslint.config.test.mjs），与本单缺口的归属（根配置逐文件 globals / 文件级声明）一致；入口为「真实读取根配置并断言其内容」，经 ESLint 官方入口执行，无 UI 启动。
- 用例影响：无既有用例修改或删除；新增 1 例。SC-01 实施前红灯（涉事文件报 115:16 no-undef error，2026-12-14 实测），按人工确认的方案 A（根配置登记 `document: 'readonly'`）修复后已转绿。
- 本轮执行命令与结果：
  - 开发前（红灯现状，2026-12-14 实测）：`npm run lint`（工作区根）唯一诊断 `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs  115:16  error  'document' is not defined  no-undef`（1 error 0 warning）；`node --test scripts/tests/config/eslint.config.test.mjs` 26/27 通过、SC-01（testSubmittedUiTestFileLintsClean）失败，断言信息即上述 no-undef。
  - 开发后（修复转绿，2026-12-14 实测）：`node --test scripts/tests/config/eslint.config.test.mjs` 27/27 通过（SC-01 零诊断、生效配置 no-undef 严重级为 2）；`npm run lint`（`eslint . --max-warnings 0`）退出码 0，全仓零诊断零警告。
  - lint 命令：`npm run lint`

## 具体用例

### EXPECT-01 干净检出 lint 通过，浏览器回调的 document 用法放行

#### 正常流程

##### SC-01 涉事测试文件经真实引擎检查零诊断且检查不变弱

- 对应预期行为：EXPECT-01（主）；EXPECT-02（伴随断言）。
- 前置数据：仓库工作区即 dev 提交版本——涉事文件为 ee88776d 带入的原样内容，无本地改动（当前工作区 `git status` 干净，已核实）。
- 真实入口操作：`new ESLint({ cwd: 仓库根 })` 经 ESLint 官方入口、按仓库真实配置对涉事文件 `lintFiles` 真实检查，并 `calculateConfigForFile` 计算其生效配置——与 `npm run lint` 对该文件的动作同一引擎、同一配置，不预置任何检查结论。
- 明确预期：
  1. 该文件错误数 0、警告数 0、诊断列表为空（EXPECT-01；当前报 `no-undef:115 'document' is not defined`，红灯）。
  2. 该文件生效配置的 no-undef 严重级为数值 2（error）（EXPECT-02 伴随：修复不得以关闭规则或缩小范围换通过）。
- 独立观测：lint 结果行（errorCount / warningCount / messages）与生效配置均取自真实引擎即时计算；预期 2 与预期 1 相互独立（不是用返回值同一字段互相印证）。
- 不应发生的变化：no-undef 的检查范围与级别保持不变（断言 2 卡住「关规则换通过」类修复；eslint-disable 类修复由既有 SC-4.3 全仓扫描拦截）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "testSubmittedUiTestFileLintsClean"
}
```

#### 异常流程

豁免专用用例：本单行为面就是两条静态检查结果（lint 零诊断、检查不变弱），不存在独立的运行期异常入口；「检查弱化 / 豁免注释」两类不当修复已分别由 SC-01 预期 2 与既有守护用例 SC-4.3 承接，不再单列异常用例。

## 未覆盖范围

- `npm run lint` 的全仓退出码断言不在本单用例内重复登记：全仓扫描已由 `npm test` 的前置 lint 与每日定时测试承接（结论沿用 eslint.config.test.mjs 文件头 REQ-20261208-005 的退役口径），SC-01 对涉事文件的检查与之同引擎同配置。
- 修复方案的选择（配置登记 vs 文件级声明）不改变用例行为：SC-01 对两种方案都会放行（都只要求真实文件零诊断、检查不变弱），见 design.md 取舍要点。
- BUG-20261212-004 两例 UI 用例的实现与转绿不属本单：该单实现未开始、预期红灯，其红灯与本单的 lint 缺口无关。
