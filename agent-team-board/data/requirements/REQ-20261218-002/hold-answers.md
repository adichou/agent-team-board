# REQ-20261218-002 待人工决策答复

## q1

答复：修订夹具、保留意图。SC-05-02 第 1 期望「目录名与登记语言不一致须报错」保留，不按平台跳过，也不作废；改的只是夹具构造：不要先建 js 再建 JS，改为让栈目录顶层只有 JS（直接建 JS，或把已建好的 js 改名为 JS），登记表仍登记 js。这样磁盘上的真实目录名是 JS、精确的 js 不存在，在 macOS（大小写不敏感）和 Linux（大小写敏感）上都能判定。实现要求：加载器校验「登记语言与目录名一致」时，按文件系统返回的真实目录名做区分大小写的精确比对，不能用 existsSync / stat 这类在 macOS 上按大小写不敏感解析的存在性判断。断言意图与报错口径不变；第 2 期望（重复语言登记）照旧。修订依据与复现结论写入 test-cases.md 的用例影响说明，随开发上报。
补充说明：原夹具在 macOS 上塌缩，见 run-20261218-1196/sc05-02-case-insensitive-evidence.md；「顶层只建 JS」已在本机实测可区分。

## q2

答复：不做特批豁免，按「声明 exports + 按仓内惯例整理导出」处理，分两处。① 栈目录公开接口（getLanguages / getLanguage / LANGUAGES / loadStackSupport 及登记表文件）：在 package.json 的 exports 里为这些文件声明子路径（./stack-support/lang-router.mjs、./stack-support/load-stack-support.mjs、./stack-support/registry.mjs），让它们成为入口面文件；公开名保持无前缀不变，已确认规格 SPEC-01/05 与已确认用例里的调用名都不改，本单已确认的 .test.mjs 用例文件名也保持不变。原判断「声明 exports 会触发 no-missing-exports-tests 的用例命名要求」在本仓不成立：本仓生效的 lint 配置没有启用这条规则；已在本单工作区做过验证实验，声明后栈目录的 6 个 no-wrong-access-level / no-unused-exports 错误全部消失，没有出现任何用例命名类报错。REQ-20261218-004 的工作区已为 registry.mjs、load-stack-support.mjs、code-parser.mjs 声明了 exports，两单合回时 exports 取并集，不要互相覆盖。② scripts/lint/atb-local-plugin.mjs（本单新增的本地 lint 规则插件文件）：按仓内访问级别惯例整理导出——具名导出改为 i_ 前缀的内部协作命名，eslint.config.mjs 同步改引用；去掉没有被引用的默认导出。不扩大豁免、不加忽略项，整理后这 3 个错误应自然消失。
补充说明：声明 exports 的副作用已核实：仓内与已安装插件均无按包名深导入本包的用法（钩子按路径执行），现有调用方不受影响。

## q3

答复：与 REQ-20261218-004 的 q1 同口径，采用「临时行内豁免 + 插件侧登记单」。① 人工特批：只在本仓 scripts/lib/stack-support/load-stack-support.mjs 当前报 atb/no-business-imports-in-lib unresolvedTarget 的 2 行（加载登记表的 requireModule(registryFile) 与加载栈文件的 requireModule(stackFile)，现为第 48、93 行）各加一行 eslint-disable-next-line atb/no-business-imports-in-lib，行尾用「-- 人工批准：运行时目录装栈（REQ-20261218-002 待人工决策，2026-12-18），待 atb-eslint-plugin 补豁免口径并升级依赖后移除」注明依据。不扩大到其他行或其他文件，不改规则、eslint 配置和 ignores，不改已确认用例。理由：这两处加载目标都落在栈目录内，是栈合同文件而不是业务模块，不违背规则「lib 不得依赖业务模块」的意图。② 豁免后 npm run lint 须恢复 0 错 0 警，再按正常流程跑本单关联用例、report --run、run receipt --result reported，随批合回；test-report.md 如实写明这 2 行豁免的人工批准依据和移除条件。③ 插件侧条目与 REQ-20261218-004 共用同一条（no-business-imports-in-lib 缺少对「以运行时目录参数为解析基准的动态加载」的合规声明口径），不重复登记；由人工在插件仓库登记和推进，本仓开发子代理不改插件、不本地链接未发布版本。插件新版本发布到 npm、本仓按依赖升级流程升级后，另立条目移除行内豁免。
补充说明：同一个加载器文件的同两行；004 停放现场里的同名文件按 004 自己的答复处理，两单合回时豁免行内容应保持一致。
