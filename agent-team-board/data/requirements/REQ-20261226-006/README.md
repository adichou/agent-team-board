# REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

- 状态：submitted（待人工接受）
- 创建：2026-12-26T15:08:41.587Z

## 描述

本节只写登记时查到的事实，标明是实测还是待确认；分析阶段核实后可以补充订正。

### 背景

本仓用到自家生态里的两个依赖包，现在都落后一个版本：

| 包 | 在本仓的分组 | 本仓声明的版本 | npm 上最新正式版本 | 本地调试目录的版本 |
| --- | --- | --- | --- | --- |
| litenvi-node | `dependencies` | 1.3.0 | 1.4.0 | 1.4.0（`../litenvi-node`，dev 分支） |
| atb-eslint-plugin | `devDependencies` | 1.3.0 | 1.4.0 | 1.4.0（`../atb-eslint-plugin`，dev 分支） |

- 【实测，2026-12-26】声明版本取自 `package.json`；npm 版本用 `npm view <包名> version dist-tags` 查到，两者的 `latest` 都是 1.4.0；本地调试目录的版本取自两个仓库各自的 `package.json`。
- 【实测】本仓主目录现在处于「依赖库本地调试」状态：`node_modules` 里这两个包都是指向本地目录的链接，不是 npm 安装的版本。链接由本地调试模式建立，本单不改这个模式。
- 【实测】`package-lock.json` 里除了上面两个 1.3.0，还有一份嵌套的 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0。原因是 atb-eslint-plugin 自己把 litenvi-node 精确依赖在 1.2.0（1.4.0 版也是这样声明），所以它自带一份，与本仓顶层那份互不影响。

### 为什么现在做

- REQ-20261224-001 当时决定「不发布到 npm、开发态直接用依赖库本地目录调试」，并把清单升级明确延后：README 写明「清单升级到 npm 正式版本一事延后至插件实际发布后另行处理」。现在两个包的 1.4.0 都已在 npm 上，延后的前提消失了。
- 声明与实际不一致已经能被发布检查看到：登记中的 REQ-20261226-004、REQ-20261226-005 提的正是「依赖库为本地调试目录时核对其版本与本项目的依赖声明」。那两条单管的是检查本身，本单管的是把声明改对，三者不重复。

### 怎么做

不另起做法，照 `package.json`「//」登记键里「升级依赖版本」一节的五步执行（该键是 JSON、写不了注释，所以约定和步骤都登记在那里）：

1. 核对版本：`npm view <包名> versions`，确认 1.4.0 已发布。
2. 改写法并重装：`npm install <包名>@1.4.0 --save-exact`。不要只手改清单再跑裸 `npm install`——同目录的包版本号与清单相同时，裸安装会保留本地链接。
3. 核对锁文件：`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目，`packages[""]` 里的依赖声明与 `package.json` 一致。
4. 同步登记：把「当前写法登记」里的两行改成 1.4.0，与真实依赖分组逐字相同。
5. 提交：`package.json` 与 `package-lock.json` 一起提交，主题末尾带条目编号（在本仓由系统收口提交，不手工提交）。

发布顺序约束沿用登记键的说法：依赖包先于使用方发布（litenvi-node → atb-eslint-plugin → agent-team-board），前两个已经发布，本仓是最后一步。

### 会受影响的既有用例

- 【实测】`scripts/tests/config/package.test.mjs` 读的是本仓真实的 `package.json`，并把版本冻结在 1.3.0：第 71 行 `REGISTERED_VERSION = '1.3.0'`，第 371～379 行断言 `devDependencies.atb-eslint-plugin` 为 1.3.0、登记键含 `devDependencies.atb-eslint-plugin=1.3.0`。升级后这些断言必然变红，必须随升级一起修订。先例：REQ-20261214-014、REQ-20261217-001 升级时都同步改过。
- 【待确认】另有 5 个测试文件出现 1.3.0：`manifest-language-req-20261218-014`、`refine-stack-gate-bug-20261220001`、`refine-nored-mapping-bug-20261221009`、`refine-mjs-redlight-bug-20261221009`（都在 `scripts/tests/bin/tasks/`）、`closeout-guard-packagejson-bug-20261224-003`（在 `scripts/tests/bin/agent/`）。从登记时看到的内容判断，它们是用例自带的样例清单数据，不读本仓真实清单，预期不受影响；分析阶段需要逐个反查确认，不能只看这一眼（BUG-20261226-003 的教训：按无红灯口径分析时漏查受影响的既有用例，开发上报被拦）。

### 待确认

- 1.4.0 相对 1.3.0 改了什么：登记时没有读两个库的变更记录，待分析阶段从依赖库仓库核对，并据此判断本仓代码和 lint 接线是否需要跟着调整。
- 验证时用的是哪一份代码：本仓主目录的 `node_modules` 链接到本地调试目录，而本地目录有未提交的改动（litenvi-node 2 个、atb-eslint-plugin 6 个），内容不一定等于 npm 上的 1.4.0。开发与验证在条目工作区进行，需要确认那里装的是 npm 版 1.4.0，而不是又被同步成本地链接（BUG-20261222-016 新增过依赖同步命令）。
- 是否随 2.0.3 一起发：2.0.3 的发布检查正在进行（REQ-20261226-001 已合入，REQ-20261226-003 已接受）。本单会改 `package.json` 与锁文件，会出现在清单对比里，变更记录里是否要写，由人工决定。
- 是否需要在本单目录维护 `licenses.md`：两个包都是自家生态的库，不是引入第三方开源库；以往升级条目怎么处理的，登记时没有核对。

### 边界

- 不改依赖库本身，不改本地调试模式的开关，不把链接写进清单。
- 不涉及界面改动（登记时的判断，分析阶段复核）。

## 背景

本仓的测试体系建立在两个自家生态包上：litenvi-node 提供 lite 门面（内存文件卷、虚拟子进程、共享浏览器等假环境边界），atb-eslint-plugin 提供 ESLint 规则工厂（测试纪律、分区入口、清单守护等静态检查）。两个包的 npm `latest` 已都是 1.4.0，而本仓清单声明与锁文件还锁在 1.3.0；主目录开发时实际加载的是本地调试目录里 1.4.0 的代码（本地链接），声明与实际运行行为已经分叉。

1.4.0 相对 1.3.0 的变化已核对（2026-12-26，依据 npm 发布包内 CHANGELOG，分析预演用 npm 版 1.4.0 实测）：

- **litenvi-node 1.4.0**：新增 `lite-cmd-swift` 命令替身、`lite-browser` 页面请求账本与 `t_assertRequestInPage` 断言、`lite-child_process` Windows 支持、TypeScript 声明完善；无移除项、无破坏性运行时变更（macOS/Linux 上行为不变）。本仓未使用这些新增能力，既有门面接口不变——本仓代码无需跟着调整。
- **atb-eslint-plugin 1.4.0**：新增三条规则（行内禁用指令登记审查、页面用例点击后须有断言、清单浮动版本范围拦截）与 `no-missing-exports-tests` 工厂默认接线；`no-missing-test-comment` 升级为四要素逐项检查（REQ-20261215-005）；测试文件分区命名统一（bin 前缀改取命令名）；移除旧规则 `atb/no-undeclared-env-vars`（登记改走 `envEntries`，不迁移则与 1.3.0 一样不检查环境变量，无静默退化——本仓配置与 1.3.0 工厂均未接线该旧规则）。
- **对本仓的实际影响已预演核实**：用 npm 版 1.4.0 插件按本仓 `eslint.config.mjs` 同一套参数与附加块，对本仓工作区全部 727 个受管文件执行真实 lint，结果 0 错误 0 警告——四要素逐项检查不报错（REQ-20261215-007 的存量整改已合入 dev）、行内禁用指令本仓为 0 处、页面点击断言不报错、清单依赖全部精确版本不触发范围拦截、`@playwright/test` 不命中 playwright 固定禁令（禁令按裸包名 `playwright` 精确或子路径前缀匹配）。因此升级不需要调整本仓 lint 接线，现有配置原样可用。
- `package-lock.json` 里嵌套的 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0 是 atb-eslint-plugin 自身声明的私有依赖（1.4.0 仍精确依赖 1.2.0），升级后照常保留，不算本地链接残留。

## 痛点

- **声明与实际分叉，验证环境不可复现**：开发者在主目录看到并依赖的是 1.4.0 的行为（本地链接），但清单与锁文件写的是 1.3.0——任何人 `npm ci` 重建环境得到的都是 1.3.0，lint 与运行时行为和开发验证时不一致；「在条目工作区开发、回 dev 验证」的两类环境可能给出不同结果。
- **延后升级的前提已消失，不一致会被发布检查点名**：REQ-20261224-001 延后升级的前提（插件未发布）不再成立；REQ-20261226-004 / REQ-20261226-005 正在登记「依赖库为本地调试目录时核对版本与声明一致」的检查，当前的不一致状态会被持续看到。
- **已合入的能力无法兑现**：REQ-20261215-007 已把全部存量用例整改为四要素注释并合入 dev，其用例组设计为「升级依赖即开启逐项检查」——依赖锁在 1.3.0 时该检查未生效，整改成果处于「待兑现」状态；1.4.0 的其余新守护（浮动版本范围拦截等）同样无法在本仓生效。

## 规格

执行口径：按 `package.json`「//」登记键「升级依赖版本」一节的五步执行，发布顺序约束（litenvi-node → atb-eslint-plugin → agent-team-board）不变。本单不涉及公共接口（`arch/stack-public-api.json` 清单）的增删改；不创建 licenses.md（两个包是自家生态库，不是引入第三方开源库；以往升级条目 REQ-20261214-014、REQ-20261217-001 均未创建）。验证一律使用 npm 版 1.4.0（条目工作区经 `npm ci` / `npm install <包名>@1.4.0 --save-exact` 安装），不得回退到本地调试链接。

### 正常流程

- **SPEC-01 清单声明升级**：前置为本仓 dev 检出的条目工作区、清单两条生态依赖当前为 1.3.0。执行 `npm install litenvi-node@1.4.0 --save-exact` 与 `npm install atb-eslint-plugin@1.4.0 --save-exact`（先 `npm view` 核对版本已发布；不得只手改清单再跑裸 `npm install`——平级目录包版本号与清单相同时裸安装会保留本地链接）后，`package.json` 的 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 都精确等于 `1.4.0`：纯 x.y.z，不带 `^`、`~`、`latest`，不是 `file:` / `link:` 写法。验收条件：读真实清单断言两条声明逐字为 `1.4.0`（SC-01）。
- **SPEC-02 登记键同步**：`package.json` 顶层「//」登记键仍是合法 JSON 里的字符串（换行转义 `\n` 完好），「当前写法登记」两行改为 `devDependencies.atb-eslint-plugin=1.4.0` 与 `dependencies.litenvi-node=1.4.0`，与真实依赖分组逐字相同——只改登记不改清单、或只改清单不改登记都不合格。验收条件：读真实清单与登记键逐字核对（SC-02）；登记与真实不一致时既有守护「清单登记与真实依赖字段保持一致」报红。
- **SPEC-03 锁文件一致且无本地链接残留**：`package-lock.json` 中 `packages[""]` 的两条生态依赖声明与 `package.json` 逐字一致（1.4.0）；顶层 `node_modules/litenvi-node`、`node_modules/atb-eslint-plugin` 条目版本为 1.4.0 且不是 link 条目、`resolved` 指向注册表；`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；插件自带的嵌套 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0 保留，不算残留。验收条件：读真实锁文件与清单互证（SC-03）。
- **SPEC-04 全新目录 npm 还原**：在全新目录对本仓执行 `npm ci` 能成功，装上的两个包是 npm 上的 1.4.0（普通目录，不是链接；核对方法：`ls -ld node_modules/<包名>` 显示普通目录而非 `->` 链接）。此条由开发阶段在真实环境执行并留痕，不写自动用例（理由见 SC-04 豁免说明）。
- **SPEC-05 冻结版本的既有用例随升级修订**：`scripts/tests/config/package.test.mjs` 里冻结 1.3.0 的断言随升级同步修订为 1.4.0——`REGISTERED_VERSION` 常量（被「清单生态依赖只写 npm 精确正式版本」「锁文件没有本地链接残留且与清单一致」「清单登记键含五部分约定内容」三个用例引用）与 REQ-20261217-001 SPEC-01 用例的字面断言（`devDependencies.atb-eslint-plugin` 与登记键行）都改为 1.4.0，断言不删弱；修订后这四个用例在清单升级合入前红灯、合入后转绿。

### 异常流程

- **SPEC-06 升级后依赖写法守护持续生效**：升级到 1.4.0 后，清单生态依赖的写法约束不变且增强——①写法仍只允许 npm 精确正式版本：`^` / `~` 浮动范围被 1.4.0 工厂默认接线的 `package-json/restrict-dependency-ranges`（pin）以 error 拦下（1.3.0 无此接线，升级后生效），`latest` 等 dist-tag 仍由 `atb/no-loose-dependency-specs` 报告，`file:` / `link:` 本地写法被既有守护拒绝合并（清单生态依赖只写 npm 精确正式版本）；②锁形态守护持续：锁内残留本地链接、清单与锁不一致会被既有用例报红（锁文件没有本地链接残留且与清单一致、SC-04 生态依赖锁形态与清单写法一致），登记过期会被「清单登记与真实依赖字段保持一致」报红。①是本单新增行为，以生效配置接线断言与浮动范围探针验证（SC-06）；②由既有用例承接，升级合入后须全部继续通过。

### 界面设计

不涉及界面改动。

#### 界面展示

不涉及界面改动：本单全部改动位于 `package.json`、`package-lock.json` 与两份 config 分区测试文件（`scripts/tests/config/package.test.mjs`、`scripts/tests/config/eslint.config.test.mjs`），不触碰 `scripts/web` 页面源码与 CLI 交互，无布局、控件、交互行为或状态反馈变化，故不提供 ui-demo.html 演示页。

## 验收标准

- [ ] `package.json` 里 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 都是精确写法 `1.4.0`（不带 `^`、`~`、`latest`，不是 `file:` / `link:`）。（SPEC-01）
- [ ] `package.json`「//」登记键的「当前写法登记」两行与真实依赖分组逐字相同：`dependencies.litenvi-node=1.4.0`、`devDependencies.atb-eslint-plugin=1.4.0`，且该键仍是合法 JSON 里的字符串。（SPEC-02）
- [ ] `package-lock.json`：`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；`packages[""]` 里的两条依赖声明与 `package.json` 一致；顶层两个包都是 1.4.0（插件自带嵌套 litenvi-node 1.2.0 保留，不算残留）。（SPEC-03）
- [ ] 在全新目录执行 `npm ci` 能成功，装上的两个包是 npm 上的 1.4.0（普通目录，不是链接）。（SPEC-04，开发阶段真实执行留痕）
- [ ] `scripts/tests/config/package.test.mjs` 里冻结版本的断言已随升级修订，用例通过，断言没有被删弱。（SPEC-05）
- [ ] 上面列的另外 5 个出现 1.3.0 的测试文件已逐个反查并在用例文档里写明结论：不受影响的给出依据，受影响的已修订。（结论见 test-cases.md 影响表：5 个均为用例自带夹具数据，不受影响；另 6 个出现 1.3.0 的文件已一并反查）
- [ ] `npm run lint` 0 错误 0 警告；本单关联用例全部通过，结果来自 npm 版 1.4.0 而不是本地调试目录。
- [ ] 1.4.0 相对 1.3.0 的变化已核对并写进本单文档，本仓需要跟着调整的地方已处理或写明不调整的依据。（结论见「背景」节：litenvi-node 无破坏性变化、插件 1.4.0 预演 lint 全绿，本仓代码与 lint 接线均无需调整）
- [ ] `package.json` 与 `package-lock.json` 的改动一起提交，提交主题带本单编号。
