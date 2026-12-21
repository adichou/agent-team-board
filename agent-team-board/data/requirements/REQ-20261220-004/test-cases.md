# 测试用例 — REQ-20261220-004 受保护路径：指定文件改动后不自动合回，转人工确认差异

> v2 模式（项目已引入 litenvi-node）：本文件登记本单新行为的红灯用例。登记时全部用例实测跑红
> （红灯原因：受保护路径拦截尚未实现，现行收口对改动文件不做区分、一律自动合回），
> 开发按 README 规格与 design.md 契约实现后跑绿。各规格条目下的首段文字与 README 规格清单逐字一致。

## 场景登记

按影响通道推导的关键场景（步骤一：列全影响通道——收口拦截发生在两条上报通道、一个清单读取面、一个守卫检查面；步骤二：按「改了什么文件」列清单；步骤三：清单与守卫数据用真实形状）：

- SCEN-01 单条上报（atb report 无 run 手动收口）触及受保护文件，合回须挂起（对应：SPEC-02 SC-01）
- SCEN-02 批量上报（run receipt + loop mergeback）触及受保护文件，行为与单条一致（对应：SPEC-07 SC-06）
- SCEN-03 清单登记通配符模式（非逐字路径），命中模式的文件被拦（对应：SPEC-01 SC-03）
- SCEN-04 清单文件自身被改（清单未把自身登记进模式），靠清单自保护拦住（对应：SPEC-01 SC-04）
- SCEN-05 工作区把 lint 守卫配置改松后上报，收口检查按 dev 版配置检出违规（对应：SPEC-06 SC-05）
- SCEN-06 清单文件存在但 JSON 损坏，宁可误拦不可漏放（对应：SPEC-08 SC-07）
- SCEN-07 挂起详情给出受保护文件与新增、删除行数摘要（对应：SPEC-02 SC-02）
- SCEN-08 无清单项目的上报照常自动合回（处置：UC-01）
- SCEN-09 只触及普通文件的上报照常自动合回（处置：UC-01）
- SCEN-10 人工确认合回 / 退回修改的看板操作闭环与界面呈现（处置：UC-02）
- SCEN-11 清单位置、文件名终态与 `arch/**` 登记（处置：UC-03）

## 用例统计

- 总数：7，全部为红灯用例（登记时实测跑红：现行实现无受保护路径拦截，改动被自动合回；无绿灯、无占位）。
- 各规格对应：SPEC-01 → SC-03、SC-04（2 例）；SPEC-02 → SC-01、SC-02（2 例）；SPEC-05 → 由 SC-01 同一用例覆盖（复用登记，见该节）；SPEC-06 → SC-05（1 例）；SPEC-07 → SC-06（1 例）；SPEC-08 → SC-07（1 例）；SPEC-03 / SPEC-04 → 复用 SC-01 挂起前置用例并写豁免行（人工专属闭环，见该节）。
- 测试文件与分区：`scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`（bin 分区；项目启用入口检查，入口为 package.json `bin` 声明的 `atb`，即 `scripts/atb.mjs`）。
- 入口与 helper 链：模拟 Agent（`scripts/tests/lib/mock-agent.mjs` 的 `i_createMockAgent`）经宿主终端工具执行 `atb …`（命令首词为 bin 入口 `atb`）；git 观测面用 `scripts/tests/lib/atb-git-proxy.mjs` 的 `i_gitFace`；npm 外部命令经 `mgr.t_defineUserCommand` 替身承接（lint 替身按「生效配置是否含守卫标记 + 受检文件是否含 TODO」回包，建模「配置决定检查结果」，不模拟真实 ESLint；其余 npm 调用即时成功）。
- 执行命令：`node --test scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`
- lint 命令：`npm run lint`（登记时 0 错误 0 警告）。
- 用例影响（本单为新增行为，反查既有用例后无受影响项）：收口与合回相关既有用例（`report-closeout`、`dev-closeout`、`js-loader-closeout-bug-20261218-011`、确认闭环系列等）均不声明受保护路径清单，按 SPEC-01「无清单行为不变」口径行为不变；开发实现本单时不得改动这些既有场景的预期。全部 7 例为新增登记，无修改、无删除。
- 交回分析修订（2026-12-21）：开发轮交回 SC-01 观测断言在内存 git 装配下恒假（基线根提交路径污染），仅修订该用例实现内的路径断言观测面（`logAfter.slice(logBefore)`，详见 SC-01 节修订注记），登记引用块、用例输入与规格映射均不变；修订后本单 7 例全绿（执行命令见下），`npm run lint` 0 错误 0 警告。
- 未实现占位：无；未覆盖范围见文末 UC-01～UC-03。

## 具体用例

### SPEC-01 受保护路径清单与通配符匹配

受保护路径清单与通配符匹配：项目在仓库根目录 `arch/protected-paths.json`（JSON、随 git 管理；最终文件名以 REQ-20261221-011 分析结论为准，如变更由该单同步修订本文档与用例）声明受保护路径模式清单，`paths` 数组支持 `*`（一段内任意字符、不跨 `/`）与 `**`（跨多级目录）；收口时对本单改动集（本次上报归属本单的全部文件，与现有归因口径一致）逐路径匹配，命中任一模式即为受保护改动；清单文件自身也在保护范围内（即使清单内容未把自身登记进去，防止把文件从清单里删掉来绕过）；没有清单文件的项目行为与现在完全一致，上报照常自动合回、不新增任何环节。

「无清单行为不变」属既有行为护栏，按 v2 口径不登记红灯用例（见 UC-01）；以下两例分别验证通配符展开与清单自保护这两个新行为。

#### 正常流程

##### SC-03 通配符模式命中受保护文件同样拦截

清单只登记模式 `hooks/*.json`（不含逐字路径），工作区改动 `hooks/hooks.json` 后手动上报：模式展开命中即拦截——dev 无新提交、条目保持开发中、待人工确认清单列出本条目。登记时红灯：现行实现清单不参与收口判定，改动被自动合回（dev 出现 doc/feat 组提交）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC03_WildcardPatternIntercepts"
}
```

##### SC-04 受保护清单文件自身被改同样拦截

清单登记 `hooks/**`（不覆盖 `arch/`），工作区把 `arch/protected-paths.json` 改为空清单后上报：清单自保护生效、不依赖清单内容——dev 无新提交、条目保持开发中、挂起可见。登记时红灯：清单改动被自动合回。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC04_ListFileSelfProtection"
}
```

### SPEC-02 触及受保护路径的上报转人工确认

触及受保护路径的上报转人工确认：AI 上报（`atb report` 无 run 手动收口、批量执行 `run receipt` 收口）时改动集触及任一受保护路径，不自动合回 dev，条目保持「开发中」不变（不改状态机），沿用既有「待人工确认」通道挂起（Status Board 任务页「待人工确认」区与 `atb confirm list` / `atb confirm show` 可见，挂起原因说明触及了受保护路径），工作区现场保留（目录、工作分支与未提交改动原样保留）；挂起记录列出被改动的受保护文件并给出差异摘要（新增、删除各多少行，形如 `+2 −1`，条目详情可展开完整差异）；只触及普通文件的上报流程不变、照常自动合回。

#### 正常流程

##### SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认

工作区改动受保护文件 `hooks/hooks.json`（已跟踪）并新增普通文件 `src/feature.js`，手动上报：dev 无任何新提交（整体转确认）、条目保持开发中、工作区目录保留、`atb confirm list` 列出本条目。登记时红灯：现行实现自动合回（dev 出现 doc/feat 组提交）、条目被置为已合入、工作区被清理、无挂起记录。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC01_ProtectedChangePausesCloseout"
}
```

> 修订注记（2026-12-21，开发轮 run-20261221-1328 交回分析后修订）：SC-01 的路径级断言观测面由「dev 全历史提交」改为「本次上报新增提交」（`logAfter.slice(logBefore)`，与「dev 无新提交」长度断言同一口径）。原因：夹具基线是根提交且含受保护文件，内存 git（lite-cmd-git）的 diff-tree 对根提交会把全部基线文件列为该提交的路径（真实 git 对根提交不列路径），遍历全历史会把基线误判成本单合回——拦截实现正确该断言也不可能通过。判别力不变：主判别仍是长度断言（拦截正确 = dev 零新提交、条目保持开发中、挂起可见）；若实现误合回，新增提交含受保护或普通文件路径仍会被路径断言检出。用例输入、预期行为与登记引用块均不变。

#### 异常流程

##### SC-02 挂起详情列出受保护文件与差异摘要

同 SC-01 触发挂起后读 `atb confirm show`：详情列出受保护文件路径、`+2 −1` 行数摘要，普通文件一并出现在确认范围。登记时红灯：无挂起记录，`confirm show` 报「没有挂起确认记录」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC02_ConfirmDetailListsProtectedDiffstat"
}
```

### SPEC-03 人工确认合回

人工确认合回：人工逐个文件查看差异后选择「确认合回」，系统对整个改动集按原有合回流程执行（含按 SPEC-06 口径的合回前验证），成功后条目按既有机制自动置为已合入；确认后合回本身失败（如验证未通过、分支冲突）按既有「合回失败」挂起闭环处理、不丢失确认记录；每次确认记录进条目历史（谁确认、确认了哪些文件、时间）。

豁免专用用例：确认合回是看板人工专属操作（Status Board「待人工确认」区），分析阶段无法以有效断言红灯驱动——未实现的界面控件在自动化里以定位器超时失败，不属断言红灯；本条复用下方挂起前置用例作为可执行部分，确认闭环（含历史留痕）由开发阶段按 UI 分区补用例并经人工验收。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC01_ProtectedChangePausesCloseout"
}
```

### SPEC-04 人工退回修改

人工退回修改：人工查看差异后选择「退回修改」（需填写原因），条目回到开发中、工作区保留现场、可修改后重新上报；退回记录进条目历史（谁退回、原因、时间）。

豁免专用用例：退回修改同为人工专属操作，理由同 SPEC-03——红灯由挂起前置用例承接，退回闭环留给开发阶段 UI 用例与人工验收。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC01_ProtectedChangePausesCloseout"
}
```

### SPEC-05 混合改动整体转确认不拆分

混合改动整体转确认不拆分：同一上报的改动同时触及受保护文件和普通文件时，整个改动集一起转人工确认（按 SPEC-02），不出现「普通文件先自动合回、受保护文件后确认」的拆分；人工确认合回时整个改动集一起按原有分组流程入库。

豁免专用用例：由 SC-01 同一用例覆盖（同一上报现场同时写受保护文件与普通文件，断言两者均未入库），按跨组口径归 SPEC-02 主分组、不重复登记。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC01_ProtectedChangePausesCloseout"
}
```

### SPEC-06 收口守卫以主分支版本为准

收口守卫以主分支版本为准：收口时由系统执行的检查（合回前验证的静态检查、用例登记核对等）使用目标分支（dev）上的守卫配置文件，不使用工作区里的版本——工作区里的守卫被改松时，合回前检查仍按原规则执行、改松守卫本身被现有检查拦下；范围限定在收口时系统执行的检查，不改变工作区里开发时的行为。

#### 正常流程

##### SC-05 收口静态检查按 dev 版守卫配置执行

项目声明 lint 脚本、dev 基线含守卫配置（带规则标记）；工作区把 `eslint.config.mjs` 改松（去掉规则标记）并放入含 TODO 的违规文件后上报：收口 lint 按 dev 版配置检出违规、不得合回——dev 无新提交、条目保持开发中、工作区保留、挂起可见。npm lint 替身按「生效配置含守卫标记时检查 src/guarded.js」回包，建模「配置决定检查结果」。登记时红灯：lint 按工作区改松配置放行，改动被自动合回。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC05_CloseoutLintUsesDevGuard"
}
```

### SPEC-07 批量上报与单条上报行为一致

批量上报与单条上报行为一致：批量执行路径（`run receipt` 触发的收口）与单条上报路径（`atb report` 无 run 手动收口）在受保护路径上行为一致：同样拦截、同样挂起、同样列差异、同样等人工确认。

#### 正常流程

##### SC-06 批量上报路径同样拦截转人工确认

批量链路 `loop next → claim（带 run）→ report（带 run）→ run receipt reported → loop mergeback`，改动触及受保护文件：合回数 0、dev 无新提交、条目保持开发中、挂起可见。登记时红灯：mergeback 直接合回（merged=1）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC06_BatchReceiptPathIntercepts"
}
```

### SPEC-08 清单无法读取时的兜底

清单无法读取时的兜底：收口时清单文件存在但无法解析（JSON 损坏等）按「宁可误拦、不可漏放」处理——本次改动集整体转人工确认（同 SPEC-02），挂起原因注明「受保护路径清单无法解析」，由人工修复清单后按 SPEC-03 / SPEC-04 处置；清单文件不存在时按无清单处理（SPEC-01），不拦截也不告警。

#### 异常流程

##### SC-07 清单无法解析时整体转人工确认

清单文件写入损坏的 JSON，工作区只改普通已跟踪文件 `src/baseline.js` 后上报：兜底拦截（dev 无新提交、条目保持开发中），挂起详情注明「无法解析」。登记时红灯：清单不参与判定，改动被自动合回。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC07_UnparsableListFallback"
}
```

## 未覆盖范围

- **UC-01 既有行为护栏（SCEN-08 / SCEN-09）**：无清单项目、只触及普通文件的上报自动合回不变。不登记红灯的原因：v2 只登记本单新行为的红灯用例，护栏用例不登记；自动合回路径由既有收口用例（`report-closeout`、`dev-closeout` 等）回归保障，开发实现时不得使其行为变化。（结论：不处理——护栏属既有行为，v2 只登记本单新行为红灯，由既有收口用例回归保障）
- **UC-02 人工确认闭环与界面呈现（SCEN-10，SPEC-03 / SPEC-04）**：确认合回、退回修改是人工专属操作，界面（状态徽标、差异展开、操作按钮、设置页只读展示）以 ui-demo.html 为设计基准。分析阶段无法以有效断言红灯驱动（未实现控件以超时失败）；开发阶段按 UI 分区补用例，最终以人工验收为准。（结论：不处理——人工专属操作闭环无法以有效断言红灯驱动，挂起前置行为已由 SC-01 / SC-02 红灯覆盖，确认 / 退回闭环由开发阶段 UI 用例与人工验收承接）
- **UC-03 清单终态细节（SCEN-11）**：清单文件名终态、`arch/**` 登记与设置页只读 / 可编辑形态由 REQ-20261221-011 分析确定；本单按缺省 `arch/protected-paths.json` 落地，011 如变更文件名，同步修订本单 README 与用例。（结论：另立单——REQ-20261221-011）
