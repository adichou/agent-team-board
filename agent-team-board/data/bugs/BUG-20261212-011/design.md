# 设计 — BUG-20261212-011 ATB 给条目工作区建的 node_modules 软链接未被忽略：会被提交进分支并卡住合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（引入了独立工作区；创建工作区时在根目录建 `node_modules` 软链接，指向看板目录的那一份）

## 根因分析

创建工作区的代码（`scripts/lib/worktree.mjs`，「依赖链接：工作区的 node_modules 指向看板目录的那一份」一段）用 `fs.symlinkSync` 在工作区根目录建软链接，但没有让它被 Git 忽略。项目的 `.gitignore` 一般写 `node_modules/`，带斜杠的规则只匹配目录，软链接不算目录，所以不命中。

之后三处代码按「本单改动」处理它，形成连锁（行号为 2026-12-13 工作区 atb/BUG-20261212-011 分支现状）：

1. `i_saveWorktreeScene`（约 562 行）：「上报前保存现场」执行 `git add -A -- .`，把未跟踪的软链接提交进工作分支。
2. `f_verificationInput`（约 859 行）：合回前验证要核对工作分支相对目标分支的全部改动路径（`f_changedPathsOf`，按提交逐笔枚举，不做净差），对名单里每个路径调 `f_cleanupFileHash`；`f_cleanupFileHash`（约 782 行）要求「可安全回带的常规文件」，软链接不是常规文件，抛「不是可安全回带的常规文件：<工作区>/node_modules」——这就是实例里合回失败的直接报错点（条目登记了用例时合回前验证必然执行，所以 litenvi 项目必现）。
3. `f_classifySuspendReason`（`scripts/web/actions/confirms.mjs` 约 128 行）：面板挂起原因归类没有「非常规文件」这一类，匹配不上就归「原因未知（未匹配已知失败归类）」，不给人可照做的处理步骤。

另有两处按软链接语义需一并核对（非直接报错点）：合回整理提交会把软链接当业务改动提交进 dev（条目未登记用例、验证不触发的路径）；残留清理 `f_pruneUnregisteredResidue` 把软链接一律视为独有内容（BUG-20261203-004 口径，已有注释说明，属预期）。

## 方案（分析建议，供设计阶段决策）

### 已验证的事实（2026-12-13 实测）

1. **共享排除清单不可用**：在 linked worktree 里 `git rev-parse --git-path info/exclude` 返回主仓的 `.git/info/exclude`——排除清单在 Git 的公共目录，对主检出和全部工作区生效。用它忽略链接会把规则泄漏给整个仓库，不满足「只处理 ATB 自己建的链接」。
2. **工作区内塞忽略文件不可用**：工作区里放一个未跟踪的 `.gitignore`（写 `node_modules`）本身会被 `git add -A` 收进分支、随合回进 dev，污染仓库。
3. **链接放到工作区上一级可行**（登记时已验证的绕法）：把软链接建在 `<仓库名>-worktrees/node_modules → <项目根>/node_modules`，Node 与 npm 查找依赖和可执行文件时逐级向上，工作区内不再有 `node_modules`，Git 看不到它，依赖解析不受影响。

### 推荐做法：链接移出工作区（方案 B）

认领创建/重建工作区时，把依赖链接建在工作区根的**上一级**（工作区存放根）而不是工作区内：

- 幂等：链接已存在则跳过；同一仓库多个条目工作区共用同一份链接，创建只发生在认领流程里，无并发写竞争需要处理。
- 清理：ATB 删除单个工作区不触及工作区存放根；链接随存放根留存，指向仍有效的项目依赖目录，无害。项目删除自身 `node_modules` 时链接悬空，Node 解析按「目录不存在」处理，同样无害。
- 影响：工作区内不再有 `node_modules`，EXPECT-01/03/04 自然满足；EXPECT-02 由「上一级链接 + Node 逐级向上解析」满足。
- 随实现需同步修订的既有约定：REQ-20261125-005 的 SPEC-01（「工作区的 node_modules 指向看板目录的那一份」）与其登记用例 `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 的 SC-01 预期 4（工作区内软链接断言）——链接位置变化后这两处应改为「上一级链接 + 解析可达」口径（详见本条目 test-cases.md 的用例影响说明）。

### 备选（方案 A，仅在设计阶段明确否决方案 B 时采用）

保留工作区内链接，让「现场保存」与合回验证把该路径按 ATB 机械文件排除（如在 `f_porcelainPathsOf` / `f_changedPathsOf` 口径里排除工作区根的依赖链接，并保证 `git add -A` 不会收编它）。此路改动面更大（三处口径都要动），且仍留给用户「工作区里有个永远不进 Git 的软链接」的心智负担，仅作备选。

### 已失败工作区的恢复（EXPECT-05）

- 面板归类：`f_classifySuspendReason` 新增 `non-regular-file` 类，匹配原因里的「不是可安全回带的常规文件」；文案见 README「界面设计」。
- 恢复步骤（已按现流程人工推演可行）：工作区里 `git rm node_modules` + 提交后重试合回——该路径从工作区消失，`f_changedPathsOf` 对缺失文件哈希返回 null 不再抛错，整理提交对该路径按「不可匹配跳过」处理，dev 不会带上软链接。

## 用例与验证

- 登记用例与红灯证据：见本条目 [./test-cases.md](./test-cases.md)。
- 测试文件：`scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs`（CLI 黑盒，真实磁盘 + 真实 Git + 真实 atb 入口）、`scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs`（面板归类，浏览器黑盒）。

## 返工记录

- **开发轮交回（run-20261213-989，result=returned）**：本单实现已在停放工作区完整落地（worktree.mjs 方案 B、confirms.mjs 新增 non-regular-file 归类、i18n 双语词条、style.css 红色警示组、源单 REQ-20261125-005 规格/用例同步修订），lint 0 错；CLI 用例 4/4、源单生命周期 69/69、i18n 相关 13/13 全绿。唯一红灯是 SC-05 预期 4「完整原因应保留失败原文」——查明为**用例代码缺一步操作**，不是实现缺行为：面板完整原因块是默认折叠的 `<details>`（`scripts/web/app.js` 约 2971 行，无 open 属性），未点 summary 展开时 Chromium 的 innerText 读到空串，该预期在任何实现下都会失败。开发轮不在开发中改用例，按流程交回分析；证据与逐项实测见 `agent-team-board/runtime/dispatch/runs/run-20261213-989/return-analysis.md`。
- **定稿轮修订（run-20261213-041753-3e3c）**：给 SC-05 预期 4 的读取前补「点 `.confirm-err-full` 的 summary 展开、等 `pre` 可见」一步，与同源已合入用例 BUG-20261128-005 SC-04 同口径。修订前后差异：修订前直接 `f.page.locator('.confirm-err-full pre').innerText()` 读折叠块（空串）；修订后先 click summary 并 `toBeVisible()` 再读同一节点。预期与断言文字不变，补的是读取完整原文所需的展开操作，不是放宽断言。
- **定稿轮验证**：修订后 SC-05 1/1 绿（`node --test scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs`）；本单 CLI 用例 4/4 绿；`npm run lint` 0 错 0 警告。本单其余用例口径复核一致（CLI 用例断言直接读文件系统与 Git 状态，无折叠内容读取）。

**开源选型（REQ-20260909-015）**：本单未使用任何开源库新增依赖（全部为 ATB 既有代码路径的修正），不创建 licenses.md。评估结论：问题出在 ATB 自身的链接位置与 Git 交互语义上，不存在可复用的现成库；引入成本高于自研。

## 风险与边界

- 已核实（原「待确认」第一条）：链接放到工作区上一级后的清理与多工作区共用问题，见上文「推荐做法」，均无害。
- 待确认：非 Node 项目（例如 Swift 包的 `.build`）是否有同类问题，本单是否一并处理。本单范围先收在 Node 项目的 `node_modules` 链接上；如需扩展，在实现时单独立项。
- 方案 B 改变「链接在工作区内」的现状：已在 test-cases.md 列出受影响的既有用例（REQ-20261125-005 SC-01 预期 4），实现时随源单规格一并修订，不得只改实现不改约定。
