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

## 验收标准

- [ ] `package.json` 里 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 都是精确写法 `1.4.0`（不带 `^`、`~`、`latest`，不是 `file:` / `link:`）。
- [ ] `package.json`「//」登记键的「当前写法登记」两行与真实依赖分组逐字相同：`dependencies.litenvi-node=1.4.0`、`devDependencies.atb-eslint-plugin=1.4.0`，且该键仍是合法 JSON 里的字符串。
- [ ] `package-lock.json`：`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；`packages[""]` 里的两条依赖声明与 `package.json` 一致；顶层两个包都是 1.4.0。
- [ ] 在全新目录执行 `npm ci` 能成功，装上的两个包是 npm 上的 1.4.0（普通目录，不是链接）。
- [ ] `scripts/tests/config/package.test.mjs` 里冻结版本的断言已随升级修订，用例通过，断言没有被删弱。
- [ ] 上面列的另外 5 个出现 1.3.0 的测试文件已逐个反查并在用例文档里写明结论：不受影响的给出依据，受影响的已修订。
- [ ] `npm run lint` 0 错误 0 警告；本单关联用例全部通过，结果来自 npm 版 1.4.0 而不是本地调试目录。
- [ ] 1.4.0 相对 1.3.0 的变化已核对并写进本单文档，本仓需要跟着调整的地方已处理或写明不调整的依据。
- [ ] `package.json` 与 `package-lock.json` 的改动一起提交，提交主题带本单编号。
