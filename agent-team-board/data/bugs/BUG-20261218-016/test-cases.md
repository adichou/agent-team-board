# 测试用例 — BUG-20261218-016 发布流程 dev 全量测试步的依赖安装会冲掉本地调试链接且不恢复

## 用例统计

- 总数：4 条（首轮分析登记的红灯用例；开发完成实现后于 2026-12-19 第 1 次交回——SC-01/SC-02 的残留红灯经诊断是用例观测面自身缺陷，实现经探针核验无误差。本单重新分析修订观测面后实跑 4 例全部通过（4 pass / 0 fail），作为开发上报的验收口径；首轮红灯证据原文保留在各用例记录里）。
- 预期行为与用例对应：
  - EXPECT-01 安装前记录调试依赖，dev 全量测试结束后自动恢复并验证 —— SC-01，1 条（`scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` / `testDevTestRestoresDebugLinksAfterPass`）。
  - EXPECT-02 安装或测试失败时同样恢复，不留损坏环境 —— SC-02（测试失败重跑仍失败）、SC-04（安装失败），2 条（同文件 / `testRestoresDebugLinksWhenTestFails`、`testRestoresDebugLinksWhenInstallFails`）。
  - EXPECT-03 恢复失败时点名留痕，该步不当作通过 —— SC-03，1 条（同文件 / `testRestoreFailureFailsStepAndStopsPublish`）。
  - EXPECT-04 没有调试中的依赖时行为与现在完全一致 —— 豁免专用用例：这是现状保护的护栏口径（清单为空时零动作，本单不新增行为）；既有发布流程用例（release-run-steps / release-remote-links / release-publish-auth / release-stack-support 等）的世界都未配置依赖调试（`grep depDebug\|node_modules\|symlink scripts/tests/ui/build/` 无命中），修复落地后「安装前清单为空 → 不做任何恢复动作」，这些用例继续全量通过本身就是护栏证据。护栏用例不登记、不写进条目用例。
- 用例影响及变更说明：
  - 首轮新增：`scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` 1 个测试文件 4 条用例。被测修改点：scripts/lib/build-publish.mjs `f_devTestStep`（十三步动作清单第⑤步）——安装前经 i_depDebugView 取调试库清单、本步全部 npm 命令结束后经 i_applyDepDebug 恢复、安装/测试失败路径同样恢复、恢复失败点名并使该步失败。
  - 本轮修订（2026-12-19，第 1 次交回分析）：开发诊断（主仓运行账本 `agent-team-board/runtime/dispatch/runs/run-20261219-1245/diagnosis.md`）指出的两处缺陷经逐条复核确认都是用例观测面问题、实现无误差，按「替身改同步返回、顺序断言改单次快照内定位」修订，实现文件不动。逐例影响与修订动作：
    - SC-01（同文件 testDevTestRestoresDebugLinksAfterPass）：受两处缺陷叠加——①夹具 npm 替身钩子原为 async 函数，而恢复命令经统一应用通道的 spawnSync 同步入口派发，同步入口拒绝 Promise 回包（抛 TypeError、回包状态恒 1），恢复被误判为「恢复失败」，基线「发布成功」按构造不可通过；②预期 4 在两次 t_calls() 快照之间按对象身份查找恢复命令下标（litenvi 每次快照都是全新浅拷贝数组），恒为 -1，顺序断言按构造恒 false。修订：夹具钩子改同步函数（真实 npm 对 spawnSync 就是同步应答，替身按命令边界契约忠实模拟；dep-debug.mjs 按 design 明确不改），预期 3、4 共用同一次账本快照、在快照内取下标。
    - SC-02（同文件 testRestoresDebugLinksWhenTestFails）：预期 3 同 SC-01 缺陷②；缺陷①同样波及（首轮靠「失败结论不变 + 链接已恢复」侥幸通过——磁盘效果在钩子体内已落，只是回包被拒）。修订：预期 3 改为同一次快照内取下标，随夹具同步修复。
    - SC-03（同文件 testRestoreFailureFailsStepAndStopsPublish）：仅共用夹具（钩子改同步），断言未动；本例恢复失败发生在 npm 派发之前（开发目录缺失在 i_applyDepDebug 前置校验即点名抛出），钩子同步与否不影响本例结论。实跑复核仍通过。
    - SC-04（同文件 testRestoresDebugLinksWhenInstallFails）：仅共用夹具（钩子改同步），断言未动；首轮恢复命令同样被同步入口误拒（回包 1），但本例断言「失败结论不变 + 链接已恢复」（磁盘效果已落）故首轮侥幸通过；修订后恢复回包真实为 0，结论不变。实跑复核仍通过。
  - 既有用例反查（按被改入口反查全部调用痕迹）：本轮改的是本测试文件私有的夹具与账本 helper（f_openPublish、f_rootCalls 等，f_ 前缀文件私有，全仓检索无其他文件导入本文件；其余发布用例里的同名 helper 是各文件独立定义的同名局部函数，不受影响）。首轮对发布用例族的反查结论（release-run-steps-req-20261215-004、release-remote-links-req-20261214-013、release-publish-auth-req-20261215-004、release-info-tabs-req-20261215-004、release-stack-support-req-20261218-007、swift-release-maintest-req-20261216-012、build-published-lock-bug-20261216-020、build-new-version-usable-bug-20261216-016、cancel-publish-req-20261210-012——夹具均未配置依赖调试，安装前清单为空、零恢复动作，行为与现状一致）维持不变，无既有用例受影响。
  - 观测口径：链接态从内存卷独立观测（`fs.lstatSync(...).isSymbolicLink()` 且链接目标内 package.json 经 statSync 穿链接核验在位——不是只看命令退出码；litenvi 内存卷的 existsSync 不解析中间符号链接，解析半边经 statSync 实现，BUG-20261218-005 分析轮修订同口径）；恢复命令与执行顺序从 lite-child_process 调用账本独立观测（按 argv 形态与 cwd 分流：项目根 `ci/install` 为安装、`install --no-save` 为恢复、`test` 为测试；「恢复 vs 测试」先后在同一次 t_calls() 快照内取下标比较——跨快照按对象身份查找恒不命中，本轮修订口径）；不读生产源码、不替换业务函数。npm 在命令边界按真实 npm 行为落效果（每条 install 都按清单重整 node_modules：只有本条 --no-save 参数里的库是链接，其余一律 npm 版本——BUG-20261217-022 实测口径；npm ci 失败前也已清掉链接，SC-04 按此模拟；替身钩子为同步函数——恢复走统一通道 spawnSync 同步入口，同步入口拒绝 Promise 回包）；pack / publish 交环境内建实现，git 推送挂测试远端。
- 未覆盖范围：
  - 安装超时 / 测试超时形态：与对应非零退出走同一失败恢复分支（同一 try/catch 接线），红灯用例覆盖安装失败（SC-04）与测试失败（SC-02）两个代表形态；lite 命令边界造不出真实的超时时序（回包即时返回），不造假形态用例。
  - 混合调试状态（清单声明多库、仅部分处于调试链接）：「只恢复磁盘上确实在调试的库」由 dep-debug.mjs i_depDebugView 的既有用例（dep-debug-disk-truth 系列）守护，本单未重复登记。
- 执行命令与当前红/绿状态：
  - 首轮红灯证据（2026-12-19 实跑，实现前）：`node --test scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` → 4 tests / 0 pass / 4 fail（退出码 1，红灯），失败断言原文见各用例记录。
  - 本轮修订后（2026-12-19 实跑，实现已停在条目工作区）：
    - `node --test scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` → 4 tests / 4 pass / 0 fail（退出码 0）。
    - lint：`npx eslint scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs --max-warnings 0` → 0 错 0 警（退出码 0）。
  - 开发上报时的验收命令同上（v2 口径：开发侧跑 lint 与本单关联用例）。

## 场景登记

- SCEN-01 发布 dev 全量测试通过：安装前记录的调试库在本步测试结束后自动恢复为本地链接，恢复先于运行收尾、后于测试命令，单条恢复命令带齐全部开发目录（对应：EXPECT-01 SC-01）。
- SCEN-02 dev 全量测试失败（失败用例重跑仍失败）：失败收尾前同样恢复调试链接，失败结论与原因点名不变（对应：EXPECT-02 SC-02）。
- SCEN-03 dev 依赖安装失败（npm ci 非零）：失败收尾前同样恢复调试链接（对应：EXPECT-02 SC-04）。
- SCEN-04 恢复失败（开发目录缺失的残链）：原因点名库并带指引，dev-test 步不当作通过、发布停在该步、之后步骤保持未执行（对应：EXPECT-03 SC-03）。
- SCEN-05 无调试依赖的常规发布：零恢复动作、行为与现状一致——护栏口径，由既有发布用例（无调试链接世界）与 SC-01 基线共同守护，不单设用例（对应：EXPECT-04，豁免说明见用例统计）。

## 具体用例

### EXPECT-01 安装前记录调试依赖，dev 全量测试结束后自动恢复并验证

#### 正常流程

##### SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后

- 对应预期行为：EXPECT-01（SCEN-01）。
- 前置数据：版本计划 2.0.2（已合入条目就绪）；dev / main 的 package.json 声明 demo-lib-a / demo-lib-b 且有锁文件；两库均为本地调试链接（node_modules 符号链接 → 三方库父目录开发目录，任务设置 depDebug.parentDir 已配置）；npm 按真实行为落效果——dev-test 的 npm ci 把两库换回 npm 版本，恢复命令只把本条参数里的库链回。
- 真实入口操作：看板发布接口 `POST /api/build-publish/from-build` 创建运行、`POST /api/build-publish/run/<id>/start` 直接启动，轮询运行记录至终态（十三步动作清单真实执行，dev-test 为第⑤步）。
- 明确预期：
  1. 基线：发布成功（succeeded）、dev-test 步已完成、项目根恰好一次安装命令。
  2. **红灯断言**：运行收尾后两库自动恢复为本地链接（符号链接且链接目标内 package.json 可解析在位）。
  3. **红灯断言**：恢复经统一应用通道——恰好一条 `npm install --no-save` 同时带两个开发目录（单条命令，避免逐库互相冲掉）。
  4. **红灯断言**：恢复在测试之后——恢复命令在调用账本中晚于项目根最后一次 `npm test`（先用正式依赖跑完测试，再恢复链接）。
- 独立观测：内存卷链接态（lstat + statSync 穿链接）；npm 调用账本（argv / cwd / 顺序）；运行记录落盘 run.json。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs",
  "method": "testDevTestRestoresDebugLinksAfterPass"
}
```

- 红灯与当前状态记录：首轮（实现前，2026-12-19）红灯落在预期 2：「dev 全量测试步结束后应自动恢复 demo-lib-a 的本地调试链接（node_modules/demo-lib-a 应是指向开发目录且可解析的符号链接），实际不是链接」——即当时实现安装后无任何恢复行为。开发第 1 次交回后本单修订观测面（夹具替身钩子改同步、预期 3、4 改单次快照定位，见用例统计），修订后实跑（2026-12-19，实现已停在工作区）通过：发布成功、两库链接恢复、恰好一条恢复命令带齐两个开发目录、恢复晚于最后一次 npm test。

### EXPECT-02 安装或测试失败时同样恢复，不留损坏环境

#### 异常流程

##### SC-02 测试失败时同样恢复调试链接

- 对应预期行为：EXPECT-02（SCEN-02）。
- 前置数据：同 SC-01；npm test 每次都回同一个失败用例（SC-RERUN-DEMO），失败重跑按名匹配仍回失败 TAP（重跑仍失败）。
- 真实入口操作：同 SC-01（发布运行创建并直接启动至失败终态）。
- 明确预期：
  1. 基线：发布以失败收尾、dev-test 步失败且原因点名失败用例、项目根执行过一次安装。
  2. **红灯断言**：失败收尾后两库仍被自动恢复为本地链接（不能让本地开发环境停在损坏状态）。
  3. **红灯断言**：恢复发生在最后一次测试调用（失败重跑）之后。
- 独立观测：同 SC-01。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs",
  "method": "testRestoresDebugLinksWhenTestFails"
}
```

- 红灯与当前状态记录：首轮（实现前，2026-12-19）红灯落在预期 2：「dev 全量测试失败时也应在收尾前自动恢复 demo-lib-a 的本地调试链接（不能让本地开发环境停在损坏状态），实际不是链接」——当时实现测试失败直接抛出、无人恢复，正是人工答复要求消除的「停在损坏状态」。本轮修订预期 3 的快照定位并随夹具钩子改同步（见用例统计）后实跑（2026-12-19，实现已停在工作区）通过：失败收尾、原因点名 SC-RERUN-DEMO、两库链接恢复、恢复晚于最后一次测试调用（失败重跑）。

##### SC-04 安装失败时同样恢复调试链接

- 对应预期行为：EXPECT-02（SCEN-03）。
- 前置数据：同 SC-01；项目根的安装命令（npm ci）回非零——真实 npm ci 失败前也已把 node_modules 清回 npm 版本，夹具按此落效果。
- 真实入口操作：同 SC-01。
- 明确预期：
  1. 基线：发布以失败收尾、dev-test 步失败且原因含「dev 安装依赖失败」、测试未执行（项目根无 npm test 调用）。
  2. **红灯断言**：失败收尾后两库仍被自动恢复为本地链接。
  3. **红灯断言**：恢复经统一应用通道（`npm install --no-save`）且命令带全部调试库的开发目录。
- 独立观测：同 SC-01。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs",
  "method": "testRestoresDebugLinksWhenInstallFails"
}
```

- 红灯与当前状态记录：首轮（实现前，2026-12-19）红灯落在预期 2：「依赖安装失败时也应在收尾前自动恢复 demo-lib-a 的本地调试链接（不能让本地开发环境停在损坏状态），实际不是链接」——当时实现安装失败直接抛出、无恢复动作。本轮仅随夹具钩子改同步复核（断言未动；首轮恢复命令被同步入口误拒但磁盘效果已落，修订后回包真实为 0，结论不变，见用例统计），实跑（2026-12-19，实现已停在工作区）通过：失败收尾、原因含「dev 安装依赖失败」、两库链接恢复、恢复命令带全部调试库开发目录。

### EXPECT-03 恢复失败时点名留痕，该步不当作通过

#### 异常流程

##### SC-03 恢复失败时点名库且该步不当作通过

- 对应预期行为：EXPECT-03（SCEN-04）。
- 前置数据：同 SC-01 但只声明 demo-lib-a，且其开发目录已删除——node_modules 链接为残链（lstat 仍识别为链接，安装前清单仍取得到；统一通道识别不到开发目录，恢复必然失败并点名）。
- 真实入口操作：同 SC-01。
- 明确预期：
  1. 基线：dev-test 步的安装（恰好一条）与测试（至少一次 npm test）都执行过。
  2. **红灯断言**：运行以失败收尾，dev-test 步失败且原因点名 demo-lib-a（测试本身通过但恢复失败，该步不当作通过）。
  3. **红灯断言**：dev-test 之后的步骤保持未执行（发布停在这一步）。
  4. demo-lib-a 不留半截恢复（残链无法恢复，node_modules 下不是可解析的调试链接）。
- 独立观测：同 SC-01；运行记录里十三步的逐步状态。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs",
  "method": "testRestoreFailureFailsStepAndStopsPublish"
}
```

- 红灯与当前状态记录：首轮（实现前，2026-12-19）红灯：「恢复失败时发布应停在该步以失败收尾（测试通过但恢复失败，该步不当作通过），实得：succeeded null」——当时实现无恢复动作，dev-test 静默通过、发布一路成功，正是本单要修的「不当作通过」缺失形态。本轮仅随夹具钩子改同步复核（断言未动；本例恢复失败发生在 npm 派发之前，见用例统计），实跑（2026-12-19，实现已停在工作区）通过：运行失败收尾、dev-test 失败且点名 demo-lib-a、之后步骤保持未执行。

### EXPECT-04 没有调试中的依赖时，行为与现在完全一致

豁免专用用例：现状保护的护栏口径（清单为空零动作，本单不新增行为）；既有发布流程用例（无调试链接世界）修复合回后继续通过即护栏证据，SC-01 基线断言「恰好一次安装、无多余恢复命令形态冲突」提供正面对照。见用例统计 EXPECT-04 条目，不登记护栏用例。
