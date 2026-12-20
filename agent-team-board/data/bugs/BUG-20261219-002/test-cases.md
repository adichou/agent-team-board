# 测试用例

## 用例统计

新增 1 条。既有 SC-07「第一次发布检查需求说明留痕」，文件 `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`、方法 `testFirstCheckRequirementContent`。其输入保持原样。旧断言把缺少 LICENSE.md 等同于应准备 MIT，故由本单用例覆盖更精确的条件；其余发布说明断言继续分别验证。沿用 litenvi-node 的文件系统、命令和 HTTP 装配。

### EXPECT-01 发布检查需求说明只保留一份许可证正文，分别说明保留已有许可、清理重复副本、条款冲突待确认和缺失时准备许可证的条件。

##### SC-01 发布检查需求区分许可文件场景

从生产 HTTP 入口创建版本计划，读取自动生成的首轮发布检查需求。预期说明只保留一份许可证，包含沿用原文件、清理同款副本、冲突时人工确认和完全缺失时按已声明许可准备。当前文案直接以 LICENSE.md 缺失作为准备 MIT 的条件，本例预期断言失败。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testPublishCheckLicenseInstructions"}
```

运行 `node --test scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`。

定向运行实测 SC-01 在单份许可证指引处报 ERR_ASSERTION，符合预期红灯。
