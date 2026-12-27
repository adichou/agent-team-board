# BUG-20261227-001 dev 根目录残留误提交的 Swift 探测夹具 tmp-probe-pkg/（无任何代码引用，将随 2.0.3 进入源码历史）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T16:04:33.725Z
- 引入来源：BUG-20261222-012（其收口提交 d4fe8a391 在修复 scripts/lib/worktree-verification.mjs 的同时，把开发期排查 Swift 展示名行为用的探测夹具 tmp-probe-pkg/ 一并提交进 dev）

## 问题现象

仓库根目录残留一个误提交的 Swift 探测夹具目录 `tmp-probe-pkg/`，它不属于本项目（本项目是 Node.js 项目），也没有任何代码、脚本或配置引用它，但已被跟踪进 Git 源码树，随 2.0.3 发布会永久进入源码历史与源码归档。

以下均为 2026-12-27 在本条目工作区（基线 62dfe6e6f，含 dev）实测查证的事实：

1. **何时、怎么进来的**：引入提交是 `d4fe8a391`（2026-12-23，主题「fix: 收口零匹配确认按目标首个文件查展示名：同目标其他文件里带 @Test 标题的用例被误判零匹配 BUG-20261222-012」）。它是 BUG-20261222-012 的收口自动提交，除修复 `scripts/lib/worktree-verification.mjs`（+22/-7）外，同时新增了 `tmp-probe-pkg/` 的 3 个文件——`Package.swift`、`Tests/Library/LiteUITests/LiteAppTests.swift`、`Tests/Library/LiteUITests/ViewEndpointHubTests.swift`。夹具是一个最小的 SwiftPM 包（`DemoSwift`，swift-tools-version 6.0，依赖指向占位地址 `https://example.com/litenvi/litenvi-swift.git`），内容是当时为复现「@Test 标题展示名零匹配误判」搭的 Swift Testing 样例，属开发期临时产物，不该进版本库。
2. **没有任何引用**：在 `scripts/`、`skills/`、`commands/`、`hooks/`、`arch/`、`bin/`、`plugin/`、`package.json`、`eslint.config.mjs`、`.gitignore` 全文检索 `tmp-probe-pkg` 零匹配——没有代码读它、没有脚本或测试覆盖它、`.gitignore` 也没有忽略它。
3. **npm 包不会带出，但源码树与源码归档会**：`package.json` 的 `files` 白名单不含它，实测 `npm pack --dry-run` 打出 `agent-team-board-2.0.3.tgz` 共 200 个文件，`tmp-probe-pkg` 出现 0 次。但它被 Git 跟踪：dev 分支已含该提交（`git branch --contains d4fe8a391` 含 dev），而 2.0.3 发布流程是 dev 合并进 main 并打版本标签（现有标签仅 `v2.0.2`，2.0.3 尚未发布）——届时该目录会进 main 分支、2.0.3 标签及其源码归档（`git archive`、托管平台源码 zip 均含被跟踪文件），永久留在源码历史里。
4. **发布检查覆盖不到它**：发布变更清单按「SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件」四组逐项核对（REQ-20261226-003 SPEC-02），`tmp-probe-pkg/` 不属于四组中的任何一组，常规发布检查发现不了；本 Bug 由 2.0.3 发布检查第 2 次（REQ-20261226-003）人工复核 main…dev 变更清单时发现并登记。

影响：不破坏任何运行行为，但污染源码树——后续每个检出、每次源码归档都带一份与本项目无关的 Swift 夹具，且夹具依赖指向占位 URL，容易被误认为真实依赖声明；发布前清理成本最低，合入 2.0.3 后再删就要多留一次历史痕迹。

## 复现步骤

1. 准备环境：检出 dev 分支（或本条目工作区 `atb/BUG-20261227-001`，基线 `62dfe6e6f` 及之后均含现象）。
2. 在仓库根执行 `git log --oneline -- tmp-probe-pkg/`：唯一提交 `d4fe8a391`（引入提交）；执行 `git ls-files tmp-probe-pkg/`：3 个文件全部被跟踪。
3. 在仓库根执行 `grep -rn "tmp-probe-pkg" scripts/ skills/ commands/ hooks/ arch/ bin/ plugin/ package.json eslint.config.mjs .gitignore`：无任何输出（退出码 1），确认零引用、零忽略规则。
4. 在仓库根执行 `npm pack --dry-run`：包内 200 个文件，无 `tmp-probe-pkg`（npm 包不受影响）。
5. 出现问题的位置：仓库根目录下被 Git 跟踪的 `tmp-probe-pkg/` 目录本身——它存在于工作区与版本历史中；发布 2.0.3（dev→main→打标签）后同样出现在 main 与标签源码归档中。

## 预期行为

正常流程在前：夹具退出源码树；不变量在后：发布行为不得因此改变。

- **EXPECT-01 仓库源码树不再携带探测夹具（本单新行为）。** 从源码树删除 `tmp-probe-pkg/`（删除 3 个被跟踪文件与目录，随本单收口提交进 dev，删除动作以提交留痕）；此后 dev 及任何新检出中该目录不存在，2.0.3 及之后版本的源码树、标签与源码归档不再包含它。验收：本单新登记红灯用例 `scripts/tests/config/package-bug-20261227-001.test.mjs` 的 SC-01（testRepoRootLeavesNoSwiftProbeFixture）由红转绿——当前 dev 上断言「检出仓库根不存在 tmp-probe-pkg/」真实红灯，修复（删除目录）后转绿。
- **EXPECT-02 npm 发布行为保持不变（不变量，护栏口径）。** 修复不得通过把 `tmp-probe-pkg` 加入 `package.json` 的 `files` 白名单等方式「转正」夹具：`files` 白名单及其否定项均不声明 `tmp-probe-pkg`，npm 包继续不带出该目录（当前已成立，实测见问题现象第 3 条，修复前后都不得改变）。验收：`npm pack --dry-run` 包内无 `tmp-probe-pkg`；该事实由 SC-01 内的清单读取断言一并守护（并入同一用例，不单独登记护栏用例）。

**验收说明**：本单是仓库清理修复，修复由开发按本 README 与 design.md 实施删除；分析阶段已登记红灯用例（SC-01）并实测红灯有效，修复后以「SC-01 转绿 + lint 0 错 0 警」为机器验收口径；人工核对：删除以收口提交留痕、`git log` 可查，且除删除该目录外无其他源码改动。

### 界面设计

不涉及界面改动。

#### 界面展示

不涉及界面改动。本单只删除仓库根残留的探测夹具目录，页面、CLI 输出与所有用户可见界面全部保持现状。
