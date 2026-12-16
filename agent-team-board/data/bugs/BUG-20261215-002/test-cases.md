# BUG-20261215-002 测试用例

## 用例统计

- **总数：5 例，全部为本单新登记红灯用例**（分析轮 5/5 红灯、断言失败 `ERR_ASSERTION`；本单实现后已全部转绿——2026-12-15 开发轮转绿，2026-12-16 复工轮复跑通过）；新增 / 修订既有用例：0 例。
- **各预期与用例对应**：EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → SC-04；EXPECT-04 → SC-05。
- **涉及文件与方法**：
  - `scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs`——SC-01～SC-04（经模拟 Agent 走宿主终端真实执行 `atb refine next` / `atb refine done`，看板数据落 lite 内存卷，写法沿用同目录 refine-scenario-gate-req-20261212-003.test.mjs）；
  - `scripts/tests/config/atb-refine.test.mjs`——SC-05（仓库既有技能守护文件追加的 SC-14 号用例，读取 skills/atb-refine/SKILL.md 原文断言）。
- **执行命令**（限本单范围）：
  - `node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs`
  - `node --test scripts/tests/config/atb-refine.test.mjs`
- **lint 命令**：`npx eslint --max-warnings 0 scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs scripts/tests/config/atb-refine.test.mjs`（当前 0 错误 0 警告）。
- **当前红绿与既有回归**：上述 5 例已随本单实现全部转绿（`npm run lint` 同时通过，0 错误 0 警告；2026-12-16 复工轮复跑维持全绿）；既有回归防线复跑全绿——`refine-scenario-gate-req-20261212-003.test.mjs` 6/6（需求条目只认 SPEC 的行为不变）、`atb-refine.test.mjs` 14/14（SC-14 为本单新增、已转绿，SC-01～SC-13 不变）。

### 用例影响说明

- **不修订任何既有用例**。本单只扩核验器对 Bug 条目的「对应」标记口径，需求条目路径按规格原样保留；受影响入口 `i_verifyScenarioGate` 的既有调用方测试已逐文件反查（检索 `refine-scenario-gate` 全仓引用）：`scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`（6 例，SPEC 口径，行为不变，本轮复跑全绿）、`scripts/lib/refine-pending-gate.mjs` / `scripts/lib/refine-store.mjs` 仅为实现与共享解析、无测试受影响。共享技能守护文件 `atb-refine.test.mjs` 为纯追加（SC-14），SC-01～SC-13 本轮复跑全绿。
- **本条目不设「场景登记」节**，原因：本单修复的正是场景登记「对应」标记对 Bug 条目不可用的缺陷——本条目自己的场景若登记为「（对应：EXPECT-xx SC-xx）」，在本单实现完成前无法通过完成回执核验（自锁）；若登记为「处置」则又复现本单要修的失真（已覆盖场景登记为不覆盖）。场景与预期的对应关系由各 EXPECT 条目内的 SC 用例说明块直接承载，待本单实现合入后，后续 Bug 条目即可正常使用场景登记。

## 具体用例

### EXPECT-01 Bug 条目的场景登记可以用「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例，核验通过后完成回执照常记完成

预期文字（与 README 逐字一致）：**EXPECT-01 Bug 条目的场景登记可以用「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例，核验通过后完成回执照常记完成**。

#### 正常流程

##### SC-01 Bug 条目场景登记写对应 EXPECT 与 SC 时完成回执通过

- 对应预期：EXPECT-01（正常流程）。
- 前置数据：模拟项目中的 Bug 条目（`data/bugs/BUG-20261215-002`，状态已接受），README「预期行为」节含 EXPECT-01 编号条目；用例文档含 `### EXPECT-01` 用例条目、条目内有 `##### SC-01` 用例说明块与已登记红灯用例引用。
- 真实入口操作：AI 分析经宿主终端执行 `atb refine next` 领取后，在场景登记节写「- SCEN-01：…（对应：EXPECT-01 SC-01）」，再执行 `atb refine done <RUN-ID> --summary …`。
- 明确预期：完成核验通过、退出码 0，条目自动转入计划（planned），运行账本记完成，分析产出有归属本单的系统提交。
- 独立观测：条目状态文件、运行账本 phase、Git 提交账本三者分别核对，不依赖命令回显。
- 当前结果：已转绿——分析轮红灯为核验器只认 SPEC、报「对应缺规格编号」（实现转绿点：refine-scenario-gate.mjs 按 Bug 条目改用 EXPECT 编号收集，已落地）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs",
  "method": "testBugScenarioExpectCorrespondenceAcceptsDone"
}
```

### EXPECT-02 对应引用的 EXPECT 编号或 SC 编号落空时，完成回执被拒且报错按 Bug 口径点名

预期文字（与 README 逐字一致）：**EXPECT-02 对应引用的 EXPECT 编号或 SC 编号落空时，完成回执被拒且报错按 Bug 口径点名**。

#### 异常流程

##### SC-02 对应引用的预期编号不在预期行为清单时完成被拒并点名 EXPECT

- 对应预期：EXPECT-02（EXPECT 编号落空）。
- 前置数据：同 SC-01 的 Bug 条目装配，场景登记写「- SCEN-01：…（对应：EXPECT-99 SC-01）」，README 预期行为清单无 EXPECT-99。
- 真实入口操作：执行 `atb refine done <RUN-ID>`。
- 明确预期：退出码非 0；报错点名 SCEN-01 与 EXPECT-99，并指出预期编号须落在 README 预期行为清单；条目保持已接受、运行账本不记完成。
- 独立观测：命令输出（含 stderr）与条目状态文件、运行账本分别核对。
- 当前结果：已转绿——分析轮红灯为报错只提示「缺规格编号」、不含 EXPECT-99 与「预期行为」字样（Bug 口径落空提示现点名「不在 README 预期行为清单」）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs",
  "method": "testBugScenarioExpectRefMissingRejectsDone"
}
```

##### SC-03 对应引用的用例编号不在对应预期条目内时完成被拒并点名 SC

- 对应预期：EXPECT-02（SC 编号落空）。
- 前置数据：同 SC-01 的 Bug 条目装配，场景登记写「- SCEN-01：…（对应：EXPECT-01 SC-88）」，EXPECT-01 条目内只有 SC-01 用例说明块。
- 真实入口操作：执行 `atb refine done <RUN-ID>`。
- 明确预期：退出码非 0；报错点名 SCEN-01 与 SC-88，指出登记所在文件（test-cases.md）；条目保持已接受、运行账本不记完成。
- 独立观测：同 SC-02。
- 当前结果：已转绿——分析轮红灯为核验器在「缺规格编号」一步短路、报错不含 SC-88（Bug 口径现按 EXPECT 收集后再核 SC 落空，报错点名 SC-88 与所在文件）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs",
  "method": "testBugScenarioCaseRefMissingRejectsDone"
}
```

### EXPECT-03 报错文案与写法提示按条目类型区分，Bug 条目不再提示写 SPEC

预期文字（与 README 逐字一致）：**EXPECT-03 报错文案与写法提示按条目类型区分，Bug 条目不再提示写 SPEC**。

#### 异常流程

##### SC-04 Bug 条目对应缺预期编号时按 EXPECT 写法提示

- 对应预期：EXPECT-03（异常反馈）。
- 前置数据：同 SC-01 的 Bug 条目装配，场景登记写「- SCEN-01：…（对应：SC-01）」，无任何预期编号。
- 真实入口操作：执行 `atb refine done <RUN-ID>`。
- 明确预期：退出码非 0；报错含「（对应：EXPECT-xx SC-xx）」写法形态（专属行与整体提示都按 Bug 口径），输出不出现「（对应：SPEC-xx SC-xx）」字样。
- 独立观测：对命令全部输出做包含与不包含双向断言，防止只改专属行、整体提示仍写死 SPEC。
- 当前结果：已转绿——分析轮红灯为报错正是 SPEC 形态（专属行与整体提示两处；两处现均按 Bug 口径出「（对应：EXPECT-xx SC-xx）」写法，输出不再出现 SPEC 字样）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs",
  "method": "testBugScenarioMissingExpectGuidanceIsTypeAware"
}
```

### EXPECT-04 atb-refine 技能文档写明 Bug 条目的对应标记写法

预期文字（与 README 逐字一致）：**EXPECT-04 atb-refine 技能文档写明 Bug 条目的对应标记写法**。

##### SC-05 分析技能场景登记说明含 Bug 条目对应标记形态

- 对应预期：EXPECT-04（技能文档与核验器口径一致）。
- 前置数据：仓库真实交付的 `skills/atb-refine/SKILL.md` 原文（经 lite-fs 门面装配读取，排除仓库根透传真实文件）。
- 真实入口操作：读取技能原文并断言（config 分区守护文件 `atb-refine.test.mjs` 的 SC-14 号用例）。
- 明确预期：场景登记说明写明 Bug 条目的「（对应：EXPECT-xx SC-xx）」写法（EXPECT 编号对应到预期行为与用例），且保留需求条目的「（对应：SPEC-xx SC-xx）」形态，两种口径并存有区分。
- 独立观测：对技能原文文本断言（本条为交付内容守护，断言落在技能文件本身，不驱动 atb 命令）。
- 当前结果：已转绿——分析轮红灯为技能文档只有 SPEC 形态说明（skills/atb-refine/SKILL.md 场景登记说明现写明 Bug 条目的「（对应：EXPECT-xx SC-xx）」写法，SPEC 形态保留）。

```code-ref-js
{
  "path": "scripts/tests/config/atb-refine.test.mjs",
  "method": "testRefineSkillDocumentsBugCorrespondMark"
}
```
