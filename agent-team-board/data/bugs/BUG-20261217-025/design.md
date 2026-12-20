# 设计 — BUG-20261217-025 依赖一致性检查在依赖库处于调试模式（本地链接）时误报传递依赖未安装，挡住收口合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261215-004（依赖一致性防御预检）。

该单新增 `scripts/lib/deps-consistency.mjs`：遍历 `package-lock.json` 的 `packages`，对每个顶层 `node_modules/<包名>` 条目，比较声明版本与项目根实际安装的版本。当时定下的跳过口径里已经考虑了「实装目录是符号链接」的包，但没有考虑这些链接包的传递依赖。

同一时期的 REQ-20261216-004（依赖库本地调试模式）引入了把依赖库链接到本地目录的能力。两者单独都正确，合在一起才暴露：链接之后传递依赖从项目根消失，而检查仍按锁文件逐条要求它们在位。

## 根因分析

`i_depsConsistencyOf` 的循环里，对每个顶层包只判断它自己的安装目录是不是符号链接：

```js
try { linked = fs.lstatSync(installedDir).isSymbolicLink(); } catch { linked = false; }
if (linked) continue;
```

被链接的库本身被跳过，但循环接着处理锁文件里其余条目。那些只被链接库依赖的包（如 `@sinonjs/fake-timers`）在项目根已经不存在，落入「未安装」分支，被记为问题。

缺的是一个判断：这个包是不是只经由本地链接的库才进入锁文件的。是的话，它由链接目标那边的 `node_modules` 提供，项目根没有它是正常状态。

## 方案

在循环之前先算出「项目根必须自己提供的包」集合，循环只核对这个集合里的包。

1. 读锁文件根条目（`packages[""]`）的 `dependencies` 与 `devDependencies`，作为起点。
2. 从起点出发沿锁文件里每个包的 `dependencies`（含 `peerDependencies`、`optionalDependencies`）走依赖关系，收集所有能到达的包；遇到顶层目录是符号链接的包，不展开它的依赖（由链接目标提供），它自己也不进集合。
3. 依赖解析按 npm 的提升规则找条目：先找 `node_modules/<当前包路径>/node_modules/<依赖>`，没有再逐级向上找到 `node_modules/<依赖>`；都找不到就忽略（锁文件里没有的依赖无法核对，原口径也不报）。
4. 循环改为：只处理集合里的顶层包。不在集合里的包（只经由链接库引入、或锁文件里的历史残留）不核对。

这样：

- 只经由链接库引入的传递依赖被跳过（EXPECT-01）。
- 同时被非链接包依赖的传递依赖仍在集合里，照常核对（EXPECT-02）。
- 没有链接时，集合等于全部可达包，行为与原来一致（EXPECT-03）。原实现遍历锁文件全部条目，新实现只遍历可达条目；锁文件里不可达的条目（如 `extraneous` 残留）原来会被核对，这是唯一可能产生差异的地方，分析阶段要确认本项目锁文件没有这类条目，并写进用例。
  - **分析阶段实测结论（2026-12-17，主仓与条目工作区的锁文件一致）**：127 个顶层条目，按本方案可达性遍历（链接不展开）可达 97 个、不可达 30 个——不可达条目恰好全部是两个符号链接包（litenvi-node、atb-eslint-plugin）的传递依赖，没有其他 extraneous 残留；把链接当普通包展开的对照变体下 127 条全部可达。结论：本方案无需因残留条目调整。另有 4 个嵌套安装条目（版本与顶层同名包不同），按「嵌套不核对」的既有口径保持。详见条目 test-cases.md「未覆盖范围」第 1 条。

**开源选型（REQ-20260909-015）**：本单只调整既有检查函数的判定逻辑，不新增第三方库，无 licenses.md。评估过用 npm 自己的 `npm ls` 或 `arborist` 取依赖树：要启动子进程或引入 npm 内部模块，超出「只读两个 JSON、无网络、无子进程」的既有约定（BUG-20261215-004），不采用。

## 风险与边界

- **判定变宽的方向只有一个**：经由本地链接引入的传递依赖不再核对。链接目标那边装没装、版本对不对，本检查不负责（本地开发状态，版本随链接目标走，原口径对链接包本身也是这么定的）。
- **嵌套安装**（`node_modules/a/node_modules/b`）仍不核对，与原口径一致。
- **多个顶层包互相依赖且都按提升安装**时，可达性计算的结果与「全部顶层条目」相同；只有存在链接包时才有差别。
- pnpm / yarn / bun 的锁文件不认，按「无锁文件」跳过，不变。

## 实施记录（2026-12-17）

**改动文件**：只改 `scripts/lib/deps-consistency.mjs`（函数 `i_depsConsistencyOf`，新增两个文件私有辅助函数）。调用点 worktree.mjs / batch.mjs / cron-tasks.mjs 未动，测试与 lint 配置未动，未引入第三方库。

**算法要点**（与「方案」节一致）：

1. 新增文件私有函数 `f_resolveLockKey`：按 npm 提升规则在锁文件 `packages` 映射里找依赖的安装条目键——先找 `node_modules/<当前包路径>/node_modules/<依赖>`，没有再逐级向上到顶层 `node_modules/<依赖>`；都找不到返回 null（不核对，原口径也不报）。键的父级用「最后一个 `/node_modules/` 处截断」通用处理，scoped 包名与嵌套安装都覆盖。
2. 新增文件私有函数 `f_requiredTopKeys`：算出「项目根必须自己提供的包」顶层键集合。从根条目 `packages[""]` 的 `dependencies` / `devDependencies` / `optionalDependencies` 出发，沿每个包条目的 `dependencies` / `peerDependencies` / `optionalDependencies` 做可达性遍历；遇到实装目录是符号链接的包（含锁文件 `link: true` 条目）不展开它的依赖、它自己也不进集合；`optional: true` 条目照常展开（它的普通依赖仍核对），条目本身由循环既有口径跳过；已访问集合防环状依赖死循环；只有顶层键进集合，嵌套安装不核对。
3. `i_depsConsistencyOf` 的主循环加一行过滤：`required` 集合里没有的条目键直接跳过。其余判定口径（optional / link 条目跳过、只看顶层、版本字符串比较、实装目录缺失按未安装处理）保持原样。`i_depsConsistencyMessage` 未改动（提示本来就按传入的 problems 列表逐个点名，被跳过的包不再进列表，提示自然不再出现它们）。

**验证命令与结果**（都在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-025` 执行）：

| 命令 | 结果 |
| --- | --- |
| `node --test scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs` | 实现前 5 红 4 绿（SC-01～SC-05 红、护栏 4 条绿，与分析登记一致）；实现后 9/9 通过 |
| `node --test scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs` | 3/3 通过（实现前后都绿） |
| 抽跑 `node --test scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` | 4/4 通过 |
| 抽跑 `node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` | 7/7 通过 |
| 抽跑 `node --test scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs` | 4/4 通过 |
| `npm run lint`（eslint . --max-warnings 0） | 0 错误 0 警告 |

**真实场景只读验证**（未执行 npm install、未改主仓任何文件）：

- 主仓 `/Users/adichou/Documents/src/agent-team-board` 当前正开着依赖库调试模式：`node_modules/litenvi-node` 与 `node_modules/atb-eslint-plugin` 是指向本地目录的符号链接，README 点名的传递依赖（如 `@sinonjs/fake-timers`、`eslint-plugin-package-json`、`@altano/repository-tools`）确实不在项目根。用主仓旧实现（dev 版 deps-consistency.mjs）跑同一项目返回 `ok:false` 并逐条报 30 个包——与本 Bug 现象完全一致；用本工作区新实现跑同一项目返回 `{"ok":true,"problems":[]}`。修复前后在同一真实项目上的对照成立。
- `/tmp/atb-deps-verify/` 下临时脚本（check-deps.mjs，只读调用新实现）与手工夹具（真实目录 + 符号链接，不跑 npm）验证：
  - 场景 A「链接库 link-lib + 传递依赖 x-pkg 只经链接引入、不在项目根」：返回 `{"ok":true,"problems":[]}`；
  - 对照 B「x-pkg 同时被非链接的 demo-pkg 依赖且确实未安装」：返回 `ok:false`，只点名 x-pkg——「不放宽」口径在真实模块上保持。
- 临时文件只留在 /tmp，未进仓库。
