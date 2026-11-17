# 测试用例 — REQ-20261103-002 cli-actions 守卫用例迁移 lite 黑盒：协议级断言替换 vm 结构化裁决

> 全部用例为真薄壳进程协议断言（stdin JSON → 退出码 0/2 + stderr），宿主 litenvi-node lite 门面；执行入口 `scripts/tests/action.test.mjs`（npm test），覆盖率聚合文件另附。结果列为本单实施后 `npm test` 实测（全绿）；guard-core 覆盖率套内自证 651/651 分支、76/76 函数。

## guard-protocol（进程协议烟测，5 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| P1 | p1BashRewriteExitTwo | 无锁 Bash 改源码：退出 2 + stderr 指引，stdout 静默 | ✓ |
| P2 | p2ReadonlyExitZero | 只读 cat：退出 0 无 stderr | ✓ |
| P3 | p3FileWriteExitTwo | Write 源码：退出 2（薄壳 realpath 解析插件根） | ✓ |
| P4 | p4CommitGateProtocol | 裸提交拦 / 条目文档 pathspec 放行 | ✓ |
| P5 | p5BrokenStdinAllows | 损坏 stdin 不崩、按空输入放行 | ✓ |

## guard-core（硬约束矩阵，22 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| G1 | g1FileEditSourceWithoutLockDenied | 无锁 Write/Edit 源码拦 | ✓ |
| G1b | g1bNewFileAncestralNormalization | 新建文件祖先回溯 + 豁免面（发布文档/看板数据/插件外） | ✓ |
| G2 | g2BashRewriteDeniedReadonlyAllowed | sed/tee/重定向/cp/mv/rm/chmod 拦，只读与执行放行 | ✓ |
| B1 | b1ReadonlySedAllowed | 只读 sed 形态放行 | ✓ |
| B2/B3 | b2b3SedWriteFormsDenied | sed 原地选项与 w/W/r/e 脚本拦 | ✓ |
| B4/B5 | b4b5RedirectionTargets | /dev/null 丢弃放行，插件内/缺失目标拦 | ✓ |
| C1/C3 | c1c3ReadExecuteWithOutsideTargetAllowed | 读/执行源码 + 写插件外放行 | ✓ |
| C2 | c2WriteTargetInsidePluginDenied | 写目标在插件内拦（含 cp -t/mv 移出） | ✓ |
| N1-N5 | n1n3n5InterpreterAndFindWritesDenied | 解释器内联/find 写动作触碰 status 与源码拦 | ✓ |
| N4 | n4InterpreterReadonlyAllowed | 无内联解释器与只读 find 放行 | ✓ |
| Q1/Q2 | q1q2QuoteSplitStatusDenied | atb st""atus 与 ac""cepted 拆词拦 | ✓ |
| Q3/Q4 | q3q4QuoteSplitCurlAndStatusFileDenied | curl 人工 API 与 status 路径拆词拦 | ✓ |
| Q5 | q5QuoteSplitFalsePositiveRegression | 拆词只读与字样提及不误拦 | ✓ |
| G3/G4 | g3g4ClaimLockFreshness | 有效锁放行；utimesSync 回拨 25h 后拦（替代 now 注入） | ✓ |
| G5 | g5RuntimeStatusDirectWriteDenied | status.json 直写 file/bash/find 拦，只读放行 | ✓ |
| G6 | g6HumanOnlyStateTransitionsDenied | atb status/new --accept 拦，claim/report 放行 | ✓ |
| G6b | g6bHumanOnlyHoldConfirmHttpDenied | hold/confirm 人工专属与 HTTP 写接口拦 | ✓ |
| S1-S3 | s1s3SymlinkAliasWritesDenied | 软链别名改源码 file/bash 拦 | ✓ |
| S4/S5 | s4s5HomeAliasAndNonPluginAlias | 别名写拦、别名只读与非插件写放行 | ✓ |
| NF4 | nf4LockedNewSourceFileAllowed | 有效锁新建源码文件放行 | ✓ |
| — | applyPatchTargetsJudged | apply_patch 头部目标路径判定 | ✓ |
| — | unknownModeAllows | 未知模式/空输入放行 | ✓ |

## guard-commit-gate（提交通道，9 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| P1-P4 | p1p4ItemUserDataCommitsAllowed | 条目目录用户数据 + pathspec + 主题含单号放行（含嵌套 bug/附件） | ✓ |
| P5-P9 | p5p9PathspecBaseAndMessageFormsAllowed | --/​-C/板根 cwd 相对/绝对路径/多段 -m/--message=/env 前缀放行 | ✓ |
| B1/B2 | b1b2BareAndStagedCommitsDenied | 裸提交与 -a/--all 拦 | ✓ |
| B3-B6 | b3b6ScopeEscapeDenied | pathspec 越出条目目录（源码/status/runtime/data 根/../逃逸）拦 | ✓ |
| B7-B9 | b7b9SubjectAndFormDenials | 无单号/--amend/--only/-F/-t/-C 等不可核验形态拦 | ✓ |
| B10/B11 | b10b11GlobAndRepoTargetDenied | glob/magic 前缀/--git-dir/--work-tree/GIT_* 拦 | ✓ |
| B12-B15 | b12b15CompositeAndReinterpretDenied | 拼接/再解释/xargs/find -exec/stdin 管道拦 | ✓ |
| N1-N5 | n1n5FalsePositiveElimination | 参数文本引用/非看板项目/只读子命令不误拦 | ✓ |
| E1 | e1DiscussionRoundGuardAllows | 讨论轮守卫裁决放行（真实落库属集成面） | ✓ |

## guard-branch（分支豁免矩阵，16 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| B01/B02 | b01b02ProtectedBranchesDenied | dev/main 无锁拒 | ✓ |
| B03 | b03DevWithLockAllowed | dev 有效锁 file/bash 放行 | ✓ |
| B04-B07 | b04b07FeatureBranchWritesAllowed | 特性分支无锁全形态放行（真实 lite-git 分支） | ✓ |
| B08 | b08DevSameFormsDenied | dev 同形态拒 | ✓ |
| B09 | b09BranchFromTargetWorkspaceNotCwd | 分支取自写目标工作区（cwd 侧真实仓库） | ✓ |
| B10 | b10WorktreeFeatureBranchExempt | 独立 worktree（git worktree add 原生 gitdir 指针）豁免 | ✓ |
| B11 | b11SymlinkResolvesToWorkspaceBranch | 软链解析到工作区分支（realpath 软链语义） | ✓ |
| B12 | b12DeepNewPathAncestorBranch | 新建多层目录经祖先定位分支 | ✓ |
| B13 | b13MultiTargetPerTargetJudgement | 多写目标逐一判定 | ✓ |
| B14 | b14FailClosedForms | 非 Git/detached（checkout sha）/HEAD 损坏/缺失 fail-closed | ✓ |
| B15 | b15ExactBranchNames | codex/dev-tool、main-refactor、develop 豁免 | ✓ |
| B16 | b16NoCrossInstanceBranchCache | 跨进程无分支缓存共享 | ✓ |
| B17 | b17StatusAndHumanStateNotRelaxed | status 直写与人工状态不随分支豁免放宽 | ✓ |
| B18 | b18CommitGateNotRelaxed | 提交门禁不随分支豁免放宽 | ✓ |
| B19 | b19DocExemptionsConsistentAcrossBranches | 文档豁免跨分支一致 | ✓ |
| B20 | b20ReadonlyAllowed | 只读访问不新增限制 | ✓ |

## guard-release-docs（发布文档豁免，9 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| W1 | w1RootDocWritesWithoutLock | 四类标准文档 + customDocs 放行；变体/LICENSE.md 拦 | ✓ |
| W2 | w2ReferencedImageWrites | 被引用图片放行，未引用/源码目录图片拦，docs/ 前缀豁免 | ✓ |
| C1 | c1ReleaseDocCommitsAllowed | 合规主题 + 豁免 pathspec 放行（五类前缀） | ✓ |
| C2 | c2ReleaseDocCommitDenials | 混源码/未引用图片/变体/无单号/非法前缀/裸提交拦 | ✓ |
| C3 | c3CustomDocsFactsFromVersionRecord | customDocs 以版本记录为事实源 | ✓ |
| C4 | c4CwdRelativePathspec | 插件根 cwd 相对 pathspec 放行 | ✓ |
| W3 | w3AliasAndRelativeWriteForms | 别名/相对改写发布文档放行，目录内同名 README 拦 | ✓ |
| C5 | c5SubjectValidationDetails | 描述空/超长/单号不在主题行拦 | ✓ |
| C6 | c6ImageOnlyCommitAndNonImageExt | 仅图片配套放行；非图片扩展名拦 | ✓ |

## guard-edges（边界清零 + DI 补齐，20 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| — | versionRecordEdges | 非 BLD 目录/损坏 version.json/文档为目录 | ✓ |
| — | imageRefParsingEdges | 引用解析异常形态集合（角括号/scheme/逃逸/非图片等） | ✓ |
| — | pluginRootSelfTargets | 目标即插件根不计命中；pathspec 为插件根拦 | ✓ |
| — | lockAndGitFileEdges | 非 .lock 不放行/真实锁对照/坏 gitdir fail-closed/插件根为合法 worktree 豁免 | ✓ |
| — | derivedCwdFallsBackToProcessCwd | payload 缺 cwd → liteProcess.cwd() 生产缺省分支 | ✓ |
| — | patchTargetEdges | patch 空目标/无块不误拦 | ✓ |
| — | shellTokenEdges | 转义/&>/>>/~ 展开/agent-team-board 文本形态 | ✓ |
| — | sedPerlFindOptionEdges | sed/perl/find 选项骨架各态 | ✓ |
| — | gitInvocationEdges | git 全局选项与 commit 参数骨架（-C 值取卷内板根） | ✓ |
| — | miscInputEdges | cmd/path 别名归一、无 tool_input | ✓ |
| — | frozenRealHookEmptyLedgerAllows | 冻结标记 + 真实 testing-hook 空账本放行 | ✓ |
| — | whitespaceRefFiltered | 纯空白 src 引用过滤 | ✓ |
| — | patchWhitespaceTargetSkipped | 纯空白 patch 目标 trim 跳过 | ✓ |
| — | sedShortFlagAndStopEdges | -ne/-nes/-ine/-ines 组合旗标各分支 | ✓ |
| — | findMissingPrintValue | -fprint 缺值放行 | ✓ |
| — | cpTargetDirectoryEdges | cp -t/--target-directory/perl -pi/python -- 各态 | ✓ |
| — | gitGlobalOptionSkeleton | git 选项跳过链/-- 终止/纯选项 | ✓ |
| — | commitArgSkeleton | --message/--allow-empty 参数骨架 | ✓ |
| EV1 | ev1KernelDependencyDefaults | 纯 DI 面：无参工厂/pluginRoot 缺省派生/stub fs 根终止/裸 cmd 右支（协议不可达，内核直调） | ✓ |
| EV2 | ev2KernelFrozenInjectionSeams | 纯 DI 面：注入函数缺失 throw、注入桩原因即拦截原因（内核直调） | ✓ |

## guard-coverage-selfverify（覆盖率套内自证，1 例）

| # | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| — | coverageSelfVerification | 顺序重放六决策文件后断言 guard-core 651/651 分支、76/76 函数（100%）+ 插桩 SHA 与磁盘源码一致 | ✓ |

## litenvi-node 侧新增测试（跨仓库同批，27 文件全绿）

| 文件 | 用例 | 口径 | 结果 |
| -- | ---- | ---- | ---- |
| tests/lite-fs.test.mjs | utimesSync | 文件回写/目录 no-op/ENOENT/TypeError | ✓ |
| tests/lite-fs.test.mjs | fd 0 暂存 | readFileSync(0)/readSync 快照、写侧 EBADF、重复暂存覆盖 | ✓ |
| tests/lite-fs.test.mjs | realpathSync | 软链解析/ELOOP/悬空 ENOENT | ✓ |
| tests/lite-cmd-node.test.mjs | stdin 同步读面 | 脚本 readFileSync(0) 收到 spawn input；无输入为空 | ✓ |
| tests/lite-cmd-node.test.mjs | stdin 跨运行隔离 | dispose 释放暂存，二次运行不残留 | ✓ |


## guard-core Blackbox 入口迁移（2026-11-04）

- 入口：`node --test scripts/tests/blackbox/agent/guard-core-req-20261103-002.test.mjs`。
- 上述 guard-core 表中 22 个函数按原顺序对应 SC-GUARD-01～22，无跳过、无 todo；命令矩阵与退出码/错误提示断言保留。原源码写锁、状态保护、解释器、引号拆词、软链与空输入等场景全部在统一 Blackbox 中可单独定位。
- 原生用例：22 个场景体直接写在测试文件的 `test(...)` 中，覆盖率自证直接导入该文件并等待 after 生命周期完成信号；原 cli-actions 文件及中转文件删除，无共享用例数组和注册转接层。
- 定向验证：Blackbox 22/22；`node scripts/tests/action.test.mjs` 通过，guard-core 分支 651/651、函数 76/76，源码 SHA-256 一致性断言通过。
- 全量验证：原生 node:test 写法修正后 `npm test` exit=0，两个聚合入口均通过；Blackbox 754 例，749 通过、0 失败、0 取消、3 跳过、2 TODO，耗时 523.80 秒。本次 22 个守卫场景全部通过，无跳过、无 TODO。
