# REQ-20261218-004 待人工决策答复

## q1

答复：两个都不选，改按「临时行内豁免 + 插件侧登记单」处理。① 人工特批：只在本仓 scripts/lib/stack-support/load-stack-support.mjs 当前报 atb/no-business-imports-in-lib unresolvedTarget 的 2 行（加载登记表的 require(path.join(dir, 登记表文件)) 与加载栈文件的 require(path.join(fileDir, `<文件名>.mjs`))，现为第 21、46 行）各加一行 eslint-disable-next-line atb/no-business-imports-in-lib，行尾用「-- 人工批准：运行时目录装栈（REQ-20261218-004 待人工决策，2026-12-18），待 atb-eslint-plugin 补豁免口径并升级依赖后移除」注明依据。不扩大到其他行或其他文件，不改规则、eslint 配置和 ignores，不改已确认用例。理由：这两处加载目标都落在栈目录内，是栈合同文件而不是业务模块，不违背规则「lib 不得依赖业务模块」的意图。② 豁免后 npm run lint 须恢复 0 错 0 警，再按正常流程跑本单关联用例、report --run、run receipt --result reported，随批合回；test-report.md 如实写明这 2 行豁免的人工批准依据和移除条件，供验收复核。③ 同时需要在 atb-eslint-plugin 仓库登记一条条目：no-business-imports-in-lib 对「以运行时目录参数为解析基准的动态加载」目前没有可声明、可静态核对的合规口径（已安装的 1.2.0 只有 libDir 一个可配项），请插件提供按文件声明动态加载入口并限定目标目录之类的豁免方式。该条目由人工在插件仓库登记和推进；本仓开发子代理不改插件、不本地链接未发布版本。插件新版本发布到 npm、本仓按依赖升级流程升级后，另立条目移除上述行内豁免。
补充说明：依据见 run-20261218-1197/hold-details.md 与 test-cases.md 留档；仓内先例 scripts/server.mjs:4495。不选「随单上报」：npm test 的 pretest 就是 lint，带错合回会让全量测试卡在 lint 阶段。REQ-20261218-002 的 q3 是同一加载器的同类报错，宜保持一致，以该条目答复为准。
