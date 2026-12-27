# 用例 — BUG-20261217-020 依赖库调试：litenvi-node 调试模式关不掉（开关已显示关闭，node_modules 仍是本地链接）

## 用例统计

- 总用例数：4（均为本轮新增的红灯行为用例；实现前全部为有效断言红灯，实现后全部转绿）。
- 按预期行为分组（预期行为见 README「预期行为」的 EXPECT-01～EXPECT-04）：
  - EXPECT-01 关闭后 `node_modules/<库名>` 恢复为 npm 安装的普通目录 → SC-01、SC-04 共 2 例；
  - EXPECT-02 开关状态与 `node_modules` 真实状态一致 → SC-03、SC-04 共 2 例；
  - EXPECT-03 关闭后仍是本地链接时以失败说明拒绝 → SC-02 共 1 例；
  - EXPECT-04 既有「打开」「关闭」正常路径行为不变 → 由既有用例回归承担（见下方「受修复影响的既有用例」），不新增。
- 涉及测试文件与方法：
  - `scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs`：`testDepsDebugOffRepairsLinkKeptByPlainInstall`（SC-01）、`testDepsDebugOffFailsWhenLinkRemains`（SC-02）、`testDepsListReportsLinkedDepAsDebugOn`（SC-03）。
  - `scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs`：`testDepDebugSwitchShowsOnWhileLinkRemains`（SC-04）。
- 执行命令（限本单范围）：
  - `node --test scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs`
  - `node --test scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs`
  - `node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs`（既有用例回归）
  - `npm run lint`
- 结果（2026-12-17，分支 fix-timer）：4 例实现前断言红灯，实现后 4/4 绿；既有依赖库调试用例 12/12 绿；`npm run lint` 0 错误 0 警告。页面用例 SC-04 单跑 3 轮全绿，与同族 3 个测试文件并行（4 文件 16 例）全绿。
- 用例影响与变更说明（本轮新增，无既有用例修改/删除）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 testDepsDebugOffRepairsLinkKeptByPlainInstall | bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs | EXPECT-01 | 无参数 `npm install` 保留链接时，关闭动作应把链接真正换回普通目录再落盘关闭 | 新增：现状只跑一次无参数 install 就落盘，链接留在原处 | `node --test scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs` |
| SC-02 testDepsDebugOffFailsWhenLinkRemains | 同上 | EXPECT-03 | 两条恢复命令都执行完链接仍在时，应以带库名的失败说明拒绝，开关保持原状 | 新增：现状照样成功退出并落盘 false，用户看到假的「已关闭」 | 同上 |
| SC-03 testDepsListReportsLinkedDepAsDebugOn | 同上 | EXPECT-02 | 链接还在、任务设置记为关闭时，清单应报 debug true | 新增：现状只读任务设置，报 debug false | 同上 |
| SC-04 testDepDebugSwitchShowsOnWhileLinkRemains | ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs | EXPECT-02 / EXPECT-01 | 页面开关按链接真实状态显示为打开；点关闭后链接换回普通目录、开关回到关闭 | 新增：现状开关显示未勾选，没有可点的入口 | `node --test scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs` |

- **受修复影响的既有用例反查**（按被改动入口 `scripts/lib/dep-debug.mjs` 的 `i_depDebugView` 与 `i_setDepDebug` 反查全部调用方：服务路由 `GET /api/dep-debug/list`、`POST /api/dep-debug/toggle` 与 `atb deps list / debug` 命令，消费方只有下面两个测试文件与设置页「依赖库调试」面板）：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs | 受影响（须保持绿，实测 6/6 绿） | SC-06 清单断言在无 `node_modules` 链接的世界里取值不变；SC-08 关闭路径的 npm 替身把链接换回普通目录，回读校验不触发定向恢复，机制命令仍恰为一次无参数 install；SC-11 SwiftPM 栈不参与链接判定 |
| scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs | 受影响（须保持绿，实测 6/6 绿） | SC-12 页面开关的 npm 替身不落文件效果（无链接产生），开关状态仍只由任务设置决定；其余用例不涉及链接态 |

- **未覆盖范围**：EXPECT-04 中「SwiftPM 栈的 `swift package edit / end-edit` 不受影响」由既有 SC-11 回归承担（SwiftPM 栈不产生 `node_modules` 链接，本次改动在代码上明确不参与链接判定）；「锁文件在定向恢复后去掉 link 条目」不做断言——用例世界的 npm 是命令边界替身，锁文件改写属 npm 自身行为，已用真实 npm 在临时目录实测确认（见 README 复现步骤的补充），不在内存世界里重复模拟。

## 具体用例

### EXPECT-01 关闭调试模式后，`node_modules/<库名>` 必须是 npm 安装的普通目录，不应残留本地链接

#### 正常流程

##### SC-01 file 写法装入的链接在关闭后恢复为 npm 版本

- 对应预期：EXPECT-01（README 预期行为清单）。
- 前置数据：独立项目世界——`package.json` 声明 demo-lib 1.0.0；父目录下 demo-lib 有含 `package.json` 的同名开发目录；`node_modules/demo-lib` 已是指向开发目录的符号链接；任务设置 `deps['demo-lib']=true`。npm 替身按真实 npm 实测行为落效果：无参数 install 保留已有链接，`update demo-lib` 换回普通目录。
- 操作：agent 终端执行 `atb deps debug demo-lib --off`。
- 预期 1：命令成功（退出码 0）。
- 预期 2：`node_modules/demo-lib` 不再是符号链接。
- 预期 3：npm 调用恰为两次、顺序为先 `install`、后 `update demo-lib`。
- 预期 4：任务设置 `deps['demo-lib']` 落盘 false；`package.json` 逐字节不变。
- 红灯依据（实现前实测）：预期 2 失败——链接仍在，且只调用了一次 npm。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs",
  "method": "testDepsDebugOffRepairsLinkKeptByPlainInstall"
}
```

### EXPECT-02 开关状态应与 `node_modules` 的真实状态一致；链接还在时不能显示成「已关闭」

#### 正常流程

##### SC-03 链接仍在而设置记为关闭时清单报为调试中

- 对应预期：EXPECT-02（README 预期行为清单）。
- 前置数据：独立项目世界——`node_modules/demo-lib` 是本地链接；任务设置 `deps['demo-lib']=false`；不注册 npm 替身（清单识别不应触发任何命令）。
- 操作：agent 终端执行 `atb deps list --json`。
- 预期 1：命令成功（退出码 0）且输出可解析 JSON。
- 预期 2：`deps` 恰为 demo-lib 一项，`debug` 为 true。
- 红灯依据（实现前实测）：预期 2 失败——清单报 `debug: false`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs",
  "method": "testDepsListReportsLinkedDepAsDebugOn"
}
```

##### SC-04 链接还在时页面开关显示打开并可再次关闭

- 对应预期：EXPECT-02（开关显示）、EXPECT-01（关闭后恢复）。
- 前置数据：设置页世界——`package.json` 声明 demo-lib；父目录 /mock/libs 下 demo-lib 有含 `package.json` 的同名开发目录；`node_modules/demo-lib` 已是指向开发目录的本地链接；任务设置 `deps['demo-lib']=false`（用户遇到的现场形态：链接在、开关显示关）。npm 替身在开板后装配：无参数 install 保留链接，`update demo-lib` 换回普通目录。
- 操作：打开设置页进入「依赖库调试」面板，读「调试模式：demo-lib」开关的勾选状态；点开关执行关闭、等状态文字出现「已关闭」；独立观测链接态、设置文件与 npm 账本；再读开关勾选状态。
- 预期 1：进入面板时开关为勾选（按链接真实状态显示打开）。
- 预期 2：点关闭后状态文字含「已关闭」。
- 预期 3：`node_modules/demo-lib` 不再是符号链接；npm 调用恰为先 `install`、后 `update demo-lib`。
- 预期 4：任务设置 `deps['demo-lib']` 为 false，开关回到未勾选。
- 红灯依据（实现前实测）：预期 1 失败——开关显示未勾选，没有可点的入口。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs",
  "method": "testDepDebugSwitchShowsOnWhileLinkRemains"
}
```

### EXPECT-03 关闭后若无法解除链接，应当给出带库名的失败说明，而不是显示「已关闭」

#### 异常流程

##### SC-02 关闭后链接仍在时以失败说明拒绝

- 对应预期：EXPECT-03（README 预期行为清单）。
- 前置数据：与 SC-01 相同的调试态世界（链接在、任务设置 `deps['demo-lib']=true`）；npm 替身的无参数 install 与 `update demo-lib` 都成功退出但都保留链接。
- 操作：agent 终端执行 `atb deps debug demo-lib --off`。
- 预期 1：非 0 退出，说明含库名 demo-lib、含「失败」、含手动恢复办法（`npm install demo-lib@…`）。
- 预期 2：输出不含「已关闭」。
- 预期 3：任务设置 `deps['demo-lib']` 仍为 true（开关保持原状）；链接事实仍在。
- 红灯依据（实现前实测）：预期 1 失败——命令以 0 退出。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs",
  "method": "testDepsDebugOffFailsWhenLinkRemains"
}
```

### EXPECT-04 既有「打开」「关闭」正常路径与 SwiftPM 栈不受影响

- 对应预期：EXPECT-04（README 预期行为清单）。
- 由既有用例回归承担，不新增用例：`scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs` 的 SC-07（打开）、SC-08（关闭，机制命令仍恰为一次无参数 install）、SC-11（SwiftPM 开关），以及 `scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` 的 SC-12（页面开关打开与关闭）。2026-12-17 实测两文件 12/12 绿。

### 修订与反查记录（2026-12-18，BUG-20261217-027 显示口径变化的反查）

BUG-20261217-027 把 Node 栈调试开关的显示依据从「保存为打开，或目录是链接」改为只认磁盘。按被改入口（`i_depDebugView` / `i_applyDepDebug`）反查本单 4 例，结论：均不受影响，无需修订，本轮实测 bin 3 例 + 页面 1 例 4/4 绿。核查依据：SC-03（链接在、记录 false → debug true）与页面 SC-04 预期 1（链接在 → 开关显示打开）断言的正是磁盘事实，与磁盘为准的新口径同向；SC-01 / SC-02 的世界是「链接在 + 记录 true」，`i_applyDepDebug` 的关闭清单改为只看磁盘后仍命中（链接在），先 install 后 update 的命令契约与落盘断言不变。完整反查表见 BUG-20261217-027 条目 test-cases.md。
