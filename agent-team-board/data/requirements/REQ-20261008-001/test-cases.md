# 测试用例 — REQ-20261008-001 插件自身源码写入门禁支持非 dev/main 分支豁免

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| B01 | dev 分支无锁，Write/Edit 已有插件源码被拒绝 | 高 | 通过 |
| B02 | main 分支无锁，创建新源码/测试文件被拒绝 | 高 | 通过 |
| B03 | dev/main 分支有有效锁，沿用现有源码写入放行规则 | 高 | 通过 |
| B04 | codex/tdd-mock 分支无锁，修改已有源码放行 | 高 | 通过 |
| B05 | codex/tdd-mock 分支无锁，新建 scripts/tests/reqirement 内测试放行 | 高 | 通过 |
| B06 | 其他分支对 commands/skills/hooks/manifest 等既有受保护源码路径同样适用 | 高 | 通过 |
| B07 | Bash 在特性分支使用 sed/tee/重定向/cp/mv，按实际写目标放行源码写入 | 高 | 通过 |
| B08 | Bash 在 dev/main 使用相同改写形式，无锁仍拒绝 | 高 | 通过 |
| B09 | cwd 是另一仓库的特性分支，实际目标插件工作区在 dev/main，无锁仍拒绝 | 高 | 通过 |
| B10 | cwd 在 dev/main，实际目标插件独立 worktree 在特性分支，按目标 worktree 放行 | 高 | 通过 |
| B11 | 软链接指向实际 dev/main 插件源码，无锁仍拒绝；目标特性分支则豁免 | 高 | 通过 |
| B12 | 新建多层目录和文件，经最近存在祖先正确定位目标工作区分支 | 高 | 通过 |
| B13 | Bash 多目标涉及无锁 dev/main 与特性分支，不因部分目标豁免放行受保护写入 | 高 | 通过 |
| B14 | 非 Git、detached HEAD、查询失败和超时不获得分支豁免 | 高 | 通过 |
| B15 | 分支名 codex/dev-tool、main-refactor 不被误判为 dev/main | 中 | 通过 |
| B16 | 工具调用间从特性分支切到 dev/main，下一次无锁写入被拒绝，无旧缓存放行 | 高 | 通过 |
| B17 | 特性分支直写 runtime/status 或执行人工状态操作仍按既有规则拒绝 | 高 | 通过 |
| B18 | 特性分支 git commit 仍执行现有主题、pathspec 与提交范围门禁 | 高 | 通过 |
| B19 | 既有条目用户文档和发布文档豁免行为保持一致 | 中 | 通过 |
| B20 | 只读访问不增加分支或认领锁限制，现有守卫回归及 npm test 全量通过 | 高 | 通过 |

## 可执行测试

- 用例文件：`scripts/tests/req-20261008-001.test.mjs`（先红后绿；B01–B19 逐条映射，B20 由该文件只读回归 + npm test 全量覆盖）。
- 每个场景在临时目录构造真实 Git 仓库（含 `git worktree` 独立工作树与嵌套仓库）承载守卫副本，按分支矩阵断言 file / bash 两模式退出码。
- 分支查询采用纯 fs 读取（`.git/HEAD`，含 worktree `.git` 文件重定向），无子进程查询面；「查询失败/超时」以 HEAD 损坏/缺失模拟，统一按不豁免（fail-closed）断言。

## 红绿记录

- 2026-10-08 红：`node scripts/tests/req-20261008-001.test.mjs` 实现 10 个用例未通过（B04–B07、B10、B11、B12、B13、B15、B16——全部为「特性分支应放行」的豁免面；B01–B03、B08、B09、B14、B17–B20 既有拦截面先通过）。
- 2026-10-08 绿：实现 `scripts/state-guard.mjs` 分支豁免后同命令全部通过；守卫回归 `code-guard.test.mjs` / `state-guard-20260917-002.test.mjs` / `origin-guard.test.mjs` 全部通过；`npm test` 全量 400 个测试文件失败 0。
- 实现中发现并修复一个重构引入的回归：`pluginRootNormOf` 对「目标不存在」场景一度丢失剩余段（relPosix 取了祖先相对路径），导致新建文件被判为不命中保护面——code-guard S2/NF1/NF2 三个既有用例抓出，修复后恢复；该回归未离开本单开发过程（红绿均在实施内完成）。
