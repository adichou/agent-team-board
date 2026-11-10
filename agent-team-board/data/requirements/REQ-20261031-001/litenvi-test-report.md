# 本轮验证：项目级 litenvi 配置（2026-11-10）

本轮实现已经过限定行为验证；REQ-20261031-001 全单与全仓测试尚未完成。

| 检查 | 实际结果 |
| --- | --- |
| TDD 首轮新增配置测试 | 5 条中 4 条红灯，默认关闭兼容用例通过；缺失控件导致红灯 |
| 任务策略快照补充红灯 | 创建任务后关闭开关会丢失分析策略，新增用例实际复现后修复 |
| 新增行为用例 SC-LITENVI-01～07 | 最终全量中全部 7 条通过，无 skip / todo / only |
| 设置、i18n、分析 Agent 与开发 Agent 相关回归 | 限定命令共 70 条通过；最终全量同样覆盖这些文件 |
| ESLint | npm test 的 pretest 执行 npm run lint 通过；未屏蔽或新增规则豁免 |
| npm test 全量 | 退出码 1：764 条，709 通过，55 失败，0 取消、0 跳过、0 todo |
| 本轮改动文件差异检查 | git diff --check 指定本轮文件通过；全仓另有既有文件末尾空行提示 |
| 覆盖率 | 本轮未测量，不申报数值 |

## 全量未通过原因

55 条失败全部位于开工前已有的未跟踪文件 `scripts/tests/lint/roles-req-20261031-001.test.mjs`：54 条是明确的 `assert.ok(false, 尚未实现行为验证…)` 红灯占位；SC-LINT-ROLE-059 在 `/mock/lint-access-levels/lint-rules/provider.mjs` 播种时因父目录不存在而 ENOENT。这与上报前既有报告记录的 55 个 ROLE 红灯一致。本轮保留这些失败，没有删除断言、改为 skip 或缩小全量命令范围。

首轮全量中自动计划说明选择器因新增设置行变为多匹配，已将定位限定到 `#tsAutoPlan` 所属块，并在最终全量中复验通过。

## 验证边界

测试通过真实页面保存开关，Agent 使用 mock-agent CLI 创建、领取分析和开发任务，检查实际提示词与开发 worker-spec。覆盖 Node、SwiftPM、Xcode、混合和不支持技术栈，双语、历史默认、项目隔离、错误重试和策略快照。

本轮未在真实用户项目安装 npm / SwiftPM 依赖，也未调用外部模型执行生成的提示词；这由后续开启配置的 AI 分析任务执行。设置保存本身只落开关。未进行 Swift 编译或真机测试。

## 历史报告

上报前已有修改完整保存在 [test-report-before-litenvi-20261110.md](./test-report-before-litenvi-20261110.md)，不得用其中历史覆盖率或历史通过次数证明本轮通过。


## 补充验证：开启后明确无需运行全量用例

- 新增 SC-LITENVI-SCOPE-01，先红后绿：从设置页分别保存关闭、开启状态，经 Agent CLI 创建和领取开发任务，验证主调度提示词及实际 worker-spec 都明确「只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例」，关闭时不注入豁免。
- litenvi 两个测试文件合计 9/9 通过；npm run lint 通过。
- 本项目当前保存配置未开启 litenvi，按默认规则仍执行了一次 npm test：766 条，710 通过、56 失败。其中 55 条为原有 ROLE 红灯（54 个占位及 ROLE-059 夹具 ENOENT）；另有 SC-BUILD-FLOW-12 页签恢复在全量并发下失败，随后同一用例独立复验通过。未修改上述无关用例或将失败计为通过。
- 本轮未测覆盖率。中英文 AGENTS 同步条件例外，按根目录发布文档规则留在工作区；其余本轮源码、测试和条目文档通过 report 系统收口，不混入认领前已有的其他源码改动。


## 补充验证：分析修订用例、开发保持测试和 lint 完整性

- 规格变化及受影响用例已记入 test-cases.md：新增 SC-LITENVI-SCOPE-02 验证分析先说明规格影响再直接修改用例；新增 SC-LITENVI-SCOPE-03 验证开发不得以删改用例或 lint 规则换取通过，用例问题先交回分析，实际 worker-spec 不再指示开发补用例。既有用例的预期和断言未被删减或放宽。
- 两条新增用例在实现前实际失败；更新共用策略及开启时的开发步骤后通过。
- litenvi 套件共 11/11 通过；设置、分析 Agent、开发 Agent 等相关回归共 61/61 通过，无 only / skip / todo。
- npm run lint 通过，未修改任何 lint 规则、ESLint 配置、忽略项或执行脚本来换取通过。本轮差异检查通过。
- 当前 ATB 项目已开启 litenvi；依用户明确的测试范围规则，本轮只执行 lint 和关联用例，不执行全量。未测覆盖率，不报告数值；此前记录的全量失败结果仍保留，不据本轮限定通过宣称整单验收完成。
- 中英文 AGENTS 同步阶段边界，按根目录文档规则保留工作区。源码与测试通过 report 系统收口，认领前已有的其他源码改动保持不动。


## 补充验证：litenvi-refine / litenvi-dev 技能

- 新增 SC-LITENVI-SCOPE-04，实际页面/Agent CLI 路由先红后绿。分析主调度与领取结果指向当前插件的 litenvi-refine/SKILL.md；开发主调度与实际 worker-spec 指向 litenvi-dev/SKILL.md；两文件可读取；关闭时不新增引用。litenvi 两套件合计 12 条包含在关联回归内。
- 设置、分析 Agent、开发 Agent 等关联回归 62/62 通过；技能与命令入口回归 22/22 通过，合计 84 条。无 only / skip / todo。
- npm run lint 通过，未修改规则或配置以规避检查；本轮差异检查通过。
- 两个技能均通过 skill-creator/scripts/quick_validate.py 校验；相对参考链接、openai.yaml UI 说明长度/默认技能名引用和本机 Codex/ZCode 入口指向均已验证。
- 对技能进行流程语义复核：关闭不启用、分析先说明后改例、开发保持验证依据、Node 自研逻辑与第三方边界、Swift 生命周期/drain/导航边界/真实 UI 授权及状态收口保持一致。未让独立模型执行真实任务，不以文档结构校验声称未来 Agent 已实际完成业务分析或开发。
- 当前项目已开启 litenvi，按约定只运行 lint 与关联用例，不执行全量，不申报覆盖率。此前全量结果作为历史保留。
- 两个技能以本仓库为真源，本机 Codex/ZCode 已通过软链接可读取；新会话可发现技能。新建任务会给出技能路径，宿主未索引也可直接读取；既有任务快照不回写。


## 补充验证：第三方纯逻辑库与环境依赖库分流

- 用户指定的第三方边界已按「纯逻辑可直接引入并真实执行；依赖文件/网络/数据库等外部环境则在消费项目建薄代理并打桩」修订，并同步 refine/dev 技能、Node 参考、ATB 测试规范和本单策略说明。
- litenvi-refine、litenvi-dev、atb-test-writing 三个 SKILL.md 均通过 skill-creator quick_validate；相关既有技能回归 5/5 通过，npm run lint 通过。
- 本轮未修改运行时代码、用例或 lint 规则，未新增文档关键词测试；检查技能语义与相互引用的一致性。本轮只执行相关验证，无全量执行或覆盖率声明。


## 补充验证：Blackbox 断言维度与证据链

- litenvi-refine 的「编写并运行 Blackbox 用例」章节新增 12 类断言维度、适用条件与独立观测来源，三个完整组合场景及基线、负向断言等待与诊断要求。
- 语义复核确认：具有状态/副作用的业务不能只凭响应成功；写入需验证最终存储和不应发生的变化；期望值独立于被测业务算法；纯计算接口不虚构外部环境测试，缺口按未覆盖如实交接。
- skill-creator quick_validate 通过；相关既有技能回归 5/5、npm run lint 与本轮差异检查通过。本轮仅改技能与说明，没有修改用例、业务实现或 lint 规则；未跑全量、未测覆盖率。


## 从用例文档保留的既有运行与验证记录

- 运行命令（项目根执行）：`node --test scripts/tests/setting/litenvi-req-20261031-001.test.mjs scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs` → 16/16 通过、0 失败、0 跳过；`node --test scripts/tests/lint/roles-req-20261031-001.test.mjs` → 61 例中 6 通过、55 失败。`npm run lint` 状态以当轮开发记录为准。
- 预期红灯口径：roles 套件 55 条失败为规则能力实现前的 TDD 预期红灯（SC-LINT-ROLE-002～044、048～058 为 `assert.ok(false, 中文说明)` 占位；SC-LINT-ROLE-059 在夹具播种时因父目录不存在 ENOENT）。这些用例在对应 lint 规则实现并通过真实判断前保持失败，不得删改断言、改为 skip/todo 或以历史报告冒充通过。
- 依赖与环境：`litenvi-node` 以 `file:../litenvi-node`（0.1.0）在根 `package.json` dependencies 声明并实际可解析；用例经 litenvi 门面访问环境，mock/inject 显式声明并清理。


## 补充验证：三段式分析、用户引导与规格分组用例

- 新增 SC-LITENVI-SCOPE-05/06：实际提示词与旧文档检查先产生规格对应红灯，再实现新流程与格式兼容。缺依赖或工具装配问题单独排查，不计为有效业务红灯。
- 设置、分析/开发 Agent、引导答复续跑、旧格式 UI 演示及国际化等关联回归共 87/87 通过；npm run lint 通过。现有引导完整往返继续使用既有 refine hold 回归验证，未伪造人工答案。
- 需求与 Bug 的完整三段式不误报旧标题缺失；背景、痛点、规格占位仍提示；嵌套界面展示缺实际演示时拒绝 done，补齐产物后运行账本实际为 done，业务条目仍为 accepted。Bug 标题的 UI 信息仍参与门槛。
- litenvi-refine 与 atb-test-writing 通过 skill-creator 结构校验；用例文档核验保留 80 个唯一引用、按 8 个规格维度分组，正文仅统计与具体用例两部分，历史运行记录保存在本报告。
- 当前项目已开启 litenvi，依约仅运行 lint 与关联用例，未跑全量、未测覆盖率。既有 54 个占位及其他历史失败不计为本轮通过或整单完成。
