# 设计 — BUG-20261221-003 发布第⑬步不再由看板自动上传 npm，只在页面上显示上传命令供人工在终端执行；保留「查询版本」

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（发布模块整体流程优化：一键发布的十三步动作清单）

补充背景：两步验证面板与自动上传的识别逻辑更早来自 REQ-20261210-005，凭证失效的定性来自 BUG-20261215-009，「查询版本」与「补传」出口来自 REQ-20261127-003 / BUG-20261218-019，网页验证自动打开浏览器来自 BUG-20261221-004。本条不是这些实现写错了，而是人工决定不再让看板代做 npm 上传这一步，所以以行为调整的方式登记。

## 根因分析

自动上传依赖看板所在机器的 npm 登录状态，而这个状态只能由人在终端维护：凭证会过期或被覆盖，账号可能开两步验证。看板为此做了两步验证面板、网页验证、验证码验证、凭证失效定性、查询版本、补传等一整套入口，但每一次登录状态变化仍然要把人拉回终端。2.0.2 发布的实际经过是前 12 步全部成功、第⑬步因凭证失效失败。根因不在某处代码写错，而在「上传」这个动作的归属：它发生在人的终端身份下，看板代发起只会把终端里才能解决的问题搬到页面上绕一圈。

## 方案

第⑬步的 npm 分支从「代上传」改为「只展示、等人工、查询收口」，其余十二步不动。

### 运行状态与第⑬步落账

- 运行状态新增 `manual-upload`（等待人工上传）：第⑬步的 npm 分支不再调 `f_publishNpmStep`（`scripts/lib/build-publish.mjs`），改为把 publish 步落为 `manual` 状态（页面徽标「等待人工上传」，`scripts/web/build.js` 的 `REL_STEP_STATUS_LABEL` / `REL_STEP_STATUS_CLS` 增加该取值）并在步骤上持久化上传命令字段 `uploadCommand`，运行状态写 `manual-upload`。命令格式与原自动上传完全一致：`npm publish <tarball完整路径> --registry <registry>`，tarball 取第⑨步保留产物（`run.npm.tarball`，位置不变）。
- `manual-upload` 不属于「发布中」：`f_assertIdle` 的占用判定、页面运行轮询的 running 判定、`i_recover` 的服务中断恢复（只处理 `running`）都不命中它——服务重启不会把等待人工上传的运行当失败处理；版本确认不回退（第⑫步已完成的落账保持有效，`build-store.f_publishRunFailedLike` 只认 failed / canceled）。
- `i_start` 的状态门 `['draft', 'failed', 'canceled']` 不放行 `manual-upload`——等待中的运行不能重复发布；版本计划本身已置为已发布，「发布」按钮经 `from-build` 的已发布守卫同样拒绝，两条守卫天然兜底。

### 查询收口（唯一出口）

页面契约（用例按这些可观察点断言，实现措辞可在此基础上扩写）：

- 上传命令元素带 `data-rel-upload-cmd` 属性（用例独立定位命令文本）；复制成功反馈沿用既有「已复制」。
- 查询未命中的提示（toast 与面板）包含「仓库里还没有这个版本」；查询失败的提示包含「查询失败」；查询命中的反馈包含「已确认」。

- 「查询版本」沿用既有 `query` 出口（`i_npmReconcile`，`/api/build-publish/run/<id>/query`）：
  - **查到**：复用「上传完成」收尾（`f_stepNpmPublished`）——publish 步 `done`、说明为 包名@版本、links 落包页面地址（`f_npmPackageUrlOf` 推导，REQ-20261214-013 口径），运行 `succeeded`、版本确认落账（幂等）。改动前 `f_npmReconcile` 命中分支的说明「仓库已有该版本」统一为该收尾，展示口径与发布成功一致。
  - **未命中（E404）**：不再落失败、不再置 `uploadReady`——运行保持原状态（`manual-upload` 保持等待；历史 succeeded+skipped 保持原样；failed 保持 failed），错误信息如实为「仓库里还没有这个版本」，可再次查询。
  - **查询失败（网络 / 超时）**：`manual-upload` 运行保持等待并如实提示查询失败原因；其余状态沿用现行「结果待核对」（npmPending）口径不变。
- `i_npmReconcile` / 补传相关的前置拦截随补传下线做对应清理（`uploadReady` 标记、`i_npmReupload` 及 `/upload` 出口删除）。

### 下线的入口与代码面（EXPECT-06，人工已确认「一并去掉」）

- 页面（`scripts/web/build.js`、`scripts/web/actions/build.mjs`）：两步验证面板（验证码输入、提交验证码、网页验证、取消等待）、`npmOutcomePanel` 的「补传 npm 包」按钮与对应 lead 文案随之下线；面板保留「查询版本」，lead 改为等待人工上传的指引文案。OTP 轮询（`ensureOtpPoll` / `stopOtpPoll`）、运行详情的 `otp` 附加（`i_otpStateOf` / `f_attachOtp`）一并撤除。
- 接口（`scripts/lib/build-publish-api.mjs`）：`upload`、`verify-otp`、`web-auth` 三个动作出口删除（请求按「未知构建发布操作」拒绝）；`query`、`cancel`、`start` 保留。
- 服务端（`scripts/lib/build-publish.mjs`）：`i_verifyNpmOtp`、`i_startNpmWebAuth`、`i_npmReupload`、网页验证的伪终端进程与授权网址内存态（`f_webAuths`）、EOTP / 凭证失效定性（`f_markEotp` / `f_markNpmAuth`）与登录态查询（`f_npmWhoamiState`）随上传下线失去唯一调用方，一并清理，避免留下不可达代码；删除范围以「调用链上唯一服务被下线行为」为界，与打包、对账共用的命令门面（`f_npmExec` 等）保留。
- `i18n.js`：新增词条（「等待人工上传」、"Waiting for manual upload"、「仓库里还没有这个版本」、"The registry does not have this version yet"、等待指引句）按静态精确 EN 登记；下线入口的词条（验证码 / 网页验证 / 补传及动态句）随文案清理。

### 明确不改

- 前十二步、跳过口径（非 NPM 目标 / 未配置仓库 / App Store）、`npmPending` 对既有失败运行的处理、运行记录与打包产物位置、历史已发布版本的展示，全部不动。
- 已进入 manual-upload 的运行被人工「取消发布」？入口对非 running 运行本就不显示；接口 `cancel` 对 manual-upload 不改写状态（保持等待），不新增取消语义。

**开源选型（REQ-20260909-015）**：本单为行为调整，不引入新依赖——上传命令的执行与仓库查询全部复用项目既有 npm 命令通道，无成熟库可替代「展示命令 + 人工执行」这一交互形态，无需 vendor，不创建 licenses.md。

## 用例影响与既有用例反查

被改动的入口：第⑬步 npm 分支（`f_publishStep` / `f_publishNpmStep`）、查询出口（`i_npmReconcile` 未命中 / 命中分支）、三个下线接口动作、页面 `npmOutcomePanel` 与步骤徽标。按入口反查全部调用痕迹（检索 `publish` 打桩、`/upload`、`/verify-otp`、`/web-auth`、`otpRequired`、`authRequired`、`npmPending`、补传、查询版本），全仓触及的既有测试逐例核查如下；修订后的用例方法名全部保持原名，避免破坏各归属条目文档的 code-ref 引用。

| 测试文件 | 用例（方法） | 是否受影响 | 核查与处置 |
| --- | --- | --- | --- |
| `ui/build/release-npm-effective-target-bug-20261219-004.test.mjs` | SC-02 `testPublishUploadsNpmWithoutSavedTarget` | 受影响 | 该例断言「npm 配置有效 → 发布执行上传且成功」；新规格下同一前提改为停在等待人工上传。修订：改断言运行 `manual-upload`、第⑬步未跳过、零上传调用（有效目标仍驱动第⑬步进入 npm 形态，BUG-20261219-004 的判定行为保留）。SC-01（查询接口有效目标）不受影响，保留。 |
| `ui/build/release-step-target-label-bug-20261219-006.test.mjs` | SC-01 `testNpmProjectPublishStepShowsNpmLabel`、SC-04 `testDivergentStoredTargetShowsSettingsDisplayValue` | 受影响 | 两例以 `run.status === 'succeeded'` 做夹具基线（当前实现靠自动上传收尾）；新规格下运行停在 `manual-upload`。修订：基线断言改为等待人工上传状态，第⑬步名称断言（本单被测行为）不变。SC-02 / SC-03（非 npm 目标跳过）不受影响，保留。 |
| `ui/build/release-remote-links-req-20261214-013.test.mjs` | SC-01 `testPublishStepsCarryRemoteLinks`、SC-02 `testSshRemoteAndCustomRegistryLinks`、SC-03 `testLocalPathRemoteDegradesGracefully` | 受影响 | SC-01 / SC-02 驱动发布成功靠自动上传；新规格下改为「启动到等待 → 查询命中收口」驱动，publish links 断言保留（查询收口沿用包页面链接落账，能力不回退）。SC-03 的「发布照常成功」基线改为「Git 侧步骤完成、运行停在等待人工上传」，push 降级断言不变。SC-04（种子运行渲染）不受影响，保留。 |
| `ui/build/release-skipped-npm-bug-20261218-019.test.mjs` | SC-03 `testMissingVersionOffersUpload` | 受影响 | 该例断言「查询确认缺失后出现补传入口」；补传随本单下线。修订：查询未命中后运行保持原状态、如实提示、不再出现「补传 npm 包」。SC-01（跳过运行保留查询入口）、SC-02（精确查到落账）、SC-04（查询失败可再查且不上传）不受影响，保留。 |
| `ui/build/release-publish-auth-req-20261215-004.test.mjs` | SC-AUTH-01 `testPublishAuthClassified`、SC-WEB-01 `testWebAuthScriptStartupFailure` | 淘汰 | 两例的被测行为（看板代上传时的凭证失效定性、网页验证包装命令分流）随自动上传与网页验证入口一并取消——规格证明行为已不存在，替代验证为 SC-4（下线入口）与本条 EXPECT-01（不再产生该失败形态）。整文件删除。 |
| `ui/build/release-webauth-autopen-bug-20261221-004.test.mjs` | SC-1 `testWebAuthAutoOpensBrowserOnce`、SC-2 `testWebAuthOpenFailureKeepsPublishAlive` | 淘汰 | 网页验证入口随自动上传下线，其 README 已预留「先做 BUG-20261221-003 则本条随入口取消而关闭」的取舍；行为取消由本条规格证明，替代验证同上。整文件删除（历史文档的引用块按引用错误呈现，承接关系在本条 test-cases.md 统计段留痕）。 |
| 其余 `ui/build`、`ui/setting`、`bin/tasks` 用例 | — | 不受影响 | 逐文件核查：触及 `build-publish` 的其余用例只覆盖 config 接口、from-build 启动、无仓库跳过路径、种子运行渲染或设置页展示，不经过第⑬步 npm 上传分支与下线出口。 |

## 风险与边界

- **等待运行的语义变化**：`manual-upload` 是新的运行状态，消费运行状态的页面逻辑（运行列表徽标、轮询、按钮启禁）需逐一核对不把未知状态当失败渲染；用例 SC-1 / SC-4 覆盖页面呈现。
- **历史运行兼容**：改动前已产生的 failed（含 otpRequired / authRequired / npmPending 标记）与 succeeded+skipped 运行继续可读、可查询；其面板按新口径只保留「查询版本」；历史引用块失效只影响已完成条目文档的源码引用渲染，不影响看板功能。
- **并发**：manual-upload 运行不占实施占用，同一项目可再发起新版本发布（既有互斥只拦 running）；两个等待运行的查询互不干扰（各按自己的 run.npm 查询）。
- **安全侧**：查询收口仍只信仓库查询结果，不引入「页面点了就算发布成功」的旁路；上传命令只是文本展示，看板不解析、不执行。

## 实施记录（dev-20，2026-12-21）

按方案完成实现，改动都在本工作区（未提交，随收口 / 复工流转）：

- **服务端 `scripts/lib/build-publish.mjs`**：第⑬步 npm 分支不再调上传执行——重读运行记录取第⑨步保留产物，产物缺失仍按失败拦下；否则落 `f_stepManual`（publish 步 `manual`、`uploadCommand` 持久化为 `npm publish <tarball> --registry <registry>`）并把运行置 `manual-upload`（error 清空），`i_start` 步骤循环读到该停态即返回、不再置 succeeded。删除 `f_publishNpmStep`、`i_npmReupload`、`i_verifyNpmOtp`、`i_startNpmWebAuth`、`f_webAuths` / `i_otpStateOf`、EOTP 与凭证失效定性（`f_markEotp` / `f_markNpmAuth` / `f_npmWhoamiState` 等）及其唯一服务的辅助（ANSI 清洗、伪终端解析、网页验证超时等），`zlib`、`lite-timer` 导入随之移除；`i_cancel` 不再改写 `manual-upload`（保持等待，不新增取消语义）；`i_start` 状态门、`f_assertIdle`、`i_recover`（只处理 running）天然不命中 `manual-upload`，未改动。
- **查询出口**：`f_npmReconcile` 命中分支统一复用 `f_stepNpmPublished` 收尾（说明 包名@版本 + links 包页面地址）并置 succeeded；未命中（E404）运行保持原状态、只把 `run.error.message` 如实落为「仓库里还没有这个版本」；查询失败时 `manual-upload` 运行保持等待并落「查询失败：仓库查询失败（…）；请稍后再次查询」，其余状态沿用 npmPending「结果待核对」口径。`i_npmReconcile` 入口守卫不变（manual-upload / 历史跳过运行均可查询）。
- **接口 `scripts/lib/build-publish-api.mjs`**：删除 `upload` / `verify-otp` / `web-auth` 三个动作出口（落「未知构建发布操作」400 拒绝）与运行详情 / 列表的 otp 附加（`f_attachOtp`）；`start` / `query` / `cancel` / `open` 保留，已发布写守卫的查询豁免相应收窄为 `['open', 'query']`。
- **页面 `scripts/web/build.js` / `scripts/web/actions/build.mjs`**：步骤徽标加 `manual`（`st-wait` 琥珀等待色、「等待人工上传」，运行状态标签同步加 `manual-upload`）；第⑰步行说明区展示 `data-rel-upload-cmd` 命令（等宽 code）+「复制」按钮（剪贴板门面直写，成功 toast「已复制」、失败只报错）+ 终端上传指引；查询面板只剩「查询版本」（等待运行 / 历史 skipped / 带 npmPending 等标记的历史失败运行三种形态，`run.error.message` 在面板内如实展示）；两步验证面板、验证码输入、网页验证、补传按钮、otp 轮询（`ensureOtpPoll` / `stopOtpPoll`）与 `doNpmUpload` / `doNpmOtpSubmit` / `doNpmWebAuth` 系列动作整体下线，已发布只读锁豁免面相应收窄。
- **文案 `scripts/web/i18n.js`**：新增「等待人工上传」→ "Waiting for manual upload"、"仓库里还没有这个版本" → "The registry does not have this version yet"（两处钉死词条）及上传指引、查询面板引导、跳过 / 未完成说明句的静态词条与「查询失败：仓库查询失败（◇）…」动态词条；下线入口的词条（补传按钮与反馈、验证码 / 网页验证 / 提交验证码 / 取消等待、两步验证等待面板文案）随入口清理。历史运行错误原文（如「npm 发布需要两步验证：◇」）的翻译词条保留——历史 run.json 里的失败原因仍会在红条展示，保住英文界面可读。
- **验证**：本单 6 例（release-manual-upload）全绿；4 个修订用例文件中 target-label / remote-links / skipped-npm 12 例全绿，remote-links 的「启动到等待 → 查询命中」驱动与查询收口落账（包页面链接）实测通过；`npm run lint` 0 错误 0 警告。**唯一冲突**：`release-npm-effective-target-bug-20261219-004.test.mjs` SC-02 修订时把旧例对参数数组的 `some(arg.endsWith('…tgz'))` 改成了对整条命令字符串的 `endsWith('…tgz')`——要求安装包路径位于 `--registry` 之后，与本 README EXPECT-02 与上文方案钉死的 `npm publish <tarball> --registry <registry>`（tarball 在前、与原自动上传完全一致）顺序冲突，两份已确认契约无法同时满足；该文件声明的红灯点只有运行停态断言（修订复核未覆盖到这条下游断言）。已按流程交回分析裁定，不自行改用例、也不擅自改命令顺序迁就断言；证据存 `runtime/dispatch/runs/run-20261221-1335/sc02-endswith-conflict.log`。

### 契约裁定与用例修订（第 2 轮分析，run-20261221-233815-65af，2026-12-21）

SC-02 断言冲突裁定为**以本条 README EXPECT-02／design「方案」钉死的形态为准**：`npm publish <安装包完整路径> --registry <仓库地址>`（tarball 在前，与原自动上传行为一致）。裁定依据：BUG-20261219-004 原版用例对 publish 参数数组的断言是 `some(arg.endsWith('…tgz'))`，本就不关心参数位置——「安装包路径排在 `--registry` 之后」不是该单任何预期行为，而是上一轮修订把参数级断言改成整串 `endsWith` 时引入的隐含要求，属修订失误；本条 EXPECT-02 与上文「方案」两处明文钉死 tarball 在前，实现也与原自动上传共用同一形态。

按裁定修订 BUG-20261219-004 SC-02：断言改为对上传命令的**逐参精确解析**——`npm publish ` 前缀 + 中间整段为本次运行第⑨步产物（`<运行目录>/release-demo-2.0.2.tgz`）+ 结尾 ` --registry <package.json 声明仓库>`；判别力不降（生效仓库与产物携带逐字核验，且比原整串 `includes` 更严）。该方法名保持原名，BUG-20261219-004 条目文档的 code-ref 引用不受影响，登记映射不变。

修订后核验（工作区实测）：004 文件 3 例、本单 6 例、target-label / remote-links / skipped-npm 三个修订文件共 12 例全部转绿，`npm run lint` 0 错误 0 警告。
