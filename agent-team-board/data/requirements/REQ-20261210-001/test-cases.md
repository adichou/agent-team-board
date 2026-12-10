# 测试用例 — REQ-20261210-001 在 ATB 项目配置中显式启用内部库导入边界

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本条目分析阶段登记的 5 条用例全部是本单新行为红灯（现状规则未接线：5 红灯、0 绿）；开发在根配置 `eslint.config.mjs` 追加接线块后应全部转绿。

## 用例统计

- **总数**：5 条（SC-01～SC-05），全部为本单新行为红灯用例；现状实跑 5 红灯、0 绿灯，无占位用例、无跳过。
- **规格维度与数量**：正常流程 4 条——SC-01 显式接线 1 条、SC-02 静态导入拦截 1 条、SC-03 动态导入/再导出/require 拦截 1 条、SC-04 不误报与环境保留 1 条；异常流程 1 条——SC-05 唯一自有追加且公共配置不承担 1 条。
- **测试文件与方法**：全部在 `scripts/tests/config/eslint.config.test.mjs`，5 个具名用例：`test_SC_01_ATB配置以error显式接线内部库导入边界`、`test_SC_02_库内静态导入库外本地模块被拦截`、`test_SC_03_动态导入再导出与require形态被拦截`、`test_SC_04_接线不误报库内合法导入且环境保留`、`test_SC_05_接线是唯一自有追加且公共配置不承担`。
- **分区与入口（Node 测试入口归类）**：config 分区（约定守护名 `eslint.config.mjs` → `eslint.config.test.mjs`）。入口证据：真实导入仓库根配置（`import config from '../../../eslint.config.mjs'`）并对真实读取结果断言字段；行为面用真实 ESLint 引擎驱动——`new ESLint({ cwd: 仓库根 })` 的 `calculateConfigForFile` 算生效配置、`lintText` 对虚拟探针路径做真实检查，规则与配置全部来自仓库真实配置，不替换业务、不预置结果。无 bin / export / ui 入口；未使用 litenvi 门面 mock（探针是字符串夹具，ESLint 真实执行，无环境边界需要注入）。helper 链：用例 → 本轮新增 `f_lintProbe`（装配 lintText 探针检查）；复用既有文件级私有 helper `f_ruleSeverity`（规则严重级数值换算）与 `f_FACTORY_OPTIONS`（根配置同选项工厂参数），复用不修改语义。
- **运行命令**（工作区根执行）：`node --test scripts/tests/config/eslint.config.test.mjs`；lint：`npm run lint`（= `eslint . --max-warnings 0`，现状全仓 0 错误 0 警告）。
- **未覆盖范围**：规则自身的深水区解析（模板串拼路径、别名失稳、未声明依赖报错等）由 atb-eslint-plugin 自身的规则测试守护，本单只验「ATB 显式接线、真实拦截主形态、库内合法导入零误报、配置保留」；「接线后全仓 lint 不引红」由 npm test 前置 lint 承接（现状 `scripts/lib` 无库外本地导入，见 README 背景核查，接线不会让存量文件变红）。

### 用例影响（既有用例修订）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片（REQ-20261208-005） | scripts/tests/config/eslint.config.test.mjs / `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片` | 本单 SC-01/SC-05 要求根配置显式追加内部库边界块，原断言「根配置产出与工厂产出完全一致（ATB 零自有追加）」的前提不再成立 | 输入不变（根配置产出 + 同选项工厂产出）；deepEqual 从「整体全等」改为「移除 `atb/no-business-imports-in-lib` 接线块后全等」；四类受管面 no-undef error 的逐面断言原样保留，不放宽 | 修改（不删用例）：保障口径不变——ATB 除内部库边界块外仍零自有追加、no-undef 分片仍不得自带；修订后现状实跑为绿（边界块尚未接线时全等照旧成立），实现后只要边界块可分离也保持绿 | node --test scripts/tests/config/eslint.config.test.mjs |

同文件其余既有用例（SC-1.1～SC-4.3、REQ-20261208-006 三条）核查后不受本单影响：本单不改布局选项、不动 no-undef 与测试质量规则的接线，这些用例的输入与预期没有规格变化，实跑全绿（17 条 ok），不做修改。

## 具体用例

### SC-01 ATB 根配置以 error 级显式接线内部库导入边界规则

ATB 根配置以 error 级显式接线内部库导入边界规则：在仓库根已按锁文件安装依赖（atb-eslint-plugin 1.1.0）的前提下，用真实 ESLint 引擎计算 `scripts/lib` 下任一受管 JS 文件（如 `scripts/lib/core.mjs`）的生效配置，其中应含 `atb/no-business-imports-in-lib` 且严重级为 error（数值 2）；仓库 `eslint.config.mjs` 产出的配置数组中应有且仅有一个块接线该规则，接线值为 `'error'`。

##### SC-01 生效配置以 error 接线且根配置存在唯一接线块

- 前置数据：仓库根按锁文件安装依赖（现状已装，atb-eslint-plugin 1.1.0）。
- 真实入口操作：真实 ESLint 引擎 `calculateConfigForFile('scripts/lib/core.mjs')` 取生效配置；过滤根配置产出数组中的接线块。
- 明确预期：生效配置规则表中 `atb/no-business-imports-in-lib` 严重级为 2；根配置产出恰有一个接线块且值为 `'error'`。
- 独立观测：生效配置（引擎计算）与根配置数组（真实读取）两处来源互相印证，不只看返回值。
- 现状红灯原因：规则未接线，生效配置无此规则、根配置零接线块。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_01_ATB配置以error显式接线内部库导入边界"}
```

### SC-02 scripts/lib 内静态导入库外本地模块被拦截

scripts/lib 内静态导入库外本地模块被拦截：对 scripts/lib 下探针文件经真实引擎检查一行静态导入 `import { atbMain } from '../atb.mjs'`（指向库外现存文件 scripts/atb.mjs），得到至少一条 `atb/no-business-imports-in-lib` 的 error 级诊断，落在导入语句行，消息含库外目标的仓库相对路径 `scripts/atb.mjs` 与修复指引「下沉共同实现或经参数注入」。

##### SC-02 库外静态导入得 error 诊断并指出目标与修复指引

- 前置数据：库外目标 `scripts/atb.mjs` 为仓库现存文件（真实解析依赖它存在）。
- 真实入口操作：`lintText` 把探针挂到 `scripts/lib/biz-import-boundary-probe.mjs` 路径，用仓库真实配置检查。
- 明确预期：至少一条该规则诊断，error 级（severity 2）、落在第 1 行，消息含 `scripts/atb.mjs` 与「下沉共同实现或经参数注入」。
- 独立观测：引擎返回的诊断清单按 ruleId/行号/级别过滤核对。
- 现状红灯原因：规则未接线，探针零诊断。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_02_库内静态导入库外本地模块被拦截"}
```

### SC-03 动态导入、再导出与 require 形态同样被拦截

动态导入、再导出与 require 形态同样被拦截：同一探针文件里 `export { atbMain as probeReexport } from '../atb.mjs'` 再导出、`await import('../atb.mjs')` 动态导入、经 `node:module` 的 `createRequire(import.meta.url)` 建立的 `require('../atb.mjs')` 三种形态各得一条 error 级诊断，行号分别对准三条语句；探针首行的 Node 内置模块导入不在其列。

##### SC-03 三种库外加载形态逐一报 error 且内置导入不误报

- 前置数据：同 SC-02（库外目标真实存在）。
- 真实入口操作：五行的组合探针经 `lintText` 挂 scripts/lib 路径真实检查。
- 明确预期：第 2、4、5 行各得一条 error 级该规则诊断；第 1 行（node:module 内置导入）零该规则诊断。
- 独立观测：按行号与级别过滤引擎诊断清单。
- 现状红灯原因：规则未接线，三种形态全部零诊断。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_03_动态导入再导出与require形态被拦截"}
```

### SC-04 接线不误报库内合法导入且现有环境保留

接线不误报库内合法导入且现有环境保留：探针含库内互导（`./core.mjs`）、Node 内置（`node:path`）、已声明运行依赖（`litenvi-node/lite-fs.mjs`）时，`atb/no-business-imports-in-lib` 零诊断（接线后依旧）；`scripts/lib` 生效配置的 `no-undef` 仍为 error、Node 全局声明保留（本条预期含「接线在位」断言，当前因规则未接线而红灯）。

##### SC-04 合法导入零误报、no-undef 环境保留且接线在位

- 前置数据：`./core.mjs` 为库内真实模块，`litenvi-node` 为 dependencies 已声明的运行依赖。
- 真实入口操作：合法导入探针经 `lintText` 挂 scripts/lib 路径真实检查；`calculateConfigForFile('scripts/lib/core.mjs')` 取生效配置；过滤根配置接线块。
- 明确预期：探针零该规则诊断；生效配置该规则为 error（接线在位）、`no-undef` 仍为 2；根配置接线块以 `'error'` 存在。
- 独立观测：诊断清单与生效配置规则表分别核对，接线证据不依赖探针结果。
- 现状红灯原因：接线在位断言失败（规则未接线）——零误报部分现状即成立，接线后整体转绿。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_04_接线不误报库内合法导入且环境保留"}
```

### SC-05 接线是唯一自有追加、公共配置不承担边界

接线是唯一自有追加、公共配置不承担边界：仓库根配置产出中含该规则的块恰好一个，且该块规则表只有 `atb/no-business-imports-in-lib: 'error'`（其余规则配置零改动）；从根配置产出中移除该块后，其余配置与「同选项直接调用公共工厂」的产出深度相等（现有环境与其余规则配置保留）；公共工厂单独产出不含该规则（验收第 1 条）；库外文件不受该规则管辖——对 `scripts/lint-probe-root.mjs` 路径探针检查 `import { i_packageNameOf } from './lib/core.mjs'` 零该规则诊断。

##### SC-05 唯一边界块零夹带、工厂产出不含该规则、库外不受管辖

- 前置数据：同 SC-01（依赖已按锁文件安装）。
- 真实入口操作：过滤根配置产出中的接线块并核对规则表；与同选项 `createConfig` 工厂产出做深度比较；`lintText` 把库外导入探针挂 `scripts/lint-probe-root.mjs` 路径真实检查。
- 明确预期：接线块恰好一个且规则表只有该规则；移除后其余配置与工厂产出深度相等；工厂产出不含该规则；库外探针零该规则诊断。
- 独立观测：根配置数组、工厂产出数组、引擎诊断清单三个来源分别核对。
- 现状红灯原因：根配置零接线块，「恰有一个块」断言失败。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_05_接线是唯一自有追加且公共配置不承担"}
```
