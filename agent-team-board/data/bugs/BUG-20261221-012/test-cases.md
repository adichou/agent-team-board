# BUG-20261221-012 测试用例

## 用例统计

- 新增红灯 1 例，覆盖 EXPECT-01。EXPECT-02 为既有护栏。
- 既有合回测试（`mergeback-rerun-failed-bug-20261217-014.test.mjs`）复测 4 例均受启动缺陷影响。原场景输入及业务预期无需调整，修复共享装配后应重新执行到原业务断言。其余调用方同样复用共享安装入口，规格未改变它们的业务断言。
- 在条目独立工作区执行 `node --test scripts/tests/bin/agent/mock-agent-worktree-bug-20261221-012.test.mjs`。开发前 SC-01 在启动不应拒绝的断言报 `ERR_ASSERTION`（已安装的 cron-parser 被误判缺失）；修复共享装配后该用例转绿，详见 test-report.md。
- 测试分区为 bin/agent，经模拟 Agent 的终端入口执行真实 ATB，复用项目已有 litenvi-node。

## 具体用例

### EXPECT-01 模拟 Agent 能从条目工作区启动 ATB

上层存放目录链接指向已安装的依赖时，既有文件系统模拟装配应能解析依赖，`atb list --json` 对空看板成功退出且返回空条目清单，调用方无需逐个测试文件添加该路径。

##### SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板

- 前置条件：工作区通过上层链接解析已安装依赖。创建标准空看板模拟环境。
- 操作：经模拟 Agent 运行 `atb list --json`。
- 预期：启动成功，退出码为 0，输出 JSON 中的条目清单为空。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-worktree-bug-20261221-012.test.mjs",
  "method": "testMockAgentListsFromWorktree"
}
```

### EXPECT-02 保留安装检查与测试隔离

主仓布局下既有命令继续可执行；实际缺依赖时仍报告缺失；内存看板数据仍由文件系统模拟隔离。

豁免专用用例：上述行为均为现有护栏，继续由现有安装检查和模拟 Agent 测试覆盖。
