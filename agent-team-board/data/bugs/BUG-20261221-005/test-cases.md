# 用例 — BUG-20261221-005 发布自动完成跳过条目的「补做完成」入口

## 用例统计

- 总数：6 例，全部为本单新行为的红灯用例（修复实现开始前有效红灯；引用解析、lint 与红灯由 `refine done` 核验，红灯点见下方「当前结果」）。
- 按预期行为分布（EXPECT 编号见条目 README「期望行为」）：
  - EXPECT-01（发布页展示跳过条目与原因）：SC-01，共 1 例。
  - EXPECT-02（残留收口后经发布页补做完成）：SC-02，共 1 例。
  - EXPECT-03（补做范围限定固化清单、跳过保守）：SC-03，共 1 例。
  - EXPECT-04（补做零发布动作）：SC-04，共 1 例。
  - EXPECT-05（入口只对发布成功的运行开放）：SC-02 覆盖「已成功可用」、SC-05 覆盖「未成功拒绝」，共 2 例（SC-02 主分组 EXPECT-02，跨 EXPECT 只计一次）。
  - EXPECT-06（界面文案中英文同步）：SC-06，共 1 例。
  - EXPECT-07（跳过原因提示与实际相符）：SC-03 承接（发布时与补做时的跳过原因断言各一），SC-02 附带补做后原因可见性；不另立用例。
- 测试文件与方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs`（分区 ui/build，真实入口为发布运行 HTTP 接口 `/api/build-publish/run/<id>/…` 与构建页发布页签；helper 链 `i_openBoard / i_openBuild → i_createPublishRemote/i_installPublishRemote → mgr.command('npm')` 沿真实调用装配）
  - SC-01 → `testReleasePaneShowsSkippedItems`
  - SC-02 → `testResidueCommittedRedoCompletesItem`
  - SC-03 → `testRedoScopeLimitedToFixedItems`
  - SC-04 → `testRedoPerformsNoReleaseActions`
  - SC-05 → `testRedoRejectedForUnsuccessfulRun`
  - SC-06 → `testNewCopyHasEnglishEntries`
- 当前结果（分析阶段，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-005`，2026-12-21）：6 例现红（全部为真实断言失败 ERR_ASSERTION，无装配问题、无等待超时），lint 见下方命令；修复实现后应转绿。
  - SC-01 红灯点：「发布页应直接列出被跳过的条目编号」——发布页当前渲染到「发布成功：v2.0.2 …」与「刷新」按钮为止，没有任何 autoDone 跳过信息，正是 EXPECT-01 缺口（夹具自身正常：成功提示、步骤清单都在页面上）。
  - SC-02 红灯点：「发布页应提供『补做完成』入口」按钮计数 0——此前基线断言全部通过（发布成功、条目停在已合入、跳过原因点名 notes-late.md），证明红在入口缺失而非夹具。
  - SC-03 红灯点：「发布跳过原因应指引发布页『补做完成』（EXPECT-07）」——实得原因仍是「……请先收口提交或人工核对移除后重试完成」；此前的发布成功、001 完成、005 待接受、跳过清单恰为 002/003、固化清单恰为 001/002/003 等基线断言均通过。红灯先落在 EXPECT-07 断言上；其后的补做接口断言（EXPECT-03 主体）在实现后接续验证（当前接口不存在，与 SC-04 同一拒绝形态）。
  - SC-04 红灯点：「补做接口应受理」实得 `400 {"error":"已发布，版本计划仅可查看；如需调整请新建版本"}`——请求在动作匹配前被「已发布写守卫」拦下，证实 design.md 方案里「`complete-skipped` 必须加入豁免清单」是必要改动；基线断言（发布成功、恰好上传一次、有远端推送）全部通过。
  - SC-05 红灯点：「拒绝原因应说明只有发布成功的运行才能补做」实得「未知构建发布操作」——拒绝发生但原因与本单要求的口径不符。
  - SC-06 红灯点：「界面词典应有词条『发布自动完成跳过的条目』的非空英文翻译」——词典无任何新词条。
- 执行与 lint 命令：
  - `node --test scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs`（当前 6 例全红；连续 3 轮红灯点一致）
  - `npm run lint`（0 错误 0 警告）
- 用例影响（按被改入口反查，逐条核查表见条目 design.md「用例影响与既有用例反查」；开发阶段配套项）：改 `i_completeItemOnRelease` 报错文案前须复跑 `board-residue-on-done-bug-20261210-006`（人工完成路径另一处文案，本单不改）；扩 `i_assertUnpublished` 豁免清单后须复跑 `build-published-lock-bug-20261216-020`（既有动作拦截口径不变）；`renderReleasePane` 追加面板后须复跑发布页既有 UI 用例（`release-skipped-npm`、`release-auto-refresh`、`release-info-tabs` 等，均按具体 locator 断言，无整页文本相等断言）；实现若抽共用逐条完成 helper 改动 `f_autoCompleteVersionItems` 行为路径，须复跑 `release-autodone-scope-bug-20261218-020` 全部用例。

## 具体用例

### EXPECT-01 发布页直接展示被跳过的条目与原因

对应 README 预期行为：发布成功且自动完成有跳过时，发布页签直接列出被跳过条目编号与跳过原因（含点名残留文件），不必翻运行记录文件。

#### 正常流程

##### SC-01 发布页展示被跳过条目与原因

- 前置数据：已发布版本（status published）与成功收尾的发布运行记录（种子直接写 run.json，`autoDone.skipped` 含条目 001、原因点名残留文档 notes-late.md；`autoDone.completed` 含条目 002），形态与真实运行记录一致。
- 真实入口操作：经构建页导航进入版本详情发布页签（`[data-step="release"]`），等发布数据加载完成（「发布成功：」提示出现）。
- 明确预期：发布页文本包含被跳过条目编号「REQ-20261001-001」与残留文件名「notes-late.md」。
- 独立观测：读渲染后的 `.bld-release-pane` 可见文本（用户真实所见），不是读运行记录文件反推。
- 环境边界：纯展示用例，不触发 git / npm 命令；运行记录按真实字段形状播种（steps、autoDone）。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testReleasePaneShowsSkippedItems`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testReleasePaneShowsSkippedItems"
}
```

### EXPECT-02 残留收口后可在发布页补做完成

对应 README 预期行为：被跳过条目的未提交文档收口提交后，点发布页「补做完成」，条目变为已完成、历史留痕「发布成功自动完成」并带版本号，补做结果记入运行记录、原发布跳过记录不变、面板收起。

#### 正常流程

##### SC-02 残留收口后经发布页补做完成

- 前置数据：条目 001 已合入、条目目录有未提交文档 notes-late.md；走完整发布（内存 Git + npm 打桩）：发布成功、条目被自动完成跳过（基线断言逐项确认该 Bug 场景成立）；随后 git 提交残留文档。
- 真实入口操作：浏览器进入发布页签 → 点「补做完成」按钮（页面按钮是本单交付的人工入口，不是直调接口）。
- 明确预期与独立观测：
  1. 条目状态文件变为 `done`（轮询落盘事实）；
  2. history 最后一条完成留痕 note 含「发布成功自动完成」与「v2.0.2」；
  3. 运行记录 `autoDoneRedo.completed` 含 001、原 `autoDone.skipped` 保持含 001（补做结果单独留痕）；
  4. 跳过面板收起（展示读最新补做结果）。
- 环境边界：残留文档写进内存卷条目目录（条目路径在 dev-clean 豁免清单内，不挡发布）；git 推送挂测试远端、npm test / view 打桩、pack 环境内建——与既有发布夹具同款，补做本身不应触碰这些边界。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testResidueCommittedRedoCompletesItem`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testResidueCommittedRedoCompletesItem"
}
```

### EXPECT-03 补做范围严格限定、跳过仍然保守

对应 README 预期行为：补做只处理固化清单内当前已合入的条目；已完成幂等跳过；残留仍在继续跳过并显示原因；固化范围外不动；原发布跳过记录不变；重复补做无副作用。

#### 正常流程

##### SC-03 补做范围限定固化清单且跳过保守

- 前置数据：计划条目 001（无残留，发布即完成）、002 与 003（各有未提交文档 notes-b.md / notes-c.md，发布被跳过且都在固化清单）、005（在计划里但发布时待接受，不进固化清单）、004（计划外，发布后才合入）；发布成功后提交 002 的残留、005 与 004 相继翻成已合入（下一版本在途形态）。
- 真实入口操作：POST `/api/build-publish/run/<id>/complete-skipped`，再重复调一次。
- 明确预期与独立观测：
  1. 补做结果 `autoDoneRedo.completed` 恰为 002，002 完成留痕带「发布成功自动完成」与版本号；
  2. 003 保持已合入，`autoDoneRedo.skipped` 里 003 的原因点名 notes-c.md 并指引「补做完成」（EXPECT-07）；
  3. 001 幂等跳过（原因含「幂等」）；005 / 004 保持已合入（不在固化清单，不流转）；
  4. 原 `autoDone` 两张清单原样；
  5. 重复补做 200 且 `completed` 为空、002 保持已完成。
- 判别力说明：005（计划成员、发布时未合入、补做时已合入）专门钉死「消费固化清单而非按当前状态重算范围」——若实现按落账口径重算，005 会被误完成；004 钉死计划外形态。
- 环境边界：与 SC-02 同款发布夹具；005 状态翻转为直接写状态文件（补做只读看板状态，不要求经过真实流转）。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testRedoScopeLimitedToFixedItems`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testRedoScopeLimitedToFixedItems"
}
```

### EXPECT-04 补做不重新执行任何发布动作

对应 README 预期行为：补做只写条目状态与运行记录，不重新合并、打标签、推送、上传。

#### 正常流程

##### SC-04 补做零发布动作

- 前置数据：条目 001 已合入带残留；package.json 带 `publishConfig.registry`，发布真实上传恰一次（npm publish 记账）；发布成功后收口残留。
- 真实入口操作：记录基线（远端推送笔数、npm publish 调用、`v2.0.2` 与 main 指向、动作清单快照）→ POST `complete-skipped`。
- 明确预期与独立观测：条目完成；推送笔数不变、上传次数不变、标签与 main 指向不变、动作清单（含每步时间戳）逐字节不变、运行状态仍为 succeeded。
- 环境边界：推送在测试远端记账（publish-remote）、上传在 npm 命令边界记账、标签与 main 用内存 git rev-parse 读真实指向——四个互相独立的观测面，任何重新发布动作都会在其中至少一个暴露。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testRedoPerformsNoReleaseActions`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testRedoPerformsNoReleaseActions"
}
```

### EXPECT-05 入口只对发布成功的运行开放

对应 README 预期行为：发布运行已成功时入口可用（EXPECT-05 正常面）；运行未成功时请求补做被明确拒绝并说明「只有发布成功的运行才能补做」。

#### 正常流程

##### SC-02 残留收口后经发布页补做完成（主分组 EXPECT-02）

「已成功的运行入口可用」由 SC-02 承接：发布运行成功收尾后按钮出现、点击生效。引用见 EXPECT-02 的 SC-02 代码引用块。

#### 异常流程

##### SC-05 未成功的运行拒绝补做

- 前置数据：草稿版本计划下挂一个失败收尾的发布运行记录（dev 全量测试失败，种子直接写 run.json）。
- 真实入口操作：POST `/api/build-publish/run/<id>/complete-skipped`。
- 明确预期：请求被拒绝（非成功响应），拒绝原因说明「发布成功」前提；被拒后运行记录保持失败不被误改。
- 环境边界：无 git / npm 交互；失败运行按真实字段形状播种。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testRedoRejectedForUnsuccessfulRun`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testRedoRejectedForUnsuccessfulRun"
}
```

### EXPECT-06 界面文案中英文同步

对应 README 预期行为：新增的跳过面板标题、说明文字、「补做完成」按钮与补做结果提示都在 i18n 词典同步中英文。

#### 正常流程

##### SC-06 新增界面文案中英文同步

- 前置数据：真实看板首页装配（ui 分区入口；词典随页面脚本加载）。
- 真实入口操作：经 Node 显式契约导入页面 i18n 层，读运行时同一词典对象（杜绝「测试查副本、运行时查主词典」分叉）。
- 明确预期：三条静态词条（面板标题、说明句、按钮「补做完成」）有非空且不等于原文的英文；补做结果提示「补做完成：完成 ◇ 个，仍跳过 ◇ 个」有带 `$1` / `$2` 两个插值的英文词条。跳过原因行是服务端数据，按既有口径不翻译，不在断言范围。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs` · `testNewCopyHasEnglishEntries`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs",
  "method": "testNewCopyHasEnglishEntries"
}
```

### EXPECT-07 跳过原因提示与实际相符

由 SC-02 / SC-03 承接：SC-03 断言发布时跳过原因（`autoDone.skipped`）与补做时跳过原因（`autoDoneRedo.skipped`）都指引「补做完成」、点名残留文件、不再只说「重试完成」；SC-02 的面板收起断言覆盖补做后清单随实际状态更新。不另立用例（当前红灯即落在 SC-03 的该断言上）。

## 场景登记

对象「被发布自动完成跳过的条目」的通道与关键场景逐条闭合（编号见 README「场景登记」）：

- SCEN-01 正常补做。（对应：EXPECT-01 EXPECT-02 EXPECT-05 SC-01 SC-02）
- SCEN-02 补做范围与保守跳过（含 EXPECT-07 的原因口径）。（对应：EXPECT-03 EXPECT-07 SC-03）
- SCEN-03 补做零发布动作。（对应：EXPECT-04 SC-04）
- SCEN-04 运行未成功时点补做。（对应：EXPECT-05 SC-05）
- SCEN-05 英文界面下的新面板。（对应：EXPECT-06 SC-06）
- SCEN-06 运行记录文件通道。（处置：UC-03）
- SCEN-07 等下一版本发布带走。（处置：UC-04）

## 未覆盖范围

- **UC-01 存量滞留条目（v2.0.2 的 9 条）的真实数据补做**：litenvi 内存世界无法复现那份真实看板数据；修复落地后由人工在真实看板对这 9 条直接使用新入口补做，即为真实验收。（结论：不列入登记用例。）
- **UC-02 版本计划条目页签的跳过状态展示**：验收允许「发布页或版本计划」二选一，本单选发布页（分析决定见 README）；条目页签保持只读清单。（结论：不处理。）
- **UC-03 SCEN-06 运行记录文件直读通道**：`autoDone` 落盘与运行详情接口为既有行为，本单只新增 `autoDoneRedo` 字段留痕；SC-01 / SC-03 已覆盖展示面读最新结果，文件直读是排障通道不做界面。（结论：不处理。）
- **UC-04 SCEN-07 下一版本发布自动带走**：既有行为（范围口径由 BUG-20261218-020 的用例守护），本单不改。（结论：不处理，既有用例承接。）
- **UC-05 终端命令入口**：不提供 atb 命令形态的补做入口（分析决定见 README）；发布页按钮即人工入口。（结论：不处理。）
