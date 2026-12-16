# 设计 — REQ-20261214-013 版本发布页签中，已推送和已发布需要带上相应的远端地址，方便用户直接查看

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布页签的十三步动作清单里，推送（第⑪步）与发布（第⑬步）完成时只有纯文字说明：用户想知道「代码推到哪个仓库、npm 包长什么样」，只能自己回忆远端地址再拼页面路径。而系统在发布流程里本来就拿得到这两类地址（`git remote get-url origin` 与 `package.json` 的 `publishConfig.registry`），只是没展示。

本单把这两类地址在步骤完成时推导成网页链接，随运行记录落盘，发布页签渲染成可点击链接。

## 方案

**开源选型（REQ-20260909-015）**：本单为纯地址推导与展示逻辑，无外部依赖需求，未引入开源库（也不涉及复制库源码），无需 licenses.md。

### 后端（scripts/lib/build-publish.mjs）

- `f_originWebBaseOf(root)`：执行 `git remote get-url origin`，按 README SPEC-01 的规则推导仓库网页基址——先去尾部 `.git` 与斜杠；https / http 形态直接取；`git@主机:路径`（scp 形态）与 `ssh://` 形态换算为 `https://主机/路径`（ssh 带端口时丢弃端口）；其余形态（如本地路径远端）`base` 为 null。返回 `{ base, raw }`，`raw` 是原始地址文本（降级说明用）；get-url 读取失败同样按无法映射处理，不阻断发布。
- 推送步（`f_pushStep`）成功后：基址可得时以 `f_stepPatch` 给 push 步骤附加 `links` 三条——`dev`、实际主分支名（沿用 `f_mainBranchOf` 解析）、`v<版本号>`，每条 url 为 `基址/tree/名称`；原说明文字（含提交哈希与「已推送到 origin」）不变。基址不可得时（SPEC-04 降级）不带 `links`，说明文字追加「（origin：<原始地址>）」。
- `f_npmPackageUrlOf(registry, name)`：按发布仓库推导包页面地址——npm 官方仓库（`registry.npmjs.org` / `registry.npmjs.com`）取 `https://www.npmjs.com/package/<包名>`（作用域包直接拼接不做转码）；其他仓库取 `仓库地址去尾斜杠/<包名>`。
- `f_stepNpmPublished(dataDir, id, npm)`：npm 上传成功（步骤说明为 `包名@版本号`）的 publish 步统一收尾——说明文字不变，`links` 恰一条（`包名@版本号 → 包页面地址`）。替换原有三处「上传成功」路径的 `f_stepDone` 调用：正常上传（`f_publishNpmStep`）、验证器验证码重试成功（`i_verifyNpmOtp`）、网页验证成功（`i_startNpmWebAuth`）——三者都是「以 npm 上传成功完成」，口径一致。仓库对账确认成功（`f_npmReconcile`，说明为「仓库已有该版本」）不属于上传完成，按规格不加链接。
- `links` 附加在步骤对象上，随 `i_updateRun` 落盘 run.json，刷新或重开看板仍在。

### 前端（scripts/web/build.js）

- `relStepRow(s)`：步骤带 `links`（数组非空）时在说明文字之后追加一组链接元素——每条渲染为 `<a href=url target="_blank" rel="noopener">label</a>`，链接文字用 label（分支名、标签名或包名@版本，数据本身，不新增需要翻译的文案），沿用项目现有默认链接样式、不加图标。无 `links` 的步骤行（旧运行记录、检查步、跳过步）保持纯文本现状，页面不报错。

### 风险与边界

- 推送降级（本地路径 origin）只影响 push 步骤的链接生成，发布流程与 publish 步骤链接不受影响（SPEC-04）。
- `links` 是加法字段：既有运行记录没有该字段，前端按纯文本展示；既有用例断言（步骤顺序 / 状态 / 说明文字）不受影响（分析轮已反查两个受影响夹具调用方并实测通过）。

## 实施记录（2026-12-16 开发轮）

- 按上文方案实现，改动文件：`scripts/lib/build-publish.mjs`（新增 `f_originWebBaseOf` / `f_npmPackageUrlOf` / `f_stepNpmPublished`，改 `f_pushStep` 与三处上传成功收尾）、`scripts/web/build.js`（`relStepRow` 追加链接渲染）。
- 验证（v2 口径，只跑 lint 与本单关联用例）：
  - `npm run lint`：通过（退出码 0）。
  - `node --test scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs`：9/9 通过（本单 SC-01 ～ SC-04 全绿 + 分析确认受影响的两个既有用例文件全绿）。
  - 界面用例稳定性复核（SC-04）：`node --test --test-name-pattern testReleasePaneRendersRemoteLinks` 单跑循环 3 次全部通过；与相邻同族测试文件（release-run-steps / release-publish-auth）并行跑一次通过。
- 开发阶段未新增用例（分析轮已登记 SC-01 ～ SC-04），用例文档与统计不变。
