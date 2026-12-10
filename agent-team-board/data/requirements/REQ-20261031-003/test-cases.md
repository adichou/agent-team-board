# 测试用例 — REQ-20261031-003 blackbox收编：隐藏模块顶层用例退役

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 本单为退役删除类需求：实现 = 删除 38 个顶层测试文件（35 隐藏模块 + 3 官网 lib 建议）+
> 修复存量交叉引用；守卫测试 `blackbox-retire-req-20261031-003.test.mjs` 承担台账与防回潮核验。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| G1 | 台账完整性：38 条（35 模块顶层 + 3 官网 lib 建议）、name 唯一、模块分组计数与 README 一致（marketing 16=13+3、discussion 13、release 8、file-board 1）、kind/gist/单号格式合法、site-lib 恰为 site-lang/site-materials/webapp-profile | P0 | 通过 |
| G2 | 退役核验：38 个顶层测试文件在 scripts/tests/ 全部不存在（防回潮）；跑红时点文件均在场 | P0 | 通过 |
| G3 | 隐藏态承接核验：SC-PROJECT-05、SC-PROJECT-08 在 blackbox/project/project.test.mjs 真实存在（隐藏模块场景组本期不建设，由既有场景承接） | P1 | 通过 |
| G4 | 存量解耦核验：action-completion-req-20261007-001 不再读取已退役 file-board.test.mjs，且 files-cache-legacy.mjs 保留路径仍在（原 9 条业务断言承接不受影响）；跑红时点仍存在读取引用 | P0 | 通过 |
| EV | 覆盖率套件内自证（REQ-20261021-011）：辅助模块 retire-guard-req-20261031-003.mjs 全函数执行、分支覆盖 100%、插桩执行源码与磁盘 SHA-256 一致，插桩仅限子进程不泄漏 | P0 | 通过 |
| R1 | 全量回归：`npm test` 全量通过（run-all 顺序执行，删除 38 文件后无失败、无遗留引用） | P0 | 通过 |
