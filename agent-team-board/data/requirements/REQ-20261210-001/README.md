# REQ-20261210-001 在 ATB 项目配置中显式启用内部库导入边界

- 状态：submitted（待人工接受）
- 创建：2026-12-10T04:49:58.601Z

## 背景

ATB 仓库自己的 ESLint 配置由公共插件 atb-eslint-plugin（devDependencies 锁定 1.1.0）的 `createConfig()` 工厂产出（仓库布局契约 v2）：根配置 `eslint.config.mjs` 只声明布局选项（hooks、skills、UI 启动命令、测试注释编号、浏览器目录），规则由工厂按模板给出，ATB 不自带规则分片。

`scripts/lib` 是仓库布局契约里的内部库角色：存放被 scripts 下其他部分复用的共享模块。规则 `atb/no-business-imports-in-lib` 专门守护这个目录的边界——库内文件不得导入库外本地模块（例如命令入口 `scripts/atb.mjs`、页面 `scripts/web` 下的文件），命中时报 error，提示「下沉共同实现或经参数注入」。

条目原始描述（登记时的输入）：「公共 ESLint 配置将不再默认启用 atb/no-business-imports-in-lib。ATB 在自身配置中对 scripts/lib 显式启用该规则，继续以 error 拦截库外本地导入。验收：公共配置单独使用时不启用此规则，ATB 配置仍会拦截 scripts/lib 导入库外模块，同时保留现有环境及其余规则配置。」

代码现状核查（本单分析确认的事实）：atb-eslint-plugin 1.1.0 的工厂已不再接线这条规则——工厂源码注释明确 `libDir` 参数仅作旧调用兼容、「内部库边界由项目自行配置」；ATB 根配置 `eslint.config.mjs` 与配置守护用例中也都没有这条规则的接线或登记，因此目前 `scripts/lib` 的内部库边界处于无守护状态。另经全量检索，`scripts/lib` 现存文件只导入库内相对模块、Node 内置与已声明运行依赖（litenvi-node 等），没有既存的库外本地导入，接线后不会让现有 lint 变红。

## 痛点

- 边界检查缺位：`scripts/lib` 里的文件现在可以导入库外本地模块而不被 lint 发现。库依赖上层命令或页面属于反向依赖，会让内部库无法独立复用、容易和上层形成循环依赖；等到运行时才暴露问题，修复成本比 lint 阶段拦截高得多。
- 能力现成但没接线：拦截能力在已安装的 atb-eslint-plugin 1.1.0 里现成存在，缺的只是 ATB 自身配置里的一块接线。公共配置升级后不再默认承担这条边界，项目不显式接线，守护就静默消失——这正是「配置升级、守护丢失」的典型缺口。
- 验收标准空缺：条目验收标准原为「待补充」，需要把「公共配置不承担、ATB 配置拦截、现有配置保留」落成可执行的规格与红灯用例，开发完成后按用例验收。

## 规格

### 正常流程

- SC-01 ATB 根配置以 error 级显式接线内部库导入边界规则：在仓库根已按锁文件安装依赖（atb-eslint-plugin 1.1.0）的前提下，用真实 ESLint 引擎计算 `scripts/lib` 下任一受管 JS 文件（如 `scripts/lib/core.mjs`）的生效配置，其中应含 `atb/no-business-imports-in-lib` 且严重级为 error（数值 2）；仓库 `eslint.config.mjs` 产出的配置数组中应有且仅有一个块接线该规则，接线值为 `'error'`。
- SC-02 scripts/lib 内静态导入库外本地模块被拦截：对 scripts/lib 下探针文件经真实引擎检查一行静态导入 `import { atbMain } from '../atb.mjs'`（指向库外现存文件 scripts/atb.mjs），得到至少一条 `atb/no-business-imports-in-lib` 的 error 级诊断，落在导入语句行，消息含库外目标的仓库相对路径 `scripts/atb.mjs` 与修复指引「下沉共同实现或经参数注入」。
- SC-03 动态导入、再导出与 require 形态同样被拦截：同一探针文件里 `export { atbMain as probeReexport } from '../atb.mjs'` 再导出、`await import('../atb.mjs')` 动态导入、经 `node:module` 的 `createRequire(import.meta.url)` 建立的 `require('../atb.mjs')` 三种形态各得一条 error 级诊断，行号分别对准三条语句；探针首行的 Node 内置模块导入不在其列。
- SC-04 接线不误报库内合法导入且现有环境保留：探针含库内互导（`./core.mjs`）、Node 内置（`node:path`）、已声明运行依赖（`litenvi-node/lite-fs.mjs`）时，`atb/no-business-imports-in-lib` 零诊断（接线后依旧）；`scripts/lib` 生效配置的 `no-undef` 仍为 error、Node 全局声明保留（本条预期含「接线在位」断言，当前因规则未接线而红灯）。

### 异常流程

- SC-05 接线是唯一自有追加、公共配置不承担边界：仓库根配置产出中含该规则的块恰好一个，且该块规则表只有 `atb/no-business-imports-in-lib: 'error'`（其余规则配置零改动）；从根配置产出中移除该块后，其余配置与「同选项直接调用公共工厂」的产出深度相等（现有环境与其余规则配置保留）；公共工厂单独产出不含该规则（验收第 1 条）；库外文件不受该规则管辖——对 `scripts/lint-probe-root.mjs` 路径探针检查 `import { i_packageNameOf } from './lib/core.mjs'` 零该规则诊断。

### 界面设计

#### 界面展示

不涉及界面改动：本条目只调整 ESLint 配置接线（scripts/lib 的内部库导入边界），不涉及任何界面元素、控件或交互变化，因此不提供界面演示文件。

### 验收条件

1. 公共配置（atb-eslint-plugin 工厂）单独使用时不启用 `atb/no-business-imports-in-lib`——由 SC-05 验证。
2. ATB 配置仍会拦截 scripts/lib 导入库外模块，拦截级别为 error，覆盖静态导入、动态导入、再导出与 require 形态——由 SC-01、SC-02、SC-03 验证。
3. 保留现有环境及其余规则配置，库内合法导入（库内互导、Node 内置、已声明依赖）零误报——由 SC-04、SC-05 验证。

## 用例

规格与用例的映射、运行命令与既有用例影响见 [test-cases.md](./test-cases.md)。
