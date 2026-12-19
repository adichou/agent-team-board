# 设计 — BUG-20261219-012 npm pack 产物校验误报：prepack 钩子往 stdout 打印时 --json 输出解析失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261127-003（发布模块支持 node 项目发布到 npm 的流程）——`git log -S "npm 产物校验失败"` 追溯到该单提交 2d44f2de7，`npm pack --json` 的整段 stdout 解析与产物校验都随它引入；REQ-20261218-007 只把打包命令换成 release-info 模板、解析写法原样保留（经 `atb list`/条目目录核验，REQ-20261127-003 / REQ-20261215-004 / REQ-20261218-007 / BUG-20261218-019 均真实存在）。

## 根因分析

scripts/lib/build-publish.mjs 的 `f_packToRunDir`（第⑥步 dev 打包与第⑨步 main 打包共用的打包+校验入口）：

```js
const r = await f_packExec(cwd, pack, ['--json', '--pack-destination', dest]);
if (r.status !== 0) throw …（按 pack 失败处理）
let info = null; try { info = JSON.parse(r.stdout); } catch { info = null; } // 输出不是 JSON：按产物核对失败处理
const first = Array.isArray(info) ? info[0] : null;
if (!first?.filename || first.name !== npm.name || …) throw …「产物校验失败：期望 …，实际 ?@?（无文件名）」
```

两个缺陷叠在一起：

1. **对整段 stdout 直接 JSON.parse**：npm 的 prepack / prepare / postpack 钩子与 pack 共用 stdout，钩子打印的构建日志混在 `--json` 数组前面，解析必然失败。退出码 0、tgz 已生成的「打包成功」被误判成校验失败。
2. **解析失败与校验失败共用同一句报错**：info=null 后走同一条产物核对分支，报成 `实际 ?@?（无文件名）`——「stdout 里根本没有可解析的 JSON」和「打包出来的包名/版本不符」两种完全不同的故障被混成一句话，排查时无法区分。

调用链核对（四道固定检查步骤四）：全仓检索 `JSON.parse(…stdout)` 与 `npm pack`，解析 pack 输出的只有 `f_packToRunDir` 一处；它的调用方只有 `f_devPackStep`（第⑥步）与 `f_mainPackStep`（第⑨步），两处共用同一修复即全覆盖。其余 `JSON.parse(…stdout)`（whoami、npm view、main 的 package.json 读取等）解析的是不带钩子噪声的命令输出，不受影响、不扩改。

## 方案

**开源选型（REQ-20260909-015）**：本单是单函数内的输出解析修正，无需引入新依赖（无合适库：解析自家命令输出属业务内聚逻辑，引入解析库成本高于自研）。

修复点收敛在 `f_packToRunDir` 一处，不动 lint 规则与调用方接口：

1. **从 stdout 末尾提取 pack 自身的 JSON 数组**（推荐解法）：npm pack --json 的 JSON 数组是 stdout 的最后一段内容。从 stdout 末尾向前找最后一个 `[` 起、以 `]` 结尾的片段做 `JSON.parse`，解析成功且是数组即取 `info`；prepack 噪声在前不再干扰。参考实现要点：`const tail = stdout.slice(stdout.lastIndexOf('['))` 后 parse，失败再回退整段 parse（兼容历史干净输出）。
2. **错误分类**（EXPECT-02）：
   - 提取不到 JSON 数组 → 新错误文案「npm pack 输出不是 JSON：无法从 stdout 解析产物信息（stdout 末尾片段：<截断的 stdout 片段>）」，kind 仍为 verify，片段按既有 f_commandReason 的 300 字截断口径保留供排查；
   - 解析到数组但包名/版本/文件名不符 → 保持既有「npm pack 产物校验失败：期望 …，实际 …」原样不动；
   - 产物文件缺失 → 保持既有「npm pack 产物缺失：…」不动。
3. dev / main 两步共用该函数，两处同时修复；步骤落账、失败收尾、重试资格等既有机制不变。

**边界与不做的事**：

- 不改 npm 命令的执行方式（不追加 `--ignore-scripts`、不静默钩子输出——那会改变用户项目打包的真实语义）；
- 不动第⑥/⑨步之外的其他步骤与界面布局（只改错误文案内容）；
- 无 prepack 钩子项目的输出仍是「整段就是 JSON 数组」，末尾提取与整段解析结果一致，行为不变。

## 风险与边界

- **风险**：极端情况下 prepack 日志自身包含 `[`（如日志里打印 JSON 片段），末段提取可能取到非 JSON 文本——parse 失败后按「输出非 JSON」报错并附片段，行为与 EXPECT-02 一致，不会误报成功；解析失败时保留整段 parse 回退，兼容旧输出形态。
- **测试装配说明**：真实 npm 的生命周期钩子行为不在 litenvi 内建 npm pack 的实现范围（内建实现对 prepack 直接报「未实现」），因此用例在 lite-child_process 命令边界给 npm pack 打桩，回包 stdout 用「vite build 日志噪声 + 末尾 JSON 数组」的真实形状（与 idiom-defense 实测输出同构），包快照文件按 litenvi 内建 npm pack 的落盘格式写入运行目录，产物存在性核对与 dev/main 两步的删除/保留路径真实走通。
