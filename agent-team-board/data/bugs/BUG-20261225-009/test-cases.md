# 测试用例 — BUG-20261225-009 检视归类先走 catalog 配置默认行，看板数据目录文件漏进配置变更

## 用例统计

- **本单登记红灯用例数：1 条**——`scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs` 的 SC-01（testBoardDataOtherItemsStayOutOfConfig），对应 EXPECT-02（其他条目目录的看板数据同口径排除，本单新行为），当前实测红灯（ERR_ASSERTION，泄漏事实与预期一致）。
- 既有回归用例（不属本单登记、修复验收以其转绿为准）：`config-classify-req-20261213-005.test.mjs` 的 SC-04（testBoardDataAndUncommittedExcluded，REQ-20261213-005 登记用例）承载 EXPECT-01（当前条目目录内看板数据退出检视归类），当前红灯。
- 护栏（不登记、不写进条目用例，见未覆盖范围 UC-01）：`project-dirs-review-req-20261221-004.test.mjs` 3 例、`code-changes-config-scope-bug-20261217-024.test.mjs` 2 例、`dev-changes-protected-req-20261221-011.test.mjs`、`item-report.test.mjs`、`product-docs-req-20261215-005.test.mjs` 等承载 EXPECT-03 的不回退约束。
- 分区与入口：新用例放 `scripts/tests/ui/`（真实页面分区）——经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）装配 `atb serve` 启动并导航到 `http://127.0.0.1:{port}/`（端口取自装配结果），Git 与业务数据全落内存世界；helper 调用链 `i_openReqBoard → i_lane/i_openItem`，与同目录既有检视用例同构。
- 红绿结果（2026-12-25，本单工作区 `atb/BUG-20261225-009` 基线 54b53a7d5，Node v22.12.0，修复前基线）：
  - `config-classify-req-20261213-005.test.mjs`：4 例中恰 SC-04 一例红（红点在逐笔清单 deepEqual，actual 多出当前条目附件 JSON），与全量失败日志（fulltest-2026-12-25T05-06-00-919Z.log 行 7296）一致；
  - `config-classify-board-data-bug-20261225-009.test.mjs`：1 例红（同位置，actual 多出另一需求附件 JSON 与另一 BUG 附件 YAML）——红灯有效，非加载或等待错误；
  - 护栏基线：`project-dirs-review-req-20261221-004.test.mjs` 3/3 绿（修复须保持）；
  - lint：新用例文件 `npx eslint <文件> --max-warnings 0` 退出码 0（0 错 0 警）。
- 执行命令（仓库根执行）：
  - 本单红灯用例：`node --test scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs`
  - 既有回归用例：`node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`
  - 护栏回归：`node --test scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs`
  - 静态检查：`npm run lint`

### 用例影响及变更说明（按被改动入口全量反查留档）

被改动入口：检视归类管线（case-dev-changes.mjs 聚合 / 逐笔分类顺序）与项目目录 catalog 匹配（project-dirs-store.mjs i_matchProjectDir / config 默认谓词）。反查方式：全仓检索把 `agent-team-board/` 路径写进检视关联提交或断言检视分类的测试文件，逐个核对：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-04 看板数据目录与未提交文件不进配置变更（testBoardDataAndUncommittedExcluded） | scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs | EXPECT-01：断言口径不变（REQ-20261213-005 SPEC-03 既有边界） | 无需修订；当前红灯是产品回归的症状，不应用例迁就实现 | **保留不改**：修复验收以该例恢复通过为准（登记在 REQ-20261213-005 名下，本单不重复登记） | `node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` |
| SC-01 看板数据目录其他条目文件不进检视配置归类（testBoardDataOtherItemsStayOutOfConfig） | scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs | EXPECT-02（本单新行为：旁支泄漏面收窄） | 新增用例：一笔提交同投合法项目配置与三条看板数据路径，断言逐笔 / 汇总 / 其余分类 / 落盘小节 / 摘要计数五处口径 | **新增**（分析轮登记红灯） | `node --test scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs` |
| SC-12 检视五检查项按条目映射且未命中走现有规则（testReviewFiveCategoryMapping）等 3 例 | scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs | 无（EXPECT-03 护栏） | 当前条目 README 归 docs、手动登记条目（cfg/extra.ini 等）归类——修复不得改变 | **保留不改**：修复前基线 3/3 绿，修复后须保持 | 同上护栏回归命令 |
| SC-01 / SC-02 共享扩展名与排除模式（testSharedConfigExtensionsClassifiedAsConfig 等） | scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs | 无（EXPECT-03 护栏） | 非看板路径的共享扩展名归类与密钥排除口径——修复不得改变 | **保留不改** | 同上护栏回归命令 |
| item-report / product-docs-req-20261215-005 / dev-changes-protected / dev-changes-test-dirs 各例 | 对应文件 | 无 | item-report 与 product-docs 提交当前条目 README（docs 通道须保留）；dev-changes-test-dirs 的 `agent-team-board/runtime/tasks/settings.json` 只写种子卷不进提交，检视读不到 | **保留不改** | 随 dev 全量回归 |

其余检视用例（config-classify SC-01..03、per-commit、item-report 等）提交内容全为非看板路径，归类结果不因本修复变化；`scripts/tests/bin/tasks/` 下整目录 `git add agent-team-board/data` 的用例是合回落账夹具，不触检视归类断言。

## 场景登记

- SCEN-01 一笔提交同时新增合法项目配置与看板数据目录文件（另一需求附件 JSON、另一 BUG 附件 YAML、另一需求手册 Markdown），生成检视后逐笔配置清单恰好只有项目配置一条（对应：EXPECT-02 SC-01）
- SCEN-02 看板数据文件不借其余分类（测试 / SKILLS / 接口 / 需求说明 / 产品文档）漏进逐笔与汇总清单，落盘「配置变更」小节与摘要行计数只数项目配置（对应：EXPECT-02 SC-01）
- SCEN-03 当前条目目录内的看板附件 JSON 不进逐笔配置清单、落盘小节，汇总清单与未提交文件排除照旧（处置：UC-02）
- SCEN-04 条目 README 照旧归需求说明文档变更、手动登记项目目录条目照常归类、非看板路径的配置归类与依赖检查全部保持（处置：UC-01）

## 未覆盖范围

- **UC-01 EXPECT-03（不回退约束）不在本单登记红灯。** 这些是「保持既有行为」的护栏属性，由既有用例承载：`project-dirs-review-req-20261221-004.test.mjs`（3 例，SC-12 断言条目 README 归 docs 与手动 config 条目归类、SC-13 断言设置保存即生效、SC-14 断言旧任务设置失效）、`code-changes-config-scope-bug-20261217-024.test.mjs`（2 例）、`dev-changes-protected-req-20261221-011.test.mjs`、`item-report.test.mjs`、`product-docs-req-20261215-005.test.mjs`。护栏用例不登记、不写进条目用例，随回归命令核验（修复前基线 project-dirs-review 3/3 绿，修复须保持其通过）。（结论：不处理——护栏已由上述既有用例承载且当前全绿，本单不重复登记；落实：开发修复后重跑护栏回归命令，project-dirs-review 3 例与 code-changes-config-scope 2 例须保持全绿，随 dev 全量回归兜底）
- **清单对比页与测试目录解析不受影响的判断来自读码、未单独构造用例**：release-inspect.mjs f_releaseDiff 在 i_matchProjectDir 之前已有 f_isBoardDataPath 前置排除（REQ-20261218-017 SPEC-01）；commit-store.mjs i_resolveTestDirs 只消费 catalog 手动「测试代码」目录条目、不经 config 默认谓词。若修复选「谓词内排除」方案，上述两处的行为按读码推定不变，随 dev 全量回归兜底。（结论：不处理——既有用例与既有实现已覆盖该边界：SC-04 断言清单对比之外的检视口径、REQ-20261218-017 用例守护清单对比页；落实：随 dev 全量回归兜底，不另立单）
- **UC-02 EXPECT-01（当前条目目录内看板数据退出检视归类）由既有用例 SC-04 承载、本单不重复登记。** SC-04（`config-classify-req-20261213-005.test.mjs` 的 testBoardDataAndUncommittedExcluded，REQ-20261213-005 登记用例）的断言与本预期逐字同一，是本 Bug 症状的登记载体；护栏与本单非新登记用例不写进条目用例。（结论：不处理——SC-04 即 EXPECT-01 的验收载体，无需在条目内另造同断言用例；落实：开发修复后重跑该文件，SC-04 由红转绿、全文件 4 例全绿）

## 具体用例

### EXPECT-01 当前条目目录内的看板数据不进检视配置归类（回归主症状）

看板数据目录（agent-team-board/data 及其子路径，含条目 attachments）的文件不出现在检视报告的逐笔配置清单（timeline[].config）、落盘「配置变更」小节、摘要行计数与详情弹层；汇总清单照旧不含（REQ-20261213-005 SPEC-03）；未提交文件照旧不进报告。验收：既有用例 `config-classify-req-20261213-005.test.mjs` 的 SC-04（testBoardDataAndUncommittedExcluded）恢复通过，该文件 4 例全绿。

豁免专用用例：该预期与既有用例 SC-04 的断言逐字同一（它就是本 Bug 症状的登记载体，归属 REQ-20261213-005），护栏与本单非新登记用例不重复登记——本单验收以其由红转绿为准（当前红灯实测见用例统计）。

### EXPECT-02 其他条目目录的看板数据同口径排除（本单新行为）

不止当前检视条目自己的目录：其他需求条目的 attachments / 手册、BUG 条目的 attachments 等任意看板数据子路径的文件（.json/.yaml/.toml 等共享配置扩展名尤其）都不得进逐笔配置清单、任何分类清单、落盘小节与摘要计数；同笔提交里的合法项目配置（如 config/real.json）照常归入配置变更、计数不受看板文件干扰。验收：本单新登记用例 `config-classify-board-data-bug-20261225-009.test.mjs` 的 SC-01 通过。

#### 正常流程

##### SC-01 看板数据目录其他条目文件不进检视配置归类

- 对应预期行为：EXPECT-02（SCEN-01 / SCEN-02）。
- 前置数据：内存仓库种子 package.json；一笔含单号提交同时新增 `config/real.json`（合法项目配置）与三条看板数据路径——另一需求附件 `agent-team-board/data/requirements/REQ-20260901-001/attachments/notes.json`、另一 BUG 附件 `agent-team-board/data/bugs/BUG-20260901-002/attachments/extra.yml`、另一需求手册 `agent-team-board/data/requirements/REQ-20260901-001/handbook.md`（内容带真实噪声行）。
- 真实入口操作：开发中泳道打开条目详情，点基本信息「代码检视」生成报告（等待生成结束与摘要行出现），读摘要行、dev-changes-json 载荷与落盘报告「配置变更」小节。
- 明确预期：① 逐笔配置清单恰好 `['config/real.json']`（红灯主断言）；② 看板路径不进逐笔其余分类与任何汇总分类；③ 落盘配置小节含项目配置、不含看板路径；④ 摘要行「新增 1 · 修改 0 · 删除 0」（只数项目配置）；⑤ 汇总清单恰好项目配置一条（聚合基线不回退）。
- 独立观测：界面数据围栏（dev-changes-json）、落盘 dev-changes.md 文件、摘要区 DOM 三处互相印证，不只信接口返回。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs",
  "method": "testBoardDataOtherItemsStayOutOfConfig"
}
```

### EXPECT-03 修复不回退既有归类能力

① 条目 README 照旧归「需求说明文档变更」；② 手动登记到「项目目录」的合法文件照常按条目归类（catalog 正向能力不被看板排除误伤）；③ 非看板路径的配置归类（固定文件名、hooks/、*.config.*、共享扩展名、Swift 清单）与依赖 / 入口字段检查全部保持；④ 修复落点与保留通道见 design.md「修复落点」。验收：护栏用例随回归全绿，不弱化任何既有断言。

豁免专用用例：不回退属性由既有护栏用例承载（`project-dirs-review-req-20261221-004.test.mjs` 3 例当前 3/3 绿、`code-changes-config-scope-bug-20261217-024.test.mjs` 2 例、`dev-changes-protected-req-20261221-011.test.mjs`、`item-report.test.mjs`、`product-docs-req-20261215-005.test.mjs`），护栏用例不登记、不写进条目用例，随回归命令核验（见 UC-01）。
