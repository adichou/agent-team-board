# BUG-20261216-013 全量测试偶发红灯：SC-08 登录等待中取消后即时断言「登录 npm」按钮数为 0，重跑第 1 轮转通过

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T06:07:55.907Z

## 现象

【现象】全量测试（日志 agent-team-board/runtime/dispatch/fulltest-2026-12-16T05-59-17-544Z.log 日志行 5935，被测提交 d6604d5）SC-08 登录等待中取消回到失败终态且可再次登录（scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs:416）失败于 435 行：取消后「登录 npm」按钮计数期望 1 实际 0（EXPECT-03 异常—用户取消）；同用例前两条断言（运行回到 failed 终态、版本保持已发布）已通过。该轮失败用例重跑第 1 轮即转通过（loop.json fulltestRun.rerun.passedOnRerun 留痕）。【复现】偶发，未稳定复现：该用例自 BUG-20261215-009 合回起共经历 4 轮全量（12-16 00:34 / 02:55 / 03:22 / 05:59），前 3 轮 ok、本轮首轮失败后重跑即绿——时序偶发，非确定性回归。【原因】未定位（偶发时序竞态，方向如下）：点「取消」后前端先置 loginOpen=false 并渲染、再 POST login-cancel 终止登录进程、随后 ensureReleaseData(true)+refresh()+render() 重渲染（scripts/web/actions/build.mjs doNpmLoginCancel）；失败区「登录 npm」主按钮只在 loginOpen 为假时渲染（scripts/web/build.js:1702），用例在取消后立即读按钮计数（f_waitFailure 只等失败告警可见、431-433 行直读文件系统，435 行即时 count 无等待）——若 refresh 取回的服务端发布数据在取消处理完成前仍带 loginOpen=true，重渲染会短暂隐藏按钮，计数读为 0。合回三单（BUG-20261216-002/003/004）产品改动仅 scripts/atb.mjs、scripts/lib/batch.mjs、scripts/lib/core-base.mjs 与两个无关测试文件，不涉发布 UI 与登录链路，与本例无关联。确定的脆弱点是用例 435 行无等待的即时断言；产品是否存在「取消后按钮被刷新短暂遮蔽」的真实用户可见竞态，需开发复核后决定是否按产品缺陷另行处理。【期望】取消回到失败终态后「登录 npm」入口稳定重新可用；用例对该入口的断言改为等待渲染完成（自动等待/显式 waitFor）而非即时计数。修复评估：先用例侧加等待即可转绿（改动仅该测试文件数行）；若复核确认产品侧取消时序有真实竞态（如刷新把 loginOpen 短暂置回）则需产品修复，属人工决定事项。参考先例：BUG-20261214-001（同类偶发 UI 用例按加等待修复）。登记前已 atb list --type bug 查重，无既有 Bug 覆盖本例；按 REQ-20261215-001 口径本轮仍有 17 例保留失败、转通过不自动建单，故人工登记。

## 复现步骤

1.

## 期望行为
