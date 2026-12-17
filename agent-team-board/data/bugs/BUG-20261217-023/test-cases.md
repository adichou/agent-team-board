# 用例 — BUG-20261217-023 业务项目中 Agent 无法提交根目录需求相关文档与 SKILL 文档

本单用例验证两件事：业务项目（`package.json` name 不是 `agent-team-board`）里，文档与配置能按「位置」口径提交与收口（守卫放行 + 归组进 dev）；疑似密钥文件在提交与收口两处都被排除。规格清单见 README「规格清单」节，根因与方案见 design.md。

## 用例统计

- 总数：6 条（SC-01～SC-06），全部为真实行为用例（红灯，随开发实现转绿）。
- 规格维度分布：
  - SPEC-01：SC-01，1 条
  - SPEC-02：SC-02、SC-03，2 条
  - SPEC-03：SC-03、SC-06，2 条
  - SPEC-05：SC-01（锁与形态对照断言并入放行用例）、SC-02、SC-03，3 条
  - SPEC-06：SC-04，1 条
  - SPEC-07：SC-06，1 条
  - SPEC-08：SC-05，1 条（技能文档正文随开发同步，由代码检视核对）
- 涉及测试文件：
  - `scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs`（SC-01～SC-05，守卫裁决与提交落盘）
  - `scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs`（SC-06，收口归组）
- 执行命令：
  - `node --test scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs`
  - `node --test scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs`
- 用例影响（2026-12-18 分析登记）：
  - 新增 6 条：见上。写入口径（SPEC-02 内）无独立红灯：业务项目工作区写入按现行 fail-open 已放行，本单无行为变化；atb 本仓写入口径由既有用例 `root-doc-guard-req-20261216-001` SC-02 守护，实现后复跑核对。
  - 既有用例核对（改动入口反查）：`state-guard.mjs` 的仓库识别（`f_worktreeHitOf`）与文档判定（`PRODUCT_ROOT_DOC_RE`、`f_pathspecIsWorktreeProductDoc`）、`worktree.mjs` 的收口分组（`f_groupChangedPaths`、`f_isProductRootDocName`）被 `root-doc-guard-req-20261216-001`（SC-01～SC-05）、`worktree-guard-req-20261125-005`、`root-doc-closeout-req-20261213-003`、`root-doc-closeout-req-20261216-001`（SC-06/SC-07）、`worktree-main-guard-*` 系列引用。受影响方向：这些用例断言的是 atb 本仓（`agent-team-board` 名单）行为，本单方案明确 atb 本仓行为不变，预期不受影响；业务项目新行为由本单新用例覆盖。开发实现后须全量复跑以上文件核对，不受影响者不得改动。
  - 用例修订（2026-12-18 续分析，续 runId run-20261218-042940-fdba）：上一轮停放续跑时 SC-01、SC-05 红灯，核实均为用例自身缺陷而非行为红灯——SC-01 预期 1 的真实提交已消费 README.md 的未提交改动，无锁对照段断言「改动保持未提交」前没有重新改动文件，观测面为空导致误报；SC-05 注释前提是「无锁」，但 `f_claim` 建锁后未调 `f_clearLocks()` 就发起提交，守卫因锁在效放行导致前提断言失败。两处已修订用例（修订后 SC-01 在对照段前重新改动 README.md，SC-05 在前提提交前清锁），行为断言口径未变。修订后 6 例全部通过、lint 0 错误 0 警告（实现已在停放现场，故无红灯；本单行为由 6 例全量断言覆盖）。

## 具体用例

### SPEC-01 仓库识别改用看板凭据

仓库识别改用看板凭据：项目根下存在 `agent-team-board/data` 或 `agent-team-board/runtime`，且工作区登记记录了该工作区路径与本条目编号时，工作区逻辑（写入判定与工作区文档提交通道）生效；不再要求 `package.json` 的 `name` 等于 `agent-team-board`。atb 自身仓库行为不变。

##### SC-01 业务项目工作区内持锁合规提交根目录文档放行

业务项目（清单 `name=litenvi-node`）认领出的独立工作区内，持本单认领锁、主题合规、pathspec 限定 `README.md` 时，守卫放行且提交真实落盘到工作分支；对照段：无锁提交拦截且原因说明需该条目认领锁，pathspec 混入源码拦截。红灯原因（2026-12-18 实测）：现行实现按清单名识别仓库，业务项目工作区提交一律拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testBusinessWorktreeDocCommit"
}
```

### SPEC-02 文档与配置按位置判定

文档与配置按位置判定：放行范围为仓库内任意位置的 `.md` 文件与常见配置文件（扩展名 `.json`、`.yaml`/`.yml`、`.toml`、`.ini`/`.cfg`/`.conf`、`.xml`/`.plist`、`.properties`、`.editorconfig`），唯一排除 `agent-team-board/` 目录全部内容；工作区内这些文件写入无需认领锁（业务项目工作区写入按现行 fail-open 已放行，本单无行为变化；源码写入防护失效人工已确认本单不处理）；atb 本仓的 `skills/`、`scripts/` 仍按受保护源码处理。

##### SC-02 工作区内子目录文档与 SKILL 文档按位置放行

工作区内 `skills/litenvi-node-use/SKILL.md` 与 `docs/api.md` 各有改动，持锁合规提交均放行（按位置判定，不再限根目录第一层名单）；对照段：`scripts/lib/util.mjs` 源码提交照旧拦截。红灯原因：现行实现只认工作区第一层产品文档名单，SKILL 文档与子目录文档一律拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testPositionScopeDocCommit"
}
```

##### SC-03 工作区内配置文件放行、疑似密钥文件强制排除

主分组见 SPEC-03（同一用例覆盖本规格的配置扩展名白名单段）：`config/settings.yaml` 与 `package.json` 持锁合规提交放行。红灯原因：现行实现没有配置文件通道，YAML 与 package.json 提交一律拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testConfigAllowedSecretsExcluded"
}
```

### SPEC-03 疑似密钥文件强制排除

疑似密钥文件强制排除：文件名（basename，按文件名判定、不做目录逐级匹配）命中 `.env*`、`*.pem`、`*.key` 或含 `credential` 子串的文件，即使扩展名在配置白名单内也排除——提交不放行、收口不进 doc 组；排除优先于扩展名白名单（人工确认 2026-12-18）。

##### SC-03 工作区内配置文件放行、疑似密钥文件强制排除

`config/settings.yaml` 与 `package.json` 持锁合规提交放行（配置扩展名白名单，含人工确认放开的 `package.json`）；`.env`（`.env*` 前缀通配）、`server.key`、`cert.pem`（后缀通配）、`db-credentials.json`（含 `credential` 子串、扩展名在白名单内）四份疑似密钥文件按文件名排除，持锁提交仍拦截且改动保持未提交。收口侧排除由 SC-06 一并断言（doc 组提交不含 server.key）。红灯原因：现行实现没有配置文件通道，YAML 与 package.json 提交一律拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testConfigAllowedSecretsExcluded"
}
```

### SPEC-05 工作区合规提交

工作区合规提交：持本单未过期认领锁、主题符合「类型: 描述 单号」、命令带 pathspec 且 pathspec 全为 SPEC-02/03 范围内的文档与配置时放行，提交落工作分支；无锁、过期锁、别的条目的锁、pathspec 混入源码或 `agent-team-board/` 路径、无 pathspec、glob 元字符、magic 前缀、主题缺单号均拦截。

##### SC-01 业务项目工作区内持锁合规提交根目录文档放行

主分组见 SPEC-01（同一用例承担锁条件与形态对照断言：无锁拦截且原因点名认领锁、混入源码拦截）；过期锁与别的条目的锁形态由既有用例 `root-doc-guard-req-20261216-001` SC-05 的同构断言守护，本单实现后复跑核对。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testBusinessWorktreeDocCommit"
}
```

### SPEC-06 主仓合规提交

主仓合规提交：业务项目主仓内主题合规、pathspec 全为 SPEC-02/03 范围内文档与配置的提交放行，不要求认领锁；不可放行形态与 SPEC-05 同口径拦截。

##### SC-04 业务项目主仓文档合规提交放行

业务项目主仓内 `README.md` 有未提交改动、无认领锁，主题合规、pathspec 限定文档时守卫放行且提交真实落盘；对照段：pathspec 混入源码、主题缺单号两种形态照旧拦截。守卫副本放在独立插件目录（模拟插件缓存安装位置），插件根不等于仓库根。红灯原因：现行主仓通道按插件根第一层判定，业务项目主仓提交一律拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testMainRepoDocCommitAllowed"
}
```

### SPEC-07 收口归组

收口归组：工作分支上已提交并符合 SPEC-02/03 范围的文档与配置随收口 doc 组进 dev，主仓不再留下未提交遗留；疑似密钥文件不进 doc 组；README 里 `<!-- atb:root-docs … -->` 显式登记但上报时仍未提交的根文档按现行口径随收口提交（登记通道保留，人工确认 2026-12-18）；未提交未登记的根文档照旧带回主仓。

##### SC-06 已提交的子目录文档、SKILL 文档与配置随收口 doc 组进 dev

业务项目工作分支上已合规提交的 `skills/litenvi-node-use/SKILL.md`、`docs/api.md`、`config/settings.yaml` 随上报收口进入 dev 的 doc 组提交（主题 `doc:` 开头）；疑似密钥文件不出现在本单 doc 组提交里；主仓无这些文件的未提交遗留。登记未提交根文档照旧随收口的行为由既有用例 `root-doc-closeout-req-20261213-003` 守护，实现后复跑核对。红灯原因（2026-12-18 实测）：现行分组把它们归入业务组（主题 `feat:`），不在 doc 组。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/doc-config-closeout-bug-20261217-023.test.mjs",
  "method": "testDocConfigCloseoutDocGroup"
}
```

### SPEC-08 提示与技能文档同步

提示与技能文档同步：守卫拦截提示写明按位置的文档提交通道做法，Agent 照提示即可提交文档；`closeout.md`、`atb-dev/core.md`、`atb-req/SKILL.md` 与实际行为一致。本单只改命令行提示与收口/守卫行为，无看板界面改动（人工确认 2026-12-18）。

##### SC-05 拦截提示写明文档与配置的提交通道

无锁对工作区文档发起提交被拦截时，拦截原因应写明文档与配置可经通道提交（提示含「配置」口径），Agent 照提示即可找到合规做法。技能文档正文一致性随开发同步修改、由代码检视核对，不单设用例。红灯原因：现行提示只提「产品文档」，无配置口径。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testHintMentionsConfigScope"
}
```
