# 测试用例 — REQ-20261106-003 版本发布时，针对jis 项目，在 main 分支将 package.json 中的依赖引用从本地改为 npm 版本

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

共 **5** 个用例，全部是对真实清单与锁文件断言的配置守护用例（config 分区）：读取仓库根 `package.json` 与 `package-lock.json`，断言「dev 与 main 只有一种依赖写法」的登记约定——生态依赖写 npm 精确正式版本、锁文件无本地链接残留、顶层 `"//"` 登记键写全五部分约定并与真实字段逐字一致。断言全部留在用例本体（node:assert），四个 helper 只做读取、解析和收集。

### 本轮为什么全部重写用例（第二轮规格变化）

用户在 2026-12-09 改变了做法：不再「dev 清单写本地链接、发布前切换成 npm 写法」，而是 **dev 与 main 的 `package.json` 完全一样，都写 npm 精确正式版本；本地开发用不写入清单的 `npm install --no-save` 建链接**（见 README 背景「2026-12-09 的决定」）。第一轮确认的用例断言的是旧做法（「开发态 / 发布态」双写法登记），按新规格已不成立——这是规格变化引起的用例修订，不是为了让用例通过而放宽断言；修订依据全部来自 README 本轮规格。修订明细：

| 第一轮用例（已确认） | 实际文件/方法 | 对应规格变化 | 修订动作与替代验证 |
| --- | --- | --- | --- |
| SC-01 清单登记键预置生态依赖的开发态与发布态写法 | package.test.mjs#testManifestRegistersBothDependencyForms | 双写法登记取消：真实依赖分组里生态依赖只允许 npm 精确正式版本 `1.0.0`（SPEC-01） | 重写为本轮 SC-01（断言唯一写法与登记版本，旧断言的精确版本格式检查保留） |
| SC-02 清单登记键含切换到发布态的操作步骤 | package.test.mjs#testManifestRegistrationGuidesReleaseSwitch | 「发布前切换」流程取消；步骤文字改为 SPEC-02 本地链接方法与 SPEC-03 升级五步 | 拆分并入本轮 SC-03（升级五步、404 处置的关键词）与 SC-05（本地链接方法），旧断言的 `npm view`、`--save-exact`、`package-lock.json`、`条目编号` 关键词全部保留在新 SC-03 |
| SC-03 清单登记与真实依赖字段保持一致 | package.test.mjs#testManifestRegistrationMatchesRealDependencies | 登记格式从「开发态/发布态」两行改为单行 `<分组>.<包名>=<精确正式版本>`（SPEC-01 第②部分） | 重写为本轮 SC-04（唯一写法下与真实字段逐字一致，兼验 SPEC-04「登记不一致会报红」） |
| SC-04 清单登记键用途说明注明约定要素 | package.test.mjs#testManifestRegistrationStatesPurposeTerms | 用途说明并入登记键五部分的第①部分，措辞定为「改依赖时同步维护本键」 | 并入本轮 SC-03 预期 1（两个必备要素断言原样保留） |
| SC-05 清单登记条目组合与本仓登记表一致且无写坏条目 | package.test.mjs#testManifestRegistryMatchesRepositoryTable | 登记表从四条（双形态）改为两行（唯一写法，见 SPEC-01 登记内容） | 重写为本轮 SC-04 预期 1（条目组合恰为两行）与预期 4（写坏行不得静默忽略） |

同文件既有两例（BUG-20261117-001、REQ-20261116-001）断言的 `name`、`bin.atb`、`scripts` 字段与登记键无关，规格不影响它们，保留未动；整文件运行两例仍绿。

### 规格维度与用例分布

| 规格维度（README 编号） | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 登记键：只有一种依赖写法（三仓统一约定） | SC-01、SC-02、SC-03、SC-04 | 4 |
| SPEC-02 本地开发时链接到本地目录 | SC-05 | 1 |
| SPEC-03 升级依赖版本的操作步骤 | 豁免（可自动守护的第 3、4 步由 SC-02、SC-04 覆盖） | 0 |
| SPEC-04 出错时的处置 | 豁免（可自动验证的反馈由 SC-04 与解析失败路径覆盖） | 0 |
| **合计** | | **5** |

### 测试文件与方法

| 测试文件 | 具名方法（用例） | 数量 |
| --- | --- | --- |
| [package.test.mjs](../../../../scripts/tests/config/package.test.mjs) | testManifestEcosystemDependenciesUseNpmExactVersions、testLockfileHasNpmEntriesWithoutLocalLinks、testManifestRegistryKeyHasFiveSections、testManifestRegistryMatchesRealDependencies、testManifestRegistryDocumentsLocalLinking | 5 |

### 测试入口（Node 测试入口分区）

- 文件放在 `scripts/tests/config/`（config 分区），按约定守护名 `package.test.mjs` 守护已登记的清单 `package.json`（根 `eslint.config.mjs` 的 `createConfig` 没有另传 `packageJsonPath`，取默认值）；SC-02 的锁文件核对同样真实读取仓库根 `package-lock.json`，断言以清单读取结果为对照基准（清单与锁不一致时报红）。
- helper 链：用例 → `f_readManifest` / `f_readLockfile`（本文件私有 helper：`fs.t_mock({ exclude: [REAL_ROOT] })` 排除仓库根后，经 `litenvi-node/lite-fs.mjs` 的 `readFileSync` 读取真实文件，`finally` 里 `fs.t_unmock()`）→ `f_registryOf`（纯解析：把登记键拆成条目行，不读文件）、`f_realEntriesOf`（纯收集：取生态包在四个依赖分组里的条目，不读文件）。
- 不涉及页面，没有启动命令与首页。
- 依赖：litenvi-node 0.1.0（项目既有 dependencies 里的精确版本声明）。本轮没有新增依赖，锁文件无变化。

### 本轮实际运行结果（如实记录）

运行位置：条目分析工作区（分支 `atb/REQ-20261106-003`，清单与锁还是第一轮状态：真实分组写着 `devDependencies.atb-eslint-plugin=file:../atb-eslint-plugin`、`dependencies.litenvi-node=0.1.0`，锁文件里两个包都是本地链接，登记键是旧的双写法格式）。

| 命令 | 结果 |
| --- | --- |
| `node --test --test-name-pattern '^(清单生态依赖只写 npm 精确正式版本\|锁文件没有本地链接残留且与清单一致\|清单登记键含五部分约定内容\|清单登记与真实依赖字段保持一致\|清单登记键写明本地开发链接方法与注意事项)$' scripts/tests/config/package.test.mjs`（与回执核验同形的名称过滤） | 5 例全红：全部 `code: 'ERR_ASSERTION'`，stderr 为空，退出码 1。SC-01 红在 atb-eslint-plugin 实际是 `file:../atb-eslint-plugin`、期望 `1.0.0`；SC-02 红在锁文件 `packages` 里有 `../atb-eslint-plugin`、`../litenvi-node` 键；SC-03 红在用途说明没有「改依赖时同步维护本键」（旧文案是「改依赖写法时…」）；SC-04 红在登记条目组合不等于本仓登记表两行（旧格式解析不出条目）；SC-05 红在登记键没有 `npm install --no-save` 命令 |
| `node --test scripts/tests/config/package.test.mjs` | 7 例：既有 2 例绿，本轮 5 例红 |
| `node node_modules/eslint/bin/eslint.js --format json --max-warnings 0 scripts/tests/config/package.test.mjs`（即 `npx eslint … --max-warnings 0`） | 0 错误 0 警告，退出码 0 |

红灯有效性说明：五例断言的都是清单与锁文件的真实内容，红灯全部来自「第二轮约定尚未落进清单」——开发按 README 规格改清单（真实分组写 `1.0.0`、锁文件重装为 npm 条目、登记键写全五部分）后应转绿，不需要改动任何业务源码。登记版本固定断言 `1.0.0`（REGISTERED_VERSION 常量）：将来按 SPEC-03 升级依赖版本时，该常量与 README 登记表在同一提交里一起修订。

### 未覆盖范围（如实登记）

- SPEC-02 命令的真实安装效果（`npm install --no-save` 建链接、清单与锁逐字节不变、`npm ci` 换回 npm 版本）：属 npm 自身行为，已在工作区实测并记入 README 背景实测第 4 条，不写自动化用例；SC-05 只守护登记键里该方法与注意事项的文字齐全。
- SPEC-03 第 1、2、5 步（`npm view` 核对版本、逐包重装、一起提交）：需访问 npm 仓库并改动本仓依赖，是人工操作分支。
- SPEC-04 其余人工分支（依赖包未发布、安装中途失败、锁内残留的处置）；`file:`/`link:` 去合并被拦是 REQ-20261116-003 守护的行为，归对方条目的用例。
- litenvi-node、atb-eslint-plugin 两仓的登记键：不在本仓测试范围，由人工按 SPEC-01 落地后自行核对。

## 具体用例

### SPEC-01 登记键：只有一种依赖写法（三仓统一约定）

> 规格原文：**SPEC-01 登记键：只有一种依赖写法（三仓统一约定）**：前置条件是仓库根目录的 package.json。真实依赖分组里，生态内依赖一律写 npm 的精确正式版本（纯 x.y.z，不带 ^、~、latest），dev 与 main 相同；agent-team-board 登记为 devDependencies.atb-eslint-plugin=1.0.0、dependencies.litenvi-node=1.0.0。顶层 "//" 键（字符串，换行写成 \n，npm 忽略它）记录五部分，缺一不可：①用途说明，写明约定来源单号 REQ-20261106-003、「npm 会忽略本键」「改依赖时同步维护本键」；②当前写法登记，每个生态内依赖独占一行，格式 <分组>.<包名>=<精确正式版本>，真实依赖分组里的写法必须和这里逐字相同；③本地开发链接方法，即 SPEC-02 的命令和注意事项；④升级依赖版本的步骤，即 SPEC-03 的五步；⑤常见报错，即镜像未同步时报 404 的处置（SPEC-04）。结果与副作用：package.json 仍是合法 JSON；加登记键不改变真实依赖分组、锁文件和已安装的依赖。升级依赖时第②部分和真实依赖分组一起改。

#### 正常流程

##### SC-01 清单生态依赖只写 npm 精确正式版本

读取仓库真实 `package.json` 四个依赖分组。预期：atb-eslint-plugin、litenvi-node 各在真实分组里恰有一处登记，写法等于登记表约定的 `1.0.0`，匹配纯 x.y.z（不带 ^、~、dist-tag），且不是 `file:`/`link:` 本地写法。对应规格：SPEC-01（唯一写法与登记版本）；输入：仓库根 package.json；观测：真实依赖分组条目，不调用被测逻辑计算期望值。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestEcosystemDependenciesUseNpmExactVersions"
}
```

##### SC-02 锁文件没有本地链接残留且与清单一致

读取仓库真实 `package-lock.json` 与 `package.json`。预期：锁文件根声明 `packages[""]` 里两个生态依赖的写法与清单逐字一致；`packages` 里没有以 `../` 开头的键、没有 `link: true` 的条目；`node_modules/atb-eslint-plugin`、`node_modules/litenvi-node` 是 npm 安装条目（版本等于 `1.0.0`、`resolved` 是注册表地址）。对应规格：SPEC-01，兼为 SPEC-03 第 3 步核对口径的常驻守护；输入：仓库根 package-lock.json 与 package.json；观测：锁文件条目与清单分组互为对照。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testLockfileHasNpmEntriesWithoutLocalLinks"
}
```

##### SC-03 清单登记键含五部分约定内容

读取仓库真实 `package.json` 顶层 `"//"` 登记键。预期：键是字符串，注明来源单号 REQ-20261106-003、「npm 会忽略本键」「改依赖时同步维护本键」（第①部分）；当前写法登记含 `devDependencies.atb-eslint-plugin=1.0.0` 与 `dependencies.litenvi-node=1.0.0` 两行（第②部分）；本地开发链接方法含 `npm install --no-save ../litenvi-node ../atb-eslint-plugin`（第③部分）；升级步骤含 `npm view`、`npm install <包名>@<精确版本> --save-exact`、`package-lock.json`（第④部分）；常见报错含 `404` 与 `--registry=https://registry.npmjs.org`（第⑤部分）。对应规格：SPEC-01（五部分缺一不可）；观测：登记键全文。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryKeyHasFiveSections"
}
```

##### SC-04 清单登记与真实依赖字段保持一致

读取仓库真实 `package.json` 四个依赖分组与顶层 `"//"` 登记键。预期一：登记条目（按 `<分组>.<包名>=<写法>` 逐行解析）恰好是本仓登记表两行 `dependencies.litenvi-node`、`devDependencies.atb-eslint-plugin`，无多余、错分组、错包条目。预期二：每个生态依赖的真实条目在登记里恰有一行，写法逐字相同——登记过期（登记与真实字段不一致）即报红。预期三：登记条目的写法都是纯 x.y.z 精确正式版本。预期四：以依赖分组名开头的行必须能解析成条目，写坏的登记行不能被静默忽略。对应规格：SPEC-01 第②部分一致性要求，兼验 SPEC-04「登记不一致会报红」；观测：真实依赖分组与登记条目互为对照，不调用被测逻辑计算期望值。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryMatchesRealDependencies"
}
```

### SPEC-02 本地开发时链接到本地目录

> 规格原文：**SPEC-02 本地开发时链接到本地目录**：触发时机是需要联调本地目录里还没发布的依赖代码时；不是必须的步骤，不执行就用 npm 版本。操作是在本仓目录执行 npm install --no-save ../litenvi-node ../atb-eslint-plugin，哪个包需要链接就写哪个包；--no-save 的意思是只装进 node_modules，不写进 package.json 和锁文件。预期 node_modules 里对应的包变成指向本地目录的链接，运行时加载的是本地目录里的文件，本地代码改动立即生效，不需要重新执行命令；package.json 与 package-lock.json 逐字节不变。在本目录执行过 npm ci 或普通的 npm install 后，链接会被换回 npm 版本，需要本地链接就重新执行本命令；核对方法：执行 ls -ld node_modules/<包名>，显示 -> 加一个路径是本地链接，显示普通目录是 npm 安装的版本。前提与限制：本地目录必须先装好它自己的依赖；链接只存在于执行命令的那个目录，别的目录、别的机器、CI 上都是 npm 安装的版本。

#### 正常流程

##### SC-05 清单登记键写明本地开发链接方法与注意事项

读取仓库真实 `package.json` 顶层 `"//"` 登记键。预期：本地开发链接方法写明 `npm install --no-save` 命令与「哪个包需要链接就写哪个包」、清单与锁文件「逐字节不变」、`npm ci` 或普通的 `npm install` 会把链接换回因此需要「重新执行」、`ls -ld node_modules/<包名>` 核对方法、本地目录「先装好它自己的依赖」、「链接只存在于执行命令的那个目录」。命令的真实安装效果属 npm 自身行为，已在工作区实测（README 背景实测第 4 条），本例只守护登记文字齐全。对应规格：SPEC-02；观测：登记键全文。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryDocumentsLocalLinking"
}
```

### SPEC-03 升级依赖版本的操作步骤

> 规格原文：**SPEC-03 升级依赖版本的操作步骤**：触发时机是依赖包发布新版本、本仓需要使用它时，和发布本仓没有绑定关系；先后顺序是依赖包先于使用方发布：litenvi-node → atb-eslint-plugin（它依赖 litenvi-node）→ agent-team-board（依赖两者）。五个步骤：第 1 步核对版本，执行 npm view <包名> versions，确认依赖包已发布所需的正式版本；第 2 步改写法并重装，执行 npm install <包名>@<精确版本> --save-exact，不要只手改清单再跑裸 npm install；第 3 步核对锁文件，检查 package-lock.json：packages 里没有以 ../ 开头的键，没有 link: true 的条目，packages[""] 里的依赖声明与 package.json 一致；第 4 步同步登记，把登记键「当前写法登记」里对应那一行改成新版本；第 5 步提交，package.json 与 package-lock.json 一起提交，提交主题末尾带条目编号。结果：dev 与 main 的清单和锁文件都是 npm 版本写法；合并与发布检查的「main 本地依赖」检查项通过。

豁免专用用例：五步中可自动守护的两步已由 SPEC-01 下的用例常驻覆盖——第 3 步锁文件核对由 SC-02 守护、第 4 步登记同步由 SC-04 守护（跨组复用，统计只计一次）；第 1、2、5 步是访问 npm 仓库与提交的人工操作分支，见「未覆盖范围」。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testLockfileHasNpmEntriesWithoutLocalLinks"
}
```

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryMatchesRealDependencies"
}
```

### SPEC-04 出错时的处置

> 规格原文：**SPEC-04 出错时的处置**：安装报 404（npm 默认源是镜像、镜像同步有延迟，查不到刚发布的版本）时，给命令加 --registry=https://registry.npmjs.org，只对这一次生效，不改 npm 配置，不得改用 dist-tag 或版本范围绕过；查不到所需正式版本是依赖包还没发布时，停止升级，先把依赖包发布到 npm，再从 SPEC-03 第 1 步重来；SPEC-03 第 2 步安装失败（网络、权限）时，清单和锁可能已被改了一半，用 git diff -- package.json package-lock.json 核对，恢复到升级前再重试，不得带着半截改动提交；SPEC-03 第 3 步发现锁内仍有本地链接时，不要提交，回到第 2 步确认用的是 npm install <包名>@<版本> --save-exact 而不是裸安装，带着残留提交的后果是守护按清单放行、别人克隆后却得到悬空链接；登记与真实依赖字段不一致时，npm test 中「清单登记与真实依赖字段保持一致」用例会报红，按真实字段同步登记后通过；清单 JSON 写坏（登记键里的引号或换行转义有误）时，npm install 与 lint 直接报解析错误，改成合法 JSON 后继续，换行必须写成 \n；本地链接被换回 npm 版本时，说明本目录执行过 npm ci 或普通的 npm install，需要本地链接就重新执行 SPEC-02 的命令；清单里出现 file:/link: 写法就去合并时，由 REQ-20261116-003 的守护拒绝并给出指引，按 SPEC-03 第 2 步换成 npm 版本写法。

豁免专用用例：八条处置中可自动验证的反馈已由既有守护覆盖——登记与真实字段不一致会报红由 SC-04 验证、404 处置文字并入 SC-03 的第⑤部分断言、清单 JSON 写坏会让读取清单的用例直接解析失败；依赖包未发布、安装中断、锁内残留的人工处置与 file:/link: 去合并被 REQ-20261116-003 拦截，都不属于本单自动化范围，见「未覆盖范围」。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryMatchesRealDependencies"
}
```
