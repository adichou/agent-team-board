# 设计 — BUG-20261022-002

## 引入来源

独立缺陷,源自 REQ-20261007-001 交付的探针合同与运行时基线的错配:探针预加载器(scripts/testing-probes.cjs)刻意硬依赖 Node 24 的 `module.registerHooks` 并选择「旧 Node 诚实报错」(licenses.md:「不把旧 Node 的缺能力显示为成功」),但其两个合同测试(testing-probes / testing-probe-integrity)未随该决策做版本适配——在默认 Node 22 的运行时(本机与面板服务)确定性失败。batch-110 会话的全量均以命令级 node@24 执行(REQ-20261021-009 execution.json 原命令),掩盖了错配;2026-10-22 面板服务(v22)首次执行「提交后内容验证」,失败集即且仅为此两文件,阻断 BUG-20261022-001 确认闭环。

## 修复方案

两个合同文件增加运行时能力探测(`typeof nodeModule.registerHooks === 'function'`,与探针本体的判定同款):

- 低版本(无 registerHooks):**响亮跳过**——stderr 输出「需要 Node 24(module.registerHooks),当前 vX——按能力缺失跳过(非通过)」;node:test 形式经 `{ skip: 原因 }` 计入 skipped(套件摘要可见),脚本形式(integrity)不打印 ✓、退出 0 但留 ⚠ 痕。不伪装成功、不静默——与 REQ-20261007-001「不显示为成功」的原则一致:skipped ≠ passed,套件摘要中可区分。
- Node 24:行为零变化,全量执行(实测 2/2、1/1 通过)。

不采用 `engines: >=24` 硬门禁:面板服务与机器基线为 v22,硬门禁会让核验以另一种方式恒红,且与其余 400+ 文件的 v22 兼容现实冲突。本修复使同一套件在两个运行时都产生**诚实**的结果:v22 = 全绿 + 2 skipped(留痕),v24 = 全绿全执行。

## 验证

- v22 直跑(run-all/核验形态):两文件 exit 0,跳过留痕 3 处 + 1 处;
- v22 `--test` 形态:pass 0 fail 0 skipped 2(计数可见);
- v24 直跑:COV-08P/COV-09P 2/2 ✔、integrity ✓(行为零变化);
- v22 全量 npm test(核验同款条件):见 test-report。
