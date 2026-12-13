# 用例 — BUG-20261213-008

## 用例统计

- 总用例数：0 新增；修订既有用例 1 例；无登记红灯用例（`--no-red-tests`，理由见下）。
- 预期行为覆盖：EXPECT-01 由修订后的既有用例承载；EXPECT-02 由「不改动」承诺加既有用例（dep-versions-req-20261213-004.test.mjs）守护；EXPECT-03 为文档约定，落在文件头注释与本文件。
- 涉及文件与方法：`scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`（testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration，新增装配助手 f_stubNpmView）。

### 用例影响与变更说明

| 用例编号与名称 | 实际文件/方法 | 对应行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01（原 REQ-20261116-003 用例）发布检查对干净 main 放行且不受 dev 联调影响 | scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs · testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration | REQ-202613-004 给发布预检新增「依赖版本是否存在」检查项：main 清单新增/改版声明的正式版本依赖会触发 `npm view` 查询（原用例写作时预检没有这项检查，npm 查询不是受控边界） | 输入与断言全部不变；变化仅在装配侧——补 npm view 打桩（eslint@9.39.4 回存在，未命中键回 E404）。原预期「main 本地依赖 ✓、检查已全部通过、零发布」原样保留 | 修改（补装配）：新增 f_stubNpmView 打桩助手并在该用例调用一行；原因：lite 测试世界的 npm 查询走内存模拟仓库，空仓对任何查询回 E404，不打桩则新检查按「版本不存在」拦截（BUG-20261213-008 根因，详见 design.md）。裁决为修测试装配、不动 REQ-202613-004 实现（理由见 design.md「方案」） | `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`——修订前 15 例 1 败（失败例即本用例），修订后 15 例全绿；`npx eslint` 同文件 0 错误 0 警告 |

### 红灯登记口径（--no-red-tests 理由）

本单修复对象是「既有用例在新检查项下的环境装配缺口」，修复就是补装配本身，按 v2 由分析直接修订受影响用例并已验证通过——不存在「修复尚未完成」的行为，因此没有可登记的红灯用例。REQ-202613-004 的拦截行为（E404 → 「版本不存在」、查询失败 → 「无法确认」）是已确认护栏，由 dep-versions-req-20261213-004.test.mjs 既有用例覆盖，护栏不重复登记。修订后的 SC-01 为绿灯，不写 code-ref-js 引用（无红灯登记时本条目不保留引用块）。

### 核查范围（未覆盖说明）

已核查 `scripts/tests/ui/build/` 全部发布类测试：断言「检查已全部通过」的只有两处——本单修订对象与 REQ-202613-004 自有用例（dep-versions-req-20261213-004.test.mjs，本就打桩 npm view）；其余（publish-* / scheduled-release-* / main-full-test-* 等）夹具无正式版本可查询依赖（file:/link: 由「main 本地依赖」检查项负责、不进 npm 查询）或不断言整体通过，2026-12-13T13:50 全量测试通过佐证，无需修订。合并路径（f_runMerge 系列）不触发该检查项（REQ-202613-004 明确只在发布自动检查里查询），同样无需修订。

## 具体用例

### EXPECT-01 既有用例在新检查项下保持原语义通过

#### 正常流程

##### SC-01 发布检查对干净 main 放行且不受 dev 联调影响（修订既有用例）

- 对应预期行为：EXPECT-01；单号：REQ-20261116-003（用例本体）/ BUG-20261213-008（装配修订说明）。
- 前置数据：main 基线清单干净（devDependencies 仅 eslint 9.39.4），dev 工作区保留 file: 联调依赖并已提交；npm view 打桩（eslint@9.39.4 → 存在；未命中键回 E404）。
- 入口操作：发布页点击「发布」执行真实检查。
- 明确预期：「main 本地依赖」行 ✓ 且不点名 dev 联调依赖；「依赖版本是否存在」行 ✓；弹窗「检查已全部通过」进入二次确认、零发布；main 清单四分组无本地协议、dev 工作区联调依赖原样。
- 独立观测：`node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` 15 例全绿（修订前同命令 15 例 1 败、失败例即本用例）；静态检查 `npx eslint scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` 通过。
- 装配约定（EXPECT-03）：测试世界 `npm view` 查 litenvi 内存模拟仓库、空仓回 E404，与本机 npm 配置无关；本文件头部注释已登记「涉及正式版本依赖的发布预检用例必须打桩」。
