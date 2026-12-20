# 测试用例 — BUG-20261217-025

本单修的是依赖一致性检查（`scripts/lib/deps-consistency.mjs` 的 `i_depsConsistencyOf`）在依赖库调试模式下的误报：只经由本地链接库引入的传递依赖不再要求装在项目根。用例全部经真实入口驱动：atb CLI 在内存 Git 世界跑「上报 → loop mergeback 合回」完整链路，依赖核对在合回动作前由合回入口真实触发；链接形态用内存卷符号链接布置（对齐 `npm install --no-save ../<库名>` 后实装目录是符号链接、依赖由链接目标提供的真实形态）。

## 用例统计

- 总数：9 条（新文件 9 条；登记红灯 5 条，护栏 4 条不登记）。
- 测试文件：`scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs`（bin/tasks 分区，CLI 黑盒经 mock agent，沿既有 `deps-consistency-bug-20261215-004.test.mjs` 的装配方式）。
- 各预期行为分布：
  - EXPECT-01（只经链接引入的传递依赖不核对）：SC-01～SC-04，4 条，全部登记红灯（实现前因「现状仍报未安装、合回被拦」而红）。
  - EXPECT-02（共享传递依赖照常核对）：豁免专用用例，理由见下；护栏 2 条（文件内「护栏：共享传递依赖未安装时仍拦下合回」「护栏：共享传递依赖版本不符时仍报版本不一致」）。
  - EXPECT-03（无链接时与现状一致）：豁免专用用例，理由见下；护栏 1 条（文件内「护栏：无链接且依赖一致时合回放行发起全量测试」）+ 既有用例承接。
  - EXPECT-04（链接库本身不核对）：豁免专用用例，理由见下；护栏 1 条（文件内「护栏：链接库本身与锁文件声明不同也不核对」）。
  - EXPECT-05（拒绝提示不出现被跳过的包）：SC-05，1 条，登记红灯（红在「提示不出现被跳过的包」断言；同用例里「真实不一致仍拦」断言实现前为绿）。
- 未实现占位：无；未覆盖范围见文末。

### 用例影响（改前反查与修订动作）

被改动的入口是 `i_depsConsistencyOf` / `i_depsConsistencyMessage`（`scripts/lib/deps-consistency.mjs`），生产侧调用点共 3 个文件 4 处：`worktree.mjs` 的合回入口（`f_mergeBack` 与 `f_mergeBackAsync` 孪生两处）、`batch.mjs` 全量测试发起前（`f_runRoundFullTest`，及复测入口按 `i_DEPS_CONSISTENCY_PREFIX` 识别拒绝记录一处）、`cron-tasks.mjs` 定时链路 lint 段前。按「反查全部调用它的测试文件」要求，检索了全部测试目录：

1. **直接覆盖该入口的测试**（`scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs`，3 条）——不受影响，修订动作：保留：
   - SC-01 `testRerunBlockedByDependencyMismatch`：锁文件条目只有根直接依赖 demo-pkg（可达），核对集合计算不变其结果；实跑 3/3 通过（2026-12-17，本工作区）。
   - SC-02 `testMergebackBlockedByDependencyMismatch`：同上，版本不一致仍拦。
   - SC-03 `testMissingDependencyPromptsInstall`：同上，目录缺失仍提示安装。
2. **间接经过合回 / 全量测试链路的测试**（检索 `mergeback` / `fulltest` 命中 27 个文件）——除上述文件外，其余 26 个（含 `scripts/tests/lib/lite-board.mjs` 页面骨架）的装配都不写 `package-lock.json`（逐一 grep 确认 0 命中），被测项目根走「无锁文件 → 跳过」分支，核对对它们零打扰，不受影响。其中 `worktree-deps-link-bug-20261212-011.test.mjs` 只跑 `report`（上报），合回前核对不在其链路上，同样不受影响。
3. **装配了锁文件但不经核对入口的测试**（检索 `package-lock` 命中 11 个文件，逐个核对内容）——不受影响：
   - `bin/tasks/dep-debug-cli-req-20261216-004.test.mjs`：锁文件条目全是根直接依赖（可达）；链路是设置保存（`npm install --no-save` 装配），不跑合回 / 全量测试。
   - `bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`：唯一装配锁文件的 SC-05 用 `packages:{}` 空映射起步，工作区改出的新锁文件在合回**之后**经清理续做分支进主工作区（核对明确放在该分支之后），不经核对。
   - `ui/build/release-*.test.mjs` 5 个：发布链路不调用依赖核对；锁文件只是版本号写回断言的数据。
   - `ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs`：锁文件只是 Git 变更呈现的数据。
   - `config/package.test.mjs`：读仓库真实锁文件断言清单登记一致，不经被测函数。
4. 新增文件 9 条全部新增（无修改、无删除既有用例）。

## 执行结果（2026-12-17，条目工作区实现轮）

实现前（分析轮登记的红灯基线，实跑本文件）：9 例中 5 红 4 绿；实现后同一文件 9/9 全绿。逐例：

| 用例 | 实现前 | 实现后 |
| --- | --- | --- |
| SC-01 `testLinkTransitiveDepsNotRequired` | 红（红在「合回成功（dev 前进）」断言：现状报 x-pkg 未安装拦下合回） | 绿 |
| SC-02 `testMultiLevelTransitiveUnderLinkNotRequired` | 红（同上：报 mid-pkg、deep-pkg 未安装） | 绿 |
| SC-03 `testPeerDepDeclaredOnlyByLinkSkipped` | 红（同上：报 peer-pkg 未安装） | 绿 |
| SC-04 `testOptionalTransitiveUnderLinkSkipped` | 红（同上：optional 条目本身跳过但报 opt-child-pkg 未安装） | 绿 |
| SC-05 `testRejectionMessageOmitsSkippedPackages` | 红（红在「提示不出现被跳过的 x-pkg」断言；同用例「真实缺失仍拦」等前四条断言实现前已绿） | 绿 |
| 护栏 `testSharedTransitiveStillChecked` | 绿（现状不放宽，应保持） | 绿 |
| 护栏 `testSharedTransitiveVersionMismatchStillChecked` | 绿 | 绿 |
| 护栏 `testLinkedLibItselfNotChecked` | 绿 | 绿 |
| 护栏 `testNoLinkAllConsistentPasses` | 绿 | 绿 |

既有用例与关联链路抽跑（实现后）：`deps-consistency-bug-20261215-004.test.mjs` 3/3；抽跑合回 / 全量测试 / worktree 链路 3 个文件——`mergeback-rerun-failed-bug-20261217-014` 4/4、`dev-loop-fulltest-bug-20261212-010` 7/7、`worktree-deps-link-bug-20261212-011` 4/4，全部通过。`npm run lint`（--max-warnings 0）0 错误 0 警告。真实场景只读验证见 design.md「实施记录（2026-12-17）」：主仓调试模式下旧实现报 30 个包、新实现返回 ok；/tmp 手工夹具对照「共享传递依赖缺失仍拦」成立。

### 豁免专用用例的理由

- **EXPECT-02**：预期是「不放宽」——共享传递依赖未安装 / 版本不符仍拦。现状（实现前）已经如此，不存在能红的断言；护栏验证由文件内 2 条护栏用例（SC-05 的「真实缺失仍拦」断言与既有 SC-02 / SC-03）共同承担。
- **EXPECT-03**：预期是「行为不变」。既有 BUG-20261215-004 用例 SC-01～SC-03（一致放行 / 版本不符拦 / 缺失拦）已覆盖三种形态，本轮实跑 3/3 通过；文件内另补 1 条「无链接且全部一致 → 合回放行并发起全量测试」护栏。两者实现前都是绿的，不登记。
- **EXPECT-04**：预期是「保持现状」（链接包本身跳过是 BUG-20261215-004 已合入行为）。现状已绿，不登记；文件内护栏「链接目标版本 9.9.9 与声明 2.0.0 不同也不核对」验证该口径在本单改动后保持。

## 具体用例

### EXPECT-01 只经本地链接库引入的传递依赖不要求装在项目根

#### 正常流程

##### SC-01 链接库的一级传递依赖未装在项目根时合回放行

前置数据：项目根直接依赖 demo-pkg（普通实装 1.2.0）与 link-lib（实装目录是符号链接，指向项目外 `local-libs/link-lib`，目标自带装好 x-pkg 的 node_modules）；锁文件声明 x-pkg@1.0.0 是 link-lib 的传递依赖；项目根 node_modules 里没有 x-pkg。真实入口操作：mock agent 上报后执行 `loop mergeback`。预期：合回成功（dev 前进）、合回后照常自动发起一次 npm test、输出不点名 x-pkg 也不出现「依赖一致性核对未通过」。实现前红在「合回成功（dev 前进）」断言（现状提示 x-pkg 未安装拦下合回）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs",
  "method": "testLinkTransitiveDepsNotRequired"
}
```

##### SC-02 链接库的多级传递依赖（链接库 → 中间包 → 深层包）未装在项目根时合回放行

前置数据：根直接依赖只有链接的 link-lib；锁文件声明 link-lib → mid-pkg → deep-pkg，两个包都不在项目根 node_modules。操作同 SC-01。预期：合回成功、npm test 发起一次、输出不点名 mid-pkg 与 deep-pkg。实现前红在「合回成功」断言（现状同时报 mid-pkg、deep-pkg 未安装）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs",
  "method": "testMultiLevelTransitiveUnderLinkNotRequired"
}
```

##### SC-03 只经链接库 peerDependencies 声明的包未装在项目根时合回放行

前置数据：锁文件声明 link-lib 的 peerDependencies 有 peer-pkg@1.0.0（npm 提升安装条目），项目根没有该包。操作同 SC-01。预期：合回成功、npm test 发起一次、输出不点名 peer-pkg。实现前红在「合回成功」断言（现状报 peer-pkg 未安装）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs",
  "method": "testPeerDepDeclaredOnlyByLinkSkipped"
}
```

##### SC-04 链接库 optionalDependencies 的可选包及其普通依赖未装在项目根时合回放行

前置数据：锁文件声明 link-lib 的 optionalDependencies 有 opt-pkg@1.0.0（条目 optional: true），opt-pkg 普通依赖 opt-child-pkg@1.0.0，两个包都不在项目根。操作同 SC-01。预期：合回成功、npm test 发起一次、输出不点名 opt-pkg 与 opt-child-pkg。实现前红在「合回成功」断言——现状对 optional 条目本身跳过，但报其普通依赖 opt-child-pkg 未安装拦下合回（红断言同时覆盖两条输出断言）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs",
  "method": "testOptionalTransitiveUnderLinkSkipped"
}
```

### EXPECT-05 拒绝提示不出现被跳过的包，通过时不输出多余信息

#### 正常流程

##### SC-05 混合场景下拒绝提示只点名真实不一致的包

前置数据：miss-pkg 被**非链接**的 demo-pkg 依赖且确实未安装（真实不一致），x-pkg 只经链接的 link-lib 引入且未安装（应跳过），两者同时在锁文件里。操作：mock agent 上报后执行 `loop mergeback`。预期：合回仍被拦（dev 不前进）、npm test 零发起、提示点名 miss-pkg 与修复命令 npm install / npm ci、提示不出现 x-pkg。实现前红在「提示不出现被跳过的 x-pkg」断言（现状提示同时点名 miss-pkg 与 x-pkg）；前三条断言实现前为绿（真实不一致本来就要拦）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs",
  "method": "testRejectionMessageOmitsSkippedPackages"
}
```

#### 异常流程

豁免专用用例：异常侧「真实不一致仍拦」已由 SC-05 前四条断言与 EXPECT-02 护栏覆盖，不再单列。

## 未覆盖范围

1. **锁文件可达性实测结论（design 风险点核对）**：用 `node -e` 只读检查了主仓与本工作区的 `package-lock.json`（两者一致，127 个顶层条目）。按 design 方案模拟可达性遍历（含链接包不展开）：可达 97 个，不可达 30 个——**恰好全部**是两个符号链接包（litenvi-node、atb-eslint-plugin）的传递依赖（与 README 现象点名的 30 个包一一对应），没有其他 extraneous 残留条目；把链接当普通包展开的对照变体下 127 条**全部可达**（EXPECTED-03 对本项目成立：无链接时核对集合等于全部顶层条目，行为与现状逐条一致）。锁文件里另有 4 个嵌套安装条目（如 `node_modules/jsonc-eslint-parser/node_modules/espree@9.6.1`，版本与顶层同名包不同），按现状口径嵌套不核对，保持不变。结论：方案的「逐级向上」依赖解析规则在本锁文件上自洽，无需调整方案。检查脚本为一次性只读检查，未留档为测试文件。
2. **cron 定时链路与批量全量测试链路的落账形态**：两处调用与合回入口共用同一个 `i_depsConsistencyOf`，函数行为已由本单用例（经合回入口）与既有用例（经全量测试入口 SC-01）覆盖；各入口自身的拒绝落账格式（start-failed 记录、cron lint 段失败落账）不属于本单改动，不在本轮新覆盖（既有 BUG-20261215-004 的覆盖范围保持）。
3. **链接目标侧的依赖完整性**：链接目标（本地目录）里装没装、版本对不对，本检查明确不负责（design 风险边界的既定口径），无用例。
4. **pnpm / yarn / bun 锁文件跳过、嵌套安装不核对、锁文件解析失败跳过**：均为现状保持的行为，本单不改、不新增用例。
5. **真实 npm 的链接行为本身**（`npm install --no-save` 移除项目根传递依赖）：npm 自身行为不在 ATB 用例覆盖范围；用例按其结果状态（链接 + 传递依赖缺失）布置前置数据。
