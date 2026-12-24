# 设计 — BUG-20261224-003 合回前验证暂换 package.json 时只保留依赖段，改动 scripts 段或 "//" 写法登记键的条目，其登记用例在验证期间读到 dev 旧内容而必败，条目无法合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261223-003。该单修「暂换抹掉本单新增依赖声明」时引入合成口径 `f_stagedManifestContentOf`（dev 版整体 + 工作区依赖段），只给依赖段开了例外、其余字段仍按 dev 版——设计时只核对了它自己要修的依赖场景（SC-01 只改依赖与 scripts.lint），没有核对「本单改动 scripts 段其他键 / "//" 登记键」的场景，由此引入本 Bug。首例受影响条目为 BUG-20261222-008（改 scripts.test 被拦）与 BUG-20261224-002（改 "//" 登记键被拦），两条现象记录见本 README 问题现象。更早的上游是 REQ-20261220-004 SPEC-06（收口守卫以目标分支版本为准）——SPEC-06 的守卫语义只覆盖 lint 脚本声明，整文件暂换与「dev 版整体」合成都是它的实现方式，不是它的要求。

## 根因分析

调用链（2026-12-24 在本单工作区逐环核实，行号为工作区当前 dev 基线）：

1. 条目改动集含 package.json（改 scripts 段或 "//" 登记键都必然改清单）→ `f_reportedChangeSet` 把它算进改动集，`f_guardConfigPathOf`（worktree.mjs:1153）把根目录 package.json 判为守卫配置（SPEC-06：它承载 lint 脚本声明）。
2. 合回前验证（同步体 worktree.mjs:2038、异步体 :2350，两体同构）调 `f_stageGuardConfigsForVerify(rec.path, targetTip, changedPaths)`（:1209）：目标分支上有该文件时 `git checkout <targetTip> -- package.json` 后，调 `f_stagedManifestContentOf(devShow.stdout, snap.content)`（:1180）合成暂换版覆写磁盘——合成规则是 `{ ...dev }` 再用工作区版覆盖四个依赖段（dependencies / devDependencies / optionalDependencies / peerDependencies），**其余字段全部保留 dev 版**。
3. 收口 lint 以 `npm run lint` 在条目工作区执行（worktree-verification.mjs:255，lintStep 推导在暂换前、只决定「是否跑」；npm 实际读暂换版清单的 scripts.lint 决定「跑什么」——lintest-info.mjs `i_lint` 对任何非空 lint 脚本声明都返回规范形态 `npm run lint`）。
4. 随后登记用例按 `i_closeoutCases` 收集、经 jsRunner（`node --test --test-name-pattern`）在同一工作区执行（worktree-verification.mjs:265-268）——BUG-20261222-008 的「测试脚本同时匹配两种文件名形态」与 BUG-20261224-002 的「清单登记与真实依赖字段保持一致」这类配置守护用例读磁盘上的 package.json，读到的是暂换版：scripts.test / "//" 登记键是 dev 旧内容 → 断言失败、退出码非 0 → `i_closeoutFailure` 判失败 → 合回挂起（worktree.mjs:2050-2055），重试走同一暂换路径，逐字复现。
5. 验证结束 `guardStage.restore()`（finally）按快照还原 → 工作区复查一切正常，现象只在自动验证那一刻出现。

关键区分（为什么说暂换范围超出了 SPEC-06）：SPEC-06 要防的是「工作区把守卫改松、收口检查却按工作区版执行」。package.json 里真正被收口检查消费的守卫声明只有两个键——`scripts.lint`（收口 lint 的实际执行体）与 `scripts.pretest`（npm 生命周期把「测试先过 lint」钉进全量测试）。scripts.test、test:coverage、其他 scripts 项、顶层 "//" 登记键和一切非 scripts 字段，没有任何收口检查按它们执行——把它们一并暂换成 dev 版没有守卫价值，只有「抹掉本单事实、让读清单的登记用例必败」的副作用。BUG-20261223-003 已经为依赖段承认了这一点（「依赖声明是环境事实不是守卫松紧」），本单把同样的逻辑补到它漏掉的字段上。

其他使用点核查：`f_stagedManifestContentOf` 仅被 `f_stageGuardConfigsForVerify` 一处调用（同步 / 异步两体共用该函数）；`f_targetHasLintScript` / lintStep 推导在暂换前按清单文件读取、只判「dev 有没有 lint」，不读暂换态；合回后依赖安装 `f_dependenciesChanged` 按 Git 树比对；受保护路径拦截、state-guard 钩子均不读暂换态——均不受影响。BUG-20261223-003 的既有用例（closeout-guard-packagejson-bug-20261223-003.test.mjs SC-01）断言「依赖段保留 + scripts.lint 按 dev 版」，两个断言在新口径下都成立，不受影响。

## 方案

**修法：合成方向反转——「工作区版整体 + dev 版 lint 守卫脚本声明」（README 修法节所列方向，分析阶段定案）**：`f_stagedManifestContentOf` 的合成基座从 dev 版改为工作区版，只把守卫键按 dev 版覆盖回去：

- 暂换版 = `{ ...workspace }`（工作区版整体——依赖四段随基座自然保留，BUG-20261223-003 的「段级覆盖、段不存在即删除」口径自动满足，无需再特判依赖段）；
- 守卫键集合 = `['lint', 'pretest']`（scripts 段内）：dev 版 `scripts` 对象里声明了该键 → 用 dev 版值覆盖（工作区改松或删除不生效——SPEC-06 守卫语义）；dev 未声明该键 → 保留工作区声明（工作区自加的守卫照跑，只会更严，与 lintStep 推导「dev 未声明沿工作区」的既有口径一致）；
- 其余字段（test、test:coverage、scripts 段其他项、顶层 "//" 登记键、所有非 scripts 字段）= 工作区版；
- 任一版清单 JSON 解析失败（损坏或不是对象）→ 返回 null → 退回整文件暂换兜底（守卫优先），不变；
- 目标分支上没有 package.json（本单新增整个清单）→ 维持「dev 版语义 = 文件不存在」的暂移口径，不变；
- ESLint 配置文件的暂换、快照还原机制（restore 写回 + reset）均不变；ESLint 配置的场景由 BUG-20261224-001 另行处理。

实现落点：只改 `f_stagedManifestContentOf` 函数体及其注释（worktree.mjs，单点修改），同步 / 异步两体共用自动生效；`f_stageGuardConfigsForVerify` 的调用形态（checkout 后覆写、快照先入还原清单）不变，暂换版仍是「checkout 对齐索引与磁盘后覆写磁盘」的合成 JSON，还原口径不变。

要点与取舍：

- **为什么反转基座而不是「在 dev 基座上多保留几个段」**：本单的问题本质是「暂换范围 ⊃ 守卫范围」。按 dev 基座逐字段枚举「该保留工作区的字段」（依赖四段、test、test:coverage、"//"、……）是一张永远追不完的白名单——清单字段随项目演化（files、bin、engines……），任何新字段都会重演本 Bug；反转成工作区基座后白名单只剩守卫键两个、且守卫键是收口逻辑实际消费的封闭集合（lint 与 pretest），新字段默认按工作区事实核对，与「登记用例按工作区事实核对」的验证语义一致。
- **守卫键为什么是 lint 与 pretest 两个**：收口时系统实际消费的清单声明只有这两个——`i_closeoutLintStepOf` 只判 lint 键存在与否、实际执行固定 `npm run lint`（npm 读暂换版 scripts.lint）；合回后全量测试轮次经 `npm test` 的 pretest 生命周期先跑 lint。`test`、`test:coverage` 与 `lint:*` 变体不被任何收口检查直接消费（test 键只用于 jsRunner 推导「是否带 TS 加载器」，工作区改它不构成放水），不列入守卫键。
- **已知取舍（记录为接受）**：合法「收紧」lint / pretest 的条目（如给 lint 加旗标），其读这两个键的登记用例在验证期间仍会读到 dev 版声明而失败——这与整文件暂换时代的现状一致（今日全部字段如此），本单不新增该面也不修它；这类条目按既有合回失败口径走人工确认。反向风险（合成口径把守卫放松）不存在：守卫键恒取 dev 声明。
- **「改松守卫落进 dev」的既有事实不变**：暂换只作用于验证期间，落库内容始终是工作区事实——工作区把 scripts.lint 改松且无违规、登记用例也不读它时，今天（整文件暂换挡不住）与修后（合成口径同样挡不住）都合回成功；SPEC-06 的范围是「收口检查按 dev 版执行」，不含「落库前拦截守卫改动」（那是受保护路径清单 arch/protected-paths.json 的人工确认机制，本仓未配置，属既有口径）。本单不改变这一事实，也不新增断言把它固化。
- **排除候选「登记用例读 dev 基线」**：让配置守护用例感知「验证期间读到的清单可能是暂换版」再按 dev 基线核对——把系统实现细节泄漏进每一条配置用例的断言里，且「验证期读 dev、合回后读工作区」的双基线让用例语义不可判定（同一断言两个正确答案），排除。
- **排除候选「暂换期间不跑读清单的登记用例」**：跳过用例等于验证缺口（配置守护恰恰要在合回前核对），与「登记用例必跑」的收口合同冲突，排除。

**开源选型（REQ-20260909-015）**：本单为自研收口逻辑的行为修正，不引入新依赖，不涉及开源库引入；无 licenses.md。

## 风险与边界

- 暂换版是合成 JSON（重新序列化），与工作区版原文格式可能有差异——暂换版只存在于验证期间、验证后按快照还原，不进任何提交，无格式残留风险。
- 合成路径只在「dev 有 package.json 且本单改动集含它」时激活；普通条目（改动集无清单）不进合成分支，行为与现状完全一致。
- 工作区 scripts 段不是对象（损坏形态）时按「无 scripts」参与合成：守卫键仍按 dev 版写入，其余 scripts 项为空——守卫优先，与解析失败退回整文件暂换的兜底方向一致。
- 既有用例回归面：BUG-20261223-003 SC-01 的两个断言（依赖段保留、scripts.lint 按 dev 版）在新口径下均成立；REQ-20261220-004 SC-05（ESLint 配置场景）不走 package.json 合成分支；工作区改清单的其余既有用例（BUG-20261217-023 走 state-guard 钩子、BUG-20261212-012 仅软链接）不经合回前验证——均零影响，详见 test-cases.md 用例影响。BUG-20261224-001（ESLint 配置暂换）尚未合回，其 EXPECT-04 描述的「package.json 按 dev 版整体 + 工作区依赖段合成」以本单修后口径为准（它夹具里的工作区不改 scripts 非守卫键，两口径下行为一致，无冲突）。
- dev 上 11 条存量 lint 违规（由 BUG-20261222-008 承接修复）与本单无关：本单登记用例只保证自身真实跑红，不修存量违规。

## 实施记录（开发轮 2026-12-24，run-20261224-1400）

按方案实施完毕：`f_stagedManifestContentOf`（scripts/lib/worktree.mjs）合成基座反转为工作区版，仅 dev 版 scripts.lint / scripts.pretest（声明了才覆盖）按 dev 写回；工作区 scripts 段损坏时按「无 scripts」参与合成、守卫键仍按 dev 写入；解析失败返回 null 的整文件暂换兜底与调用方不变，仅同步两处调用方注释。改动面与本节方案一致，未动其他函数。

验证结果：本单改动文件与登记用例文件 lint 0 错误 0 警告；SC-1、SC-2 修后转绿（暂换版按工作区核对、自动合回成功、依赖段为工作区事实）；回归 25 个相关既有文件 167 例全绿（含 REQ-20261220-004 SPEC-06 的 protected-paths-closeout 与 BUG-20261223-003 的 closeout-guard-packagejson，其「依赖段保留 + scripts.lint 按 dev 版」断言在新口径下成立）、dev-loop-fulltest 5 文件 18 例全绿，无既有用例因本单改动变红；4 个 worktree-guard / worktree-main-guard 文件 23 例失败为工作区布局下依赖根解析缺 espree 的环境问题（git stash 后基线同败，与本单无关）。

SC-3 未转绿，经逐环核实为夹具自相矛盾（非实现问题）：SC-3 工作区只改 scripts.lint 与 scripts.test，不改 test:coverage，而它复用 SC-1 的登记用例与核对谓词要求两键同时含新形态匹配——暂换版 coverage 取工作区事实（dev 旧形态）后谓词必败、合回必挂，任何符合本方案的实现都无法让它转绿；分析轮「实现后 3 例转绿」的预期在现夹具下不可达。按执行规范交回分析（run receipt returned），完整证据落盘 runtime/dispatch/runs/run-20261224-1400/（sc3-fixture-analysis.md、regression-summary.txt、post-fix-cases.log）。修订方向供分析轮参考：SC-3 的 applyManifest 同时改 test:coverage，或为它单设只断言 scripts.test 的用例与谓词；两路下修后实现的全部断言均成立。

### 分析轮夹具修订（2026-12-24，run-20261224-125317-91ac）

SC-3 夹具按上述第一路修订：工作区改为 lint 改松 + test / test:coverage 两键各加匹配，登记用例、核对谓词与方法名不变（取舍理由：EXPECT-03 的世界是「BUG-20261222-008 同款条目额外改松 lint」，真实条目的登记用例按其实际改过的键核对，SC-3 复用该用例形态时工作区必须两键同改才自洽；「直接断言 f_stagedManifestContentOf 输出」不可行——f_ 为文件私有，测试只走公开与 t_ 接口；「单设只断言 scripts.test 的谓词」会让夹具分裂出第三种用例形态，不取）。基线复核：临时检出合并基线 2c4011cf2 的 worktree.mjs（旧口径）运行三例 0 pass / 3 fail（SC-3 红灯落点与失败原因逐字核对），跑后从停放提交 07f2fa38f 还原；停放现场三例 3 pass / 0 fail，近邻回归（closeout-guard-packagejson-bug-20261223-003、protected-paths-closeout-req-20261220-004）8 例全绿，登记用例文件 lint 0 错误 0 警告。实现未再改动，维持停放现场原样。
