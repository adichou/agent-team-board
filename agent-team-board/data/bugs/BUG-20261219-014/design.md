# 设计 — BUG-20261219-014 main 本地打包在未装依赖的隔离工作树里执行：prepack 需要构建时 npm pack 失败（退出码 127）

> 由 AI 分析补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（发布模块整体流程优化，动作清单十三步中新增第⑨步 main 本地打包；`atb list` 已核验该单真实存在、已合入）。该单引入 f_mainPackStep 时即在隔离工作树直接打包，未装依赖的口径自引入起存在。

## 根因分析

scripts/lib/build-publish.mjs 的 f_mainPackStep（第⑨步）：`git worktree add <...>/.atb-main-test/<项目名>/pack-<运行号> <mainSha> --detach` 后直接调 f_packToRunDir(dataDir, worktree, run) 执行 npm pack。npm pack 会执行 prepack 生命周期脚本，脚本的 PATH 来自工作树内的 node_modules/.bin；隔离工作树是新检出，没有 node_modules，凡 prepack 依赖 devDependencies 提供的命令（如 vite）即报 `sh: vite: command not found`，npm 退出码 127。

对照调用链（第⑧步）：main 全量测试走 scripts/lib/build-main-test.mjs 的 i_runMainTest，同样 `git worktree add` 后**先** `npm ci`（有 package-lock.json）/ `npm install`（无锁文件，`--no-audit --no-fund`），时限 f_INSTALL_TIMEOUT_MS = 600000 单独计，失败抛 i_AtbError「main 隔离目录安装依赖失败：…」/ 超时「main 隔离目录安装依赖超时（10 分钟）…」——第⑧步与第⑨步对「隔离工作树要不要装依赖」口径不一致，这是缺陷本体。

同类问题核对（f_packToRunDir 的其他调用方）：另一调用方是第⑥步 f_devPackStep，打包目录是项目根（root）。root 的依赖由第⑤步 dev 全量测试安装（build-publish.mjs 第 652 行同一套 npm ci / install 口径），dev 打包与其同用 root 的 node_modules，口径一致，**不存在同类缺陷**，本单不改。SwiftPM 项目（Package.swift）不走 npm 打包通路，不受影响（REQ-20261216-012 的 main 全量测试 Swift 通路同理不做 npm 安装）。

## 方案

第⑨步在 worktree add 之后、f_packToRunDir 之前，对打包工作树安装依赖：复用 i_runMainTest 的安装实现（建议在 build-main-test.mjs 抽出共享的「隔离工作树装依赖」内部接口，或按同一写法在 f_mainPackStep 内实现）——按工作树实际检出的清单判定：有 package-lock.json 用 `npm ci --no-audit --no-fund`，否则 `npm install --no-audit --no-fund`；时限沿用 f_INSTALL_TIMEOUT_MS（10 分钟）单独计；失败抛错口径与第⑧步一致：「main 隔离目录安装依赖失败：<npm 原因摘要>」/ 超时「main 隔离目录安装依赖超时（10 分钟）」，由运行循环按失败落账到第⑨步。finally 里既有的 i_removeWorktree 清理不动（安装失败也清理）。不改变 dev 打包、合并、main 全量测试的任何行为。

**开源选型（REQ-20260909-015）**：本单为既有流程补一步依赖安装，全部复用项目内既有实现（build-main-test.mjs 的 npm ci / install 口径），不引入任何新的开源依赖，无 licenses.md。

## 风险与边界

- 安装耗时计入第⑨步：npm ci 在真实项目可达数分钟，页面进度按步骤状态展示「running」，与第⑧步安装同口径，不另设进度粒度。
- npm ci 会按锁文件重装整树：打包工作树是逐次新建的隔离目录，不影响 root 与其他工作树；安装失败的清理由既有 finally 保证。
- 纯 JS 包（无 prepack 或 prepack 不依赖依赖）：多一次安装步骤但结果不变；无 package.json 的项目第⑨步照旧跳过。
- 调试链接（BUG-20261218-016 的 dev 侧恢复逻辑）只涉及 root，打包工作树按锁文件装 npm 版本，无需恢复逻辑。
