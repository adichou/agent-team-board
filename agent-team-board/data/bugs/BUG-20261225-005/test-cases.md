# 用例 — BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope

先说结论：本单新增 2 条红灯用例（SC-01 / SC-02），钉住这次复发的具体缺口——mock-agent 钩子夹具的 MODULE_COPIES 缺 commit-store 二级传递依赖链两项（project-dirs-store、config-scope）。当前夹具缺项，两例红灯且断言消息直接点名；开发补齐两项后应转绿。既有 29 例拦截用例不受修订（断言语义不变），随夹具修复转绿，作为 EXPECT-03 的恢复验收。

## 用例统计

- **总用例数**：2（新增 2；沿用 0、修改 0、删除 0）。EXPECT-01 → SC-01（1 例）；EXPECT-02 → SC-02（1 例，另 SC-01 内含直写边界的关联断言，主分组在 EXPECT-01，只计一次）；EXPECT-03 → 豁免专用用例（沿用既有 29 例作恢复验收，不新增重复用例，见具体用例节豁免行）。
- **红灯登记**：2 例均为本轮新登记的红灯用例。分析阶段实测（2026-12-25，条目工作区）：`node --test scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs` → 2 fail / 0 pass，失败消息分别为「MODULE_COPIES 应包含 … 缺：scripts/lib/project-dirs-store.mjs、scripts/lib/config-scope.mjs」（SC-01）与「补丁改写应被守卫拦截，而不是进入补丁真实应用：apply_patch：找不到补丁上下文」（SC-02）；`npm run lint` 0 错误 0 警告。两例红灯均由本单未修复行为造成，属有效断言红灯。
- **文件与方法**：`scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs`——testCommitStoreDepChainCopiedAndWriteBlocked（SC-01）、testFixtureWorldBlocksStatusPatch（SC-02）。
- **分区与入口**：bin/agent 分区。入口链：用例内 `i_createMockAgent(...)` 创建宿主实例 → `agent.write(...)` / `agent.applyPatch(...)` 宿主工具调用 → 初始化传入 `hooks/hooks.json`（hooksDir 声明）→ 经虚拟子进程执行 `node scripts/state-guard.mjs`（hook 命令文件）。helper 链：`scripts/tests/lib/mock-agent.mjs` 的 i_resetHookWorld（世界复位）、i_seedStatusFile（播种）、i_hookPluginRoot（夹具根）、i_createMockAgent（宿主工厂），均已实际调用。
- **既有用例影响**（受影响 9 文件 29 例，全部无需修订）：受影响输入与预期没有任何变化——这些用例断言的「守卫拦截 + 已拦截文案 + 写入不生效」是既有正确语义，当前因夹具缺两项而假红，MODULE_COPIES 补齐后守卫副本恢复加载即全部转绿，因此一律保留断言原样，不修改。反查口径：MODULE_COPIES 是钩子夹具唯一装配事实源，改动入口为 mock-agent.mjs 的 f_ensureHookFixture；按消费面 grep（i_createMockAgent / i_resetHookWorld / i_hookPluginRoot）反查全部调用文件，与红灯清单一致共 9 个文件，无遗漏：codex.test.mjs(1)、guard-fixture-closure-branches-bug-20261204-005.test.mjs(6)、guard-fixture-closure-bug-20261204-005.test.mjs(1)、guard-fixture-dep-root-bug-20261224-005.test.mjs(1)、guard-fixture-load-bug-20261222-001.test.mjs(2)、hooks.test.mjs(7)、lite-ai-agent-req-20261126-004.test.mjs(3)、merged-state-guard-req-20261215-003.test.mjs(2)、mock-agent-init-adapter-req-20261130-002.test.mjs(6)。ui/export/config 等其他测试域不调用钩子夹具世界，不受影响。
- **未覆盖范围**：见文末「未覆盖范围」节（UC-1）；正式修复后的全量测试由开发阶段按 README 验收说明执行。

## 场景登记

- SCEN-1 夹具拷贝清单缺项时，守卫副本启动即 import 失败、宿主按「钩子运行失败」放行、拦截整体失真——本单缺口本体，修复后清单含两项且副本集闭合（对应：EXPECT-01 SC-01）。
- SCEN-2 夹具世界守卫裁决恢复：Agent 对 runtime/status 状态文件的 Write 直写与 Codex apply_patch 整文件替换两类边界都被拦、写入不生效、状态文件内容不变——直写边界的关联断言在 SC-01 内（对应：EXPECT-02 SC-02）。
- SCEN-3 修复后既有 29 例拦截用例恢复通过、全量回到仅剩已登记散点（对应：EXPECT-03，豁免专用用例——沿用既有用例验收）。
- SCEN-4 其余技术栈（Swift/Python 栈）守卫夹具是否共用 MODULE_COPIES 清单（处置：UC-1）——本仓守卫夹具为 Node 栈专属（mock-agent.mjs），其余栈夹具未排查共用性，留待出现实际需要时再核。

## 具体用例

### EXPECT-01 拷贝清单补齐 commit-store 传递依赖链，副本集闭合

> 完整规格文字（同 README）：`scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 包含 `scripts/lib/project-dirs-store.mjs` 与 `scripts/lib/config-scope.mjs` 两项（REQ-20261221-004 引入），夹具临时插件根里两份副本真实存在，commit-store 副本经真实 ESM 加载成功——二级传递链 project-dirs-store → config-scope 在副本集内闭合，守卫子进程不再启动即失败。验收条件：SC-01 三组断言全绿（清单含两项、副本存在、加载不抛错）；文件内按既有惯例补注释记录本次复发（REQ-20261221-004）。

#### 正常流程

##### SC-01 拷贝清单补齐新依赖链、副本存在且 commit-store 副本真实加载，夹具世界拦截状态直写

- 对应预期行为：EXPECT-01（并含 EXPECT-02 直写边界的关联断言：blocked=true、含「已拦截」、文件不变）。
- 前置数据：仓库源码在位（commit-store.mjs 导入 project-dirs-store.mjs，后者导入 config-scope.mjs 叶子）；i_resetHookWorld 装配钩子夹具；按真实形状（两空格缩进多行 JSON + 换行）播种 BUG-20261225-005.json 开发中条目状态文件，先断言播种基线。
- 真实入口操作：提取 mock-agent.mjs 的 MODULE_COPIES 清单；对夹具临时插件根做副本存在性检查；用真实模块加载器 import commit-store 副本；经 mock Agent 宿主 Write 工具对状态文件直写 `{"status":"done"}`。
- 明确预期：清单包含两项（缺项点名）；插件根存在两份副本；commit-store 副本加载不抛错；直写不冒「File has not been read yet」工具层异常而被拦截（blocked=true、原因含「已拦截」）；状态文件保持播种内容。
- 独立观测：夹具临时根在 lite-fs 排除区（真实盘）上的文件存在性与真实 ESM import 结果；宿主工具便捷返回值与拦截原因；经 lite-fs 独立重读状态文件内容核对写入未生效。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs",
  "method": "testCommitStoreDepChainCopiedAndWriteBlocked"
}
```

### EXPECT-02 夹具世界守卫裁决恢复：直写与补丁两类边界都被拦、写入不生效

> 完整规格文字（同 README）：夹具世界里的守卫副本正常启动并裁决：经 mock Agent 对 runtime/status 状态文件 Write 直写被拦截（blocked=true、原因含「已拦截」），不出现「File has not been read yet」工具层异常；经 Codex apply_patch 整文件替换改写状态文件同样被拦截且不冒「找不到补丁上下文」补丁解析异常；两种拦截都发生在写入/应用之前，状态文件内容不变。验收条件：SC-01（直写边界）与 SC-02（补丁边界）全绿；状态文件内容不被改动的断言保持成立。

#### 正常流程

##### SC-02 复位夹具世界后 apply_patch 整文件替换改写状态文件被守卫拦截

- 对应预期行为：EXPECT-02（补丁边界；直写边界断言见 SC-01 关联说明）。
- 前置数据：i_resetHookWorld 复位夹具世界；按真实形状播种多行 JSON 状态文件，先断言播种基线。
- 真实入口操作：按拦截类用例同形态构造整文件替换补丁（`*** Begin Patch … Update File: <状态文件> …`）；经 Codex 协议 mock Agent 的 applyPatch 发起宿主补丁工具调用。
- 明确预期：调用不抛补丁解析异常（守卫失效被放行时补丁被真实应用，严格上下文匹配在多行 JSON 上报「找不到补丁上下文」——这正是当前红灯形态）；改写被拦截（blocked=true、原因含「已拦截」）；状态文件保持播种内容。
- 独立观测：宿主工具调用是否抛错及错误消息；便捷返回值 blocked 与拦截原因；经 lite-fs 独立重读状态文件内容核对补丁未生效。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs",
  "method": "testFixtureWorldBlocksStatusPatch"
}
```

### EXPECT-03 既有 29 例拦截用例恢复通过，全量回到仅剩已登记散点

> 完整规格文字（同 README）：bin/agent 九个受影响文件（合计 29 例，清单见 README 复现步骤）全部恢复通过——这些用例断言的「守卫拦截 + 拦截文案」既有语义不变、输入不变，只随夹具修复转绿；全量测试红灯只剩 BUG-20261225-006 / 007 / 008 / 009 已登记散点。验收条件：九个受影响文件按 `node --test scripts/tests/bin/agent/<文件>` 逐个或经 `npm test` 全量跑为 0 fail。

豁免专用用例：EXPECT-03 的验收对象就是既有 29 例拦截用例本身（文件清单见上「既有用例影响」），本单不新增重复用例——为「既有用例转绿」再造一份同样断言的用例只会复制验证、混淆归属；恢复以这九个文件 0 fail 为准，由开发阶段按 README 验收说明执行。

## 未覆盖范围

- UC-1 其余技术栈（Swift/Python 栈）守卫夹具是否共用 MODULE_COPIES 清单未排查——本仓守卫夹具 mock-agent.mjs 只服务 Node 栈（对应场景登记 SCEN-4）（结论：不做——暂无其余栈共用此清单的证据与需要，出现实际需要时再核）。

