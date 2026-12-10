# 测试报告 — REQ-20261125-005 开发中的条目改用独立 worktree：合回 dev 后才体现在看板目录；无法收口时停放现场，怀疑用例有误时退回本单重新分析

- 时间：2026-11-26T07:29:49.818Z
- 执行者：codex-worktree-resume
- 测试框架：node:test、Playwright、ESLint、真实 Git
- 覆盖率：未统计

## 总结

关联测试 62 例及 lint 通过。真实 Git 验证来源分支重试、内容冲突保留及清理重试。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
