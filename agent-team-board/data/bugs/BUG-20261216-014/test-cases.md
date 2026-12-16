# BUG-20261216-014 用例文档

## 用例统计

- **登记红灯用例：0 条。** 本单是测试装配自修复：报告的红灯（SC-1 门禁用例报 Cannot find module）是模块加载失败，属装配问题，按分析规范不能登记为有效断言红灯；修订本身是删除一条失去守护对象的门禁用例，完成后本单没有尚未实现的新行为，不存在可红灯的用例。因此本轮以 `--no-red-tests` 声明交人工核对，按该口径本文档不保留 code-ref-js 引用，各预期行为的验证方式以命令与断言说明给出。
- **受影响既有用例（修订清单）**：

  | 用例编号与名称 | 实际文件/方法 | 对应行为变化 | 受影响点 | 修订动作及原因 |
  | --- | --- | --- | --- | --- |
  | SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒 | `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` → `test_SC_1_审核失败提示用例改用页面假时钟门禁` | 原守护对象「审查弹窗逐文件通过审核失败提示」（`build-review-approve-busy-bug-20261207-008.test.mjs`）已随 REQ-20261215-004 按规格删除，页面行为同步移除 | 目标路径不存在导致整文件加载失败（全量测试红灯） | **删除**：门禁随旧机制一并淘汰（README EXPECT-01/03）；新发布流程无真实等待行为，无新守护对象可改指向（design.md 根因分析） |
  | SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒 | 同文件 → `test_SC_2_批量提交徽标用例改用页面假时钟门禁` | 无行为变化 | 不受影响 | **保留，断言逐字不动**：目标文件 `batch-commit-retire.test.mjs` 仍存活且保持 pageClock 假时钟改造（README EXPECT-02/04） |

- **调用链反查（按被删入口检索全部调用痕迹）**：全仓检索 `build-review-approve-busy` 命中——运行代码仅门禁文件本身（文件头注释 2 处、URL 路径引用 1 处，均随本次删除清理）；`/api/build/docs/review` 在 scripts/web/ 与 scripts/tests/ 已无调用方；其余命中均为条目历史文档（BUG-20261207-008、REQ-20261211-003 用例文档），按 REQ-20261215-004 先例不回改，去向见 design.md「风险与边界」。
- **涉及文件与方法（修订后）**：`scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 仅剩 `test_SC_2_批量提交徽标用例改用页面假时钟门禁` 一条门禁用例；helper `f_runTestFile`、`f_subtestDurations` 仍由 SC-2 使用，原样保留。
- **历史引用承接**：REQ-20261211-003 test-cases.md 中指向 SC-1 门禁方法的 4 个引用块自本单起失效（该方法删除），属历史留痕不回改；本节即承接说明。

## 具体用例

按 README 预期行为分组；每项给出豁免理由与可执行的验证命令。

### EXPECT-01 门禁只守护仍存活的目标用例文件

豁免专用用例：本预期的达成方式就是删除失效门禁用例（已随本单完成），删除后不存在可断言的新行为，无可登记的红灯用例；有效性由下列命令核验。

验证：`node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 退出码 0，TAP 顶层仅 SC-2 一条用例（SC-1 不再出现）；`grep -n "build-review-approve-busy" scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 命中仅为文件头淘汰说明注释，加载目标的 `new URL` 仅剩 SC-2 一处。

### EXPECT-02 存活目标的守护不弱化

豁免专用用例：SC-2 断言逐字保留、目标文件保持假时钟，两者均为已存在且通过的行为，无未实现部分可红灯。

验证：`node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 中 SC-2 通过——内层 `batch-commit-retire.test.mjs` 整文件退出码 0、目标用例 SC-BATCH-COMMIT-03 TAP 顶层恰一次且 ok、duration_ms < 1500 毫秒；`git diff` 确认 SC-2 断言文本与修订前一致。

### EXPECT-03 不恢复已按规格删除的旧用例

豁免专用用例：这是范围约束（不新增、不恢复），不是可实现行为，无可执行断言。

验证：`ls scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` 报不存在；全仓检索确认无新增对该文件或旧审查弹窗挂点（`data-pf-review`、`data-review-approve`）的引用。

### EXPECT-04 门禁失败判定保留（异常流程）

豁免专用用例：失败判定（退出码断言、45 秒看门狗 SIGKILL 分支、ERR_ASSERTION 报红）由 SC-2 既有断言承载且逐字未动，属沿袭不属新增；异常分支的人工触发方式见 REQ-20261211-003 SC-5 口径，本单不重复造失败注入用例。

验证：SC-2 断言文本（`assert.equal(closed.code, 0, …)` 含 45 秒看门狗说明、TAP 顶层恰一次、duration_ms 阈值）与修订前逐字一致。

### 界面展示

不涉及界面改动：本单只调整测试文件的目标指向，不创建 ui-demo.html。
