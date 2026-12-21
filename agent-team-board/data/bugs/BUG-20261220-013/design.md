# 设计 — BUG-20261220-013 清单对比默认规则识别不到真正的命令入口 scripts/atb.mjs：bin/atb 只是 Shell 包装器，默认规则不会顺着它往下追

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-018（清单对比的文件识别规则改为：技术栈默认规则读项目配置 + 接入者补充声明，补充项跨版本沿用）

REQ-20261216-018 把 JS / TS 项目的「公开接口」默认规则定为「`package.json` 的 bin、main、exports 指向的入口文件」，只读清单字段、不解析入口文件内容。本仓库的 `bin` 指向的是 Shell 包装器 `bin/atb`（REQ-20260908-007 引入、BUG-20261127-001 定型），真正的入口 `scripts/atb.mjs` 只在包装器脚本的 `exec node …` 一行里出现，清单字段上看不出来，所以默认规则识别不到。

## 根因分析

相关代码与事实（2026-12-20 排查，均经 `atb show` / 源码核对）：

- 默认规则在 `scripts/lib/release-inspect.mjs` 的 `f_jsRules`：`apiExact` 只收集 `pkg.main`、`pkg.bin`（字符串或对象的值）、`pkg.exports` 递归到的字符串路径。
- 本仓库 `package.json`：`bin` = `{ "atb": "bin/atb" }`，没有 `main` 和 `exports`。所以默认规则下的公开接口只有 `bin/atb` 一个文件。
- `bin/atb` 全文是 POSIX sh：逐层解析符号链接定位插件根，然后 `exec node "$root/scripts/atb.mjs" --via-wrapper "$@"`。
- `files` 数组里有 `scripts/atb.mjs`，但 `files` 在默认规则里只用于挑出 `.md` 产品文档。
- 现状下 `scripts/atb.mjs` 出现在清单里，是因为 2026-12-20 10:51 经页面「添加文件」手动补充到 `api` 类，记录在 `runtime/builds/release-diff-declares.json`。

## 方案

**待人工决策，以下为讨论记录。** 登记时讨论过两条路，结论是路线 A 不能走，路线 B 待确认。

### 路线 A（不采用）：把 `package.json` 的 `bin` 直接改指向 `scripts/atb.mjs`

这样默认规则自然能认出来，但**这正是 BUG-20261127-001 修复前的形态**，会把那个已修复的问题重新引回来。影响面如下。

#### A-1 重新引入 BUG-20261127-001：切换分支后全局 `atb` 报 Permission denied（阻断级）

- 触发条件：按 README 用 `npm install -g <本地源码目录>` 全局安装。npm 给 `bin` 指向的文件加执行位，而 git 里 `scripts/atb.mjs` 记录为 `100644`（普通文件）。
- 现象：切到该文件内容不同的分支时 git 重写文件，执行位消失，`atb` 报 `Permission denied`、退出码 126，必须重装。
- 这正是 2026-11-27 真机复现并修复过的问题，修复方式就是引入带执行位的 `bin/atb`（`100755`）作为启动器、让 `scripts/atb.mjs` 保持普通文件。改回去等于撤销该修复。
- 连带要改的既有约定与用例（都明确断言「bin 指向 Shell 启动器、CLI 实现保持普通文件」）：
  - `scripts/tests/config/package.test.mjs`「bin 命令入口是可执行的 Shell 启动器」（REQ-20261116-001）
  - `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`（BUG-20261127-001 的验收用例）
  - 以及 `scripts/tests/bin/` 下引用 `bin/atb` 的另外 9 个用例文件、`scripts/tests/lib/source-fixture.mjs`、`scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`（共 11 个文件引用 `bin/atb`，逐个核对是否依赖「Shell 启动器」形态）。

#### A-2 模式判定口径②失效（行为变化）

- `scripts/lib/launch-mode.mjs` 的默认 / beta 模式判定有三条：① 入口真实路径在 `node_modules` 里 → 默认模式；② 参数里有包装器注入的 `--via-wrapper` → 默认模式；③ 都不满足 → beta 模式。
- 包装器删掉后 `--via-wrapper` 无人注入，口径②永远不成立。受影响的场景：**在源码检出目录里直接跑它自带的 `bin/atb`**，或符号链接指向源码目录（如 `~/.local/bin/atb → 开发仓库/bin/atb`）。这些场景现在判为默认模式（端口 8888），改完会判为 beta 模式（端口 7777）。
- npm 安装的用户不受影响（路径在 `node_modules` 里，口径①成立）。
- 相关：REQ-20261206-002（beta 模式）及其用例 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`。

#### A-3 其他连带

- `scripts/lib/api-docs-store.mjs` 的 `f_binHelp`（BUG-20261207-006）按 `bin` 文件首行声明行选择解释器，把 `bin/atb` 当作「Shell 声明行命令文件」的样例；用例 `scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` 用的是模拟脚本，预计不受影响，但要核对。改后本仓不再有 Shell 形态的 `bin`，这条分支对本仓变成走不到的路径。
- 包装器里「未找到 node」的友好报错消失，变成系统默认的 `env: node: No such file or directory`。
- `bin/atb` 从公开接口清单消失（`files` 里若保留它则仍随包发布，但不再被列为公开接口）。
- `package-lock.json` 的 `bin` 声明同步变化。

### 路线 B（建议）：保留 `bin/atb`，扩展默认规则识别「Shell 包装器的转发目标」

- 做法：在 `f_jsRules` 里，当 `bin` 指向的文件首行是 shell 声明行（`#!/bin/sh`、`#!/usr/bin/env sh`、`#!/bin/bash` 等）时，从脚本内容里识别 `node <相对路径>` / `exec node …` 的转发目标，把该路径（相对包根解析后）也加入公开接口。
- 前提：识别在「项目根」读文件，只做轻量文本匹配，不执行脚本。
- 需要一起定的细节（实施前确认）：
  - 识别目标怎么写路径：本仓是 `"$root/scripts/atb.mjs"`（`$root` = 包根）。规则需要把 `$root`、`${root}`、`$basedir`、`$(dirname "$0")` 这类「包根 / 脚本所在目录」变量按约定解析；解析不了就不加，不猜。
  - 误判边界：脚本里有多个 `node` 调用时都加入还是只取 `exec` 的那一个；建议只取 `exec node` 的目标，且目标必须是仓库内存在的 `.js/.cjs/.mjs` 文件。
  - 识别到 / 未识别到都走 `stack.notices` 给页面提示（对应 EXPECT-02）。
- 开源选型：待实施时评估。预计无成熟库专门做「npm bin 包装器转发目标识别」，自研为一条轻量正则规则，不引入新依赖。

### 临时缓解（已生效，无需开发）

现状的手动补充已经覆盖本仓库：`scripts/atb.mjs` 在补充清单里，跨版本沿用。不要点「移出」即可。这是「补充」标记目前是准确描述的原因。

## 风险与边界

- 路线 A 的 A-1 是已修复问题的回归，**不建议采用**；如确要走 A，需先给出执行位问题的替代解法（例如把 `scripts/atb.mjs` 在 git 里改成 `100755`——但这又与 REQ-20261116-001 / BUG-20261127-001 已确认的「CLI 实现保持普通文件」约定冲突，需人工重新决策）。
- 路线 B 是默认规则扩展，对所有 JS / TS 项目生效：需要护栏用例保证「`bin` 直接指向 JS 文件」的常见形态结果不变（EXPECT-02、EXPECT-04）。
- 已发布版本的清单对比按发布锚点还原（BUG-20261218-021），规则变更后重新计算历史版本的结果会多出 `scripts/atb.mjs`，属于如实修正，不是数据丢失。
- 本单不改变 `bin/atb` 的任何运行时行为，`atb` 命令的安装方式、模式判定、端口均不变。

## 分析补充（2026-12-21，AI 完善轮）

分析阶段按路线 B 的建议口径产出验收标准与红灯用例（登记于 test-cases.md，共 3 例，实现前全部红灯）：

- SC-01（EXPECT-01）：包装器转发目标默认进公开接口，夹具用真实形状包装器（噪声在前、`exec node "$root/scripts/atb.mjs"` 在末尾，与本仓 `bin/atb` 同构）。
- SC-02（EXPECT-02 误判边界）：只取 `exec node` 的转发目标；包装器里普通 `node` 调用（自检脚本）不进公开接口。此即上文「误判边界」建议口径的固化。
- SC-03（EXPECT-02 异常反馈）：转发目标含运行时变量段解析不了时，保持现状（只列 bin 文件本身）并经 `stack.notices` 给出提到该 bin 文件的页面提示。
- 包根变量解析约定（`$root` 按「包根」解析）按上文建议口径；`$basedir`、`$(dirname "$0")` 等其他写法本轮不展开（test-cases.md 未覆盖范围未登记——属于实现细节，实施时按「解析不了就不加、不猜」原则处理，无需新口径确认）。
- 影响面反查结论：清单对比全部既有用例夹具的 `bin` 均为 node 直指形态，规则扩展不影响其断言；生产消费方（清单对比接口、目录预览、设置分区、分析提示词、发布检查 release-stability）同走一条 `f_releaseDiff` 分类链，无第二套口径。

## 实施记录（2026-12-21，AI 开发轮）

按路线 B 建议口径实施，生产改动只有一处：`scripts/lib/release-inspect.mjs`（`f_jsRules` 一条链），新增三个私有函数：

- `f_isShellShebang`：首行 `#!` 指向 sh/bash/dash/zsh/ksh（直接写或经 `env` 调用）才判为 Shell 包装器；`#!/usr/bin/env node` 等 JS 入口不是。
- `f_wrapperTargetRel`：只认 `` $root/… `` / `${root}/…` 写法（变量后必须紧跟「/ + 路径」，`$root` 单独出现或其他变量写法都不认），按包根解析为相对路径；残留运行时变量（`$`）、越出包根的 `..` 段、非 `.js/.cjs/.mjs` 一律返回 null——解析不了就不加、不猜。
- `f_traceWrapperTargets`：bin 指向 `.js/.cjs/.mjs` 文件时直接返回、不读内容（EXPECT-02 护栏）；读不到文件（bin 指向缺失文件）也按现状跳过；脚本内容跳过空行与注释行后只认 `exec node <目标>` 行（普通 `node` 调用是自检等内部用途，不误伤，SC-02）；目标解析为包内真实存在的脚本才计入公开接口；识别不出确定目标时不加任何路径，经 `stack.notices` 提示是哪个 bin 文件解析不了（SC-03：`bin 入口 bin/atb 是 Shell 包装器，未能从脚本内容识别出确定的转发目标，公开接口保持只列 bin 文件本身。`）。

`f_jsRules` 在收集 bin / main / exports 指向文件后，对每个 bin 调 `f_traceWrapperTargets`，转发目标与 bin 文件本身同进公开接口集合（`bin/atb` 与 `scripts/atb.mjs` 都算 api）。

**口径说明（识别成功不提示）**：路线 B 讨论记录里有「识别到 / 未识别到都走 stack.notices 提示」一句，但 README「界面设计（修复后）」与其引用的 ui-demo.html 都只描述两处变化——api 多一行、解析不了时多一条提示；已确认用例 SC-01 ～ SC-03 也只要求失败提示。按「以 README 为准」口径实现为：识别成功静默、失败可见。若人工希望成功也提示，属一行改动，可在验收时提出。

手动补充优先级不动（`f_classifyPath` 手动声明优先于默认规则），EXPECT-03 沿现行口径；单文件差异、分析提示词、发布检查同走一条分类链，无需另改。

**验证（工作区 BUG-20261220-013，2026-12-21）**：

- 本单 3 例实现前全部红灯（ERR_ASSERTION），实现后 `node --test scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs` 全绿。
- `npm run lint`（eslint 全仓 --max-warnings 0）：0 错误 0 警告。
- 回归抽查：release-diff-rules-req-20261216-018（13 例）、release-diff-req-20261215-004 / release-diff-add-files-req-20261216-018 / release-diff-released-bug-20261218-021（12 例）全绿。
- 稳定性复核：本单用例单跑循环 10 次全部通过；与相邻 4 个同族清单对比用例文件（rules / req-20261215-004 / add-files / config-scope）并行跑一次，共 23 例全部通过。
- 真仓形状核对：本仓 `bin/atb` 首行 `#!/bin/sh`、第 35 行 `exec node "$root/scripts/atb.mjs" --via-wrapper "$@"`，与 SC-01 夹具同构，新规则可识别。
