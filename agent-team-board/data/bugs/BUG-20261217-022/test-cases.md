# 用例 — BUG-20261217-022 依赖库调试：打开一个库会冲掉另一个库的本地链接，开关显示打开而目录不是链接

## 用例统计

- 总用例数：5（均为本轮新增的红灯行为用例；实现前全部为有效断言红灯，实现后全部转绿）。
- 按预期行为分组（预期行为见 README「预期行为」的 EXPECT-01～EXPECT-05）：
  - EXPECT-01 打开一个库不影响其他已打开的库 → SC-01、SC-04 共 2 例；
  - EXPECT-02 关闭一个库只恢复这一个 → SC-02 共 1 例；
  - EXPECT-03 勾选框不执行命令 → SC-04 共 1 例；
  - EXPECT-04 保存后如实反馈 → SC-03、SC-04、SC-05 共 3 例；
  - EXPECT-05 既有行为不变 → 由修订后的既有用例回归承担（见下方「受修复影响的既有用例」），不新增。
- 涉及测试文件与方法：
  - `scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs`：`testDepsDebugOnKeepsEarlierLinkedLib`（SC-01）、`testDepsDebugOffKeepsOtherLinkedLib`（SC-02）、`testDepsDebugOnFailsWhenALibIsNotLinked`（SC-03）。
  - `scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs`：`testDepDebugSaveAppliesAllCheckedLibsInOneCommand`（SC-04）、`testDepDebugSaveReportsLibThatIsNotLinked`（SC-05）。
- 执行命令（限本单范围）：
  - `node --test scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs`
  - `node --test scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs`
  - 回归：`node --test scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs`
  - `npm run lint`
- 结果（2026-12-17，分支 fix-timer）：5 例实现前断言红灯，实现后 5/5 绿；上面 4 个回归文件 16 例全绿；设置页相邻用例（`i18n-toast`、`settings-layout-req-20261031-001`、`settings-homepage-offline-req-20261210-006`）10 例全绿；`npm run lint` 0 错误 0 警告。页面用例 SC-04、SC-05 单跑 3 轮全绿，与同族 4 个测试文件并行（5 文件 16 例）全绿。
- 用例影响与变更说明（本轮新增 5 例；修订既有用例 2 例、测试夹具 1 处，见下表）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 testDepsDebugOnKeepsEarlierLinkedLib | bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs | EXPECT-01 | 先后打开两个库，第二条命令应把第一个库一并带上 | 新增：现状第二条命令只带第二个库，第一个库的链接被换回 | `node --test scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs` |
| SC-02 testDepsDebugOffKeepsOtherLinkedLib | 同上 | EXPECT-02 | 关闭一个库应只带走它自己 | 新增：现状用无参数 install，另一个库的链接也被换回 | 同上 |
| SC-03 testDepsDebugOnFailsWhenALibIsNotLinked | 同上 | EXPECT-04 | 命令成功但有库没建成链接时应拒绝并点名 | 新增：现状命令成功就落盘 | 同上 |
| SC-04 testDepDebugSaveAppliesAllCheckedLibsInOneCommand | ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs | EXPECT-03 / EXPECT-01 / EXPECT-04 | 勾选不执行命令；保存按钮在清单下方；保存用一条命令带全部勾选的库 | 新增：现状勾选即执行，保存按钮在清单上方 | `node --test scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs` |
| SC-05 testDepDebugSaveReportsLibThatIsNotLinked | 同上 | EXPECT-04 | 保存后有库没建成链接时报失败并点名，不落盘 | 新增：现状不存在保存后回读拒绝的路径 | 同上 |
| SC-12 页面勾选后保存打开与关闭调试模式（修订） | ui/setting/dep-debug-settings-req-20261216-004.test.mjs / testDepDebugPanelToggleOnAndOff | REQ-20261216-004 SPEC-05 / SPEC-06 | 交互从「点开关即执行」改为「勾选后点保存执行」 | 修订：操作步骤改为勾选 → 点保存 → 等状态「已保存」；断言的落盘值与 npm 命令契约不变，另加「勾选后 npm 账本为空」。原因：本单改变了交互，原用例的操作路径不复存在。方法名保留（多处条目文档按名引用） | `node --test scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` |
| SC-04 链接还在时页面开关显示打开并可再次关闭（修订） | ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs / testDepDebugSwitchShowsOnWhileLinkRemains | BUG-20261217-020 EXPECT-02 / EXPECT-01 | 同上，交互改变 | 修订：操作步骤改为取消勾选 → 点保存 → 等状态「已保存」；链接态、npm 命令契约与落盘断言不变 | `node --test scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs` |
| 测试夹具 `f_installNpm`（REQ-20261216-004 页面用例文件内） | ui/setting/dep-debug-settings-req-20261216-004.test.mjs | — | npm 替身原先不落任何文件效果 | 修订：替身改为按真实 npm 行为落链接效果（`install --no-save` 建链接、无参数 install 换回目录）。原因：本单起服务端保存后回读校验 `node_modules` 链接态，不落效果的替身会被如实判为打开失败，SC-12 无法通过 | 同上 |

- **受修复影响的既有用例反查**（按被改动入口反查：`scripts/lib/dep-debug.mjs` 的 `i_applyDepDebug` / `i_setDepDebug` / `i_depDebugView`、服务路由 `GET /api/dep-debug/list`、`POST /api/dep-debug/toggle`、新增 `POST /api/dep-debug/apply`、`atb deps list / debug` 命令、页面 `f_depDebugSettingsHtml` / 保存与勾选事件、中英文案）：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs | 受影响（须保持绿，实测 6/6 绿） | SC-06 清单断言不变；SC-07 打开单库仍恰为一次 `install --no-save <目录>`；SC-08 关闭单库仍恰为一次无参数 install；SC-09 打开失败的失败说明仍含库名与「失败」；SC-10、SC-11 SwiftPM 栈逐库 `edit / end-edit` 不变 |
| scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs | 受影响（SC-12 与夹具修订，其余须保持绿；实测 6/6 绿） | SC-01 面板默认形态只断言控件存在，不依赖保存按钮位置；SC-02 保存父目录后清单无可识别的库，统一应用不执行任何 npm，`deps` 仍为 `{}`；SC-03～SC-05 不涉及保存与开关动作 |
| scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs | 受影响（须保持绿，实测 3/3 绿） | 关闭单库的回读校验与 `npm update` 定向恢复并入统一应用，机制命令契约（先 install、后 update）与失败说明不变 |
| scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs | SC-04 修订（实测 1/1 绿） | 见上表；「链接还在时开关显示打开」的断言不变 |
| scripts/tests/ui/setting/i18n-toast.test.mjs | 边界内（实测全绿） | 新增两条动态文案有英文对应；删掉的四条旧文案已无页面引用 |
| scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs、settings-homepage-offline-req-20261210-006.test.mjs | 边界内（实测全绿） | 分区数量与名称不变，只动了「依赖库调试」分区内部布局 |

- **未覆盖范围**：
  - 「父目录改动后保存」的重新识别路径（保存先落父目录、按新父目录重识别、把勾选打算按库名带回新清单）没有专用用例——现有页面用例的父目录在保存前后不变。原因：这条路径是保存流程内部的健壮性处理，本轮未构造「先改父目录再勾选」的场景；建议后续在 REQ-20261216-004 的用例里补一条。
  - 「任务设置尚未加载完就点保存，不覆盖父目录成空串」没有专用用例：测试世界里任务设置与面板几乎同时就绪，难以稳定构造「未加载完」的窗口。这条修复来自本轮调试中的实测（页面重绘异常会让任务设置一直不加载，此时点保存会把父目录覆盖成空串）。
  - 锁文件在关闭后的变化不做断言（npm 替身不模拟锁文件），已由 BUG-20261217-020 用真实 npm 实测。

## 具体用例

### EXPECT-01 打开一个库不影响其他已打开的库

#### 正常流程

##### SC-01 先后打开两个库后两个都是本地链接

- 对应预期：EXPECT-01（README 预期行为清单）。
- 前置数据：独立项目世界——`package.json` 声明 demo-lib-a、demo-lib-b；父目录下两个同名开发目录（各含 `package.json`）；任务设置两库均未打开。npm 替身按真实 npm 行为：每条命令执行后，只有「本条 `--no-save` 参数里的库」是链接，其余是 npm 版本的普通目录。
- 操作：`atb deps debug demo-lib-a --on`，再 `atb deps debug demo-lib-b --on`。
- 预期 1：两条命令都成功（退出码 0）。
- 预期 2：npm 账本恰为两条：第一条只带 demo-lib-a 的开发目录，第二条同时带 demo-lib-a 与 demo-lib-b 的开发目录。
- 预期 3：两个库在 `node_modules` 下都是符号链接。
- 预期 4：任务设置里两个库都记为 true。
- 红灯依据（实现前实测）：预期 2 失败——第二条命令只带 demo-lib-b。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs",
  "method": "testDepsDebugOnKeepsEarlierLinkedLib"
}
```

### EXPECT-02 关闭一个库只恢复这一个

#### 正常流程

##### SC-02 关闭一个库不影响另一个已打开的库

- 对应预期：EXPECT-02（README 预期行为清单）。
- 前置数据：独立项目世界——任务设置 demo-lib-a、demo-lib-b 均为 true；`node_modules` 下两个库都是链接；npm 替身同 SC-01。
- 操作：`atb deps debug demo-lib-a --off`。
- 预期 1：命令成功（退出码 0）。
- 预期 2：恰好一条 npm 命令，是只带 demo-lib-b 开发目录的 `install --no-save`。
- 预期 3：demo-lib-a 不再是链接，demo-lib-b 仍是链接。
- 预期 4：任务设置 demo-lib-a 为 false、demo-lib-b 为 true。
- 红灯依据（实现前实测）：预期 2 失败——执行的是无参数 install。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs",
  "method": "testDepsDebugOffKeepsOtherLinkedLib"
}
```

### EXPECT-03 勾选框不执行命令

#### 正常流程

##### SC-04 勾选后点保存才用一条命令应用全部勾选的库

- 对应预期：EXPECT-03（勾选不执行）、EXPECT-01（保存后都是链接）、EXPECT-04（成功反馈）。
- 前置数据：设置页世界——`package.json` 声明 demo-lib-a、demo-lib-b；父目录 /mock/libs 下两个同名开发目录；任务设置两库均未打开。npm 替身在开板后装配，行为同 SC-01。
- 操作：进入「依赖库调试」面板；比较保存按钮与清单的文档顺序；依次勾选两个库；读 npm 账本与状态文字；点「保存」；独立观测 npm 账本、状态文字、链接态与任务设置。
- 预期 1：保存按钮在依赖清单列表之后（文档顺序）。
- 预期 2：两次勾选后 npm 账本为空，状态文字提示有未保存的更改。
- 预期 3：点保存后恰好一条 npm 命令，同时带两个开发目录。
- 预期 4：状态文字含「已保存」；两个库都是链接；任务设置里两个库都记为 true。
- 红灯依据（实现前实测）：预期 1 失败——保存按钮在清单上方。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs",
  "method": "testDepDebugSaveAppliesAllCheckedLibsInOneCommand"
}
```

### EXPECT-04 保存后如实反馈

#### 异常流程

##### SC-03 有库没建成链接时保存以失败说明拒绝

- 对应预期：EXPECT-04（README 预期行为清单）。
- 前置数据：独立项目世界——任务设置 demo-lib-a 为 true 且其已是链接；npm 替身只能把 demo-lib-a 做成链接（对 demo-lib-b 命令仍成功退出，但落不成链接）。
- 操作：`atb deps debug demo-lib-b --on`。
- 预期 1：非 0 退出，说明含 demo-lib-b、含「失败」、含手动命令 `npm install --no-save`。
- 预期 2：任务设置里 demo-lib-a 仍为 true、demo-lib-b 未记为 true。
- 红灯依据（实现前实测）：预期 1 失败——命令以 0 退出。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs",
  "method": "testDepsDebugOnFailsWhenALibIsNotLinked"
}
```

##### SC-05 保存后有库没建成链接时如实报失败

- 对应预期：EXPECT-04（README 预期行为清单）。
- 前置数据：设置页世界同 SC-04；npm 替身只能把 demo-lib-a 做成链接。
- 操作：勾选两个库后点「保存」。
- 预期 1：状态文字含「失败」与 demo-lib-b。
- 预期 2：任务设置里 demo-lib-b 未记为 true。
- 红灯依据（实现前实测）：预期 1 失败——状态文字显示「已保存」。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs",
  "method": "testDepDebugSaveReportsLibThatIsNotLinked"
}
```

### EXPECT-05 既有行为不变

- 对应预期：EXPECT-05（README 预期行为清单）。
- 由既有用例回归承担：`scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs` 的 SC-07（打开单库）、SC-08（关闭单库，全部关闭时为无参数 install）、SC-10（SwiftPM 与 xcode 识别）、SC-11（SwiftPM 开关）；`scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` 的 SC-01（面板默认形态）、SC-02（父目录保存与回显）、SC-03（未识别开发目录的库勾选框禁用）；BUG-20261217-020 的 4 例（关闭后回读校验与失败说明）。2026-12-17 实测全部通过。

### 修订与反查记录（2026-12-18，BUG-20261217-027 显示口径变化的反查）

BUG-20261217-027 把 Node 栈调试开关的显示依据改为只认磁盘，并把「统一应用」里没提到的库改为跟随磁盘状态（不再沿用保存的开关记录）。按被改入口（`i_depDebugView` / `i_applyDepDebug`）反查本单 5 例，结论：均不受影响，无需修订，本轮实测 bin 3 例 + 页面 2 例 5/5 绿。核查依据：SC-01（bin）第二次打开时 A 已是链接——新口径下未提到的 A 跟随磁盘仍被带上，与现状「沿用记录 true」结果一致（断言命令参数、链接态与落盘值，均不变）；SC-02 / SC-03（bin）与 SC-04 / SC-05（页面）的勾选状态由用户操作产生、提交的是显式表态，断言对象是命令契约、链接态、落盘值与失败反馈，不涉及残留记录回显。完整反查表见 BUG-20261217-027 条目 test-cases.md。
