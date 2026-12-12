# 测试用例 — BUG-20261212-009 打包进插件的 skills 文档、AI 提示词、退回提示与界面文案不应出现需求/Bug 单号

## 用例统计

本单共登记 **13 条真实行为用例**（全部为红灯登记：实现前应失败，命中位置即 README「证据：带单号的位置清单」里对应条目），按预期行为分组如下；全部用例只新增、不修改既有用例（package.test.mjs 与 i18n-toast.test.mjs 为文件内追加，既有用例零改动）。

| 预期行为 | 用例 | 实际文件/方法 |
| ---- | ---- | ---- |
| EXPECT-01 打包 skills 文档无单号 | SC-PACK-01 | scripts/tests/config/package.test.mjs `test_打包skills文档全文无单号且扫描覆盖发布清单` |
| EXPECT-02 AI 提示词无单号 | SC-01 / SC-02 | scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs `testRefinePromptHasNoRuleItemIds` / `testDevWorkerPromptHasNoRuleItemIds` |
| EXPECT-03 退回与拦截提示无单号 | SC-01～SC-04 | scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs `testSpecMappingRejectMessage` / `testPendingGateRejectMessage`；scripts/tests/bin/tasks/report-mapping-feedback-no-item-ids-bug-20261212-009.test.mjs `testReportMappingFeedbackHasNoRuleItemIds`；scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs `testCommitGuardHintHasNoItemIds` |
| EXPECT-04 界面、设置页、命令行帮助与报错无单号 | SC-01～SC-05 | scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs `testRefineUsageHasNoItemIds` / `testCliErrorsHaveNoItemIds`；scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs `testNpmCreateDescriptionHasNoItemIds`；scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs `testDecisionsLedgerHeaderHasNoItemIds` / `testConfirmationsLedgerHeaderHasNoItemIds` |
| EXPECT-05 界面词条中英文同步 | SC-SETTING-21 | scripts/tests/ui/setting/i18n-toast.test.mjs `test_SC_SETTING_21_界面词典中英双侧全文无单号`（关联 EXPECT-04，主分组计入本行） |
| EXPECT-06 只改文字、行为不变 | 豁免专用用例 | 理由见下 |
| EXPECT-07 防再长出来的自动检查（待人工确认是否纳入） | 豁免专用用例 | 理由见下 |

EXPECT-06（只改文字、行为不变）

豁免专用用例：理由——「行为不变」属护栏约束（不产生新行为），不设专用红灯；本轮新增用例已附带护栏断言：报错入口退出码 1、用法与 init/new 退出码 0、非法流转退出码 1、输出非空、命令条款逐句保留，开发实现时不得回退这些断言。
EXPECT-07（防再长出来的自动检查，待人工确认是否纳入）

豁免专用用例：理由——是否纳入本单由人工决定（README EXPECT-07 节），本轮按原登记文缺省口径「只做清理」推进、未落规格；若人工决定纳入，SC-PACK-01 的全量扫描已承担「回归时发现新长出来单号」的检测形态，守护级落点（lint 规则或守护脚本）由开发阶段按当期决定补用例。

文件分区与入口（按 skills/references/test-entry.md 交接口径）：config 分区为 package.json 约定守护文件（package.test.mjs，真实读取清单与 skills 文档）；bin 分区经 package.json bin 声明的 atb CLI（mock-agent 虚拟子进程完整执行）与 hooks/hooks.json 声明的守卫命令文件（state-guard.mjs 副本按宿主协议驱动）；ui 分区经 i_openBoard / i_openReqBoard / i_openSettings（spawn `atb serve` + 浏览器导航首页/设置页）。

环境与依赖：litenvi-node 1.1.0（lite-fs / lite-child_process / lite-process / lite-os / lite-cmd-git / lite-cmd-node / lite-cmd-os 门面，零真实进程、业务数据落内存卷）；ESLint 官方 Linter + 仓库真实配置工厂（eslint.config.mjs 的 createConfig）承接样本用例的 lint 边界；@playwright/test + lite-browser 承载页面用例。样本用例的测试运行器输出与 ESLint 结果经命令边界（mgr `t_onRun`）注入，属于环境输入而非被测逻辑。

### 用例影响与定稿修订（2026-12-13 定稿轮 run-20261213-033509-c949）

开发轮（run-20261213-984）实现已全部落地、13 例中 12 例通过，唯一红灯 SC-03 预期 3 经核对是**用例写错**（不是实现没做完），按 `atb return-analysis` 交回分析；证据见主仓 agent-team-board/runtime/dispatch/runs/run-20261213-984/returned-evidence.md。定稿轮只修订 SC-03 一例，其余 12 例逐例复核口径一致（均在断言前剥除条目自身编号或环境路径），不修订：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| SC-03 设置页代创建需求描述全文没有条目编号且指引完整 | scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs `testNpmCreateDescriptionHasNoItemIds` | EXPECT-04 验收条件 4 口径澄清：条目自身编号不算出处单号 | 预期 3：README 扫描改为先剥除条目自身编号（创建模板首行 `# <自身编号> <标题>` 的固定格式）再扫描剩余全文；状态文件存在性断言改用门面 `exists` | 修订断言，非放宽预期：登记文「README 全文无单号」与已合入用例 REQ-20261201-012「创建出的文档首行必须 `# <ID> <标题>`」在同一条 /api/new 创建通路上不可同时成立；条目自身编号记录的是条目身份，不属于本单定义的「变更出处单号」（README 分界规则中条目文档允许带单号），修订使断言正确表达「无出处单号」规格 | `node --test scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs`（修订后通过） |

同文件附带修正（同一轮、同一处暴露）：预期 3 末行的状态文件断言原写 `f.environment.fs.existsSync(...)`，而测试装配的 fs 门面只提供 `exists`——该行此前从未被执行到（前面的 README 扫描断言登记以来一直先红），扫描断言修订转绿后即暴露，按门面真实 API 改为 `exists(...)`。属装配笔误修正，断言语义（状态文件必须真实创建）不变。

### 红灯与执行事实（2026-12-13，工作区分支 atb/BUG-20261212-009）

- 13 条登记用例全部红灯（`ERR_ASSERTION` 断言红灯，非装配失败）：命中位置与本单登记清单逐条对应（skills 文档 8 文件 66 处、refine 用法、9 个命令报错与迁移提示、映射退回两段、试运行反馈、提交拦截说明、两份账本头部、分析提示词 2 处、执行者提示词 1 处、词典 2 词条、代创建描述 1 处）。
- `npm run lint`（eslint . --max-warnings 0）：0 错误 0 警告。
- 被追加用例的既有文件全部保持绿：package.test.mjs 既有 8 例通过、i18n-toast.test.mjs 既有 2 例通过。
- 环境路径说明：提示词里的 CLI/技能文件路径取自本检出（工作区目录名含条目编号），属环境路径而非出处标注——相关用例（SC-01/SC-02 分析与执行者提示词）在断言前剥离真实仓库根前缀与条目号本身，剥离口径已写进用例注释。
- 定稿轮复核（2026-12-13，run-20261213-033509-c949）：SC-03 按上文「用例影响与定稿修订」修订断言后转绿（原红灯证据与冲突分析见 run-20261213-984 交回证据）；其余 12 例复跑全部通过，被追加用例的两个既有文件同样全绿（package.test.mjs 9 例、i18n-toast.test.mjs 3 例，各含既有用例）；`npm run lint` 0 错误 0 警告。13 条登记用例当前为 13 绿 0 红（红灯登记义务已在登记轮履行，见上）。

### 运行命令

```bash
# lint（全仓 0 错 0 警告）
npm run lint
# 本单登记用例（工作区根目录执行）
node --test scripts/tests/config/package.test.mjs
node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/bin/tasks/report-mapping-feedback-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs
node --test scripts/tests/ui/setting/i18n-toast.test.mjs
# 实现后回归：既有护栏（CLI 主用法与 apidocs 用法无单号）不因本单回退。
# 已知与本单无关的既有红灯：该文件 SC-02 断言主用法共 107 行，dev 在本单改动前已新增
# `atb loop mergeback` / `atb loop fulltest` 两行（实际 109 行）而红，成因与处理建议见「遗留与建议」。
node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs
```

## 具体用例

### EXPECT-01 打包的 skills 文档不含单号，规则含义保留

登记位置：skills/atb-req（61 处）、skills/atb-req/batch.md、skills/atb-req/closeout.md、skills/atb-dev 三份、skills/atb-refine/SKILL.md、skills/references/test-comments.md——共 66 处。扫描范围按发布清单 `files` 推导（skills/ 整体携带、排除三个 -ext），与 `npm pack` 实际打包口径一致。

#### 正常流程

##### SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单

- 对应预期：EXPECT-01（验收条件 1、2）。
- 前置数据：仓库 package.json 发布清单与 skills/ 下全部文件（真实读取）。
- 真实入口操作：config 分区约定守护——先按清单字段断言打包范围（携带 skills/、排除三个 -ext、恰推导出四个目录），再对四个目录逐文件扫描全文。
- 预期：清单断言通过（范围事实基线）；扫描覆盖 ≥22 个打包文件；任何文件都搜不到完整单号，命中时失败信息逐文件逐行列出（登记时 8 个文件 66 处命中）。
- 独立观测：文件内容即交付物本身，无其他持久化；覆盖面不足（<22 个文件）按装配失败计。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_打包skills文档全文无单号且扫描覆盖发布清单"
}
```

### EXPECT-02 AI 子代理提示词不含单号

登记位置：scripts/lib/refine-store.mjs:443（AI 分析提示词，挂起续跑条款带 2 个单号）、scripts/lib/scheduler.mjs:65（AI 开发执行者提示词，开源选型条款带 1 个单号）。两个观察面都取自生产构建路径的完整提示词正文；环境路径（CLI/技能文件路径取自本检出，工作区目录名含条目编号）与条目号本身在断言前剥离，剥离口径见用例文件头注释。

#### 正常流程

##### SC-01 分析提示词除环境路径外全文没有条目编号且条款完整

- 对应预期：EXPECT-02（验收条件 1、2）。
- 前置数据：一条已接受需求（lite 播种）。
- 真实入口操作：ui 分区——打开看板任务页 AI 分析模式，点「创建/开始一轮」（真实按钮触发 POST /api/refine/create），捕获响应中的 prompt（页面「复制调度提示词」同源）。
- 预期：响应 prompt 含 refine done 回执说明与规格映射条款（真实构建基线）；除环境路径与条目号外全文无完整单号；「该条目优先续跑 / 答案随续跑回传」条款保留（去编号不失句）。
- 独立观测：HTTP 响应载荷即生产提示词原文，非接口返回码单独成立。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testRefinePromptHasNoRuleItemIds"
}
```

##### SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整

- 对应预期：EXPECT-02（验收条件 1、2）。
- 前置数据：已计划条目、已收尾的种子执行记录（合法 runId 格式）、显式模型派发配置、Git 项目（真实初始提交，供工作区认领）。
- 真实入口操作：经执行详情「以新配置重试本项」的生产路由（POST /api/dispatch/codex/retry-item，测试进程经装配直调请求面对真实 serve 发起——深链入口已随 REQ-20261209-003 隐藏，按钮所在面板不可达）；调度器为条目认领并把执行者提示词落盘 runtime/dispatch/runs/<runId>/prompt.md。
- 预期：恰新建一份运行并落盘提示词（含条目号与认领/上报步骤基线）；除条目号与环境路径外全文无完整单号；「开源选型 / 优先复用成熟开源库」条款保留。
- 独立观测：运行账本 prompt.md 文件内容（启动执行器前落盘的真实产物），非 HTTP 返回值单独成立。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testDevWorkerPromptHasNoRuleItemIds"
}
```

#### 异常与护栏

- 提示词作为输入示例、参数占位的编号（如 cli-registry.mjs 的 `REQ-20260920-004` 占位示例）不算违规——`f_itemIdHits` 只认完整编号，占位写法（`<REQ-ID>`、`REQ-/BUG-`）不命中；护栏由登记用例的命中清单承载（改错位置会在失败信息里直接看到）。

### EXPECT-03 核验退回与拦截提示不含单号，且仍能照着改

登记位置：scripts/lib/refine-store.mjs:991（规格映射退回）、scripts/lib/refine-store.mjs:1106（完成核验退回）、scripts/lib/report-spec-mapping.mjs:60（上报试运行反馈）、scripts/state-guard.mjs:1240-1242（Git 提交拦截说明，3 个单号）。每段提示同时断言「不含单号」与「指引含义保留」两个方向。

#### 正常流程

##### SC-01 规格映射退回提示除条目号外全文没有单号且指明修法

- 对应预期：EXPECT-03（验收条件 1、2）。
- 前置数据：Git 项目里已领取的完善运行；登记引用与红灯样本齐备、编号与 README 不一致的用例文档。
- 真实入口操作：bin 分区——`atb refine done <RUN-ID> --summary …`（真实 CLI，工作区提交后按提交版核对）。
- 预期：非 0 退出；提示含「规格映射核验未通过」、点名不一致编号（SPEC-01）、给出以提交版 README 为准修订并重报的口径；提示全文除条目号外无完整单号。
- 独立观测：CLI 标准错误/标准输出全文；来源分支哈希不动由同文件护栏形态承接（本单不改判定逻辑）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testSpecMappingRejectMessage"
}
```

##### SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路

- 对应预期：EXPECT-03（验收条件 1、2）。
- 前置数据：同上世界；用例文档与规格一致，README 追加「待人工确认」节且 PEND 项缺结论字段。
- 真实入口操作：`atb refine done <RUN-ID> --summary …`。
- 预期：非 0 退出；提示含「完成核验未通过」、点名 PEND-1、列出三种出路（已答复／另立单／不处理）口径；全文除条目号外无完整单号。
- 独立观测：CLI 输出全文（映射核验在完成核验之后，本例先命中悬空项，位置由提示文字本身证实）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testPendingGateRejectMessage"
}
```

##### SC-03 上报映射退回反馈除条目号外全文没有单号且指引完整

- 对应预期：EXPECT-03（验收条件 1、2）。
- 前置数据：Git 项目已分析入库的条目；工作区用例文档只保留 SPEC-01 映射（缺 SPEC-02）。
- 真实入口操作：`atb report <ID> --dry-run`（只读试运行，工作区当前文档口径）。
- 预期：非 0 退出；反馈逐条列出「规格 SPEC-02 在用例文档没有对应条目」并给出以 README 规格为准补齐后重新上报的口径；反馈全文除条目号外无完整单号。
- 独立观测：CLI 输出全文；试运行无副作用（不写报告、不动状态与锁）由既有映射用例（dev-report-spec-mapping-req-20261201-003 SC-08）承接，本单不改判定。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/report-mapping-feedback-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testReportMappingFeedbackHasNoRuleItemIds"
}
```

##### SC-04 Git 提交拦截说明全文没有条目编号且通道指引完整

- 对应预期：EXPECT-03（验收条件 1、2）。
- 前置数据：看板项目世界（真盘临时目录里的守卫副本与传递依赖，插件根即项目根）。
- 真实入口操作：bin 分区 hooks 入口——按 hooks/hooks.json 声明的形态驱动守卫完整判定（node state-guard.mjs bash，stdin 喂宿主协议输入），Agent 侧执行 `git commit -m "流程外提交"`。
- 预期：守卫拦截（退出码 2）；说明含合规提交通道指引（自动提交／条目目录文档／根第一层发布文档／人工终端）与不受理形态；全文无完整单号（登记时通道说明带 3 个规则单号）。
- 独立观测：守卫进程退出码与 stderr 说明文本。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testCommitGuardHintHasNoItemIds"
}
```

### EXPECT-04 界面、设置页、命令行帮助与报错不含单号，要求直接写出

登记位置：scripts/web/i18n.js 两处词条、scripts/web/actions/settings.mjs:310（代创建描述）、scripts/atb.mjs 约 17 处（子命令用法与报错）、scripts/lib/core.mjs:862（非法流转）、scripts/lib/hold-states.mjs:161 与 scripts/lib/confirm-states.mjs:392（账本头部说明）。

#### 正常流程

##### SC-01 atb refine 子命令用法全文没有条目编号

- 对应预期：EXPECT-04（验收条件 2 的用法条目）。
- 前置数据：空看板（无前置数据）。
- 真实入口操作：`atb refine`（无子命令）与 `atb refine --help` 两种用法入口。
- 预期：退出码 0、输出用法主体（atb refine next 等命令行在位）；两种入口输出逐字相同；全文无完整单号（完善口径与 hold 条款行是登记位置）。
- 独立观测：CLI 标准输出全文。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testRefineUsageHasNoItemIds"
}
```

##### SC-02 子命令迁移提示报错与初始化输出全文没有条目编号

- 对应预期：EXPECT-04（验收条件 2 的报错条目；同时承载 EXPECT-06 的退出码护栏）。
- 前置数据：空看板世界（init 前移除骨架看板，走真实初始化路径）。
- 真实入口操作：依次执行 batch / test / commit which / summary / translate / docscheck / skillscheck / run receipt（缺参数）八个报错入口、init、new req、status 对新条目做非法流转（经人工终端通道触发，Agent 侧该操作被守卫拦截属守卫自身行为）。
- 预期：报错入口退出码 1 且输出非空、init/new 退出码 0、非法流转退出码 1 且带「非法流转」说明；全部输出合并（剥除动态创建的条目号后）无完整单号。
- 独立观测：各命令退出码与输出全文（退出码即「行为不变」的独立证据）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testCliErrorsHaveNoItemIds"
}
```

##### SC-03 设置页代创建需求描述全文没有条目编号且指引完整

- 对应预期：EXPECT-04（验收条件 1、3、4）。
- 前置数据：package.json 未配置 npm 发布（内存卷播种）。
- 真实入口操作：ui 分区——打开设置页上架目标面板，点选 NPM、点「创建需求条目」，捕获创建请求载荷与面板回执里的真实单号。
- 预期：恰一次 POST /api/new；载荷描述直接写清要配置 package.json 的 name 与 publishConfig.registry（指引含义基线）；标题与描述全文无出处单号；落盘条目 README 除条目自身编号（创建模板首行 `# <自身编号> <标题>` 的固定格式，见统计部分定稿修订说明）外无出处单号、状态文件真实创建。
- 独立观测：请求账本载荷 + 条目目录文件（README 与状态文件）双重事实。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testNpmCreateDescriptionHasNoItemIds"
}
```

##### SC-04 决策账本头部说明除条目号外全文没有单号

- 对应预期：EXPECT-04（验收条件 1 的账本条目）。
- 前置数据：一条已计划条目。
- 真实入口操作：`atb claim <ID>` 进入实施 → `atb hold declare <ID> --question … --reason …`。
- 预期：声明成功（退出码 0）；runtime/holds/decisions/<ID>.md 落盘且含条目标题行与机制说明；全文（剥条目号后）无完整单号。
- 独立观测：账本文件内容（生产渲染入口写盘）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testDecisionsLedgerHeaderHasNoItemIds"
}
```

##### SC-05 确认账本头部说明除条目号外全文没有单号

- 对应预期：EXPECT-04（验收条件 1 的账本条目）。
- 前置数据：一条已接受需求。
- 真实入口操作：`atb refine next` 领取 → `atb refine hold <RUN-ID> --reason … --question …`。
- 预期：声明成功（退出码 0）；runtime/confirms/confirmations/<ID>.md 落盘且含条目标题行与机制说明；全文（剥条目号后）无完整单号。
- 独立观测：账本文件内容（生产渲染入口写盘）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testConfirmationsLedgerHeaderHasNoItemIds"
}
```

### EXPECT-05 改到的界面词条中英文同步

登记位置：scripts/web/i18n.js:610（Codex 后台自动派发说明，中英各带单号）、scripts/web/i18n.js:3087（简报类型异常提示动态词条，中英各带单号）。词典为静态精确 EN 与动态 EN_DYNAMIC 两本，键与译文双侧扫描即覆盖「两侧同步更新」。

#### 正常流程

##### SC-SETTING-21 界面词典中英双侧全文无单号

- 对应预期：EXPECT-05（验收条件 1、2；关联 EXPECT-04 的界面文字条目）。
- 前置数据：一条需求条目（页面渲染基线）。
- 真实入口操作：ui 分区——打开真实看板需求页（serve + 浏览器导航，页面脚本加载词典生效）；词典经 scripts/tests/lib/i18n-page-script.mjs 的显式 Node 契约导入（与页面翻译引擎同一对象）。
- 预期：页面完成渲染（词典随页面脚本加载生效基线）；两本词典的每个键（中文原文）与每个值（英文译文）都搜不到完整单号——中英任一侧残留即失败，实现时两侧必须同步清理。
- 独立观测：词典对象（测试与页面共用同一实例，杜绝「测试查副本、运行时查主词典」分叉）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/i18n-toast.test.mjs",
  "method": "test_SC_SETTING_21_界面词典中英双侧全文无单号"
}
```

### EXPECT-06 只改文字，行为不变

豁免专用用例：理由——「行为不变」属护栏约束（不产生新行为），不设专用红灯；护栏证据由本轮新增用例附带承载：SC-02（cli-copy）断言八个报错入口退出码 1、init/new 退出码 0、非法流转退出码 1 且输出非空，SC-01（cli-copy）断言用法退出码 0 与两种入口输出逐字相同，SC-01～SC-04（EXPECT-03）断言退回/拦截路径退出码语义不变。开发实现时这些断言不得回退；同时「不在本单范围」的程序判定字符串（cron-tasks.mjs 去重标记、cli-registry.mjs 输入示例）不在任何扫描口径内，不会误伤。

### EXPECT-07 防再长出来的自动检查（待人工确认是否纳入）

豁免专用用例：理由——是否纳入本单由人工决定（README EXPECT-07 节），本轮按原登记文缺省口径「只做清理」推进、未落规格。若人工决定纳入：SC-PACK-01 的全量扫描已承担「回归时发现新长出来单号」的检测形态；守护级落点（lint 规则或守护脚本）的专用用例由开发阶段按当期决定补登记，本分析不预先虚构其行为。

## 遗留与建议（供人工知悉，本单不修）

- **与本单无关的既有红灯**：既有护栏 help-no-item-ids-req-20261207-005 的 SC-02（「说明段落全部消失，命令一条不少，共 107 行」）在本单任何改动之前已经红——dev 分支在本单改动前于主 USAGE 新增了 `atb loop mergeback` 与 `atb loop fulltest` 两行命令说明（主用法由 107 行变 109 行，断言报 `107 !== 109`）。本单对 scripts/atb.mjs 的 12 处改动均不在主 USAGE 区块（合入 dev 后的合并提交 8a6dd9ae 里已含那两行）。该护栏应按新行数由其归属单（REQ-20261207-005）或 USAGE 维护方另行修订，不在本单范围，本单也未改动该用例。
