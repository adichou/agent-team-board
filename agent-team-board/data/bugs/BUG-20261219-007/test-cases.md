# 测试用例 — BUG-20261219-007 守卫夹具拷贝清单缺 commit-store 新增依赖，夹具世界守卫装配失败致全量测试 28 例守卫用例红灯

> TDD 流程：开发阶段先在这里登记可执行用例（code-ref-js 引用）并跑红，再实现代码跑绿。
> 本阶段（AI 分析，2026-12-19）：本单行为（夹具拷贝清单覆盖守卫闭包）由 BUG-20261204-005 防线用例族
> 直接守护——该族从守卫入口静态追闭包并与 MODULE_COPIES 对比，本单登记的 3 例为本轮新登记引用的
> 既有可执行用例（未新建测试文件、未改用例断言），当前均跑出有效断言红灯（缺失清单逐个点名，红灯
> 见下方「执行结果」），开发补齐清单后转绿。

## 用例统计

总数 3 条（本轮新登记引用），按预期行为分组（README「### EXPECT-01 / EXPECT-02」）：

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 拷贝清单覆盖守卫传递闭包 | SC-01 | 1 | scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs：testGuardFixtureCopiesLoadAndBlockStatusWrite |
| EXPECT-02 夹具世界守卫可加载并拦截 | SC-02、SC-03 | 2 | scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs：testGuardFixtureCopiesResolveEveryRelativeImport、testGuardBlocksCreatingStatusFileWithoutSeed |

- 3 例均为黑盒防线用例（经 mock Agent 工具边界发起 Write，不经返回值互证），无未实现占位；未覆盖
  范围：全量守卫用例族其余 25 例（清单一致性类与各宿主拦截类）不逐例登记——它们与 SC-02/SC-03 同因
  夹具装配失败红灯、同随清单补齐转绿，SC-02/SC-03 已代表「装配成功 + 拦截语义生效」两个关键面，
  逐例登记属重复；其转绿在验收说明（README「## 验收说明」第 2 条）以全量命令核验。
- **用例影响说明（既有用例排查）**：本单不改动任何被测入口（守卫、commit-store、stack-support 均
  不动），唯一改动点 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 是被测夹具本身；反查该夹具
  的全部使用方——scripts/tests 下 import mock-agent 的测试文件均依赖「夹具世界守卫可加载」，当前
  28 例红灯即其体现，无任何既有用例因本单修复而需要修订或删除（修复只让清单从缺失变完整，不改变
  任何用例的输入与预期）。防线用例族自身断言一字不改。
- **修订说明**：本轮未修订任何既有用例；未新建测试文件（既有防线用例按守卫入口动态追闭包，对新
  扩大的依赖已先行红灯，新建同型用例属重复防线）。
- **装配说明**：测试文件在 bin 分区（scripts/tests/bin/agent/），被测入口为 mock Agent 工具边界
  （state-guard 按 hooks/hooks.json 声明形态在夹具世界执行）；装配沿用既有钩子夹具——litenvi
  lite-fs 内存卷 + 临时插件根（MODULE_COPIES 拷贝）+ node_modules 符号链接，i_resetHookWorld 逐例
  复位；调用 helper 链：test → tests/lib/mock-agent.mjs（i_createMockAgent / i_seedStatusFile /
  i_resetHookWorld，MODULE_COPIES 为被测数据）。闭包对比读取 mock-agent.mjs 源码与守卫入口源码
  （两者所在目录均排除在卷外，读真实源码）。
- **执行命令（逐文件）**：`node --test scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs`。
- **执行结果（2026-12-19，分析阶段，工作区 dev 553e124b16 之后）**：两文件 7 例全红，其中登记的
  3 例红灯落点——SC-01 断言「缺失清单应为空」，实际点名 3 个缺失模块（stack-support/js/lintest-info.mjs、
  stack-support/swift/lintest-info.mjs、stack-support/js/package-info.mjs）；SC-02 副本内相对导入
  解析失败；SC-03 新建状态文件未被拦截（blocked 应为 true 实为 false）。均为有效断言失败
  （缺失清单 / 解析错误可见于断言消息），非装配错误；`npx eslint` 对三个相关文件（两用例文件 +
  mock-agent.mjs）0 错 0 警。

## 具体用例

### EXPECT-01 夹具拷贝清单覆盖守卫入口的全部传递相对依赖

#### 正常流程

##### SC-01 缺失清单为空——拷贝清单覆盖守卫闭包含 stack-support 新依赖

- 对应预期行为：EXPECT-01（README「### EXPECT-01」原文：MODULE_COPIES 必须覆盖从 scripts/state-guard.mjs
  出发的全部静态相对导入传递闭包，有缺失时红灯并逐个点名）。
- 前置数据：mock-agent.mjs 的 MODULE_COPIES 清单（被测数据）+ 守卫入口源码；状态文件播种
  REQ-20261105-001.json。
- 真实入口操作：从 scripts/state-guard.mjs 静态追相对导入闭包，与 MODULE_COPIES 对比求差集；随后
  按清单装配夹具世界，经 mock Agent 对 runtime/status 状态文件发起 Write。
- 明确预期：1. 差集为空（缺失模块直接点名）；2. Write 被拦截（blocked=true、原因含「已拦截」）、
  状态文件内容不变。当前清单缺 stack-support 三个文件，差集断言红灯——红灯落点。
- 独立观测：清单与闭包均直读源码解析；拦截结果取 mock Agent 工具返回 + 状态文件内容直读。
- 实际文件 / 方法：scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs；
  testGuardFixtureCopiesLoadAndBlockStatusWrite。

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"}
```

### EXPECT-02 夹具世界按清单装配后守卫可加载并按既有语义拦截

#### 正常流程

##### SC-02 副本内所有相对导入（含动态 import）都能在插件根解析到文件

- 对应预期行为：EXPECT-02（README「### EXPECT-02」第 1 句原文：守卫副本内所有相对导入含动态 import
  都能在插件根解析到文件，守卫副本可完整加载）。
- 前置数据：按 MODULE_COPIES 装配的临时插件根（夹具世界）。
- 真实入口操作：对清单内每个副本提取相对导入说明符（含动态 import 形态），在插件根逐个解析到文件。
- 明确预期：每个说明符都解析到已拷贝文件。当前 commit-store 副本的 `./stack-support/...` 导入解析
  不到文件，解析断言红灯——红灯落点。
- 独立观测：解析结果在插件根内逐文件核对，不回退仓库源码。
- 实际文件 / 方法：scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs；
  testGuardFixtureCopiesResolveEveryRelativeImport。

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardFixtureCopiesResolveEveryRelativeImport"}
```

#### 异常 / 边界流程

##### SC-03 状态文件未播种时新建状态文件被拦截且不落盘

- 对应预期行为：EXPECT-02（README「### EXPECT-02」第 2、3 句原文：对 runtime/status/**.json 的 Write
  直写被钩子拦截（blocked=true、原因含「已拦截」），状态文件内容不变）。
- 前置数据：夹具世界 + 状态文件未播种（异常流：新建 runtime/status 状态文件同样应被守卫拦截）。
- 真实入口操作：经 mock Agent 对不存在的状态文件路径发起 Write 新建。
- 明确预期：blocked=true（守卫副本拦截新建）、文件不落盘。当前守卫副本加载失败、拦截被短路——红灯
  落点（blocked 应为 true 实为 false，断言红灯）。
- 独立观测：拦截结果取 mock Agent 工具返回 + 文件存在性与内容直读。
- 实际文件 / 方法：scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs；
  testGuardBlocksCreatingStatusFileWithoutSeed。

```code-ref-js
{"path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs", "method": "testGuardBlocksCreatingStatusFileWithoutSeed"}
```
