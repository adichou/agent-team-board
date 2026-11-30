# REQ-20261130-004 全仓 lint 诊断分布（实测）

用户授权在修本单的同时顺带清理全仓 lint。本文件记录动手前后的数字，以及剩余诊断为什么没有继续修。

## 数字

| 时点 | 总数 | 文件数 | 退出码 |
| --- | --- | --- | --- |
| 动手前（`npm run lint`） | 2192 | 153 | 1 |
| 只改两个公共装配的收尾后 | 220 | 54 | 1 |
| 再改故障注入的卸载方式后 | 72 | 17 | 1 |
| 2026-12-01 实测（hook 配置守护移到 config 分区后） | 52 | 17 | 1 |
| 2026-12-01 实测（规则新增 npm pack 认定 + plugin-publish 装配清理后） | 36 | 14 | 1 |
| 2026-12-01 实测（两个文件补上用例内进程状态恢复后） | 29 | 12 | 1 |
| 2026-12-01 实测（补齐 4 条门面 / 注入装配后） | 25 | 10 | 1 |
| 2026-12-01 实测（两个账本黑盒文件迁进内存世界后） | 10 | 8 | 1 |
| 2026-12-01 实测（删除两条夹具自检用例后） | 5 | 5 | 1 |
| 2026-12-01 实测（删除两条读源码做检查的用例后） | 3 | 3 | 1 |
| 2026-12-01 实测（删除 Claude hook 守卫行为用例所在文件后） | 1 | 1 | 1 |
| 2026-12-01 实测（SC-11 迁到 config 分区后，当前） | 0 | 0 | 0 |

修复前的 2192 条：no-unmocked 1990、uncleanup-injection 149、undeclared-entry 46、unrestored-process-state 7；按目录 ui 2074、bin 114、config 4。

## 2026-12-01：hook 配置守护移到 config 分区（用户授权）

用户授权把 `hooks/hooks.json`、`claude.json`、`codex.json` 三份配置的「读配置、断言关键字段」部分挪到 `scripts/tests/config/` 下的同约定名守护文件（`no-missing-config-tests` 规则只在该目录找）。断言原文不变；claude、codex 两条拆成两条，原用例只留行为部分。详见 design.md「实施记录」。

实测 `npx eslint . --max-warnings 0`（退出码 1）：**52 条 / 17 个文件**，分布 no-undeclared-entry-in-test 26、no-unmocked-litenvi-in-test 18、no-unrestored-process-state-in-test 7、no-uncleanup-injection-in-test 1、no-missing-config-tests 0。

说明：本表上一行记的 72 条、下文各清单里的条数（例如 hooks.test.mjs 12 条、config/package.test.mjs 4 条 undeclared-entry）是 11-30 的测量；本次没有先在同一工作区重测改动前的基线，所以 72 → 52 的差值里有多少来自本次移动、多少来自期间的规则或文件变化，没有拆分。2026-12-01 再次复测（config/package.test.mjs 核查后，文件未改）仍为 52 条，分布不变。本次直接可确认的只有一点：`no-missing-config-tests` 的 3 条已归 0，三个新建的 config 守护文件 lint 零诊断。

本次实测各文件条数：

| 文件 | 条数 |
| --- | --- |
| bin/batch/batch-receipt.test.mjs | 9 |
| bin/commands/plugin-publish-req-20261126-001.test.mjs | 9 |
| bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 6 |
| config/package.test.mjs | 4 |
| ui/requirements/coverage-report-date-req-20261110-001.test.mjs | 4 |
| bin/agent/hooks.test.mjs | 3 |
| bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 3 |
| ui/requirements/req-ui-demo-embed-routes.test.mjs | 3 |
| ui/requirements/req-ui-demo.test.mjs | 2 |
| ui/site/site-nav.test.mjs | 2 |
| bin/agent/claude.test.mjs、bin/agent/delete-worktree-req-20261126-005.test.mjs、bin/agent/lite-ai-agent-req-20261126-004.test.mjs、bin/commands/cli-bin-req-20261116-001.test.mjs、bin/tasks/case-registration-req-20261125-004.test.mjs、ui/setting/settings.test.mjs、ui/tasks/browser-timer.test.mjs | 各 1 |

## 2026-12-01：规则新增 npm pack 认定 + plugin-publish 装配清理（用户授权）

lint 规则仓库 atb-eslint-plugin 新增认定：bin 分区里经子进程执行 `npm pack` 的用例算走过入口（只认 `pack` 子命令）。同时 `bin/commands/plugin-publish-req-20261126-001.test.mjs` 的 SC-NPM-01/02/03 改用不创建 mock Agent 的私有装配 `f_setupPack`（详见 design.md「实施记录」）。

实测 `npx eslint . --max-warnings 0`（退出码 1）：**36 条 / 14 个文件**，分布 no-undeclared-entry-in-test 10、no-unmocked-litenvi-in-test 18、no-unrestored-process-state-in-test 7、no-uncleanup-injection-in-test 1。

与上一次（52 条）逐条对比：减少的 9 条全部是 plugin-publish 文件的 SC-NPM-01…03、S1–S4、SC-SKILL-04-01/02；其他文件一条没少、一条没新增。该文件 `node --test` 11 例全过（文件自始就是 11 例，不是 12 例）。

剩余 `no-undeclared-entry-in-test` 10 条（文件 / 行号 / messageId）：

- bin/agent/claude.test.mjs 28 / undeclaredEntry
- bin/agent/lite-ai-agent-req-20261126-004.test.mjs 158 / missingBinEntry
- bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs 340、357、398 / missingBinEntry
- bin/commands/cli-bin-req-20261116-001.test.mjs 188 / missingBinEntry
- bin/tasks/case-registration-req-20261125-004.test.mjs 489 / missingBinEntry
- ui/requirements/req-ui-demo.test.mjs 5 / missingStartupCall
- ui/setting/settings.test.mjs 5 / missingStartupCall
- ui/site/site-nav.test.mjs 6 / missingStartupCall

注：本文上一节清单里的 `config/package.test.mjs` 4 条、`bin/agent/hooks.test.mjs` 12 条等在本次实测中已不报，对应规则仓库同一批未提交改动里的其他调整（关键字段断言逐例放宽、宿主工具调用计入入口），不属于 npm pack 认定的影响范围；下文「72 条」时期的各清单保留作历史记录，当前数字以本节为准。

## 2026-12-01：两个文件补上用例内的进程状态恢复（用户授权）

规则 `atb/no-unrestored-process-state-in-test` 剩下的 7 条已清零。改法是在用例内「开头存原值 → `t.after` 等价还原」，只补装配，不动输入、预期、断言（详见 design.md「实施记录」）：

- `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`：SC-01…SC-04 经辅助函数 `f_freezeClockAt` 改 `process.env.TZ`，恢复写在该函数里，4 条归零。
- `scripts/tests/ui/requirements/req-ui-demo-embed-routes.test.mjs`：「demo-embed 项目解析守卫」一例三次改写 `ATB_REGISTRY`，补上用例级还原，3 条归零。

实测 `npx eslint . --max-warnings 0`（退出码 1）：**29 条 / 12 个文件**，分布 no-undeclared-entry-in-test 10、no-unmocked-litenvi-in-test 18、no-uncleanup-injection-in-test 1、no-unrestored-process-state-in-test 0。与上一次（36 条）相比只少了上述 7 条，其余一条没少、一条没新增；两个改动文件 lint 零诊断，`node --test` 12 例全过。

剩余 29 条逐条清单（规则 / 文件 / 行号；文件都在 `scripts/tests/` 下）：

| 规则 | 文件 / 行号 |
| --- | --- |
| no-undeclared-entry-in-test（10） | bin/agent/claude.test.mjs 28；bin/agent/lite-ai-agent-req-20261126-004.test.mjs 158；bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs 340、357、398；bin/commands/cli-bin-req-20261116-001.test.mjs 188；bin/tasks/case-registration-req-20261125-004.test.mjs 489；ui/requirements/req-ui-demo.test.mjs 5；ui/setting/settings.test.mjs 5；ui/site/site-nav.test.mjs 6 |
| no-unmocked-litenvi-in-test（18） | bin/batch/batch-receipt.test.mjs 104（2 条）、150（2 条）、192、262（2 条）、297（2 条）；bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs 127（2 条）、177（2 条）、236（2 条）；ui/requirements/req-ui-demo.test.mjs 177；ui/site/site-nav.test.mjs 41；ui/tasks/browser-timer.test.mjs 88 |
| no-uncleanup-injection-in-test（1） | bin/agent/delete-worktree-req-20261126-005.test.mjs 200 |

当前各文件条数：bin/batch/batch-receipt.test.mjs 9、bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs 6、bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs 3、ui/requirements/req-ui-demo.test.mjs 2、ui/site/site-nav.test.mjs 2，bin/agent/claude.test.mjs、bin/agent/delete-worktree-req-20261126-005.test.mjs、bin/agent/lite-ai-agent-req-20261126-004.test.mjs、bin/commands/cli-bin-req-20261116-001.test.mjs、bin/tasks/case-registration-req-20261125-004.test.mjs、ui/setting/settings.test.mjs、ui/tasks/browser-timer.test.mjs 各 1。

注：下文「剩余 72 条」一节的表格和清单是 11-30 的历史记录，其中 unrestored-process-state 7 条已在本节修掉，当前数字以本节为准。

## 已修（只动了测试辅助代码，没有进任何用例正文）

- `scripts/tests/lib/lite-board.mjs`：文件级 `after` 里补 lite-http / lite-child_process / lite-process / lite-fs 的 `t_unmock`，排在关浏览器和复位 lite-server 之后。两处公共装配的改动合计消掉 1972 条。
- `scripts/tests/lib/mock-agent.mjs`：文件级 `after` 里补 lite-child_process 的 `t_unmock`。其中 hooks.test.mjs 的 13 条靠这一处消掉。
- `scripts/tests/lib/lite-board.mjs` 的故障注入包装（Spike，有效）：消掉 148 条，见下节。

## Spike：不改规则、不进用例正文，消掉「注入未清理」诊断

- **规则为什么认不出**：规则只认两种清理证据——注入返回的移除函数被「直接」调用，或清理阶段对同一门面调 `t_unmock`。原来的包装有两处让它对不上号：一是移除函数被存进数组，等下一个用例开头才统一调用（不在本例的清理阶段）；二是包装里用一个三元表达式在两个门面之间选一个，分析器会把两个分支都走一遍，最后留在变量里的是另一个门面的移除函数，和真正那次注入对不上。
- **试过的无效写法**：在用例正文里写 `t.after(await f.environment.http.injectFault(...))`——分析器无法穿过 `f.environment.http` 这层取到移除函数，认不出来（而且这要进用例正文，已撤回）。
- **有效的写法**（只改 `scripts/tests/lib/lite-board.mjs`）：把一次注入拆成各自独立的小函数，每个函数里「直接声明移除函数 → 立刻 `t.after(移除函数)`」，两个门面各一个函数，不再混在一个三元表达式里；用例的 `t` 从 `i_openBoard` 一路显式传进来（`faults` 选项、`setup` 回调里的 `http.injectFault`、夹具上的 `f.environment.http.injectFault` 三处都传）。`f_faultRemovers` 保留作兜底。
- **行为变化**：注入的故障现在在本例结束时移除，而不是拖到下一个用例开头；其余不变。`setting_util.mjs` 不用改，它走的也是同一个包装。
- **结果**：先在 `ui/setting/settings`、`ui/tasks/confirms`、`ui/tasks/dispatch` 三个文件上验证该规则诊断归零，再铺开到全仓：220 → 72。170 个依赖该装配的测试文件复跑，通过/失败数与改前、与 dev 完全一致。

## 剩余 72 条：全部需要改用例正文，已停下

关键约束：`atb report` 上报时有「已确认用例保护检查」（scripts/lib/case-protection.mjs），它把每个 `test(...)` 调用的原文和认领时留存的版本逐字对照，正文有任何改动就拦下上报。下面每一类的修法都要写进用例正文（在例内登记清理、恢复环境变量、改驱动入口），所以在本单里修了也过不了上报；而且它们大多要改用例的驱动或验证方式。需要人工决定走哪条路。

| 规则 | 条数 | 涉及文件数 | 要怎么修 | 性质 |
| --- | --- | --- | --- | --- |
| no-uncleanup-injection-in-test | 1 | 1 | `bin/agent/delete-worktree-req-20261126-005.test.mjs` 一例在用例正文里直接注入且没有移除 | 改用例正文 |
| no-undeclared-entry-in-test | 46 | 8 | 见下表 | 多数要改驱动入口或验证方式 |
| no-unmocked-litenvi-in-test | 18 | 6 | 3 例是静态读真实文件要包一层文件门面装配；15 例是刻意用真实磁盘和真实子进程的用例，要么迁进内存世界（改验证方式），要么改写法 | 改用例正文 |
| no-unrestored-process-state-in-test | 7 | 2 | 例内保存并恢复 `process.env.TZ` / `ATB_REGISTRY` / `HOME`（现在是文件级恢复，规则不认） | 改用例正文 |

### no-undeclared-entry-in-test 逐条清单

| 文件 | 条数 | 用例 | 诊断 | 改动方案 | 是否要改用例结构 / fixture |
| --- | --- | --- | --- | --- | --- |
| scripts/tests/bin/agent/hooks.test.mjs | 12 | hook 配置声明…、S1–S7、S9–S11 | 用例经 mock Agent 间接调守卫，规则不认这是调了 hooksDir 声明的命令 | 让用例直接驱动 state-guard.mjs，或重写 helper 缩短调用链 | 要改驱动方式 |
| scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs | 4 | 4 例 | 同上，经 lite-ai-agent 宿主调守卫 | 同上 | 要改驱动方式 |
| scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 11 | SC-06…SC-18 | 同上 | 同上 | 要改驱动方式 |
| scripts/tests/bin/agent/claude.test.mjs | 1 | Claude command hook… | 驱动目标是被复制到临时目录的 state-guard.mjs，不在 bin / hook 声明内 | 可能只需改 helper 的复制或驱动方式，未验证 | 待查，可能只改 helper |
| scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs | 1 | SC-CLIBIN-06 | 用例本身验证「依赖没准备好时安装失败」，按设计就没有成功的 bin 调用 | 需改为先证明入口可达 | 要改用例 |
| scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs | 9 | SC-NPM-01…03、S1–S4、SC-SKILL-04-01/02 | 静态检查打包产物和技能文本 | 需改为经 bin 入口产出后再断言 | 要改验证方式 |
| scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 1 | SC-11 | 读打包后的技能文本 | 同上 | 要改验证方式 |
| scripts/tests/config/package.test.mjs | 4 | 4 例 | 核实（2026-12-01）：这 4 例本身不断言关键字段 `name` / `exports`（只断言 `bin.atb`、顶层 `"//"` 登记键），不是 JSON.parse 的问题；其中 3 例还经 `f_readManifest()` 取值，规则追不进函数返回 | 规则要求与用例目的不匹配，未改，待人工决定（见 design.md 实施记录） | 需补断言或规则侧处理 |
| scripts/tests/ui/requirements/req-ui-demo.test.mjs | 1 | SC-REQ-DEMO-05 | 静态读文件，没有启动 atb serve | 给用例加启动步骤 | 要改验证方式 |
| scripts/tests/ui/setting/settings.test.mjs | 1 | 未定位到具体用例 | 同上 | 同上 | 要改验证方式 |
| scripts/tests/ui/site/site-nav.test.mjs | 1 | SC-SITE-12 | 同上 | 同上 | 要改验证方式 |

### no-unmocked 剩余 18 条所在文件

- `scripts/tests/bin/batch/batch-receipt.test.mjs`（9 条，SC-BATCH-47/48/49/50/51）：文件头注明刻意用真实磁盘 + 真实子进程，门面不 mock 时透传。
- `scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`（6 条，SC-01/02/03）：同上。
- `scripts/tests/ui/requirements/req-ui-demo.test.mjs`（1 条）、`scripts/tests/ui/site/site-nav.test.mjs`（1 条）：例内静态读真实文件，未经门面装配。例内包一层 `t_mock` + `t.after(t_unmock)` 即可通过，实测可行，但会动用例正文，已撤回。
- `scripts/tests/ui/tasks/browser-timer.test.mjs`（1 条，「模块故障」）：例内自建的卷没有随例卸载。例内加一行 `t.after(() => liteFs.t_unmock())` 即可通过，实测可行，同样已撤回。

### no-unrestored-process-state 所在文件

- `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`（SC-01…SC-04，改 `process.env.TZ`）
- `scripts/tests/ui/requirements/req-ui-demo-embed-routes.test.mjs`（「demo-embed 项目解析守卫」，改 `ATB_REGISTRY` / `HOME`）

## 当前（72 条）各文件条数

| 文件 | 条数 |
| --- | --- |
| bin/agent/hooks.test.mjs | 12 |
| bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 11 |
| bin/batch/batch-receipt.test.mjs | 9 |
| bin/commands/plugin-publish-req-20261126-001.test.mjs | 9 |
| bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 6 |
| bin/agent/lite-ai-agent-req-20261126-004.test.mjs | 4 |
| config/package.test.mjs | 4 |
| ui/requirements/coverage-report-date-req-20261110-001.test.mjs | 4 |
| ui/requirements/req-ui-demo-embed-routes.test.mjs | 3 |
| ui/requirements/req-ui-demo.test.mjs | 2 |
| ui/site/site-nav.test.mjs | 2 |
| bin/agent/claude.test.mjs | 1 |
| bin/agent/delete-worktree-req-20261126-005.test.mjs | 1 |
| bin/commands/cli-bin-req-20261116-001.test.mjs | 1 |
| bin/tasks/case-registration-req-20261125-004.test.mjs | 1 |
| ui/setting/settings.test.mjs | 1 |
| ui/tasks/browser-timer.test.mjs | 1 |

## 2026-12-01：补齐 4 条门面 / 注入装配后剩 25 条

用户授权进用例正文、但只动装配。改了 4 个文件（改法见 design.md 实施记录「补齐 4 条门面 / 注入装配」）：两个静态读文件的用例包上文件门面装配（仓库根透传）、`browser-timer` 的「模块故障」补卸载、`delete-worktree` 的注入移除函数改成规则认得出的写法（运行时行为不变）。

- 总数 29 → 25，涉及文件 12 → 10，退出码 1。
- 分布：`no-undeclared-entry-in-test` 10（不变）、`no-unmocked-litenvi-in-test` 15（原 18）、`no-uncleanup-injection-in-test` 0（原 1）。
- 剩余 15 条门面诊断都在刻意用真实磁盘 + 真实子进程的两个文件里，要改验证方式才能消，本次没动；10 条入口诊断同样没动。

### 剩余 25 条逐条清单（规则 / 文件 / 行号 / messageId）

| 规则 | 文件 | 行号 | messageId |
| --- | --- | --- | --- |
| no-undeclared-entry-in-test | scripts/tests/bin/agent/claude.test.mjs | 28 | undeclaredEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs | 158 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 340 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 357 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 398 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs | 188 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 489 | missingBinEntry |
| no-undeclared-entry-in-test | scripts/tests/ui/requirements/req-ui-demo.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | scripts/tests/ui/setting/settings.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | scripts/tests/ui/site/site-nav.test.mjs | 6 | missingStartupCall |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 104 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 104 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 150 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 150 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 192 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 262 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 262 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 297 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/batch/batch-receipt.test.mjs | 297 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 127 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 127 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 177 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 177 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 236 | missingSwitch |
| no-unmocked-litenvi-in-test | scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 236 | missingSwitch |

## 2026-12-01：两个账本黑盒用例文件迁进内存世界后剩 10 条

`bin/batch/batch-receipt.test.mjs` 与 `bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs` 的装配迁进 litenvi 内存世界（改法与用例正文改动清单见 design.md 实施记录），门面类诊断归零。

- 总数 25 → 10，涉及文件 10 → 8，退出码 1。
- 分布：`no-undeclared-entry-in-test` 10（不变）、`no-unmocked-litenvi-in-test` 0（原 15）。
- 两个文件 `node --test` 改前改后一致：5 过 0 败、3 过 0 败。

### 剩余 10 条逐条清单（规则 / 文件 / 行号 / messageId；文件都在 `scripts/tests/` 下）

| 规则 | 文件 | 行号 | messageId |
| --- | --- | --- | --- |
| no-undeclared-entry-in-test | bin/agent/claude.test.mjs | 28 | undeclaredEntry |
| no-undeclared-entry-in-test | bin/agent/lite-ai-agent-req-20261126-004.test.mjs | 158 | missingBinEntry |
| no-undeclared-entry-in-test | bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 340 | missingBinEntry |
| no-undeclared-entry-in-test | bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 357 | missingBinEntry |
| no-undeclared-entry-in-test | bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 398 | missingBinEntry |
| no-undeclared-entry-in-test | bin/commands/cli-bin-req-20261116-001.test.mjs | 188 | missingBinEntry |
| no-undeclared-entry-in-test | bin/tasks/case-registration-req-20261125-004.test.mjs | 489 | missingBinEntry |
| no-undeclared-entry-in-test | ui/requirements/req-ui-demo.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | ui/setting/settings.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | ui/site/site-nav.test.mjs | 6 | missingStartupCall |

上一节「剩余 25 条」表格里的 15 条 `no-unmocked-litenvi-in-test` 已全部消掉；当前数字以本节为准。

## 2026-12-01：删除两条夹具自检用例后剩 5 条

用户授权删除两条「未登记的宿主协议在创建时明确报错」用例（理由见 design.md 实施记录）：它们验证的是夹具 `i_createMockAgent` 自己的参数校验，没有执行产品代码，同一场景已由 litenvi-node 的 initAdapter 测试覆盖。

- 总数 7 → 5，涉及文件 7 → 5，退出码 1。
- 分布：全部是 `atb/no-undeclared-entry-in-test`（undeclaredEntry 1、missingBinEntry 1、missingStartupCall 3）。
- 消掉的两条：`bin/agent/lite-ai-agent-req-20261126-004.test.mjs` 原 158 行、`bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` 原 398 行，都是 missingBinEntry。两个文件现在 lint 零诊断，`node --test` 分别 6 过 0 败、18 过 0 败。
- 说明：上一节记的是 10 条，这里写「7 条」是删除前在同一工作区实测的数。10 → 7 少掉的 3 条（`bin/commands/cli-bin-req-20261116-001.test.mjs` 188、`mock-agent-init-adapter-req-20261130-002.test.mjs` 340、357）在本次删除之前就已不再报，不是这次改动带来的；它们何时、因何消失本文没有记录。

### 剩余 5 条逐条清单（规则 / 文件 / 行号 / messageId；文件都在 `scripts/tests/` 下）

| 规则 | 文件 | 行号 | messageId |
| --- | --- | --- | --- |
| no-undeclared-entry-in-test | bin/agent/claude.test.mjs | 28 | undeclaredEntry |
| no-undeclared-entry-in-test | bin/tasks/case-registration-req-20261125-004.test.mjs | 489 | missingBinEntry |
| no-undeclared-entry-in-test | ui/requirements/req-ui-demo.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | ui/setting/settings.test.mjs | 5 | missingStartupCall |
| no-undeclared-entry-in-test | ui/site/site-nav.test.mjs | 6 | missingStartupCall |

## 2026-12-01：删除两条读源码做检查的用例后剩 3 条

用户授权删除两条用正则检查源码文本的用例（理由见 design.md 实施记录「删除两条读源码做检查的用例」）：`ui/requirements/req-ui-demo.test.mjs` 的 SC-REQ-DEMO-05、`ui/site/site-nav.test.mjs` 的 SC-SITE-12。

- 总数 5 → 3，涉及文件 5 → 3，退出码 1。
- 分布：全部是 `atb/no-undeclared-entry-in-test`（undeclaredEntry 1、missingBinEntry 1、missingStartupCall 1）。
- 消掉的两条：`req-ui-demo.test.mjs` 第 5 行、`site-nav.test.mjs` 第 6 行，都是 missingStartupCall。两个文件现在 lint 零诊断，`node --test` 分别 4 过 0 败、1 过 0 败。
- 说明：本次测量时，另一项并行的删除（`bin/agent` 下两个文件的用例）还没有反映到数字里——上节清单里 `bin/agent/claude.test.mjs` 第 28 行那条仍在。若该项也落地，以它的实测为准。

### 剩余 3 条逐条清单（规则 / 文件 / 行号 / messageId；文件都在 `scripts/tests/` 下）

| 规则 | 文件 | 行号 | messageId |
| --- | --- | --- | --- |
| no-undeclared-entry-in-test | bin/agent/claude.test.mjs | 28 | undeclaredEntry |
| no-undeclared-entry-in-test | bin/tasks/case-registration-req-20261125-004.test.mjs | 489 | missingBinEntry |
| no-undeclared-entry-in-test | ui/setting/settings.test.mjs | 5 | missingStartupCall |

## 2026-12-01：删除 Claude hook 守卫行为用例所在文件后剩 1 条

## 2026-12-01：SC-11 迁到 config 分区后全仓清零

用户决定把 `bin/tasks/case-registration-req-20261125-004.test.mjs` 的 SC-11 搬到 `scripts/tests/config/litenvi-dev.test.mjs`（理由与做法见 design.md 实施记录「SC-11 开发技能守护用例迁到 config 分区」），并在 `eslint.config.mjs` 启用规则插件的 `skillsDir: 'skills'`。

- 总数 1 → 0，涉及文件 1 → 0，退出码 1 → 0（`npx eslint . --max-warnings 0`）。
- 消掉的一条：`bin/tasks/case-registration-req-20261125-004.test.mjs` 第 489 行 missingBinEntry。
- 剩余诊断清单：无。

