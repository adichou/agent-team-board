# BUG-20261219-012 用例清单（npm pack 输出解析抗 prepack 噪声与错误分类）

本单修复发布动作清单第⑥步（dev 本地打包）与第⑨步（main 本地打包）共用的 `f_packToRunDir` 对 npm pack --json 输出的解析：prepack 钩子往 stdout 打印时不再误报校验失败；stdout 解析不到 JSON 时错误原因可区分并保留输出片段。用例经 lite 链黑盒驱动发布运行接口（创建运行 → 启动 → 读运行记录 run.json 观察步骤落账与运行错误），npm pack 在命令边界打桩为真实形状输出。

## 用例统计

- **总数**：2 条红灯用例（SC-01 / SC-02，均登记 code-ref-js、实现前实测红灯）；护栏口径（包名/版本不符仍按原文案报）沿用既有行为、不设独立红灯用例；无占位用例。
- **按预期行为分布**：EXPECT-01 → SC-01；EXPECT-02 → SC-02。
- **涉及文件与方法**：
  - `scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs` → `testPackVerifyToleratesPrepackNoise`（SC-01）、`testPackErrorDistinguishesNonJsonOutput`（SC-02）
- **环境边界与入口分区**：两例均在 `scripts/tests/ui/build/` 页面分区，经 `i_openBoard`（lite-board 装配：内存卷 + `atb serve` + loopback 服务）走真实 HTTP 入口 `/api/build-publish/from-build`、`/api/build-publish/run/<id>/start`，观测面是 `runtime/builds/publish-runs/<id>/run.json` 落盘事实（lite-fs 只读）。npm pack 在 lite-cmd-mgr 命令边界打桩（真实 npm 的 prepack 混流行为不在 litenvi 内建 pack 实现范围内，属故障注入而非替身业务步骤）；npm test / view 沿用 REQ-20261215-004 用例同一套桩；git 推送挂测试远端（publish-remote.mjs）。
- **场景登记**：
  - SCEN-01 prepack 钩子往 stdout 打印、pack 退出码 0 且产物已生成（对应：EXPECT-01 SC-01）
  - SCEN-02 prepack 日志混流导致 stdout 解析不到 JSON 数组（对应：EXPECT-02 SC-02）
  - SCEN-03 pack 输出为合法 JSON 但包名/版本不符——既有报错口径已可区分，属护栏行为，随 SC-01 的成功路径与 SC-02 的「不出现 ?@?」断言间接守护，不设红灯用例（处置：并入 EXPECT-02 护栏口径）
- **用例影响与核查**：本单为新增修复，无既有用例被改动。受影响入口 `f_packToRunDir` 的既有调用测试反查：全仓检索 `dev-pack` / `main-pack` / `packToRunDir` / `产物校验失败`，命中测试仅 `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs`（其 SC-01 走内建 npm pack、输出干净不受影响）与本单新文件；其余 `JSON.parse(…stdout)` 解析点（whoami、npm view、main 清单读取）无 pack 噪声通道，不受影响。
- **本轮执行命令与结果（2026-12-20 分析轮，工作区 `agent-team-board-worktrees/BUG-20261219-012`）**：
  - `node --test scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs` → 2 例全红（SC-01：发布失败报「npm pack 产物校验失败：… 实际 ?@?（无文件名）」；SC-02：报错未区分输出非 JSON、无输出片段），见下方各用例「本轮结果」。
  - `npx eslint scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs` → 0 错误 0 警告。
- **交接给开发**：实现 EXPECT-01 / EXPECT-02 后两例应转绿；lint 命令同上；尚需实现的行为见 README 期望行为与 design.md 方案。

## 具体用例（按预期行为分组）

### EXPECT-01 prepack 输出混入 stdout 时，打包校验仍通过

> 原文：「npm pack 退出码为 0 时，产物校验只读取 npm pack 自身的 JSON 输出，不被混入的钩子日志干扰：prepack 往 stdout 打印构建日志时，第⑥步 dev 打包与第⑨步 main 打包都应正常完成，步骤说明含产物文件名，发布流程继续往后走。」

#### 正常流程

##### SC-01 prepack 输出混入 stdout 时打包校验仍通过、发布走通

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs",
  "method": "testPackVerifyToleratesPrepackNoise"
}
```

- 对应预期行为：EXPECT-01（场景 SCEN-01）；前置：dev / main 的 package.json / package-lock.json 均为 2.0.2、prepack 脚本为 npm run build，版本计划与已合入条目种子齐备。
- 真实入口操作：POST `/api/build-publish/from-build` 创建运行 → POST `/api/build-publish/run/<id>/start` 启动；npm pack 桩回包 stdout 为「vite build 构建日志噪声（约 14 行，噪声在前）+ 末尾 `--json` 数组」的真实形状，包快照文件照常写入运行目录。
- 基线 → 结果 → 独立观测：运行前无发布运行记录；启动后轮询 run.json 至终态；断言运行成功（succeeded）、dev-pack 与 main-pack 两步均 done 且 dev-pack 说明含 `release-demo-2.0.2.tgz`、独立核对运行目录只保留 main 产物一个 tgz 文件（dev 产物已按步骤约定删除）。
- 不应发生的变化：不再出现「实际 ?@?（无文件名）」误报，失败分支（verify / pack）不落账。
- 本轮结果（实现前红灯）：`run.status` 实得 `failed`，错误即「npm pack 产物校验失败：期望 release-demo@2.0.2（release-demo-2.0.2.tgz），实际 ?@?（无文件名）」——与 idiom-defense 线上现象逐字一致，断言「应成功」判负。

### EXPECT-02 stdout 解析不到 JSON 时，失败原因可区分并保留输出片段

> 原文：「确实从 stdout 解析不到产物 JSON 时，错误原因要能区分『输出不是 JSON』与『包名/版本不符』两类失败，并保留 stdout 片段供排查；不再报成 `实际 ?@?（无文件名）` 这种身份不明的误报。包名/版本不符时仍按原口径报『期望 …，实际 …』（护栏口径，不另设红灯用例）。」

#### 异常流程

##### SC-02 输出非 JSON 时失败原因可区分并保留输出片段

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs",
  "method": "testPackErrorDistinguishesNonJsonOutput"
}
```

- 对应预期行为：EXPECT-02（场景 SCEN-02）；前置：同 SC-01 的种子装配；差异仅在 npm pack 桩回包——退出码 0，stdout 只有构建日志、没有任何 JSON 数组（模拟钩子吞掉 / 打乱 pack 自身 JSON 的极端形态）。
- 真实入口操作：同 SC-01 的创建 + 启动接口；轮询 run.json 至失败终态。
- 预期与断言（逐条带诊断）：运行失败收尾；dev-pack 步 failed，其后七步（merge / main-test / main-pack / tag / push / released / publish）全部 pending；错误文案命中「输出非 JSON / 解析不到 JSON」类表述；文案保留 stdout 片段（含 vite 构建日志字样）；文案不出现 `?@?` 身份不明误报。
- 护栏口径（不设独立用例）：pack 输出为合法 JSON 但名称/版本不符时仍报「期望 …，实际 …」——由 SC-01 的成功路径（名称版本一致时放行）与 SC-02 的「不出现 ?@?」断言共同守护，防止修复把两类错误合并。
- 本轮结果（实现前红灯）：报错实得「npm pack 产物校验失败：期望 …，实际 ?@?（无文件名）」——未区分输出非 JSON、无输出片段，三条断言均判负。
