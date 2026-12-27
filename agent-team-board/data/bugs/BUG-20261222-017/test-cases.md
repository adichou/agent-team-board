# BUG-20261222-017 测试用例

## 用例统计

- 新增红灯 1 例，覆盖 EXPECT-01。EXPECT-02 为既有护栏，豁免专用用例（见下）。
- 受影响既有用例（实测 2026-12-22，本单工作区）：5 个自建排除清单测试文件共 22 例在条目工作区布局全部于装配期失败（`i_installedAtbEnv` 报「npm 依赖未准备：cron-parser」，业务断言未执行），主仓布局全部通过。原场景输入及业务预期无需调整，修复（exclude 清单接线 `i_dependencyExcludeRoots()`）后应全部跑到原业务断言并通过。清单：

| 测试文件 | 用例数 | 影响 | 修订动作 |
| --- | --- | --- | --- |
| scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs | 7 | 装配期依赖检查失败 | 夹具 exclude 接线共享助手，用例不改 |
| scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs | 4 | 同上 | 同上 |
| scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs | 9 | 同上 | 同上 |
| scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs | 1 | 同上 | 同上 |
| scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs | 1 | 同上 | 同上 |

- 核查后不受影响（不修改）：`swift-manifest-bug-20261215-017.test.mjs`（4 例过）自带 `t_mock` 前布局判定；`mergeback-env-atbdir-async-bug-20261217-026.test.mjs`（1 例过）走共享 `i_ensureServer`（lite-board `f_excludeRoots` 已由 BUG-20261221-012 接线）。共享装配（mock-agent `i_resetHookWorld`、lite-board）世界由 BUG-20261221-012 修复并有 `mock-agent-worktree-bug-20261221-012` SC-01 护栏，不在本单范围；其余自建清单文件残余归 BUG-20261222-008。
- 本单执行命令（条目工作区内）：`node --test scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs`；开发后另跑受影响 5 文件与 `node --test scripts/tests/bin/agent/*.test.mjs` 回归。开发前 SC-01 红在 `assert.doesNotReject`（已装 cron-parser 被误判缺失），修复后转绿。
- 测试分区为 bin/agent，经模拟 Agent 的终端入口执行真实 ATB（入口由 hooks/hooks.json 声明的脚本承接），复用项目已有 litenvi-node，无新增依赖。

## 具体用例

### EXPECT-01 自建排除清单的测试世界在条目工作区布局下能通过依赖检查

自建 `fs.t_mock` 排除清单须涵盖依赖真实所在路径（工作区布局即存放根 `node_modules` 链接），验收：本单 SC-01 与上述 22 例既有用例在条目工作区布局全部通过装配期检查、跑到各自原业务断言并全部通过；主仓布局行为不变。

##### SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent

- 前置条件：条目工作区通过上层存放根链接解析已安装依赖；用例文件内常量自建排除清单（复刻残余形态：仅仓库根与 litenvi 库目录）装配内存看板。
- 操作：经模拟 Agent 运行 `atb list --json`。
- 预期：依赖检查命中存放根链接，启动不抛「npm 依赖未准备」，退出码为 0，输出 JSON 中的条目清单为空。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/self-exclude-worktree-bug-20261222-017.test.mjs",
  "method": "testSelfExcludeWorldStartsAgentFromWorktree"
}
```

### EXPECT-02 依赖检查的既有护栏与内存隔离不放宽

实际缺依赖时仍如实报告缺失；排除范围仅新增依赖链接子树，看板业务数据仍隔离在内存卷；主仓布局既有命令继续可执行。

豁免专用用例：上述行为均为现有护栏，继续由既有依赖检查（`i_installedAtbEnv` 对真实缺依赖报「npm 依赖未准备」）、`mock-agent-worktree-bug-20261221-012` SC-01（共享装配工作区护栏）与既有模拟 Agent 用例（内存看板隔离）覆盖，本单不新增重复用例。
