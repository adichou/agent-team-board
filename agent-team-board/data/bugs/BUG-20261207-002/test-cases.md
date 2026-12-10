## 用例统计

分析轮登记 6 条红灯用例（SC-01～SC-06），全部落在本条目专属文件 scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs，经 hooks/hooks.json 声明的真实入口驱动守卫完整判定（按 matcher 取 process 型 handler 的模式参数 `bash`，spawn `node scripts/state-guard.mjs bash` 并从 stdin 喂宿主协议输入），不 Mock、不替换守卫的任何判定逻辑。分组：EXPECT-01 对应 SC-01～SC-05（5 条），EXPECT-02 对应 SC-06（1 条）。EXPECT-03、EXPECT-04 是「既有保护不得回退」的护栏预期——这两条行为当前实现已满足（今天就是绿的），按「分析阶段只登记本单新行为的红灯用例、护栏用例不登记」的口径不配 code-ref-js 引用，由同文件 3 条护栏用例守护（见「护栏」说明）。登记轮实测（工作区执行）：SC-01～SC-06 全部红灯——每例先验证前置基线（真实写入被拦、提示列在途条目）通过，再断言只读命令放行时失败，实际退出码 2、提示「主仓源码不可写……」，红灯原因正是本单缺陷；护栏 3 条全绿。修复落地后 SC-01～SC-06 应转绿，护栏必须保持绿。

用例影响：无既有用例受影响。核查范围：scripts/tests/ 下守卫相关既有用例（worktree-main-guard-req-20261129-003、worktree-guard-req-20261125-005、worktree-guard-cd-relative-bug-20261126-006、guard-fixture-closure 家族、hooks/codex 配置用例）——逐类核对后确认没有用例依赖「`2>&1` 算写意图」或「只读 `node -e` 被拦」的现行误判（grep 全测试目录，`node -e` 仅出现在 mock-agent 超时行为用例里，与守卫判定无关）；本单修复只减少误拦，既有保护行为由本文件护栏保持，故全部为新增用例、无修订。

装配与前置（每例相同）：真盘临时世界（mkdtemp，文件卷 mock 排除世界/仓库/litenvi 根），项目根即插件根兼会话目录（主仓）；守卫从仓库 hooks.json 声明入口原样复制进世界并带上全部传递相对依赖，node_modules 以符号链接指向仓库实际依赖；按产品落盘形态播种一个「带独立工作区的在途条目」（runtime/workspaces/<编号>.json 状态 active + runtime/.locks/<编号>.lock 认领锁新鲜）、受保护源码样本 scripts/web/app.js 与样例测试文件 scripts/tests/lib/sample.test.mjs。每例先跑前置基线：`echo stray > scripts/web/app.js` 必须以退出码 2 被拦且提示列在途条目——证明「有带独立工作区的在途条目」这一前提在位，再执行本例命令。

未覆盖范围（如实说明）：`>&2`（不带前置数字的写法）与 `&>`（bash 同时重定向 stdout/stderr）两个记号族变体未单列用例——前者与 `2>&1` 同族（修复按「操作符后随 `&数字`」判定即一并覆盖），后者按 shell 语义是写文件，其落文件目标口径由护栏的 `>`/`>>` 用例覆盖；`node -e` 之外的解释器（python -c、ruby -e 等）只读内联未单列，登记现象只涉及 node，若实现按「内联代码文本无写调用名」判定则天然同覆盖。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 输入与预期 | 修订动作 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 主仓会话下带 2>&1 的相对路径测试命令放行 | scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs · testFdRedirectRelativeTestRunAllowed | EXPECT-01 | `node --test scripts/tests/lib/sample.test.mjs 2>&1 \| tail -20`；预期退出码 0 放行（登记轮红灯：退出码 2、提示主仓源码不可写） | 新增——登记现象的直接回归形态 | `node --test scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` |
| SC-02 cd 进工作区后带 2>&1 的测试命令放行 | 同上文件 · testFdRedirectCdWorktreeTestRunAllowed | EXPECT-01 | `cd <工作区> && node --test scripts/tests/lib/sample.test.mjs 2>&1 \| tail -20`；预期退出码 0（登记轮红灯同上） | 新增——登记现象第 1 条命令 | 同上 |
| SC-03 npm --prefix 在工作区跑测试带 2>&1 放行 | 同上文件 · testFdRedirectNpmPrefixTestRunAllowed | EXPECT-01 | `npm --prefix <工作区> test -- scripts/tests/lib/sample.test.mjs 2>&1 \| tail -30`；预期退出码 0（登记轮红灯同上） | 新增——登记现象第 3 条命令 | 同上 |
| SC-04 绝对路径列运行目录带 2>&1 放行 | 同上文件 · testFdRedirectAbsoluteRuntimeLsAllowed | EXPECT-01 | `ls <主仓根>/agent-team-board/runtime/workspaces 2>&1 \| head -5`；预期退出码 0（登记轮红灯同上） | 新增——登记现象的 ls 形态 | 同上 |
| SC-05 2>&1 与 1>&2 并存的测试命令放行 | 同上文件 · testFdRedirectDualFdVariantAllowed | EXPECT-01 | `node --test scripts/tests/lib/sample.test.mjs 2>&1 1>&2 \| head -20`；预期退出码 0（登记轮红灯同上） | 新增——文件描述符互重定向边界 | 同上 |
| SC-06 只读内联脚本带源码路径放行 | 同上文件 · testReadOnlyInlineEvalAllowed | EXPECT-02 | `node -e 'console.log(require("fs").readFileSync("scripts/package.json","utf8").length)'`；预期退出码 0（登记轮红灯同上） | 新增——登记现象的 node -e 形态 | 同上 |

- 护栏（不登记，同文件三条，当前全绿、修复后必须保持）：①重定向到真实文件仍拦（`>` / `>>` / `>` 到日志文件 / `2>` 到源码下日志文件均退出码 2 且提示「主仓源码不可写」，`2>` 到 /tmp 放行）——testGuardrailRealFileRedirectStillBlocked，守护 EXPECT-01 边界与 EXPECT-03；②sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦——testGuardrailClassicWriteCommandsStillBlocked，守护 EXPECT-03；③内联代码含 writeFileSync / rmSync 仍保守拦——testGuardrailWriteInlineEvalStillBlocked，守护 EXPECT-04。
- lint 命令：`npx eslint scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs`（登记轮实测 0 错 0 警）。

## 具体用例

### EXPECT-01 重定向到文件描述符不计为写文件意图

`2>&1`、`1>&2`、`>&2` 这类「重定向到文件描述符」的写法（操作符后面是 `&` 加数字，不是文件路径）不写入任何文件，守卫不得把它们当作写文件的记号。验收：会话目录在主仓、存在带独立工作区的在途条目时，只读命令（跑测试、npm 脚本、列目录，含 `cd` 进工作区与 `1>&2` 变体）全部放行。边界：`2> <文件路径>`、`> <文件路径>` 仍是真实写文件，不适用本条（由护栏①守护）。

#### 正常流程

##### SC-01 主仓会话下带 2>&1 的相对路径测试命令放行

对应预期行为：EXPECT-01。前置：在途工作区条目在位（基线断言真实写入被拦）。操作：宿主按 Bash 工具执行 `node --test scripts/tests/lib/sample.test.mjs 2>&1 | tail -20`，会话目录在主仓。明确预期：守卫退出码 0 放行。登记轮实际：退出码 2，提示「主仓源码不可写」——红灯即缺陷本身。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testFdRedirectRelativeTestRunAllowed"}
```

##### SC-02 cd 进工作区后带 2>&1 的测试命令放行

对应预期行为：EXPECT-01。前置同 SC-01。操作：执行 `cd <在途条目工作区> && node --test scripts/tests/lib/sample.test.mjs 2>&1 | tail -20`（登记现象第 1 条命令：命令已经 `cd` 进工作区执行）。明确预期：退出码 0 放行。登记轮实际：退出码 2，按主仓保守分支拦截——红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testFdRedirectCdWorktreeTestRunAllowed"}
```

##### SC-03 npm --prefix 在工作区跑测试带 2>&1 放行

对应预期行为：EXPECT-01。前置同 SC-01。操作：执行 `npm --prefix <在途条目工作区> test -- scripts/tests/lib/sample.test.mjs 2>&1 | tail -30`（登记现象第 3 条命令）。明确预期：退出码 0 放行。登记轮实际：退出码 2——红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testFdRedirectNpmPrefixTestRunAllowed"}
```

##### SC-04 绝对路径列运行目录带 2>&1 放行

对应预期行为：EXPECT-01。前置同 SC-01。操作：执行 `ls <主仓根>/agent-team-board/runtime/workspaces 2>&1 | head -5`（登记现象的 ls 形态：绝对路径含主仓根）。明确预期：退出码 0 放行。登记轮实际：退出码 2——红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testFdRedirectAbsoluteRuntimeLsAllowed"}
```

##### SC-05 2>&1 与 1>&2 并存的测试命令放行

对应预期行为：EXPECT-01。前置同 SC-01。操作：执行 `node --test scripts/tests/lib/sample.test.mjs 2>&1 1>&2 | head -20`——两个重定向都落在文件描述符之间。明确预期：退出码 0 放行。登记轮实际：退出码 2——红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testFdRedirectDualFdVariantAllowed"}
```

### EXPECT-02 只读内联代码不因出现源码路径被拦

`node -e`（含 `--eval`/`-p` 及同类解释器内联执行）的内联代码只做读取（如只有 `readFileSync`、哈希计算、`console.log`），且同一段命令里没有其他写动作时，守卫不得仅因命令文本里出现仓库源码路径就拦截。边界：内联代码含写文件调用且目标无法静态确定时仍保守拦截（由护栏③守护）。

#### 正常流程

##### SC-06 只读内联脚本带源码路径放行

对应预期行为：EXPECT-02。前置同 SC-01。操作：执行 `node -e 'console.log(require("fs").readFileSync("scripts/package.json","utf8").length)'`（登记现象的 node -e 形态：只有 readFileSync 与输出，无写调用）。明确预期：退出码 0 放行。登记轮实际：退出码 2，提示「主仓源码不可写」——红灯。

```code-ref-js
{"path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs", "method": "testReadOnlyInlineEvalAllowed"}
```

### EXPECT-03 真实写入主仓受保护源码照旧拦截（保护强度不降低）

真正往主仓受保护源码落盘的命令，在「有带独立工作区的在途条目」时照旧拦截，拦截提示保持现有口径（列出在途条目与工作区路径）。至少覆盖：`>` / `>>` 重定向到源码文件（含 `2> <源码文件>`）、`sed -i`、`tee`、`cp`、`mv`、`rm`、`perl -pi`。本条是既有保护行为的保持性预期，当前实现已满足，登记轮即绿——按「护栏用例不登记」口径不配 code-ref-js 引用，由护栏①②守护（testGuardrailRealFileRedirectStillBlocked、testGuardrailClassicWriteCommandsStillBlocked）；若修复后护栏转红，说明保护被削弱，必须回退修复方案。

豁免专用用例：本条为既有保护行为的保持性预期，登记轮即绿、无「本单新行为」可红灯；由同文件护栏①②守护并随修复全程保持。

### EXPECT-04 内联代码含写文件调用且目标无法静态确定时仍拦截

内联代码里出现写文件类调用（如 `writeFileSync`、`appendFileSync`、`rmSync`、`unlinkSync`、`renameSync`、`copyFileSync`、`mkdirSync`）且写目标无法从命令行静态确定时，仍然保守拦截——宁可多拦，不可漏拦。本条约束修复的边界（只放行能确认只读的内联代码），当前实现已满足，登记轮即绿——按「护栏用例不登记」口径不配 code-ref-js 引用，由护栏③守护（testGuardrailWriteInlineEvalStillBlocked）；修复若把内联代码一刀切放行，护栏③转红即暴露漏拦。

豁免专用用例：本条为既有保护行为的保持性预期，登记轮即绿、无「本单新行为」可红灯；由同文件护栏③守护并随修复全程保持。
