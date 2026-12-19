# BUG-20261219-012 npm pack 产物校验误报：prepack 钩子往 stdout 打印时 --json 输出解析失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T06:38:47.347Z

## 问题现象

现象：在 idiom-defense 项目（/Users/adichou/Documents/src/idiom-defense，dev 分支，提交 769622a）执行 dev 本地打包失败，报「npm pack 产物校验失败：期望 idiom-defense@0.2.0（idiom-defense-0.2.0.tgz），实际 ?@?（无文件名）」。但手工在临时目录执行 npm pack --json --pack-destination 退出码 0、tgz 正常生成——打包本身是成功的，失败只发生在产物校验环节。

触发条件：项目 package.json 含 prepack 钩子（该项目为 `"prepack": "npm run build"`），钩子脚本往 stdout 打印（vite build 把构建日志打到 stdout）。npm pack 的退出码与产物都正常，只是 stdout 里除了 pack 自身的 `--json` 数组，前面还混着一大段构建日志。

根因：scripts/lib/build-publish.mjs 的 f_packToRunDir 对 npm pack --json 的整段 stdout 直接 `JSON.parse`，prepack 钩子的输出混在里面导致解析失败、info 被置 null，产物校验一律报成 `?@?（无文件名）`——既掩盖了「打包其实成功」的事实，也把「输出不是 JSON」和「打包出来的包名/版本不符」两类不同的问题混成同一句报错。

受影响范围：凡 package.json 带 prepack / prepare 等会往 stdout 打印的生命周期钩子的项目，发布动作清单的第⑥步（dev 本地打包）与第⑨步（main 本地打包）都会误报失败，发布流程卡死在打包步。无钩子、输出干净的项目不受影响。

## 复现步骤

1. 项目 package.json 含 prepack 钩子，钩子脚本往 stdout 打印（如 `"prepack": "npm run build"`，vite build 把构建日志打到 stdout；此时 npm pack --json 的输出形状是「构建日志噪声在前、JSON 数组在末尾」）。
2. 在看板对该项目发起发布并确认执行，进入动作清单第⑥步「dev 本地打包（成功后删除产物）」。
3. 实际结果：npm pack 退出码 0、tgz 正常生成，但该步失败，报「npm pack 产物校验失败：期望 <包名>@<版本>（<文件名>.tgz），实际 ?@?（无文件名）」，发布运行失败收尾，后续步骤不执行。

黑盒回归入口：`scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs`（经 lite 链驱动发布运行接口，npm pack 在命令边界打桩为「prepack 噪声 + 末尾 JSON 数组」的真实形状）。

## 期望行为

### EXPECT-01 prepack 输出混入 stdout 时，打包校验仍通过

npm pack 退出码为 0 时，产物校验只读取 npm pack 自身的 JSON 输出（例如从 stdout 末尾提取 JSON 数组，或隔离 prepack 钩子输出），不被混入的钩子日志干扰：prepack 往 stdout 打印构建日志时，第⑥步 dev 打包与第⑨步 main 打包都应正常完成，步骤说明含产物文件名，发布流程继续往后走。

### EXPECT-02 stdout 解析不到 JSON 时，失败原因可区分并保留输出片段

确实从 stdout 解析不到产物 JSON 时，错误原因要能区分「输出不是 JSON」与「包名/版本不符」两类失败，并保留 stdout 片段供排查；不再报成 `实际 ?@?（无文件名）` 这种身份不明的误报。包名/版本不符时仍按原口径报「期望 …，实际 …」（既有行为保持，属护栏口径，不另设红灯用例）。

### 界面设计

不涉及界面改动：失败原因仍展示在既有发布页的动作清单步骤错误与运行错误面板里，只改错误文案的内容，不改布局与交互。

### 验收说明

- 复现步骤 1～3 的场景下（prepack 往 stdout 打印），dev 本地打包成功、发布可继续；无 prepack 钩子的项目行为不变。
- stdout 完全没有 JSON 时，dev 打包步失败，错误信息点明输出不是 JSON 并带 stdout 片段，后续步骤不执行。
- 回归用例：`node --test scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs`（2 例，见 test-cases.md）。
