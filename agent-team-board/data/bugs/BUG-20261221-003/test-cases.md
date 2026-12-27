# 用例 — BUG-20261221-003 发布第⑬步不再由看板自动上传 npm，只显示上传命令供人工执行

## 用例统计

- 总数：本单新登记红灯用例 6 例；受影响既有用例修订 9 例（分析阶段修订 8 例分布在 4 个既有文件，同步 dev 冲突解决轮追加修订 1 例，随本单规格直接修订，实现后应转绿）；另有 4 个既有测试文件整文件删除（被测行为随本单取消——分析阶段确认 2 个，同步 dev 冲突解决轮按同一 EXPECT-06 口径并入 2 个 dev 后到文件，见「用例影响与既有用例反查」）。
- 按预期行为分布（EXPECT 编号见条目 README「预期行为」）：
  - EXPECT-01（第⑬步不自动上传、停在等待人工上传）与 EXPECT-02（展示上传命令、复制一致、无失败红条与重试）：SC-01，共 1 例。
  - EXPECT-03（「查询版本」查到即收口：运行成功、包名@版本 + 包页面链接、零上传）：SC-02，共 1 例。
  - EXPECT-04（未命中提示「仓库里还没有这个版本」、查询失败如实提示、均保持等待可再查）：SC-03，共 1 例。
  - EXPECT-06（验证码 / 网页验证 / 补传入口与接口出口下线，历史运行只剩「查询版本」）：SC-04（等待人工上传运行的页面与接口）＋ SC-05（历史 otpRequired 失败运行），共 2 例。
  - EXPECT-07（新增文案中英文同步）：SC-06，共 1 例。
  - EXPECT-05（非 NPM 目标与历史运行展示不变）：豁免，见该 EXPECT 条目（护栏口径，由既有用例承接）。
- 测试文件与方法：`scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs`（分区 ui/build；真实入口为发布页签真实页面、「发布运行」HTTP 接口 `/api/build-publish/from-build` + `/start` + `/query` 与页面真实发布的 `/i18n.js`；helper 链 `i_openBuild → i_openBoard`（内含 `atb serve` 启动）→ `i_createPublishRemote / i_installPublishRemote` 沿真实调用装配）
  - SC-01 → `testNpmStopsAtManualUpload`
  - SC-02 → `testManualUploadQueryFoundClosesRun`
  - SC-03 → `testManualUploadQueryMissKeepsWaiting`
  - SC-04 → `testAutoUploadExitsRemoved`
  - SC-05 → `testHistoricalOtpRunKeepsQueryOnly`
  - SC-06 → `testManualUploadEnglishCopy`
- 当前结果（分析阶段）：6 例现红（红灯均为有效断言失败，非装配问题；引用解析、lint 与红灯由 `refine done` 核验），修复实现后应转绿。
  - SC-01 红灯点：「第⑬步应停在等待人工上传而不是自动上传，实得：succeeded（）」——当前实现仍在第⑬步自动执行 `npm publish`（打桩成功）并成功收尾，正是本 Bug 要改的行为。
  - SC-02／SC-03／SC-04／SC-06 红灯点相同（「查询前运行应停在等待人工上传，实得：succeeded」等）——「等待人工上传」状态尚不存在，运行直接走自动上传成功收尾。
  - SC-05 红灯点：「历史运行的下线入口「提交验证码」不应再出现 1 !== 0」——当前实现对 otpRequired 历史运行仍渲染验证码与网页验证入口。
- 第 2 轮分析复核（run-20261221-233815-65af，2026-12-21，开发轮交回）：开发实现后上述 6 例已全部转绿，4 个修订文件的关联用例（004 文件 3 例、target-label 4 例、remote-links 4 例、skipped-npm 4 例）亦全部实测转绿，lint 0 错误 0 警告。唯一遗留冲突为 BUG-20261219-004 SC-02 的整串 `endsWith` 断言与 EXPECT-02 命令形态（安装包在前）无法同时满足，裁定以 EXPECT-02 为准并把该断言改为逐参精确解析（理由见 design.md「实施记录」）。本轮无新增登记用例，领取时已有的引用块原样保留、不再要求红灯。
- 第 3 轮同步冲突解决复核（2026-12-22，延迟合回撞上 dev 侧 BUG-20261220-005 / 20261220-006 / 20261221-005 / 20261221-010 四单新合入内容）：逐文件融合双方语义（保留 dev 的补做完成出口与面板、页签退役；保留本单的等待人工上传、查询收口、代上传入口下线），实现与本单用例零改动；用例面变化即上文追加的 1 例修订（autodone-redo SC-04 夹具）与 2 个整删文件（webauth-feedback、staged-publish，被测行为随本单下线）。另有处置一项：`release-npm-effective-target-bug-20261219-004` 与 `release-skipped-npm-bug-20261218-019` 两文件合入的 dev 夹具增量（+6 / +16 行，服务于 dev 侧补传与上传后核对场景的查询应答打桩）随被测场景一并下线、两文件按认领基线内容保留（本单修订用例零上传、不触发这些应答分支，属死夹具；与两个整删文件同一口径），已确认用例标题与正文与本单认领时留存的版本逐字一致。融合后本单 6 例、修订 9 例全绿，lint 0 错误 0 警告；稳定性复核：本单用例文件单跑 3 次全过，5 文件并行（--test-concurrency=4）21/21 通过（结果见 test-report.md 本轮记录）。
- 受影响既有用例修订（修订依据与方法名保持不变的说明见 design.md「用例影响与既有用例反查」；红灯均为有效断言失败）：
  - `release-npm-effective-target-bug-20261219-004.test.mjs`：SC-02 / SC-03 修订（红灯点「npm 配置有效的项目发布应停在等待人工上传，实得：succeeded」）；SC-01 保持绿。SC-02 的上传命令断言经第 2 轮分析裁定改为逐参精确解析（`npm publish <产物> --registry <仓库>`，产物在前），裁定理由与核验结果见 design.md「实施记录」。
  - `release-step-target-label-bug-20261219-006.test.mjs`：SC-01 / SC-04 夹具基线修订为等待人工上传（红灯点同上）；SC-02 / SC-03（非 npm 跳过路径）保持绿。
  - `release-remote-links-req-20261214-013.test.mjs`：SC-01 / SC-02 收口驱动改为「等待人工上传 → 查询命中」（红灯点「npm 目标发布应停在等待人工上传，实得：succeeded」）；SC-03 基线修订（红灯点同上，运行停在等待人工上传）；SC-04（种子运行渲染）保持绿。
  - `release-skipped-npm-bug-20261218-019.test.mjs`：SC-03 修订为「未命中保持原状态、不再补传」（红灯点「查询未命中后运行应保持原成功状态，实得：failed」）；SC-01 / SC-02 / SC-04 保持绿。
  - `release-autodone-redo-bug-20261221-005.test.mjs`（同步 dev 冲突解决轮追加，2026-12-22）：SC-04 夹具基线修订——原夹具配置 npm 仓库走真实上传等发布自行收尾，本单合入后 npm 目标发布停在等待人工上传、夹具等不到终态（SC-04 实红：等待收尾超时，运行停在 manual-upload）；改按本地版本包口径（未配置 publishConfig.registry）让第⑬步跳过、发布自行成功收尾，方法名 testRedoPerformsNoReleaseActions 不变，「补做零发布动作」的断言面（推送 / 上传 / 标签 / main / 动作清单不变）原样保留，上传基线断言由「恰好一次」改为「零上传」；SC-01 ～ SC-03 / SC-05 / SC-06 保持绿。该文件由 dev 侧 BUG-20261221-005 在本单开发期间合入，晚于本单用例影响分析，故在此轮补登记。
- 执行与 lint 命令：
  - `node --test scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs`（当前 6 例全红）
  - `node --test scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs`（SC-02 / SC-03 红，SC-01 绿）
  - `node --test scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs`（SC-01 / SC-04 红，SC-02 / SC-03 绿）
  - `node --test scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs`（SC-01 ～ SC-03 红，SC-04 绿）
  - `node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`（SC-03 红，SC-01 / SC-02 / SC-04 绿）
  - `node --test scripts/tests/ui/build/release-autodone-redo-bug-20261221-005.test.mjs`（第 3 轮追加：SC-04 夹具修订红，其余绿；修订后 6 例全绿）
  - `npm run lint`（0 错误 0 警告）

### 用例影响与既有用例反查

被改动的入口：第⑬步 npm 分支（`f_publishStep` / `f_publishNpmStep`）、查询出口（`i_npmReconcile` 命中 / 未命中分支）、三个下线接口动作（`upload` / `verify-otp` / `web-auth`）、页面 `npmOutcomePanel` 与第⑬步徽标。按入口反查全部调用痕迹的逐条核查表见条目 design.md「用例影响与既有用例反查」：分析时点触及被改入口的既有测试共 6 个文件——4 个修订（上表）、2 个整文件删除；同步 dev 冲突解决轮（2026-12-22）按同一口径并入 3 个 dev 后到文件——1 个修订（autodone-redo SC-04，见上表）、2 个整文件删除（见下），整删文件合计 4 个：

- `release-publish-auth-req-20261215-004.test.mjs`（SC-AUTH-01 凭证失效定性、SC-WEB-01 网页验证包装命令分流）：被测行为以「看板代为执行 npm 上传」为前提，随本单取消——规格证明行为已不存在，替代验证为 SC-04 / SC-05（入口与出口下线）与 EXPECT-01（不再产生该失败形态）。整文件删除。
- `release-webauth-autopen-bug-20261221-004.test.mjs`（SC-1 自动打开浏览器、SC-2 打开失败不阻断）：网页验证入口随自动上传下线，该条目 README 已预留「先做 BUG-20261221-003 则本条随入口取消而关闭」的取舍。整文件删除。
- `release-webauth-feedback-bug-20261220-005.test.mjs`（同步 dev 冲突解决轮整删；SC-01 ～ SC-04 网页验证点击反馈 / 验证网址面板 / 已等待时长 / 链接过期提示）：被测面板与等待流程属于 EXPECT-06 随自动上传一并下线的「网页验证（含等待与取消）」入口，dev 侧 BUG-20261220-005 在本单开发期间合入、晚于本单分析；合并后 4 例全红（面板已不存在），行为无存活部分，替代验证为 SC-04 / SC-05。整文件删除。
- `release-staged-publish-bug-20261220-006.test.mjs`（同步 dev 冲突解决轮整删；SC-01 ～ SC-06 上传退出 0 后的仓库核对：等待生效轮询 / 校验值比对 / 占位版本提示 / 验证码重试 / 超时收尾）：被测的「看板代上传后的仓库核对」整链路属自动上传机制，随 EXPECT-01（第⑬步不自动上传）取消；上传改由人工在终端执行后，npm 的生效延迟与校验由人工在终端直接观测，查询收口口径由本单 SC-02 / SC-03 验证。dev 侧 BUG-20261220-006 在本单开发期间合入、晚于本单分析；合并后 6 例全红（核对机制已随代上传删除）。整文件删除。
- 关联夹具增量随场景下线（同步 dev 冲突解决轮）：`release-npm-effective-target-bug-20261219-004` / `release-skipped-npm-bug-20261218-019` 合入的 dev 夹具增量（上传后核对查询的应答打桩）只服务于上述整删场景与本单已替换的补传路径，在本单用例里是零上传流程不会触发的死分支；两文件按认领基线内容保留（已确认用例标题与正文与留存版本逐字一致），该部分 dev 改动不随本单合入。

两个文件删除后，原条目（REQ-20261215-004、BUG-20261221-004）文档里的 code-ref 引用块将按「文件不存在」呈现引用错误——历史条目已完成、不再回跑核验，承接关系以本节留痕；两文件的用例内容（含分析结论）仍可经各自条目的 test-cases.md 文字与 git 历史回查。

### 场景登记

「npm 上传」到达用户的通道与关键场景逐条登记（编号见 README「场景登记」）：

- SCEN-01 正常路径（EXPECT-01／EXPECT-02）：npm 目标发布走到第⑬步 → 零上传调用 → 停在等待人工上传 → 页面显示命令与复制按钮。（对应：EXPECT-01 EXPECT-02 SC-01）
- SCEN-02 人工上传后收口（EXPECT-03）：点「查询版本」→ 查到精确版本 → 第⑬步完成（包名@版本 + 包页面链接）→ 运行成功。（对应：EXPECT-03 SC-02）
- SCEN-03 查询无定论（EXPECT-04）：未命中 → 如实提示、保持等待；查询失败 → 如实提示、保持等待；再次查询命中 → 正常收口。（对应：EXPECT-04 SC-03）
- SCEN-04 下线入口（EXPECT-06）：等待运行与历史 otpRequired 运行不再出现验证码 / 网页验证 / 补传；接口出口关闭。（对应：EXPECT-06 SC-04 SC-05）
- SCEN-05 非 NPM 目标与历史运行展示（EXPECT-05）：行为不变，护栏口径。（处置：UC-02）
- SCEN-06 英文界面（EXPECT-07）：新增文案切英文显示词条。（对应：EXPECT-07 SC-06）

### 未覆盖范围

- **UC-01 真实 npm + 真实终端上传的端到端**：上传命令由人工在本机终端执行，看板无法也不应观测终端里的执行过程；npm 命令在本单用例中全部于命令边界打桩。（结论：不列入登记用例——实现合入后由人工按发布流程真实发布一次，确认「复制命令 → 终端上传 → 查询收口」链路可用。）
- **UC-02 SCEN-05 非 NPM 目标行为不变**：护栏口径——「不涉及」跳过、未配置仓库的本地版本包完成、历史已发布版本展示，改动前后行为一致，无法构成红灯。（结论：不登记红灯用例；由既有用例承接——`release-run-steps-req-20261215-004` 十三步含跳过路径、`release-step-target-label-bug-20261219-006` SC-02 / SC-03 与 `release-remote-links-req-20261214-013` SC-04 本轮保持绿、`release-skipped-npm-bug-20261218-019` SC-01 / SC-02 保持绿。）
- **UC-03 服务重启不把等待运行当失败**：`manual-upload` 不属于「发布中」，服务中断恢复只处理 running 运行（结构性保证）；SC-01 已把运行停态断言钉死。（结论：不另立登记用例。）
- **UC-04 等待期间重复点「发布」被拒**：由既有守卫承接——`i_start` 状态门不放行 manual-upload，版本计划已置为已发布时 `from-build` 的已发布守卫拒绝。（结论：不登记护栏用例。）

## 具体用例

### EXPECT-01 第⑬步不自动上传、停在「等待人工上传」（含 EXPECT-02 上传命令与复制）

##### SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令

- 对应预期行为：EXPECT-01（零上传调用、停态 manual-upload / manual、无失败红条与重试）＋ EXPECT-02（命令含完整安装包路径与 `--registry` 仓库地址、复制内容与显示逐字一致）。
- 前置数据：发布夹具（六份发布文档 + `publishConfig.registry` + dev 分支与真实提交），npm publish 打桩记账（新流程应零调用）。
- 真实入口操作：经 `/api/build-publish/from-build` + `/start` 走完十二步到达第⑬步，等运行停下；打开发布页签读第⑬步行，点「复制」。
- 明确预期与独立观测：
  1. 运行停在 manual-upload、第⑬步 manual、前十二步全部 done（红灯点：实得 succeeded——当前实现自动上传并成功收尾）；
  2. npm publish 零调用（命令账本独立观测）；
  3. 第⑬步行徽标「等待人工上传」，`data-rel-upload-cmd` 元素展示 `npm publish …/release-demo-2.0.2.tgz --registry https://registry.example.test/`；
  4. 剪贴板内容与显示命令逐字一致（lite-browser 剪贴板门面内存世界读取）；
  5. 无「发布失败」红条、无「从失败步骤重试」按钮。
- 环境边界：上传是否发生只能在命令边界观测，故 npm publish 打桩记账；产物路径由第⑨步真实打包产生（内存卷），页面渲染与剪贴板经真实页面驱动。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testNpmStopsAtManualUpload"
}
```

### EXPECT-03 「查询版本」查到即收口成功

##### SC-02 人工上传后查询版本命中即收口成功

- 对应预期行为：EXPECT-03（查询命中 → 第⑬步完成 + 运行成功；说明与包页面链接沿用 REQ-20261214-013 口径；只查询不上传）。
- 前置数据：同 SC-01 夹具；精确查询（带 `--registry` 的 `npm view`）打桩回「版本存在」（模拟人工已在终端上传）。
- 真实入口操作：启动发布到等待人工上传，打开发布页签点「查询版本」。
- 明确预期与独立观测：
  1. toast 提示已确认；运行 succeeded（run.json 独立落盘事实）；
  2. 第⑬步 done、说明为 包名@版本、links 恰一条包页面地址（非官方仓库按仓库地址拼接包名）；
  3. 精确查询恰好一次且带原仓库与精确版本；npm publish 零调用（命令账本）。
- 环境边界：查询在命令边界打桩按实参形状回包（与生产 `f_npmExec` 的参数形态一致），落账事实读 run.json，不经返回值自证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testManualUploadQueryFoundClosesRun"
}
```

### EXPECT-04 查不到或查询失败时如实提示、保持等待

##### SC-03 查询未命中或失败保持等待可再次查询

- 对应预期行为：EXPECT-04（未命中提示「仓库里还没有这个版本」、查询失败如实提示，均保持 manual-upload / manual、零上传、可再次查询；再次查询命中后正常收口）。
- 前置数据：同 SC-01 夹具；精确查询按序列回「不存在（E404）→ 超时 → 存在」三段（噪声在前、关键结果在后，按真实 npm 输出形状）。
- 真实入口操作：启动发布到等待人工上传，连点三次「查询版本」，每次等 toast 与 run.json 落定。
- 明确预期与独立观测：
  1. 未命中后 toast 含「仓库里还没有这个版本」，运行保持 manual-upload、第⑬步保持 manual、零上传调用（红灯点前置断言：运行停态本身，实得 succeeded）；
  2. 查询失败后 toast 含「查询失败」，运行仍保持等待；
  3. 第三次查询命中后运行 succeeded；精确查询共三次、npm publish 全程零调用。
- 环境边界：三次查询逐次独立落账（run.json 每次读取核对），不依赖页面回显自证；超时回包按真实 npm 错误行形状构造。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testManualUploadQueryMissKeepsWaiting"
}
```

### EXPECT-06 围绕自动上传的入口一并去掉

##### SC-04 自动上传相关入口与接口出口一并下线

- 对应预期行为：EXPECT-06（等待人工上传的运行页面无验证码输入、提交验证码、网页验证、补传 npm 包；`/upload`、`/verify-otp`、`/web-auth` 接口出口按未知操作拒绝；「查询版本」保留）。
- 前置数据：同 SC-01 夹具。
- 真实入口操作：启动发布到等待人工上传，打开发布页签逐个核对按钮；再直接请求三个下线出口。
- 明确预期与独立观测：
  1. 四个下线按钮与验证码输入框零出现，「查询版本」恰一个（红灯点前置断言：运行停态，实得 succeeded）；
  2. 三个下线接口返回 4xx 拒绝（改动前 `/upload` 会真实执行补传上传，此处为关键红灯证据）。
- 环境边界：接口出经发布运行 HTTP 入口请求，响应状态为独立观测；页面按钮按可访问角色名逐一计数。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testAutoUploadExitsRemoved"
}
```

##### SC-05 历史两步验证失败运行只保留查询版本

- 对应预期行为：EXPECT-06 对历史运行的口径（改动前产生的 otpRequired 失败运行，面板只剩「查询版本」）。
- 前置数据：种子一条 publish 步 failed 且 otpRequired 的历史运行（run.json 落盘，改动前真实形态）。
- 真实入口操作：打开发布页签读取该运行的面板。
- 明确预期与独立观测：
  1. 「查询版本」保留恰一个；
  2. 提交验证码 / 网页验证 / 补传 npm 包按钮与验证码输入框零出现（红灯点：「提交验证码」实得 1 —— 当前实现仍渲染验证码入口）。
- 环境边界：历史运行按改动前落盘形态种子（otpRequired 标记、失败终态），不启动新发布，页面渲染即被测行为。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testHistoricalOtpRunKeepsQueryOnly"
}
```

### EXPECT-07 界面文案中英文同步

##### SC-06 等待人工上传文案中英文同步

- 对应预期行为：EXPECT-07（两处钉死文案「等待人工上传」→ "Waiting for manual upload"、"仓库里还没有这个版本" → "The registry does not have this version yet" 有英文词条；英文界面不泄漏中文）。
- 前置数据：同 SC-01 夹具，运行停在等待人工上传。
- 真实入口操作：读取页面真实发布的 `/i18n.js` 源文核对词条；点顶栏语言切换按钮 `#btnLang` 切到英文（按钮变「中」），读第⑬步行文本。
- 明确预期与独立观测：
  1. `/i18n.js` 源文含两处钉死词条（词条缺失时断言失败，红灯点前置断言：运行停态，实得 succeeded）；
  2. 英文界面第⑬步显示 Waiting for manual upload 且行内无「等待人工上传」中文残留。
- 环境边界：词典经页面真实加载的翻译脚本核对（与 i18n 接线用例同一入口），语言切换经真实按钮驱动、翻译层真实生效后断言可见文本。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs",
  "method": "testManualUploadEnglishCopy"
}
```

### EXPECT-05 非 NPM 目标行为不变

豁免专用用例：「不涉及」跳过、未配置仓库的本地版本包完成、历史已发布版本展示都是既有行为（本单不改），无新行为可红灯；由既有护栏用例承接——`release-run-steps-req-20261215-004`（十三步全流程含跳过路径）、`release-step-target-label-bug-20261219-006` SC-02 / SC-03、`release-remote-links-req-20261214-013` SC-04、`release-skipped-npm-bug-20261218-019` SC-01 / SC-02（本轮修订后均保持绿），详见「未覆盖范围」UC-02。
