# 设计 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。

## 实施记录（第 4 轮，2026-12-04）：修复「登记条目 / 初始化看板」入口报未定义

### 出了什么问题

本条目的功能提交 `26c602fe`（去掉批次概念）合入后，在终端执行 `atb new req`、`atb new bug`、`atb init` 会立刻失败并提示「✗ i_localDateStamp is not defined」；在网页上点「新建」表单的「创建」或首页的「初始化」，服务器返回 500。也就是说，登记条目和初始化看板这两个最基础的入口整体不可用，与本条目要去掉的批次功能并无关系。

### 原因

- `scripts/lib/core.mjs`（看板核心数据层）自己有两处要用「当天的日期戳」这个工具函数 `i_localDateStamp`：初始化时把它写进 `runtime/config.json` 的 `date` 字段；生成需求 / Bug 编号时用它拼出 `REQ-日期-序号`。函数本体一直由 `scripts/lib/core-base.mjs` 导出。
- 回归之前，`core.mjs` 除了自己用，还把这个函数「再导出」一次转给 `refine-store.mjs` 使用。`26c602fe` 去掉批次概念时，`refine-store.mjs` 不再需要它，于是提交把 `refine-store.mjs` 里的用法和导入删掉了——这是对的；但它顺手把 `core.mjs` 里的「再导出行」和「导入行」也一起删了，而 `core.mjs` 自己的两处用法还在，于是运行到那里就报未定义。
- 项目 lint 没有启用「检查未定义变量」的规则（`no-undef`），所以静态扫描拦不住，只有真正执行到新建 / 初始化时才暴露。

### 改了什么

只改业务实现一处：在 `scripts/lib/core.mjs` 从 `./core-base.mjs` 的导入列表里补回 `i_localDateStamp`（回到 `26c602fe` 之前的位置），并在上方加两行注释说明「这是本文件自用」，避免以后再被当成无人使用而误删。没有改动任何测试用例、lint 规则或配置。

**没有补回「再导出行」**，判断依据：再导出块的用途是让既有的引用方不必改导入路径。查遍全仓，回归之后没有任何文件从 `core.mjs` 按名导入这个函数——`batch.mjs` 一直直接从 `core-base.mjs` 导入，`refine-store.mjs` 已不再使用，测试代码也没有引用（`requirements-lifecycle` 用例用的是测试侧自己写的同名私有函数）。没有使用方的导出按项目的访问级别约定不应保留，所以只补导入、不补再导出。

### 先红后绿的证据

修复前先运行两个新用例文件，5 条全部因为回归而失败：

| 用例 | 文件 | 修复前（原样） | 修复后 |
| ---- | ---- | ---- | ---- |
| SC-16 | `scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` | `atb new req 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-17 | 同上 | `atb new bug 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-18 | 同上 | `atb init 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`，实际退出码 1 | 通过 |
| SC-19 | `scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` | `新建需求应创建成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`，`500 !== 201` | 通过 |
| SC-20 | 同上 | `页面初始化应成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`，`500 !== 200` | 通过 |

修复后的验证：

- 两个用例文件 5/5 通过；`npm run lint` 退出码 0。
- 真实命令冒烟（在临时空目录用本工作区的 CLI）：`atb init` 输出「已初始化看板数据目录」、分支为 dev；`atb new req "冒烟：登记一条需求" --desc "…"` 返回 `REQ-20261204-001`；`atb new bug "冒烟：登记一个缺陷"` 返回 `BUG-20261204-001`；`runtime/config.json` 的计数为需求 1、Bug 1。
- 既有用例逐条核对：在同一工作区只切换这一行导入，各跑一轮对照（16 个测试文件、共 124 条用例）。协调方给出的 37 条里，**28 条由红转绿**；**1 条（`drawer-tabs-row` 的 SC-REQ-TABSROW-05）修复前后都是绿的**，与回归无关；**8 条没有转绿**，它们修复前后失败原因完全相同——都卡在已被本条目功能移除的批次命令上（`batch check`、`refine create`，报「批次机制已移除（REQ-20261201-012）」），属于尚未执行的既有用例迁移范围，本轮按用户决定不处理，也没有去改它们。8 条是：`ui/batch/batch-autocommit` 的「队列已结束但确认未闭环时不提示可启动新一轮」「待确认提交与失败记录并存时优先提示人工核对」「待确认提交与在途执行并存时优先提示核对在途」；`bin/agent/delete-worktree-req-20261126-005` 的 SC-01、SC-02、SC-05；`bin/tasks/refine-existing-refs-bug-20261128-008` 的 SC-01；`bin/tasks/refine-autocommit-bug-20261125-001` 的 SC-12。对照中没有任何用例由绿变红，说明这次修复没有引入新问题。

### 仍未解决、本轮不处理

**全量测试没有转绿。** 剩余失败分两类：一是本条目「受影响的既有用例」里 B、C 两类的迁移尚未执行（上文的 8 条就在这一类）；二是本轮之前就存在的失败。用户已决定本轮不做这部分，所以本轮没有运行全量用例，也没有修改任何既有用例或公共测试辅助。

### 附加诊断：是否还有同类遗漏

用放在仓库外的临时 ESLint 配置启用 `no-undef`，对工作区 `scripts/` 做只读扫描（`hooks/` 下没有 JS 文件），并在仓库外核对所有按名导入是否真的存在于目标模块（这是 `no-undef` 抓不到的盲区：再导出被删、别处仍按名导入）。结论：

- 生产用的 Node 代码（`scripts/lib`、`atb.mjs`、`server.mjs` 等）没有未定义引用；全部 334 个 `.mjs` 文件的按名导入没有缺失。`26c602fe` 没有留下其他「导入被删但仍被使用」的问题，所以没有需要一并补回的内容。
- 发现一处**与本次回归无关**的悬空引用，只报告不修：`scripts/web/app.js` 第 75 行 `renderBanner: (...args) => f_renderBanner(...args)` 引用的 `f_renderBanner` 已不存在——它是由 REQ-20261201-005 的提交 `3d417870`（2026-12-02，早于 `26c602fe`）删掉定义时漏删的调用桩。目前仓库里没有任何地方真正调用它（只在 `actions/application.mjs` 里作为参数向下传递），所以页面照常工作；但一旦有人调用 `renderBanner` 就会报未定义。
- 其余扫描结果都不是问题：压缩的第三方库（`mermaid.min.js`、`marked.min.js` 等）里的 `define` 等是打包产物；测试文件里的 `state`、`f_renderDrawer` 等出现在 `f.page.evaluate` 回调里，属于浏览器页面上下文的全局，是跨上下文扫描的误报。
