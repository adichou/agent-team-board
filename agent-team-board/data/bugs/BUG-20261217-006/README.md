# BUG-20261217-006 发布打包门禁红灯：skills/references/stack-support.md 含完整单号与 ut-swift 引用

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T22:41:29.817Z

## 现象

问题现象：两个打包门禁用例失败。SC-03「发布包不含 ut-swift 引用」：发布包文件 skills/references/stack-support.md 不应包含 ut-swift 引用，实际包含。SC-PACK-01「打包 skills 文档全文无单号且扫描覆盖发布清单」：打包 skills 文档不应出现完整单号，命中 1 个文件，即 skills/references/stack-support.md 第 9 行的 REQ-20261216-002（「本文随技术栈接入条目复核更新」一句）。
复现步骤：在项目根执行 npm test，查看 package.test.mjs 与 swift-tech-refs-bug-20261215-016.test.mjs 的失败输出。
预期行为：发布包里的技能文档不引用未发布的 ut-swift，也不出现条目单号；文档措辞应改为不带单号的说法。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z.log 与同目录 fulltest-2026-12-16T20-13-03-977Z-disposition.md

## 复现步骤

1.

## 期望行为
