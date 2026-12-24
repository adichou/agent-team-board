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
