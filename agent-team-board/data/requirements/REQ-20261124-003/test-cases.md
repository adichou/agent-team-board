# 测试用例 — REQ-20261124-003 详情页面的复制按钮改用图标

## 用例统计

共 2 条待实现行为用例。SPEC-01 为正常复制和图标反馈，覆盖 SC-REQ-ROW-04；SPEC-02 为剪贴板拒绝后的图标恢复及重试，覆盖 SC-REQ-COPY-02。两条均通过真实需求列表和详情页驱动。

| 操作 | 用例与实际位置 | 修订依据 |
| --- | --- | --- |
| 修订 | SC-REQ-ROW-04 抽屉与 Bug 子项内嵌复制，`scripts/tests/ui/requirements/req-row-actions.test.mjs` 的 `test_SC_REQ_ROW_04_抽屉与_Bug_子项内嵌复制` | 原用例准备需求 REQ-20261001-001 和下属 BUG-20261001-002，要求详情顶部为「复制」文字。保留种子、复制需求编号和子项验证，新增从子项打开 Bug 详情的操作，将两份详情顶部的预期改为列表图标，并检查成功勾号。子项仍使用文字按钮。 |
| 新增 | SC-REQ-COPY-02 详情复制失败后保留图标并重试，`scripts/tests/ui/requirements/detail-copy-icon-req-20261124-003.test.mjs` 的 `testDetailCopyIconRetry` | 模拟两种浏览器复制方式均失败，观察提示、原剪贴板内容和重试结果，确认失败时不会退回文字按钮。 |

两个用例属于 `scripts/tests/ui/requirements/`。入口为 `package.json` 声明的 `scripts/atb.mjs serve`。用例调用 `i_openBoard`，由其启动同一生产 CLI 入口并导航到回环服务首页 `http://127.0.0.1:{port}/?project=...`，再通过 `i_openItem` 点击列表条目。使用项目已经安装的 `litenvi-node` 0.1.0 及现有夹具，网页与后端逻辑实际执行，只有剪贴板失败用例模拟浏览器接口拒绝。

`npm run lint` 已通过，0 错误、0 警告。执行 `node --test --test-reporter=tap scripts/tests/ui/requirements/req-row-actions.test.mjs scripts/tests/ui/requirements/detail-copy-icon-req-20261124-003.test.mjs`，退出码为 1，两条登记用例均出现预期的 `ERR_ASSERTION`。SC-REQ-ROW-04 读到顶部的「复制」「已复制 ✓」，且工具提示为空。SC-REQ-COPY-02 在复制失败后仍读到「复制」。两条用例的剪贴板与重试断言在图标断言前已执行。

## 具体用例

### SPEC-01 详情顶部显示并操作复制图标

#### 正常流程

##### SC-REQ-ROW-04 在需求和 Bug 详情顶部使用列表同款图标

准备需求 REQ-20261001-001 及下属 Bug BUG-20261001-002，观察需求列表的复制图标。进入需求详情，点击头部按钮并读取真实剪贴板，应得到需求完整编号。确认需求详情仍打开，成功反馈显示勾号。下属 Bug 行内仍显示「复制」文字按钮，此时点击 Bug 标题打开它自己的详情并以键盘激活头部按钮，剪贴板应改为 Bug 的完整编号。两种详情的初始按钮图标须与需求列表一致，悬停提示须标明完整编号。

```code-ref-js
{"path":"scripts/tests/ui/requirements/req-row-actions.test.mjs","method":"test_SC_REQ_ROW_04_抽屉与_Bug_子项内嵌复制"}
```

### SPEC-02 剪贴板被拒绝时可手动复制或重试

#### 异常流程

##### SC-REQ-COPY-02 详情复制失败后保留图标并重试

准备 REQ-20261001-001，先把剪贴板写为「复制前的内容」。在该条目详情中模拟剪贴板拒绝和备用复制失败，点击复制按钮后页面应提示手动复制。剪贴板仍是原内容，当前详情仍显示，按钮可用且显示复制图标。恢复浏览器能力后再次点击该按钮，应读到完整的 REQ-20261001-001。

```code-ref-js
{"path":"scripts/tests/ui/requirements/detail-copy-icon-req-20261124-003.test.mjs","method":"testDetailCopyIconRetry"}
```
