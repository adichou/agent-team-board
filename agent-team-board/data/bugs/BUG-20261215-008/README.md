# BUG-20261215-008 合并拒绝本地依赖的用例偶发失败：等待条件在合并开始前即成立

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T23:13:27.872Z

## 问题现象

全量测试里，`scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` 的用例
「dependencies 引入 file: 依赖时合并被拒」偶发失败，重跑即通过。最近一次：2026-12-15 合回
BUG-20261215-005 后的全量测试首轮失败 1 条就是它，重跑 1 轮后转通过（日志
agent-team-board/runtime/dispatch/fulltest-2026-12-14T23-06-04-817Z.log）。断言信息为
「引入本地依赖的合并应被拒绝（版本 failed）：'draft' !== 'failed'」——期望读到合并被拒后的
failed，实际读到的是合并开始前的 draft。同文件紧随其后的四条同类用例（其他依赖分组引入本地
依赖被拒）都通过，说明合并拒绝功能本身正常。

原因（读用例代码得出，登记时未单独复现；本轮已用确定性手段复现，见复现步骤 2）：用例点击
合并后，由辅助函数 `f_runMerge` 等待合并结束，等待条件写的是「版本状态不等于 merging」
（`expect.poll(...).not.toBe('merging')`）。版本记录一开始就是 draft，本来就不等于 merging；
这个检查如果抢在服务端把状态改成 merging 之前执行，条件立即成立，用例直接往下读，读到的
仍是 draft。属于竞态：负载高时容易撞上，单独重跑时服务端先改了状态，用例就能等到 failed。
该写法不符合测试规范里「先基线、后变化」的要求（应等到终态 merged / failed）。

## 复现步骤

1. 准备环境与数据：在项目根执行
   `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`
   （依赖已随 `npm ci` 安装；用例自带内存 Git 与内存卷夹具，无需额外准备）。
2. 执行操作（二选一）：
   - 偶发复现（原始形态）：多跑几次该文件，或与全量测试同时运行以抬高负载。偶发看到
     「dependencies 引入 file: 依赖时合并被拒」失败，actual 为 'draft'；此方式不保证每次
     撞上，不能作为稳定验收。
   - 确定性复现（本单红灯用例 SC-01 的方法）：只跑新用例
     `node --test --test-name-pattern="合并请求在途时等待到终态后才读取" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`。
     该用例在传输层用 litenvi 的 wait 闸门挂起合并请求（POST /api/build/version/merge，
     请求未达服务端 handler，版本状态保持 draft），点击确认合并 400 毫秒后才放行——远超
     等待轮询间隔，竞态窗口必被跨越。
3. 记录出现问题的位置及结果：红灯用例稳定失败于用例本体第一条断言，错误为
   「合并请求在途时等待不得提前放行（应等到 failed 终态，而非读到合并开始前的 draft）：
   'draft' !== 'failed'」，与生产偶发失败的断言信息一致——证明 `f_runMerge` 在服务端尚未
   开始处理时就提前放行了。

## 预期行为

### EXPECT-01 等待跨越在途窗口，读到合并终态后才读取

`f_runMerge` 的等待以合并终态（merged 或 failed）为条件：服务端尚未开始处理（状态仍为
draft）时不提前放行，直到状态落到终态才返回并读取版本记录。对在途请求、慢负载等时序扰动，
读取结果稳定是终态而不是中间态。

- 验收条件：SC-01（`testMergeWaitHoldsUntilTerminalWhileRequestInFlight`）通过——闸门挂起
  合并请求期间等待不放行，放行后等到 failed，断言
  `observed.saved.status === 'failed'` 成立且拒绝原因含分组（dependencies）。
- 不变式：该用例与使用同一辅助函数的其他 15 条用例断言内容全部保持原样，重复运行（含负载
  高时）结果稳定，重跑不影响结论。

### EXPECT-02 修订不掩盖问题

修复只改 `f_runMerge` 的等待条件写法（与本仓合并等待用例的主流写法
`toMatch(/^(merged|failed)$/)` 一致），不通过以下手段制造通过：放宽或删除既有断言、增加
业务重试、延长超时、删减既有用例覆盖。

- 验收条件：diff 范围仅限等待条件（及其必要注释）；既有 15 条用例的输入与断言逐字不变；
  修复后全文件用例全绿且重复运行稳定。豁免专用用例（约束修复手段，核验靠代码评审），见
  test-cases.md 的 EXPECT-02。
