# 用例 — BUG-20261218-006 release-diff 用例 SC-01 口径校准

## 用例统计

- 总数：修订既有用例 1 条（`release-diff-bug-20261216-018.test.mjs` 的 SC-01），新增 0 条、删除 0 条；同文件 SC-02、SC-03 核查后原样保留。
- 红灯登记：本轮无红灯用例，完善回执按 `--no-red-tests` 声明。原因：本单的修复动作就是按 BUG-20261217-024 已确认口径校准这条过期期望——生产行为早已由 BUG-20261217-024 实现并有专单用例覆盖（`release-diff-config-scope-bug-20261217-024.test.mjs` 基线 3 过 0 败），校准后 SC-01 立即转绿（2026-12-18 工作区实测 3 过 0 败），不存在需要开发实现的新行为，因此没有可登记的红灯用例。按合同，声明与 code-ref 引用块互斥，故本文件不放引用块，用例位置以文件与方法名文字写明。
- 测试文件与方法：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsCodexPluginConfig`（显示名「SC-01 插件清单改动经手动补充列入配置变更」，lite 链驱动生产前后端，直接请求 GET /api/build/release-diff 与 POST /api/build/release-diff/declare 观察分组、extra 候选与 manual 补充清单）。
- 执行命令（本单关联范围）：
  - `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`
  - `npx eslint scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`
- 当前红绿结果（2026-12-18，条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-006` 实测）：修订前 SC-01 红（断言失败「插件清单不得再默认归类（REQ-20261216-018 SPEC-09），实得：…config 含两份插件清单…」，SC-02 / SC-03 绿，2 过 1 败）；修订后该文件 3 过 0 败；修订文件 ESLint 0 错误 0 警告。

### 用例影响（含既有用例反查）

修订依据：BUG-20261217-024 已确认口径（2026-12-18 人工答复，见其 design.md「方案」节）——配置文件按共享扩展名清单判定、任意目录都算、`.json` 进配置分组属预期。按被改口径反查 `release-diff` 分类出口的全部测试调用方（检索 `scripts/tests/` 中引用 `release-diff` / `release-inspect` 的文件，共 9 个，逐一核查并基线复测）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 插件清单改动经手动补充列入配置变更 | `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` `testReleaseDiffListsCodexPluginConfig` | 预期 1 口径反转：子目录 `.json` 已自动归配置分组 | 预期 1 由「不默认归类、留 extra」改为「已列配置分组、extra 为空、不串组提前到补充前」；预期 2 保留补充流程并补 manual 留痕断言；夹具与输入不变 | 修改（按 024 已确认口径校准，其余断言不放松） | `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` |
| SC-02 技能文档改动经手动补充列入产品文档变更 | 同文件 `testReleaseDiffListsPluginSkillsDocs` | 无变化 | `SKILL.md` 不在共享配置扩展名清单（清单为 .json/.yaml/.yml/.toml/.ini/.cfg/.conf/.xml/.plist/.properties/.editorconfig），仍留 extra，实测绿 | 核查不受影响，保留 | 同上（同文件同轮全绿） |
| SC-03 接口文档改动经手动补充列入公开接口变更 | 同文件 `testReleaseDiffListsApiBinDocsInApiGroup` | 无变化 | 根目录 `API-bin*.md` 是 .md 不是共享清单扩展名，仍留 extra，实测绿 | 核查不受影响，保留 | 同上 |
| release-diff-rules SC-07 / SC-13 | `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` `testNoLintestDepKeepsConfigsOut` / `testLegacyWhitelistGone` | 同根因过期期望（基线实测 11 过 2 败） | SC-07 修复需生产代码给 lint 配置留 SPEC-04 例外；SC-13 需按口径校准断言 | 本单不修——已单独登记 BUG-20261218-007 / BUG-20261218-009 收纳（含生产代码改动，超出本单范围），详见 design.md 根因分析 | 基线复测该文件，结果随 007 / 009 收口改变 |
| 其余 7 个 release-diff 相关测试文件 | `build-published-lock-bug-20261216-020`（4 例）、`release-diff-add-files-req-20261216-018`（5 例）、`release-diff-config-scope-bug-20261217-024`（3 例）、`release-diff-layout-req-20261216-016`（4 例）、`release-diff-prompt-req-20261216-017`（2 例）、`release-diff-prompt-ui-req-20261216-017`（4 例）、`release-diff-req-20261215-004`（2 例） | 无变化 | 夹具与断言不含「子目录 .json 默认不归类」类旧口径断言（024 已按新口径实现并自带用例；手动声明、布局、提示词用例不受归类反转影响），基线复测全部 0 败 | 核查不受影响，保留 | 2026-12-18 基线实测（结果见左列括号内数量） |

## 具体用例

### EXPECT-01 补充前插件清单自动列入配置变更分组

#### 正常流程

##### SC-01 补充前插件清单已自动列入配置变更且不串组

- 对应预期行为：EXPECT-01。
- 前置数据：内存仓库种子（package.json、README、两份插件清单、技能文档、接口文档，见夹具 `f_seedBaseFiles`）；dev 相对 main 修改 `.codex-plugin/plugin.json` 与 `.zcode-plugin/plugin.json` 并实际提交到 dev。
- 真实入口操作：创建版本计划（POST /api/build/version，只传版本号）后请求 GET /api/build/release-diff，不做任何手动补充。
- 预期：配置变更分组恰为「M .codex-plugin/plugin.json」「M .zcode-plugin/plugin.json」两行；两份清单不出现在产品文档 / 公开接口分组；过滤看板自身数据目录后 extra 候选为空。
- 独立观测：直接读接口响应的 groups / extra 三个独立字段互相印证，不依赖页面状态。
- 修订留档：原期望「不默认归类、留 extra 候选」（BUG-20261217-004 版）与 BUG-20261217-024 已确认口径冲突，2026-12-18 人工答复确认现行行为为预期，故反转该断言；「不串组」检查由仅补充后提前到补充前也执行，属加严不属放宽。
- 用例位置：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsCodexPluginConfig`（预期 1 段）。

### EXPECT-02 手动补充流程保留且归类一致

#### 正常流程

##### SC-02 手动补充为配置变更后归类一致并留补充清单

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01（同一用例的后半段流程）。
- 真实入口操作：POST /api/build/release-diff/declare 把两条插件清单路径声明为 config，然后重读 GET /api/build/release-diff。
- 预期：声明返回 200；重读后配置变更分组仍为两行（手动声明优先生效、归类一致）；manual 补充清单恰为两行（category=config、exists=true、按路径排序）；两份清单仍不出现在产品文档 / 公开接口分组。
- 独立观测：manual 字段是补充声明落盘（runtime/builds/release-diff-declares.json）的读出结果，与分组字段独立。
- 修订留档：原有「补充后列入配置变更」断言意图保留；新增 manual 留痕断言把「手动补充」从只看分组结果加严为同时核对补充清单本身。
- 用例位置：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsCodexPluginConfig`（预期 2 段）。

## 场景登记

- SCEN-01 清单对比接口读分组：插件清单补充前自动进配置分组、extra 不再列出（对应：EXPECT-01 SC-01）
- SCEN-02 补充接口声明 config：归类一致、补充清单留痕（对应：EXPECT-02 SC-02）
- SCEN-03 清单对比页面展示同一份分组数据：本单无界面改动，展示由既有布局与提示词用例守护（处置：UC-01）
- SCEN-04 同根因过期期望（rules 文件 SC-07 / SC-13）：涉及生产代码 SPEC-04 例外，本单不修（处置：UC-02）

## 未覆盖范围

- UC-01 清单对比页面的浏览器展示断言：本单无界面改动，页面只展示同一接口的分组数据；既有 `release-diff-layout-req-20261216-016.test.mjs`（4 例）与 `release-diff-prompt-ui-req-20261216-017.test.mjs`（4 例）基线复测全绿（结论：不处理——无界面改动且既有页面用例已覆盖展示，本单不新增页面用例）
- UC-02 `release-diff-rules-req-20261216-018.test.mjs` 的 SC-07 / SC-13 同根因红灯：SC-07 修复需在生产代码为 lint 配置留 REQ-20261216-018 SPEC-04 例外，超出本单「只校准用例期望、不改业务源码」的范围（结论：不处理——已单独登记 BUG-20261218-007 / BUG-20261218-009 收纳，随其收口修复）
