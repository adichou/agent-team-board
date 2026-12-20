# 测试用例 — REQ-20261216-013 支持强制删除有条目工作区的条目

> TDD 流程：先在这里列出用例并跑红（本单新行为，红灯是预期状态），再实现代码跑绿。实现后的执行流水与结果归测试报告，这里记录用例与规格的映射、实际运行命令和当前红灯。

## 用例统计

本轮登记 **7 个待实现行为用例**（bin 分区 4 个、ui 分区 3 个），全部为真实入口的 Blackbox 断言红灯（`ERR_ASSERTION`），无占位、跳过或待办；另 **4 条守卫护栏**随 bin 文件运行、不登记（SPEC-04，全部当前绿灯：非待接受守卫、下属 Bug 守卫、Git 硬故障不绕过、无工作区等价普通删除）。本轮新增 7 例，修改 0 例、删除 0 例。

| 规格维度 | 登记用例 | 数量 | 实际文件 |
| --- | --- | --- | --- |
| SPEC-01 终端 `atb delete --force` 一次删净条目与工作区（正常流程） | SC-01、SC-02、SC-03、SC-04 | 4 | `scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs` |
| SPEC-02 看板删除接口支持 force 请求参数 | （复用 SC-05，见该条目的豁免说明） | 0（复用） | 同 SC-05 的 `scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` |
| SPEC-03 「无法删除」对话框提供强制删除入口与危险二次确认（界面） | SC-05、SC-06、SC-07 | 3 | `scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` |
| SPEC-04 强制删除不放宽其余约束（异常流程） | 无红灯用例（行为保持类规格，由 4 条护栏看护） | 0（护栏） | `scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs`（护栏方法，不登记） |

### 测试入口与装配（atb/no-undeclared-entry-in-test）

- **bin 分区**（`scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs`）：helper 链 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs` → `installed-atb.mjs` 经模拟 npm 安装取得 `atb` 命令）→ `agent.run/call/json` → litenvi-node `lite-child_process` + `lite-cmd-node` 真实执行 `atb.mjs`（`delete --force` / `refine next` / `refine release` / `refine done` / `claim` / `status` / `show` 子命令）。环境边界：`lite-fs` 内存卷（排除本仓库与 litenvi 包目录）、`t_installGit` 内存 Git（支持 `worktree remove` 并按真实 Git 语义识别 `--force`）、`t_installOs`；`t_mock` / `t_inject` 均在 `t.after` 中清理。工作区路径取自 `atb show --json` 的 `worktree` 字段，不写死目录约定。
- **ui 分区**（`scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs`）：helper 链 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）→ 启动 uiTest.startup 约定的 `scripts/atb.mjs serve` → liteBrowser 经真实 loopback socket 导航首页 → `i_lane` 进入「待接受」档位。工作区同样经 `i_createMockAgent` 走真实 `refine next` / `refine release` 创建与停放，人工驳回回待接受后在工作区留一个未跟踪草稿（删除必被拦），页面只读不造状态；断言用 `node:assert`，页面事实先经 `expect.poll`（`f_eventually`，最多 3 秒）等到再断言，行为未实现时产生断言红灯而非等待超时；强制请求的 `force` 参数与服务端 200 从请求账本（`fixture.requests`）独立观测。

### 用例影响与修订依据

先读了受影响入口的既有用例再下结论：本单只新增「显式声明放弃工作区内容」的强制路径，默认（不带 force）路径一行代码不改——REQ-20261126-005 的全部既有用例（`delete-worktree-req-20261126-005` 的 bin 与 ui 两份）输入、预期与副作用均不受影响，不修改；`requirements-edit.test.mjs` 的 SC-REQ-EDIT-08、`requirements-lifecycle.test.mjs` 的 SC-REQ-LIFE-04 删除的都是没有工作区记录的条目，同样不受影响。规格与用例的逐项映射：SC-01～SC-04 对应 SPEC-01（三种被拦现场 + Bug 同口径），SC-05～SC-07 对应 SPEC-03（入口、二次确认、取消、双语文案；SC-05 同时端到端核对 SPEC-02 的请求参数与响应），SPEC-04 由 4 条护栏看护、不登记红灯。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 未提交改动 --force 一次删净 | bin 文件 / `testForceDeletesDirtyWorktree` | 新增 SPEC-01（未提交改动分支） | 输入：待接受条目带未提交改动的工作区；预期从「阻止」变为「一次删净并标注强制」 | 新增：核心异常放行 | `node --test scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs` |
| SC-02 未合入独有提交 --force 一次删净 | bin 文件 / `testForceDeletesUniqueCommits` | 新增 SPEC-01（独有提交分支） | 输入：书签分支带未合入分析产出；预期放弃提交、分支直接删除 | 新增：异常放行 | 同上 |
| SC-03 目录无效 --force 连残留删净 | bin 文件 / `testForceDeletesInvalidWorktreeDir` | 新增 SPEC-01（目录无效分支） | 输入：`.git` 指针失效 + 残留文件；预期连残留一起删除并清掉遗留分支与记录 | 新增：异常放行 | 同上 |
| SC-04 Bug 条目 --force 同口径 | bin 文件 / `testBugForceDeletesDirtyWorktree` | 新增 SPEC-01（Bug 同口径） | 输入：独立 Bug 带未提交改动的工作区；预期同 SC-01 | 新增：类型覆盖 | 同上 |
| SC-05 强制删除入口与二次确认后一次删净 | ui 文件 / `testForceDeleteFromBlockedDialog` | 新增 SPEC-03（入口 + 二次确认）+ SPEC-02（force 参数与 200） | 输入：被拦对话框点强制删除并确认；预期请求带 `force:true`、现场全清、成功提示 | 新增：页面入口与端到端 | `node --test scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` |
| SC-06 取消强制删除现场原样 | ui 文件 / `testForceConfirmCancelKeepsScene` | 新增 SPEC-03（取消分支） | 输入：二次确认框点取消；预期不发请求、现场原样、入口恢复 | 新增：危险操作的退出路径 | 同上 |
| SC-07 英文文案 | ui 文件 / `testForceDeleteEnglishTexts` | 新增 SPEC-03 双语 | 输入：英文界面走完整强制流程；预期按钮 / 标题 / 正文 / 提示全英文 | 新增：i18n（BUG-20260912-001） | 同上 |
| （不登记）护栏：非待接受 + force 仍拒绝 | bin 文件 / `testForceDoesNotBypassStatusGuard` | SPEC-04 状态守卫 | 输入：开发中条目 `--force`；预期拒绝、现场原样 | 新增护栏，当前绿灯 | 随 bin 命令运行 |
| （不登记）护栏：下属 Bug + force 仍拒绝 | bin 文件 / `testForceDoesNotBypassChildBugGuard` | SPEC-04 下属 Bug 守卫 | 输入：带下属 Bug 的需求 `--force`；预期拒绝、工作区原样 | 新增护栏，当前绿灯 | 随 bin 命令运行 |
| （不登记）护栏：Git 硬故障 + force 仍阻止 | bin 文件 / `testForceStillBlocksOnGitFailure` | SPEC-04 Git 故障不绕过 | 输入：注入 `git worktree` 失败后 `--force`；预期仍阻止、带回 Git 原文 | 新增护栏，当前绿灯 | 随 bin 命令运行 |
| （不登记）护栏：无工作区 + force 等价普通删除 | bin 文件 / `testForceWithoutWorktreeDeletesNormally` | SPEC-04 无工作区情形 | 输入：无工作区条目 `--force`；预期删除成功、留痕提交 | 新增护栏，当前绿灯 | 随 bin 命令运行 |
| （不修改）REQ-20261126-005 bin/ui 全部既有用例 | `delete-worktree-req-20261126-005.test.mjs`（两份） | 默认路径行为不变 | 不带 force 的删除核对、四种阻止与重试流程不变 | 保留：核查后确认不受影响 | 既有命令 |
| （不修改）SC-REQ-EDIT-08 / SC-REQ-LIFE-04 | `requirements-edit.test.mjs` / `requirements-lifecycle.test.mjs` | 无工作区删除行为不变 | 输入无工作区条目，预期不变 | 保留：核查后确认不受影响 | 既有命令 |

### 当前红灯（分析阶段实测，2026-12-16）

- bin 文件：`# pass 4 / # fail 4`——SC-01～SC-04 全部 `failureType: testCodeFailure`、`code: 'ERR_ASSERTION'`；4 条护栏通过。首处红灯例：SC-01 的 `--force 应跳过内容级核对完成删除`（现状 `--force` 被忽略、删除被「未提交改动」拦下退出非零，`1 !== 0`）；SC-02、SC-03 分别被「独有提交」「目录无效」拦下，形态相同。
- ui 文件：`# pass 0 / # fail 3`——SC-05～SC-07 全部 `code: 'ERR_ASSERTION'`，红灯位置一致：`「无法删除」对话框应提供「强制删除」入口`（现状被拦对话框只有复制与关闭按钮，`[data-delete-force]` 不存在）。
- lint：`npx eslint --max-warnings 0 scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` 退出码 0（0 错误 0 警告）。

### 未覆盖范围

- SPEC-02 的 409 分支（不带 force 被拦时回应 `blocked.reason` 与 `blocked.path`）沿用 REQ-20261126-005 SC-11 的既有断言，本单不改其行为，未重复造例；`force: true` 下的 200 响应由 SC-05 覆盖。
- 强制删除成功后「需人工检查」测试文件清单、留痕提交被 Git 拒绝等旁路反馈沿用既有口径（REQ-20260923-004 / BUG-20261124-002），本单不触碰，未新增用例。
- 网页端强制删除在途的忙态与防重复（`data-delete-busy`）沿用既有机制（REQ-20261126-005 SC-13 的同一路径），未重复造例。
- 本单无定时、取消与超时新契约（强制清理为同步 Git / 文件操作）；服务端并发删除竞态未单独造例，页面侧重复提交由既有机制看护。

## 具体用例

### SPEC-01 终端 `atb delete --force` 一次删净条目与工作区

终端 `atb delete <编号> --force` 对待接受条目执行强制删除——工作区里有未提交改动（丢弃）、工作分支或书签分支上有未合入目标分支的独有提交（放弃提交、直接删分支）、或目录已无效（连同其中的残留文件一起删掉）都不再拦截；条目目录、状态文件、工作区目录、工作分支、书签分支、工作区记录一次删净。原有删除行为不变的部分照旧——恰好一条 `doc: 删除待接受条目 <编号>` 留痕提交、测试文件清理口径不变；输出第一行说明是强制删除（含「已强制删除」字样），清理了工作区时照旧给出「已清理关联工作区」与路径。Bug 条目同口径。

#### 正常流程

##### SC-01 未提交改动的条目 --force 一次删净（CLI）

前置：内存卷项目声明 litenvi 依赖；已接受需求经真实 `refine next` 领取（创建工作区）→ 在工作区改一份已跟踪文档、留一个未跟踪文件 → `refine release` 时注入停放提交被拒（改动保持未提交）→ 人工驳回回待接受。基线核对：条目待接受、工作区里有 `?? notes.txt`。

操作：`atb delete <ID> --force`。预期：退出 0；输出含「已强制删除」与工作区路径；工作区目录、工作分支 `atb/<ID>`、书签分支 `atb/parked/<ID>`、`runtime/workspaces/<ID>.json`、条目目录与状态文件全部消失；dev 恰好只新增一条删除留痕提交。独立观测：文件系统存在性、`rev-parse --verify --quiet` 引用退出码、`git log` 提交序列。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs","method":"testForceDeletesDirtyWorktree"}
```

##### SC-02 有未合入独有提交的条目 --force 一次删净（CLI）

前置：同 SC-01 流程，但领取后在工作区写分析用例、补文档并交无红灯回执（改动被停放提交到工作分支与书签分支），驳回回待接受；基线核对：工作区干净、书签分支不在 dev 的祖先链上。

操作：`atb delete <ID> --force`。预期：同 SC-01——退出 0、输出标明强制并给出路径、四样全清、只新增一条留痕；书签分支上的独有提交随分支删除一并放弃，不要求合入。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs","method":"testForceDeletesUniqueCommits"}
```

##### SC-03 目录无效的条目 --force 连残留一起删净（CLI）

前置：同 SC-01 的干净流程（工作区干净、无独有提交）驳回回待接受后，手工删掉工作区的 `.git` 指针文件并留一个 `leftover.txt`（目录还在但不再是有效工作区）。

操作：`atb delete <ID> --force`。预期：同 SC-01——四样全清之外，无效目录连同残留文件一起消失，遗留的工作分支与书签分支、工作区记录一并清掉。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs","method":"testForceDeletesInvalidWorktreeDir"}
```

##### SC-04 Bug 条目 --force 一次删净（CLI）

前置：独立 Bug 走与 SC-01 相同的领取—留改动—驳回流程。

操作：`atb delete <BUG-ID> --force`。预期：同 SC-01——退出 0、输出标明强制、Bug 条目目录与状态文件删除，工作区四样全清，dev 只新增一条删除留痕。

```code-ref-js
{"path":"scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs","method":"testBugForceDeletesDirtyWorktree"}
```

### SPEC-02 看板删除接口支持 force 请求参数

`DELETE /api/item/<编号>` 请求体支持 JSON `{"force": true}`——服务端把它传给同一条删除实现，行为与终端 `--force` 完全一致；不带该参数（或非 `true`）时维持现状：内容级核对不过以 409 回应并带回 `blocked.reason` 与 `blocked.path`。强制成功回应 200，数据结构与今天一致（removed / manual / worktree / gitCommit）。

豁免专用用例：接口契约由 SPEC-03 条目内的 SC-05 端到端覆盖（该用例从页面发起强制删除，直接断言第二条删除请求体带 `force:true`、服务端回应 200、条目与工作区事实全清），不另设专用用例。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs","method":"testForceDeleteFromBlockedDialog"}
```

### SPEC-03 「无法删除」对话框提供强制删除入口与危险二次确认

看板网页端被工作区核对阻止（409）时弹出的「无法删除 <编号>」对话框（`data-delete-blocked`）新增一个危险按钮「强制删除」（标记 `data-delete-force`），排在「复制工作区路径」之后、「关闭」之前；原有原因说明、路径展示、复制按钮与指引保持不变。点「强制删除」弹出危险确认框（标记 `data-delete-force-confirm`）：标题「强制删除 <编号>？」，正文说明将丢弃工作区里的全部未提交改动与未合入目标分支的提交、整个工作区目录连同条目一并删除且不可恢复；确认按钮「强制删除」（危险样式），取消按钮「取消」。确认后发出带 `force: true` 的删除请求，成功反馈与普通删除一致（toast「已删除 <编号>，已清理关联工作区」）；取消则不发请求、现场原样。文案中英文同步维护在 `scripts/web/i18n.js`。

#### 正常流程

##### SC-05 强制删除入口与二次确认后带 force 一次删净（页面）

前置：与 SC-01 同源的待接受带工作区条目，工作区留一个未提交草稿；页面在「待接受」档位。

操作：点卡片「删除」并确认 → 读「无法删除」对话框 → 点「强制删除」→ 读二次确认框（标题、后果说明）→ 点「强制删除」。预期：对话框出现 `[data-delete-force]` 入口；二次确认框 `[data-delete-force-confirm]` 标题为「强制删除 <ID>？」、正文含「丢弃」与「不可恢复」；确认后第二条 `DELETE /api/item/<ID>` 请求体带 `force:true` 且服务端 200（请求账本独立观测）；卡片消失，条目目录、状态文件、工作区目录（含草稿）、工作分支、书签分支、记录全部消失；toast 含「已删除 <ID>」与「已清理关联工作区」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs","method":"testForceDeleteFromBlockedDialog"}
```

#### 异常流程

##### SC-06 取消强制删除后现场原样（页面）

前置：同 SC-05 走到「无法删除」对话框并点「强制删除」。

操作：在二次确认框点「取消」。预期：删除请求仍只有被拦的那一条（请求账本观测）；二次确认框与「无法删除」对话框都关闭；条目状态、条目目录、工作区目录、草稿与记录原样，卡片还在，删除入口恢复可用。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs","method":"testForceConfirmCancelKeepsScene"}
```

##### SC-07 英文界面显示强制删除英文文案（页面）

前置：同 SC-05 的带草稿条目；点顶栏切到英文界面。

操作：走「删除 → 被拦 → Force delete → 二次确认 → Force delete」。预期：「无法删除」对话框的强制删除按钮是 `Force delete`；二次确认框标题 `Force delete <ID>?`、正文含 `discards` 与 `cannot be undone`；确认后删除成功，toast 含 `separate workspace removed`，工作区目录删除。

```code-ref-js
{"path":"scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs","method":"testForceDeleteEnglishTexts"}
```

### SPEC-04 强制删除不放宽其余约束

强制只豁免工作区的三类内容级核对（未提交改动、独有提交、目录无效），其余约束在 `--force` / `force: true` 下全部照旧：非待接受条目照旧拒绝且不动现场；需求还有下属 Bug 时照旧先拒绝、不触碰工作区；Git 清理命令仍然失败时照旧阻止（`git-failed`，强制不绕过 Git 硬故障，反馈带回 Git 错误原文）；看板仓库里拟清理测试文件有未提交改动时照旧阻止（该核对与条目工作区无关）；不带 force 时四种拦截与现场保留行为与现状完全一致；没有工作区记录的条目 `--force` 等价普通删除。

豁免专用用例：本规格约束的是「强制不放宽既有守卫」的保持类行为，全部由 bin 文件内 4 条护栏用例看护（`testForceDoesNotBypassStatusGuard` / `testForceDoesNotBypassChildBugGuard` / `testForceStillBlocksOnGitFailure` / `testForceWithoutWorktreeDeletesNormally`，当前绿灯，不属新行为红灯用例），本轮不登记红灯；开发阶段补登记引用块（不改用例本身），用例数量统计不变（护栏不计入 7 个新行为用例）。
