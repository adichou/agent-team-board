# REQ-20261116-003 main 分支禁止 file:/link: 本地依赖

- 状态：submitted（待人工接受）
- 创建：2026-11-16T07:15:26.296Z

## 描述

开发分支允许用 file:/link: 引用平级仓联调（litenvi-node、atb-eslint-plugin、agent-team-board 互引）；合入 main 分支前须替换为依赖包的合适正式版本——本地依赖进 main 会导致其他机器/CI 无法安装、发布时被打成捆绑快照、目录移动后声明悬空。atb-eslint-plugin 的 no-loose-dependency-specs 已按此口径取消本地来源白名单检测（ESLint 不再管这件事），main 分支守护由本需求承接（守护机制待定：CI 检查或提交流程约束）。

## 验收标准

- [ ] （待补充）
