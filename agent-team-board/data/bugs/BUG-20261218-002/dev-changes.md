## 概览

- 关联提交：1 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 2f3831a doc: stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4 BUG-20261218-002
  - `agent-team-board/data/bugs/BUG-20261218-002/README.md`（修改文件）：行 +10 −18
    - + # BUG-20261218-002 未声明 TypeScript 的提示词用例因夹具清单带入 TypeScript 而失败
    - + 在历史基线 `d4921f65c`，提示词测试的 SC-04 报告分析领取提示出现 TypeScript，另外三条用例通过。测试夹具复制了根 `package.json`，其中的 `dependencies.typescript` 被带入模拟项目，产品按这份清单正确识别为 TypeScript。
    - + 当前分析基线已包含 BUG-20261217-007 的修复提交 `6f90b4746`。该提交为未声明场景显式移除了两处 TypeScript 依赖声明，现状复跑四条均通过。
    - + 
    - + 1. 在包含历史基线 `d4921f65c` 的独立检出目录，按其锁文件执行 `npm ci`。
    - + 2. 执行 `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`。该命令通过 lite 夹具驱动真实 `atb refine next` 与 `atb loop prompt` 入口。
    - + 3. 历史记录中，SC-04 首次检查领取提示时在 `doesNotMatch(/TypeScript/)` 失败。当前工作区用同一命令复核，四条均通过。
    - + 夹具声明未启用 TypeScript 时，生成清单的 `dependencies` 与 `devDependencies` 均无 `typescript`。分析领取与开发调度提示均标注 Node.js，全文无 TypeScript 字样。实际声明 TypeScript 的项目和与 Swift 并存的场景仍能识别。验收以关联文件四条用例全部通过为准。
    - + ### 界面展示
    - + 不涉及界面改动。观察入口是 CLI 和测试输出。
    - − # BUG-20261218-002 stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4
    - − - 状态：submitted（待人工接受）
    - − - 归属：独立 Bug（引入来源见 design.md）
    - − - 创建：2026-12-17T23:02:10.585Z
    - − 
    - − ## 现象
    - − 
    - − scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs 的 SC-04（未声明 typescript 的项目维持现状不误标）恒红：断言「分析提示全文无 TypeScript 字样」（doesNotMatch(/TypeScript/)）失败，其余 3 例通过。
    - − node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs → 3 过 1 挂。基线提交 d4921f65c（REQ-20261218-002 开工前）同样 3 过 1 挂——与本单改动无关，系 REQ-20261218-002 开发阶段复核回归时发现。
    - − ## 原因
    - − 
    - − 夹具 f_seedWorld 复制真实仓库 package.json 当作项目清单；REQ-20261216-009 起 dependencies 声明了 typescript 5.9.3，夹具的 typescript:false 只是不往 devDependencies 追加，复制来的 dependencies 已自带 typescript——夹具项目实际「声明了 typescript」，识别命中 ts，提示词按约写明 TypeScript 生成约定，doesNotMatch(/TypeScript/) 恒不满足。
    - − 
    - − 夹具应真实表示「未声明 typescript」的项目（复制清单后删去 dependencies / devDependencies 里的 typescript 再写入），断言意图（未声明项目不误标、全文无 TypeScript 字样）不变；修好后 4 例全绿。
    - − ## 复现步骤
    - − 1.
    - − 
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261218-002/design.md`（修改文件）：行 +18 −4
    - + - 引入来源：REQ-20261216-009（经 `atb list` 核验真实存在，状态 merged）
    - + 排查过程：REQ-20261216-008 建立的提示词守护用例，其夹具按「基础清单照抄本仓 package.json」装配模拟项目——当时这样做没有问题。随后 REQ-20261216-009 的提交 `b50c7b29c` 给本仓 package.json 加入了 typescript 依赖，夹具照抄真实清单，把「未声明 TypeScript」的模拟项目悄悄变成了「已声明」，SC-04 护栏用例的前提失效。在历史基线 `d4921f65c` 复跑可复现：SC-04 在领取提示的 `doesNotMatch(/TypeScript/)` 断言上红灯。产品行为本身没有错（按清单识别出 TypeScript 是预期），错在测试输入的装配方式。
    - + 夹具把「本仓清单没有 typescript」当成可以长期依赖的前提，但本仓清单是会演变的：上游一旦声明 TypeScript，隐式继承就让「未声明」场景失真，护栏误报红灯。正确做法是夹具对每个场景显式声明输入——未声明场景要主动剥除清单里继承来的 typescript 声明，而不是默认真实清单恰好干净。
    - + 
    - + 本单登记时，BUG-20261217-007 的修复提交 `6f90b4746` 已经落进分析基线：未声明场景在夹具里显式 `delete` 掉 dependencies 与 devDependencies 两处的 typescript 声明。因此本单无需再改代码，剩下的工作是核对现状满足预期行为、补全归因与验证记录。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单不引入任何开源库，也没有代码改动——问题与修复都发生在本仓测试夹具的输入装配上，属于一行级的夹具修正，无第三方库可替代（无合适库的原因）。
    - + 
    - + 具体核对内容（均已在本工作区实跑验证）：
    - + 
    - + 1. 夹具契约：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `f_seedWorld` 在未声明场景显式移除 typescript 声明，生成的模拟清单 dependencies 与 devDependencies 均无 typescript。
    - + 2. 护栏口径：SC-04 验证分析领取提示与开发调度提示词都标注 Node.js、全文无 TypeScript 字样；SC-01 至 SC-03 验证真实声明 TypeScript 及与 Swift 并存的场景仍能识别。
    - + 3. 实跑结果：关联文件四条用例全部通过（4 通过 / 0 失败），`npm run lint` 通过，与 README 预期行为逐项对上。
    - + 
    - + ## 风险与边界
    - + 
    - + 夹具里的剥除逻辑只作用于模拟世界，不影响真实项目的技术栈识别。它的价值在于把「未声明」变成显式契约：今后本仓清单再怎么演变，未声明场景都不会被悄悄翻成「已声明」——这正是 SC-04 作为护栏要长期守护的口径。
    - + 
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `agent-team-board/data/bugs/BUG-20261218-002/README.md`
- `agent-team-board/data/bugs/BUG-20261218-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261218-002","commits":1,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"2f3831a","subject":"doc: stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4 BUG-20261218-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-002/README.md","status":"M","lines":{"added":["# BUG-20261218-002 未声明 TypeScript 的提示词用例因夹具清单带入 TypeScript 而失败","在历史基线 \u0060d4921f65c\u0060，提示词测试的 SC-04 报告分析领取提示出现 TypeScript，另外三条用例通过。测试夹具复制了根 \u0060package.json\u0060，其中的 \u0060dependencies.typescript\u0060 被带入模拟项目，产品按这份清单正确识别为 TypeScript。","当前分析基线已包含 BUG-20261217-007 的修复提交 \u00606f90b4746\u0060。该提交为未声明场景显式移除了两处 TypeScript 依赖声明，现状复跑四条均通过。","","1. 在包含历史基线 \u0060d4921f65c\u0060 的独立检出目录，按其锁文件执行 \u0060npm ci\u0060。","2. 执行 \u0060node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs\u0060。该命令通过 lite 夹具驱动真实 \u0060atb refine next\u0060 与 \u0060atb loop prompt\u0060 入口。","3. 历史记录中，SC-04 首次检查领取提示时在 \u0060doesNotMatch(/TypeScript/)\u0060 失败。当前工作区用同一命令复核，四条均通过。","夹具声明未启用 TypeScript 时，生成清单的 \u0060dependencies\u0060 与 \u0060devDependencies\u0060 均无 \u0060typescript\u0060。分析领取与开发调度提示均标注 Node.js，全文无 TypeScript 字样。实际声明 TypeScript 的项目和与 Swift 并存的场景仍能识别。验收以关联文件四条用例全部通过为准。","### 界面展示","不涉及界面改动。观察入口是 CLI 和测试输出。"],"removed":["# BUG-20261218-002 stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-17T23:02:10.585Z","","## 现象","","scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs 的 SC-04（未声明 typescript 的项目维持现状不误标）恒红：断言「分析提示全文无 TypeScript 字样」（doesNotMatch(/TypeScript/)）失败，其余 3 例通过。","node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs → 3 过 1 挂。基线提交 d4921f65c（REQ-20261218-002 开工前）同样 3 过 1 挂——与本单改动无关，系 REQ-20261218-002 开发阶段复核回归时发现。","## 原因","","夹具 f_seedWorld 复制真实仓库 package.json 当作项目清单；REQ-20261216-009 起 dependencies 声明了 typescript 5.9.3，夹具的 typescript:false 只是不往 devDependencies 追加，复制来的 dependencies 已自带 typescript——夹具项目实际「声明了 typescript」，识别命中 ts，提示词按约写明 TypeScript 生成约定，doesNotMatch(/TypeScript/) 恒不满足。","","夹具应真实表示「未声明 typescript」的项目（复制清单后删去 dependencies / devDependencies 里的 typescript 再写入），断言意图（未声明项目不误标、全文无 TypeScript 字样）不变；修好后 4 例全绿。","## 复现步骤","1.","","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# BUG-20261218-002 stack-aware 守护用例 SC-04 恒红：世界夹具复制真实清单自带 typescript，未声明 typescript 前提失效 zcode-dev-d4"},{"k":"add","t":"# BUG-20261218-002 未声明 TypeScript 的提示词用例因夹具清单带入 TypeScript 而失败"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"del","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"del","t":"- 创建：2026-12-17T23:02:10.585Z"},{"k":"del","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":""},{"k":"ctx","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs 的 SC-04（未声明 typescript 的项目维持现状不误标）恒红：断言「分析提示全文无 TypeScript 字样」（doesNotMatch(/TypeScript/)）失败，其余 3 例通过。"},{"k":"add","t":"在历史基线 \u0060d4921f65c\u0060，提示词测试的 SC-04 报告分析领取提示出现 TypeScript，另外三条用例通过。测试夹具复制了根 \u0060package.json\u0060，其中的 \u0060dependencies.typescript\u0060 被带入模拟项目，产品按这份清单正确识别为 TypeScript。"},{"k":"ctx","t":""},{"k":"add","t":"当前分析基线已包含 BUG-20261217-007 的修复提交 \u00606f90b4746\u0060。该提交为未声明场景显式移除了两处 TypeScript 依赖声明，现状复跑四条均通过。"},{"k":"add","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs → 3 过 1 挂。基线提交 d4921f65c（REQ-20261218-002 开工前）同样 3 过 1 挂——与本单改动无关，系 REQ-20261218-002 开发阶段复核回归时发现。"},{"k":"add","t":"1. 在包含历史基线 \u0060d4921f65c\u0060 的独立检出目录，按其锁文件执行 \u0060npm ci\u0060。"},{"k":"add","t":"2. 执行 \u0060node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs\u0060。该命令通过 lite 夹具驱动真实 \u0060atb refine next\u0060 与 \u0060atb loop prompt\u0060 入口。"},{"k":"add","t":"3. 历史记录中，SC-04 首次检查领取提示时在 \u0060doesNotMatch(/TypeScript/)\u0060 失败。当前工作区用同一命令复核，四条均通过。"},{"k":"ctx","t":""},{"k":"del","t":"## 原因"},{"k":"del","t":""},{"k":"del","t":"夹具 f_seedWorld 复制真实仓库 package.json 当作项目清单；REQ-20261216-009 起 dependencies 声明了 typescript 5.9.3，夹具的 typescript:false 只是不往 devDependencies 追加，复制来的 dependencies 已自带 typescript——夹具项目实际「声明了 typescript」，识别命中 ts，提示词按约写明 TypeScript 生成约定，doesNotMatch(/TypeScript/) 恒不满足。"},{"k":"del","t":""},{"k":"ctx","t":"## 预期行为"},{"k":"ctx","t":""},{"k":"del","t":"夹具应真实表示「未声明 typescript」的项目（复制清单后删去 dependencies / devDependencies 里的 typescript 再写入），断言意图（未声明项目不误标、全文无 TypeScript 字样）不变；修好后 4 例全绿。"},{"k":"add","t":"夹具声明未启用 TypeScript 时，生成清单的 \u0060dependencies\u0060 与 \u0060devDependencies\u0060 均无 \u0060typescript\u0060。分析领取与开发调度提示均标注 Node.js，全文无 TypeScript 字样。实际声明 TypeScript 的项目和与 Swift 并存的场景仍能识别。验收以关联文件四条用例全部通过为准。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现步骤"},{"k":"add","t":"### 界面展示"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"del","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"不涉及界面改动。观察入口是 CLI 和测试输出。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261218-002/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261216-009（经 \u0060atb list\u0060 核验真实存在，状态 merged）","排查过程：REQ-20261216-008 建立的提示词守护用例，其夹具按「基础清单照抄本仓 package.json」装配模拟项目——当时这样做没有问题。随后 REQ-20261216-009 的提交 \u0060b50c7b29c\u0060 给本仓 package.json 加入了 typescript 依赖，夹具照抄真实清单，把「未声明 TypeScript」的模拟项目悄悄变成了「已声明」，SC-04 护栏用例的前提失效。在历史基线 \u0060d4921f65c\u0060 复跑可复现：SC-04 在领取提示的 \u0060doesNotMatch(/TypeScript/)\u0060 断言上红灯。产品行为本身没有错（按清单识别出 TypeScript 是预期），错在测试输入的装配方式。","夹具把「本仓清单没有 typescript」当成可以长期依赖的前提，但本仓清单是会演变的：上游一旦声明 TypeScript，隐式继承就让「未声明」场景失真，护栏误报红灯。正确做法是夹具对每个场景显式声明输入——未声明场景要主动剥除清单里继承来的 typescript 声明，而不是默认真实清单恰好干净。","","本单登记时，BUG-20261217-007 的修复提交 \u00606f90b4746\u0060 已经落进分析基线：未声明场景在夹具里显式 \u0060delete\u0060 掉 dependencies 与 devDependencies 两处的 typescript 声明。因此本单无需再改代码，剩下的工作是核对现状满足预期行为、补全归因与验证记录。","","**开源选型（REQ-20260909-015）**：本单不引入任何开源库，也没有代码改动——问题与修复都发生在本仓测试夹具的输入装配上，属于一行级的夹具修正，无第三方库可替代（无合适库的原因）。","","具体核对内容（均已在本工作区实跑验证）：","","1. 夹具契约：\u0060scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs\u0060 的 \u0060f_seedWorld\u0060 在未声明场景显式移除 typescript 声明，生成的模拟清单 dependencies 与 devDependencies 均无 typescript。","2. 护栏口径：SC-04 验证分析领取提示与开发调度提示词都标注 Node.js、全文无 TypeScript 字样；SC-01 至 SC-03 验证真实声明 TypeScript 及与 Swift 并存的场景仍能识别。","3. 实跑结果：关联文件四条用例全部通过（4 通过 / 0 失败），\u0060npm run lint\u0060 通过，与 README 预期行为逐项对上。","","## 风险与边界","","夹具里的剥除逻辑只作用于模拟世界，不影响真实项目的技术栈识别。它的价值在于把「未声明」变成显式契约：今后本仓清单再怎么演变，未声明场景都不会被悄悄翻成「已声明」——这正是 SC-04 作为护栏要长期守护的口径。",""],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：REQ-20261216-009（经 \u0060atb list\u0060 核验真实存在，状态 merged）"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"排查过程：REQ-20261216-008 建立的提示词守护用例，其夹具按「基础清单照抄本仓 package.json」装配模拟项目——当时这样做没有问题。随后 REQ-20261216-009 的提交 \u0060b50c7b29c\u0060 给本仓 package.json 加入了 typescript 依赖，夹具照抄真实清单，把「未声明 TypeScript」的模拟项目悄悄变成了「已声明」，SC-04 护栏用例的前提失效。在历史基线 \u0060d4921f65c\u0060 复跑可复现：SC-04 在领取提示的 \u0060doesNotMatch(/TypeScript/)\u0060 断言上红灯。产品行为本身没有错（按清单识别出 TypeScript 是预期），错在测试输入的装配方式。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"夹具把「本仓清单没有 typescript」当成可以长期依赖的前提，但本仓清单是会演变的：上游一旦声明 TypeScript，隐式继承就让「未声明」场景失真，护栏误报红灯。正确做法是夹具对每个场景显式声明输入——未声明场景要主动剥除清单里继承来的 typescript 声明，而不是默认真实清单恰好干净。"},{"k":"add","t":""},{"k":"add","t":"本单登记时，BUG-20261217-007 的修复提交 \u00606f90b4746\u0060 已经落进分析基线：未声明场景在夹具里显式 \u0060delete\u0060 掉 dependencies 与 devDependencies 两处的 typescript 声明。因此本单无需再改代码，剩下的工作是核对现状满足预期行为、补全归因与验证记录。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单不引入任何开源库，也没有代码改动——问题与修复都发生在本仓测试夹具的输入装配上，属于一行级的夹具修正，无第三方库可替代（无合适库的原因）。"},{"k":"add","t":""},{"k":"add","t":"具体核对内容（均已在本工作区实跑验证）："},{"k":"add","t":""},{"k":"add","t":"1. 夹具契约：\u0060scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs\u0060 的 \u0060f_seedWorld\u0060 在未声明场景显式移除 typescript 声明，生成的模拟清单 dependencies 与 devDependencies 均无 typescript。"},{"k":"add","t":"2. 护栏口径：SC-04 验证分析领取提示与开发调度提示词都标注 Node.js、全文无 TypeScript 字样；SC-01 至 SC-03 验证真实声明 TypeScript 及与 Swift 并存的场景仍能识别。"},{"k":"add","t":"3. 实跑结果：关联文件四条用例全部通过（4 通过 / 0 失败），\u0060npm run lint\u0060 通过，与 README 预期行为逐项对上。"},{"k":"add","t":""},{"k":"add","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"夹具里的剥除逻辑只作用于模拟世界，不影响真实项目的技术栈识别。它的价值在于把「未声明」变成显式契约：今后本仓清单再怎么演变，未声明场景都不会被悄悄翻成「已声明」——这正是 SC-04 作为护栏要长期守护的口径。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]}]}}],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-002/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261218-002/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
