# 验证样例

同一阶段登记三条用例时，示意命令为：

```bash
swift package --disable-sandbox atb-lintest \
  --filter 'ConfigTests/first' \
  --filter 'ConfigTests/second' \
  --filter 'LiteUITests/PickerTests/pick' \
  --filter-result-json /path/to/this-run-result.json
```

参数名和结果格式以受支持插件的实际协议为准。测试探针记录真实 argv、工作目录和调用次数。

| 场景 | 验收 |
| --- | --- |
| 同项目同提交的三条用例全部成功 | 一个阶段只启动一次插件。逐条记录三条成功证据。 |
| macOS 与 iOS 各有登记方法 | 同一调用交由插件路由，结果分别绑定正确任务。 |
| 部分失败、零匹配或未执行 | 报告具体标识并阻断合回，不因其他方法通过而放行。 |
| 返回文件缺失、损坏或与请求不符 | 无可信证据的条目不通过，保留原始命令错误。 |
| 旧插件明确不支持批量 | 回退到已有执行方式，记录原因，逐方法保留核验。 |
| 合回前后受检提交不同 | 分别执行与落账，同一份结果不跨提交使用。 |
| 在 litenvi-swift 回放受影响条目的范围 | 比较逐条调用与批量调用的插件启动次数、索引构建次数和耗时，核对覆盖集合一致。 |


## iOS 执行证据误判回归

实际来源为 litenvi-swift REQ-20261215-002 的合回前复验。两次命令均退出 0，插件逐用例输出均为 `passed`，旧核验仍各补记一次零匹配。

在同一次批量调用请求：

- `LiteUITests/LiteFolderPickerTests/testLaunchFolderSelectionPathsRestoresOriginalPicker`
- `LiteUITests/LiteFolderPickerTests/testLaunchForwardsAppDelegateCallbacksOnlyWhileHosted`

成功样例的插件输出只有筛选结果行和「4 条测试通过」汇总，没有 `✔ Test "显示名" passed` 逐条行。结果文件包含本次请求的两条 `passed` 记录，任务均为 `ios`，框架为 `swift-testing`。断言只启动一次插件，两条登记方法均通过，零匹配记录数为 0。补测登记标识使用 `LiteUITests.LiteFolderPickerTests/方法` 而结果使用斜杠规范形态的情况。

反例沿用相同汇总与退出码，结果文件只包含第一条有效通过记录。断言保留第一条通过，第二条因缺证据阻断合回。再以返回两条记录但第二条标为 `failed` 的样例，断言保留插件报告的实际失败及原因。
