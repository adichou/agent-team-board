## 用例统计

新增 1 个回归用例。分析工作区已包含修复提交 `f714df5d`，因此该用例在当前基线上应通过。已核对既有首页初始化和性能日志用例，两者的输入与预期没有变化。既有首页初始化用例 SC-REQ-LIST-02 本轮单独运行已通过。

新用例位于 UI 分区，经 `i_openReqBoard → i_openBoard` 启动 `atb serve` 并进入首页。已有 litenvi-node 0.1.0 提供浏览器与模拟文件系统。运行 `node --test scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs`。

## 具体用例

### EXPECT-01 初始化前不落盘性能日志

##### SC-01 强制记录请求时，初始化入口仍在

将性能阈值设为 0，打开无看板数据的项目首页。确认初始化卡片可见，模拟文件系统没有生成运行目录。随后点击初始化，确认空看板可见、配置落盘，且日志包含初始化后的请求。覆盖 EXPECT-01 的文件副作用、EXPECT-02 和 EXPECT-03。终端输出和 EXPECT-04 的反馈附件占位未纳入此用例。

文件为 `scripts/tests/ui/requirements/init-perf-bug-20261209-001.test.mjs`，方法为 `testInitRemainsAvailableWhenPerfLoggingIsEnabled`。

本轮新增用例通过，定向 ESLint 为 0 错误、0 警告。
