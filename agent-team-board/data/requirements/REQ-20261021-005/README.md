# REQ-20261021-005 统一浏览器装配的内存资源参数与内部桥接

- 状态：submitted（未代替人工接受、计划或完成）

## 描述

将复制源目录和内存目标目录作为 openBrowserEnvironment 的 resources 参数，由库执行复制。对外只公开 openBrowserEnvironment；目录复制与路由安装不再单独导出。保留业务 seed 的时序、真实生产服务端与既有用例断言。

## 接口展示

```js
const fixture = await openBrowserEnvironment({
  resources: [{ source: webDirectory, target: memoryDirectory }],
  initialData: options.seed,
  createEnvironment: initialData => bootAtbEnvironment({ seed: initialData }),
  // 其余浏览器、源地址和页面选项保持原有配置。
});
```

## 验收标准

- [x] resources 可声明多组目录；内部原样复制，再运行同步 initialData。
- [x] 有初始化配置但工厂未执行回调时明确拒绝，并清理已创建环境。
- [x] 无资源和初始化配置时兼容原零参数工厂。
- [x] 两项助手成为内部函数，独立 files.mjs 移除，调用方只导入公开入口。
- [x] 通过公开入口继续验证拒绝未知源、真实响应及完整清理，不为单测导出内部实现。
- [x] 实测覆盖率和两仓全量结果归档（项目全量仍有失败，详见测试报告）。

见 [design.md](./design.md)、[test-cases.md](./test-cases.md)、[test-report.md](./test-report.md)。
