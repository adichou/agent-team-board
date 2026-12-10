# 测试报告 — REQ-20261127-002 完善 worktree 合回前后验证并在条目详情展示自测报告

- 时间：2026-11-27T08:06:10.273Z
- 执行者：codex-worktree-verification
- 测试框架：Node.js / Playwright
- 覆盖率：未统计

## 总结

已实现条目工作区合回前 lint 与关联用例验证、目标分支变化后重新验证、合回后按依赖变化安装、主工作区复验和代码检视、失败步骤重试。条目详情显示三阶段自测报告和当前查看目录的报告。npm run lint 通过，收口 CLI 37 例、相关页面 56 例、国际化 4 例通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
