# REQ-20261216-006 Swift 相关测试改用 litenvi-node 的 lite-cmd-swift 替身，移除各测试文件里重复的 swift 桩

- 状态：submitted（待人工接受）
- 创建：2026-12-16T01:16:40.707Z

## 描述

## 背景

REQ-20261215-002（ATB 支持 Swift 技术栈优化）引入了 Swift 关联用例与全量验证后，测试里对 swift 命令的模拟都是在各测试文件内现场写的：用 `mgr.t_defineUserCommand('swift')` 注册替身，每次调用把 argv 和 cwd 记进账本，再按命令形态（`swift test --filter`、`swift test`、`swift package`）返回预设的退出码与输出。

目前有 4 个测试文件各有一份：

- scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
- scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs
- scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs
- scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs（异步面、按 --filter 实参查表，形态不同）

前 3 份的 core 逻辑几乎相同。

## 痛点

- 同一份 swift 替身抄了多份，命令形态或输出格式调整时要逐个文件改，容易漏。
- 各处手拼的 Swift Testing 输出行格式互不一致。
- litenvi-node 计划提供公共的 swift 替身（litenvi-node 仓库的需求：新增 lite-cmd-swift，登记编号见其看板 REQ-20261216-001），本仓库继续各写各的会与库能力重复。

## 规格

1. 升级 litenvi-node 依赖到包含 lite-cmd-swift 的版本。
2. 上述 4 个测试文件的 swift 替身改为使用 `litenvi-node/lite-cmd-swift.mjs`：删除文件内的 `f_installSwift`，应答槽位、调用账本改由库提供。
3. 各用例的场景断言保持不变：命令选择（恰好一次、在项目根、不执行 npm test）、执行记录判定、零匹配不放行、编译失败与断言失败可定位等预期不得因替换而放宽或删除。
4. 用例中途改写应答以模拟「修复后复测」的写法（如 SC-08）继续可用。
5. 替换后 Swift Testing 输出行统一由库的输出生成函数产出，不再手拼。

## 验收标准

- 4 个测试文件内不再有 `t_defineUserCommand('swift')` 的替身定义。
- 本单关联用例与上述 4 个文件涉及的既有用例全部通过，断言条目不减少。
- `npm run lint` 0 错误 0 警告。

## 前置依赖

- litenvi-node 的 REQ-20261216-001（新增 lite-cmd-swift）须先发布可用版本。

## 验收标准

- [ ] （待补充）
