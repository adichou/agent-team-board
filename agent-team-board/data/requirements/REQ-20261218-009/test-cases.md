# 测试用例 — REQ-20261218-009 废弃 MEIT（模拟环境）开关与技术栈白名单

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。v2（litenvi）口径：分析登记本单新行为的红灯用例，护栏用例不登记。

## 用例统计

- **总数**：5 个登记红灯用例（测试方法 `testScMeit01SavedMeitDropped` / `testScMeit02MeitIgnoredOnSave` / `testScMeit03PolicyDocNoMeit` / `testScMeit04ValidateRouteRemoved` / `testScMeit05GuideNoMeitStacks`，按规格映射到 SC-01～SC-08），SPEC-04 豁免专用用例（理由见该节）。
- **分组与文件**：全部在 `scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs`（ui 分区：经 `i_openSettings` → `i_openBoard` 真实执行 `atb serve` 并导航首页；路由级写操作经夹具 `environment.http.request` 直调面，既有 `loop-panel` 系列用例同口径）。
- **影响通道核对（步骤一）**：MEIT 设置数据经五条通道到达用户——设置读取/保存接口（SPEC-01/05/06）、服务端核验路由（SPEC-02/07）、保存时同步的托管文档与提示词（SPEC-03/08）、前端动作层（SPEC-04）、增栈指南说明（SPEC-08）。四道检查的控件清单（步骤二）核对本单无新增可点击控件（本单只删除）；测试数据（步骤三）使用旧版界面真实请求形状（`meit.enabled=true` + 空库地址草稿，正是旧链路会整体拒绝的形状）。
- **执行记录**：`node --test scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs` → 5 fail / 0 pass（全部为有效断言红灯：SC-01 断「保存后不应再写回 meit 分区」true!==false；SC-02 断「保存请求应成功」实际 400「MEIT 开启校验未通过」；SC-03 断「规范文档不应再含 MEIT 字样」true!==false；SC-06 断「旧校验路径应返回 404」实际 200 带核验结果；SC-08 断「指南不应再引用 MEIT_STACKS」true!==false）。`npx eslint`（--max-warnings 0）两份测试文件 0 错误 0 警告，全量 `npm run lint` 通过。

### 用例影响（既有用例反查：检索 `meit`、`MEIT`、`tasks/quality`、`development-testing`、`syncTestingPolicy` 全部测试引用）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-12 指南引用的源码路径与函数名真实存在 | `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs#testStackSupportReferencesRealSource` | SPEC-01/SPEC-08 删除 `MEIT_STACKS` 与指南白名单句 | 该用例符号抽核表含 `['scripts/lib/task-settings.mjs', 'MEIT_STACKS']`，本单落地后指南与源码都不再有该符号，用例会失败 | 已修订：从抽核表删除该条（保留其余核对）；MEIT 不出现的反向断言由本轮新登记用例承接 | `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` |
| SC-SETTING-01 批量任务设置保存与刷新 | `scripts/tests/ui/setting/settings.test.mjs#test_SC_SETTING_01_批量任务设置保存与刷新` | SPEC-01/SPEC-05 读取归一忽略 `meit` | 种子的 settings.json 含 `meit: { enabled: false }`；断言只涉 `quality` / `subcutaneousTdd` 保留与整页文案，不断言 `meit` 保留，归一语义变化不影响其预期 | 保留不改（核查依据：逐条比对该用例全部断言与归一后行为） | `node --test scripts/tests/ui/setting/settings.test.mjs` |
| lite-browser-timer 资源退役用例 | `scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs#testBrowserTimerResourceRetired` | SPEC-07 删除 `development-testing.mjs` | 仅文件头注释把 `development-testing.mjs` 列为 vendor 白名单相关文件；断言全部不涉及该模块（白名单实际在 `browser-timer-resource.mjs`） | 保留不改（核查依据：注释提及不构成断言；注释准确性由开发删除模块时顺手更正） | `node --test scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs` |
| SC-10 AGENTS.md 对照表有指南入口链接 | `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs#testAgentsTechTableLinksStackSupport` | 与本单无关 | 领取前即为失败（AGENTS.md 技术栈对照表缺指南链接，stash 对照未改动基线同样失败），非本轮改动引入 | 不在本单范围（既有红，属文档对照表维护，不由分析代改） | `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` |

### 未覆盖范围

- UC-1 已保存项目托管文档的「下一次保存时更新」不做即时迁移（SCEN-6）：系统没有独立的文档迁移入口，即时迁移需新增一次性扫描所有已注册项目的写路径，超出本单范围且与「文档为保存时快照」的既有语义一致（SPEC-08 说明口径）；下次保存即更新的同步行为由 SC-03 间接覆盖。（结论：不做即时迁移，已保存项目在下一次保存设置时更新——人工第 1 轮已确认；落实：SPEC-08 说明口径，代码侧不做迁移入口）
- `i18n.js` 现状无 MEIT 词条，删除性验收由完成后全量 i18n 测试承接，不单设红灯用例。

- **分区与入口记录**：`ui/` 分区；清单入口 `bin.atb` → `uiTest.startup`（`atb serve`）；helper 链 `i_openSettings` → `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）。

## 场景登记

- SCEN-1 已保存设置含 meit 字段，用户在设置页做一次常规保存（对应：SPEC-01 SC-01）
- SCEN-2 旧版界面发来带 meit 开启与库草稿的保存请求（对应：SPEC-02 SC-02）
- SCEN-3 用户保存皮下 TDD 开关，系统同步托管规范文档与 AGENTS.md 托管区块（对应：SPEC-03 SC-03）
- SCEN-4 旧客户端向已撤销的库选择核验路径发请求（对应：SPEC-07 SC-06）
- SCEN-5 用户按增栈指南接入新语言，查技术栈白名单说明（对应：SPEC-08 SC-08）
- SCEN-6 已保存项目不做托管文档即时迁移，等下一次保存更新（处置：UC-1）

## 具体用例

### SPEC-01 设置数据废弃

规格原文：设置数据废弃：任务设置不再有 `developmentTesting.meit` 分区，`MEIT_STACKS` 白名单、`meit.stack` 与 `meit.library` 字段一并删除；`developmentTesting` 只剩 `subcutaneousTdd`。皮下 TDD 开关的读取、保存行为不变。

守护点：旧设置里的 meit 字段保存一次后不再写回，皮下 TDD 与 quality 原样保留（兼验 SPEC-05 的读取兼容）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit01SavedMeitDropped"
}
```

##### SC-01 旧设置含 meit 字段保存后不再写回

- 输入：种子 settings.json（subcutaneousTdd 开启、meit 开启、quality 开启）；打开设置页点批量任务「保存」。
- 预期：加载态「已加载设置」不报错；保存成功；落盘 `developmentTesting` deepEqual `{ subcutaneousTdd: { enabled: true } }`（无 `meit` 键）；`quality.enforceChangedBranch100` 仍 true。观测经 `environment.fs` 独立落卷核对。

### SPEC-02 校验随开关删除

规格原文：校验随开关删除：MEIT 开启前的库选择校验、库来源校验（`local` / `github`）、库地址与版本字段校验随开关删除；`POST /api/tasks/quality` 保存 `developmentTesting` 时不再做 MEIT 开启核验，也不再回填库核验结果。

守护点：旧版请求形状（meit 开启 + 空库地址草稿，旧链路会整体拒绝）保存成功且 meit 被忽略（兼验 SPEC-06）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit02MeitIgnoredOnSave"
}
```

##### SC-02 保存请求带 meit 字段被忽略照常保存

- 输入：空看板；POST `/api/tasks/quality`，body 含 `subcutaneousTdd: { enabled: true }` 与 `meit` 开启草稿。
- 预期：200 且 `ok=true`；响应与落盘设置的 `developmentTesting` 都 deepEqual `{ subcutaneousTdd: { enabled: true } }`，无 `meit`。响应 JSON + `environment.fs` 落盘双核对。

### SPEC-03 提示词同步

规格原文：提示词同步：`testing-policy.mjs` 生成的规范文档去掉「模拟环境（MEIT）：开 / 关」一行及其开启后的库说明子行（两处生成物：`docs/testing-policy.md` 正文与 AGENTS.md 托管区块）；皮下 TDD 的提示词行不变。

守护点：保存后同步的两份托管文档均不含 MEIT 行，皮下 TDD 与覆盖率开关行保持原句式。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit03PolicyDocNoMeit"
}
```

##### SC-03 托管规范文档不再生成 MEIT 行

- 输入：空看板；POST `/api/tasks/quality` 保存皮下 TDD 开启（保存成功即同步托管文档）。
- 预期：`docs/testing-policy.md` 与 AGENTS.md 均不含「MEIT / 模拟环境」；含「皮下测试驱动开发（Subcutaneous TDD）：开启」「项目分支覆盖率 100% 门槛：关闭」；AGENTS.md 含托管区块起止标记。观测经 `environment.fs` 读内存卷项目根两份生成物。

### SPEC-04 界面动作层同步

规格原文：界面动作层同步：看板前端动作层去掉 MEIT 模型与接线（`scripts/web/actions/settings.mjs` 的 `meit` 模型字段、库选择核验动作、保存时拼进请求的 `meit` 字段、设置页打开时的 MEIT 并行加载），看板发出的保存请求不再携带 `meit` 字段。`scripts/web/i18n.js` 现状没有 MEIT 词条，删除后同样不得新增。

登记引用（共享红用例，守护「看板无任何通道发出 meit 保存或核验请求」的服务端反向面）：

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit02MeitIgnoredOnSave"
}
```

豁免专用用例：现状看板页面不渲染 MEIT 界面、也不发出任何 MEIT 请求（改动前后页面可见行为无差异），本规格的删除对象是无界面调用的前端动作层残留，属实现清理，无可执行红灯断言；其用户可见面由 SC-02（保存落盘无 meit）与 SC-06（核验路径 404）覆盖，动作层清单核对随开发代码评审执行。

### SPEC-05 兼容已保存的设置

规格原文：兼容已保存的设置：已保存的设置里仍有 `meit` 字段时，读取不报错，按废弃字段忽略；下一次保存设置后该字段不再写入。

守护点：读取不报错（页面正常加载），保存后字段消失——与 SPEC-01 同一用例从兼容口径再验一次。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit01SavedMeitDropped"
}
```

##### SC-04 旧设置读取不报错且保存后字段消失

- 输入：同 SC-01 的种子与页面保存操作。
- 预期：设置页正常加载（读取不报错）；保存后落盘设置无 `meit` 键、皮下 TDD 保留。

### SPEC-06 保存请求带 meit

规格原文：保存请求带 meit：旧版界面发来的保存请求（`/api/tasks/quality` 或 `/api/tasks/settings` 通道）带 `meit` 字段时忽略该字段，其余字段照常保存，不报错。

守护点：与 SPEC-02 同一用例从旧客户端兼容口径再验一次。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit02MeitIgnoredOnSave"
}
```

##### SC-05 保存请求带 meit 字段不报错其余字段照存

- 输入：同 SC-02 的请求形状。
- 预期：200 且 `ok=true`，皮下 TDD 照常保存，无 `meit` 落盘。

### SPEC-07 撤销库选择核验接口

规格原文：撤销库选择核验接口：`POST /api/development-testing/validate` 路由整体移除，不做兼容响应；`scripts/lib/development-testing.mjs` 校验模块随单删除。撤销后旧客户端向该路径发请求落入未匹配分支，收到标准 404，无特殊状态与字段。已有同类先例：`/api/eslint/settings` 随 REQ-20261031-001 代码规范去配置化整体移除。前后端同仓同版本分发，不存在独立发版的旧客户端。

守护点：旧校验路径返回标准 404，无核验结果字段。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit04ValidateRouteRemoved"
}
```

##### SC-06 库选择核验接口撤销后返回 404

- 输入：空看板；POST 旧校验路径（旧界面请求形状）。
- 预期：状态 404；响应无 `ok` 核验结果字段。观测经夹具直调面返回的 status + JSON。

### SPEC-08 同步清理面向用户的说明

规格原文：同步清理面向用户的说明：`testing-policy.mjs` 生成器去掉“模拟环境（MEIT）”行（两处，与 SPEC-03 同一改动）、AGENTS.md 托管区块模板与增栈指南 `skills/references/stack-support.md` 的 MEIT 说明（`MEIT_STACKS` 白名单句，技术栈承接方改写为自动识别）一并清理。已保存项目的托管文档（`docs/testing-policy.md`、AGENTS.md 托管区块）在下一次保存设置时更新，不做即时迁移——托管文档的更新机制就是保存设置时同步，即时迁移需新增一次性扫描所有已注册项目的写路径，超出本单范围且与“文档为保存时快照”的既有语义一致；提示词侧每次实时生成，删行即即时生效。

守护点：托管文档无 MEIT（同 SC-03 口径）；增栈指南不再引用 `MEIT_STACKS` 白名单句。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit03PolicyDocNoMeit"
}
```

##### SC-07 托管文档随保存更新且无 MEIT

- 输入：同 SC-03。
- 预期：两份托管文档不含 MEIT（「下一次保存时更新」口径，即时迁移不做，见未覆盖范围 UC-1）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs",
  "method": "testScMeit05GuideNoMeitStacks"
}
```

##### SC-08 增栈指南不再引用 MEIT 白名单

- 输入：读取仓库真实指南原文 `skills/references/stack-support.md`（lite 卷对真实仓库根豁免回真实盘）。
- 预期：全文不含 `MEIT_STACKS` 与 `MEIT`。

## 交接要点（给开发）

- 关联用例命令：`node --test scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs`；本单反查范围命令另含 `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`（SC-10 为领取前既有失败，与本单无关）。
- lint 命令：`npx eslint scripts/tests/ui/setting/meit-retire-req-20261218-009.test.mjs scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs --max-warnings 0`（当前 0 错误 0 警告）。
- 当前红绿：新登记 5 个测试方法全红（断言红灯，见统计节执行记录）；修订后的 SC-12 绿。
- 尚需实现的行为与模块删除清单见 design.md「方案」；SPEC-04 动作层清理清单在 README 规格。
