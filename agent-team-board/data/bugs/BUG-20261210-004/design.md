# 设计 — BUG-20261210-004 发布到 npm 失败时，失败原因被截断成安装包文件清单，看不到 npm 的真实报错

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-010（发布动作清单把「发布到 npm」纳入发布流程并按步骤展示失败原因；失败信息的提取口径在本单发现的截断缺陷即随该功能引入——`f_npmExec` 失败时取 stderr 开头 1000 字符、`f_npmReason` 再从中取末 2 行，长输出的真实报错被丢弃）。

## 根因分析

两处叠加（读 `scripts/lib/build-publish.mjs` 确认）：

1. `f_npmExec`（第 169–172 行）：命令失败时 `String(e.stderr||e.message||'').trim().slice(0,1000)` 只留 stderr 开头 1000 字符。npm publish 失败时先把 Tarball Contents 文件清单逐文件打到 stderr（几十个文件就有几千字符），真实错误排在末尾——取开头正好把错误丢掉。
2. `f_npmReason`（第 157 行）：在这段已被截断的文字里取最后 2 行非空内容、再截到 300 字符，得到的是文件清单中段的两个半行（2.0.0 发布现场即「npm notice 9.0kB …；npm notice 65.2kB scripts/li」）。

同文件 `f_git`（第 29 行）对 git 命令失败同样是 `String(r.stderr||r.error||'').slice(0,1000)` 开头截断；git push 的 stderr 前段是传输进度行、真实拒绝原因在末尾，同一根因。**分析决策：一并修**——同文件同模式、推送是发布动作清单的正式步骤（REQ-20261201-010），推送失败时用户面临同一痛点；决策依据已写入 README EXPECT-04。

## 方案

提取原则（README EXPECT-01 / EXPECT-04）：失败信息以「报错行」为准——优先取 npm 错误行（`npm error` 行）与 git 的末尾拒绝原因，取不到错误行时退回 stderr 末尾内容，不从开头截断；提示超长按现有摘要上限 300 字符在末尾截断并以「…」标注；运行记录（run.json）保留足够定位问题的原始 stderr（开头片段 + 末尾完整报错行）。实现方式（截断保留在头部还是尾部、原文记在哪个字段）由开发按最小改动选择，验收以 README 预期行为的可观察结果为准。

**开源选型（REQ-20260909-015）**：本单是错误信息提取的小改动，项目内已有成熟的自研实现（`f_npmReason` 的行提取与摘要截断、`f_failureNames` 的超长截断加「…」标注惯例）可直接沿用，无需引入外部库——评估过 npm 错误解析类库（如 parse-npm-error 等），引入成本高于收益：提取对象是本产品自己执行的命令 stderr，不是任意第三方日志，行级提取即可满足。未使用开源库，不创建 licenses.md。

## 风险与边界

- **判定口径不可回退**：「仓库明确拒绝」与「结果不明」的判定（`f_NPM_UNKNOWN_RE` 依据 stderr）不能因提取方式变化失效——SC-05 / SC-06 用长清单噪声 + 末尾错误码的组合守住（修复前长噪声会把末尾网络错误码截掉、误判为明确拒绝，SC-06 为红灯）。
- **既有用例不回退**：注入 stderr 均为短文本的既有 npm / 推送用例（SC-NPM-01～08、SC-01～SC-07）在修复前后都应通过；本单不修改它们。
- **范围边界**：只改 build-publish.mjs 的失败信息提取与运行记录留痕；npm pack / 查询版本 / 重试 / 回写版本号等路径不动；不处理 EOTP 本身（账号验证码交互属另一问题）。
- **空 stderr**：保留既有「未提供错误信息」兜底文案，护栏不登记。

## 实施记录（开发阶段补充）

改动全部在 `scripts/lib/build-publish.mjs`，四点：

1. **新增 `f_commandReason(stderr, reErr, tailLines)` 提取助手**（放在 `f_git` 前）：失败原因以「报错行」为准——先按报错前缀正则筛行（命中则全取），取不到报错行时退回 stderr 末尾 tailLines 行；行间用「；」连接，整体超过现有 300 字摘要上限时在末尾截断为 297 字加「…」标注（沿 `f_failureNames` 的既有省略号惯例），空输出仍返回「未提供错误信息」。
2. **`f_npmReason` 改为该助手的 npm 包装**（`/npm error/`，退回末 2 行）：原「取末 2 行」逻辑替换为「npm error 报错行优先」——报错行在完整 stderr 里本就排在末尾，EOTP / EAUTH / E403 等错误码行与说明行都进提示，文件清单 notice 行不再进提示；`f_mainTestStep` 的 outputTail 回退与 npm pack / 对账（view）失败提示同享该口径（无报错行时行为与原来一致）。
3. **`f_gitReason` 为 git 包装**（`/^(?:error|fatal|hint):|^! /`，退回末 4 行）：git 的远端拒绝块（`! [rejected] …`、`error: failed to push some refs`、hint 提示）优先，传输进度行（Enumerating / Writing objects）不进提示；`f_git` 失败信息由「开头 slice(0,1000)」改为经该助手提取。末尾取 4 行是因为拒绝块常有 3 行以上。
4. **`f_npmExec` 失败回包不再截断 stderr**（去掉 `slice(0,1000)`）：完整 stderr 是「明确拒绝 / 结果不明」判定（`f_NPM_UNKNOWN_RE`）、提示摘要与运行记录留痕的共同输入，从源头保真；maxBuffer 仍为 8MB，量级可控。**`f_publishNpm` 明确拒绝分支把原始 stderr 并入运行记录 `error.stderr`**（EXPECT-02）：run.json 既含开头清单片段（Tarball Contents）也含末尾完整报错行，用户凭运行记录即可定位真实报错；页面提示不变（仍读 `error.message` 摘要），UI 渲染只消费 message，新增字段无界面影响。

验证（litenvi 口径，均在本工作区执行）：

- 本单 7 条用例修复前全红（pass 0 / fail 7，红灯原因与 test-cases.md「红灯与执行事实」一致），修复后 `node --test scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs` 全绿（pass 7 / fail 0）。
- 关联回归不回退：`publish-npm-req-20261127-003` + `publish-push-req-20261201-010` + `publish-failure-names-bug-20261203-010` + `publish-version-req-20261201-004` + `publish-reconcile-bug-20261210-005` 共 69 条全过；`build-publish.test.mjs` + `build-main-test.test.mjs` 共 10 条全过（短 stderr 的既有注入在「报错行优先 / 末尾回退」下结果与原来相同）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）退出码 0，0 错误 0 警告。
- 无开发新增用例（7 条均为分析阶段登记），test-cases.md 不需补登记；本轮未修改任何已确认用例、未调整 lint 规则与扫描范围。

