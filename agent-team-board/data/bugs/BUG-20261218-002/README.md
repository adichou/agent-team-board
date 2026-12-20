# BUG-20261218-002 未声明 TypeScript 的提示词用例因夹具清单带入 TypeScript 而失败

## 问题现象

在历史基线 `d4921f65c`，提示词测试的 SC-04 报告分析领取提示出现 TypeScript，另外三条用例通过。测试夹具复制了根 `package.json`，其中的 `dependencies.typescript` 被带入模拟项目，产品按这份清单正确识别为 TypeScript。

当前分析基线已包含 BUG-20261217-007 的修复提交 `6f90b4746`。该提交为未声明场景显式移除了两处 TypeScript 依赖声明，现状复跑四条均通过。

## 复现步骤

1. 在包含历史基线 `d4921f65c` 的独立检出目录，按其锁文件执行 `npm ci`。
2. 执行 `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`。该命令通过 lite 夹具驱动真实 `atb refine next` 与 `atb loop prompt` 入口。
3. 历史记录中，SC-04 首次检查领取提示时在 `doesNotMatch(/TypeScript/)` 失败。当前工作区用同一命令复核，四条均通过。

## 预期行为

夹具声明未启用 TypeScript 时，生成清单的 `dependencies` 与 `devDependencies` 均无 `typescript`。分析领取与开发调度提示均标注 Node.js，全文无 TypeScript 字样。实际声明 TypeScript 的项目和与 Swift 并存的场景仍能识别。验收以关联文件四条用例全部通过为准。

### 界面展示

不涉及界面改动。观察入口是 CLI 和测试输出。
