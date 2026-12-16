# BUG-20261216-003 用例清单（受影响既有用例的适配与回归验证）

本单不新增产品行为，交付物是修订 1 条既有用例（本仓 `scripts/tests/ui/build/build-publish.test.mjs` 的 SC-BUILD-PUBLISH-03）的等待与断言逻辑，让它匹配 BUG-20261215-009 之后的检查弹窗 DOM 契约并在当前代码上确定性通过。本文先说清修订影响与实测结果，再按预期行为逐项说明验证内容。执行环境：条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-003`（分支 `atb/BUG-20261216-003`，`npm install` 装配依赖后执行）。

## 用例统计

- **总数**：修订既有用例 1 条（SC-BUILD-PUBLISH-03，随其所在文件全量 10 例回归）；本单无新增行为用例、无占位用例、无删除用例。
- **按预期行为分布**：EXPECT-01 → SC-01（检查在途形态与防重断言修订）；EXPECT-02 → SC-02（放行后进入待确认，原断言保留）；EXPECT-03 → SC-03（适配后通过与范围不外溢，描述性核查条目）。
- **涉及文件与方法**：`scripts/tests/ui/build/build-publish.test.mjs` / `test_SC_BUILD_PUBLISH_03_检查在途防重与关闭保护`（唯一改动方法；文件内其余用例零改动）。
- **分区与入口记录**（按 test-entry 口径）：文件在 `scripts/tests/ui/` 分区；入口为 `uiTest.startup`（`atb serve` 经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配）+ 浏览器导航到 `127.0.0.1:{port}/`（`i_openBuild` 在其上选版本、进发布步）；helper 链：`build-publish.test.mjs` → `scripts/tests/lib/lite-build-util.mjs`（`i_openBuild`）→ `scripts/tests/lib/lite-board.mjs`（`i_openBoard`、`i_PROJECT_ROOT`、`i_BOARD_ROOT`）与 `scripts/tests/lib/publish-remote.mjs`（发布远端夹具），均沿实际调用计入。
- **修订口径**：预期 1 按 BUG-20261215-009 之后的 DOM 契约重写——先断 `#bldRelCancel` 禁用与占位主按钮（`#bldPublishWrap footer.modal-foot button.primary`）可见、文案「发布检查中…」且禁用（确认过渡态已真正呈现，避免否定断言在弹窗未渲染阶段假通过），再断 `#bldRelGo` 元素数量为 0（新契约回归护栏）；保留「发布主按钮显示『发布中…』」与「`from-build` 请求恰好 1 次」。预期 2（放行后 `#bldRelGo` 文本「确认发布」、`from-build` 仍 1 次）逐字保留。
- **用例影响与修订依据（逐条清单）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-PUBLISH-03 检查在途防重与关闭保护 | build-publish.test.mjs / `test_SC_BUILD_PUBLISH_03_检查在途防重与关闭保护` | EXPECT-01 / EXPECT-02 | 原预期 1 在「检查中」过渡态等待 `#bldRelGo` 变 disabled；BUG-20261215-009（提交 cdeb11ccb）后过渡态不渲染 `#bldRelGo`，断言等待 5 秒报 `element(s) not found`（合回 6c4e4e67 全量两轮稳定失败） | 修改：预期 1 换成「占位按钮可见禁用 + `#bldRelGo` 数量 0」的新契约断言（断言顺序先正后反）；预期 2 与其余输入、闸门装配逐字保留；无 skip/todo | `node --test --test-name-pattern "SC-BUILD-PUBLISH-03" scripts/tests/ui/build/build-publish.test.mjs`（修订前后各跑）+ 全文件 `node --test scripts/tests/ui/build/build-publish.test.mjs` 回归 3 轮 |
| 同文件其余用例（SC-01/02/04/05/06/07、主干矩阵 2 例、无主干错误 1 例） | 同上文件其余方法 | 无（核查项） | 无——它们对 `#bldRelGo` 的等待全部落在终态：`toHaveText('确认发布')`（确认终态）、发布执行态的禁用断言（该阶段仍渲染带 id 的禁用主按钮）、`toHaveCount(0)`/`#bldRelBack` 类失败终态；过渡态形态变更不触及 | 保留：零改动，随文件全量回归通过 | 同上（全文件 3 轮均含全部用例） |
| 全仓其余 `#bldRelGo` 引用（反查清单） | publish-writeback-plugin-manifests-bug-20261215-012 / publish-version-req-20261201-004 / publish-writeback-order-req-20261212-005（`#bldRelBack, #bldRelGo:not([disabled])` first().waitFor）；publish-npm-auth-bug-20261215-009（终态 waitFor + `toHaveCount(0)` 契约断言）；publish-npm-req-20261127-003（发布执行态禁用断言）；publish-* 其余（终态文本等待） | 无（核查项） | 无——反查依据：这些等待形态在过渡态下条件不满足会继续等待，恰好是新契约的预期行为；BUG-20261215-009 的用例按新契约编写 | 保留：零改动 | 合回后全量测试（6c4e4e67）连续两轮仅 SC-BUILD-PUBLISH-03 失败，与反查结论一致 |

- **无新行为红灯用例的原因（随 refine done 以 --no-red-tests 申报）**：本单不改业务源码，交付物是把既有用例的等待逻辑适配到已合入的 DOM 契约——修订后的用例对当前生产代码必须为绿（这正是验收标准），不存在「本单新行为的红灯用例」，因此不登记 code-ref-js 引用（用例与方法的可定位信息见上表与具体用例小节的纯文本引用）。红灯证据已在生产留痕：合回 dev 的全量测试（提交 6c4e4e67 起连续两轮）SC-BUILD-PUBLISH-03 失败日志，且本轮在未修订状态下按 README「复现步骤」命令稳定复现同一失败（Playwright expect `ERR_TEST_FAILURE`，非 `ERR_ASSERTION` 断言红灯形态；登记门槛只收有效断言红灯，该形态本就不可登记）。

### 执行记录（2026-12-16 分析轮实测）

| 场景 | 命令（工作区内执行） | 结果 |
| --- | --- | --- |
| 修订前基线：单跑被测用例 | `node --test --test-name-pattern "SC-BUILD-PUBLISH-03" scripts/tests/ui/build/build-publish.test.mjs` | 稳定复现：`expect(locator('#bldRelGo')).toBeDisabled()` 等待 5000ms 报 `element(s) not found`，用例失败退出码 1（与全量失败日志一致） |
| 修订后：被测用例单跑 | 同上命令 | 通过（1/1，退出码 0）；预期 1 新断言与预期 2 保留断言全部命中 |
| 修订后：全文件回归 | `node --test scripts/tests/ui/build/build-publish.test.mjs` 连跑 3 轮 | 每轮 10/10 通过、0 失败 |
| 静态检查 | `npm run lint`（`eslint . --max-warnings 0`，工作区内） | 退出码 0、0 错误 0 警告 |
| 改动范围核对 | `git status --short` / `git diff --stat` | 本单工作区差异仅 `scripts/tests/ui/build/build-publish.test.mjs`（SC-03 一条用例的断言与注释）+ 条目文档（README/design/test-cases/ui-demo），无业务源码、无 lint 规则改动 |

## 具体用例（按预期行为分组）

### EXPECT-01 检查在途时弹窗按新 DOM 契约呈现：主按钮不渲染、占位按钮与取消按钮禁用、防重复创建

> 原文：「`POST /api/build-publish/from-build` 的响应被挂起（检查在途）时，「发布前检查」过渡态弹窗应呈现：取消按钮（`#bldRelCancel`）禁用；占位主按钮「发布检查中…」禁用且**不携带 `bldRelGo` id**——`#bldRelGo` 元素数量为 0（BUG-20261215-009 的契约：主按钮只在检查终态出现，让按可见等待 `#bldRelGo` 的调用方不会误命中过渡态）；发布区主按钮显示「发布中…」；`from-build` 发布检查请求恰好创建 1 次。验收条件：修订后的 SC-BUILD-PUBLISH-03 预期 1 按上述断言逐项通过，且断言顺序先确认过渡态已呈现（占位按钮文案可见）再断 `#bldRelGo` 不存在，避免否定断言在弹窗未渲染阶段假通过。」

#### 正常流程（过渡态 = 闸门挂起的加载态）

##### SC-01 检查在途形态与防重断言（修订用例本体）

- 对应预期行为：EXPECT-01；前置：`f_openPublish` 夹具（九份发布文档 + 内存 Git main/dev + 发布远端），`POST /api/build-publish/from-build` 响应经故障闸门挂起；入口：真实页面（`atb serve` + 共享浏览器）选版本 → 发布步 → 点「发布」。
- 明确预期：`#bldRelCancel` 禁用；占位主按钮（`#bldPublishWrap footer.modal-foot button.primary`）可见、文案「发布检查中…」且禁用；`#bldRelGo` 元素数量 0；`[data-rel-publish]` 文本「发布中…」；`from-build` 请求恰好 1 次。
- 实际文件/方法：`scripts/tests/ui/build/build-publish.test.mjs` / `test_SC_BUILD_PUBLISH_03_检查在途防重与关闭保护`（预期 1 断言组）；本轮结果：修订后单跑通过（执行记录表）。

### EXPECT-02 检查响应放行后进入待确认终态：主按钮出现且为「确认发布」，检查不重复创建

> 原文：「放行挂起的检查响应后，弹窗应从过渡态进入「发布二次确认」终态：`#bldRelGo` 主按钮出现且文本为「确认发布」；`from-build` 请求仍只有 1 次（检查完成不重复创建）。原有业务保障不得改变：取消按钮在过渡态不可用、终态恢复可用；从「点发布」到「确认发布」之间没有任何一步跳过人工确认。验收条件：修订后的 SC-BUILD-PUBLISH-03 预期 2 断言通过（原断言保留）。」

#### 正常流程

##### SC-02 放行后进入待确认且不重复创建（原断言保留）

- 对应预期行为：EXPECT-02；前置：同 SC-01 的挂起态；操作：放行检查响应（`release()`）。
- 明确预期：`#bldRelGo` 出现且文本「确认发布」；`from-build` 请求仍恰好 1 次（检查完成不重复创建）。
- 实际文件/方法：`scripts/tests/ui/build/build-publish.test.mjs` / `test_SC_BUILD_PUBLISH_03_检查在途防重与关闭保护`（预期 2 断言组，逐字保留）；本轮结果：修订后单跑通过。

### EXPECT-03 SC-BUILD-PUBLISH-03 适配后通过，同文件其余用例与全量测试不受影响

> 原文：「适配只改 SC-BUILD-PUBLISH-03 的等待与断言逻辑，不回退 BUG-20261215-009 的产品形态、不动业务源码（`scripts/web/`、`scripts/lib/`）、不改 lint 规则。验收条件：该文件单跑全部用例通过（本轮修订后实测 3 轮全绿，见 test-cases.md 执行记录）；`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告；修订前该用例对当前代码的失败形态（Playwright expect 报 `ERR_TEST_FAILURE` 而非 `ERR_ASSERTION`）不构成本单可登记的红灯用例——目标行为已在生产代码实现，登记即绿灯，故随 refine done 以 `--no-red-tests` 申报。」

#### 正常流程

##### SC-03 适配通过与范围不外溢（描述性核查条目）

豁免专用用例：这条核对的是「适配本身通过且没有改出范围」，验证动作是被测文件全量执行、静态检查与差异对照，不对应新的产品行为——已实测：全文件 3 轮 10/10 通过（执行记录表）；`npm run lint` 0 错 0 警；`git diff` 范围仅该测试文件的 SC-03 一条用例（断言与注释）加条目文档；无 skip/todo/only；同文件其余 9 例与全仓其余 `#bldRelGo` 引用零改动（反查依据见用例统计表）。被测用例本体随 SC-01/SC-02 的单跑执行兜底。

## 场景登记

- **SCEN-01 检查请求在途（响应被挂起）时的弹窗形态与防重复创建**：用户点「发布」后检查未返回前的过渡态，验证取消禁用、占位按钮禁用、主按钮不渲染、请求只创建一次（对应：EXPECT-01 SC-01）。
- **SCEN-02 检查响应放行后进入待确认终态**：过渡态结束后弹窗推进到二次确认，主按钮出现且检查不重复创建，人工确认闸口保持（对应：EXPECT-02 SC-02）。
- **SCEN-03 适配后回归不外溢**：同文件其余用例与全仓 `#bldRelGo` 引用在形态变更后行为不变，修订后全文件与 lint 全绿（对应：EXPECT-03 SC-03）。

## 未覆盖范围

- **检查在途期间遮罩点击 / ESC 等关闭路径的用例覆盖**：核查确认这些路径由 `closePublishFlow` 的 `flow.busy` 守护（检查中不可关），行为正确且与本单形态变更无关（核查过程见 design.md 根因分析第 3 条）；现有用例未覆盖这些路径，属 BUG-20260928-002 时代即存在的覆盖空白，本单不扩测，如需补用例建议另行登记。
- **发布执行态（publishing）在 SC-BUILD-PUBLISH-03 内的独立断言**：执行态的防重与禁用已由同文件 SC-01（确认后禁用断言）与 publish-npm-req-20261127-003 等既有用例覆盖，本单不在 SC-03 内重复扩展。
- **BUG-20261215-009 用例与形态的联动回归**：该单用例（publish-npm-auth-bug-20261215-009.test.mjs）按新契约编写、不受本单影响，随其自身条目的待测试流程验证，不在本单重复执行（本轮全文件回归不含该文件）。
