# 测试用例 — BUG-20261211-008 t_mock 冻结时钟下 i_openBoard 页面用例合入 REQ-20261211-001 后超时卡死

## 用例统计

共 2 个可执行用例（SC-01～SC-02，红灯用例，文件 `scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs`）+ 1 项豁免（EXPECT-03 回归边界，护栏性质，不登记用例），没有占位用例。

**当前红绿（首次分析，2026-12-11，修复未实现）**：2 例全红，失败全部是 `ERR_ASSERTION` 断言红灯（不是运行器超时、取消、挂起或装配错误）：SC-01/SC-02 红在「20 秒守护内开板未完成」——i_openBoard 挂在 serve 冷启动首轮 `f_sleepMs(200)` 上不返回，正是本缺陷本身。挂死兜底由文件内 `f_openBoardGuarded` 的 20 秒竞赛守护承担（竞赛成员的真实定时器是 lint 明确放行的超时竞赛形态），判负一律由断言完成，红灯是行为红灯不是装配问题。

**测试入口**：文件归 UI 分区。`i_openBoard` 运行清单 `bin.atb` 指向的 `scripts/atb.mjs serve`，浏览器进入首页 `http://127.0.0.1:{port}/`。helper 链：`i_openBoard`、`i_boardData`、`i_item`（lite-board.mjs）→ 文件内私有 `f_openBoardGuarded`（守护装配）。环境边界只冻结 lite-timer 时钟（`t_mock` 先于开板、`t.after` 逐例 `t_unmock`，与 cron 系页面用例同序，不向业务模块注入遮蔽绑定）；页面侧不装 page.clock（本单不涉及页面时间语义）；不 Mock 自研业务步骤。

| 预期行为 | 用例 | 文件 / 方法 | 首轮红绿（2026-12-11，修复未实现） |
| --- | --- | --- | --- |
| EXPECT-01 冻结时钟下首次开板完成且页面就绪 | SC-01 | serve-boot-frozen-clock-bug-20261211-008.test.mjs / testFrozenClockFirstOpenCompletes | 红（20 秒守护内开板未完成，ERR_ASSERTION） |
| EXPECT-02 冻结时钟下重复开板不回归 | SC-02 | 同文件 / testFrozenClockReopenCompletes | 红（同因：首例开板挂死，守护断言判负，ERR_ASSERTION） |
| EXPECT-03 既有语义不变（回归边界） | 豁免专用用例：护栏边界不属本单新行为——未冻结路径由既有全部 UI 用例守护，cron 注入与推进语义由 cron 系既有用例守护，serve 虚拟驱动语义由 serve 三用例守护 | — | — |

本轮执行命令（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-008`）：

1. `node --test scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs` → 2 例：0 通过 / 2 失败，失败全部 `ERR_ASSERTION`（`testCodeFailure`，非 `testTimeoutFailure`），单例约 20 秒（守护先到后断言判负），整文件约 40 秒。
2. `npx eslint scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs --max-warnings 0` → 0 错误 0 警告。
3. `npm run lint` → 退出码 0（0 错误 0 警告）。
4. 既有挂死复现（未改任何既有用例，仅证实缺陷）：`node --test --test-timeout=25000 scripts/tests/ui/tasks/cron-tick-idle-req-20261208-006.test.mjs` → 首例被运行器 25 秒超时（`ERR_TEST_FAILURE: test timed out after 25000ms`），整文件 0 通过。该文件在修复前保持挂死属预期，不在本轮红灯登记内（挂死不是有效红灯形态），修复后由开发复跑转绿。

### 用例影响（既有用例）

核查范围：全测试目录检索 `lite-timer`（39 个文件，其中 ui/tasks 下 28 个）与 `i_openBoard` 的装配顺序，逐一区分「冻结先于首例开板」（挂死）与「先开板后冻结 / 不冻结 / bin 分区自行驱动」（不受影响）。受影响用例的共因是同一个缺陷，**本单不修改任何既有用例**，修订动作是「随本单修复复跑转绿」：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| cron 系页面用例（冻结先于首例开板的文件，含 cron-run-trigger、cron-run-now、cron-tick-idle 等，约 20+ 个文件的既有用例） | `scripts/tests/ui/tasks/cron-*.test.mjs` | 无——它们断言的定时发布行为不因本单变化 | 无输入/断言变化；只是装配在 serve 冷启动首轮等待上挂死，整文件连坐超时 | **保留不改**：缺陷修复落在 lite-board.mjs 装配层，用例本身正确；修复后由开发全文件复跑转绿（REQ-20261202-002 口径：挂死非有效红灯，不得为凑红灯改这些用例） | 抽样复现：cron-tick-idle 25 秒运行器超时（见本轮执行命令 4） |
| REQ-20261210-013 的 SC-3/4/8/9/10（定时发布的到点触发等五例） | 该单工作区 `scripts/tests/ui/tasks/`（REQ-20261210-013 交付文件） | 无——与上同 | 与上同：装配挂死连坐，非用例本身问题 | **保留不改，本单不代修**：该单已按人工决议 blocked 停放（hold q2），等本单合回 dev 后由该单同步 dev 补跑，补跑不过不得收口 | 不适用（属 REQ-20261210-013 收口义务） |
| serve 三用例（serve-beta-mode / serve-command-module-mode / serve-probe-recovery） | `scripts/tests/bin/tasks/serve-*.test.mjs` | 无 | 无——它们不冻结时钟开板，自带 i_driveServeTicks 驱动 | **保留不改**：EXPECT-03 的不回退边界；修复若触碰 serve-clock.mjs 须复跑这三例（见 design.md 方案） | 未执行（不受影响，无修改） |

## 具体用例

### EXPECT-01 冻结 lite-timer 时钟下开板应完成且页面就绪

对应 README「期望行为 · EXPECT-01」原文：

> - **前置环境**：测试已把 lite-timer 时钟冻结（`t_mock`），随后经 i_openBoard 开板（首例含 serve 冷启动装配）。
> - **操作**：i_openBoard 正常装配链：spawn `atb serve` → 等子进程退出 → 卷复位与播种 → 页面 goto → 首屏轮询落定。
> - **预期结果**：装配在守护时限内完成；serve 的两处等待（启动轮询 25×200ms、探活复探 10×250ms）要么不受冻结影响、要么由装配侧按「排空待处理事件 → 推进虚拟时钟 → 再排空」驱动到完成；`#reqView` 可见，`#pollState` 标题离开「连接中…」。验收条件：开板全程不得挂死——若仍挂死，用例必须以断言失败收场（不得拖到运行器超时）。

#### 正常流程

##### SC-01 冻结时钟下首次开板完成且页面就绪

对应 EXPECT-01。前置数据：lite-timer 时钟冻结（`t_mock({ now: 2026-12-11T08:00Z })`，先于开板）；种子一个待接受需求 REQ-20261001-001。入口：`i_openBoard` 完整装配（spawn `atb serve` 冷启动 → 卷复位播种 → 页面 goto → 首屏轮询），全程由 20 秒竞赛守护兜底。

预期与观测：开板在守护时限内完成并返回 fixture（现状红：serve 冷启动首轮等待挂死，守护先到，断言「应在 20 秒守护内完成开板」判负）；`#reqView` 可见；`#pollState` 标题离开「连接中…」（用例本体直接断言实际 title）。

```code-ref-js
{"path":"scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs","method":"testFrozenClockFirstOpenCompletes"}
```

### EXPECT-02 冻结时钟下重复开板不回归

对应 README「期望行为 · EXPECT-02」原文：

> 同进程第二次 i_openBoard（服务装配复用、共享浏览器复用、逐例卷复位与重新 goto）同样在守护时限内完成且页面就绪。修复不得只治首例、让后续开板退化。

#### 正常流程

##### SC-02 冻结时钟下重复开板仍完成且页面就绪

对应 EXPECT-02。前置数据：同 SC-01 的冻结时钟；同一用例内先开板一次（种子 REQ-20261001-001），再第二次开板（换种子 REQ-20261001-002）。入口：两次 i_openBoard（第二次走装配复用、共享浏览器复用、逐例卷复位与重新 goto），各自 20 秒守护兜底。

预期与观测：两次开板都在各自守护时限内完成且返回带页面的 fixture；第二次开板后 `#reqView` 可见（现状红：首例开板即挂死，同因连坐，由守护断言判负）。

```code-ref-js
{"path":"scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs","method":"testFrozenClockReopenCompletes"}
```

### EXPECT-03 既有语义不变（回归边界）

豁免专用用例：回归边界属护栏性质，不是本单新行为——未冻结路径由既有全部 UI 用例守护（不冻结时钟的开板占绝大多数），cron-tasks.mjs 的注入与显式推进语义由 cron 系既有用例守护，serve 的虚拟时钟驱动语义由 serve 三用例（serve-beta-mode-req-20261206-002 等）守护。修复实现若触碰这些面，随收口复跑对应既有用例即可，不新登记红灯用例。

## 未覆盖范围

- 探活复探（f_confirmProbe）与端口释放等待（f_waitPortFree）两个次要挂点无专项用例：常规页面开板走不到这两条路径（仅「健康慢恢复」与「版本过旧自动重启」分支触发），开发按同一驱动机制覆盖；修复后实测仍有挂点再补红灯例。
- 修复后的绿色验证与受影响 cron 用例的批量复跑：属开发收口验证，不在分析红灯登记内；挂死的既有用例（cron 系、REQ-20261210-013 五例）不能作为本单红灯登记（挂死不是有效红灯形态）。
- 页面侧 page.clock 语义：本单不涉及页面时间（pageClock 选项与 i_runPollCycle 等统一入口未改动），由 REQ-20261208-006 / REQ-20261211-003 的既有用例守护。
