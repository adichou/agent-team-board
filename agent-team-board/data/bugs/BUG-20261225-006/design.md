# 设计 — BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（设置新增「项目目录」分区统一管理分类路径；状态 merged，经 `atb list` 核验存在）。

引入提交：`8b662d95e`（test: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800，与功能提交 4a31c4a9b 同批合回）。`git show 8b662d95e --stat` 显示该提交删除了 6 个测试文件：

1. `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（-99 行）
2. `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`（-233 行）
3. `scripts/tests/ui/build/release-diff-entry-move-req-20261220-009.test.mjs`（-63 行）
4. `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（-578 行）
5. `scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs`（-216 行）
6. `scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs`（-203 行）

### 证据链

1. `scripts/tests/config/eslint.config.test.mjs:1322` 起的 `f_AFFECTED_FILES` 数组仍逐条包含上述 6 个路径（现文件第 1389、1390、1392、1399、1400、1463 行）；6 个路径 `ls` 全部不存在。
2. SC-03 用例（同文件 1609 行起）对 `f_AFFECTED_FILES` 逐个 `liteFs.readFileSync(path.join(f_REPO, rel), 'utf8')` 后跑四要素扫描——第一个缺失文件（按数组顺序为 release-diff-add-files-req-20261216-018）即抛 ENOENT，用例以 testCodeFailure 崩溃。
3. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 5491（`not ok 1002`），错误消息与堆栈指向 `eslint.config.test.mjs:1616` 的 readFileSync。
4. 主仓单跑 2 遍：均 `not ok 39 - REQ-20261215-007 SC-03 …`（40 pass / 1 fail），失败稳定。
5. 时间线：上一轮（fulltest-2026-12-25T04-25-32-634Z.log，8b662d95e 合回前）全量无此失败；8b662d95e 合回后本轮出现。
6. 排除项：4a31c4a9b（同批功能提交）不动该清单与这 6 个文件之外的测试文件；BUG-20261225-001/002/003 三个合回不触及 eslint.config.test.mjs（`git show --stat` 核对）。

### 修复落点

`scripts/tests/config/eslint.config.test.mjs` f_AFFECTED_FILES 清理 6 条陈旧条目；是否把 REQ-20261221-004 新增用例纳入镜像基线由人工按该清单登记口径定；建议补「清单条目文件存在」前置断言防复发。
