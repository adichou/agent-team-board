# 测试用例 — BUG-20261204-009 文档右键的讨论菜单无法打开

## 用例统计

共 16 个可执行用例：首轮 6 个（SC-01～SC-06，红灯用例，文件 `scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs`）+ QA 补充 10 个（SC-07～SC-16，文件 `scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs`），没有占位用例。

**QA 补充（2026-12-06，第三次补用例，只增不改）**：对照 README 规格与头脑风暴新增 10 例——不选文字按落点块取行范围（SC-07）、段内部分选区与列表选区（SC-08）、全部收起通道与重复右键（SC-09）、视口贴边内收（SC-10）、图片放行（SC-11）、Bug 详情与两种 Bug 路径（SC-12）、用例页签文件名（SC-13）、降级复制成功（SC-14）、切页签收起（SC-15）、工作区与看板目录不串源（SC-16）。QA 实测 7 绿 3 红：红灯是 SC-08、SC-10、SC-13（各自红灯内容见用例说明与回执问题），均与删除前实现行为一致，属规格与既有实现之间的差异，待人工确认。下方「未覆盖范围」里原先列的贴边内收、Bug 路径矩阵、Bug 详情右键、窗口 resize 收起四项已由 SC-10、SC-12、SC-09 承接。

**当前红绿（首次分析，2026-12-05，修复未实现）**：6 例全红，失败全部是 `ERR_ASSERTION` 断言红灯（没有超时、挂起或装配错误）。红因全部是本缺陷本身——右键处理函数在 `scripts/web/app.js:2970` 调用已被 REQ-20261201-005（提交 3d417870）删除的 `docContextAvailable`，同步抛 TypeError，自定义菜单不出现：SC-01/02/03/05/06 红在「菜单项计数 0 ≠ 1」（右键后菜单从未出现；菜单宽限等待由 `f_menuCountWithGrace` 承担，判定一律由 assert 完成），SC-04 红在零报错断言（实际捕获 `f_applicationActions(...).app.docContextAvailable is not a function`）。所有红灯都发生在页面装配、抽屉打开、页签切换、选区构造全部成功之后，是行为红灯，不是装配问题。

**重新分析修订（2026-12-06，开发交回后的第二轮）**：开发已按删除前实现把五段函数与 `.doc-ctx-menu` 样式恢复在工作区（另修复 cases 页签剥掉首标题导致的行偏移，见 SC-05），实现不再改动，本轮只修订用例与文档。两处修订：

1. **SC-03 期望值修正（用例侧笔误）**：原用例把 fenceDoc 数组下标当成了物理行号，写成「围栏第 6–9 行、代码第 7–8 行」，与本单规格「引用行号必须等于所选代码在源文件里的真实行号」矛盾；按本文件 `f_lineOf` 口径（indexOf + 1，SC-02 用同一口径推导描述段第 5 行且绿）推导，种子围栏实际在源文件第 7–10 行、代码在第 8–9 行，恢复实现输出「第 8–9 行」是正确行为。已把 SC-03 测试文件内的断言值（lineLabel）与用例文字改为「第 8–9 行」；test-cases.md 的 code-ref-js 引用块原文逐字未动，不算新登记。
2. **锚点用例裁定**：首轮影响表写「保留不改」的三条既有用例（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）已被 BUG-20261204-005（test 提交 0e084db1）物理删除，其删除依据（「右键入口属讨论模块、已随模块取消」）正是本单 README 已裁定作废的前提。裁定：不物理恢复（恢复等于改写 BUG-20261204-005 的交付边界，且本单实现已恢复、对当前实现新登记的用例只可能是绿例，进不了红灯登记），其覆盖意图由本单 SC-01～06 承接；已知缺口（Bug 详情右键出菜单无直接用例）见影响表裁定说明，作为文档说明留给后续条目。

修订后实测（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009`）：`node --test --test-name-pattern "SC-03 围栏内选区行号按围栏修正" scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` → 1 例通过；全文件 `node --test scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` → 6 例 6 绿（约 2.7 秒）；`npx eslint scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs --max-warnings 0` → 0 错误 0 警告。修复已恢复，绿是本轮预期终态；开发阶段会正式跑绿上报。

**测试入口**：文件归 UI 分区。`i_openReqBoard` → `i_openBoard` 运行清单 `bin.atb` 指向的 `scripts/atb.mjs serve`，浏览器进入首页 `http://127.0.0.1:{port}/`。helper 链：`i_openReqBoard`、`i_boardData`、`i_item`、`i_readState`（lite-board.mjs）→ `i_createMockAgent`（mock-agent.mjs，SC-05 经真实 CLI 认领出工作区）→ `i_lane`、`i_openItem`、`i_drawerTab`、`i_SEL`（req-selectors.mjs）→ 文件内私有 `f_menu` / `f_menuItem`（role=menu / menuitem「💬 讨论」）、`f_selectAll`（Range 选区）、`f_watchPageErrors`（pageerror 观测）、`f_lineOf`（由种子文档物理行推导期望行号，不经业务函数）、`f_expectedBoardRef`（删除前逐字格式模板）。环境边界只动剪贴板权限与复制故障注入（`t_mock` 口径注入、finally 恢复），不 Mock 自研业务步骤。

| 预期行为 | 用例 | 文件 / 方法 | 首轮红绿（2026-12-05，修复未实现） |
| --- | --- | --- | --- |
| EXPECT-01 菜单弹出、fixed 浮层、Esc 收起、零报错 | SC-01 | doc-ctx-menu-bug-20261204-009.test.mjs / testDocTabContextMenuOpensWithoutPageError | 红（菜单项计数 0 ≠ 1，ERR_ASSERTION） |
| EXPECT-02 引用逐字等于删除前格式、成功提示、零写请求 | SC-02 | 同文件 / testCopyDocReferenceFormatAndFeedback | 红（菜单项计数 0 ≠ 1，ERR_ASSERTION） |
| EXPECT-02 围栏内选区行号修正 | SC-03 | 同文件 / testFenceSelectionLineNumbers | 红（菜单项计数 0 ≠ 1，ERR_ASSERTION）；第二轮修订期望为真实行号第 8–9 行后已绿（2026-12-06，见上方修订说明） |
| EXPECT-03 工作区引用指向工作区并带讨论要求 | SC-05 | 同文件 / testWorktreeReferencePointsToWorktree | 红（菜单项计数 0 ≠ 1，ERR_ASSERTION；其前置断言——真实认领、工作区文档可见——均已通过） |
| EXPECT-04 页签失配与链接右键放行、零报错 | SC-04 | 同文件 / testMismatchAndLinkPassthroughWithoutError | 红（零报错断言捕获 docContextAvailable TypeError，ERR_ASSERTION） |
| EXPECT-05 复制失败降级手动复制、恢复后可重试 | SC-06 | 同文件 / testCopyFailureFallsBackToManualCopy | 红（菜单项计数 0 ≠ 1，ERR_ASSERTION） |

本轮执行命令（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009`）：

1. `node --test scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` → 6 例：0 通过 / 6 失败，失败全部 `ERR_ASSERTION`（失败点见上表），整文件约 12 秒。说明：菜单是否出现的等待由文件内 `f_menuCountWithGrace` 承担——最多 2 秒宽限等待，随后读取计数交用例本体 `assert` 判定；等待只给宽限不产生超时失败，红灯是断言红灯。宽限取 2 秒对「菜单随右键同步弹出」这一行为足够（缺省 30 秒等待会让红灯例各挂满 30 秒，拖垮整文件核验时限，且不改变断言内容）。
2. `npx eslint scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs --max-warnings 0` → 0 错误 0 警告。
3. 既有锚点复核（首轮记录；这三条已于 2026-12-05 随 BUG-20261204-005 物理删除，第二轮无从执行，见影响表裁定）：`node --test --test-name-pattern="SC-REQ-DETAIL-09|SC-REQ-DETAIL-15" scripts/tests/ui/requirements/requirements-detail.test.mjs` → 2 例红；`node --test --test-name-pattern="SC-48" scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` → 1 例红（都红在「💬 讨论」菜单项不出现，与本单缺陷同因）。

### 用例影响（既有用例）

核查范围：全测试目录检索「💬 讨论 / doc-ctx-menu / onDocCtxMenu / copyDocumentReference / buildDocRef / docContextAvailable」，命中除本单新文件外共三个既有文件，逐一读用例本体确认影响：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-DETAIL-09 文档右键复制讨论引用（REQ-20261021-001 / REQ-20261031-004 / BUG-20260915-012） | `scripts/tests/ui/requirements/requirements-detail.test.mjs` · `test_SC_REQ_DETAIL_09_文档右键复制讨论引用` | EXPECT-01、EXPECT-02 | 无——它断言的就是恢复后的行为（菜单项出现、剪贴板含单号/README 路径/所选原文、末尾单 LF、菜单关闭、状态不变） | **已随 BUG-20261204-005 移除，不物理恢复**：test 提交 0e084db1 按「右键入口属讨论模块、已随模块取消」删除该用例，该前提已被本单 README 裁定作废，但用例属 BUG-20261204-005 的交付边界，本单不回改别单交付；覆盖意图由本单 SC-01（菜单弹出/浮层/收起）+ SC-02（复制格式与反馈）承接 | 不适用（已删除） |
| SC-REQ-DETAIL-15 Bug 文档右键菜单与页签失配放行（REQ-20261031-004） | 同上文件 · `test_SC_REQ_DETAIL_15_Bug_文档右键菜单与页签失配放行` | EXPECT-01、EXPECT-04 | 无——断言 Bug 文档右键出菜单、信息页签失配不放行，与恢复后行为一致 | **已随 BUG-20261204-005 移除，不物理恢复**：同上；「页签失配放行」半段由本单 SC-04 承接，「Bug 文档右键出菜单」半段暂无直接承接例（已知缺口，见下方裁定说明） | 不适用（已删除） |
| SC-48 讨论提示词包含工作区和用例文档路径（REQ-20261125-005） | `scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testDiscussionPromptPointsToWorktree` | EXPECT-03 | 无——断言工作区文档右键复制出的提示词含工作区路径、工作区文档路径与「写回该工作区」，与恢复后行为一致 | **已随 BUG-20261204-005 移除，不物理恢复**：同上；本单 SC-05 以逐字全文断言加严覆盖同一行为 | 不适用（已删除） |
| SC-REQ-DOC-01/02/03（讨论引用块行号/选区/路径矩阵） | `scripts/tests/ui/requirements/requirements-document-rules.test.mjs`（三例已随 REQ-20261201-005 删除，现仅存文件头说明） | EXPECT-01～04 | 该三条用例覆盖的行号/选区/路径矩阵行为，本单以 SC-02（段落选区 + 逐字格式）、SC-03（围栏行号）、SC-05（工作区路径）重新登记承接 | **不恢复旧例**：其删除依据「右键入口不复存在」对本入口被本 Bug 推翻，但旧例的断言矩阵已由本单新例按当前文档结构重写；文件头说明已在开发恢复实现时一并更正（改称由本单 SC-01～06 承接，工作区未提交改动，随本单收口提交） | 不适用（已删除） |

**锚点裁定与已知缺口（2026-12-06 重新分析）**：三条锚点用例的删除依据正是本单已裁定作废的前提，但它们已属 BUG-20261204-005（fix 773f78ea / test 0e084db1）的物理交付，本单恢复它们等于改写别单交付边界；且本单实现已在工作区恢复，对当前实现新登记的用例只可能是绿例，进不了「登记必红」的分析门槛——故裁定不物理恢复，覆盖意图由本单 SC-01～06 承接（本单已重新实现菜单功能，新用例完整覆盖需求详情右键的弹出、复制、工作区、放行与降级行为）。**已知缺口**：Bug 详情抽屉文档页签右键出菜单（EXPECT-04「Bug 详情与需求详情同口径」的后半句）本单新例未直接覆盖——用例装配全部走需求详情，SC-04 只测失配/链接放行两分支。实现是同一段 `app.js` 右键链路、菜单渲染不区分条目类型，风险低；该缺口作为文档说明由后续条目承接，本单不新登记红灯用例。

除上述文件外，`requirements-document-rules.test.mjs` 现存的 SC-REQ-DOC-04/05（演示链接、截图灯箱）不碰右键菜单，不受影响。

## 具体用例

### EXPECT-01 文档页签右键弹出自定义菜单，页面零报错

对应 README「预期行为 · EXPECT-01」原文：

> - **前置环境**：需求或 Bug 详情抽屉已打开，活动页签是文档页签（说明 / 设计 / 用例 / 测试报告等，即抽屉正在渲染一份文档）。
> - **操作**：在文档渲染区内右键（选中或不选中文字均可，落点是有行号标注的段落/围栏/列表块）。
> - **预期结果**：出现自定义菜单（`role="menu"`），内含唯一菜单项「💬 讨论」；菜单是固定定位浮层（`position: fixed`，面板底色、边框、圆角、阴影，层级盖过抽屉），出现在鼠标附近且完整落在视口内（贴近右缘/下缘时自动内收）；整个过程页面不产生任何错误（控制台无 TypeError）；条目数据、文档内容、磁盘文件都不变。
> - **收起通道（恢复原有行为，不得丢失）**：菜单打开后，按 Esc、点击菜单外部任意处、滚动（含文档区滚动）、改变视口大小，都会关闭菜单且不执行复制；在另一处再次右键时旧菜单关闭、新菜单位置跟随。

#### 正常流程

##### SC-01 文档页签右键弹出讨论菜单且零页面报错

对应 EXPECT-01。前置数据：一个待接受需求 REQ-20261001-001（默认种子 README），剪贴板预置旧内容作基线。入口：需求列表打开详情 → 切「说明」（README.md）页签 → 在描述段落上右键。

预期与观测：`role=menuitem`「💬 讨论」计数为 1（现状 0）；`.doc-ctx-menu` 容器计算样式 `position` 为 `fixed`（样式块随 3d417870 被删，须恢复）；菜单有可见 boundingBox；按 Esc 后菜单计数 0 且剪贴板仍为预置旧内容（收起不执行复制）；`pageerror` 观测数组全程为空（现状捕获 `f_applicationActions(...).app.docContextAvailable is not a function`）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testDocTabContextMenuOpensWithoutPageError"}
```

##### SC-09 点外部、滚动、视口变化都收起菜单且重复右键不叠加

对应 EXPECT-01「收起通道」。前置数据：60 段正文的长文档（抽屉正文区可滚动），剪贴板预置旧内容。入口：依次「一处右键 → 另一处右键 → 点抽屉标题 → 右键后在文档上滚滚轮 → 右键后把视口改成 1100×800」。

预期与观测：每次收起后 `role=menu` 计数 0；重复右键时 `role=menu` 始终只有 1 个且外框位置随新落点变化；全部操作后剪贴板仍是「复制前的旧内容」（收起不复制）；`pageerror` 观测数组为空。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testCloseChannelsAndReopenFollows"}
```

##### SC-10 菜单贴近视口右下缘时内收且距边至少 8px

对应 EXPECT-01「完整落在视口内（贴近右缘/下缘时自动内收）」与界面设计「距边至少 8px」。前置数据：视口 900×700，默认种子 README。入口：在描述段落上按视口右缘、下缘各留 2px 的坐标触发右键。

预期与观测：菜单出现，外框与视口右、下、左、上四边的距离都不小于 8px。QA 实测红灯：右缘、下缘距离只有 2px（内收只是把菜单右下角对到鼠标点，没有再留 8px），见回执问题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testViewportEdgeInsetKeepsEightPixelMargin"}
```

##### SC-15 菜单打开时切换页签会收起且不复制

对应 EXPECT-01「菜单打开后的状态不残留」。前置数据：默认种子 README，剪贴板预置旧内容。入口：说明页签右键出菜单 → 点「基本信息」页签 → 回说明页签再右键 → Esc。

预期与观测：切页签后 `role=menu` 计数 0、剪贴板仍是旧内容；回来再右键菜单计数 1，Esc 后 0；全程 `pageerror` 为空。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testTabSwitchClosesMenuWithoutCopy"}
```

### EXPECT-02 点击「💬 讨论」复制文档引用，格式与删除前逐字一致

对应 README「预期行为 · EXPECT-02」原文（含格式块与代码围栏选择、反馈两条）：

> - **预期结果**：剪贴板得到引用全文，格式为（有选中文字时按所选行范围；未选中时按落点块的行范围）：
>
>   ```
>   【文档讨论引用】
>   <条目号> / <文件名> 第 X 行
>   文档：<文档磁盘路径>
>   原文：
>   <所选文字>
>
>   【讨论要求】请在本轮及后续讨论中遵守：
>   1. 围绕上方引用（文档路径 + 源码行范围）展开讨论与修改。
>   2. 每轮回答中如需修改相关文件：修改完成后同轮同步执行 git commit，不留未提交改动。
>   3. commit message 须包含：条目单号（如 <条目号>）、本轮用户问题摘要、本轮回答（改动）摘要。
>   4. 每轮回答回显本轮 commit log 与 commit 号（短哈希即可）。
>   ```
>
>   行范围跨行时写「第 X–Y 行」；末尾**恰一个换行**（粘贴后光标已在新行，不叠空行）；「原文：」独立一行、所选文字从下一行开始，仅在有选中文字时出现。文档路径按条目形态取真实磁盘位置：独立需求 `agent-team-board/data/requirements/<ID>/<文件>`；归属需求的 Bug `…/requirements/<父需求ID>/bugs/<ID>/<文件>`；独立 Bug `agent-team-board/data/bugs/<ID>/<文件>`（有项目根时拼成绝对路径）。文件名是页签背后的实际 Markdown 文件（如用例页签写 test-cases.md），不是页签显示名。
> - **代码围栏内选择**：行号按围栏修正——渲染出的代码文本不含首尾围栏行，引用行号必须等于所选代码在源文件里的真实行号。
> - **反馈**：复制成功后提示「已复制 引用：<文件名> <行范围>」，菜单关闭；条目状态、文档内容不变，全程无业务写请求。

#### 正常流程

##### SC-02 复制引用逐字等于删除前格式且反馈正确

对应 EXPECT-02。前置数据：待接受需求（默认种子 README，描述段在物理第 5 行，行号期望由种子内容推导），剪贴板预置「复制前的旧内容」。入口：详情 README 页签 → Range 选中描述段全文 → 右键 → 点「💬 讨论」。

预期与观测：剪贴板逐字等于删除前格式（`f_expectedBoardRef` 模板：头部两行 + 文档绝对路径 + 「原文：」独立行 + 所选文字 + 空行 + 通用【讨论要求】四条，末尾恰一个 LF）；提示条 `#toast` 含「已复制 引用：README.md 第 5 行」；菜单关闭；条目状态仍为 submitted；`f.requests('POST', /./)` 为 0。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testCopyDocReferenceFormatAndFeedback"}
```

##### SC-03 围栏内选区行号按围栏修正

对应 EXPECT-02「代码围栏内选择」。前置数据：README 第 7–10 行为 ```javascript 围栏、代码在第 8–9 行（种子内容固定。2026-12-06 修订：首轮误把 fenceDoc 数组下标当物理行号，写成「围栏第 6–9 行、代码在第 7–8 行」；按 `f_lineOf` 口径 indexOf + 1 推导得真实行号，与本单规格「引用行号必须等于所选代码在源文件里的真实行号」一致，引用块原文未动、不算新登记）。入口：详情 README 页签 → 选中围栏全文 → 右键 → 点「💬 讨论」。

预期与观测：剪贴板逐字等于删除前格式且行范围为「第 8–9 行」（不是围栏块的 7–10）——`docSelLines` 的围栏偏移（渲染文本不含首尾围栏行）恢复。修订后实测绿（命令与结果见统计部分第二轮记录）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testFenceSelectionLineNumbers"}
```

##### SC-07 不选文字右键按落点块取行范围且不带原文

对应 EXPECT-02「未选中时按落点块的行范围」与「原文仅在选中文字时出现」。前置数据：多块文档（第 3 行二级标题、第 5–6 行两行段落、第 8–9 行列表）。入口：清掉选区，分别在三处右键并点「💬 讨论」。

预期与观测：引用第二行依次为「<条目号> / README.md 第 3 行」「…第 5–6 行」「…第 8–9 行」；全文没有「原文：」行；提示「已复制 引用：README.md <行范围>」；逐字等于删除前格式。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testNoSelectionUsesBlockRangeWithoutQuote"}
```

##### SC-08 段内部分选区与列表选区的行范围

对应 EXPECT-02「有选中文字时按所选行范围」。前置数据：同 SC-07 的多块文档。入口①：在第 5–6 行的两行段落里，从第 5 行中间选到段落末尾；入口②：全选第 8–9 行的列表块。

预期与观测：①行范围为「第 5–6 行」（选区跨两行），原文为所选文字；②行范围为整块「第 8–9 行」，原文含「项目一」「项目二」，原文与讨论要求段之间空一行。QA 实测红灯：入口①引用写成「第 5 行」——段落里的换行在渲染后不是换行符，行数按 1 行算，见回执问题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testPartialParagraphAndListSelection"}
```

##### SC-12 Bug 详情右键出菜单且独立与归属两种路径正确

对应 EXPECT-02「文档路径按条目形态取真实磁盘位置」与 EXPECT-04「Bug 详情与需求详情同口径」。前置数据：一个独立 Bug、一个归属需求的 Bug。入口：分别在 Bug 详情的说明页签选中描述右键点「💬 讨论」。

预期与观测：独立 Bug 的「文档：」为 `agent-team-board/data/bugs/<ID>/README.md`；归属 Bug 为 `agent-team-board/data/requirements/<父需求ID>/bugs/<ID>/README.md`；行号为描述所在行；逐字等于删除前格式；提示「已复制 引用：README.md 第 5 行」；全程 `pageerror` 为空。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testBugDrawerReferencePathMatrix"}
```

##### SC-13 用例页签引用写 test-cases.md 且行号不偏移

对应 EXPECT-02「文件名是页签背后的实际 Markdown 文件，不是页签显示名」。前置数据：看板目录里带 test-cases.md（第 3 行「用例正文甲」）的需求。入口：切「测试用例」页签，选中「用例正文甲」右键点「💬 讨论」。

预期与观测：剪贴板引用第二行为「<条目号> / test-cases.md 第 3 行」、路径以 test-cases.md 结尾、原文为所选正文；成功提示为「已复制 引用：test-cases.md 第 3 行」。QA 实测红灯：剪贴板引用正确，但提示条写成「已复制 引用：cases 第 3 行」（页签内部键，既不是文件名也不是页签显示名），见回执问题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testCasesTabUsesRealFileNameAndLine"}
```

### EXPECT-03 工作区来源的文档引用指向工作区并带讨论要求

对应 README「预期行为 · EXPECT-03」原文：

> - **前置环境**：条目已被认领、存在有效工作区，抽屉文档来自工作区（如认领后在工作区新建的 test-cases.md）。
> - **操作**：在该工作区文档上选中文字右键，点「💬 讨论」。
> - **预期结果**：在 EXPECT-02 格式基础上，`文档：` 行指向**工作区内**的文档路径，紧随其后多两行 `工作区：<工作区根路径>`、`工作区文档：<工作区内文档路径>`，且末尾的【讨论要求】段换成工作区专用版（一段话）：「【讨论要求】以该工作区里的代码和文档为准。若上方引用来自看板目录，先在工作区文档核对对应段落；确认后的修改写回该工作区，由条目流程统一停放或收口。」看板目录与工作区两边内容不同时，引用的路径和「原文」取当前显示的那一边，不串源。

#### 正常流程

##### SC-05 工作区文档引用指向工作区并带讨论要求

对应 EXPECT-03。前置数据：planned 条目经模拟 Agent 走真实 CLI `claim` 认领出工作区（`atb show --json` 取 worktree.path），在工作区条目目录写 test-cases.md（独有正文）；不写看板目录同名文档。入口：推进轮询 → 开发中档打开详情 → 切「测试用例」（cases）页签 → 选中工作区正文 → 右键 → 点「💬 讨论」。

预期与观测：剪贴板逐字等于工作区版引用全文——`文档：`/`工作区：`/`工作区文档：` 三行都指向工作区、「原文：」独立行、末尾为工作区专用【讨论要求】一段话、恰一个尾 LF；看板目录同名文件不落盘（引用只读）。SC-48（REQ-20261125-005）以包含性断言覆盖同一行为，本例用逐字全文加严。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testWorktreeReferencePointsToWorktree"}
```

##### SC-16 工作区与看板目录两边内容不同时引用不串源

对应 EXPECT-03「看板目录与工作区两边内容不同时，引用的路径和原文取当前显示的那一边」。前置数据：planned 条目经真实 CLI 认领出工作区，工作区说明正文与看板目录不同。入口：默认的工作区说明上复制 → 点「切回看板目录」后在看板说明上复制 → 再切回工作区复制。

预期与观测：工作区侧「文档：」「工作区文档：」是工作区路径、原文是工作区正文；看板侧「文档：」是看板目录路径、原文是看板正文，仍带「工作区：」「工作区文档：」两行与工作区专用讨论要求（删除前实现口径：条目有工作区即带）；再切回工作区后引用与第一次逐字相同。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testWorktreeAndBoardSourcesNotMixed"}
```

### EXPECT-04 页签失配与特殊目标放行原生菜单，全程零报错

对应 README「预期行为 · EXPECT-04」原文：

> - **前置环境**：详情抽屉已打开。
> - **操作与预期结果**（每组操作下自定义菜单都不出现、页面无任何错误、原生右键能力不被阻止）：
>   - 在「基本信息」等非文档页签里右键——当前页签不是文档，放行；
>   - 在文档页签里右键链接或图片——复制链接 / 新标签打开 / 存图等原生能力保留；
>   - 右键落点在无行号标注的区域（渲染占位、配对失准区）——放行。
> - Bug 详情与需求详情同口径；不因页签失配、链接/图片、占位区而报任何页面错误。

#### 正常流程

##### SC-04 页签失配与链接右键放行原生且零报错

对应 EXPECT-04。前置数据：README 含 `[演示](./ui-demo.html)` 演示链接的条目。入口：①详情「基本信息」页签信息区右键；②切 README 页签右键文档内链接，Esc 收起。

预期与观测：两组操作下 `role=menuitem`「💬 讨论」计数均为 0（现状信息页签本就为 0，链接右键现也放行原生——但报错）；`pageerror` 观测数组为空（现状捕获 docContextAvailable TypeError——报错发生在 `preventDefault` 之前，原生菜单反而弹出）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testMismatchAndLinkPassthroughWithoutError"}
```

##### SC-11 图片右键放行原生且不阻止默认行为

对应 EXPECT-04「在文档页签里右键链接或图片——原生能力保留」。前置数据：README 第 17 行是真实 PNG 图片（看板目录 attachments 下落盘）。入口：先在图片上右键，再在正文段落上右键。

预期与观测：图片右键后「💬 讨论」计数 0，且页面没有阻止 contextmenu 默认行为（原生菜单可弹出）；正文右键后菜单计数 1 且默认行为被阻止（原生与自定义互斥）；Esc 收起；全程 `pageerror` 为空。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testImageRightClickPassesThrough"}
```

### EXPECT-05 自动复制失败时降级为手动复制弹窗，可恢复后重试

对应 README「预期行为 · EXPECT-05」原文：

> - **前置环境**：菜单已打开；浏览器拒绝写剪贴板（`navigator.clipboard.writeText` 抛错），且 `execCommand` 降级复制也失败。
> - **操作**：点「💬 讨论」；之后恢复剪贴板可用，重新右键 → 再点「💬 讨论」。
> - **预期结果**：失败时提示「自动复制失败，请在弹出的文本框中手动复制」（错误态提示），并弹出「手动复制讨论引用」弹窗：只读文本框内是完整引用全文且自动全选（等宽字体便于核对行号），点「关闭」可关闭弹窗；剪贴板原有内容不被部分改写。恢复后重试走 EXPECT-02 成功路径，提示「已复制 引用：…」。

#### 异常流程

##### SC-06 复制失败降级手动复制且恢复后可重试

对应 EXPECT-05。前置数据：同 SC-02（默认种子 README，剪贴板预置旧内容）。环境注入：菜单打开后 `writeText` 抛 `NotAllowedError`、`execCommand('copy')` 恒 false（`t_mock` 口径 defineProperty 注入，finally 经 restore 句柄撤销）。操作：故障期间点「💬 讨论」→ 核对降级反馈 → 关弹窗 → 撤销故障 → 重新选中右键再点「💬 讨论」。

预期与观测：提示条含「自动复制失败，请在弹出的文本框中手动复制」；`.modal.confirm-box` 弹窗可见、标题「手动复制讨论引用」、textarea 只读且值逐字等于引用全文（自动全选）；剪贴板仍是「复制前的旧内容」；点「关闭」后弹窗与右键菜单都移除；恢复后重试剪贴板换成引用全文且提示「已复制 引用：README.md 第 5 行」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs","method":"testCopyFailureFallsBackToManualCopy"}
```

##### SC-14 首选复制被拒但降级复制成功时按成功处理

对应 EXPECT-05「两条复制通道都失败才降级手动复制」的另一半。前置数据：默认种子 README，剪贴板预置旧内容。环境注入：只让 `navigator.clipboard.writeText` 抛 `NotAllowedError`，`execCommand('copy')` 保持浏览器原生；finally 撤销。操作：选中描述右键点「💬 讨论」。

预期与观测：提示「已复制 引用：README.md 第 5 行」；不弹「手动复制讨论引用」框；剪贴板换成引用全文；撤销后 `writeText` 回到原型方法。

```code-ref-js
{"path":"scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs","method":"testFallbackCopySuccessIsReportedAsCopied"}
```

## 未覆盖范围

- 视口贴边内收的精确坐标断言（菜单贴近右缘/下缘时距边 ≥ 8px）：SC-01 只断言 fixed 定位与可见尺寸，坐标内收属 JS 布局细节，未单独立例；如需可另补窄视口用例。
- 归属需求的 Bug（parent 三态路径）与独立 Bug 的引用路径矩阵：SC-02 只覆盖独立需求路径形态，`docRefPath` 的另外两态（归属需求 Bug / 独立 Bug 路径）未在本单新例中断言。修复后如需补齐，可在 SC-05 的装配上派生 Bug 条目变体。
- Bug 详情抽屉文档页签右键出菜单：本单用例全部走需求详情装配，SC-04 只测失配/链接放行两分支，未直接右键 Bug 条目文档。曾断言该行为的 SC-REQ-DETAIL-15 已随 BUG-20261204-005 删除（裁定见影响表），本单不新登记红灯用例（实现已恢复，新登记只可能是绿例）；缺口作为文档说明由后续条目承接。
- 触屏/长按等非鼠标右键入口、菜单打开期间的窗口 resize 收起：属既有收起通道分支，未被本单用例覆盖。
