# REQ-20261212-004 Node 一侧源码直接调用全局定时器的写法迁移到 lite-timer，为升级 lint 规则做准备

- 状态：submitted（待人工接受）
- 创建：2026-12-12T07:16:35.588Z

## 描述

atb-eslint-plugin 项目的 REQ-20261211-001 要让 atb/no-blacklist-module-imports 检出受管代码里对全局定时器的直接调用（浏览器代码目录除外）。那条规则发版后，本仓库一旦升级插件，Node 一侧所有直接调用 setTimeout、clearTimeout 的位置会全部报 lint 错误。本单在升级插件之前把这些位置改走 litenvi-node/lite-timer，使升级后 npm run lint 通过。它和插件那条需求配对：插件先发版，本单完成迁移后，本仓库才能升级插件版本。

### 配对关系

| 项目 | 单号 | 内容 |
| ---- | ---- | ---- |
| atb-eslint-plugin | REQ-20261211-001 | 让 lint 规则检出对全局定时器的直接调用 |
| agent-team-board（本单） | REQ-20261212-004 | 升级插件之前，把 Node 一侧的这类写法迁移到 lite-timer |

顺序：插件先实现并发版 → 本单完成迁移 → 本仓库升级插件版本。本单没有完成之前不要升级插件，否则 `npm run lint` 会失败。

### 背景

- **`lite-timer`**：`litenvi-node` 的定时器门面。源码从它导入 `setTimeout` 等同名函数，线上行为与原生一致；测试把时钟切成虚拟时钟后，这些定时器就由测试推进，不再真实等待。
- **现状**：lint 规则只拦“导入定时器模块”，不拦“直接调用全局的 `setTimeout`”，所以现在的写法都能通过 lint。
- **浏览器代码不在本单范围**：`scripts/web` 下的定时器由测试用页面假时钟 `page.clock` 控制，页面代码不用改，新规则也不检查浏览器代码目录。

### 盘点（2026-12-12）

Node 一侧源码里直接写 `setTimeout(`、`clearTimeout(`、`setInterval(` 的位置共 44 处，分布在 14 个文件：`setTimeout` 25 处、`clearTimeout` 18 处、`setInterval` 1 处。按现在的处理方式分三类：

| 类别 | 文件 | 处数 | 说明 |
| ---- | ---- | ---- | ---- |
| 已经显式从 `lite-timer` 导入 | `scripts/atb.mjs`、`scripts/lib/git-flow.mjs`、`scripts/lib/refine-verification.mjs` | 4 | 写法已是目标形态，新规则不会报 |
| 源码写裸名，由测试侧注入 | `scripts/lib/scheduler.mjs`、`scripts/lib/codex-adapter.mjs`、`scripts/lib/cron-tasks.mjs` | 20 | 测试用模块加载钩子在这些文件源码头部塞入一条 `lite-timer` 的导入，把裸名遮蔽掉；文件本身没有导入语句 |
| 既没导入也没注入 | `scripts/server.mjs`（5）、`scripts/lib/beta-apple.mjs`（4）、`scripts/lib/confirm-store.mjs`（3）、`scripts/lib/case-run.mjs`（2）、`scripts/lib/case-coverage.mjs`（2）、`scripts/lib/build-publish.mjs`（2）、`scripts/lib/perf-log.mjs`（1）、`scripts/lib/beta-flow.mjs`（1） | 20 | 用的是真实定时器，测试的虚拟时钟管不到 |

盘点是按文本搜索做的，没有逐处核对每一处是不是真的全局调用（可能混有同名的自定义函数）。

### 规格

1. Node 一侧源码里需要定时器的地方，一律从 `litenvi-node/lite-timer.mjs` 导入同名函数后使用，不再直接调用全局的 `setTimeout`、`clearTimeout`、`setInterval`、`clearInterval`。
2. 线上行为不变：没有 mock 时 `lite-timer` 原样转发原生定时器，所有定时逻辑的间隔、顺序、清除行为与改动前一致。
3. 本单完成后，用带新规则的插件版本跑 `npm run lint`，Node 一侧没有“直接调用全局定时器”的报错。
4. 本单不升级插件的依赖版本（升级在迁移验收通过之后单独做），所以验收第 3 条用临时方式验证：在不改 `package.json` 的前提下临时装入带新规则的插件跑一次 lint。

### 需要先定的问题：注入这一类怎么处理

第二类（20 处）和插件那条需求的规则写法有冲突，需要先定：

- **冲突点**：新规则按“裸名调用且没有从 `lite-timer` 导入”报错。`scheduler.mjs`、`codex-adapter.mjs`、`cron-tasks.mjs` 是有意写裸名的，靠测试侧注入遮蔽，文件里没有导入语句，新规则会把它们全部报出来。
- **为什么有意写裸名**：`cron-tasks.mjs` 文件头的注释写明，这是 REQ-20261208-006 定下的做法（定时器写裸名，由界面测试经模块加载钩子注入 `lite-timer`）。`scheduler.mjs`、`codex-adapter.mjs` 的注入在 `scripts/tests/lib/dispatch-world.mjs`。
- **两种处理办法**：
  - 甲：这三个文件也改成显式导入，同时撤掉测试侧的注入钩子。全部源码只有一种写法，规则不需要开口子。注意显式导入和注入不能并存：注入是在源码头部再塞一条同名导入，并存会因重复声明直接报语法错误，所以两者必须同一次改。
  - 乙：这三个文件保持注入写法，规则增加一份“按文件豁免”的配置。写法保留两种，规则多一个选项。
- **建议甲**。理由是只有一种写法时，读源码就能看出定时器走的是哪条路，规则也简单；乙会让“哪些文件靠注入”成为需要长期维护的隐性知识。这会改变 REQ-20261208-006 定下的做法，所以由人工定。

**已定（人工确认，2026-12-17）：选甲。** 全部源码只有一种写法——需要定时器的 Node 一侧源码一律显式从 `litenvi-node/lite-timer.mjs` 导入，测试侧的注入钩子全部撤掉，规则不提供按文件豁免。

补充（选甲带来的范围修正）：撤钩子的范围是「所有往源码头部注入 lite-timer 导入的测试钩子」，不限于上面点名的三个文件。已知还有 `deferred-mergeback-server-timer-req-20261211-009.test.mjs` 对 `scripts/server.mjs` 的注入（上面盘点把 `server.mjs` 归在第三类，实际也被这个用例注入），分析时按实际搜索结果列全。显式导入与注入不能并存，两者必须同一次改。

这个问题会同步记到插件那条需求的 README 上，因为它直接影响规则要不要提供按文件豁免。

### 不在本单范围

- 升级 `atb-eslint-plugin` 的依赖版本（迁移验收通过后单独做）。
- 浏览器一侧代码（`scripts/web`）。
- 治理具体用例的耗时。迁移后有些等待可以被测试虚拟化，是否利用另行立项。

## 验收标准

- [ ] Node 一侧源码（`scripts/atb.mjs`、`scripts/server.mjs`、`scripts/lib`）里不再有未经 `lite-timer` 导入的 `setTimeout`、`clearTimeout`、`setInterval`、`clearInterval` 调用（如果“需要先定的问题”选乙，则为：除按文件豁免的三个文件外不再有）。
- [ ] 线上行为不变：定时相关逻辑的间隔、顺序、清除行为与改动前一致，`npm test` 中相关用例照常通过。
- [ ] 用带新规则的插件版本跑 `npm run lint`，没有“直接调用全局定时器”的报错（新规则发版前，用插件仓库的本地版本验证）。
- [ ] 如果选甲：测试侧给这三个文件注入 `lite-timer` 的钩子已撤掉，相关用例在虚拟时钟下照常通过。
- [ ] 本单不改 `package.json` 里 `atb-eslint-plugin` 的版本。
