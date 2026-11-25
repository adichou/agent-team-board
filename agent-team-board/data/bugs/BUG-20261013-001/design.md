# 设计 — BUG-20261013-001 收口自动提交/补交撞残留 index.lock 时重试无效，应检测并处置残留锁

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：2026-10-13 全仓 grep `index.lock` 确认 scripts/ 内除 `classifySuspendReason` 归类（scripts/web/actions/confirms.mjs，BUG-20260915-004 引入「瞬时冲突可重试」口径）与对应测试外，无任何残留锁检测 / 清理逻辑；收口自动提交链路（REQ-20260911-009，scripts/lib/git-flow.mjs）自引入即无形态区分与处置，注释明确 git 错误「照常上抛、不吞错」；BUG-20260918-001 只在只读命令注入 `--no-optional-locks` 修掉 serve 轮询持锁一侧，与 2026-10-13 其他用户 Windows 现场（已含该修复仍失败）相互印证。修复阶段需结合 git 历史进一步归因到具体引入单。）

## 根因分析

已确证（2026-10-13 现场）：index.lock 失败至少存在两种「重试无效」形态与一种瞬时可重试形态——① 权限/身份类（Permission denied：执行沙箱身份对 `.git` 无写权限，ACL 显式拒绝 ACE 优先于允许，重试必然复现失败）；② 残留锁（`File exists` 但持锁进程已死：git 中途被杀遗留锁文件且不自动清理，重试原样复现失败）；③ 真并发（`File exists` 且有活动 git 进程持锁：重试有效，现有口径唯一覆盖的形态）。现有链路 `classifySuspendReason` 用 `/index\.lock/i` 单一匹配，把①②都归入③的「瞬时冲突可重试」，指引失实；补交（`i_supplementCommitForRun`）与收口自动提交重试也无形态分支。

## 方案

目标：归类与指引按形态区分（EXPECT-01/02/05），授权补交自动处置残留锁并留痕（EXPECT-03），安全底线不破（EXPECT-04）。分四块：

### 1. 归类函数形态细分（scripts/web/actions/confirms.mjs）

`f_classifySuspendReason` 从「文本单匹配」扩为「文本 + 锁探测结果」双输入，判定顺序（先命中先归）：

1. 文本含 `Permission denied`（不区分大小写，无论是否含 index.lock）→ `permission`：结论 `git 身份无写入权限（权限/身份类，重试无效）`、指引见 README EXPECT-01；
2. 文本含 `index.lock` + `File exists`：
   - 锁探测显示「锁文件已不存在」或「有活动 git 进程」→ 维持现行 `index-lock` 瞬时口径（文案不变）；
   - 锁探测显示「锁文件存在且无活动 git 进程」→ `stale-lock`：结论 `git 残留锁（上次 git 进程异常退出遗留，重试无效）`、指引见 README EXPECT-02；
   - 探测不可判定（探测命令失败等）→ 保守按瞬时 `index-lock` 呈现（不宣称残留锁、绝不触发清理）；
3. 其余含 `index.lock` 文本 → 瞬时 `index-lock`（现状保留）；
4. 都不匹配 → `unknown`（现状保留）。

kind 值即 CSS 类：新增 `k-permission`、`k-stale-lock`（红色警示配色 `--warn`，对齐现行 `k-unknown` 口径——「重试无效需处置」与瞬时的琥珀 `--inprogress` 在颜色上区分），`k-index-lock` / `k-unknown` 不动。渲染链路 `f_confirmReasonModel`（app.mjs）→ `f_confirmClassifyBarHtml`（app.js）结构不变。

### 2. 服务端锁状态探测（classify 的环境输入）

「是否有活动 git 进程」浏览器拿不到，由服务端供数。实现要点：

- 探测函数收 projectRoot，输出 `{ lockExists, holderActive, probeError }`：`lockExists` = `.git/index.lock` 是否存在（liteFs）；`holderActive` = 进程列表里是否存在持锁 git 进程；
- 进程列表经 **liteChildProcess 门面** spawn（环境边界统一走 lite，测试可经命令替身控制）：POSIX `ps -axo pid=,args=`、Windows `tasklist /FI "IMAGENAME eq git.exe"`；匹配「正在执行会持索引锁子命令（add/rm/commit/mv/merge/rebase/cherry-pick/revert/stash/reset 等）的 git 进程」；探测命令失败 → `probeError`（保守降级瞬时）；
- 挂接点：`i_listConfirms` / `i_confirmDetail`（confirm-store）对 waiting 且报错命中形态②的 develop 确认附带探测结果（字段如 `lockProbe`），前端归类函数消费；探测只读、无副作用；
- 已知取舍：进程列表可能看到看板自身短命 git 只读扫描（均带 `--no-optional-locks`、不持锁）造成假「活动」→ 后果只是该轮归为瞬时、不清理，方向安全；真并发窗口内误判同理，重试语义本就成立。

### 3. 授权补交内自动处置残留锁（scripts/lib/git-flow.mjs + confirm-store）

- 挂接点：`i_confirmCommitContinue` 的 supplement 阶段（人工已授权的补交重试）。补交 git 写入报 `index.lock` + `File exists` 时调用同一探测：
  - 锁存在且无活动 git 进程 → 删除 `.git/<repo>/index.lock`（仅此路径）→ 整体重跑本轮补交一次 → 成功则继续既有完整性 + 测试复验 + 恢复队列；
  - 有活动 git 进程 / 探测不可判定 → 不清理，按现状失败上抛（归类回到瞬时口径）；
- 留痕（两处）：确认记录 `events` 追加 `{ kind: 'stale-lock-cleared', note: '清理残留锁 <repo>/.git/index.lock（核实无活动 git 进程持锁）后重试补交' }`（经 `i_saveConfirmRecord` + `i_renderConfirmDoc` 落 confirms.json 与 confirmations/<ID>.md）；补交账本 `f_writeAutoCommitLedger` 的 summaryNote 附注清理事实；
- 不动的地方：收口自动提交首轮（`i_autoCommitForRun`）不自动清理——无人工授权，失败挂起后靠 EXPECT-02 归类指引走确认补交闭环；`f_gitOk`「照常上抛」语义保留，形态分支在调用侧。

### 4. i18n 与样式

- 新增结论/指引中文文案为键，补 scripts/web/i18n.js 英文词条（静态精确键，运行时 DOM 翻译全文匹配）；
- scripts/web/style.css 增 `k-permission` / `k-stale-lock` 配色（复用 `k-unknown` 的 `--warn` 红色警示变量）。

### 开源选型

按 REQ-20260909-015 评估：本修复为「报错文本归类 + 本机锁文件探测 + 单文件删除重试」的小型平台胶水逻辑——npm 生态无维护中的成熟库提供「git index.lock 持锁进程检测 + 授权清理」这一具体能力（git 自身亦无官方锁探测子命令），自研理由：无合适库。不引入新依赖，条目目录不创建 licenses.md。

## 风险与边界

- **误删活动锁（最高风险）**：清理仅发生在「人工确认补交 + 探测明确无活动 git 进程」双条件下；探测失败一律不清理。进程列表只是时间点快照，不能据此宣称删除前不会出现新持锁者；真实跨进程竞争尚未验证，实施时需保留探测不明不清理的边界，并专门核对删除前锁对象与探测结果是否仍有效。不能用本分析的内存进程列表样本宣称所有平台的活动锁安全已经证明。
- **进程探测的平台差异**：Windows `tasklist` 按映像名过滤（粗粒度，含不持锁的 git 进程 → 假瞬时、不清理，方向安全）；POSIX `ps` 按命令行匹配持锁子命令。两端探测失败均保守降级，不阻塞任何现有流程。
- **归类文案兼容**：既有用例 SC-CONFIRM-12 断言 `k-index-lock` + 瞬时文案（其场景锁文件不存在 → 仍归瞬时），行为不变；「可重试」承诺只出现在瞬时形态。
- **不扩大授权面**：不自动改 ACL / 不切换身份 / 不清理 index.lock 以外的任何文件（如 config.lock 出现在别的路径仅按 unknown 或瞬时归类，不处置）。
- **留痕一致性**：清理事件随确认记录走（confirms.json + confirmations md 双落），账本 summaryNote 附注；未发生清理时不产生噪音留痕。


## 2026-11-24 本轮分析交接（run-20261124-230417-8265）

本轮保留既有的权限、残留锁及授权补交范围，不实现业务。README 的过时 submitted 文字已改为以看板为准。用例文档改为先统计/影响、再按 EXPECT 分组，仅登记 4 个待实现红灯；两个安全护栏保留在执行文件中但不登记为新行为。

先记录影响后修订了 SC-LK-03：全部断言保留，把归类断言移到业务操作后，使该例实际点击「确认并继续」，优先核对补交结果，而非在同一归类缺陷处提前结束。新增 SC-LK-06 验证已要求的异常：锁被业务清理后，Git 边界再返回权限错误，失败也必须保存清理留痕。Git 钩子只控制外部命令结果，首次有锁时仍运行内置 Git；finally 撤销钩子，不替换补交业务函数。

实跑 `node --test scripts/tests/ui/tasks/confirm-lock-forms-bug-20261013-001.test.mjs`：6 例中 2 通过、4 失败，取消/跳过/待办均为 0。01/02 失败是页面实际显示旧的瞬时冲突文案；03 已走到真实补交任务，任务返回 File exists 失败；06 则在任务结束后发现锁仍存在。四例均为针对预期行为的断言失败，未把加载或环境失败当成红灯。日志 `/tmp/refine-bug20261013-tests-final.log`。

既有 `node --test --test-name-pattern=SC-CONFIRM-12 scripts/tests/ui/tasks/confirms.test.mjs`：1 通过、0 失败，日志 `/tmp/refine-bug20261013-guard.log`。起始和修订后的 `npm run lint` 均退出 0，零错误零警告，末次日志 `/tmp/refine-bug20261013-lint-final.log`。仅运行关联用例，未跑全量，未测覆盖率。依赖沿用现有可解析的 litenvi-node 0.1.0，本轮无依赖或库改动。

界面演示沿用本条 ui-demo.html：包含当前/修复后对照、权限/残留锁/瞬时形态、无报错空态、探测加载与失败、授权后成功/失败反馈。README 保留界面设计及相对链接。本轮不改业务状态文件，不 claim/report，不写 test-report，不提交。

交给开发的实际实现仍包括权限分类、服务端只读锁探测、授权补交清理/重试/双处留痕，以及同步中英文文案。真实进程采集、Windows ACL、worktree 锁位置和跨进程竞态没有被本轮内存用例证明，不能据此删掉安全要求或扩大自动清理范围。


首次 refine done 的机器核验不接受 Playwright 重试匹配最终抛出的通用 ERR_TEST_FAILURE，提示“不是有效断言红灯”。因此先同步用例影响，再将 01/02 的第一条文案核对改为：等待归类条可见后，node:assert 对实际文本进行同一预期的断言。没有改变产品预期、删断言或放宽条件；这样直接产生可诊断的 ERR_ASSERTION，而不是用断言超时充当红灯。随后用原 RUN-ID 重试回执。
