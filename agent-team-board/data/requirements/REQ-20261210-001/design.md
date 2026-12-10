# 设计 — REQ-20261210-001 在 ATB 项目配置中显式启用内部库导入边界

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

ATB 仓库的 ESLint 配置由公共插件 atb-eslint-plugin（devDependencies 锁定 1.1.0）的 `createConfig()` 工厂产出。1.1.0 起，公共工厂不再默认启用 `atb/no-business-imports-in-lib`（内部库导入边界）——工厂源码注明 `libDir` 参数仅作旧调用兼容，「内部库边界由项目自行配置」。ATB 根配置此前没有接线这条规则，`scripts/lib` 的「库内文件不得导入库外本地模块」守护处于缺位状态：库反向依赖命令或页面层的问题要拖到运行时才暴露。经全量核查，`scripts/lib` 现存文件只有库内相对导入、Node 内置与已声明运行依赖（litenvi-node 等），接线后存量代码零告警。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单不引入任何新开源库——拦截能力在已安装的 atb-eslint-plugin 1.1.0 里现成存在（规则 `atb/no-business-imports-in-lib` 及其说明见插件 README「禁止内部库导入业务代码」节），缺的只是项目配置里的接线，因此不创建 licenses.md。

**接线位置与形态**：改动只有仓库根 `eslint.config.mjs` 一个文件。工厂调用保持原样，其产出数组之后追加唯一一个接线块：

```js
{
  files: ['scripts/lib/**/*.{js,mjs,cjs}'],
  rules: { 'atb/no-business-imports-in-lib': 'error' },
}
```

要点说明：

- **追加块形态照插件 README 官方建议**（「使用公共配置时，直接追加规则块即可」），作用域用 `files` 限定在 `scripts/lib`，与规则默认目录一致。
- **接线值为裸 `'error'`**：规则的 `libDir` 选项默认就是 `scripts/lib`（相对项目根解析），不必显式传选项；这也与已确认用例 SC-05「边界块规则表只有该规则、值 `'error'`」的断言一致，不夹带其他规则改动。
- **追加而非改工厂调用**：`createConfig()` 返回「工厂产出 + 边界块」，其余配置（环境全局、各规则接线、入口与配置守护）零改动。条目 test-cases.md 的用例影响表已把既有 SC-4.1 的断言口径从「根配置与工厂产出完全一致」修订为「移除边界块后一致」，ATB 仍除该块外零自有追加。
- **导出面不变**：`createConfig()` 与默认导出的语义不变（`createConfig()` 供内存夹具装配同一套配置——现在「同一套」包含边界块，临时项目夹具里非 `scripts/lib` 文件不受该规则影响，既有消费方行为不变）。
- **规则对边界外安全**：规则对 `scripts/lib` 之外的文件直接跳过（源码按 `libDir` 先行判定），因此库外文件（如 `scripts/lint-probe-root.mjs`）零诊断，由 SC-05 守护。

## 风险与边界

- 公共工厂升级后若恢复默认接线该规则，根配置会出现两处接线声明（项目块仍是最后一手，级别仍为 error），行为不冲突；是否收敛届时另行登记。
- 规则自身对模板串拼路径、别名失稳、未声明依赖等深水区的解析不在本单范围，由 atb-eslint-plugin 自身的规则测试守护；本单只验「显式接线、真实拦截主形态、合法导入零误报、其余配置保留」。

## 实施记录（开发补充，2026-12-11）

- 改动文件：仅仓库根 `eslint.config.mjs`（工厂产出后追加一个 `files` 限定 `scripts/lib` 的边界块，规则表只含 `atb/no-business-imports-in-lib: 'error'`），与上文方案一致，无夹带改动。
- TDD 过程：先实跑分析阶段登记的 5 条红灯用例（`node --test scripts/tests/config/eslint.config.test.mjs`，17 通过 / 5 失败，失败均为 SC-01～SC-05 的「规则未接线」断言），接线后同命令 22 条全部通过（0 失败 / 0 跳过）。本单未新增用例，test-cases.md 无需补登记。
- lint 静态扫描：`npm run lint`（`eslint . --max-warnings 0`）通过，退出码 0、0 错误 0 警告——接线后全仓无存量库外本地导入被引红，与 README 背景核查一致。
- 验证范围边界：按 litenvi 口径只跑本单关联用例与 lint，未跑全量测试；既有用例仅 SC-4.1 经分析阶段修订断言口径（见 test-cases.md 用例影响表），其余既有用例未触碰。
