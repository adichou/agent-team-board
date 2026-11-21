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


本单共 **80** 个具名测试用例，位于 `scripts/tests/lint/` 与 `scripts/tests/setting/`，分布如下：

| 测试文件 | 用例 | 数量 |
| -------- | ---- | ---- |
| [roles-req-20261031-001.test.mjs](../../../../scripts/tests/lint/roles-req-20261031-001.test.mjs) | SC-LINT-IMPORT-001、SC-LINT-PLUGIN-001、SC-LINT-ROLE-001～019、021～057、059 | 59 |
| [plugin-integration-req-20261031-001.test.mjs](../../../../scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs) | SC-LINT-IMPORT-001、SC-LINT-PLUGIN-001～004 | 5 |
| [litenvi-req-20261031-001.test.mjs](../../../../scripts/tests/setting/litenvi-req-20261031-001.test.mjs) | SC-LITENVI-01～08 | 8 |
| [litenvi-test-scope-req-20261031-001.test.mjs](../../../../scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs) | SC-LITENVI-SCOPE-01～06 | 6 |
| [litenvi-bug-doc-req-20261031-001.test.mjs](../../../../scripts/tests/setting/litenvi-bug-doc-req-20261031-001.test.mjs) | SC-LITENVI-BUGDOC-01～02 | 2 |
| **合计** | | **80** |

实现状态：全部 80 个用例均为真实行为用例。litenvi 设置、范围与 Bug 文档文件合计 16 个、plugin-integration 文件全部 5 个、roles 文件 59 个（含 1 个测试夹具用例 `testFixtureValue`，为 SC-LINT-ROLE-045 提供合规对照，不计入业务用例）全部经真实检查入口驱动并断言实际诊断；2026-11-10 规则实施轮后 60 例 57 通过；同日用户评审夹具修订（SC-LINT-ROLE-026/031）后 59 例全绿（SC-LINT-ROLE-020 经同日人工决策删除：生产侧吞错规则 atb/error-hygiene 在 ATB 项目保持不启用，见「本轮红灯口径」与修订记录），不再使用任何 `assert.ok(false)` 占位断言。旧 `lint-req-20261031-001.test.mjs` 已删除，其历史引用不再保留，场景由 ROLE 系列用例承接；场景归属与测试策略详见 [test-strategy-review.md](./test-strategy-review.md) 与 [design.md](./design.md)。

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
| 受检范围与角色归因 | 4 |
| 访问级别与接口边界 | 18 |
| 依赖来源与版本政策 | 11 |
| 用例结构与执行可靠性 | 17 |
| 规则消费、入口一致性与验收证据 | 14 |
| 项目级 litenvi 设置与技术栈 | 8 |
| AI 分析流程、界面设计与规格到用例 | 3 |
| AI 开发范围、验证完整性与技能路由 | 3 |
| **合计** | **78** |

分组以业务规格为依据，测试文件清单仅用于定位。跨维度用例只放一个主分组；技能路由同时关联分析与开发，统计不重复。以下各组先列正常流程及正常/异常对照，再列仅针对异常恢复的场景；17 个真实红灯用例在对应能力实现前保持失败，不代表已实现覆盖。

本轮 Bug 文档格式调整新增 2 个真实入口用例：说明按问题现象、复现步骤、预期行为组织，按预期行为分组用例；验证完整文档不误报旧标题缺失、信息不足仍提示、嵌套界面演示门槛不被绕过，以及实际分析提示词的两类分组说明。既有三段式 Bug 兼容用例保留，表示旧文档仍可读取，不再作为新 Bug 的编写模板。新增用例先跑红，结果记录在测试报告。

## 具体用例

### 受检范围与角色归因

#### 正常流程及正常/异常对照

##### SC-LINT-ROLE-001 受管代码和依赖清单进入检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleManagedJavaScriptAndManifestAreChecked"
}
```

##### SC-LINT-ROLE-002 排除路径不被递归审计

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleExcludedPathsAreNotRecursivelyAudited"
}
```

##### SC-LINT-ROLE-003 角色由路径确定而非文件名

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRolePathsDetermineCallerPermissions"
}
```

##### SC-LINT-ROLE-004 新增未知文件与跨角色移动不能漏检

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleNewAndMovedFilesAreReclassified"
}
```

### 访问级别与接口边界

#### 正常流程及正常/异常对照

##### SC-LINT-ROLE-005 模块体系与 Node 和浏览器环境匹配

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleRuntimeModuleModesAreRespected"
}
```

##### SC-LINT-ROLE-059 非导出方法一律 f_ 前缀且导出面不做级别检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleNonExportedMethodsRequireFilePrivatePrefix"
}
```

##### SC-LINT-ROLE-006 未导出实现须明确文件私有

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRolePrivateDefinitionsRequireFileScopePrefix"
}
```

##### SC-LINT-ROLE-007 文件私有实现不得经不同导出形式泄漏

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRolePrivateExportsAreRejectedInEveryForm"
}
```

##### SC-LINT-ROLE-008 权限分类注释与实际级别一致

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAccessCommentsMatchDeclaredPermissions"
}
```

##### SC-LINT-ROLE-009 允许提供测试接口但禁止公开别名

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleTestApiDefinitionsDoNotPermitPublicAliases"
}
```

##### SC-LINT-ROLE-010 普通数据和协议成员不被前缀误伤

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleUnrelatedNamesAndProtocolMembersAreAccepted"
}
```

##### SC-LINT-ROLE-011 各模块加载形式执行同一权限

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleLoadersPreserveSourcePermissions"
}
```

##### SC-LINT-ROLE-012 别名解构及返回句柄不能放宽权限

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAliasesAndReturnedHandlesPreservePermissions"
}
```

##### SC-LINT-ROLE-013 真实路径与软链决定包归属

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleRealPathsDeterminePackageBoundaries"
}
```

##### SC-LINT-ROLE-014 登记动态入口中的静态脚本同样受检

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleRegisteredExecutionPayloadsAreChecked"
}
```

##### SC-LINT-ROLE-021 生产调用只能在定义文件内使用私有实现

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionFileScopeIsEnforced"
}
```

##### SC-LINT-ROLE-022 生产代码同包内部与跨包公开访问有区分

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionPackageScopeIsEnforced"
}
```

##### SC-LINT-ROLE-023 生产代码不得引用或调用测试专用接口

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionCannotConsumeTestInterfaces"
}
```

##### SC-LINT-ROLE-024 生产代码不能经测试 helper 取得测试能力

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionCannotTransitTestHelpers"
}
```

##### SC-LINT-ROLE-025 生产代码不能依赖仅开发依赖

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionCannotUseDevelopmentOnlyDependencies"
}
```

##### SC-LINT-ROLE-026 生产文件不获得测试全局变量

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleProductionGlobalsFollowActualRuntime"
}
```

##### SC-LINT-ROLE-027 工具代码访问权限与生产一致

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleToolsUseProductionAccessPermissions"
}
```

### 依赖来源与版本政策

#### 正常流程及正常/异常对照

##### SC-LINT-ROLE-015 所有代码角色禁止通配符导入

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleNamespaceImportsAreRejected"
}
```

##### SC-LINT-ROLE-016 各角色的未声明依赖均报错

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleUndeclaredDependenciesAreRejected"
}
```

##### SC-LINT-ROLE-017 依赖循环与已明确分层方向可检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleDependencyCyclesAndKnownLayersAreChecked"
}
```

##### SC-LINT-ROLE-018 未使用绑定与无效语句被检出

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleUnusedCodeCannotBeHiddenByRenaming"
}
```

##### SC-LINT-ROLE-019 必要初始化与副作用不能误删

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleNecessarySideEffectsArePreserved"
}
```

##### SC-LINT-ROLE-045 依赖清单使用独立 JSON 检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleManifestUsesIndependentJsonValidation"
}
```

##### SC-LINT-ROLE-046 四类直接依赖精确版本政策一致

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleRegistryDependenciesRequireExactVersions"
}
```

##### SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleManifestDuplicatePoliciesKeepLegalPeerDevelopmentPairs"
}
```

##### SC-LINT-ROLE-048 本地依赖按包名和真实目标放行

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleApprovedLocalDependencyUsesRealTarget"
}
```

##### SC-LINT-ROLE-049 声明合法不能替代导入依赖分组检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleManifestAndImportsAreCheckedTogether"
}
```

##### SC-LINT-ROLE-050 待确认来源政策不被虚构为已实施

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleUndecidedGitAndUrlPoliciesStayExplicit"
}
```

### 用例结构与执行可靠性

#### 正常流程及正常/异常对照

##### SC-LINT-ROLE-028 工具允许已声明开发依赖

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleToolsCanUseDeclaredDevelopmentDependencies"
}
```

##### SC-LINT-ROLE-029 检查器源码自身也执行共同检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleToolsAreNotExemptFromCommonChecks"
}
```

##### SC-LINT-ROLE-030 工具中的规则描述不是测试用例

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleToolDefinitionsAreNotMistakenForTestRegistrations"
}
```

##### SC-LINT-ROLE-031 用例装配与辅助文件具有相同接口权限

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAllTestFilesSharePublicAndTestOnlyPermissions"
}
```

##### SC-LINT-ROLE-032 测试能力例外按文件和能力登记

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleCapabilitiesRemainFileSpecific"
}
```

##### SC-LINT-ROLE-033 装配必须实际连接公开入口

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAssemblyRequiresARealPublicEntryChain"
}
```

##### SC-LINT-ROLE-034 测试不得越过环境门面边界

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleTestsCannotBypassEnvironmentFacades"
}
```

##### SC-LINT-ROLE-035 真实用例必须具名且有自己的注释

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleRealCasesNeedNamesAndOwnComments"
}
```

##### SC-LINT-ROLE-036 每条断言提供非空诊断说明

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAssertionsNeedExplicitFailureMessages"
}
```

##### SC-LINT-ROLE-037 断言直接写在当前用例预期组内

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAssertionsRemainInsideCurrentCases"
}
```

##### SC-LINT-ROLE-038 操作观测和恒真断言不能冒充验证

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleObservationsDoNotReplaceAssertions"
}
```

##### SC-LINT-ROLE-039 固定睡眠与合法条件等待有区分

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleTestsWaitForObservableCompletion"
}
```

##### SC-LINT-ROLE-040 异步操作断言与子测试不能丢弃

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleAsyncOperationsAndAssertionsAreObserved"
}
```

##### SC-LINT-ROLE-041 异常断言和完成机制不能混用

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleExceptionAssertionsAndCompletionModesAreValid"
}
```

##### SC-LINT-ROLE-042 页面操作不能强制越过交互条件

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRolePageActionsRespectRealInteractionConditions"
}
```

##### SC-LINT-ROLE-043 执行缩减标记不得换取通过

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleOnlySkipAndTodoCannotReduceExecution"
}
```

##### SC-LINT-ROLE-044 故障闸门及临时资源有清理归属

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleResourcesHaveExplicitCleanupOwnership"
}
```

### 规则消费、入口一致性与验收证据

#### 正常流程及正常/异常对照

##### SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRestrictedImportsRejectOriginalNamesAndAliases"
}
```

##### SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testPlaywrightPluginUsesRealProjectConfiguration"
}
```

##### SC-LINT-ROLE-051 检查入口复用同一配置和角色定义

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleLintPretestEditorAndCiShareConfiguration"
}
```

##### SC-LINT-ROLE-052 角色与检查矩阵具有合法违规对照

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleEveryApplicableCheckHasPositiveAndNegativeInputs"
}
```

##### SC-LINT-ROLE-053 诊断可直接定位权限和依赖问题

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleDiagnosticsExposeLocationRoleAndSource"
}
```

##### SC-LINT-ROLE-054 窄例外不能掩盖同文件其他违规

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleNarrowExceptionsCannotHideOtherViolations"
}
```

##### SC-LINT-ROLE-055 消费 ESLint 模拟命令时真实执行规则

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleEslintCommandRunsActualRulesAgainstMemoryFiles"
}
```

##### SC-LINT-ROLE-056 ESLint 命令不静默越过内存边界

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleEslintCommandRespectsMemoryFilesystemBoundary"
}
```

##### SC-LINT-ROLE-057 静态结论不冒充语义及运行时验收

```code-ref-js
{
  "path": "scripts/tests/lint/roles-req-20261031-001.test.mjs",
  "method": "testRoleStaticResultsDoNotReplaceRuntimeAndReviewEvidence"
}
```

##### SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入

```code-ref-js
{
  "path": "scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs",
  "method": "testRestrictedImportsRejectOriginalNamesAndAliases"
}
```

##### SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查

```code-ref-js
{
  "path": "scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs",
  "method": "testPlaywrightPluginUsesRealProjectConfiguration"
}
```

##### SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线

```code-ref-js
{
  "path": "scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs",
  "method": "testManifestFieldsUseRealProjectConfiguration"
}
```

##### SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行

```code-ref-js
{
  "path": "scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs",
  "method": "testManifestVersionsAndTagsUseActualRules"
}
```

##### SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策

```code-ref-js
{
  "path": "scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs",
  "method": "testManifestDuplicatesKeepPeerDevelopmentPairs"
}
```

### 项目级 litenvi 设置与技术栈

#### 正常流程及正常/异常对照

##### SC-LITENVI-01 默认关闭、保存回显与双语

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviSettingsRoundtrip"
}
```

##### SC-LITENVI-02 Node 分析与开发提示词贯通

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testNodeLitenviWorkflow"
}
```

##### SC-LITENVI-03 Swift 与不支持技术栈

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviStackSelection"
}
```

##### SC-LITENVI-04 关闭时原提示词保持一致

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviDisabledCompatibility"
}
```

##### SC-LITENVI-06 任务策略快照不受后续开关影响

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviTaskPolicySnapshot"
}
```

##### SC-LITENVI-07 混合技术栈分别引入对应依赖

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviMixedStacks"
}
```

##### SC-LITENVI-08 litenvi 下拉样式跟随站点主题

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviSelectThemed"
}
```

#### 异常流程

##### SC-LITENVI-05 保存失败重试与项目隔离

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-req-20261031-001.test.mjs",
  "method": "testLitenviSaveFailureAndIsolation"
}
```

### AI 分析流程、界面设计与规格到用例

#### 正常流程及正常/异常对照

##### SC-LITENVI-SCOPE-02 分析说明规格影响并直接修改用例

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testAnalysisRevisesAffectedCases"
}
```

##### SC-LITENVI-SCOPE-05 分析三段式及规格到用例的顺序

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testStructuredAnalysisInstructions"
}
```

##### SC-LITENVI-SCOPE-06 三段式正文与界面演示检查兼容

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testStructuredAnalysisDocumentCompatibility"
}
```

### AI 开发范围、验证完整性与技能路由

#### 正常流程及正常/异常对照

##### SC-LITENVI-SCOPE-01 开启后明确无需运行全量用例

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testLitenviExplicitTestScope"
}
```

##### SC-LITENVI-SCOPE-03 开发不得删改用例或修改lint规则换取通过

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testDevelopmentPreservesCasesAndLint"
}
```

##### SC-LITENVI-SCOPE-04 按阶段接入可读取的技能入口

```code-ref-js
{
  "path": "scripts/tests/setting/litenvi-test-scope-req-20261031-001.test.mjs",
  "method": "testLitenviPhaseSkillEntrypoints"
}
```


### Bug 说明格式与预期行为分组

#### 正常流程

##### SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛

```code-ref-js
{"path":"scripts/tests/setting/litenvi-bug-doc-req-20261031-001.test.mjs","method":"testBugDocumentSectionsAndUiGate"}
```

##### SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为

```code-ref-js
{"path":"scripts/tests/setting/litenvi-bug-doc-req-20261031-001.test.mjs","method":"testBugAnalysisInstructions"}
```


### JS 规则设置与技能同步（2026-11-18，2026-11-21 已取消）

用户取消该功能，本节 SC-JS-RULE-01～08 撤出当前验收范围。ATB 后续提交已删除设置面板、读写接口及对应八例；本轮删除插件的规则选择专用两例，并在 config.test.mjs 补充两例回归：旧 runtime 设置（含关闭选择、损坏 JSON）不影响固定规则及真实 lint 诊断；testRules 入参明确拒绝。保留原有规则重命名、规则行为测试、设置布局四例和通用项目 lint 指引用例，不以调整规则或断言规避失败。

正常流程：SC-JS-RULE-01 展示全部实际规则、必选不能关闭、可选保存刷新、真实 lint 随选择变化；SC-JS-RULE-02 选中规则进入项目阶段技能与 Agent CLI，变更后旧任务快照保留；SC-JS-RULE-03 两项目设置隔离且非法输入不落盘。

异常流程：SC-JS-RULE-04 保存故障保留草稿且重试成功；SC-JS-RULE-05 纯 Swift 不生成 JS 文件；SC-JS-RULE-06 人工技能冲突不覆盖且恢复后可重新同步。具体断言位于新增测试文件同名用例。

SC-JS-RULE-07 使用两个响应闸门验证项目切换期间旧保存不能覆盖新项目草稿或提前解除忙态；SC-JS-RULE-08 注入第二份技能写入故障，验证回滚、重试与重复保存幂等。测试06只验证人工冲突原文保护，人工处理步骤不作为已自动验证。
