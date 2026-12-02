# 用例 — BUG-20261202-020 定时任务变异测试跑绿：SC-SITE-11 模块导航结构与 CI 无残留

## 用例统计

- **总用例数：2**，均为本轮新增的可执行黑盒用例，当前**全部红灯**（红灯由 BUG-20261202-020 的缺陷行为造成——变异阶段把未变更用例判 stable-green；修复后应转绿）。
- 按预期行为分组：
  - EXPECT-01 用例级选取：SC-CASELEVEL-01（1 条）
  - EXPECT-02 提单落在被核验用例上：SC-CASELEVEL-02（1 条）
- 涉及测试文件与方法：scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs · `testUnchangedCaseNeverStableGreen` / `testGreenBugNamesChangedCaseOnly`
- 执行命令：`node --test scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs`（本单轮实测：2 条均 ERR_ASSERTION 红灯；`npx eslint <该文件> --max-warnings 0` 通过，0 错误 0 警告）
- **用例影响**：无既有用例需要修订。逐条核对了 REQ-20261127-001 的既有变异用例 SC-MUT-01~06（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs）：其夹具被核验文件均为窗口内**新增**（`?? ` 未跟踪 → 窗口内提交入库），新文件里的用例就是「新增用例」，用例级口径下仍是核验对象；SC-MUT-03 的「稳定跑绿提单并复用」预期在新口径下不变。因此既有用例全部保留、不动。
- **未覆盖范围**：EXPECT-03（引入来源按规格记录所属条目）暂无红灯用例。原因：归因查找键该用「用例标题」还是「测试回调名」属于登记口径决策（当前实现拿标题查回调名索引，必然落空），须待开发方案定夺登记口径后才能写出不被实现形态绑架的验收断言；该口径确定后由开发/回归补齐归属用例。本单红灯聚焦误报本体（EXPECT-01/02）。

## 具体用例

### EXPECT-01 用例级选取：断言未变的存量用例不得进入变异核验

#### 正常流程（当前缺陷使其以异常形态暴露）

##### SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单

- 对应预期行为：EXPECT-01（复刻本单事故形态：窗口内提交只删除同文件的另一条用例）
- 前置数据：内存 Git——昨日 0 点前基线提交含 SC-NAV-01、SC-NAV-02 两条用例的测试文件；窗口内一笔提交仅删除 SC-NAV-02（SC-NAV-01 断言逐字节保留，对应 2b524e25 删 SC-SITE-12 留 SC-SITE-11）
- 真实入口操作：HTTP `POST /api/cron-tasks` 创建定时任务（timezone Asia/Shanghai）→ 虚拟时钟推进 24h+61s 触发生产运行链路（npm test 打桩回绿）→ 变异阶段整文件检出基线复验（node --test 打桩如实回 SC-NAV-01 ok）
- 明确预期：变异账本 results 中不存在 status=stable-green 且 cases 含 SC-NAV-01 的条目；`agent-team-board/data/bugs/` 下未新增任何 BUG- 目录
- 独立观测：运行终态后重读 runtime/cron/runs.json 的 mutation.results 与 data/bugs 目录清单
- 当前实际（红灯）：stable-green cases 含 SC-NAV-01（ERR_ASSERTION：true !== false）

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs","method":"testUnchangedCaseNeverStableGreen"}
```

### EXPECT-02 跑绿提单只落在被核验的用例上

#### 正常流程

##### SC-CASELEVEL-02 跑绿提单只落在断言变更用例上

- 对应预期行为：EXPECT-02（新增用例与未变更用例并存时，cases[0] 恰好是未变更用例的最坏顺序）
- 前置数据：基线只有 SC-NAV-01 的测试文件；窗口内一笔提交新增 SC-NAV-02；node --test 打桩按文件顺序回两条 ok（SC-NAV-01 在前，复刻整文件运行的真实 TAP 顺序）
- 真实入口操作：同 SC-CASELEVEL-01 的生产链路（HTTP 创建定时任务 → 时钟推进触发 → 变异阶段基线复验）
- 明确预期：stable-green 的 cases 不含 SC-NAV-01；恰好登记一个 Bug；该 Bug README 首行标题含 SC-NAV-02 且不含 SC-NAV-01
- 独立观测：运行终态后重读 runs.json 的 mutation.results、listDir(data/bugs) 与新 Bug README 首行
- 当前实际（红灯）：stable-green cases 含 SC-NAV-01（ERR_ASSERTION：true !== false）

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-caselevel-bug-20261202-020.test.mjs","method":"testGreenBugNamesChangedCaseOnly"}
```
