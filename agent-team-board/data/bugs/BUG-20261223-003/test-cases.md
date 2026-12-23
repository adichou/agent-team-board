# BUG-20261223-003 用例清单 — 守卫暂换不得抹掉本单依赖声明

## 用例统计

- 总数：1 个红灯用例（SC-01），覆盖 EXPECT-01 与 EXPECT-02；EXPECT-03、EXPECT-04 豁免专用用例（理由见各组）。未实现占位：无；未覆盖范围：无（四项预期行为全部有去处）。
- EXPECT-01 → SC-01（1 例）；EXPECT-02 → 由 SC-01 预期 2 断言关联覆盖（不重复登记）；EXPECT-03 / EXPECT-04 → 豁免。
- 涉及测试文件与方法：`scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` 的 `test_SC01_MergebackKeepsDependencyDecls`（bin 分区——模拟 Agent 经宿主终端工具执行完整 atb.mjs 触发上报与自动合回；入口为 mock agent 的 CLI 命令面，无页面交互）。
- 执行命令：`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs`；lint：`npm run lint`。
- 当前红绿：SC-01 红灯（2026-12-23 实测：dev 无新提交，合回前验证 lint 读到暂换后的 dev 版清单、dependencies 为 undefined，报未声明依赖失败挂起）——修复「暂换时保留工作区依赖段」后应转绿。

### 用例影响（既有用例反查）

本单修复只改 `f_stageGuardConfigsForVerify` 对根目录 package.json 的暂换合成方式。按被改入口反查全部调用与测试痕迹：

- `f_guardConfigPathOf` 生产侧唯一调用点是 `f_stageGuardConfigsForVerify`（scripts/lib/worktree.mjs，同步体 :1861 与异步体 :2173 两处调用同一函数，无第二实现）。
- `scripts/tests/` 中种子含 package.json 的合回用例（dev-concurrency-setting-req-20261216-003、mergeback-rerun-failed-bug-20261217-014、dev-loop-fulltest-rerun-req-20261214-007、build-consistency-bug-20261218-013 等）：清单只在 dev 种子里、条目改动集不含 package.json，不进暂换合成路径——不受影响（核查依据：仅 `f_world` 种子写清单，工作区无清单改动）。
- 工作区写 package.json 的既有用例两处：BUG-20261217-023 SC-03（state-guard 文档提交钩子场景，不走合回前验证）、BUG-20261212-012（软链接指向 package.json，不改内容）——均不经合回前验证，不受影响。
- REQ-20261220-004 SC-05（protected-paths-closeout）：改松的是 eslint.config.mjs，不涉 package.json 暂换合成分支——行为不变，保留既有预期。
- 结论：无既有用例需要修订，本单仅新增 SC-01。

## 具体用例

### EXPECT-01 正常流程：新增 npm 依赖的条目自动合回成功

条目在依赖已正确写入工作区 package.json（与锁文件一致）且手工 lint 通过的前提下上报，合回前验证期间的生效清单应保留依赖声明（暂换版 = dev 版整体 + 工作区依赖段），lint 通过、自动合回落账：dev 快进本单提交、条目置为已合入、dev 清单含本单依赖声明。

#### 正常流程

##### SC-01 新增 npm 依赖的条目自动合回成功，暂换不得抹掉依赖声明

- 对应预期行为：EXPECT-01（主）、EXPECT-02（预期 2 断言关联覆盖）。
- 前置数据：dev 基线清单含 scripts.lint 与 scripts.test、无本单依赖；条目已计划；npm 替身按「生效清单缺本单依赖且受检源文件 import 它」回未声明依赖违规（建模真实规则读所属包清单判定），其余 npm 调用即时成功。
- 真实入口操作：mock agent 执行 `claim` → 工作区改 package.json（加依赖声明 demo-new-lib、scripts.lint 改松为对照变量）与写 src/feature.js（import demo-new-lib）→ `report` 触发自动合回。
- 明确预期与独立观测：
  1. dev 有新提交（合回成功）——观测 `git.i_log()` 提交数增加；
  2. 验证时点 lint 读到的生效清单声明了本单依赖、scripts.lint 仍为 dev 版（守卫不放松）——观测 npm 替身账本 lintViews 记录的清单；
  3. 条目状态 merged——观测 `atb show --json`；
  4. dev 分支 package.json 含本单依赖声明——观测 `git show dev:package.json`。
- 实际文件/方法：`scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` 的 `test_SC01_MergebackKeepsDependencyDecls`。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs",
  "method": "test_SC01_MergebackKeepsDependencyDecls"
}
```

### EXPECT-02 守卫语义不回退：暂换期间 scripts 等非依赖字段仍按 dev 版生效

豁免专用用例：无独立新行为——守卫语义由 SC-01 预期 2 断言直接覆盖（同一用例内对照变量：工作区把 scripts.lint 改松，验证时点生效清单的 scripts.lint 必须等于 dev 版），不另设用例。

### EXPECT-03 现场还原：验证后工作区不留暂换痕迹

豁免专用用例：快照还原为 REQ-20261220-004 既有实现（finally 写回快照 + reset），本单修复不改还原口径；「合回失败挂起时工作区 package.json 与暂换前一致」属现状已正确行为，无可断言的本单新行为红灯。

### EXPECT-04 边界：异常清单按既有口径处理，不引入新行为

豁免专用用例：dev 版清单 JSON 损坏时退回整文件暂换、目标分支无清单时维持暂移口径——两处边界修复前后行为一致（README 预期行为边界说明），无本单新行为可断言。
