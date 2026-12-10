# 方案 — REQ-20261021-002

复用 Node 内置 spec 报告器展示实时用例与失败详情。自定义 reporter.mjs 包装完整事件流，只记录无 file 字段的 test:summary（最终聚合摘要），不把逐文件摘要或套件当作额外用例。

通过子进程独立 fd 3 把最终摘要 JSON 返回父进程，标准输出继续继承终端，避免缓冲整套日志或从控制台正则猜测结果。父进程在退出监听器输出英文统计：该监听器后注册于现有网络审计，因此统计出现在最后一行。耗时取官方 duration_ms，格式为两位小数的秒数。

缺摘要或通道损坏时 readSummary 返回 null；父进程保留 spawn 错误断言，并拒绝把缺摘要的零退出子进程视为成功。异常时显示 unavailable，不伪造零用例/全通过结果。无用例目录也返回非零并显示 unavailable。

统计与报告直接使用 Node 标准库，没有新增第三方依赖或复制开源库源码。测试使用真实 Node 子进程；通过临时目录原样复制完整入口和报告器验证聚合行为，不替换业务源码或内部函数。

先添加回归测试，首次执行因 reporter.mjs 尚未实现而报 ERR_MODULE_NOT_FOUND；之后实现报告器，实跑合同用例。Node 22.12.0 与 Node 24.22.0 均验证；完整业务执行使用 Node 24 + Chrome。

修改位于 codex/tdd-mock，按 AGENTS.md 特性分支例外实施；条目保持 submitted，不手工提交实现或推送。

## 批量核验记录（2026-10-22，run-20261022-435）

实现与回归测试已在工作区（后经 REQ-20261021-007 将 `subcutaneous.test.mjs`/`subcutaneous/` 重命名为 `scripts/tests/blackbox.test.mjs`/`scripts/tests/blackbox/`，统计前缀相应为 `Blackbox summary:`；回归测试 `scripts/tests/subcutaneous-summary-req-20261021-002.test.mjs` 引用重命名后路径）。本次按看板流程认领（zcode-batch-110-5）核验：

- 合同用例 SC-SUMMARY-01/02/03 以项目约定通道（run-all.mjs 直接 spawn，即 `node <file>`）运行 3/3 通过，Node 22.12.0。
- 真实业务复验 `ATB_BROWSER_CHANNEL=chrome npm exec --package=node@24 -- node --experimental-vm-modules scripts/tests/blackbox.test.mjs`：85 例全部通过后被入口固定 150s 超时截断（已登记 BUG-20261021-003，planned 待后续处理，不在本条目范围），末行正确输出 `Blackbox summary: unavailable (execution did not produce a complete summary)` 且退出码非零——真实场景覆盖「缺完整摘要返回非零并显示 unavailable」验收标准。Node 22 聚合轮次 3 个业务文件偶发失败，单文件复跑全部通过（8/8、10/10、8/8），与统计功能无关。
- 统计功能完整业务验证（total=95 passed=93 failed=2、统计最后一行、覆盖率 100%）沿用先前实施归档（见 test-report.md），两项失败对应当时的 BUG-20261021-001/002，现均已修复待人工确认。
