# 测试用例 — REQ-20261116-003 main 分支禁止 file:/link: 本地依赖

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

共 **15** 个用例，全部是真实浏览器行为用例（Blackbox）：经 lite-board 黑盒骨架（内存卷 + lite-cmd-git 内存 Git + 真实 server 进程 + 真实页面）驱动完整生产逻辑，只控制环境边界（内存文件卷、内存 Git、请求账本），不 Mock 任何自研业务函数。断言全部留在用例本体（node:assert），helper 只做装配、操作与读取；main 清单的独立观测统一用 `git show refs/heads/main:package.json`（工作区在 dev，互不干扰），不调用被测业务逻辑计算期望值。

### 本轮（第二轮分析，2026-11-28）改了什么、为什么

第一轮分析（run-20261128-160226-91bd）登记了 9 个用例。开发实现后把条目交回分析：SC-01 的夹具漏了一步——重试合并前没有把「替换为正式版本」的新提交关联进版本计划，重试只重放引入 `file:` 的旧提交，被守护再次拒绝（当时 8/9 绿）。

本轮先读代码核实了系统事实，再据此修订：

- **重试只重放版本计划当前关联的提交**。合并接口按版本记录里各条目的 `commits` 重放未合并条目；而提交是在条目加入版本时整组自动关联的（依据是收口账本的登记，或提交主题末尾的单号），之后在版本计划里只读。所以替换提交要被重试带上，需要两个条件同时满足：提交主题末尾带条目编号；在版本计划「选择条目与提交」里把该条目移出后重新添加（重新添加时自动关联该条目的全部提交）。
- 第一轮 README 把恢复路径写成「替换并提交 → 重试即成功」，漏了「重新关联」这一步，与系统事实不符。本轮已更正 README 的「替换正式版本操作路径」。
- 第一轮约定的拒绝信息 / 报警明细只写到「提交后重新合并或重新检查」。用户照这句话操作，点「重试挑选合并」会再次被拒，达不到规格要求的「用户看到后能直接照做」。本轮给指引补上两个要点（提交主题带条目编号、重试前重新添加条目），并新增 SC-10、SC-11 两个红灯用例。

### 本轮（第三轮 QA 补用例，run-20261204-211547-8bab）改了什么、为什么

实现轮已把 SC-10、SC-11 转绿（本轮基线复跑 11/11 绿）。本轮按 QA 指引做两件事：对照 README 规格逐项核对（十一项规格均已有对应用例），再对已有用例头脑风暴补漏掉的路径分支，新增 4 条用例（SC-12～SC-15），补掉上一轮「未覆盖范围」明示的两个缺口（多项全列、既有污染自愈），并补两个头脑风暴发现的分支（未重新关联就重试的预期再拒、main 清单损坏的预检安全侧行为）。没有修改或删除任何已有用例，没有改业务实现与 lint 配置。

### 规格维度与用例分布

| 规格维度（README 编号） | 用例 | 数量 |
| --- | --- | --- |
| SPEC-04 合并入 main 拦截（含恢复闭环与拒绝信息指引，兼验 SPEC-03 干净合并正常流） | SC-01～SC-06、SC-10、SC-12～SC-14 | 10 |
| SPEC-05 发布预检自动发现（含报警明细指引，兼验 SPEC-02 dev 联调不受限、SPEC-03 放行口径） | SC-07～SC-09、SC-11、SC-15 | 5 |
| **合计** | | **15** |

SPEC-01 检测口径（四分组 × file:/link: 前缀）不单列用例，由 SC-02～SC-05 的分组×协议矩阵、SC-12 的多项组合与 SC-06～SC-09 的判定行为共同覆盖。跨维度用例只计一个主分组：SC-01 主分组 SPEC-04（重试段同时是 SPEC-03 干净合并的正常流证明）、SC-07 主分组 SPEC-05（dev 联调保留断言同时是 SPEC-02 的证明）。

### 测试文件与方法

| 测试文件 | 具名方法（用例） | 数量 |
| --- | --- | --- |
| [build-local-deps-req-20261116-003.test.mjs](../../../../scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs) | testMergeRejectsFileDepInDependencies、testMergeRejectsLinkDepInDevDependencies、testMergeRejectsFileDepInOptionalDependencies、testMergeRejectsLinkDepInPeerDependencies、testMergeRejectsWhenMainAlreadyCarriesLocalDep、testReplaceLocalDepWithExactVersionThenRetryMerges、testMergeRejectMessageGuidesReassociationBeforeRetry、testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration、testPrecheckPassesForProjectWithoutPackageJson、testPrecheckBlocksWhenMainManifestHasLocalDep、testPrecheckDetailGuidesReassociationBeforeRecheck、testMergeRejectListsAllLocalDepsWhenMultipleFound、testRetryWithoutReassociationIsRejectedAgainByDesign、testSelfHealExistingPollutionReplaceReassociateRetryMerges、testPrecheckFailsClosedWhenMainManifestIsBrokenJson | 15 |

### 测试入口（Node 测试入口分区）

- 文件放在 `scripts/tests/ui/`（ui 分区）。启动命令是 `atb serve`（package.json 的 `bin.atb` → `bin/atb`，eslint.config.mjs 里 `uiTest.startup` 登记的也是它）；首页是 `http://127.0.0.1:{port}/?project=<项目根>`，端口取自 `atb serve` 实际启动后的绑定端口（装配时动态预留，不写死）。
- helper 链：用例 → `i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs，负责启动 `atb serve` 并把浏览器页面导航到首页）。
- 依赖：litenvi-node 0.1.0（项目既有 dependencies 里的精确版本声明）。两轮分析都没有新增依赖，锁文件无变化。

### 用例影响

**本轮受影响与新增的用例**（都在上面的测试文件里）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 替换正式版本后重试合并成功 | build-local-deps-req-20261116-003.test.mjs#testReplaceLocalDepWithExactVersionThenRetryMerges | SPEC-04 恢复路径更正为三步：替换并提交 → 版本计划重新关联条目 → 重试 | 输入：替换提交的主题末尾补上条目编号；重试前新增页面操作「移出条目 → 添加条目面板重新勾选 → 确认添加」。预期：新增基线断言（第一段被拒后 main 原样、版本计划只关联首段提交）、重新关联后面板只读展示「自动关联 2 个」、版本记录关联旧→新两段提交；重试成功后 main 提交数加 2。原有 4 条成功断言全部保留 | 修改。夹具补齐真实恢复路径，让重试带上替换提交；没有删除或放宽任何断言 | `node --test --test-name-pattern="替换正式版本后重试合并成功" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| SC-10 合并拒绝信息给出重新关联后重试的完整指引（新增） | 同文件#testMergeRejectMessageGuidesReassociationBeforeRetry | SPEC-04 拒绝信息「用户看到后能直接照做」 | 新增预期：拒绝原因含「条目编号」「重新添加」；「挑选合并」步紧邻重试按钮的合并失败信息里能看到「重新添加」 | 新增。原指引漏了重新关联这一步，照做会再次被拒 | `node --test --test-name-pattern="合并拒绝信息给出重新关联后重试的完整指引" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| SC-11 发布检查不通过明细给出完整替换指引（新增） | 同文件#testPrecheckDetailGuidesReassociationBeforeRecheck | SPEC-05 明细含完整替换指引 | 新增预期：「main 本地依赖」✕ 行含「条目编号」「重新添加」；零 `/plan`、零 `/start` | 新增。原因同 SC-10（拦截与报警共用同一段指引） | `node --test --test-name-pattern="发布检查不通过明细给出完整替换指引" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |

其余 8 例（SC-02～SC-09）的判定口径没有变化，保留不动。

**第三轮新增用例**（2026-12-04，run-20261204-211547-8bab）：

| 用例编号与名称 | 实际文件/方法 | 对应规格 | 输入与预期要点 | 新增原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-12 多项本地依赖同时检出时合并拒绝信息全列 | build-local-deps-req-20261116-003.test.mjs#testMergeRejectListsAllLocalDepsWhenMultipleFound | SPEC-04 检出明细「多项全列」 | dependencies 与 devDependencies 各带一个本地依赖一次提交；拒绝信息两个检出项全列（各含分组/包名/spec）且三要点指引完整；main 原样 | 上一轮「未覆盖范围」明示多项全列未实测 | `node --test --test-name-pattern="多项本地依赖同时检出时合并拒绝信息全列" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| SC-13 未重新关联条目就重试合并会按守护再次被拒 | 同文件#testRetryWithoutReassociationIsRejectedAgainByDesign | SPEC-04「只做第①步就重试会再次被拒（预期行为，不是误拦）」 | 合并被拒后 dev 追加替换提交（主题带单号），不做移出/重新添加直接重试；预期再次 failed、main 原样、版本计划关联集不被静默改写、状态可继续按指引恢复 | 头脑风暴发现的非法路径分支：README 明言该行为无用例证实 | `node --test --test-name-pattern="未重新关联条目就重试合并会按守护再次被拒" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| SC-14 替换既有污染并重新关联后重试合并使 main 自愈 | 同文件#testSelfHealExistingPollutionReplaceReassociateRetryMerges | SPEC-04 恢复路径（既有污染来源） | main 基线带 file: 依赖、dev 首段只改功能文件 → 被拒；dev 替换清单为精确版本 + 页面重新关联（自动关联 2 个）→ 重试成功，main 清单自愈、头前进 | 上一轮「未覆盖范围」明示既有污染自愈闭环未实测 | `node --test --test-name-pattern="替换既有污染并重新关联后重试合并使 main 自愈" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |
| SC-15 main 清单损坏时发布检查不静默放行 | 同文件#testPrecheckFailsClosedWhenMainManifestIsBrokenJson | SPEC-05 检查只读 + 安全侧口径 | main 引用上 package.json 为非法 JSON；检查不通过（✕）、明细写明解析失败、零 /plan 与 /start；检查只读、损坏清单原样 | 头脑风暴发现的外部环境分支：README 只定义了「无清单放行」，损坏清单的预期在实现里是 fail-closed，用例固定该行为防回潮 | `node --test --test-name-pattern="main 清单损坏时发布检查不静默放行" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |

**既有用例核查**（两轮结论一致，无修订）：核查了合并与发布链路的既有用例——`scripts/tests/ui/build/build-publish.test.mjs`（检查弹窗与预检口径）、`build-merge-snapshot.test.mjs`（合并执行）、`build-workflows.test.mjs`、`build-beta-*.test.mjs`、`build-service-contract.test.mjs`、`scripts/tests/config/package.test.mjs` 与 `eslint.config.test.mjs`、`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`。

- 既有用例没有对发布检查项清单内容（label / 数量 / 顺序）的精确断言：SC-BUILD-PUBLISH-05 只断言缺口文本包含未审核文件名，新增「main 本地依赖」检查项（其夹具 main 无 package.json → 该项通过）不改变其断言结果；
- 既有构建/发布夹具均不含 `package.json` 文件，新检查项在其场景中恒为通过，不改变既有通过/失败路径；
- SC-NPM-03（发行包依赖不引用本机路径）校验的是 **npm pack 产物清单**（运行依赖快照），与本单守护的仓库 main 分支清单是两回事，不受影响；
- ESLint 配置守护测试不涉及本地来源口径，本单不新增静态检测，无回潮风险。

### 本轮实际运行结果（如实记录）

运行位置：条目停放工作区（分支 `atb/REQ-20261116-003`，含开发已实现、尚未收口的守护代码）。

第二轮（run-20261128-160226-91bd）结果：

| 命令 | 结果 |
| --- | --- |
| `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` | 11 例：9 绿（SC-01～SC-09，含修订后的 SC-01）、2 红（本轮新增 SC-10、SC-11）。两例红灯都是 `ERR_ASSERTION`，`assert.match` 未命中「条目编号」——指引要点尚未实现导致的有效断言红灯；stderr 为空；全文件约 5 秒 |
| `npx eslint scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs --max-warnings 0` | 0 错误 0 警告（退出码 0） |
| `node --test scripts/tests/ui/build/build-publish.test.mjs scripts/tests/ui/build/build-merge-snapshot.test.mjs` | 关联回归 16/16 绿 |

第三轮（run-20261204-211547-8bab，QA 补用例）结果：

| 命令 | 结果 |
| --- | --- |
| `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` | 15 例全绿（既有 11 例基线复跑全绿——实现轮已把 SC-10/SC-11 转绿；新增 SC-12～SC-15 首轮 SC-12 因夹具 main 清单缺 devDependencies 分组报 TypeError，属用例夹具书写错误、修正后复跑通过，非业务问题；其余首轮即绿） |
| `npx eslint scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs --max-warnings 0` | 0 错误 0 警告（退出码 0） |

红灯有效性补证（在临时导出目录里实测，不改动工作区）：

- 把最终版测试文件放到**未实现基线**（`git archive 546ab396`，不含守护代码）上运行 → 11 例全红，全部是 `ERR_ASSERTION`，stderr 为空。其中 SC-01 红在「第一段（本地依赖）应被拦截」（期望 `failed`、实际 `merged`）。说明修订没有把 SC-01 变成离开守护也能通过的用例。
- 把指引文案改成包含「条目编号」「重新添加」之后运行 → 11 例全绿。说明新增两例可以被满足，SC-10 的界面可见性定位器（「挑选合并」步的合并失败信息）真实有效。

### 未覆盖范围（如实登记）

- 重试时是否自动重新关联条目的最新提交：属于待确认建议（见 README），未写用例；
- 终端直推 main（不经看板合并/发布流程）的实时拦截：仓库无 CI、看板不管理终端提交，本单按 README 口径以「发布预检兜底发现」为验收，不提供实时拦截用例；
- 嵌套子包 `package.json`：范围外（与 ESLint 插件口径一致）；
- master 主分支仓库：夹具未构造 master 解析组合，实现沿用既有 `i_resolveMainBranch`（待实现轮按既有解析行为覆盖，不在本单断言）；
- 大写协议前缀（`FILE:` / `LINK:`）：实现按字面小写判定（npm 清单协议书写规范），README 判定口径为「以 file: 或 link: 开头」，未对大写形态单列用例；
- 发布预检里 main 清单损坏（非法 JSON）的行为 README 未定义，SC-15 按实现的 fail-closed 行为固定（明细写明解析失败、不通过、不放行），属补规格空白而非验证 README 既有文字。

## 具体用例

### SPEC-04 合并入 main 拦截（含恢复闭环与拒绝信息指引）

组内先正常后异常：SC-01 覆盖「拦截 → 替换并提交 → 版本计划重新关联 → 重试成功」的完整恢复闭环（正常流），SC-02～SC-06 为异常拦截（四分组 × 双协议、既有污染），SC-10 验证拦截时给用户看的拒绝信息足够照做。

#### 正常流程

##### SC-12 多项本地依赖同时检出时合并拒绝信息全列

一次条目提交同时给 dependencies 加 `file:`、给 devDependencies 加 `link:` 两个本地依赖，页面确认合并。预期：合并被拒（版本 failed）；拒绝信息把两个检出项全列——各含分组/包名/原始 spec，不省略；三要点指引（替换正式版本、主题末尾带条目编号、重新添加条目）在多项检出下仍然完整；main 头与清单原样。对应规格：SPEC-04 检出明细「多项全列」；观测：版本记录 `merge.error` 与条目 `mergeError`、`git rev-parse refs/heads/main`、`git show refs/heads/main:package.json`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectListsAllLocalDepsWhenMultipleFound"
}
```

##### SC-13 未重新关联条目就重试合并会按守护再次被拒

复用 SC-01 前半段：合并被拒后，在 dev 追加替换为精确版本的提交（主题末尾带单号），但不做「移出 → 重新添加」，直接点「重试挑选合并」。预期：重试再次被拒（重试只重放版本计划当前关联的首段旧提交集）——这是 README 明言的预期行为、不是误拦；main 头与清单仍原样（替换提交未进 main）；版本计划关联集不被静默改写（仍只含首段提交）；版本保持 failed 可继续按指引恢复。对应规格：SPEC-04（非法恢复路径的守护行为）；观测：版本记录、`git rev-parse refs/heads/main`、`git show refs/heads/main:package.json`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testRetryWithoutReassociationIsRejectedAgainByDesign"
}
```

##### SC-14 替换既有污染并重新关联后重试合并使 main 自愈

main 基线清单本身带 `file:` 依赖（历史漏入），dev 首段提交只改功能文件——合并因既有污染被拒（同 SC-06 前半段）。随后在 dev 把污染替换为精确正式版本并提交（主题末尾带单号），页面「移出条目 → 添加条目面板重新勾选（自动关联 2 个）→ 确认添加」，再点「重试挑选合并」。预期：重试成功（版本 merged、条目记录合并时间），main 清单自愈为精确版本、四分组独立扫描无本地协议，main 头前进并与版本快照 `merge.mainSha` 一致。对应规格：SPEC-04 恢复路径（既有污染来源的自愈闭环）；观测同 SC-01。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testSelfHealExistingPollutionReplaceReassociateRetryMerges"
}
```

##### SC-01 拦截后替换正式版本、重新关联条目，再重试合并成功

dev 上有两段提交：第一段引入 `file:` 依赖，第二段替换为精确版本 `0.91.5`（提交主题末尾带条目编号）。页面操作分三段：① 确认合并，被拒（版本 failed，main 头与清单原样，版本计划此时只关联第一段提交）；② 在「选择条目与提交」步「移出」该条目，再从「＋ 添加条目」面板重新勾选并确认添加——面板只读展示「自动关联 2 个」且列出替换提交的主题，版本记录里该条目关联旧→新两段提交；③ 点「重试挑选合并」。预期：重试成功，版本 merged、条目记录合并时间；main 提交数加 2（两段提交各重放一次），main 头前进并与版本快照 `merge.mainSha` 一致，main 清单落精确版本、四个分组经独立扫描无本地协议。对应规格：SPEC-04 恢复路径与「照做可成功」+ SPEC-03 正常合并；输入：内存 main 基线干净清单、dev 两段提交；观测：版本记录（version.json）、`git rev-list --count refs/heads/main`、`git rev-parse refs/heads/main`、`git show refs/heads/main:package.json`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testReplaceLocalDepWithExactVersionThenRetryMerges"
}
```

#### 异常流程

##### SC-02 dependencies 引入 file: 依赖时合并被拒

条目提交给 dependencies 加 `"atb-eslint-plugin": "file:../atb-eslint-plugin"`，页面确认合并。预期：版本 failed、条目不记录合并时间；错误含分组/包名/原始 spec 与「正式/精确版本」指引；main 头不变、main 清单内容原样（无部分合入）。对应规格：SPEC-04；观测同 SC-01。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectsFileDepInDependencies"
}
```

##### SC-03 devDependencies 引入 link: 依赖时合并被拒

`link:` 协议落在 devDependencies，其余同 SC-02（main 基线 devDependencies 为精确版本 eslint）。对应规格：SPEC-04（四分组同等受控、双协议同判）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectsLinkDepInDevDependencies"
}
```

##### SC-04 optionalDependencies 引入 file: 依赖时合并被拒

`file:` 协议落在 optionalDependencies（main 基线含精确版本 fsevents），断言链同 SC-02。对应规格：SPEC-04。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectsFileDepInOptionalDependencies"
}
```

##### SC-05 peerDependencies 引入 link: 依赖时合并被拒

`link:` 协议落在 peerDependencies（main 基线含精确版本 react），断言链同 SC-02。对应规格：SPEC-04。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectsLinkDepInPeerDependencies"
}
```

##### SC-06 main 既有本地依赖时无关合并也被拒

main 基线清单本身带 `file:` 依赖（历史漏入），dev 提交只改功能文件、不触清单。预期：合并被拒，错误指明既有污染的分组/包名/spec 与替换指引；main 头与清单原样（污染现场保留待替换），独立扫描确认既有污染未被改动。对应规格：SPEC-04（含既有漏入来源）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectsWhenMainAlreadyCarriesLocalDep"
}
```

##### SC-10 合并拒绝信息给出重新关联后重试的完整指引

条目提交给 dependencies 引入 `file:` 依赖，页面确认合并被拒（版本 failed）。预期：拒绝原因含「条目编号」（替换提交的主题末尾要带条目编号，版本计划据此自动关联该提交）与「重新添加」（重试只重放版本计划当前关联的提交，所以重试前要在「选择条目与提交」里重新添加相关条目）；「挑选合并」步里紧邻「重试挑选合并」按钮的合并失败信息能看到「重新添加」，用户不必去翻条目行的悬浮提示。对应规格：SPEC-04（拒绝信息「用户看到后能直接照做」）；输入：内存 main 基线干净清单、dev 条目提交；观测：版本记录的 `merge.error` 与条目 `mergeError`、页面「挑选合并」步的合并失败信息（`.bld-merge-pane .bld-iso-note[role="alert"]`）。本轮登记为红灯：现有指引只写到「提交后重新合并或重新检查」。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testMergeRejectMessageGuidesReassociationBeforeRetry"
}
```

### SPEC-05 发布预检自动发现（含报警明细指引）

组内先正常后异常：SC-07 / SC-08 为放行正常流（干净清单、无清单项目），SC-09 为报警异常流，SC-11 验证报警时给用户看的明细足够照做。

#### 正常流程

##### SC-15 main 清单损坏时发布检查不静默放行

main 引用上提交一份非法 JSON 的 `package.json`（清单损坏形态），点击发布执行真实检查。预期：弹窗落定「检查未通过」；「main 本地依赖」✕ 行明细如实写明「解析失败」（不静默按「无清单」或「干净清单」放行，用户知道这项查到了什么）；零 `/plan`、零 `/start`（不读取发布计划、不发布）；检查只读，main 上的损坏清单原样。对应规格：SPEC-05（检查只读 + 不静默放行的安全侧口径；损坏清单的预期 README 未定义，本用例按实现的 fail-closed 行为固定）。观测：检查弹窗 `#bldPublishWrap .bld-rel-checks li` 各行文本、请求账本、`git show refs/heads/main:package.json`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testPrecheckFailsClosedWhenMainManifestIsBrokenJson"
}
```

##### SC-07 发布检查对干净 main 放行且不受 dev 联调影响

main 清单干净（devDependencies 为精确版本 eslint），dev 分支提交带 `file:` 联调依赖（不合入）。点击发布执行真实检查。预期：检查弹窗落定「检查已全部通过」，检查项「main 本地依赖」存在且 ✓；独立观测 main 清单四分组无本地协议、dev 工作区联调依赖原样保留；零 `/start` 请求（等待人工二次确认，不自动发布）。对应规格：SPEC-05 通过口径 + SPEC-02 dev 联调不受限。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration"
}
```

##### SC-08 发布检查对无 package.json 项目放行

项目只有九份发布文档、无 `package.json`（非 Node 项目）。预期：检查项「main 本地依赖」存在、✓ 且如实标注「无 package.json」；零 `/start` 请求。对应规格：SPEC-05（无清单如实放行）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testPrecheckPassesForProjectWithoutPackageJson"
}
```

#### 异常流程

##### SC-09 发布检查发现 main 本地依赖并不放行

main 基线 devDependencies 带 `file:` 依赖（漏入形态），点击发布执行真实检查。预期：弹窗落定「检查未通过」；检查项「main 本地依赖」✕ 行列出分组/包名/原始 spec 与「正式/精确版本」指引；零 `/plan`、零 `/start`（不读取发布计划、不进入发布），版本记录无发布确认；独立观测 main 清单污染原样（检查只读）。对应规格：SPEC-05 报警口径。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testPrecheckBlocksWhenMainManifestHasLocalDep"
}
```

##### SC-11 发布检查不通过明细给出完整替换指引

main 基线 devDependencies 带 `file:` 依赖（漏入形态），点击发布执行真实检查。预期：「main 本地依赖」✕ 行明细含「条目编号」与「重新添加」——替换提交的主题末尾带条目编号，并在版本计划里关联该条目、合并入 main 后，再重新执行发布检查；零 `/plan`、零 `/start`（不读取发布计划、不进入发布）。对应规格：SPEC-05（明细含完整替换指引，与合并拦截共用同一段指引）；输入：内存 main 基线污染清单、九份发布文档；观测：检查弹窗 `#bldPublishWrap .bld-rel-checks li` 各行文本、请求账本。本轮登记为红灯：现有明细同样只写到「提交后重新合并或重新检查」。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs",
  "method": "testPrecheckDetailGuidesReassociationBeforeRecheck"
}
```

---

执行命令（实现轮把 SC-10、SC-11 转绿后，全文件应为 11 绿）：

- `npx eslint scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs --max-warnings 0`
- `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`
- 本轮新增两例单独复跑：`node --test --test-name-pattern="重新关联后重试的完整指引|完整替换指引" scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`
- 关联回归：`node --test scripts/tests/ui/build/build-publish.test.mjs scripts/tests/ui/build/build-merge-snapshot.test.mjs`
