# BUG-20261127-001 用例

## 用例统计

上一轮登记的安装红灯已随独立工作区内的实现转绿。本轮迁移测试启动装配，保留安装、卸载、配置和原行为断言。切换分支恢复执行位用真实 Git 抽验。

开发交回后补列两类此前遗漏的受影响用例：第三份打包测试，以及把真实清单复制进样例项目的完善回执用例。两类的修订都只动装配与夹具，不改任何断言。

| 预期行为 | 用例 | 影响与修订依据 |
| --- | --- | --- |
| EXPECT-01 安装后从任意目录运行 | CFG-01、CFG-02 | `scripts/tests/config/package.test.mjs` 的两项检查绑定旧入口。更新为验证 `bin.atb` 声明和 Shell 启动文件。保留入口存在、包名及测试前置扫描的检查。 |
| EXPECT-01 安装后从任意目录运行 | SC-CLIBIN-01 | `scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs` 从模拟 npm 安装后按 PATH 执行 `atb`。保留跨目录帮助和项目详情断言。 |
| EXPECT-02 切换分支后原命令仍可用 | SC-ATB-01 | 新增命令回归。原有测试只执行安装后的命令，未覆盖 Git 更新已链接的文件。 |
| EXPECT-03 安装失败与卸载 | SC-CLIBIN-05、SC-CLIBIN-06 | 保留卸载清理、无关数据不受影响以及安装失败无残留的断言，并用新入口复跑。 |
| EXPECT-01 安装后从任意目录运行 | 页面、Agent 与批量测试装配 | `lite-board.mjs` 的 serve、`mock-agent.mjs` 的 CLI、`dispatch-world.mjs` 的 claim/report 改为调用已在该内存卷安装的 `atb`。保留它们原有的目录、环境变量、命令参数与结果断言。 |
| EXPECT-01 安装后从任意目录运行 | ESLint 配置守护 | `scripts/tests/config/eslint.config.test.mjs` 的启动命令预期更新为 `atb serve`。继续检查插件、入口规则和 hook 接线。 |
| EXPECT-01 安装后从任意目录运行 | 两份打包测试 | `plugin-pack-req-20261104-001.test.mjs` 与 `plugin-pack.test.mjs` 的样例打包通过独立夹具安装。产物清单增加真实启动器与安装清单，原有排除、文件内容和输出路径断言保留。帮助用例读取真实安装源。 |
| EXPECT-01 安装后从任意目录运行 | 第三份打包测试 | `plugin-pack-bug-20261019-001.test.mjs` 的 3 项与已迁移的两份是同一个装配问题：真实插件根被映射成内存目录后，命令装配读不到有效的 npm 清单，报「package.json 需要有效 version」。改用独立夹具安装，样例树补上真实启动器与安装清单。该文件没有整表比对文件清单的断言，原断言全部保留。 |
| EXPECT-01 安装后从任意目录运行 | 完善回执的样例项目 | `refine-verification-req-20261124-002.test.mjs`（9 项）、`refine-autocommit-bug-20261125-001.test.mjs`（11 项）、`analysis-test-result-req-20261124-007.test.mjs`（2 项）把真实 `package.json` 复制进样例项目，样例的 `bin/` 用例驱动样例自己的 `scripts/atb.mjs`。命令入口改为 `bin/atb` 后，入口规则 `atb/no-undeclared-entry-in-test` 判定样例驱动的是未声明入口，`refine done` 以「测试文件 lint 未通过」拒绝。修订：样例清单的依赖等字段仍取自仓库清单，`bin` 改为声明样例自己的桩入口 `scripts/atb.mjs`；样例用例源码与各断言不变。 |
| EXPECT-01 安装后从任意目录运行 | 用例登记的样例项目（尚未触发） | `case-registration-req-20261125-004.test.mjs` 用了同样的样例写法。它在 dev 上已有 15 项与入口规则无关的失败；原样清单与修订清单两种跑法结果完全一致，说明入口规则问题目前没有触发。本单对它做了同样的预防性修正；它现有的 15 项失败不属于本单。 |

`config/` 通过真实 `package.json` 验证发布配置。`bin/` 用例通过现有 `f_npmInstallAtb` 和 `f_runAtb` 安装并按名称运行命令。SC-ATB-01 也应端到端调用安装后的命令。帮助指引与退役子命令的既有断言继续做回归。

#### 受影响用例逐项清单

修订只动装配与夹具，下列用例的断言都没有改。

第三份打包测试 `scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs`，3 项全部：

- Agent 打包后模拟宿主整目录安装，缓存不携带开发看板数据：`test_Agent_打包后模拟宿主整目录安装缓存不含开发看板数据`
- Agent 打包排除不依赖 .gitignore 忽略文件：`test_Agent_打包排除不依赖gitignore忽略文件`
- Agent 用安装副本初始化被管理项目，数据落在目标项目根：`test_Agent_安装副本初始化被管理项目数据落目标根`

完善回执的样例项目，共 22 项。各文件的其余用例共用同一套装配，修订对它们同样生效。

- `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`（9 项）：
  - SC-10 绿灯用例拒绝并定位名称：`testGreenRejected`
  - SC-12 模块加载失败不算红灯：`testLoadFailureRejected`
  - SC-15 有效红灯实际执行后完成：`testValidRedExecutes`
  - SC-18 红绿混合必须拒绝：`testMixedRejected`
  - SC-20 空悬异步被取消不算红灯：`testCancelledRejected`
  - SC-22 工具启动失败不当通过：`testToolFailure`
  - SC-23 核验拒绝后原运行可重试：`testRetrySameRun`
  - SC-25 运行超时与迟到回包不会完成：`testTimeoutAndLateResult`
  - SC-29 目标名称未执行拒绝：`testUnmatchedNameRejected`
- `scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs`（11 项）：
  - SC-01 分析新增用例和文档随系统提交入库：`testNewAnalysisArtifactsCommitted`
  - SC-02 分析修订既有用例同样入库：`testExistingAnalysisTestCommitted`
  - SC-03 归属不明的分析测试阻止静默完成：`testDirtyAnalysisTestBlocked`
  - SC-05 提交失败后原运行可重试且不重复入库：`testAnalysisCommitRetry`
  - SC-06 取消分析提交后迟到回包不得复活完成：`testCancelledAnalysisCommit`
  - SC-07 分组提交部分成功后原运行重试不重复入库：`testPartialGroupCommitRetry`
  - SC-08 登记用例引用的夹具随测试组入库：`testAnalysisFixtureCommitted`
  - SC-09 并行完善回执各自入库且互不混入：`testParallelRefineCommitsSerialized`
  - SC-10 系统提交超时不得记完成：`testAnalysisCommitTimeout`
  - SC-11 仅有分析提交的条目重建后不得被判为已完成：`testRebuildIgnoresAnalysisCommits`
  - SC-12 分析产出入库后开发收口不重复提交：`testDevCloseoutDoesNotRecommitAnalysis`
- `scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`（2 项）：
  - SC-01 最近一次成功上报覆盖旧摘要且重读不重跑：`testLatestCompletedAnalysis`
  - SC-02 未完成核验保留上轮结果：`testRejectedAnalysisKeepsCompletedResult`

#### 执行结果（2026-11-27，修订已写入独立工作区）

下方关联用例命令共 65 项全部通过，其中包含上面 25 项回归用例。`npm run lint` 退出码 0（0 错误 0 警告）。`case-registration-req-20261125-004.test.mjs` 做预防性修正后，仍是它在 dev 上原有的 15 项失败，清单与 dev 完全一致。启动器执行位的真实 Git 抽验结果见 design.md。

相关用例命令为 `node --test scripts/tests/config/package.test.mjs scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs scripts/tests/bin/commands/plugin-pack.test.mjs scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`。静态扫描用 `npm run lint`。

## 具体用例

### EXPECT-01 安装后从任意目录运行 atb

#### 正常流程

##### CFG-01 发布清单保留命令入口与测试前置检查

读取真实清单，确认包名仍为 `agent-team-board`，`atb` 映射到存在的 `bin/atb`，且 `npm test` 继续先跑 lint，再递归运行测试。

##### CFG-02 命令入口由 Shell 启动

从 `bin.atb` 读取入口文件，确认有 `#!/bin/sh`，供直接执行该入口的操作系统识别解释器。实际命令行为由下一个用例验证。

##### SC-CLIBIN-01 目录安装生成 atb 命令并跨目录执行真实源码

在临时前缀安装前，PATH 找不到 `atb`。安装后，包目录链接指向本地源码，命令链接指向 `bin/atb`。从另一个目录运行帮助应成功，从播种的项目运行 `atb show <ID> --json` 应返回对应条目的编号、标题、状态和文档列表。

### EXPECT-02 切换分支后原命令仍可用

#### 正常流程

##### SC-ATB-01 分支切换重写脚本后全局 atb 仍可执行

在修复版按 npm 流程安装，核对全局链接指向 `bin/atb`，再运行帮助和列表。此后在包含修复的分支间切换，核对 Git 仍把 `bin/atb` 记录为 `100755`，并复用此次安装生成的链接执行命令。切分支的权限行为可用真实 Git 抽验。

实际位置是 `scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs`。内存卷没有文件权限语义，这条用例核对的是链接目标、命令转交和切换后的可用性；`100755` 的核对由真实 Git 抽验承担，结果见 design.md。

```code-ref-js
{"path": "scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs", "method": "test_SC_ATB_01_分支切换重写脚本后全局atb仍可执行"}
```

### EXPECT-03 安装失败与卸载沿用 npm 的行为

#### 正常流程

##### SC-CLIBIN-05 卸载只清理本包安装产物

装好命令后，准备一个无关全局命令和一个测试项目。卸载退出 0 后，PATH 无法找到 `atb`，本包的命令和包目录链接消失，无关命令、源码和项目数据仍可读取。

#### 异常流程

##### SC-CLIBIN-06 依赖缺失或安装目录不可写时明确失败

分别准备依赖不全的源码目录与不可写的安装前缀。两种安装均非零退出，保留 npm 的错误信息，前缀里没有残留的命令链接和包目录。
