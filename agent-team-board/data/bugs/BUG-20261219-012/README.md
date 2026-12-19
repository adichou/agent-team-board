# BUG-20261219-012 npm pack 产物校验误报：prepack 钩子往 stdout 打印时 --json 输出解析失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T06:38:47.347Z

## 现象

现象：在 idiom-defense 项目（/Users/adichou/Documents/src/idiom-defense，dev 分支，提交 769622a）执行 dev 本地打包失败，报「npm pack 产物校验失败：期望 idiom-defense@0.2.0（idiom-defense-0.2.0.tgz），实际 ?@?（无文件名）」。但手工在临时目录执行 npm pack --json --pack-destination 退出码 0、tgz 正常生成。复现步骤：1) 项目 package.json 含 prepack 钩子，钩子脚本往 stdout 打印（该项目 prepack 为 npm run build，vite build 把构建日志打到 stdout）；2) 在看板对该项目执行 dev 本地打包（成功后删除产物）；3) 运行失败，原因如上。根因：scripts/lib/build-publish.mjs 的 f_packToRunDir 对 npm pack --json 的整段 stdout 直接 JSON.parse，prepack 钩子的 stdout 混在其中导致解析失败、info=null，校验一律报成 ?@?（无文件名），且掩盖了「打包其实成功」的事实。预期行为：产物校验只读取 npm pack 自身的 JSON 输出（例如从 stdout 末尾提取 JSON 数组，或隔离 prepack 钩子输出），打包成功时校验通过；确实解析不到时错误原因要能区分「输出非 JSON」与「名称/版本不符」，并保留 stdout 片段供排查。验证方式：上述复现步骤下本地打包成功；对无 prepack 钩子的项目行为不变。

## 复现步骤

1.

## 期望行为
