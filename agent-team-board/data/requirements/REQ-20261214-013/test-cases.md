# 测试用例 — REQ-20261214-013 版本发布页签中，已推送和已发布需要带上相应的远端地址，方便用户直接查看

> 本项目已引入 litenvi（v2）：本单登记的都是红灯用例（行为尚未实现，断言先跑红），开发按用例实现后跑绿。

## 用例统计

- 总用例 4（SC-01 ～ SC-04），全部登记为本单新行为的红灯用例；README 共 4 项编号规格（SPEC-01 ～ SPEC-04），逐项有映射。
- 测试文件与方法（均在 `scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs`）：

| 用例 | 方法 | 对应规格 | 验证层次 |
| ---- | ---- | -------- | -------- |
| SC-01 | testPublishStepsCarryRemoteLinks | SPEC-01（主）/ SPEC-02（npm 官方映射，关联） | 发布接口 + 运行记录落盘（不开页面） |
| SC-02 | testSshRemoteAndCustomRegistryLinks | SPEC-02（主）/ SPEC-01（ssh 推导，关联） | 发布接口 + 运行记录落盘（不开页面） |
| SC-03 | testLocalPathRemoteDegradesGracefully | SPEC-04 | 发布接口 + 运行记录落盘（不开页面） |
| SC-04 | testReleasePaneRendersRemoteLinks | SPEC-03 | 真实页面（发布页签动作清单） |

- 执行命令（范围限本单）：
  - `npm run lint`
  - `node --test scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs`
- 用例影响与变更说明（2026-12-16 分析轮）：
  - **新增** `scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs`（SC-01 ～ SC-04）。
  - **修改** `scripts/tests/lib/publish-remote.mjs`（测试远端夹具）：新增 `url` 选项与 `git remote get-url origin` 应答（本单发布流程需要读 origin 地址推导网页链接）。这是加法扩展，`git remote`（无参数）等既有应答不变。
  - **受影响既有用例反查**（按被改夹具的全部调用方逐个核对）：
    | 测试文件 | 是否受影响 | 核查依据 |
    | ---- | ---- | ---- |
    | `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` | 否 | 断言步骤顺序 / 状态 / 推送分支 / 产物 / items.json，不断言 push 步骤说明文字与 links；夹具缺省 url 只在发布流程调用 get-url 时被读取，不影响既有断言（修订后实测 3/3 通过） |
    | `scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs` | 否 | 断言凭证失效定性 / 网页验证分流，不断言 push 步骤说明文字与 links；同上不受 get-url 应答影响（修订后实测 2/2 通过） |
  - 业务源码本轮未改（分析不改业务实现）；生产侧待实现行为见 README 规格。

## 具体用例

### SPEC-01 推送步骤完成时带 dev、main 与版本标签的远端地址链接

规格原文（与 README 规格清单逐字一致）：推送步骤完成时带 dev、main 与版本标签的远端地址链接：适用条件为发布运行第⑪步「推送 dev、main 与版本标签」成功完成且项目配置了 origin 远端；此时运行记录的 push 步骤新增 links 字段（数组），恰含三条 { label, url }——dev 分支、主分支（按发布流程现有解析取实际主分支名，通常 main）与版本标签（v 版本号），每条 url 为「网页基址/tree/名称」；网页基址由 git remote get-url origin 的结果去掉尾部 .git 与斜杠推导——https 或 http 形态直接取，git@主机:路径 与 ssh:// 形态取 https://主机/路径，其余形态按 SPEC-04 降级；原有步骤说明文字（含提交哈希与「已推送到 origin」）保持不变，链接是新增信息不是替换；links 随运行记录（run.json）落盘，刷新或重新打开看板后仍在。

#### 正常流程

##### SC-01 https 远端：推送链接随发布成功落盘（npm 官方包地址为关联行为）

- 对应规格：SPEC-01（主验证）；SPEC-02 的 npm 官方映射在本例一并验证（同一发布运行同时产生两类链接）。
- 前置数据：版本计划 2.0.2（草稿、含已合入条目）；dev / main 的版本文件均为 2.0.2；package.json 配置 `publishConfig.registry = https://registry.npmjs.org/`；上架目标 npm。
- 输入：origin 远端地址 `https://github.com/acme/demo.git`；npm publish 回成功。
- 真实入口操作：`POST /api/build-publish/from-build` 创建发布运行 → `POST /api/build-publish/run/<id>/start` 启动十三步动作清单 → 等运行收尾。
- 预期（独立观测运行记录 run.json）：发布成功；push 步骤 `links` 恰为 `https://github.com/acme/demo/tree/dev`、`…/tree/main`、`…/tree/v2.0.2` 三条；publish 步骤 `links` 恰为 `https://www.npmjs.com/package/release-demo` 一条；push 步骤说明文字仍含「已推送到 origin」。
- 实际文件 / 方法：`scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` → `testPublishStepsCarryRemoteLinks`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs",
  "method": "testPublishStepsCarryRemoteLinks"
}
```

### SPEC-02 发布步骤成功时带包的远端页面地址链接

规格原文（与 README 规格清单逐字一致）：发布步骤成功时带包的远端页面地址链接：适用条件为第⑬步「发布到上架目标（npm / App Store）」以 npm 上传成功完成（步骤说明为 包名@版本号）；此时 publish 步骤新增 links 字段（数组），恰含一条 { label 为包名@版本号, url 为包页面地址 }；包页面地址按发布仓库（package.json 的 publishConfig.registry）推导——npm 官方仓库（registry.npmjs.org 或 registry.npmjs.com）取 https://www.npmjs.com/package/包名（作用域包直接拼接不做转码），其他仓库取 仓库地址去尾斜杠/包名；用户可见结果与数据结果同 SPEC-01（一条链接、随运行记录落盘、原说明文字不变）；publish 步骤被跳过时（未配置上架目标或未配置 npm 仓库）不产生链接，保持现状。

#### 正常流程

##### SC-02 SSH 远端 + 自建发布仓库：包地址按仓库地址拼接（ssh 推送推导为关联行为）

- 对应规格：SPEC-02（主验证，覆盖「非 npm 官方仓库」分支）；SPEC-01 的 ssh 形态推导在本例一并验证。
- 前置数据：同 SC-01 的版本计划与版本文件；package.json 配置 `publishConfig.registry = https://registry.example.test/`。
- 输入：origin 远端地址 `git@git.example.test:acme/demo.git`；npm publish 回成功。
- 真实入口操作：同 SC-01（创建发布运行并直接启动，等运行收尾）。
- 预期（独立观测运行记录 run.json）：发布成功；push 步骤 `links` 三条地址推导为 `https://git.example.test/acme/demo/tree/<名称>`；publish 步骤 `links` 恰为 `{ label: 'release-demo@2.0.2', url: 'https://registry.example.test/release-demo' }`。
- 实际文件 / 方法：`scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` → `testSshRemoteAndCustomRegistryLinks`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs",
  "method": "testSshRemoteAndCustomRegistryLinks"
}
```

### SPEC-03 发布页签把远端地址渲染为可点击链接

规格原文（与 README 规格清单逐字一致）：发布页签把远端地址渲染为可点击链接：适用条件为发布页签动作清单里的步骤带 links 字段；此时每条 link 渲染为该步骤行（data-rel-step 对应元素）内的链接元素——链接文字用 label（分支名、标签名或包名@版本，不新增需要翻译的界面文案），href 为 url，点击在新标签页打开（target 为 _blank 且 rel 含 noopener）；原有说明文字保留，链接追加展示；点击链接不改变发布页签的状态与数据；本单之前产生的运行记录（步骤没有 links 字段）与天然不带链接的步骤（各项检查步、跳过步）按现状纯文本展示，页面不报错（护栏 / 回归保护口径，当前实现天然满足，不单独设红灯用例）。

#### 正常流程

##### SC-04 发布成功后的运行记录在页签中渲染出链接

- 对应规格：SPEC-03。
- 前置数据：版本计划 2.0.2；一条 `succeeded` 发布运行落盘（push 步骤带三条 links、publish 步骤带一条 links）——页面渲染的输入是运行记录本身，种子运行记录等价于发布完成后的落盘事实。
- 真实入口操作：经 `atb serve` 打开真实页面 → 点版本页签进入详情 → 点「发布」页签读动作清单。
- 预期（独立观测页面）：push 步骤行内恰三条链接且 `href` 与 `links.url` 一致、`target="_blank"` 且 rel 含 noopener；publish 步骤行内恰一条链接指向 `https://www.npmjs.com/package/release-demo`，链接文字含 `release-demo@2.0.2`；push 步骤行仍显示「已推送到 origin」。
- 实际文件 / 方法：`scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` → `testReleasePaneRendersRemoteLinks`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs",
  "method": "testReleasePaneRendersRemoteLinks"
}
```

### SPEC-04 origin 地址无法映射网页时的降级

规格原文（与 README 规格清单逐字一致）：origin 地址无法映射网页时的降级：适用条件为 origin 远端存在（推送成功）但地址不是 https 或 ssh 形态（如本地路径远端）；此时发布照常成功，push 步骤不带 links 字段，步骤说明文字附上 origin 原始地址文本（用户仍能看到「推到了哪里」，自行打开定位），不报错、不阻断发布流程；publish 步骤不受影响——只要发布成功，包地址链接照常生成（SPEC-02 不依赖 origin）。

#### 异常流程

##### SC-03 本地路径远端：降级展示且发布不阻断

- 对应规格：SPEC-04。
- 前置数据：同 SC-01。
- 输入：origin 远端地址 `/tmp/mock-origin/demo`（本地路径，get-url 应答）；npm publish 回成功。
- 真实入口操作：同 SC-01（创建发布运行并直接启动，等运行收尾）。
- 预期（独立观测运行记录 run.json）：发布成功；push 步骤状态已完成且无 `links` 字段；push 步骤说明文字包含 `/tmp/mock-origin/demo`。
- 实际文件 / 方法：`scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` → `testLocalPathRemoteDegradesGracefully`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs",
  "method": "testLocalPathRemoteDegradesGracefully"
}
```
