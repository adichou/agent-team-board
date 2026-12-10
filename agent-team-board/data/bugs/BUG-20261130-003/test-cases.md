# 测试用例 — BUG-20261130-003 打开看板条目详情时长时间显示加载中

> TDD 流程：分析阶段只登记本单新行为的红灯用例（当前详情读取内联同步 Git，断言不成立形成红灯），开发把 Git 核对移出详情读取路径后跑绿。

## 用例统计

**总数与分组**（按预期行为）：新登记红灯用例 2 例，同一测试文件：

| 预期行为 | 用例 | 文件 / 方法 | 说明 |
| --- | --- | --- | --- |
| EXPECT-01 详情首屏不等 Git | SC-DETAIL-LOAD-01 | `scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs` → `test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示` | rev-parse 被闸门挡住保持进行中，详情接口照常 200 并携带条目编号；当前同步实现直接失败（400「同步命令钩子不能返回 Promise」形态），红灯 |
| EXPECT-02 不依赖 Git 的请求不被阻塞 | （并入 SC-DETAIL-LOAD-01 预期 2） | 同上 | 同场景下无工作区记录条目的详情照常返回 |
| EXPECT-03 Git 结果与失败的呈现（异常分支） | SC-DETAIL-LOAD-02 | 同文件 → `test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示` | rev-parse 注入失败，详情接口仍照常 200 并携带条目编号；当前整单 400，红灯 |

EXPECT-03 正常分支（复验信息在 Git 完成后正确呈现）依赖异步加载的实现形态，属开发完成后的守护断言，不在分析阶段登记；护栏说明见下。

**既有用例影响（保留及依据）**

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-08 看板详情经「在当前 dev 上重新复验」… | `scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` | 详情改为先回首屏、复验信息异步加载后，提示条与按钮可能出现稍晚 | 断言使用 Playwright `waitFor/toBeVisible/getByRole` 等自动等待语义 | **保留不动**。自动等待在异步加载形态下仍然成立，断言未放宽 | 随全量回归执行 |
| 工作区抽屉信息用例（worktree-drawer 等） | `scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` | 同上 | 同上 | **保留不动** | 随全量回归执行 |

**测试入口与分区**（test-entry 口径）：`scripts/tests/ui/requirements/…` 属 ui 分区（`uiTest.startup` 真实启动看板服务并导航首页）；详情行为经与抽屉同一公开接口 `GET /api/item/<编号>` 直调请求面核验（search-api 同口径），Git 环境经 litenvi 命令钩子（`mgr.command('git').t_onRun`）控制——rev-parse 闸门保持进行中或注入失败，其余 Git 调用回落真实语义；helper 链：`litenvi-node/lite-fs.mjs`（播种运行记录）、`litenvi-node/lite-cmd-mgr.mjs`、`scripts/tests/lib/lite-board.mjs`。

**当前红绿状态**：新登记 2 例全部红灯（400 打穿详情，真实断言失败）；lint 零诊断。开发完成后转绿。

**运行命令**

```bash
node --test scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs
npm run lint
```

## 具体用例

### EXPECT-01 详情首屏不等 Git

#### 正常流程

##### SC-DETAIL-LOAD-01 详情首屏在 Git 查询保持进行中时照常显示

对应预期行为：EXPECT-01、EXPECT-02。前置数据：两个条目——条目 A 的工作区记录带收口待复验信息（`runtime/workspaces/<编号>.json` 的 `cleanup` 含 `target/mergedTip/verification`，工作区目录有效），条目 B 无工作区记录。真实入口操作：把 rev-parse 用命令钩子闸门挡住保持进行中（模拟 Git 慢/排队），随后经详情同一公开接口发起请求。预期：条目 A 详情照常成功返回（HTTP 200）且携带条目编号——详情读取不得内联等待 Git；条目 B 详情同时照常返回（EXPECT-02：不依赖 Git 的请求不被拖慢）。修复前详情读取内联同步 Git，闸门形态直接失败（HTTP 400），断言不成立形成红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs","method":"test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示"}
```

### EXPECT-03 Git 结果与失败的呈现

#### 异常流程

##### SC-DETAIL-LOAD-02 Git 查询失败时详情首屏照常显示

对应预期行为：EXPECT-03 异常分支。前置数据同上。真实入口操作：把复验视图的 rev-parse 注入失败（命令钩子返回失败结果），发起条目 A 与条目 B 的详情请求。预期：条目 A 详情照常成功返回（HTTP 200）且携带条目编号——Git 失败只影响工作区复验信息区，不得让整个详情请求失败；条目 B 照常返回。修复前复验视图的 Git 失败让整个详情请求失败（HTTP 400），断言不成立形成红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/detail-loading-bug-20261130-003.test.mjs","method":"test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示"}
```
