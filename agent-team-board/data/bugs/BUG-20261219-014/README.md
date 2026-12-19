# BUG-20261219-014 main 本地打包在未装依赖的隔离工作树里执行：prepack 需要构建时 npm pack 失败（退出码 127）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T07:07:47.996Z

## 现象

现象：idiom-defense 项目（/Users/adichou/Documents/src/idiom-defense，main 提交 dc43294）点击发布，第⑨步「main 本地打包（保留产物）」失败：「npm pack 失败：npm error code 127；npm error path …/.atb-main-test/idiom-defense/pack-<运行号>；npm error command failed；npm error command sh -c vite build --logLevel warn」。第⑥步 dev 本地打包、第⑦步合并、第⑧步 main 全量测试均已成功，发布停在打包，标签、推送、发布到 npm 均未执行。复现步骤：1) 项目 package.json 含 prepack 钩子且钩子依赖 devDependencies 提供的命令（该项目 prepack 为 vite build --logLevel warn，产物 files 含 dist，必须先构建）；2) 在看板对该项目执行发布，走到第⑨步；3) 打包失败，原因如上。另可在终端复现：git worktree add <项目上级目录>/.atb-main-test/<项目名>/repro main --detach，进入该目录执行 npm pack --dry-run，输出 sh: vite: command not found、npm error code 127。根因：scripts/lib/build-publish.mjs 的 f_mainPackStep 用 git worktree add 新建隔离工作树后直接调用 f_packToRunDir，没有在该工作树里安装依赖（第⑧步 main 全量测试走的 i_runMainTest 会先 npm ci / npm install，两处口径不一致）；工作树里没有 node_modules，npm 生命周期脚本的 PATH 上就没有 vite。与钩子写成 npm run build 还是直接 vite build 无关，旧写法同样失败。预期行为：main 本地打包在安装依赖后的隔离工作树里执行（有锁文件用 npm ci、否则 npm install，与 main 全量测试同一实现与时限口径），打包成功并保留产物；安装失败时该步失败并写明安装原因；隔离目录用后照常清理。同时请核对旧发布流程（f_packToRunDir 的其他调用方）是否存在同类问题。验证方式：上述复现步骤下第⑨步成功；prepack 不依赖依赖的纯 JS 包项目行为不变。

## 复现步骤

1.

## 期望行为
