# BUG-20261219-014 main 本地打包在未装依赖的隔离工作树里执行：prepack 需要构建时 npm pack 失败（退出码 127）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T07:07:47.996Z

## 问题现象

idiom-defense 项目（/Users/adichou/Documents/src/idiom-defense，main 提交 dc43294）在看板点击发布，第⑨步「main 本地打包（保留产物）」失败：「npm pack 失败：npm error code 127；npm error path …/.atb-main-test/idiom-defense/pack-<运行号>；npm error command failed；npm error command sh -c vite build --logLevel warn」。

第⑥步 dev 本地打包、第⑦步合并、第⑧步 main 全量测试均已成功，发布停在打包：标签（第⑩步）、推送（第⑪步）、版本计划置为已发布（第⑫步）、发布到 npm（第⑬步）均未执行。受影响的是所有「prepack 钩子依赖 devDependencies 提供的命令」的 JS / TS 项目——该项目 prepack 为 `vite build --logLevel warn`，产物 files 含 dist，必须先构建。

根因（已定位，见 design.md）：scripts/lib/build-publish.mjs 的 f_mainPackStep 用 `git worktree add` 新建 main 的隔离工作树后直接调用 f_packToRunDir，没有在该工作树里安装依赖。第⑧步 main 全量测试走的 i_runMainTest 会先 npm ci / npm install，两处口径不一致；打包工作树里没有 node_modules，npm 生命周期脚本（prepack）的 PATH 上就没有 vite，npm pack 以退出码 127 失败。与 prepack 写成 `npm run build` 还是直接 `vite build` 无关，旧写法同样失败。

## 复现步骤

1. 准备环境与数据：任一 JS / TS 项目，package.json 含 prepack 钩子且钩子依赖 devDependencies 提供的命令（如 `"prepack": "vite build --logLevel warn"`），有 package-lock.json，产物文件名含构建产物（如 dist）。
2. 在看板对该项目点「发布」，等待动作清单走到第⑨步「main 本地打包（保留产物）」。
3. 记录出现问题的位置及结果：第⑨步失败，错误含「npm pack 失败」与「npm error code 127」、`npm error command sh -c <prepack 命令>`（如 `sh -c vite build --logLevel warn`）；运行置为失败，第⑩步及以后未执行，发布运行目录里没有本版本的 .tgz 产物。
4. 终端独立复现（可选）：`git worktree add <项目上级目录>/.atb-main-test/<项目名>/repro main --detach`，进入该目录执行 `npm pack --dry-run`，输出 `sh: vite: command not found`、`npm error code 127`——工作树里没有 node_modules。

## 期望行为

### EXPECT-01 main 打包前在隔离工作树里安装依赖，打包成功并保留产物

正常流程：第⑨步在 `git worktree add` 检出 main 后、执行 npm pack 前，先在打包工作树里安装依赖——工作树里有 package-lock.json 用 `npm ci`，没有用 `npm install`（与第⑧步 main 全量测试同一实现口径，安装时限同口径单独计，不占测试时限）。安装成功后 npm pack 成功，产物保留在发布运行目录用于第⑬步发布；打包隔离工作树用后照常清理（不残留）。

验收条件：上述复现步骤下第⑨步成功，错误不再出现；发布运行目录里有 `<name>@<version>.tgz`；命令账本可见在 `pack-<运行号>` 工作树目录里发起的 npm ci / npm install 调用（有锁文件时是 ci）；运行结束后打包工作树目录已不存在。prepack 不依赖依赖的纯 JS 包项目行为不变（打包仍成功，只是多了安装步骤）。

### EXPECT-02 安装失败时第⑨步失败并写明安装原因

异常流程：隔离工作树里依赖安装失败（npm ci / npm install 非零退出或超时）时，第⑨步按失败收尾：错误信息写明「安装依赖失败」及 npm 原因（与第⑧步安装失败同口径），运行置为失败，不产出 npm pack 产物，第⑩步及以后不执行；打包工作树照常清理，可修复后重新发布。

验收条件：注入安装失败后，第⑨步状态为 failed 且错误含「安装依赖失败」；运行状态 failed；运行目录无 .tgz；发布到 npm 等后续步骤未发起。

## 用例与交接

规格与用例映射、影响清单和执行命令见本目录 test-cases.md；根因、方案与调用链核对见 design.md。
