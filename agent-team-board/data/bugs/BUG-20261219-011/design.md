# 设计 — BUG-20261219-011 全量测试基线红灯：SC-12 指南引用的源码路径与函数名真实存在（REQ-20261218-011 改名 i_manifestTestTargets 未同步指南与测试）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261218-011（经 `atb list --json` 核验单号真实存在）——该单将 Swift 清单解析函数由 `f_manifestTestTargets` 改名为 `i_manifestTestTargets`（现见 scripts/lib/stack-support/swift/lintest-info.mjs 第 56 行），改名时未同步两处引用方：指南正文与 SC-12 抽核清单。

## 根因分析

改名落地只改了源码定义与调用点，漏了「文档引用」与「文档守护测试」两个消费方，两处都还写着旧名：

1. **指南正文**（skills/references/stack-support.md 第 164 行，Swift 教训一节）写着「现行 `f_manifestTestTargets` 按括号深度配对、字符串感知」——SC-12 预期 3 断言「指南引用的符号在对应源码里能找到」，指南引用旧名本身不直接判负，但它和第 2 处共同指向同一个未同步事实。
2. **SC-12 抽核清单**（stack-support-doc-req-20261216-002.test.mjs 的 `symbolChecks` 数组）里有一项 `['scripts/lib/stack-support/swift/lintest-info.mjs', 'f_manifestTestTargets']`。该数组每项做两个断言：`doc.includes(symbol)`（指南引用该符号）与源码文件 `\b${symbol}\b` 匹配（源码定义该符号）。改名后源码里已无 `f_manifestTestTargets`，第二个断言失败，报错「lintest-info.mjs 应定义 f_manifestTestTargets」。

两者同源：改名单（REQ-20261218-011）交付时全量测试未覆盖到该文件（或未跑全量），合回后基线暴露。属纯文档/测试断言不同步，不涉及任何业务行为变化。

## 方案

**开源选型（REQ-20260909-015）**：本单为文档引用与测试断言同步，不引入任何新依赖，无需评估开源库、不创建 licenses.md。

修复两处引用方到现名，源码零改动：

1. 指南第 164 行：`f_manifestTestTargets` → `i_manifestTestTargets`。
2. SC-12 `symbolChecks` 数组：lintest-info.mjs 一项 `f_manifestTestTargets` → `i_manifestTestTargets`（只改这一项，其余抽核项不动）。

分析轮已登记守护用例 SC-13（同文件新增 `testGuideUsesRenamedManifestTestTargets`，红灯）：断言指南引用现名、不再出现旧名、现名在源码真实定义——防止下次改名再漏指南；SC-12 自身作为基线恢复的验收用例（登记引用，当前红灯，修复后转绿）。

## 风险与边界

- 改动范围严格限定为指南一行 + 测试抽核清单一行 + 本条目文档；不改 lintest-info.mjs 及其他业务源码，不改其他已确认用例。
- 指南随 npm 包分发，改的是正文一词，不触发打包门禁（不含完整单号、不含禁用引用）。
- 指南教训一节描述的机制（括号深度配对、字符串感知）在现名函数中保持不变，改名只换符号名，教训内容不失真。
