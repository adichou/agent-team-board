# BUG-20261218-007 合回后全量测试 3 处红灯：lint 配置归类例外、断言校准与技能文档残留单号

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:23:29.805Z

## 问题现象

本轮多项条目合回 fix-timer（dev）后，全量测试出现红灯；对应修复已经写在主工作区里但没有任何条目收纳、无法随收口提交进 dev。登记时人工列出 3 处红灯；分析轮在条目工作区实跑核实，**实际为 4 处，且互相印证为同一批引入**——第 4 处与第 2 处同根因（同一行为改版漏同步的另一个用例文件），主工作区带修复状态下实测仍然红，说明既有修复清单不完整：

1. **release-diff-rules-req-20261216-018 SC-07「未声明 atb-lintest 时 lint 配置不进配置变更」红灯**。引入点：BUG-20261217-024（提交 47e7fa50e）把 BUG-20261217-023 确认的共享配置扩展名清单加进 scripts/lib/release-inspect.mjs 的共享规则，.atb-lintest.yml 与 .swiftlint.yml 被无条件按扩展名归入配置变更，违背 REQ-20261216-018 SPEC-04（未声明 atb-lintest 依赖时这两个 lint 配置不计入配置变更）。修复方向（已写在主工作区，约 10 行）：在共享规则中为这两个 lint 配置留 SPEC-04 例外；清单声明 atb-lintest 依赖时仍由 Swift 精确规则计入（SC-06 口径不变）。
2. **release-diff-rules-req-20261216-018 SC-13「旧白名单路径不再默认归类」红灯**。引入点：同上（BUG-20261217-024）。hooks/hooks.json 与 .claude-plugin/plugin.json 是 .json，按已确认的共享扩展名清单进配置变更分组；该用例仍按 REQ-20261216-018 SPEC-09 删白名单时的旧口径断言「六个文件都不进三组、全部留在 extra」。修复方向（已写在主工作区，约 22 行，改的是用例期望不是业务代码）：按 BUG-20261217-024 已确认口径校准——.json 进配置是扩展名判定的结果，不是旧路径白名单复活；其余四个非配置扩展名路径的主断言保留。
3. **package.test.mjs SC-PACK-01「打包 skills 文档全文无单号」红灯**（登记文写作「stack-support-doc-packaging-bug-20261217-006 的 SC-PACK-01」；经核实 SC-PACK-01 位于 scripts/tests/config/package.test.mjs，stack-support-doc-packaging-bug-20261217-006.test.mjs 只有 SC-01/SC-02 且为绿）。引入点：BUG-20261217-023 收口时把带完整单号「BUG-20261217-023」的规则表述写回随 npm 包分发的 skills 文档。实测命中 3 个文件各 1～2 行：skills/atb-dev/core.md 第 56 行、skills/atb-req/SKILL.md 第 76 行、skills/atb-req/closeout.md 第 8 行。修复方向（已写在主工作区，合计约 4 行）：改述为不带单号的说明，规则内容逐句保留。
4. **（分析轮新发现）release-diff-bug-20261216-018 SC-01「插件清单改动经手动补充列入配置变更」红灯**。引入点：与第 2 处完全相同（BUG-20261217-024 行为改版未同步该用例）——.codex-plugin/plugin.json 与 .zcode-plugin/plugin.json 同为 .json，按扩展名进配置变更；该用例仍按 SPEC-09 旧口径断言「补充前两份插件清单不进任何分组、留在 extra」。主工作区带上述 5 文件修复状态下实测仍红，即既有修复清单没有覆盖它。修复方向：与 SC-13 同一校准口径修订该用例预期（.json 两份按扩展名进配置变更；手动补充通路与「不串到产品文档 / 公开接口」的断言保留）。此修复尚未写在主工作区，属本单开发阶段动作；是否按此口径纳入本单由人工在接受时确认。

后果：dev 上全量测试常红，合回落账后的「全量复测」无法给出全绿结论；修复散在主工作区未提交，无法随收口提交。

受影响面（反查核实）：被改行为只影响发布清单对比接口（GET /api/build/release-diff）的配置分组判定与打包 skills 文档扫描；共享扩展名清单的另两个使用方（state-guard / worktree 守卫、case-dev-changes 代码检视分类）不受影响——SPEC-04 例外只加在 release-inspect.mjs 的共享规则里，config-scope.mjs 本身不改。

## 复现步骤

环境与前置（均在条目工作区执行，分析轮已实测）：

- 工作区：`/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007`（分支 `atb/BUG-20261218-007`，基线 dev 2e5ad3668——含 BUG-20261217-024 行为改动与 BUG-20261217-023 文档回填，不含本单修复）。
- 依赖装配：工作区内先执行 `npm ci`（按锁文件安装，不改 package.json 与 package-lock.json）。

1. `node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` → 11 过 2 败：SC-07、SC-13 红（SC-06 声明 atb-lintest 场景为绿，佐证例外只影响未声明通路）。
2. `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` → 2 过 1 败：SC-01 红，失败信息显示两份 plugin.json 已进配置变更分组（`{"config":[{"path":".codex-plugin/plugin.json","status":"M"},…]}`）。
3. `node --test scripts/tests/config/package.test.mjs` → 8 过 1 败：SC-PACK-01 红，命中 3 个 skills 文件的完整单号「BUG-20261217-023」（逐文件逐行列出，行号见问题现象第 3 条）。
4. 对照（证明既有修复有效但不完整）：主工作区 `fix-timer` 分支带 5 个文件修复未提交的状态下，`node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs scripts/tests/config/package.test.mjs` → 22 过 0 败；同一状态下 `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` → SC-01 仍红。即第 1～3 处修复有效、第 4 处未修。
5. 全量复测：工作区内 `npm test`（2250 例）——本单 4 处红灯两次实跑全部在列；另有 1 处与本单无关的既有失败（cron-idle-catchup-stop-bug-20261212-008 的定时器用例，`liteTimer.t_pendingCount` API 不匹配，主工作区带修复同样红）与 1 例并行负载偶发（SC-REQ-LIST-04，单跑全绿），清单与定性见本单 test-cases.md「红灯与执行事实」「遗留与建议」节。

## 预期行为

修复经认领后随本单收口提交进 dev；不改 lint 规则、配置或忽略项，不放松断言意图。总验收：`npm run lint` 0 错 0 警；上列三个测试文件全部通过；`npm test` 全量不再出现本单 4 处红灯（全量基线与无关失败的定性见本单 test-cases.md「红灯与执行事实」「遗留与建议」节）。各项预期与验收条件如下。

- **EXPECT-01 未声明 atb-lintest 依赖时，lint 配置不进配置变更（恢复 REQ-20261216-018 SPEC-04 口径）**：修复位置 scripts/lib/release-inspect.mjs 的 f_stackRules 共享配置扩展名规则（约 10 行）。清单不含 atb-lintest 依赖时，dev 相对 main 新增的 .atb-lintest.yml 与 .swiftlint.yml 不进配置变更分组、留在 extra 候选（用户需要时可手动补充）；清单声明 atb-lintest 依赖时仍由 Swift 精确规则计入配置变更（SC-06 行为不变）。异常与边界：共享扩展名清单对其他扩展名（.json / .yaml / .toml 等）的归类不变，密钥排除模式（.env* / *.pem / *.key / *credential*）优先级不变，子目录同名文件同样受例外约束（按路径段匹配）；config-scope.mjs 的另两个使用方（state-guard / worktree 守卫、case-dev-changes 代码检视分类）行为不变。验收条件：SC-07 通过；SC-06 与 release-diff-config-scope-bug-20261217-024 全部三例保持绿（登记轮实测 3 过 0 败）。
- **EXPECT-02 旧白名单路径用例按 BUG-20261217-024 已确认口径校准（两处，同一校准规则）**：校准口径——.json 文件进配置变更分组是共享扩展名清单按扩展名判定的结果（BUG-20261217-023 确认、BUG-20261217-024 落地），不是旧路径白名单复活；REQ-20261216-018 SPEC-09「旧白名单路径不再按路径默认归类」的主断言保留——非配置扩展名的旧白名单路径仍不得进三组、留在 extra；改的是用例期望、业务行为不改，修订依据在用例注释与本单 test-cases.md 留痕。校准点 1：scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs SC-13（约 22 行）——hooks/hooks.json 与 .claude-plugin/plugin.json 按 .json 扩展名进配置变更，commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、API-bin.md 四个非配置扩展名路径的否定断言与 extra 断言保留。校准点 2（登记轮新发现）：scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs SC-01——.codex-plugin/plugin.json 与 .zcode-plugin/plugin.json 按 .json 扩展名进配置变更（预期 1 由「补充前不进任何分组」校准为「补充前已按扩展名进配置变更」），手动补充后仍列配置变更、不串到产品文档 / 公开接口的断言保留。验收条件：两处校准后 SC-13 与 SC-01 通过；断言意图不放松（否定断言、extra 断言、手动补充通路断言按校准口径保留，不得整体删除）。
- **EXPECT-03 打包 skills 文档全文无完整单号（SC-PACK-01 守护恢复绿）**：修复位置 skills/atb-dev/core.md（1 行）、skills/atb-req/SKILL.md（1 行）、skills/atb-req/closeout.md（2 行）——正文完整单号「BUG-20261217-023」改述为不带单号的说明（如「单号见仓库侧条目文档」）。约束：只去单号、不删规则内容——「文档与配置通道」的适用范围（工作区内持锁 / 主仓内）、主题与 pathspec 合规要求、疑似密钥排除、`skills/` 与 `scripts/` 仍按受保护源码处理等表述逐句保留，防整段删除式假修复（与 SC-PACK-01 扫描口径一致：完整编号 REQ-/BUG- + 8 位日期 + 3 位序号才算命中，占位写法不误伤）。验收条件：SC-PACK-01 通过（含扫描覆盖全部打包 skills 文件的前置断言）；随包分发的四个 skills 目录全文无完整单号。

### 界面设计

#### 界面展示

不涉及界面改动：三处修复分别落在服务端归类规则、既有用例期望校准与技能文档措辞，页面布局与交互不变，无 UI 用例，不设 ui-demo.html。
