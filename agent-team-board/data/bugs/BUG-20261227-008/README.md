# BUG-20261227-008 环境变量登记制（atb/no-unregistered-env-values）在本项目未接线：package.json 的 atb.envVars 22 项是无人读取的旧形态死配置，lint 对未登记的 process.env 读取零报错

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-27T08:21:54.513Z

## 现象

## 问题现象

package.json 的 atb 块里声明了 22 个环境变量（atb.envVars：ATB_AGENT_NAME、ATB_PORT、ATB_TICK_MS、HOME、PATH、TZ 等），看起来像「这些变量已登记」，但实际上：

- 这 22 行没有任何代码读取——atb 主仓与 atb-eslint-plugin 源码里都不存在读取 atb.envVars 的逻辑（规则 README 已写明升级口径：登记迁到 eslint.config.mjs 的 envEntries，逐项带用途说明）。
- eslint.config.mjs 没有传 envEntries；atb-eslint-plugin 公共工厂在 envEntries 缺省（null）时不接线 atb/no-unregistered-env-values。
- 结果：**环境变量登记制在本项目完全没有生效**。实测用 ESLint.lintText 对一段读取 process.env.ATB_PROBE_UNREGISTERED_XYZ（绝对未登记的变量）的代码跑本项目 lint 配置，总诊断 0 条。

影响：插件侧 REQ-20261217-002 做的这条规则（禁止使用未登记的环境变量）在本项目形同未接入。任何人（尤其 AI 生成代码）都能新增一个环境变量读取而不被 lint 拦下，这正是该规则要防的事；同时 package.json 里那份清单给人「已登记」的错觉。npm run lint 的 0 错误并不代表环境变量受控。

## 复现步骤

1. 读 package.json，看到 atb.envVars 下 22 项。
2. 全仓 grep atb.envVars / .envVars：无读取方。
3. 读 eslint.config.mjs：无 envEntries。
4. 在项目根执行（内存探针，不落盘）：
   node --input-type=module -e "import { ESLint } from 'eslint'; import { createConfig } from './eslint.config.mjs'; const e = new ESLint({ overrideConfigFile: true, overrideConfig: createConfig() }); const r = await e.lintText('function f(){ return process.env.ATB_PROBE_UNREGISTERED_XYZ; }\nglobalThis.__p = f;\n', { filePath: 'scripts/lib/probe.mjs' }); console.log(r[0].messages.length);"
   输出 0。

## 预期行为

- EXPECT-01 环境变量登记制在本项目实际接线：eslint.config.mjs 传入 envEntries，每项含 name 与 description（用途说明）；接线后 lint 对任何未登记的 process.env 读取报 atb/no-unregistered-env-values。
- EXPECT-02 登记清单与代码实际读取一致：清单覆盖源码（含测试）里实际读取的全部环境变量；接线后 npm run lint 仍为 0 错 0 警——若有读取未进清单，如实补登记（补用途说明），不得用 eslint-disable 或删读取来消除诊断，除非该读取确属应移除的死代码。
- EXPECT-03 package.json 里无人读取的 atb.envVars 死配置移除（或若有保留理由，文档写明其与 envEntries 的关系）；仓库内不再有两套并存的登记面。
- EXPECT-04 接线状态有守护：新增或更新 config 分区用例，断言工厂接线后未登记读取会报、已登记读取放行，防止再次静默失效。
- EXPECT-05 确需整体读取 process.env 的位置（如向子进程透传环境）按规则 README 口径逐位置行内豁免并写明理由。

## 已核实的相关事实

- atb.envVars 于提交 d6ded3850（2026-12-21，REQ-20261220-008「分支浏览界面去掉，代码删掉」）随收口进入 dev：该提交标题为删代码，条目文档未提及 envVars，属收口时一并带入。
- 规则来源：atb-eslint-plugin 项目 REQ-20261217-002（已 done，「新增 lint 规则：禁止使用未登记的环境变量」）。规则头注释引用的 REQ-20261217-002 是插件项目的单号，与本仓库同号条目（设置提交到 git）无关。
- 规则 README 现行口径：「升级时，把原 package.json 中的环境变量登记迁到 eslint.config.mjs 的 envEntries，逐项补上用途说明」。
- 本项目当前无任何用例守护该规则是否接线（grep scripts/tests/ 无 no-unregistered-env-values / envEntries）。

## 引入来源

未定位（排查过程：规则接线与登记面迁移分别由插件侧 REQ-20261217-002 及其后续迁移条目引入，本项目是否曾有接线后又移除、或从未接线，需在分析阶段用 git log -S envEntries -- eslint.config.mjs 核实）。

## 复现步骤

1.

## 期望行为
