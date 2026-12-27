# 测试用例 — REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0（清单、锁文件、登记键同步，并修订冻结旧版本的用例）

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数：本轮新登记 4 个具名红灯用例（SC-01、SC-02、SC-03、SC-06，对应 README「规格」SPEC-01～SPEC-03、SPEC-06），经 code-ref-js 引用块登记；升级合入前全部断言红灯（清单与锁文件仍为 1.3.0、1.3.0 工厂无范围政策接线），升级合入后转绿。SPEC-05 为既有用例修订（4 个用例的冻结断言随升级改 1.4.0，修订后合入前红灯、合入后转绿），SPEC-04 豁免专用用例（见该节说明）。场景登记说明：本单是「依赖声明升级」面条目，六个规格各对应可执行验收口径，无独立场景登记节。
- 文件与形态（均为 config 分区约定守护文件；分区守护名口径下不另建文件，参照 REQ-20261217-001 先例并入既有约定文件）：
  - `scripts/tests/config/package.test.mjs`：SC-01、SC-02、SC-03（本轮新增）与 SPEC-05 修订的既有用例（`REGISTERED_VERSION` 常量修订影响 3 例、REQ-20261217-001 字面断言修订 1 例）。
  - `scripts/tests/config/eslint.config.test.mjs`：SC-06（本轮新增，浮动版本范围拦截接线与探针）。
- 执行命令（在条目工作区执行；分析时实测红绿分布如下，升级合入后全部转绿）：
  - `node --test scripts/tests/config/package.test.mjs`——分析时现状：8 过 7 红。红 = SC-01 / SC-02 / SC-03（本轮新登记）+ 「清单生态依赖只写 npm 精确正式版本」「锁文件没有本地链接残留且与清单一致」「清单登记键含五部分约定内容」「REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本」（SPEC-05 修订后按断言红灯）；其余 8 例绿（含「清单登记与真实依赖字段保持一致」「SC-04 生态依赖锁形态与清单写法一致」——它们不冻结版本，实测不受影响）。
  - `node --test scripts/tests/config/eslint.config.test.mjs`——分析时现状：40 过 3 红。红 = SC-06（本轮新登记，ERR_ASSERTION）+ REQ-20261215-007 SC-01 / SC-02（该单登记的红灯用例，依赖升级后按其设计转绿——已用 npm 1.4.0 配置实测探针报 missingElements，升级合入即绿）；其余 40 例绿（含 REQ-20261215-007 SC-03 镜像扫描——存量整改已合入，与插件版本无关）。
  - lint 校验：`npm run lint`（0 错误 0 警告，分析时已实测通过；另用 npm 版 1.4.0 插件按本仓配置对本仓 727 个受管文件做升级预演 lint，同为 0 错误 0 警告）。
- 规格维度对应：
  - SPEC-01（清单声明升级）：SC-01
  - SPEC-02（登记键同步）：SC-02
  - SPEC-03（锁文件一致且无本地链接残留）：SC-03
  - SPEC-04（全新目录 npm 还原）：豁免专用用例（npm 自身安装行为）
  - SPEC-05（冻结版本的既有用例随升级修订）：SC-05（两个修订后用例的引用）
  - SPEC-06（升级后依赖写法守护持续生效）：SC-06（新增行为）+ 既有守护用例承接说明
- 验证代码口径：以上红绿分布来自条目工作区 `npm ci` 安装的 **npm 版 1.3.0**（清单当前声明）；升级合入后工作区 `npm install <包名>@1.4.0 --save-exact` 换成 npm 版 1.4.0 再全部复跑。不使用主仓本地调试链接（本地目录有未提交改动，内容不一定等于 npm 1.4.0）。

## 用例影响（v2 反查口径：按被改动入口反查全部调用方）

被改动入口：① 本仓 `package.json` 两条生态依赖声明与「//」登记键；② `package-lock.json`；③ atb-eslint-plugin 1.3.0 → 1.4.0（生效 lint 配置产出变化）；④ litenvi-node 1.3.0 → 1.4.0（lite 门面运行时行为）。对每个入口反查全部调用方如下（登记人点名的 5 个文件逐个核实，另把全仓出现 1.3.0 的测试文件补齐到 11 个逐一核查）：

| 测试文件 | 1.3.0 出现处 / 相关入口 | 是否受影响 | 核查依据与动作 |
| --- | --- | --- | --- |
| `scripts/tests/config/package.test.mjs` | `REGISTERED_VERSION = '1.3.0'`（第 71 行）被 3 例引用；REQ-20261217-001 SPEC-01 用例字面断言 1.3.0 | 受影响（已修订） | 常量改为 `1.4.0`（注释补 REQ-20261226-006）；REQ-20261217-001 用例断言与登记键行改 1.4.0；断言不删弱。修订后 4 例合入前红、合入后绿，实测红灯形态为 ERR_ASSERTION。另并入本单 SC-01～SC-03 新用例 |
| `scripts/tests/config/eslint.config.test.mjs` | 注释 10 处提及 1.3.0（全局定时器规则出处、四要素检查「当前依赖 1.3.0 无逐项检查 → 红灯」等） | 断言不受影响；过时注释已更新；本单新增 SC-06 | REQ-20261215-007 SC-01 / SC-02 探针断言按升级后行为写（用 npm 1.4.0 配置实测探针报 missingElements，升级合入即绿，属该单设计预期）；SC-03 镜像扫描用本仓自产镜像规则与插件版本无关，实测绿；「根配置启用测试注释编号」已在该单按 referencesDir 兼容修订；其余 38 例实测绿（升级预演 lint 全绿佐证）。已把 REQ-20261215-007 组注释与 SC-01 / SC-02 注释里的「当前依赖 1.3.0 → 红灯」改为历史描述（不改断言） |
| `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` | 第 214、233 行 `noTs` 样例清单对象 | 不受影响 | 用例自建假项目清单写入内存卷假项目（注释明言「不照抄本仓清单」），1.3.0 只是样例值；断言对象是 refine 技术栈门槛的路由与提示文案，与版本数值无关，实测该文件全绿 |
| `scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` | 第 145～146 行假项目清单 | 不受影响 | 同上：夹具自建清单（「假项目清单自建，不照抄本仓清单」），断言技术栈不一致检测逻辑，与版本数值无关 |
| `scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs` | 第 119～120 行假项目清单 | 不受影响 | 同上 |
| `scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs` | 第 152～153 行假项目清单 | 不受影响 | 同上 |
| `scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs` | 第 56～57、74 行合成登记键与夹具清单 | 不受影响 | `f_registryNote` / `f_devManifest` 合成假项目夹具写入内存卷，不读本仓真实清单与登记键；断言对象是收口守卫对工作区改写的核对逻辑，与版本数值无关。其夹具方法名 `testManifestRegistryMatchesRealDependencies` 只是字符串常量（写在假项目的夹具用例源码），不是对本仓用例的调用 |
| `scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` | 第 451 行注释「被插件 1.3.0 全局定时器规则拦截」 | 不受影响 | 历史注释描述规则引入版本（1.3.0 引入是事实，1.4.0 规则仍在），不冻结依赖版本，断言不变 |
| `scripts/tests/ui/requirements/source-only-line-stats-bug-20261217-002.test.mjs` | 第 159 行夹具 `"left-pad": "1.3.0"` | 不受影响 | 第三方包样例夹具（统计行数演示数据），与本仓生态依赖无关 |
| `scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs` | 第 78 行注释「被插件 1.3.0 全局定时器规则拦截」 | 不受影响 | 同 worktree-reverify：历史注释，断言不变 |
| `scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs` | 第 137 行 `minimumVersion = 1.3.0;` | 不受影响 | Xcode 工程文件内容样例字符串（XcodeProj 构建夹具），与 npm 依赖无关 |
| REQ-20261215-007 用例组（SC-01 / SC-02 / SC-03，eslint.config.test.mjs） | 入口④：插件升级开启四要素逐项检查 | 受影响（预期内转绿，不修订断言） | SC-01 / SC-02 为该单登记的红灯用例，设计即「升级依赖即开启检查」；已用 npm 1.4.0 配置实测探针按预期报错。SC-03 镜像扫描与插件版本无关，实测绿。三个用例的过时注释已随本单更新为历史描述 |
| BUG-20261222-002 SC-01（eslint.config.test.mjs） | 入口③：工厂镜像产出随升级变化 | 不受影响（实测绿） | 该用例比较「根配置去掉自有追加 vs 同选项工厂产出」，升级后两边同步为 1.4.0 产出，比较结果不变；当前实测该用例为 ok（豁免集合已含清单一致性块），升级合入后须复跑确认仍绿 |
| 全仓其余用例（litenvi 门面消费方） | 入口④：litenvi-node 1.4.0 运行时 | 不受影响 | 1.4.0 无移除项、无破坏性运行时变更（CHANGELOG 核对）；开发阶段升级合入后跑 `npm test` 全量回归确认 |

## 具体用例

### SPEC-01 清单声明升级

规格原文：**SPEC-01 清单声明升级**：前置为本仓 dev 检出的条目工作区、清单两条生态依赖当前为 1.3.0。执行 `npm install litenvi-node@1.4.0 --save-exact` 与 `npm install atb-eslint-plugin@1.4.0 --save-exact`（先 `npm view` 核对版本已发布；不得只手改清单再跑裸 `npm install`——平级目录包版本号与清单相同时裸安装会保留本地链接）后，`package.json` 的 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 都精确等于 `1.4.0`：纯 x.y.z，不带 `^`、`~`、`latest`，不是 `file:` / `link:` 写法。验收条件：读真实清单断言两条声明逐字为 `1.4.0`（SC-01）。

##### SC-01 清单两条生态依赖升级到 1.4.0 精确写法

用例说明：读仓库真实 `package.json`，断言 `dependencies.litenvi-node` 与 `devDependencies.atb-eslint-plugin` 逐字等于 `1.4.0`。升级合入前红灯（当前两条为 1.3.0），合入后转绿；写法漂移（^ / ~ / latest / file: / link:）任一形态都会使断言失败。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestEcosystemDepsUpgradeToExact140"
}
```

### SPEC-02 登记键同步

规格原文：**SPEC-02 登记键同步**：`package.json` 顶层「//」登记键仍是合法 JSON 里的字符串（换行转义 `\n` 完好），「当前写法登记」两行改为 `devDependencies.atb-eslint-plugin=1.4.0` 与 `dependencies.litenvi-node=1.4.0`，与真实依赖分组逐字相同——只改登记不改清单、或只改清单不改登记都不合格。验收条件：读真实清单与登记键逐字核对（SC-02）；登记与真实不一致时既有守护「清单登记与真实依赖字段保持一致」报红。

##### SC-02 登记键当前写法登记两行同步为 1.4.0

用例说明：读仓库真实清单与「//」登记键，断言登记键是字符串、恰含两行 1.4.0 写法登记，且真实分组声明与登记行逐字相同。登记与清单任何一侧漏改都会红灯；既有守护用例「清单登记与真实依赖字段保持一致」（不冻结版本、只核对一致性，实测不受升级影响）作为第二道防线常驻。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testRegistryKeyNotesUpgradeTo140"
}
```

### SPEC-03 锁文件一致且无本地链接残留

规格原文：**SPEC-03 锁文件一致且无本地链接残留**：`package-lock.json` 中 `packages[""]` 的两条生态依赖声明与 `package.json` 逐字一致（1.4.0）；顶层 `node_modules/litenvi-node`、`node_modules/atb-eslint-plugin` 条目版本为 1.4.0 且不是 link 条目、`resolved` 指向注册表；`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；插件自带的嵌套 `node_modules/atb-eslint-plugin/node_modules/litenvi-node` 1.2.0 保留，不算残留。验收条件：读真实锁文件与清单互证（SC-03）。

##### SC-03 锁文件生态依赖条目升级到 1.4.0 且无本地链接残留

用例说明：读仓库真实 `package-lock.json` 与 `package.json`，先断言清单两条声明为 1.4.0（基准），再断言锁根声明与清单逐字一致、顶层两个生态包条目为 1.4.0 的 npm 安装条目（非 link、resolved 指向注册表），最后断言锁内无 `../` 键与 `link: true` 条目。嵌套的插件私有依赖条目不在断言范围（其保留不属残留）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testLockfileEcosystemEntriesUpgradeTo140"
}
```

### SPEC-04 全新目录 npm 还原

规格原文：**SPEC-04 全新目录 npm 还原**：在全新目录对本仓执行 `npm ci` 能成功，装上的两个包是 npm 上的 1.4.0（普通目录，不是链接；核对方法：`ls -ld node_modules/<包名>` 显示普通目录而非 `->` 链接）。此条由开发阶段在真实环境执行并留痕，不写自动用例（理由见 SC-04 豁免说明）。

##### SC-04 全新目录 npm 还原

用例说明：`npm ci` 的真实安装执行属 npm 自身的安装行为，不在本仓常规入口覆盖范围，由开发阶段在全新目录真实执行并在 test-report.md 留痕；其可静态核验的还原前提由自动用例承接——锁文件里两个生态包条目是注册表安装实体（`resolved` 指向 https 注册表、非 link 节点、版本 1.4.0），全新目录 `npm ci` 按锁还原即得到 npm 版 1.4.0 普通目录。该前提由 SC-03 的用例断言（本规格复用同一用例，SC-03 是它的主分组）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testLockfileEcosystemEntriesUpgradeTo140"
}
```

豁免专用用例：npm ci 全新目录还原安装属 npm 自身的安装行为，不在本仓常规入口覆盖范围（本仓测试约定：经 `i_createMockAgent` / 页面 / 约定守护入口驱动，npm 发布与安装行为不在其列）；由开发阶段在条目工作区与全新目录真实执行、在 test-report.md 留痕，人工按验收标准核对。

### SPEC-05 冻结版本的既有用例随升级修订

规格原文：**SPEC-05 冻结版本的既有用例随升级修订**：`scripts/tests/config/package.test.mjs` 里冻结 1.3.0 的断言随升级同步修订为 1.4.0——`REGISTERED_VERSION` 常量（被「清单生态依赖只写 npm 精确正式版本」「锁文件没有本地链接残留且与清单一致」「清单登记键含五部分约定内容」三个用例引用）与 REQ-20261217-001 SPEC-01 用例的字面断言（`devDependencies.atb-eslint-plugin` 与登记键行）都改为 1.4.0，断言不删弱；修订后这四个用例在清单升级合入前红灯、合入后转绿。

##### SC-05 修订后的冻结断言随清单升级转绿

用例说明：以下两个用例是 SPEC-05 修订的代表载体——前者经 `REGISTERED_VERSION` 常量核对清单生态依赖写法与登记表一致（常量修订同时覆盖另外两个引用常量的用例），后者直接核对 REQ-20261217-001 的依赖接入版本断言。修订后（断言 1.4.0）在清单升级合入前按断言红灯（分析时实测：package.test.mjs 第 4、5、6、11 例 not ok），合入后转绿；断言未删弱，仅版本期望随登记表口径修订（先例：REQ-20261214-014、REQ-20261217-001）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestEcosystemDependenciesUseNpmExactVersions"
}
```

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_依赖接入含页面全局写入检查的插件版本"
}
```

### SPEC-06 升级后依赖写法守护持续生效

规格原文：**SPEC-06 升级后依赖写法守护持续生效**：升级到 1.4.0 后，清单生态依赖的写法约束不变且增强——①写法仍只允许 npm 精确正式版本：`^` / `~` 浮动范围被 1.4.0 工厂默认接线的 `package-json/restrict-dependency-ranges`（pin）以 error 拦下（1.3.0 无此接线，升级后生效），`latest` 等 dist-tag 仍由 `atb/no-loose-dependency-specs` 报告，`file:` / `link:` 本地写法被既有守护拒绝合并（清单生态依赖只写 npm 精确正式版本）；②锁形态守护持续：锁内残留本地链接、清单与锁不一致会被既有用例报红（锁文件没有本地链接残留且与清单一致、SC-04 生态依赖锁形态与清单写法一致），登记过期会被「清单登记与真实依赖字段保持一致」报红。①是本单新增行为，以生效配置接线断言与浮动范围探针验证（SC-06）；②由既有用例承接，升级合入后须全部继续通过。

##### SC-06 清单浮动版本范围被生效配置拦截

用例说明：①的新增行为用例——读仓库真实生效配置，断言 `package-json/restrict-dependency-ranges` 以 error 接线；再用真实引擎按仓库配置对两份清单探针（字符串夹具，不落盘）lint：浮动范围 `^1.3.0` 恰被该规则拦下、精确版本 `1.3.0` 基线零该规则诊断。1.3.0 工厂无此接线，升级合入前红灯（分析时实测 ERR_ASSERTION），合入后转绿。②的既有守护（「清单生态依赖只写 npm 精确正式版本」对 file:/link: 的拒绝、「锁文件没有本地链接残留且与清单一致」「SC-04 生态依赖锁形态与清单写法一致」「清单登记与真实依赖字段保持一致」）不冻结版本、升级合入后继续通过，实测不受影响，不重复登记引用。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "testFloatingDependencyRangeRejectedByEffectiveConfig"
}
```
