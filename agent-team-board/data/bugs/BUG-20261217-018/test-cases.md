# 测试用例

## 用例统计

新增一条 UI 黑盒用例，经设置页真实按钮和生产服务驱动。沿用项目的 litenvi-node 1.2.0 装配控制文件系统等环境边界。既有 SC-TR-03 的接口保存契约不受影响。

### EXPECT-01 从页面保存测试目录和 TypeScript 测试命令，成功后写入设置文件，刷新读回两项配置。

##### SC-01 测试运行器设置通过按钮保存并读回

TypeScript 项目中输入目录 `tests` 和命令 `node --import tsx --test` 后保存。预期显示成功提示，两项均写入设置文件，页面刷新能读回。修复前预期在保存提示处断言失败。

```code-ref-js
{"path":"scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs","method":"test_SC01_测试运行器设置通过按钮保存并读回"}
```

运行 `node --test scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs` 和 `npm run lint`。

实测 1 条用例运行到状态断言，收到 saveTaskSettingsFlow is not a function，符合预期红灯。
