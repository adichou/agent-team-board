# 设计 — BUG-20261217-027 依赖库调试开关只反映保存的设置，不检测磁盘：npm install 把链接换回后页面仍显示打开

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-004（依赖库本地调试模式）；BUG-20261217-020（把显示逻辑改成「保存为打开，或目录是链接」）。

REQ-20261216-004 初版的开关直接取任务设置 `depDebug.deps`。BUG-20261217-020 为了解决「链接还在、开关却显示关闭、没有入口再关」的死局，在 `scripts/lib/dep-debug.mjs` 的 `i_depDebugView` 里加了「或目录是本地链接」：

```js
const isDebugOf = (name) => depDebug.deps[name] === true || f_isLinkedPackage(projectRoot, name);
```

「或」只堵了一个方向：保存为关闭而链接还在时，显示打开。反方向没有堵：保存为打开而链接已经不在时，仍然显示打开。本单把显示的依据改成磁盘。

## 根因分析

开关显示用的是「保存的意图」，不是「磁盘的事实」。两者会在三种情况下脱节，而且都不经过看板：

- 在项目根手动执行 `npm install`（本次实测的来源：为了让合回前的依赖一致性检查通过）。
- 手动执行 `npm install --no-save <目录>` 链接了一个设置里没打开的库（BUG-20261217-020 已经覆盖这个方向）。
- `git checkout` 切分支后 `node_modules` 被别的工作区同步改写。

只要「保存的意图」还参与显示，脱节就会发生。`node_modules/<库名>` 是不是符号链接是唯一可靠的事实，而且检测成本很低（一次 `lstat`）。

## 方案

### 显示：Node 栈只认磁盘

`i_depDebugView` 里 Node 栈的 `debug` 改为只看目录：

```js
const isDebugOf = (name) => f_isLinkedPackage(projectRoot, name);
```

- 每次 `GET /api/dep-debug/list` 都现算，不加缓存。页面在打开面板时和每次保存后都会重新拉清单（现有行为，BUG-20261217-022 已把保存后的重识别做成固定步骤），所以「每次打开都主动检测一次」由现有的拉取时机自然满足；分析阶段要核对页面有没有别的地方缓存了旧的 `debug` 值（结论见下节）。
- `atb deps list --json` 用的是同一个函数，自动同口径。

### 页面实现核对结论（2026-12-18 分析轮，读 `scripts/web/app.js` 依赖库调试面板现行实现）

勾选框承担「回显 + 打算」两个角色的方案成立，无需改页面数据流；结论分三点：

- **哪些地方读 `debug` 字段**：只有两处。① `f_depDebugRowsHtml` 渲染每行时按 `row.debug` 决定勾选框 `checked`；② 保存处理把清单各行当前的 `row.debug` 汇总成 `deps` 提交给 `POST /api/dep-debug/apply`。`row.debug` 的初值来自清单接口（显示口径），用户勾选 / 取消勾选经 `f_setDepDebugDraft` 直接改写 `row.debug`——改写之后它就是「打算」草稿，两个角色共用同一个字段，天然衔接。
- **有没有缓存旧值**：面板模型 `depDebugSettings.list` 保存上一次清单结果，但每次面板激活（`f_activateDepDebugPanel`）、点「刷新」（`#depRefresh`）、保存前后（保存处理与 finally）都会调 `f_loadDepDebugList`，它无条件重新发 `GET /api/dep-debug/list` 并整体替换 `d.list`——旧数据只在请求在途的瞬间继续展示（防止闪烁，属预期行为），没有按时间或按操作跳过拉取的缓存逻辑。全文件搜了一遍，`state.tasks.settings.depDebug` 只被 `f_initDepParentDirDraft` 用来回显父目录，开关显示没有任何地方直接读保存的设置。所以显示改服务端一处即可，页面没有第二处要改。
- **保存后「打算」怎么带回**：保存处理先把当前各行 `row.debug` 按库名快照成 `draft`，再重新拉清单（父目录可能改过、识别结果会变），然后按库名把 `draft` 逐行写回新清单（新清单里没有的库不参与），最后把**所有识别到开发目录的库**（不管用户动没动）连同勾选状态一起提交 apply。也就是说：改完显示口径后，页面对每个库都会显式表态——显示关闭的库提交的是显式 `false`，不是「没提到」。

第三点直接决定应用侧的改法，见下节。

### 应用：没有表态的库跟随磁盘，不跟随保存的记录

`i_applyDepDebug` 现在对「本次没提到」的库，用保存的记录决定要不要保持链接：

```js
const wanted = (dep) => (Object.hasOwn(desired, dep.name) ? desired[dep.name] : saved[dep.name] === true);
```

如果显示改成只认磁盘、这里不改，会出现一个副作用：任务设置里残留「打开」、磁盘上没有链接时，用户只保存父目录（没碰勾选），保存也会把这个库重新链接上。所以同步改成：没提到的库跟随磁盘状态（是链接就保持，不是就不动），保存的记录不再作为「想打开」的依据。

**分析轮补充（读页面保存实现后发现的方案调整点）**：光改 `wanted` 还不够，要关闭的清单 `offNode` 同步去掉「保存记为打开」这一半条件：

```js
// 现状：残留的「打开」记录会让 offNode 命中没链接的库，触发一次不必要的无参数 npm install
const offNode = nodeDeps.filter((d) => !wanted(d) && (saved[d.name] === true || f_isLinkedPackage(projectRoot, d.name)));
// 改为：是否需要「关闭」只看磁盘——是链接才需要换回，保存的记录不再参与
const offNode = nodeDeps.filter((d) => !wanted(d) && f_isLinkedPackage(projectRoot, d.name));
```

理由：页面对每个识别到开发目录的库都显式表态（上一节第三点），显示口径改后，残留「打开」、磁盘无链接的库会以显式 `false` 进来——若 `offNode` 仍认 `saved === true`，EXPECT-05 的场景（只改父目录不碰勾选并保存）还是会跑一次无参数 `npm install`。BUG-20261217-020 要堵的方向（链接在、设置记为关闭，得有入口再关）由磁盘那一半条件覆盖，不受影响。`wanted` 对没提到的库按栈区分：Node 栈跟随磁盘（`f_isLinkedPackage`），SwiftPM 栈维持跟随保存记录（EXPECT-06 口径不变）。

`onNode`（要打开的库）不用改：认 `wanted && devDir`，与保存记录无关。回读校验与整批不落盘的逻辑不变。

保存的记录仍然写（`i_saveTaskSettings`），保留最近一次的意图，供日志与排查看，但不再驱动显示和应用。分析轮已核对 `atb deps debug <库名> --on/--off` 与 `POST /api/dep-debug/toggle` 这两个单库入口在新口径下的行为：它们只对一个库表态，其余库跟随磁盘——磁盘上已链接的库会被同一条命令带上不再被冲掉（比现状多堵一个「外部链接被冲掉」的口子），其余结果和原来一致。一个小提示交给开发：`atb deps debug <库名> --off` 对「磁盘上没链接」的库会变成零命令的直接成功，成功文案里的机制名（现状固定拼 `npm install`）建议如实反映「无需执行命令」，是否改文案由开发定，用例不断言这句。

### SwiftPM 栈

不变。`swift package edit` 不产生 `node_modules` 链接，链接判定对它不适用，继续只认任务设置。页面上 SwiftPM 库的开关语义与 Node 库不同这一点，在设置页说明文字里补一句。

**开源选型（REQ-20260909-015）**：本单只改既有判定逻辑与一句说明文案，不新增第三方库，无 licenses.md。评估过用 npm 的 `ls --link` 或 `read-package-tree` 取链接状态：要起子进程或引 npm 内部模块，比一次 `lstat` 重得多，不采用。

## 风险与边界

- **显示与保存的记录不再一一对应。** 保存的记录里是「打开」、磁盘上没有链接时，页面显示关闭。这是本单要的效果，但 `runtime/tasks/settings.json` 的内容会和页面不一致，排查看文件时要注意。
- **需求 REQ-20261216-004 的一些用例断言的是「保存后任务设置里记为 true」**，这些断言不变（保存仍然写记录）；断言「页面开关显示打开」的用例要先确认目录确实是链接。分析阶段逐条反查。
- **目录是链接但指向的不是父目录下识别到的开发目录**（比如链接到别处）：按「是链接」算打开。链接目标是否是预期的开发目录，本单不校验。
- **`node_modules` 不存在或不可读**：按「不是链接」处理，显示关闭，不报错。
- **未识别到开发目录、但磁盘上有外部链接的库**：页面勾选框禁用、不参与 apply 提交；apply 执行 npm 时 npm 会把它换回普通目录，显示随下一次拉清单如实变回关闭。这是既有边界（`onNode` 要求识别到开发目录），本单不扩大范围，显示如实即可。
- 文案改动涉及 `scripts/web/i18n.js`，中英文同步（BUG-20260912-001）：设置页机制说明补一句「开关显示按 node_modules 实际状态检测」，新增词条随既有说明句同键补英文。

## 实施记录（2026-12-18 开发轮）

### 改动文件

- `scripts/lib/dep-debug.mjs`：`i_depDebugView` 的 Node 栈 `debug` 只看磁盘（`f_isLinkedPackage`），保存记录不再参与显示，SwiftPM 行为不变；`i_applyDepDebug` 的 `wanted` 对没提到的库按栈取默认（Node 跟随磁盘链接状态、SwiftPM 沿用保存记录），`offNode` 去掉 `saved === true` 条件只看磁盘；`i_setDepDebug` 返回值补 `applied`（本次是否真的为该库执行了机制命令）。头注释与函数注释同步改口径。
- `scripts/atb.mjs`：`atb deps debug` 成功文案按 `applied` 如实标注——磁盘已是要的状态时显示「磁盘已是要的状态，无需执行命令」，不虚报 `npm install` / `swift package end-edit`（采纳方案节的「小提示」建议；无用例断言这句）。
- `scripts/server.mjs`：`/api/dep-debug/toggle` 路由注释同步「零命令直接成功」口径，代码逻辑零改动。
- `scripts/web/app.js`：设置页「依赖库调试」机制说明整句补口径——「开关勾选状态按 node_modules 里的实际链接状态检测（Node 栈），显示的是磁盘实际状态；SwiftPM 库不产生链接，开关仍按任务设置里保存的意图显示。」页面数据流零改动（清单接口的回显即磁盘事实，分析轮核对结论成立）。既有页面用例断言的 `npm install --no-save` 字样保留在句首，不受影响。
- `scripts/web/i18n.js`：机制说明整句同一键更新英文翻译，中英同步。
- `eslint.config.mjs` 无改动：新页面用例只用 Playwright 定位器与 `expect.poll`，不直接使用 `document` / `Node` 等页面全局，无需放行。

### 口径变化（含保存记录的落盘值）

- 显示：Node 栈 `debug` = `node_modules/<库名>` 是否符号链接，与任务设置完全脱钩；SwiftPM 仍只认任务设置。
- 应用：没表态的 Node 库跟随磁盘（是链接 → 并入同一条 install --no-save 保持，不是 → 不动）；要关闭的清单只看磁盘（是链接且不想要才算），残留「打开」记录不再触发无参数 `npm install`。SwiftPM 的 `wanted` 默认值与 `offSwift` 口径不变。
- 保存记录落盘值：仍只写「本次落实为打开 / 关闭的库」（onNode/onSwift → true，offNode/offSwift → false），不做全量磁盘对齐——这是「保留最近意图」的自然结果，两个方向各有一处非对称，排查看板数据时要知道：
  - 残留 true + 磁盘无链接（SC-03 / SC-08 的世界）：零命令、不落盘，记录保持 true（最近一次显式动作的意图），页面显示关闭——`runtime/tasks/settings.json` 从此只代表「最近意图」，不代表磁盘现状。
  - 记录 false + 磁盘有链接（外部装入，SC-04 的世界）：打开任一库时它被同一条命令带上，并把记录写回 true（随动作对齐）。
- CLI 成功文案：零命令成功时不再拼机制命令名（方案节「小提示」采纳）。

### 验证（均在条目工作区执行，分支 atb/BUG-20261217-027）

| 命令 | 结果 |
| --- | --- |
| `node --test scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs` | 4/4 绿（SC-01～04） |
| `node --test scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs`（单跑 3 轮） | 3 轮均 4/4 绿（SC-05～08） |
| bin 既有 3 文件（REQ-20261216-004 / BUG-20261217-020 / BUG-20261217-022）合跑 | 12/12 绿 |
| 页面既有 3 文件（同上三单）合跑 | 9/9 绿 |
| 相邻抽跑（i18n-toast / settings-layout-req-20261031-001 / settings-homepage-offline-req-20261210-006） | 10/10 绿 |
| 同族页面并行一轮（disk-truth + REQ + 020 + 022 + settings-layout + settings-homepage-offline 共 6 文件并发） | 20/20 绿 |
| `npm run lint` | 0 错误 0 警告（退出码 0） |

### 与主仓真实状态的一致性说明

主仓（dev 工作区）当前的真实状态是：litenvi-node 与 atb-eslint-plugin 两个库都是本地链接、任务设置里记为打开。本单合入后页面按磁盘检测显示，两库开关都会显示打开，与磁盘一致；这只作说明，不需要在主仓做任何操作。
