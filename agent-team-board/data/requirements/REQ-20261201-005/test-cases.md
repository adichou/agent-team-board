# 测试用例 — REQ-20261201-005 删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例

> TDD 流程：分析阶段只登记本单新行为的红灯用例（当前代码里隐藏模块仍在，断言不成立形成红灯），开发删除后跑绿。

## 用例统计

**总数与映射**：新登记红灯用例 4 例（SC-HIDDEN-API-01/02/03、SC-HIDDEN-CLI-01），分布在 3 个测试文件，与 README 四项行为规格逐项对应：

| 规格编号 | 用例 | 文件 / 方法 | 说明 |
| --- | --- | --- | --- |
| SPEC-01 | SC-HIDDEN-API-01/02/03 | `scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs`（3 个具名 test） | 六域只读接口请求 404（当前 200，红灯） |
| SPEC-02 | SC-HIDDEN-CLI-01 | `scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs` → `test_SC_HIDDEN_CLI_01_工单与讨论子命令及模块文件删除` | oncall/disc 子命令未知命令失败（当前退出码 0，红灯） |
| SPEC-03 | SC-HIDDEN-CLI-01（同例第 3 组断言） | 同上 | 发布包白名单内 19 个模块文件不复存在（当前都在，红灯） |
| SPEC-04 | SC-HIDDEN-DOC-01 | `scripts/tests/config/agent-team-board.test.mjs` → `test_SC_HIDDEN_DOC_01_使用文档不再列已删除模块的运行时目录` | SKILL.md 数据布局树不再含 `discussions/ oncall/`（当前在列，红灯） |

说明：SPEC-02 与 SPEC-03 共用 SC-HIDDEN-CLI-01 一条用例——命令入口与其交付文件同属「atb 交付物删除」一个场景，bin 分区每条用例都须有真实入口驱动，故文件产物断言并入驱动 atb 的同一条用例，映射上两个规格各自引用该用例。

**测试入口与分区**（test-entry 口径）：`scripts/tests/ui/site/…` 属 ui 分区（`uiTest.startup` 真实启动 + 页面进入，直调请求面发请求）；`scripts/tests/bin/commands/…` 属 bin 分区（`i_installedAtbEnv` 经 npm 安装 package.json bin 声明的 `atb` 后以命令名驱动，helper 链 `litenvi-node/lite-child_process.mjs` + `litenvi-node/lite-cmd-node.mjs` + `scripts/tests/lib/installed-atb.mjs`）；`scripts/tests/config/agent-team-board.test.mjs` 为 skillsDir 技能文件 `skills/agent-team-board/SKILL.md` 的约定守护名用例（`litenvi-node/lite-fs.mjs` 真实读取 + node:assert 断言）。项目启用 `atb/no-undeclared-entry-in-test`，以上文件的入口与 helper 链已按分区约束落地并通过 lint。

**既有用例影响（修订 / 删除 / 保留及依据）**

| 用例编号与名称 | 实际文件/方法 | 对应规格或行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-DOC-01/02/03（讨论引用三例） | `scripts/tests/ui/requirements/requirements-document-rules.test.mjs`（已删三例） | 讨论模块删除，右键「💬 讨论」引用入口不复存在 | 复制讨论引用的行号/选区/路径矩阵全部失效 | **删除**。依据 SPEC-01/02：讨论引用属 req-disc.js（讨论模块前端），模块删除后入口消失，无可验证行为 | `node --test scripts/tests/ui/requirements/requirements-document-rules.test.mjs`（余 2 例全绿） |
| SC-REQ-DOC-04/05（演示链接、截图灯箱） | 同上文件 | 无变化（REQ-20261031-004 被保留功能） | 无 | **保留不动**。演示链接改写与截图灯箱由文档页签与附件读取承载，不随讨论模块删除 | 同上 |
| SC-REQ-TABSROW-07（全形态渲染矩阵） | `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` 同名方法 | 「讨论纪要」页签、来源讨论行、讨论面板随模块删除，相关渲染分支不复存在 | 原 HIDDEN_VIEWS 摘除模拟的讨论形态分支与 discReq 播种失效（evaluate 内引用被删代码会抛错） | **修订**。删除讨论模块形态分支与 discReq 播种，保留文档页签激活态、占位、空守卫、词典缺键容错断言；断言未放宽 | `node --test scripts/tests/ui/requirements/drawer-tabs-row.test.mjs`（7 例全绿） |
| SC-DEMO-TAB-05（失败态与重试）尾部 disc 形态 | `scripts/tests/ui/requirements/req-ui-demo-embed-tab.test.mjs` 同名方法 | 同上：disc 页签 paneKey 分支随模块删除 | 尾部 HIDDEN_VIEWS 操控与 disc 页签激活断言失效 | **修订**。删除 disc 形态段，保留失败原因双形态与重试恢复断言；断言未放宽 | `node --test scripts/tests/ui/requirements/req-ui-demo-embed-tab.test.mjs`（8 例全绿） |
| SC-CMD-01（命令目录搜索与清除） | `scripts/tests/ui/commands/commands.test.mjs` 同名方法 | 隐藏工作流排除清单随模块删除不再需要 | 「excluded 含 oncall/disc/growth」断言失效（SPEC-02：命令目录不再保留隐藏工作流排除条目） | **修订**。删除该断言行，其余目录/搜索/零执行断言不变；断言未放宽 | `node --test scripts/tests/ui/commands/commands.test.mjs`（14 例全绿） |
| SC-REQ-TAB-05（页签序列与文案规则） | `scripts/tests/ui/requirements/requirements-tab-restore.test.mjs` 同名方法 | disc 页签从「暂态隐藏」变为「随模块删除不复存在」，可见行为相同 | 无（disc 页签不渲染的断言在删除后仍然成立） | **保留**，仅更新注释表述；断言一字未动 | `node --test scripts/tests/ui/requirements/requirements-tab-restore.test.mjs`（5 例全绿） |
| SC-PROJECT-05、site-layout 顶栏断言 | `scripts/tests/ui/project/project.test.mjs`、`scripts/tests/ui/site/site-layout.test.mjs` | 无变化（旧深链回落与页签集合在删除后不变，SPEC-01 行为与现状一致） | 无 | **保留不动**。它们是本单「界面回落」规格的既有护栏，分析阶段不登记（护栏用例不登记） | 随全量回归执行 |
| build-beta-boundary 等构建/内测用例 | `scripts/tests/ui/build/*` | 无变化（构建模块与内测流程不在删除范围） | 无 | **保留不动** | 随全量回归执行 |

**当前红绿状态**：新登记 4 例全部红灯（含真实断言失败）；被修订的 5 个既有文件全绿；lint 全部触及文件 0 错误 0 警告。开发删除实现后新登记用例转绿。

**运行命令**

```bash
node --test scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs
node --test scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs
node --test scripts/tests/config/agent-team-board.test.mjs
npm run lint
```

## 具体用例

### SPEC-01 四个隐藏模块的服务端接口全部删除，请求按未知接口返回 404：`/api/release/*`、`/api/product-release/*`、`/api/oncall/*`、`/api/discussion/*`、`/api/marketing/*`（含增长数据接口）。会推送远端的接口（`/api/release/run/start`、`/api/product-release/run/:id/start`）一并删除，不再有触达远端的入口。

三个用例从真实看板服务的直调请求面（GET 只读端点，不触达会推送远端或写数据的接口）断言六域接口按未知接口 404；当前这些接口仍存在并返回 200，断言不成立形成红灯：

- SC-HIDDEN-API-01 发布模块接口删除返回404（`/api/release/state`、`/api/release/targets`、`/api/product-release/state`）
- SC-HIDDEN-API-02 讨论与工单接口删除返回404（`/api/oncall/board`、`/api/oncall/tickets`、`/api/discussion/board`）
- SC-HIDDEN-API-03 营销与增长接口删除返回404（`/api/marketing/state`、`/api/marketing/board`、`/api/marketing/growth`）

```code-ref-js
{"path":"scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs","method":"test_SC_HIDDEN_API_01_发布模块接口删除返回404"}
```

```code-ref-js
{"path":"scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs","method":"test_SC_HIDDEN_API_02_讨论与工单接口删除返回404"}
```

```code-ref-js
{"path":"scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs","method":"test_SC_HIDDEN_API_03_营销与增长接口删除返回404"}
```

### SPEC-02 只为这四个模块服务的命令行子命令删除：`atb oncall`（工单）与 `atb disc`（讨论）按未知命令报错；命令目录不再需要为隐藏工作流保留排除条目。

从命令行真实入口驱动：经 npm 安装 package.json bin 声明的 `atb` 命令后，在已初始化的最小看板项目分别执行 `atb oncall list` 与 `atb disc list`，断言退出码 1 且错误输出提示未知命令；当前两个子命令正常列出空数据（退出码 0），断言不成立形成红灯。命令目录侧的隐藏工作流排除条目断言已随 SC-CMD-01 修订移除（见用例统计的影响表）。

```code-ref-js
{"path":"scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs","method":"test_SC_HIDDEN_CLI_01_工单与讨论子命令及模块文件删除"}
```

### SPEC-03 发布包白名单目录内不再有只为这四个模块服务的文件：前端脚本（`scripts/web/` 的 oncall.js、marketing.js、release.js、req-disc.js、wunderbaum 库）、前端动作（`scripts/web/actions/` 的 files.mjs、marketing.mjs、release.mjs、discussion.mjs、reqDiscussion.mjs）、数据与发布模块（`scripts/lib/` 的 oncall-store.mjs、marketing-store.mjs、release-store.mjs、release-git.mjs、product-release-git.mjs、product-release-pipeline.mjs、product-release-store.mjs、growth-store.mjs）。

与 SPEC-02 共用 SC-HIDDEN-CLI-01 一条用例：bin 分区每条用例都须有真实入口驱动，发布包产物核对（`package.json` files 白名单整目录收进 `scripts/lib`、`scripts/web`，白名单目录内文件不复存在即产物不再携带）并入驱动 atb 的同一条用例的第三组断言；当前 19 个模块文件都在仓库里，断言不成立形成红灯。`release-apple.mjs` 的 App Store Connect 工具函数按规格迁给内测流程继续使用，不在删除清单。

```code-ref-js
{"path":"scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs","method":"test_SC_HIDDEN_CLI_01_工单与讨论子命令及模块文件删除"}
```

### SPEC-04 现行使用文档不再描述这四个模块的用法与布局：`skills/agent-team-board/SKILL.md` 的数据布局树不再列 `discussions/ oncall/` 运行时目录。

按技能目录约定守护名（`agent-team-board.test.mjs`）真实读取 SKILL.md，断言文档不再包含 `discussions/` 与 `oncall/` 运行时目录；当前数据布局树仍在列，断言不成立形成红灯。历史发布记录与旧条目 README 的来源讨论记录按 2026-12-02 作答保留，不在断言范围。

```code-ref-js
{"path":"scripts/tests/config/agent-team-board.test.mjs","method":"test_SC_HIDDEN_DOC_01_使用文档不再列已删除模块的运行时目录"}
```
