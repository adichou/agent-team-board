# 测试用例 — REQ-20261106-003 版本发布时，针对jis 项目，在 main 分支将 package.json 中的依赖引用从本地改为 npm 版本

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

共 **5** 个用例，全部是对真实清单文件断言的配置守护用例（config 分区）：读取仓库根 `package.json`，断言顶层 `"//"` 登记键的内容，以及登记与真实依赖字段的一致性。断言全部留在用例本体（node:assert），两个 helper 只做读取和解析。

### 这一轮为什么登记红灯用例

- 本单没有新的运行时行为（不新增命令、页面、钩子），用户在挂起答复里预计「大概率走 --no-red-tests」。本轮没有走免测声明，原因是：本单的交付物是清单里的登记内容，而项目对清单的既有验收方式就是在 `scripts/tests/config/package.test.mjs` 里对真实 `package.json` 断言关键字段（同文件已有 REQ-20261116-001、BUG-20261117-001 两例）。登记内容目前不存在，三例都是「功能未实现」导致的断言红灯，可以让开发照着红灯实现、实现后转绿。
- 用例只约束规格要求必须稳定的部分（条目行格式、精确版本、五步里的关键命令与要求），不锁定整段说明文字。

### 规格维度与用例分布

| 规格维度（README 编号） | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 顶层登记键预置两种依赖写法（含「登记与真实字段一致」） | SC-01、SC-03、SC-04、SC-05 | 4 |
| SPEC-02 切换到发布态的操作步骤 | SC-02 | 1 |
| **合计** | | **5** |

SPEC-03（切换出错时的处置）不单列用例：其中「登记与真实字段不一致会报红」这一条由 SC-03 覆盖（SC-03 主分组仍是 SPEC-01，统计只计一次）；其余各条是人工操作分支，见「未覆盖范围」。

### 测试文件与方法

| 测试文件 | 具名方法（用例） | 数量 |
| --- | --- | --- |
| [package.test.mjs](../../../../scripts/tests/config/package.test.mjs) | testManifestRegistersBothDependencyForms、testManifestRegistrationGuidesReleaseSwitch、testManifestRegistrationMatchesRealDependencies、testManifestRegistrationStatesPurposeTerms、testManifestRegistryMatchesRepositoryTable | 5 |

### 测试入口（Node 测试入口分区）

- 文件放在 `scripts/tests/config/`（config 分区）。它守护的是已登记的清单 `package.json`（根 `eslint.config.mjs` 的 `createConfig` 没有另传 `packageJsonPath`，取默认值）；约定守护名固定是 `package.test.mjs`，所以新用例追加在这个既有文件里，不另建文件。
- helper 链：用例 → `f_readManifest`（本文件私有 helper：`fs.t_mock({ exclude: [REAL_ROOT] })` 排除仓库根后，经 `litenvi-node/lite-fs.mjs` 的 `readFileSync` 读取真实清单，`finally` 里 `fs.t_unmock()`）→ `f_registryOf`（纯解析：把登记键拆成条目，不读文件）。
- 同文件既有的两例继续断言清单的 `name` 字段，配置守护要求的字段断言由它们满足，本轮未改动。
- 不涉及页面，没有启动命令与首页。
- 依赖：litenvi-node 0.1.0（项目既有 dependencies 里的精确版本声明）。本轮没有新增依赖，锁文件无变化。

### 用例影响

**本轮新增的用例**（都在上面的测试文件里）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 清单登记键预置生态依赖的开发态与发布态写法 | package.test.mjs#testManifestRegistersBothDependencyForms | SPEC-01 登记键内容与格式 | 新增预期：顶层 `"//"` 是字符串并注明单号；atb-eslint-plugin、litenvi-node 各恰有一条开发态登记（`file:../<包名>`）和一条发布态登记（精确正式版本） | 新增。登记键尚不存在 | `node --test --test-name-pattern="^清单登记键预置生态依赖的开发态与发布态写法$" scripts/tests/config/package.test.mjs` |
| SC-02 清单登记键含切换到发布态的操作步骤 | package.test.mjs#testManifestRegistrationGuidesReleaseSwitch | SPEC-02 五步中的第 1、3、4、5 步 | 新增预期：登记含 `npm view`、`npm install <包名>@<精确版本> --save-exact`、`package-lock.json`、`本地链接`、`一起提交`、`条目编号` | 新增。用户明确要求步骤必含重装重置锁文件、核对锁内无本地链接 | `node --test --test-name-pattern="^清单登记键含切换到发布态的操作步骤$" scripts/tests/config/package.test.mjs` |
| SC-03 清单登记与真实依赖字段保持一致 | package.test.mjs#testManifestRegistrationMatchesRealDependencies | SPEC-01 登记与真实字段一致；兼验 SPEC-03「登记过期会报红」 | 新增预期：真实字段里每个 `file:` / `link:` 依赖在开发态登记里分组、包名、写法逐字相同；真实字段已是 npm 版本的生态依赖与发布态登记版本相同 | 新增。登记不能随依赖变化过期 | `node --test --test-name-pattern="^清单登记与真实依赖字段保持一致$" scripts/tests/config/package.test.mjs` |
| SC-04 清单登记键用途说明注明约定要素 | package.test.mjs#testManifestRegistrationStatesPurposeTerms | SPEC-01 第 1 部分用途说明三要素 | 新增预期：登记键全文含「npm 会忽略本键」「改依赖写法时同步维护」（单号要素由 SC-01 覆盖） | QA 补充。SC-01 只断言了单号，用途说明其余两个必备要素无用例 | `node --test --test-name-pattern="^清单登记键用途说明注明约定要素$" scripts/tests/config/package.test.mjs` |
| SC-05 清单登记条目组合与本仓登记表一致且无写坏条目 | package.test.mjs#testManifestRegistryMatchesRepositoryTable | SPEC-01 各仓登记内容表 + 行格式 | 新增预期：登记条目的（形态, 分组, 包名）组合恰为本仓登记表四条，无多余、错分组、错包条目；以「开发态/发布态」开头的行必须能解析成条目，写坏行不得被静默忽略 | QA 补充。SC-01/SC-03 不校验分组归属，多余或写坏的登记行会被解析 helper 静默丢弃 | `node --test --test-name-pattern="^清单登记条目组合与本仓登记表一致且无写坏条目$" scripts/tests/config/package.test.mjs` |

**既有用例核查**（无修订）：规格对仓库的唯一改动是给 `package.json` 顶层加一个 `"//"` 键。核查了会受清单内容影响的三类对象：

- 读取真实根清单的既有用例：只有同文件「发布清单保留 ATB 命令入口与测试前置检查」「bin 命令入口是可执行的 Shell 启动器」两例，断言的是 `name`、`bin.atb`、`scripts` 字段，与顶层多一个键无关。加本轮三例后整文件运行，两例仍是绿灯。
- 其他引用 `package.json` 的测试（27 个文件）都是往内存项目根写各自的夹具清单，不读仓库真实清单，不受影响。
- 清单上的三条 ESLint 规则只读指定字段：把带 `"//"` 键的清单内容经 stdin 交给项目真实的 ESLint 配置检查，0 错误 0 警告，与不带键时一致。

**关联提醒**（不在本单修改范围）：如果人工把 REQ-20261116-003 的指引文案改成引用本单，需要保住它 SC-02～SC-11 断言的关键词（「精确/正式版本」「条目编号」「重新添加」）。那是对方条目的用例，由对方按其流程处理。

### 本轮实际运行结果（如实记录）

运行位置：条目分析工作区（分支 `atb/REQ-20261106-003`，基线为 dev 的 1a610aa3，清单尚无登记键）。

| 命令 | 结果 |
| --- | --- |
| `node --test --test-name-pattern '^(清单登记键预置生态依赖的开发态与发布态写法\|清单登记键含切换到发布态的操作步骤\|清单登记与真实依赖字段保持一致)$' scripts/tests/config/package.test.mjs`（与回执核验同形的名称过滤） | 3 例全红：全部 `code: 'ERR_ASSERTION'`，stderr 为空，退出码 1。SC-01、SC-02 红在「package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串」（实际 undefined）；SC-03 红在「devDependencies/atb-eslint-plugin 在真实字段里用本地写法，应在登记的开发态里逐字登记」（实际 0 条，期望 1 条） |
| `node --test scripts/tests/config/package.test.mjs` | 5 例：既有 2 例绿，本轮 3 例红 |
| `node node_modules/eslint/bin/eslint.js --format json --max-warnings 0 scripts/tests/config/package.test.mjs`（即 `npx eslint scripts/tests/config/package.test.mjs --max-warnings 0`） | 0 错误 0 警告，退出码 0 |

红灯有效性补证（在临时目录里实测，不改动工作区；把本轮的测试文件和一份候选清单放进同样的目录结构，`node_modules` 指回工作区）：

| 变体 | SC-01 | SC-02 | SC-03 | 说明 |
| --- | --- | --- | --- | --- |
| A 正确登记，真实字段为开发态现状 | 绿 | 绿 | 绿 | 三例可以被满足 |
| B 发布态写成范围 `^0.1.0` | 红 | 绿 | 绿 | 精确版本约束有效 |
| C 漏登记 litenvi-node 的发布态 | 红 | 绿 | 红 | 漏包会被发现 |
| D 登记过期：发布态 litenvi-node=0.2.0，真实字段仍是 0.1.0 | 绿 | 绿 | 红 | 登记过期会被发现（SPEC-03） |
| E 步骤把逐包重装写成裸 `npm install` | 绿 | 红 | 绿 | 「必须 --save-exact 逐包重装」的约束有效 |
| F 步骤漏写「核对锁文件不再有本地链接」 | 绿 | 红 | 绿 | 用户要求的核对步骤有效 |
| G 模拟 main：真实字段全是 npm 版本且登记同步 | 绿 | 绿 | 绿 | 真正切换之后，三例在 main 上仍然成立 |

### 未覆盖范围（如实登记）

- SPEC-02 五步的真实执行效果（`npm install <包名>@<版本> --save-exact` 重置锁文件、锁内无本地链接）：需要访问 npm 仓库并改动本仓依赖，不适合放进自动化用例。本轮已在临时目录用最小样例实测并把结论写进 README 背景，开发与人工切换时按第 4 步人工核对。
- SPEC-03 除「登记过期」外的各条人工操作分支：依赖包未发布、安装中途失败、锁内残留、JSON 写坏、未切换就合并——都是操作者按文档处置的流程，没有自动化用例。
- litenvi-node、atb-eslint-plugin 两仓的登记键：不在本仓测试范围，由人工按 SPEC-01 落地后自行核对。
- 登记键不影响 `npm install` / `npm ci`：属于 npm 自身行为，已在临时目录实测（见 README 背景），没有写成本仓用例。

## 具体用例

### SPEC-01 顶层登记键预置两种依赖写法

#### 正常流程

##### SC-01 清单登记键预置生态依赖的开发态与发布态写法

读取仓库真实 `package.json`。预期：顶层有 `"//"` 键且是字符串，内容注明 REQ-20261106-003；登记条目里 atb-eslint-plugin、litenvi-node 各恰有一条开发态登记，写法是 `file:../<包名>`；各恰有一条发布态登记，版本匹配纯 `x.y.z`（允许预发布后缀），不带 `^`、`~` 或 dist-tag。对应规格：SPEC-01；输入：仓库根 package.json；观测：`manifest['//']` 及其按行解析出的条目（`开发态|发布态 <分组>.<包名>=<写法>`）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistersBothDependencyForms"
}
```

##### SC-03 清单登记与真实依赖字段保持一致

读取仓库真实 `package.json` 的四个依赖分组与顶层登记键。预期一：每个用 `file:` / `link:` 写法的真实依赖，在开发态登记里恰有一条，分组、包名、写法逐字相同。预期二：atb-eslint-plugin、litenvi-node 凡在真实字段里已是 npm 版本写法的，发布态登记恰有一条且版本相同。两段都可以为空（例如 main 上已没有本地写法依赖），为空时不产生断言。对应规格：SPEC-01 一致性要求，兼验 SPEC-03「登记与真实字段不一致会报红」；独立观测：真实依赖分组与登记条目互为对照，不调用被测逻辑计算期望值。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistrationMatchesRealDependencies"
}
```

##### SC-04 清单登记键用途说明注明约定要素

读取仓库真实 `package.json` 顶层登记键。预期：登记键全文包含「npm 会忽略本键」与「改依赖写法时同步维护」两句约定说明——SPEC-01 第 1 部分用途说明的三要素里，「注明 REQ-20261106-003」已由 SC-01 断言，本例补齐其余两个必备要素。对应规格：SPEC-01；观测：登记键全文。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistrationStatesPurposeTerms"
}
```

##### SC-05 清单登记条目组合与本仓登记表一致且无写坏条目

读取仓库真实 `package.json` 顶层登记键。预期一：登记条目的（形态, 分组, 包名）组合恰好等于 SPEC-01「各仓登记内容」表里 agent-team-board 的四条（开发态/发布态 × devDependencies.atb-eslint-plugin / dependencies.litenvi-node），无多余、错分组或错包条目；发布态版本数值不在此固定（随 SPEC-02 第 1 步核对改写，由 SC-01 的精确版本格式与 SC-03 的真实字段一致性约束）。预期二：以「开发态」或「发布态」开头的行必须都能解析成 `形态 分组.包名=写法` 条目，写坏的登记行（缺分组、缺等号等）不能被静默忽略。对应规格：SPEC-01 各仓登记内容与条目行格式；观测：登记键按行解析结果与登记表互为对照。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryMatchesRepositoryTable"
}
```

### SPEC-02 切换到发布态的操作步骤

#### 正常流程

##### SC-02 清单登记键含切换到发布态的操作步骤

读取仓库真实 `package.json` 顶层登记键。预期步骤文字包含：`npm view`（第 1 步核对版本）；`npm install <包名>@<精确版本> --save-exact`（第 3 步逐包重装并重置锁文件）；`package-lock.json` 与 `本地链接`（第 4 步核对锁文件）；`一起提交` 与 `条目编号`（第 5 步提交要求）。第 2 步「改成发布态写法」由 SC-01 的发布态登记覆盖，不在此重复断言。对应规格：SPEC-02；观测：登记键全文。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistrationGuidesReleaseSwitch"
}
```

### SPEC-03 切换过程出错时的处置

无独立用例：「登记过期」由 SC-03 覆盖（变体 D 已实测会红），其余为人工操作分支，见「未覆盖范围」。
