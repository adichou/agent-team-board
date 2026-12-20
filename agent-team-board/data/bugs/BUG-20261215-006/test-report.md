# 测试报告 — BUG-20261215-006 版本合并的警告留痕在重放落账时丢失：「请手工核对」类警告到不了版本记录

- 时间：2026-12-15T23:28:13.082Z
- 执行者：dev-f1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-006
- 上报时工作区 HEAD：59d173fca300c5f712de6694cb71d980ac6c0a00

复核上报：合并警告随 i_finishMerge 同一次落盘持久化（成功/失败分支同路径、整组替换），版本详情合并面板只读警告区块（i18n 双语）；lint 0/0，SC-01~04 单跑 3 遍全绿、同族并行 6 遍本单 4 例全绿（21/21 全绿 5 遍，1 遍相邻单 SC-07 偶发已登记 BUG-20261216-002）。引入来源：BUG-20261215-005。

## 明细

验证范围（litenvi v2 口径）：lint 静态扫描 + 本单关联用例，不跑全量。执行目录：条目工作区
`/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-006`。

### 已验证

- 静态检查：`npm run lint`（eslint . --max-warnings 0）→ 0 错误 0 警告，exit 0。
- 本单关联用例（4 例，scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs）：
  - 单跑 3 遍：每遍 4 pass / 0 fail，exit 0（single-run-1~3.log）。
  - 界面用例稳定性复核：与相邻同族文件（build-i18n-bug-20261208-001、build-deps-req-20261208-003）
    三文件并行 6 遍，本单 4 例 6/6 全绿；组合 21/21 全绿 5 遍（parallel-run.log、parallel-run-2~5.log）。
- 受影响既有用例抽查：build-i18n 单跑 10/10 全绿（i18n-alone.log，新增「合并警告」词条不影响
  中英同步断言）；不含本单文件的同族并行 17/17 全绿（parallel-noitem.log）。

### 未验证 / 阻塞项

- 全量测试未跑（v2 口径豁免，不作为本单证据口径）。
- 覆盖率未测：不报告覆盖率数字。

### 过程观察（已另立单跟踪，不影响本单结论）

- 并行第 1 遍出现相邻单（BUG-20261208-001，已完成）SC-07 一例断言失败：`.bld-docs-gate`
  提交门禁缺口行残留中文，绿锚点（AI 翻译按钮已翻译）已通过、失败在其后；同组合复跑 5 遍全绿、
  该用例单跑全绿、不含本单文件的并行全绿——与本单改动无机制关联，疑似该用例两次断言之间状态
  请求插空完成、面板重渲染回中文原文（用例稳定性问题），已登记 BUG-20261216-002 跟踪。

测试输出留档：`agent-team-board/runtime/dispatch/runs/run-20261216-1083/`（应用数据，本地留存）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:04:43.677Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-006 · 587bc51d2e233dfdff878811c5ef80dfb0bc54cd · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:06:24.502Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-006 · 587bc51d2e233dfdff878811c5ef80dfb0bc54cd · `node --test --test-name-pattern ^(?:SC-01 合并警告落账到版本记录且重放证据保留|SC-02 重新合并后不残留旧警告|SC-03 失败分支警告同路径落账且重试后清空|SC-04 版本详情展示已落账的合并警告)$ scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合并警告落账到版本记录且重放证据保留
ok 2 - SC-02 重新合并后不残留旧警告
ok 3 - SC-03 失败分支警告同路径落账且重试后清空
ok 4 - SC-04 版本详情展示已落账的合并警告
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:06:27.862Z · /Users/adichou/Documents/src/agent-team-board · 350c18f66d6ceeb1638aa5fc8e47c3c2ed72d048 · `node --test --test-name-pattern ^(?:SC-01 合并警告落账到版本记录且重放证据保留|SC-02 重新合并后不残留旧警告|SC-03 失败分支警告同路径落账且重试后清空|SC-04 版本详情展示已落账的合并警告)$ scripts/tests/ui/build/build-merge-warnings-bug-20261215-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合并警告落账到版本记录且重放证据保留
ok 2 - SC-02 重新合并后不残留旧警告
ok 3 - SC-03 失败分支警告同路径落账且重试后清空
ok 4 - SC-04 版本详情展示已落账的合并警告
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-006/1797379483566-8db5430e`。
