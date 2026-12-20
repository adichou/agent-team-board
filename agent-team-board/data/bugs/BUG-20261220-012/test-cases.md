# 用例 — BUG-20261220-012 清单对比「添加文件到清单」面板勾选跳顶

## 用例统计

- 用例文件：`scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs`
- 分区 / 入口：UI 分区（`scripts/tests/ui/`），经 lite 链（spawn `atb serve` + 共享浏览器 + Playwright）从真实页面入口驱动：发布模块 → 版本卡片 → 清单对比页签 →「添加文件」面板；生产代码无改动，不涉及业务源码导入。
- helper 链：`i_openBuild`（lite-build-util.mjs）→ `i_openBoard`（lite-board.mjs）→ litenvi 四门面；本文件内 helper 仅 `f_openAddPanel` / `f_top` / `f_inViewport`，均为准备与观测，断言全部在用例体内。
- 红灯登记：SC-01 一例（登记于下方 EXPECT-01）；SC-02 为护栏用例随文件保留、不登记（当前实现切换分类不重绘、本来就不跳顶，无红灯可登记）。
- 夹具：JS 项目（package.json + README 基线提交进 main），dev 新增 30 个未归类文件（`tools-addscroll-<pid>/gen-01..30.mjs`，目录带进程号避免 lite 子进程真实落盘残留干扰），面板候选列表（`max-height: 220px; overflow: auto`）出现滚动条。
- 可见性断言口径：Playwright 的 visible/hidden 不考虑 overflow 裁剪，行是否「在可视区」用行矩形与列表矩形相交（`f_inViewport`）判断。

## 预期行为分组

### EXPECT-01 勾选候选后面板列表保持滚动位置（红灯）

- 对应预期行为：EXPECT-01（README）；场景 SCEN-01。
- 输入：滚动候选列表到中后部（scrollTop≈491、首行滚出可视区），勾选第 25 个候选。
- 预期：勾选态生效；列表 `scrollTop` 保持不变；被勾选复选框仍在可视区内；第一个文件不重新出现在可视区内。
- 实际文件 / 方法：`scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs` › `testAddListKeepsScrollOnCheck`（SC-01）。
- 当前结果：绿灯（实现后 `render()` 对 `.bld-diff-add-list` 沿用 BUG-20261219-005 模式恢复滚动，勾选后 `scrollTop` 保持不变；lint 0 错误 0 警告）。
- code-ref-js:

```code-ref-js
{"path": "scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs", "method": "testAddListKeepsScrollOnCheck"}
```

### EXPECT-02 同面板其他状态操作不重置滚动（护栏，豁免红灯登记）

豁免专用用例：切换分类单选 / 手填输入当前只更新 state、不触发重绘，天然不会跳顶，无「本单新行为」红灯可登记；护栏用例 `testAddListKeepsScrollOnCategoryChange`（SC-02）已随用例文件保留（断言切换分类后 scrollTop 不变、首行不回可视区），不作为红灯登记——若后续把这两个操作改成重绘实现，该护栏会拦住同类回归。

### EXPECT-03 候选集合真实变化时重置滚动不算缺陷（豁免）

豁免专用用例：添加成功面板收起、取消关闭、换分组重新打开面板，面板本就应从头展示（与 BUG-20261219-005 左栏「签名不同沿用原行为」同口径），是既有交互约定而非本单新行为，无可执行的差异断言；实现时以 design.md 方案中的「签名含候选路径集合」保证，不设红灯用例。

## 未覆盖范围

- UC-01（对应 SCEN-03）：候选集合变化（添加 / 移出 / 换分组）后的滚动行为按既有约定豁免，理由见 EXPECT-03。（结论：不处理——候选集合真实变化时面板从头展示属既有交互约定，与 BUG-20261219-005 左栏「签名不同沿用原行为」同口径，无需改动，实现时按 design.md「签名含候选路径集合」保证）
- 左侧文件清单的滚动保持由 BUG-20261219-005 既有用例（`release-diff-scroll-bug-20261219-005.test.mjs`）覆盖，本单不重复。

## 交接命令

- 关联用例：`node --test scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs`
- lint：`npx eslint scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs`（当前 0 错误 0 警告）
- 开发完成后核对：SC-01 应转绿；SC-02 护栏保持绿；不要求跑全量。
