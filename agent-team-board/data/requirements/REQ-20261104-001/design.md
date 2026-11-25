# 设计 — REQ-20261104-001 插件分发排除开发测试目录

## 结论与实现建议

当前 pack 会把开发测试目录带进分发产物。应让拷贝与自校验使用同一份“相对插件根路径”的排除判断，只增加 `scripts/tests`，生产 scripts、完整 skills 与其他同名 tests 目录继续保留。本轮只做分析、测试和交接，未修改生产实现。

代码核查：`scripts/lib/plugin-pack.mjs` 的根名称清单只能判第一层名称，任意层级判断目前只排 `.git` 和日志。递归拷贝与 `f_verifyPack` 都没有判定二层路径 `scripts/tests`，因此实际 CLI 能成功打包，但产物仍含开发测试。这解释了两个回归断言红灯，不是测试装配失败。

开发可在递归时携带插件根相对路径，并对路径做精确匹配；不要改成排除所有名字为 tests 的目录。stdout 的 excludedNames 也要保留 `scripts/tests` 路径，避免同名歧义。同步 pack 的帮助说明，并检查自校验沿用同一判定，防止拷贝与验包规则分叉。

## 范围与选型

标题“等目录”没有确认的其他成员均保留为 README 的待确认建议，不作为当前验收。没有扩大到 IDE 配置、锁文件或工作区元数据，也不恢复任何已退役产品入口。

沿用已有 Node/lite-fs 的目录遍历与 CLI，不引入新库。理由：只增加一条精确路径策略，已有依赖已能完成拷贝和验证，引入另一套打包库的成本大于这项调整；未复制第三方代码。

项目 `package.json` 已声明 `litenvi-node: file:../litenvi-node`，本机可实际解析执行，不需要重复安装或修改锁文件。测试经 lite-child_process 真实运行 atb CLI，以 lite-fs 内存树和 lite-process cwd 控制环境，finally 撤销；真实源码场景只读源码，输出保持在内存卷。

## 用例交接与实测

已先在 test-cases.md 记录影响，再增强 SC-01 的逐文件内容校验与源文件保持断言。SC-03 原有 `scripts/tests` 禁入断言保留；3 个既有绿灯护栏不登记为新增行为。登记仅包含两项未实现行为的具名回调及 code-ref-js 真引用。

初始 `npm run lint` 退出 0，完整日志 `/tmp/refine-req20261104-lint-initial.log`。首次实际执行 `node --test scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs scripts/tests/bin/commands/plugin-pack.test.mjs`：共5例，3通过、2失败、取消/跳过/待办均0，日志 `/tmp/refine-req20261104-tests.log`。失败均为 ERR_ASSERTION：内存产物集合多出 scripts/tests 下4个文件，真实插件产物也仍含 scripts/tests。后续修订保持原预期，不用改断言来迁就业务实现。

末次重跑同一关联命令退出 1：5例中3通过、2个 ERR_ASSERTION 红灯，取消/跳过/待办均0，日志 `/tmp/refine-req20261104-tests-final.log`；末次 `npm run lint` 退出0、无警告，日志 `/tmp/refine-req20261104-lint-final.log`。增强断言未改变失败性质。本阶段不生成 test-report.md，不 report，不手工提交，不宣称开发完成。

## 验证边界

产品网页没有变化；条目内 ui-demo.html 仅用可交互文件树和终端输出来演示 CLI 产物、成功/空/加载/失败状态，不增加产品网页入口。正常产物、已有排除、同名目录、目录缺失和非法输出路径均经 CLI 验证；自校验内部报错分支没有独立注入入口，明确未覆盖，不使用业务函数替身补造覆盖。同步本地 pack 未定义取消、异步超时、并发新契约，不为本需求增加虚构场景。

## 开发实施记录（2026-11-25）

**改了什么。** `scripts/lib/plugin-pack.mjs` 新增一份按「插件根相对路径」精确匹配的排除清单，目前只有 `scripts/tests` 一条。拷贝（`f_copyTreeFiltered`）和产物自校验（`f_verifyPack`）改为递归时携带插件根相对路径，并共用同一个判断函数 `f_isExcludedRel`，两处口径不会再分叉。第一段名称的排除（`agent-team-board`、`AGENTS.md`、`node_modules` 等）和任意层级的 `.git`、日志文件，行为都没有变。`scripts/atb.mjs` 里 pack 的帮助说明和命令总览同步写上了新排除项。

**用户能看到的变化。** `atb pack` 的产物不再包含 `scripts/tests`。成功输出的「排除：」清单多一项 `scripts/tests`，以路径形式呈现，和别处的同名目录区分。`atb pack --help` 和 `atb --help` 的说明里也能看到它。插件根下没有 `scripts/tests` 时，打包照常成功，清单里也没有这一项。

**验证。**

- 关联用例共 6 例，全部通过。分析登记的 2 例（SC-01、SC-03）实现前是业务红灯，实现后转绿；3 个既有护栏保持绿；开发阶段补了 1 个护栏（帮助文案列出 `scripts/tests`），并做了反向验证：把帮助文案里的新排除项拿掉，该例变红。
- `npm run lint` 退出码 0。
- 回归：其他会用到 pack 的既有测试文件全部通过（`plugin-pack-bug-20261019-001` 3 例、`skill-desc` 4 例、`refine-verification-req-20261124-002` 31 例）。
- 真实打包：对本仓库执行 `node scripts/atb.mjs pack <临时目录>`，退出码 0，产物 174 个文件。产物里 `scripts/` 下只有 `api-extract.mjs`、`atb.mjs`、`lib`、`server.mjs`、`state-guard.mjs`、`web`，仓库 `scripts/tests` 下的 137 个文件没有进包。

**没有做的。** README「待确认建议」里的其他开发期内容（`.idea/`、`.vscode/`、`eslint.config.mjs`、`package-lock.json` 等）仍然进包，等人工拍板。自校验失败分支（拷贝结束后混入违禁路径）没有独立用例：正常打包没有注入入口，它与拷贝共用同一个判断函数。按 litenvi 策略只跑了关联用例，没有跑全量，没有测覆盖率。

**测试文件入库说明。** 本单的两个测试文件是分析阶段在旧流程下写出的，当时没有任何环节提交它们。`plugin-pack.test.mjs` 在认领前就是未提交状态，本轮没有再改动，开发收口看不到它，需要人工在终端按本单单号提交一次。`plugin-pack-req-20261104-001.test.mjs` 本轮补过用例，会随开发收口的 test 组入库。
