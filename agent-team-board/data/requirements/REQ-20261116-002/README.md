# REQ-20261116-002 移除 lite-cmd-eslint 并迁移覆盖率归属夹具

- 创建：2026-11-16T04:57:24.247Z

## 背景

litenvi-node 曾经提供一个「内存 ESLint 命令」（lite-cmd-eslint）：让测试里的虚拟项目不出真实
子进程就能跑 ESLint。它自带一套只有它需要的维护面——命令行参数解析、临时配置文件的生成与
清理、JSON 输出格式约定，以及与覆盖率管线的接线。

看板是它最后一个消费者：覆盖率页面的「规则归属夹具」（REQ-20261107-001 引入）。这个夹具要
验证的事情很具体——在测试用例页签一键生成覆盖率报告时，atb-eslint-plugin 的**真实规则源码
文件**（如 no-silent-catch.mjs）会按真实路径进入原生覆盖率表，证明规则真的被执行了，而不是
只把命令输出里的字符串回显到页面上。

如今这件事不再需要内存命令：ESLint 官方 API（Linter / RuleTester）加上看板根配置
`eslint.config.mjs` 导出的 `createConfig()`，就能加载同一套真实配置与真实规则；V8 覆盖率天然
按模块的真实加载路径归集归属。

2026-11-16 曾在 subcutaneous-refact 分支做过一轮迁移：litenvi-node 侧删除了 lite-cmd-eslint
模块及其专属测试资产（已提交，现 main 干净）；但看板侧的真实归属断言在 11-18 的测试分区迁移
（14c18675「测试分区迁移收尾、门面装配纪律补齐」）中被改成了 mock 命令输出——SC-CASES-TAB-07
更名「覆盖率报告保留命令输出中的规则模块路径」，夹具换成只做展示的 no-debugger 示例。本条目
按用户已确认的接受范围，把真实归属验证在现行 dev 上恢复到位。

## 痛点

1. **为唯一消费者维护一整套内存命令**。参数解析、临时配置、输出格式、覆盖率接线，这些维护
   成本只服务于覆盖率夹具一个场景；官方 API 能做同样的事，且由 ESLint 官方维护。
2. **mock 输出让关键验证名存实亡**。现行 SC-CASES-TAB-07 只证明「页面能渲染命令输出里的字符
   串」——mock 的覆盖率表里放什么路径，页面就显示什么路径。它不能证明真实规则被执行、按真实
   源码路径归属；lite-cmd-eslint 退役后，看板不再有任何用例守护这个验证点。
3. **现行技能文档仍是退役口径**。skills/litenvi-refine/references/node.md 与
   skills/litenvi-dev/SKILL.md 仍指导「ESLint 用异步命令入口执行真实引擎」，而该命令已从
   litenvi-node 删除——照文档做会直接找不到模块。

## 规格

### SPEC-01 覆盖率归属夹具：官方 Linter + 看板真实配置 + 真实规则

对应痛点 1、2。夹具是一个可直接执行的测试文件
`scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs`（`.fixture.mjs` 后缀不被
`npm test` 的 `scripts/tests/**/*.test.mjs` 通配发现；经条目 test-cases.md 的 code-ref 引用由
覆盖率命令执行）。

正常流程：

1. 前置条件：夹具位于真实仓库时按自身位置上溯定位仓库根（以根级 AGENTS.md 为判别标志）；
   被复制进临时项目执行时（SPEC-02 场景），经装配端 BroadcastChannel 输入通道
   （`atb-case-inputs:<项目根>`）获取真实仓库根。
2. 受检项目数据全部留在内存卷：`liteFs.t_mock({ exclude: [真实仓库根] })` 后，在
   `/mock/coverage-attribution` 下创建 package.json 与 `scripts/lib/entry.mjs`；配置与规则仍从
   真实源码加载（原生 import 真实 `eslint.config.mjs` 的 `createConfig()`）。
3. 官方 `Linter.verify` 执行真实检查：合法样例 `console.log(1);` 经全部真实规则检查零诊断；
   空 catch 违规样例 `try { console.log(1); } catch {}` 恰好产生一条 `atb/no-silent-catch`
   诊断（messageId `swallowedError`、severity 2）——证明规则真实执行而非仅加载。
4. 覆盖率归属（直跑验证）：`node --test --experimental-test-coverage <夹具>` 的原生覆盖率表
   含真实插件目录（`../atb-eslint-plugin/…`）与规则文件行覆盖数据（no-silent-catch.mjs、
   no-out-of-level-access.mjs、eslint.config.mjs 等）；带上看板管线同款排除项
   （`**/node_modules/**` 与 litenvi-node 根）时，门面代码不进表。
5. 结束条件：finally 中 `liteFs.t_unmock()` 恢复，不留 mock 状态。

异常流程：

1. 配置或规则加载失败 → 夹具断言直接失败（零诊断断言会红），不得以「零诊断」冒充通过。
2. 违规样例未检出（规则未真实执行）→ 诊断数量/规则号断言红。
3. 内存卷受检数据不穿透磁盘：受检项目只存在于 `/mock` 路径，真实仓库根以外的磁盘无写入。

当前工作区已包含该夹具，本轮复跑通过，实际命令和结果见测试用例文档。

### SPEC-02 SC-CASES-TAB-07 恢复真实执行与真实归属断言

对应痛点 2。页面用例回到真实执行口径（用例名恢复「覆盖率报告按源码文件归属真实规则模块」），
四组行为断言全部保留：

正常流程：

1. 装配：真实临时项目（模块加载时经 lite-fs 门面创建，未 mock 即原生透传）承载夹具副本与
   node_modules 逐包软链镜像（按 realpath，各包依赖回到真实仓库解析）；该用例的项目源码留
   真实磁盘（可被原生加载器执行），看板/Git/报告数据仍由 lite-fs 写入内存卷；真实仓库根经
   BroadcastChannel 输入通道提供给夹具。
2. 一键生成：覆盖率命令不经 t_onRun 回放，经 lite-cmd-node 真实执行临时项目内夹具——官方
   Linter、真实配置、真实规则全链路运行（SPEC-01）。
3. 真实规则源码归属断言：`/api/testing/case-report` 路由响应的原始 stdout 含原生覆盖率表
   （`# start of coverage report`）、真实插件目录行（`atb-eslint-plugin`）与规则文件行覆盖
   数据（`no-silent-catch.mjs | <行覆盖率>`）；`litenvi-node` 按命令排除项整包排除、不进表。
4. 报告生成断言：报告的用例统计来自真实 TAP 汇总（总数 1、通过 1）；未覆盖行清单按本单新增
   行过滤——探针为未被调用的具名函数，函数体两行（67-68）未覆盖入清单，顶部汇总
   「本单新增行覆盖：44/46（95.65%）」（临时项目基线不含夹具，夹具整文件计入本单新增——
   口径见 test-cases.md）。
5. Git 留痕断言：一键生成恰两次留痕提交（开发代码变更 + 覆盖率），pathspec 分别仅
   dev-changes.md / coverage-report.md。
6. 页面展示断言：生成后切到「测试覆盖率」页签，Markdown 预览保留规则夹具的完整相对路径行。

异常流程：

1. 真实磁盘装配全部经 lite-fs 门面（禁止直接 import node:fs——项目 lint 黑名单
   atb/no-blacklist-module-imports）；用例收尾关闭输入通道并删除临时目录，不泄漏。
2. 命令返回失败结果时，报告保留标准错误，供在代码检视页签核对（SC-CASES-TAB-06）。
   本单沿用现有超时处理。本轮未单独注入覆盖率超时。
3. 其余用例（TAB-01~06、08 等）维持各自口径（mock 输出或闸门），不受本装配影响——全文件
   回归 9/9。

当前工作区已包含真实执行版 SC-CASES-TAB-07，本轮页面回归 9 条通过。

### SPEC-03 lite-cmd-eslint 模块退役（litenvi-node）

对应痛点 1。范围：删除 lite-cmd-eslint 模块、两份专属用例、命令 helper 与六个专属夹具，以及
原生对照套件中的 ESLint 专属场景；Git 对照共用的仓库根常量独立保留在 native-reference。

正常流程（验证方式）：`import('litenvi-node/lite-cmd-eslint.mjs')` 以 ERR_MODULE_NOT_FOUND
拒绝（模块确已下线）；litenvi-node 自身测试套件（Git、Node、文件系统、原生对照等保留能力）
全部通过。

（现状核实：已完成并提交于 litenvi-node main，工作区干净、现行文档无残留引用。）

### SPEC-04 现行文档与静态规则映射清理

对应痛点 3。清理现行指南、技能、模块地图与装配纪律映射中的退役口径；**不删除**项目自身的
ESLint 开发依赖（看板 eslint 9.39.4、atb-eslint-plugin、@eslint/json 等保留——仓库 lint 仍用
真实 ESLint）。

现状核查：三个项目现行源码、litenvi-node 技能与 GUIDE、插件装配映射已完成清理；遗留两处看
板技能文档——`skills/litenvi-refine/references/node.md` 边界表「Git/ESLint」行与
`skills/litenvi-dev/SKILL.md` 的 Node 节——曾仍写「ESLint 用异步命令入口执行真实引擎」，已在
本轮开发按认领流程改为下述统一口径。

清理后统一口径：ESLint 直接使用官方 API——规则测试用 RuleTester、配置与源码检查用
Linter.verify / ESLint 官方入口 + 真实工厂；规则读写的项目数据经 lite-fs 装配，不需要内存
ESLint 命令（与 litenvi-node 现行技能口径一致）。

验证：skills 是 Agent 实际执行的指令，改它就是改行为，同样要有用例。两处清理各有一条用例
（SC-SKILL-04-01、SC-SKILL-04-02），经真实打包产物（`atb pack`）断言技能文档内容——分析轮
确认为红（ERR_ASSERTION），本轮清理后转绿（2/2），见 test-cases.md。

### SPEC-05 三项目 lint 与关联测试收口

正常流程：看板 `npm run lint` 对本单改动文件零新增诊断（既存错误如实单独记录，不改规则、配
置或忽略项）；本单关联用例通过——req-detail-testcase.test.mjs 全文件（9/9）、夹具直跑（1/1）、
夹具覆盖率直跑（表归属符合 SPEC-01 第 4 条）；litenvi-node 与插件由各自套件守护。

异常流程按实际断言归因，并单独记录环境装配失败和其他条目的历史结果。

### 界面设计

覆盖率归属验证沿用看板现有的代码检视流程。

- **布局**。待测试条目的「基本信息」面板提供「代码检视」按钮。「代码检视」页签依次展示「关键代码变更」和「测试用例覆盖率」。覆盖率区展示用例统计、本单新增行覆盖汇总、文件相对路径、未覆盖行号和标准错误。
- **交互**。点击「基本信息」里的「代码检视」发起生成。运行中按钮显示「检视中…」并禁用。完成时仍停留在该条目的用户会看到自动切换后的「代码检视」页签。重复生成内容一致时跳过留痕提交。
- **状态反馈**。空态提示「尚未生成覆盖率报告」并指向基本信息。生成中、已生成及命令失败可从按钮状态或报告区辨认。命令失败的报告保留诊断，返回基本信息可再次生成。
- **归属核对**。报告只列出本单新增的未覆盖行。命令原始输出及路由响应保留完整原生覆盖率表，夹具用它确认真实规则模块按源码路径归属。

#### 界面展示

打开单文件演示后，可查看空白报告、从基本信息发起生成、对照两种命令输出示例，或模拟失败后重试。切换示例来源会保留当前失败诊断，下一次生成才使用新选择。真实归属示例在「命令原始输出」中列出 atb-eslint-plugin 与 no-silent-catch.mjs。演示内联 CSS 和 JavaScript，无外网依赖。覆盖率数据由实际页面用例独立验证。 [打开界面演示](./ui-demo.html)

### 验收条件

- [ ] SPEC-01：夹具直跑零失败；合法样例零诊断、空 catch 样例恰一条 atb/no-silent-catch
  （swallowedError、severity 2）；受检项目数据只在内存卷（/mock 路径，真实仓库根外无磁盘写入）
- [ ] SPEC-01：夹具带 `--experimental-test-coverage` 与管线排除项直跑，原生覆盖率表含
  atb-eslint-plugin 目录与 no-silent-catch.mjs 行覆盖数据，且不含 litenvi-node 条目
- [ ] SPEC-02：SC-CASES-TAB-07（真实执行版）通过——路由响应原始 stdout 含 atb-eslint-plugin
  目录行与 no-silent-catch.mjs 指标行、不含 litenvi-node；报告用例统计 1/1、未覆盖清单列探针
  函数体 67-68、汇总 44/46（95.65%）；恰两次留痕提交且 pathspec 各仅报告文件；页签预览保留
  规则夹具完整路径行
- [ ] SPEC-02：req-detail-testcase.test.mjs 全文件回归通过（其余用例口径不受影响）；测试文件
  lint 零新增诊断（真实磁盘操作经 lite-fs 门面，不 import node:fs）
- [ ] SPEC-03：`import('litenvi-node/lite-cmd-eslint.mjs')` 以 ERR_MODULE_NOT_FOUND 拒绝；
  litenvi-node 保留能力套件通过（已在其 main 提交收口）
- [ ] SPEC-04：skills/litenvi-refine/references/node.md 与 skills/litenvi-dev/SKILL.md 的
  ESLint 命令口径改为官方 API 表述；三个项目 ESLint 开发依赖保留
- [ ] SPEC-05：看板 `npm run lint` 对本单改动零新增诊断；关联用例全绿；原有失败（如
  BUG-20261110-001 日期行预期红灯）单独记录、不冒充本单通过

### 范围外与实施说明

- 不改覆盖率报告格式、生成流程、Git 留痕通道与页面布局（REQ-20261031-001 / BUG-20261110-001
  的口径不动）；执行日期行（BUG-20261110-001）由该单自行实现。
- 不批量改写历史条目文档中的 lite-cmd-eslint 记录（历史保留原貌）。
- 用户已确认在特性分支按源码写入免锁例外实施过一轮（subcutaneous-refact，2026-11-16）。
  本轮在本条目的独立工作区验证已经存在的夹具，并为现行技能的指引清理准备测试。

当前分析结论（2026-11-26）。夹具和页面回归已在本单工作区复跑。SPEC-04 的两条用例通过真实分发命令复现仍在发布的退役指引，并补足对实际项目配置与真实检查结果的验证。开发需更新两处技能指引，验收命令和本轮结果见用例文档。 [测试用例](./test-cases.md)

开发实施结论（2026-11-27，独立工作区）。两处技能指引已改为官方 API 口径，SC-SKILL-04-01/02 经真实 pack 产物验证转绿（2/2）；页面回归 9/9、夹具直跑 1/1、覆盖率直跑的归属表符合 SPEC-01 第 4 条、退役模块导入被 ERR_MODULE_NOT_FOUND 拒绝；`npm run lint` 全范围退出 0、无新增诊断。执行命令与结果见 test-cases.md，工作区验证记录见 test-report.md。条目保持待人工验收。
