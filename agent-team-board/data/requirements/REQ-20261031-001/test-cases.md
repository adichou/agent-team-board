# 测试用例 — REQ-20261031-001 架构约束与测试规范验收

## 用例统计

本轮（2026-11-21 设置页单屏面板与代码规范去配置化）用例影响与修订：设置页重构为「左栏分类 + 单屏面板」，五个面板为任务流程、上架目标、官网配置、Git 工作流、数据布局（点按切换、不再锚点长页滚动）；代码规范不再提供界面配置——规则事实唯一来源是被管理项目的 eslint.config.mjs（atb-eslint-plugin 工厂接线），「是否引入 litenvi 依赖」改由项目清单推导（Node 看 package.json 的 dependencies/devDependencies，Swift 看 Package.swift 声明）。用户确认口径：下线功能与接口必须同步删除对应测试用例。据此修订：

- 整文件删除 scripts/tests/ui/setting/eslint-rules-req-20261031-001.test.mjs（原 10 例 SC-JS-RULE-01～08）：规则勾选面板、/api/eslint/settings 接口与「保存后同步项目技能」机制整体下线，该文件全部用例只钉在下线界面上，随功能同步移除。
- 改写 settings-layout-req-20261031-001.test.mjs 四例：SC-01 五面板点按切换保留未保存草稿（原锚点导航口径）；SC-02 面板内保存真实落盘且不离开当前面板（替代旧「规则分组与展开后保存」）；SC-03 手机/平板横滑分类行可操作且不横向溢出；SC-04 任务设置读取失败局部报错、重试恢复且不阻塞其余面板（替代旧「规则加载失败重试」）。旧规则分组断言随面板下线删除，未放宽任何保留断言。
- 改写 litenvi 三件（litenvi-req / litenvi-test-scope / litenvi-bug-doc）：原「设置页开关」输入全部改为清单播种（package.json / Package.swift 声明 litenvi 依赖）；SC-LITENVI-01 重写为「清单依赖推导引入状态」（dependencies、devDependencies、未声明三分支，替代旧设置页开关往返用例）；SC-LITENVI-04 补充「未引入的 JS 项目仅注入指路行（指向 eslint.config.mjs）且提示词不出现 litenvi」断言；SC-LITENVI-05 重写为「任务策略快照不受后续清单变化影响」（旧「保存失败重试与项目隔离」用例随界面开关下线删除，项目隔离由各项目独立清单天然承接）。保留用例的编号、行为断言与规格映射不变。
- 关联面：settings.test.mjs 删除已下线 UI 的三处文案断言（任务设置导语、Git 工作流三点描述、官网卡片标题），交互断言改为经面板切换后执行（新增 setting_util.mjs 的 t_switchSettingsPanel 助手与 t_openSettings 的 panel 选项）；homepage-repository.test.mjs 分区标题断言改为折叠说明断言（官网 description 保留在折叠内，信息不丢失）。

验证：npm run lint 通过（0 警告）；scripts/tests/ui/setting/ 全部 24 例通过；litenvi 三件 14 例通过；tasks.test.mjs 25 例通过；scripts/tests/config/eslint.config.test.mjs 通过。全量复跑（694 例）暴露两处漏网断言，随本轮一并处理：① scripts/tests/ui/build/build-branch-hint.test.mjs 的 SC-BUILD-BRH-02（职责句中英切换往返）整例删除——该用例唯一标的「Git 工作流职责描述句」已随单屏面板化从界面下线（改由仓库文档承载），i18n 死键同步清理；② scripts/tests/ui/project/project-init.test.mjs 的 SC-PROJECT-16 改为经 t_switchSettingsPanel 先切入「Git 工作流」面板再操作 #gwInit（面板化后入口在面板内，断言与行为预期不变）。修后两文件实测通过。

2026-11-20 布局重构新增 4 例，文件 scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs：SC-SETTINGS-LAYOUT-01 验证分区定位和草稿不丢失且零保存；02 验证可选/必选分组、展开及真实保存；03 验证手机/平板导航、控件可操作与无横向溢出，并核对窄屏英文导航换行不遮住标题；04 验证规则加载失败后定位重试。既有设置与 JS 规则的业务预期不变，不删除或放宽旧断言。先跑新增用例红灯，再实现布局，随后执行相关回归和 lint。（注：本批 02/04 的规则面板口径已被 2026-11-21 去配置化批次替代，见上方修订记录。）

2026-11-18 新增 JS 规则设置 8 个贯通用例，保留既有用例。规格影响：设置页新增独立分区，不改批量任务按钮；默认规则维持全开；Swift 旧预期保持。新增文件 scripts/tests/ui/setting/eslint-rules-req-20261031-001.test.mjs。覆盖：SC-JS-RULE-01 目录/必选/持久化/实际 lint；02 分析开发技能与冻结提示词；03 非法配置和项目隔离；04 保存失败草稿和重试；05 Swift 不适用；06 技能冲突；07 跨项目迟到响应隔离；08 技能写入失败回滚与重试。插件新增 scripts/tests/export/rule-selection.test.mjs，验证目录覆盖、选择严格校验、运行时读取与 ESLint 诊断。先红后实现，执行结果另记测试报告。


本单现存 **18** 个具名测试用例，位于 `scripts/tests/ui/setting/`，分布如下：

| 测试文件 | 用例 | 数量 |
| -------- | ---- | ---- |
| [litenvi-req-20261031-001.test.mjs](../../../../scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs) | SC-LITENVI-01～06 | 6 |
| [litenvi-test-scope-req-20261031-001.test.mjs](../../../../scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs) | SC-LITENVI-SCOPE-01～06 | 6 |
| [litenvi-bug-doc-req-20261031-001.test.mjs](../../../../scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs) | SC-LITENVI-BUGDOC-01～02 | 2 |
| [settings-layout-req-20261031-001.test.mjs](../../../../scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs) | SC-SETTINGS-LAYOUT-01～04 | 4 |
| **合计** | | **18** |

本轮（2026-11-21）用例索引同步：roles-req（59 例）与 plugin-integration-req（5 例）两个测试文件已在上一轮提交 9caae74c 中随「lint-rules 旧本地规则目录退役（规则迁移至 atb-eslint-plugin 承载，由插件自有 523 例测试覆盖）」而删除，同日 ESLint 规则设置需求亦经用户确认取消（见 test-report.md）。据此同步移除上方两文件对应的 64 条具名用例记录与五个分组，历史修订段落保留原文作为过程留痕；规则行为验证现由 atb-eslint-plugin 仓库自有测试承接，本单保留 litenvi 提示词策略、单屏面板布局两类现存用例。litenvi 三件已按去配置化口径改写（引入状态由项目清单推导），用例编号与方法名以「具体用例」一节为准。

本轮（litenvi 策略批次，2026-11-10）用例影响与修订：litenvi 项目策略要求可执行 Blackbox 用例、禁止以占位断言代替行为测试，据此将 roles 文件中 54 个 `assert.ok(false, …)` 占位用例（SC-LINT-ROLE-002～044、048～058）全部修订为真实行为用例——按各自 docblock 的输入/预期在内存卷播种合法与违规对照夹具，经 lite-cmd-eslint 加载真实项目配置执行，断言退出码、规则归属、位置与误报为零；同时修复 SC-LINT-ROLE-059 夹具装配缺陷（写 provider.mjs 前未创建父目录导致 ENOENT，修复后转为真实行为红灯）。修订不改变任何用例编号、方法名与规格映射，原占位期间的规格预期全部保留为真实断言。

本轮（2026-11-10）用户评审修订：移除 SC-LINT-ROLE-058（`testRolePendingCasesAndHistoricalReportsDoNotProveCompletion`，scripts/tests/lint/roles-req-20261031-001.test.mjs）。修订原因：该用例经真实子进程仅验证 node:test 运行器对失败断言的计数与非零退出——标准工具机制，不加载 ESLint 配置、不触发任何规则，与本单交付的边界守卫无行为关联，挂在 ROLE 分组与「验收证据」维度名不副实；经用户评审确认直接移除。其余用例编号、方法名、断言与规格映射不变；被移除用例原为通过状态，17 条红灯清单不受影响。[litenvi-test-report.md](./litenvi-test-report.md) 为移除前的实测记录，保留历史口径。

本轮（2026-11-10）用户评审夹具修订：SC-LINT-ROLE-026（`testRoleProductionGlobalsFollowActualRuntime`）与 SC-LINT-ROLE-031（`testRoleAllTestFilesSharePublicAndTestOnlyPermissions`，均在 scripts/tests/lint/roles-req-20261031-001.test.mjs）两条用例的红灯经核实均为夹具缺陷而非实现缺口。026：合法对照 view.js 在 classic script 分区（`scripts/web/**/*.js` 按 R10 配置 `sourceType: 'script'`）误用 export 语法触发解析错误，修订为经典脚本赋值语句 `document.title = window.location.href;`；031：两类文件共用 `'../../lib/provider.mjs'` 说明符，装配文件（scripts/tests/mock-agent.mjs，浅一层目录）实际解析到项目根 lib/ 落入允许前缀之外，修订为按文件所在目录取正确相对深度（装配文件 `'../lib/provider.mjs'`）。断言、用例编号与规格映射均不变；修订后两例实测转绿（no-undef 核心分区接线与仓内 f_/pkg_ 归因均为规则实施轮已交付能力，此前被夹具缺陷压成红灯）。

本轮（2026-11-11）访问级别政策修订：用户确认 ATB 访问级别政策——CLI/hooks/ESLint 入口导出为外部接口，其余导出的具体级别由使用方自行声明（规则不检查导出面），未导出方法一律 f_ 前缀，ATB 无 t_ 接口。据此修订四条用例：SC-LINT-ROLE-059 原按「消费方实际引用位置推导最小权限」的旧语义整案重写为「非导出方法一律 f_ 前缀且导出面不做级别检查」八快照矩阵（用例编号不变，方法名更名为 `testRoleNonExportedMethodsRequireFilePrivatePrefix`；f_ 命名导出的泄漏拦截归 no-internal-method-use，见 SC-LINT-ROLE-007，不入本例矩阵）；SC-LINT-ROLE-008 随 no-wrong-access-comment 语义变更（受检范围改为本仓实现文件、缺失注释不再报错、只对账已声明标注与前缀/导出情况的一致性）重写八快照（编号与方法名不变）；SC-LINT-ROLE-011/019 夹具内的未导出函数（`require2`→`f_require2`、`loadConfig`/`flush`→`f_loadConfig`/`f_flush`）按新规则补 f_ 前缀（两例验证目标不受影响，编号与方法名不变）。同步变更：no-wrong-access-level 移除消费方索引、级别推导与初始化序列豁免；no-wrong-access-comment 受检范围从 litenvi-node 包改为本仓（真实 lint 首次实际生效）。存量生产代码经新规则检查零违规（顶层非 f_ 未导出函数仅 2 处死代码已改名）。

本轮（2026-11-11）lib 层单向依赖批次：新增内置 `no-restricted-imports` 分区——`scripts/lib/**/*.mjs` 禁止以相对路径引用 lib 外本地代码（上溯入口 atb/server/state-guard、旁路 web/tests/commands/hooks），并经 `no-restricted-syntax` 禁用动态 `import()`（静态检查盲区，现状零存量）；lib 内相对引用、node: 内置与依赖清单中的包（含 litenvi-node 门面）放行，裸包声明约束仍由 no-undeclared-imports 承接。分区须排在生产分区之后（flat config 同规则后定义者生效，no-restricted-syntax 在此叠加动态禁令）。新增独立自证用例 `scripts/tests/lint/lib-dependency.test.mjs`（`testLibLayeringBlocksUpwardImports`，体例同 test-mocking-discipline，登记 lint-role-command-test 角色，不占 SC 编号）：上溯入口、上溯仓库根、动态上溯三违规对照 lib 内引用与内置包合法快照，断言规则归属、消息与定义行定位。存量 lib 零向上逃逸，规则为纯预防性；另清理本日改名批次误用 BSD sed `-i` 留下的 18 个 `*-f` 备份残渣（未入 git，无引用）。

本轮（2026-11-10）人工决策修订：SC-LINT-ROLE-020（`testRoleSwallowedErrorsAndUnsafeFinallyAreRejected`，scripts/tests/lint/roles-req-20261031-001.test.mjs）整例删除。决策内容：生产侧吞错规则 atb/error-hygiene 在 ATB 项目**保持不启用**——规则保留实现（lint-rules/error-hygiene.mjs），不接线 eslint.config.mjs 任何 rules 分区，不再以 185 处存量 catch 语义迁移为前置待办。影响说明：①生产侧吞错不再作为本单验收分支（README 规格表与 eslint.config.mjs 注释已同步决策）；②该用例同时承载的测试分区吞错形态检出（atb/test-quality 仅注释 catch／空 Promise.catch、no-unsafe-finally finally return 覆盖）与合法失败处理零误报对照随之移除——两规则本身仍在配置中启用并对测试代码实际执行，仅不再有专属黑盒用例，后续如需恢复验收可按原规格重建。

本轮红灯口径（2026-11-10 规则实施轮更新，同日夹具修订与人工决策删除 020 后复核）：`node --test scripts/tests/lint/roles-req-20261031-001.test.mjs` → 59 例 59 通过、0 失败（删除 020 前为 60 例 59 通过、1 失败；夹具修订前为 57 通过、3 失败）。本轮已实现并转绿：SC-LINT-ROLE-004（atb/managed-paths 未归类文件报错）、006/059（atb/access-levels 定义侧分级，含初始化序列豁免与级别声明注释触发的导出核验）、007/011（.cjs 分区接线前缀边界与 require 加载归因）、008（atb/method-access-comment 接线 + t_ 库实现文件跳过）、016/025/049（atb/dependency-groups 未声明与仅开发依赖联查）、017（依赖循环检查 + core-base 下沉消除六组存量环）、018/019（no-unused-vars/no-unused-expressions/no-unreachable 于 scripts/lib 与 actions 分区启用，20 处存量清理）、021/031 消费侧（prefix-boundary 仓内 f_/pkg_ 归因）、026 的 no-undef 部分、027（根 eslint.config.mjs 工具分区）。SC-LINT-ROLE-020 经同日人工决策整例删除（生产侧吞错 atb/error-hygiene 在 ATB 项目保持不启用，见上方修订记录）；原 026/031 两例夹具缺陷（classic script 分区误用 export、装配文件相对深度错一层）已经同日用户评审夹具修订并实测转绿（见上方修订记录）。关联套件 `node --test scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs scripts/tests/setting/litenvi-req-20261031-001.test.mjs scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs` → 19/19 通过；`npm run lint` 通过。

本次规格影响：分析的交付新增既有用例影响说明及直接修订要求，新增 SC-LITENVI-SCOPE-02（testAnalysisRevisesAffectedCases），验证分析主调度和领取结果。开发的旧「用例缺失先补齐」要求与本次禁止开发自行删改用例的规格冲突，新增 SC-LITENVI-SCOPE-03（testDevelopmentPreservesCasesAndLint），验证禁止删改用例或调整 lint 规则换取通过、用例问题交回分析，以及实际 worker-spec 不再指导开发补用例。两例均位于 scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs。SC-LITENVI-SCOPE-01 的测试范围与既有 8 条设置用例的输入、预期保持不变，不删除或放宽原断言。

本轮技能接入的用例影响：新增 SC-LITENVI-SCOPE-04（testLitenviPhaseSkillEntrypoints），通过设置页开关、Agent CLI 创建和领取分析/开发任务，验证提示词按阶段给出当前插件中可读取的 SKILL.md 路径，关闭时不新增技能要求。现有 SC-LITENVI-SCOPE-01～03 的输入与预期保持不变。技能内容通过 skill-creator 校验器和流程语义审查验证，不以扫描文档关键词代替实际工作流验证。

本轮结构化分析的用例影响：新增 SC-LITENVI-SCOPE-05（testStructuredAnalysisInstructions）验证分析主调度和领取要求包含三段式、用户信息引导、正常先于异常、界面设计与规格分组用例；新增 SC-LITENVI-SCOPE-06（testStructuredAnalysisDocumentCompatibility）验证需求/Bug 三段式不误报旧标题缺失、缺用户信息仍可见，并对规格内的界面演示执行既有完成门槛。原有关闭兼容、旧格式及界面回归不删改，补充用例先红再实现。

| 规格维度 | 用例数量 |
| --- | --- |
| 项目级 litenvi 设置与技术栈（清单推导） | 6 |
| AI 分析流程、界面设计与规格到用例 | 3 |
| AI 开发范围、验证完整性与技能路由 | 3 |
| Bug 说明格式与预期行为分组 | 2 |
| 设置页单屏面板 | 4 |
| **合计** | **18** |

分组以业务规格为依据，测试文件清单仅用于定位。跨维度用例只放一个主分组；技能路由同时关联分析与开发，统计不重复。以下各组先列正常流程及正常/异常对照，再列仅针对异常恢复的场景。

本轮 Bug 文档格式调整新增 2 个真实入口用例：说明按问题现象、复现步骤、预期行为组织，按预期行为分组用例；验证完整文档不误报旧标题缺失、信息不足仍提示、嵌套界面演示门槛不被绕过，以及实际分析提示词的两类分组说明。既有三段式 Bug 兼容用例保留，表示旧文档仍可读取，不再作为新 Bug 的编写模板。新增用例先跑红，结果记录在测试报告。

## 具体用例

### 项目级 litenvi 设置与技术栈

#### 正常流程及正常/异常对照

##### SC-LITENVI-01 清单依赖推导引入状态

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviManifestDerivation"
}
```

##### SC-LITENVI-02 Node 分析与开发提示词贯通

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testNodeLitenviWorkflow"
}
```

##### SC-LITENVI-03 Swift 清单声明与无清单项目

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviStackSelection"
}
```

##### SC-LITENVI-04 未引入时保持原提示词并指向项目配置

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviDisabledCompatibility"
}
```

##### SC-LITENVI-05 任务策略快照不受后续清单变化影响

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviTaskPolicySnapshot"
}
```

##### SC-LITENVI-06 混合技术栈分别引入对应依赖

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviMixedStacks"
}
```

### AI 分析流程、界面设计与规格到用例

#### 正常流程及正常/异常对照

##### SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testAnalysisRevisesAffectedCases"
}
```

##### SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testStructuredAnalysisInstructions"
}
```

##### SC-LITENVI-SCOPE-06 三段式正文与界面演示检查兼容

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testStructuredAnalysisDocumentCompatibility"
}
```

### AI 开发范围、验证完整性与技能路由

#### 正常流程及正常/异常对照

##### SC-LITENVI-SCOPE-01 引入后明确无需运行全量用例

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testLitenviExplicitTestScope"
}
```

##### SC-LITENVI-SCOPE-03 开发不得删改用例或修改lint规则换取通过

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testDevelopmentPreservesCasesAndLint"
}
```

##### SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口

```code-ref-js
{
  "path": "scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testLitenviPhaseSkillEntrypoints"
}
```


### Bug 说明格式与预期行为分组

#### 正常流程

##### SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs","method":"testBugDocumentSectionsAndUiGate"}
```

##### SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-bug-doc-req-20261031-001.test.mjs","method":"testBugAnalysisInstructions"}
```


### 设置页单屏面板

#### 正常流程及正常/异常对照

##### SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testSettingsPanelSwitchKeepsDrafts"
}
```

##### SC-SETTINGS-LAYOUT-02 面板内保存落盘且不离开面板

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testPanelSavePersistsAndStays"
}
```

##### SC-SETTINGS-LAYOUT-03 手机和平板布局可操作

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testResponsivePanelsOperable"
}
```

#### 异常流程

##### SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs",
  "method": "testTaskSettingsFailureRetryAndSwitch"
}
```

### JS 规则设置与技能同步（2026-11-18，2026-11-21 已取消）

用户取消该功能，本节 SC-JS-RULE-01～08 撤出当前验收范围。ATB 后续提交已删除设置面板、读写接口及对应八例；本轮删除插件的规则选择专用两例，并在 config.test.mjs 补充两例回归：旧 runtime 设置（含关闭选择、损坏 JSON）不影响固定规则及真实 lint 诊断；testRules 入参明确拒绝。保留原有规则重命名、规则行为测试、设置布局四例和通用项目 lint 指引用例，不以调整规则或断言规避失败。

正常流程：SC-JS-RULE-01 展示全部实际规则、必选不能关闭、可选保存刷新、真实 lint 随选择变化；SC-JS-RULE-02 选中规则进入项目阶段技能与 Agent CLI，变更后旧任务快照保留；SC-JS-RULE-03 两项目设置隔离且非法输入不落盘。

异常流程：SC-JS-RULE-04 保存故障保留草稿且重试成功；SC-JS-RULE-05 纯 Swift 不生成 JS 文件；SC-JS-RULE-06 人工技能冲突不覆盖且恢复后可重新同步。具体断言位于新增测试文件同名用例。

SC-JS-RULE-07 使用两个响应闸门验证项目切换期间旧保存不能覆盖新项目草稿或提前解除忙态；SC-JS-RULE-08 注入第二份技能写入故障，验证回滚、重试与重复保存幂等。测试06只验证人工冲突原文保护，人工处理步骤不作为已自动验证。


### 2026-11-22：测试接口区分包内 i_ 与对外 t_

用户确认：测试文件内私有实现用 f_；本项目测试文件间协作用 i_；跨包提供的测试接口用 t_，须位于声明的 JS 导入入口。生产代码仍不能导入测试侧 i_，测试代码仍不能访问生产侧 i_；跨包 i_ 不放行。原测试 helper 的 t_ 迁为 i_，保留 litenvi-node 对外测试门面的 t_ 名称和行为。

受影响用例：插件 no-wrong-access-level.test.mjs 的测试导出级别、no-out-of-level-access.test.mjs 的访问矩阵、no-unused-exports 的受众分类以及 package 入口测试；补充 test-interface-levels.test.mjs，验证同侧包内访问、两侧隔离、跨包访问、别名和模块成员、入口登记与再导出。三仓测试 helper、导入绑定和调用随符号迁移，不改业务断言、执行入口与验证范围；t_mock/t_unmock/t_inject 等第三方测试门面保持原接口。文档和 skill 同步新的角色边界。
### 原生环境能力统一入口（2026-11-22）

新增插件规则用例 40 例，位于 atb-eslint-plugin 的 scripts/tests/export/no-native-environment-imports.test.mjs；覆盖来源识别、角色范围、精确授权与错误配置，全部为真实 Linter 行为验证，无占位。三仓既有配置守护同步规则名称及适配器事实，ATB 相关生命周期、钩子与端口用例保持业务预期。

用户确认将原生环境能力约束扩展到生产代码，保留纯计算模块及测试框架。新增统一规则验证生产、测试、工具文件不能直接加载 fs/http/https/net/tls/dgram/dns/child_process/worker_threads/os/process/timers 等环境模块；包含裸名、子路径、再导出、动态 import、require 别名、createRequire 和 getBuiltinModule。运行时未知的内置模块加载目标明确报告，普通动态加载目标保留静态边界不作猜测；影子变量不误判。

底层适配器按项目内精确文件、模块与用途登记，不接受目录或通配符；测试原生对照沿既有精确模块例外，不给其他文件或模块扩权。既有测试专用黑名单规则保留兼容导出，工厂改用统一规则，原有测试入口限制仍然生效。新增规则用例及工厂接线用例；既有工厂断言按新规则 ID 和选项更新，不修改业务行为预期。

ATB 的端口探测使用现有 lite-server 创建临时监听，不新增通用门面；宿主钩子真实 ESM 夹具保留精确 fs 授权。litenvi-node 的原生底层模块与原生对照按实际能力登记，普通 Git 测试的临时目录改用 lite-os，OS 原生比较保留独立事实源。生产模块导入约束不等同于全局 fetch/process 所有成员禁用：浏览器 fetch、纯环境标识和现有进程协议保持原职责。
### 模块黑名单规则收敛（2026-11-23）

当前模块规则用例 47 例，统一位于 atb-eslint-plugin/scripts/tests/export/no-blacklist-module-imports.test.mjs；原两份测试文件已合并删除。另有 required-test-entry.test.mjs 的嵌套包根路径用例。重复场景合并，已撤出的旧语义不再作为验收条件，无占位或跳过。

用户要求把原生环境加载识别合并到原测试黑名单规则，并统一命名为 no-blacklist-module-imports。只保留这一条规则与合并后的测试文件，不保留旧名兼容注册。全项目固定原生环境组及追加黑名单语义保持；撤出旧测试规则的仅限 testDir、空黑名单关闭及整组覆盖场景，保留其仍适用的模块归一、子路径、导入形态、精确授权和影子变量验证。

生产底层与测试对照共用 exceptionFilesAllowModules，所有 file 均相对项目根。删除 nativeAdapters，模块规则不再接收 testDir；测试入口规则仍使用 testDir 识别分区，但共享例外改为相对项目根解析。三仓配置与守护测试同步路径；生产授权不能放行其他测试文件，原生子进程登记仍不能绕过本包 bin/export 分区。测试补充统一授权、非法路径、旧参数拒绝及普通包子路径场景，原业务断言不放宽。

新增嵌套包场景用于验证授权始终相对 ESLint 项目根，而不随被测包根改变；该夹具在 scripts/ 登记子包，API 放 scripts/api.mjs，测试仍在 scripts/tests/export/。公开 API 不放进测试目录冒充业务入口。该包为纯 API 包，明确关闭 UI 检查，不借用外层包的启动命令。
### 模块规则取消配置例外（2026-11-23）

当前模块规则用例 55 例，沿用 no-blacklist-module-imports.test.mjs。原可配置例外场景迁为固定包身份与文件/模块匹配场景，新增全部底层边界、包名和公开结构分别校验、无效包清单、越界软链接及旧参数拒绝；不再验收已删除的配置例外能力。

用户要求 no-blacklist-module-imports 删除 exceptionFilesAllowModules，并把 litenvi-node 现有底层及原生对照清单内置。工厂和测试入口规则同步删除该参数；模块与入口检查共用内置权限，按包名、ESM 公开入口结构、真实文件归属及精确文件/模块判定。普通项目同名文件、其他模块、嵌套普通包和越界软链接不继承权限；旧参数明确拒绝。

规则用例迁移到固定 litenvi 包夹具，保留全部加载器与黑名单检查；撤出可配置例外路径和理由校验，替换为内置身份、防扩权及旧参数拒绝。入口原生对照的合法夹具使用 scripts/tests/export/native-reference.test.mjs 与真实包公开结构；普通项目、本包 bin、面外导入和第三方门面限制保持。

ATB 的 mock-agent 删除 getBuiltinModule，临时真实 ESM 源码通过 lite-fs 在卷 mock 前准备，suite 结束后通过同一门面清理；两个界面用例文件把该夹具准备移到测试运行前，业务输入及断言不改。三仓配置守护同步取消授权数组，确认规则仍启用，并实际验证普通项目不能获得同名文件权限。
### 配置工厂移除冗余 root（2026-11-23）

用户要求删除 createConfig 的 root 参数。当前该参数只做必填绝对路径校验，未参与配置生成；本轮移除参数、校验及无用导入，三仓调用不再传入 root。保持各规则的 context.cwd 或最近 package.json 路径基准，不引入新的路径推断，也不在本轮内置 JSON parser。

原“合法 root”“缺 root”“相对 root”测试改为：无参数与空对象生成相同默认配置；旧绝对、相对 root 入参均明确报不支持。保留真实 ESLint 夹具的 cwd 和文件路径，原规则行为及清单 parser 检查不变，更新调用处和文档说明。
### 配置工厂内置 JSON parser（2026-11-23）

用户要求删除 packageJson 入参，将既有 JSON parser 固定到公共配置工厂。默认启用未使用运行时依赖、错误入口和宽松版本标签三条清单规则，仅使用原第三方 parser，不继承其 recommended 规则。保留 packageJsonPath 定制目标，旧 packageJson 调用明确拒绝。

更新默认配置分组及真实 JSON 解析用例，补测三条规则在无参数工厂下实际报告，以及旧参数拒绝；原清单有效输入与规则预期不放宽。eslint-plugin-package-json 从插件 devDependencies 移入 dependencies，消费方无其他用途时移除直接依赖及重复导入；锁文件同步，版本保持 0.91.2。依赖分组测试的根配置 devDependency 样例改用仍处于开发依赖的 eslint-plugin-playwright，保留原受众校验。

### 2026-11-23：公开导出入口补漏的用例影响

用户明确取消 default 无名字面豁免，要求在 no-wrong-access-level 修复。先修订本说明，再更新执行用例；原有返回面、注释及权限预期不放宽。

| 受影响用例 | 修订依据与动作 | 执行范围 |
| --- | --- | --- |
| no-wrong-access-level.test.mjs 中 default 导出不参与入口面核验 | 改为已登记入口的 default 放行；未登记出口的拒绝由新增矩阵覆盖 | 插件 scripts/tests/export/no-wrong-access-level.test.mjs |
| 同文件的测试默认函数与对象导出不参与两例 | 改为应报告 testExportLevel；测试内部协作继续使用 i_，不以 default 绕过 | 同上 |
| 同文件的公开 default 工厂返回面正反两例 | 受检文件改为真实声明入口，保留原来的返回值断言，避免新增入口错误掩盖原检查 | 同上 |
| 新增公开导出矩阵 | 真实 Linter 加载公开规则入口，内存清单控制 main/exports/条件/模式/嵌套包；覆盖默认、类、解构、再导出、CJS、内部 i_、局部遮蔽、常量键、未解析出口和根配置身份 | 插件 scripts/tests/export/no-wrong-access-level-public-exports.test.mjs |
| 公共配置工厂的真实执行 | 验证新检查沿既有规则 ID 默认生效，不增加规则或配置豁免 | 同新增矩阵 |

新增矩阵按「声明入口放行」「未声明出口拒绝」「内部协作与对象遮蔽」「配置宿主入口」分组，每例核对诊断编号、接口名和位置，全部调用真实 ESLint，不 Mock 规则结果。先运行修订和新增用例确认有效红灯，再交由实现转绿。实施后执行三仓 lint；消费仓如出现既有 default 出口违规，保留诊断并按新规格迁移，不修改规则或忽略范围来放行。

本轮矩阵共 47 例：声明入口及内部协作合法场景 19 例，未声明出口拒绝场景 27 例，公共工厂真实接线 1 例。原规则套件仍为 62 例；修订的两项测试默认导出由合法改为拒绝，返回面两例只调整到已声明入口，原断言保留。定向运行 109/109、插件全量 685/685 通过，无占位或跳过。消费侧 ATB 的 19 项既有违规尚待迁移，不计为已通过。

### 2026-11-23：消费侧 19 项迁移的验证范围

用户明确要求修复全部 19 项。迁移前静态扫描检出 18 个 actions default 和 splitter 的 CJS 出口；它们使用同一条 no-wrong-access-level 诊断，作为结构性红灯。行为规格没有变化，既有测试的输入、断言和操作入口全部保留，不增加只检查导出写法的镜像测试。

| 受影响规格 | 实际执行用例 | 本轮依据与动作 |
| --- | --- | --- |
| 真实页面启动和跨模块导航 | scripts/tests/ui/site/site-nav.test.mjs、site-layout.test.mjs | 18 域聚合仍经 bridge 挂载；原页面入口和断言不变 |
| 需求创建、详情、评审报告 | scripts/tests/ui/requirements/requirements-create.test.mjs、requirements-detail.test.mjs、item-report.test.mjs | 确认 app/application/items/board/project 聚合迁移后真实交互正常 |
| 设置、命令、任务、构建入口 | scripts/tests/ui/setting/settings.test.mjs、scripts/tests/ui/commands/commands.test.mjs、scripts/tests/ui/tasks/tasks.test.mjs、scripts/tests/ui/build/build-workflows.test.mjs | 桥接对象的成员与域名保持，执行原业务用例 |
| 私有出口与无引用遗留文件 | npm run lint | 执行真实规则，不增加 main/exports 声明、不改变配置或忽略范围 |

项目存在 litenvi-node 依赖；本轮先执行关联用例，并按需要运行 npm test 检查跨模块影响。不测量覆盖率，不报告覆盖率数值。

消费侧迁移验证结果：npm run lint 通过；npm test 全量 695/695 通过（包含上表关联页面用例），失败/取消/跳过均为 0。19 项未登记公开出口已清除；没有修改既有测试输入或断言，也没有通过调整规则、入口清单、忽略范围放行。此前记录的「19 项尚待迁移」为发现时状态，本轮经用户确认后已经处理完成。
