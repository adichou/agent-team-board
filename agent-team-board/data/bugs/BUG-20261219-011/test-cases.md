# BUG-20261219-011 用例清单（指南引用与 SC-12 断言同步至现名 i_manifestTestTargets）

本单不新增业务功能，交付物是把指南正文与 SC-12 抽核清单一行同步到 REQ-20261218-011 改名后的现名 `i_manifestTestTargets`。执行环境：条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-011`（分支 `atb/BUG-20261219-011`）。

## 用例统计

- **总数**：登记红灯用例 2 条（SC-1 新增守护用例 + SC-2 既有基线用例引用）；不新增占位用例，不改任何已确认用例的断言。
- **按预期行为分布**：期望行为一（指南现名同步）→ SC-1；期望行为二（基线恢复绿灯）→ SC-2。
- **涉及文件与方法**：
  - `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` → `testGuideUsesRenamedManifestTestTargets`（SC-1，本轮新增）
  - `scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` → `testStackSupportReferencesRealSource`（SC-2，REQ-20261216-002 既有用例；开发交回分析后由分析轮修订其抽核清单一行，见文末修订记录）
- **用例影响说明（对既有用例的反查）**：改名 `i_manifestTestTargets` 的影响面经全仓检索（`grep -rn "manifestTestTargets" skills/ scripts/`）核实为三处：源码定义与调用点（已随 REQ-20261218-011 同步，不属本单）、指南第 164 行、SC-12 抽核清单。该测试文件其余既有用例不涉及该符号、不受影响（实测 11 过 2 败，两败即 SC-12 旧名断言与本轮新增 SC-13）；全仓无其他测试文件引用该符号，无需修订其他用例。

### 执行记录（2026-12-20 分析轮实测，工作区分支）

| 场景 | 命令（工作区内执行） | 结果 |
| --- | --- | --- |
| 全文件基线 | `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` | 13 例中 11 过 2 败：SC-12（旧名断言 `f_manifestTestTargets` 在源码中不存在）与本轮新增 SC-13（指南未引用现名），均为本单现象的有效红灯 |
| SC-13 单跑 | `node --test --test-name-pattern "SC-13" <同文件>` | `not ok`，报错「指南应引用改名后的 i_manifestTestTargets」——红灯来自指南未同步的事实断言，非装配问题 |
| lint | `npx eslint scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs --max-warnings 0` | 0 错误 0 警告，退出码 0 |

## 具体用例（按规格分组）

### SC-1 指南现名同步：skills/references/stack-support.md 引用的清单解析函数为改名后的现名 `i_manifestTestTargets`，全文不再出现旧名 `f_manifestTestTargets`；该现名在 scripts/lib/stack-support/swift/lintest-info.mjs 中真实定义。

> 规格原文照抄自 README「规格」节。

##### SC-1 指南引用清单解析函数为改名后的现名

- 对应规格：SC-1；前置：工作区装配（模拟 npm pack 生成真实分发包，`f_pack` 装配）；输入：包内指南正文与包内源码。
- 操作：读取包内 skills/references/stack-support.md 正文与 scripts/lib/stack-support/swift/lintest-info.mjs 源码。
- 明确预期：正文包含 `i_manifestTestTargets`、不包含 `f_manifestTestTargets`；源码按词边界匹配到 `i_manifestTestTargets` 定义。
- 当前结果：红灯（指南第 164 行仍为旧名）；开发轮同步指南后应转绿。
- 实际位置：`scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` → `testGuideUsesRenamedManifestTestTargets`

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testGuideUsesRenamedManifestTestTargets"}
```

### SC-2 基线恢复绿灯：SC-12「指南引用的源码路径与函数名真实存在」抽核清单中 lintest-info.mjs 一项同步为现名 `i_manifestTestTargets`，SC-12 通过，stack-support-doc 测试文件全量用例通过，全量测试基线不再因本单现象判负。

> 规格原文照抄自 README「规格」节。

##### SC-2 SC-12 抽核清单同步现名并通过

- 对应规格：SC-2；前置：同 SC-1 的包装配；输入：包内指南与源码、SC-12 抽核清单。
- 操作：执行 SC-12 既有用例，对抽核清单逐项断言「指南引用该符号 + 源码定义该符号」。
- 明确预期：lintest-info.mjs 一项按现名 `i_manifestTestTargets` 断言通过，SC-12 整体通过；同文件其余用例不受影响。
- 当前结果：红灯（SC-12 报「lintest-info.mjs 应定义 f_manifestTestTargets」）；开发轮同步抽核清单一行后应转绿。
- 实际位置：`scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` → `testStackSupportReferencesRealSource`（REQ-20261216-002 既有已确认用例；开发第 1 次交回后，由分析轮修订其抽核清单 lintest-info.mjs 一行为现名 `i_manifestTestTargets`，修订理由：旧名断言在源码中已不存在，属用例本身有误，开发轮按用例保护不能改）

```code-ref-js
{"path":"scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs","method":"testStackSupportReferencesRealSource"}
```

## 修订记录

- **2026-12-20 分析轮（开发第 1 次交回后）**：修订既有已确认用例 SC-12（`testStackSupportReferencesRealSource`）抽核清单 lintest-info.mjs 一行，`f_manifestTestTargets` → `i_manifestTestTargets`。交回原因：该清单属已确认用例正文，用例保护拦截开发轮上报，须由分析轮修订。修订后实测该测试文件 13 例全过、单文件 eslint 通过；指南 `skills/references/stack-support.md` 第 164 行已同步现名，全仓无旧名残留（仅负向断言与注释）。其余用例不涉及该符号，不修订。
