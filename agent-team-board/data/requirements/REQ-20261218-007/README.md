# REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标

- 状态：accepted（完善中，批量完善轮）
- 创建：2026-12-17T17:26:27.812Z

> **REQ-20261218-011 修订注记（2026-12-18，分析轮按静态路由口径修订）**：上游 REQ-20261218-011 已合入主分支 fix-timer——栈目录改为静态路由（`lang-router.mjs` 静态导入各栈文件并按语言 switch 分发，函数 `i_stackOf` / `i_getLanguages` / `i_getLanguage`），契约文件导出统一 i_ 前缀、栈对象上的方法名保持裸名，动态加载器 `load-stack-support.mjs` 与登记表 `registry.mjs` 已删除，package.json 无 exports 段；启动门禁在命令入口按路由表静态核对必选方法。本条目原规格写于旧的动态加载口径，已按静态路由口径修订：release-info 以「栈目录加文件 + 路由加一行静态导入 + 对应语言 case 内加一组」方式接入，发布链路经路由栈对象（裸名方法）消费，用例不经栈模块直接导入断言。下方 SPEC-01 / SPEC-02 / SPEC-04 / SPEC-05 已修订，SPEC-03 / SPEC-06 语义不变。

## 背景

发布流程（含发布检查与十三步动作清单）里，有几处和项目用什么包管理、往哪里发布有关：版本号写回（按现行口径由发布检查完成，REQ-20261215-004 SPEC-23——动作清单第①步只核对）、检查依赖是否已发布、版本查重、本地打包、上传。这些步骤现在全部按“`package.json` + npm”写死。

结果是 TypeScript 项目能完整发布，SwiftPM 和纯 Java 项目在发布第一步就因找不到 `package.json` 而失败。

## 痛点

1. 版本号写入位置、打包命令、上架目标没有按栈声明的来源。
2. 没有对应发布通道的栈不是“明确不支持”，而是中途报错或静默跳过，人工无法判断发布是否真的完成。

## 规格

### 正常流程

- **SPEC-01 文件与方法（静态路由口径）**：`scripts/lib/stack-support/js/release-info.mjs` 与 `scripts/lib/stack-support/ts/release-info.mjs`（Swift 目录本单不提供，见 SPEC-04）的契约导出统一 i_ 前缀（`i_version` / `i_pack` / `i_target`，REQ-20261218-011 SPEC-02 口径），由 `lang-router.mjs` 静态导入并装配进对应语言栈对象的 `release-info` 组，方法名保持裸名。接入方式与栈目录既有口径一致：栈目录加文件 + 路由为该语言加一行静态导入 + `i_stackOf` 对应语言 case 内加一组；不得出现运行时目录扫描、动态 `require` / `import()` 或语言登记表。本单同时在命令入口启动门禁登记 `release-info` 的必选方法表（`scripts/atb.mjs` `f_REQUIRED_STACK_METHODS` 加 `release-info` → `pack` / `target`，`version` 为 `1` 由门禁统一核对，REQ-20261218-002 SPEC-05 / REQ-20261218-011 SPEC-04 机制）——发布链路成为路由栈对象的生产消费方后，该栈文件类型纳入逐语言静态核对：
  - `version`：接口版本，为 `1`（与栈骨架 REQ-20261218-002 的接口版本口径一致）。
  - `pack()`：返回打包命令模板 `{ command, args }`（JS / TS 为 `{ command: 'npm', args: ['pack'] }`）。
  - `target()`：返回上架目标名（JS / TS 为 `npm`）。`target()` 只用于选择上传通道，不决定是否上传（分析轮人工作答 q2）。
- **SPEC-02 发布流程改用栈目录**：十三步里与栈相关的环节改从栈目录取能力——生产代码经 `lang-router.mjs` 静态路由返回的栈对象（`i_stackOf`，方法为裸名）消费，不再按「`package.json` + npm」写死：

  | 发布环节 | 改为 |
  | --- | --- |
  | 版本写回（发布检查环节完成，动作清单第①步只核对） | `package-info.setVersion`（上游 REQ-20261218-003 开发中，已实现待合回） |
  | ② 依赖是否已发布 | `package-info.getDependencies` 的依赖清单（上游 REQ-20261218-003，同上） |
  | ③ 版本查重 | `package-info.getVersion`、`getName`（上游 REQ-20261218-003，同上） |
  | ⑤⑧ dev 与 main 全量测试 | `lintest-info.lintestAll`（REQ-20261218-005 已合入） |
  | ⑥⑨ 本地打包 | `release-info.pack` |
  | ⑬ 上传 | 先按 `release-info.target` 选择上传通道；是否上传仍按现有清单配置判定——`package.json` 未配置 `publishConfig.registry` 时照旧跳过并显示“按本地版本包完成，不上传”，文案不变（分析轮人工作答 q2） |

  其余步骤与栈无关，不变。接线后 JS / TS 项目对外行为与现状一致（SPEC-03），版本计划置为已发布、条目自动完成等落账逻辑不改。
- **SPEC-03 JS / TS 行为不变**：十三步的顺序、成功与失败的判定与现状一致。

### 异常流程

- **SPEC-04 栈未提供 release-info**：点「发布」启动动作清单时，发布链路先经语言路由取命中栈（`i_getLanguages`，主栈优先序 `swift` → `ts` → `js` 与 REQ-20261218-002 一致），逐个命中栈经 `i_stackOf` 静态路由取栈对象的 `release-info` 组（无运行时动态加载；主栈没有 `release-info` 时回退下一个命中栈，混合项目如 SwiftPM + npm 照旧按 npm 通道发布，既有行为不变）。全部命中栈都没有 `release-info` 时（如纯 SwiftPM 项目），动作清单**一步都不执行**、运行直接失败并明确报“当前技术栈未配置发布，无法发布”——在流程开始前停下（动作清单重置后、第①步执行前），不在中途某一步失败；第⑫步不落账、版本计划不置为已发布、条目不自动完成（分析轮人工作答 q1）。
- **SPEC-05 上架目标没有对应上传通道**：`target()`（经路由栈对象取得）返回 ATB 尚未实现上传通道的目标时，与 SPEC-04 同一时机（流程开始前、动作清单执行前）拦下，明确提示“该上架目标暂不支持上传”；第⑫步不落账、版本计划不置为已发布（分析轮人工作答 q1——避免「版本已发布、条目已完成，而上传永远不会成功」的假完成）。原第⑬步文案保留，出现时机提前到流程开始前。内置 js / ts 栈的 `target()` 恒为 `npm`（已实现通道），本规格面向未来新增栈的契约。
- **SPEC-06 版本写回失败**：发布检查的版本写回（`package-info.setVersion`）失败即停，不得继续后续发布动作；动作清单第①步核对失败也即停、后续步骤不执行（现状口径，REQ-20261215-004 SPEC-23 不变）。

### 场景登记

- 场景 SCEN-01 纯 SwiftPM 项目点「发布」被拦在流程开始前：十三步不执行、版本计划不置为已发布（对应：SPEC-04 SC-2；第⑫步不落账断言同时覆盖 SPEC-05 的落账口径）。
- 场景 SCEN-02 `target()` 返回未支持目标时流程开始前被拦——内置 js / ts 栈不可达，处置与承接见 test-cases.md「未覆盖范围」UC-01。
- 场景 SCEN-03 版本写回失败即停为既有行为口径，处置见 test-cases.md「未覆盖范围」UC-02。
- 场景 SCEN-04 release-info 契约与 SPEC-02 / SPEC-03 行为等价接线由既有发布回归用例守护，处置见 test-cases.md「未覆盖范围」UC-03（契约直接断言入口随静态路由取消，前轮 SC-1 作废依据见 test-cases.md 处置表）。

### 界面设计

#### 界面展示

本单不新增控件。发布页新增两类拦阻提示的展示：启动失败后错误条与运行记录显示“当前技术栈未配置发布，无法发布”或“该上架目标暂不支持上传”，十三步清单保持全部未执行（pending）；运行记录错误信息为服务端落盘原文，界面包装词条（如失败标题）如涉及则在 `scripts/web/i18n.js` 中英文同步。可交互演示见 [ui-demo.html](./ui-demo.html)（切换「正常发布 / 未配置发布 / 暂不支持上传」三种状态）。

## 验收标准

- [ ] `release-info` 经静态路由接入：js / ts 栈对象各含 `release-info` 组（裸名 `version` / `pack` / `target`），路由为该语言各加一行静态导入、`i_stackOf` 对应 case 各加一组，无动态加载；启动门禁必选方法表登记 `release-info` → `pack` / `target`（评审核对实现与 design；`npm run lint` 0 错 0 警）（SPEC-01）
- [ ] JS / TS 项目：发布十三步结果与实现前一致，含未配置 `publishConfig.registry` 时第⑬步照旧跳过且文案不变（回归，SPEC-02 / SPEC-03）
- [ ] 没有 `release-info` 的栈（纯 SwiftPM 项目）：点「发布」动作清单一步不执行、运行失败并提示“当前技术栈未配置发布，无法发布”，版本计划不置为已发布（SPEC-04）
- [ ] 混合项目（SwiftPM + npm）照旧按 npm 通道发布（SPEC-04 回退规则回归）
- [ ] `target()` 返回未支持目标：流程开始前被拦、提示“该上架目标暂不支持上传”、版本计划不置为已发布（SPEC-05）
- [ ] `setVersion` 失败时发布检查即停、后续动作不执行（SPEC-06）

## 边界与分工

- 上游依赖实际状态（2026-12-18 核对）：[REQ-20261218-002](../REQ-20261218-002/README.md)（栈目录骨架与静态路由）、[REQ-20261218-005](../REQ-20261218-005/README.md)（lintest-info）、REQ-20261218-011（静态路由改造）**已合入**主分支 fix-timer，`i_stackOf` / `i_getLanguages` 与启动门禁静态核对已就绪；[REQ-20261218-003](../REQ-20261218-003/README.md)（package-info）**开发中、已实现待合回**——SPEC-02 表中 ②③ 步与版本写回的 package-info 接线以 003 合回 dev 为前提，003 未合回时本单开发先落地 release-info 契约与开始前拦阻（SPEC-01 / SPEC-04 / SPEC-05），package-info 相关接线待其合回后完成。
- 本单是栈目录的「使用方接入条目」：发布链路经路由栈对象消费 `release-info`（REQ-20261218-011 SPEC-08 / 未覆盖范围 UC-01 的承接位置），用例经发布页真实接口断言，不直接导入栈目录模块。
- **Swift 的 `release-info.mjs` 本单不写**：Swift 的打包与上架暂不支持，纯 SwiftPM 项目按 SPEC-04 明确提示；混合项目的发布走 npm 回退（见 SPEC-04）。
- 发布页现有的 App Store 上架目标配置语义不变（随对应 Apple 项目验证、按本地版本包口径完成），本单不改该分支。
- 不涉及构建命令：ATB 不关心构建，由项目自己定义（已确认）。
- Agent 不替人点击发布，不执行远端推送与上传，这一点不变。
