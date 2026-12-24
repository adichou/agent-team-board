# BUG-20261224-003 合回前验证把本单改动过的 package.json 暂换为「dev 版整体 + 工作区依赖段」，改动 scripts 段或 "//" 写法登记键的条目，其登记用例在验证期间读到 dev 旧内容而必败，条目无法合回

- 状态：accepted（分析中，run-20261224-121951-156e）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-24T02:20:02.763Z

## 问题现象

BUG-20261223-003 修复「暂换抹掉依赖声明」时，把 package.json 的暂换版从「dev 版整文件」改成合成「dev 版整体 + 工作区四个依赖段」。这个合成口径只给依赖段开了例外，其余字段仍然一律取 dev 版。于是条目只要改了 scripts 段里 lint / pretest 之外的键（典型是测试脚本 test、test:coverage），或改了顶层 "//" 依赖写法登记键，合回前验证期间这些改动就被 dev 旧内容覆盖；而这类条目登记的关联用例读的正是 package.json（配置守护用例按仓库真实清单核对），用例在验证时读到 dev 旧内容必然断言失败，合回前验证失败，条目无法合回；经看板「确认并继续」重试合回，暂换照旧发生，同样被拦。

实测案例（两条的工作区内容单独跑 lint 与关联用例均通过）：

- BUG-20261222-008 改了 scripts.test 与 test:coverage 的匹配形态（全量测试同时匹配 `*.test.mjs` 与 `*-test.mjs` 两种文件名），登记用例「测试脚本同时匹配两种文件名形态」在验证时读到 dev 版 scripts.test（只有旧形态）而失败。
- BUG-20261224-002 删了 "//" 登记键里多写的 `dependencies.node-diff3=4.0.0` 一行，登记用例「清单登记与真实依赖字段保持一致」在验证时读到 dev 版登记键（多写的一行还在）而失败。

影响：与 dev 上 11 条存量 lint 违规叠加后形成互锁——这批存量只有 BUG-20261222-008 能清（它改的就是全量测试的匹配形态），而它被本问题挡住无法合回；其余条目的合回前 lint 也过不去，合回通道整体卡死。

根因（机制见 design.md）：合回前验证（REQ-20261220-004 SPEC-06）对改动集里的守卫配置执行暂换，`f_stagedManifestContentOf`（scripts/lib/worktree.mjs，BUG-20261223-003 引入）的合成规则是「dev 版整体 + 工作区依赖段」——依赖段之外的字段（scripts 段全部、"//" 登记键、所有非依赖字段）都按 dev 版生效，超出了 SPEC-06 要抵消的范围（SPEC-06 只要求「收口检查按 dev 版守卫配置执行」，即 lint 脚本声明不被改松；测试脚本与登记键不是 lint 守卫，按 dev 版暂换没有守卫价值，只有抹掉本单事实的副作用）。

## 复现步骤

1. 准备环境与数据：在 dev 基线上认领一个会改 package.json 的条目，改动内容是 scripts 段里 lint / pretest 之外的键（复刻 BUG-20261222-008：scripts.test 与 test:coverage 各加一段 `*-test.mjs` 的 glob 匹配），或顶层 "//" 登记键（复刻 BUG-20261224-002：删掉登记键里多写的一行）；在条目用例文档登记读 package.json 的关联用例（配置守护用例），并在条目工作区手工确认该用例通过、npm run lint 全绿。
2. 从实际入口执行操作：执行 `node scripts/atb.mjs report <条目ID> --framework node:test --summary "…" --by <owner>` 上报（批量路径为 run receipt 后 loop mergeback；看板「确认并继续」重试同此），系统自动收口提交并触发自动合回，合回前验证把工作区 package.json 暂换为「dev 版整体 + 工作区依赖段」后先跑收口 lint、再跑登记用例。
3. 记录出现问题的位置及结果：登记用例进程读到的 package.json 是暂换版——scripts.test 或 "//" 登记键是 dev 旧内容，用例断言失败、退出码非 0，合回前验证失败，条目停在开发中、dev 无新提交；看板「确认并继续」重试合回报错逐字一致。此时在条目工作区手工再跑该用例却通过——暂换已被 finally 还原。

## 预期行为

### EXPECT-01 改 scripts 段非守卫项的条目在验证期间按工作区 scripts 核对并合回成功

前置：条目改动集含 package.json，改动是 scripts 段里 lint / pretest 之外的键（如 test、test:coverage 的匹配形态），登记用例读 package.json 的 scripts 段核对。操作：report（或批量 receipt + loop mergeback）触发自动合回。预期：合回前验证的暂换版清单保留工作区版 scripts 段这些键的声明（只有 lint、pretest 两个守卫键按 dev 版），登记用例在验证期间读到工作区事实并通过，自动合回成功——dev 快进本单提交、条目自动置为已合入、dev 上的 package.json 含本单的 scripts 改动。验收：夹具断言合回成功（dev 新提交 + 条目已合入），且验证时点 lint 与登记用例各自读到的清单 scripts.test 均为工作区版本、依赖段仍为工作区事实。

### EXPECT-02 改 "//" 写法登记键的条目在验证期间按工作区登记键核对并合回成功

前置：同 EXPECT-01，改动是顶层 "//" 依赖写法登记键（如删掉登记键里多写的一行）。预期：暂换版清单保留工作区版 "//" 登记键内容，登记用例读到工作区登记键并通过，自动合回成功且 dev 清单的登记键为本单工作区版本。验收：夹具断言验证时点读到的清单登记键条目行与工作区一致，dev 清单登记键不再含多写的行。

### EXPECT-03 守卫语义不回退：lint 与 pretest 脚本声明仍按 dev 版生效

场景：同一工作区把 scripts.lint 改松（如改成空命令）并同时改 scripts.test。预期：合回前验证实际执行的 lint 仍按 dev 版 scripts.lint 声明（暂换版清单里 dev 声明了 lint、pretest 两个键时一律取 dev 版，工作区改松或删除不生效；dev 未声明的键保留工作区声明），改松守卫不能让收口静态检查放水——REQ-20261220-004 SPEC-06 对 lint 脚本声明的守卫语义在合成口径调整后保持原样。验收：lint 替身账本记录验证时点清单的 scripts.lint 等于 dev 版声明；同一用例同时断言登记用例读到的 scripts.test 为工作区版本（本单核心修复）。

### EXPECT-04 依赖段、兜底与还原口径不变

预期：① 暂换版清单的 dependencies / devDependencies / optionalDependencies / peerDependencies 四个依赖段仍按工作区事实（BUG-20261223-003 口径，合成基座改为工作区版后随整体自然保留）；② dev 版或工作区版清单任一 JSON 解析失败（损坏或不是对象）时退回整文件暂换兜底，守卫优先，行为与现状一致；③ 目标分支上没有 package.json（本单从零新增整个清单）时维持「dev 版语义 = 文件不存在」的暂移口径；④ 验证结束后按验证前快照还原，工作区与暂存区不留暂换痕迹；⑤ ESLint 配置文件的暂换口径不变（ESLint 配置的场景由 BUG-20261224-001 另行处理）。验收：SC-01 的夹具世界同时断言依赖段按工作区事实核对、合回成功后不留暂换痕迹（dev 清单即工作区版本）；②③ 的分支现状已由既有行为覆盖且本单不改其行为，记入未覆盖范围。

### 界面展示

不涉及界面改动：本单只调整合回前验证的 package.json 暂换合成口径，看板页面与 CLI 输出格式不变。

## 规格与验收说明

- **EXPECT-01 改 scripts 段非守卫项的条目在验证期间按工作区 scripts 核对并合回成功**：条目改动集含 package.json 且改了 scripts 段里 lint、pretest 之外的键时，合回前验证的暂换版清单保留工作区版这些键的声明（lint、pretest 两个守卫键仍按 dev 版），登记用例读到工作区事实并通过，自动合回成功——dev 快进本单提交、条目自动置为已合入、dev 清单含本单 scripts 改动，验证时点 lint 与登记用例读到的清单同时满足「非守卫 scripts 键 = 工作区版、依赖段 = 工作区事实」。
- **EXPECT-02 改 "//" 写法登记键的条目在验证期间按工作区登记键核对并合回成功**：条目改动集含 package.json 且改了顶层 "//" 依赖写法登记键时，暂换版清单保留工作区版该键，登记用例读到工作区登记键并通过并自动合回成功，dev 清单的登记键为本单工作区版本。
- **EXPECT-03 守卫语义不回退：lint 与 pretest 脚本声明仍按 dev 版生效**：暂换版清单里 dev 声明了 scripts.lint、scripts.pretest 时一律取 dev 版（工作区改松或删除不生效），dev 未声明的键保留工作区声明；改松 scripts.lint 的条目在验证期间仍按 dev 版 lint 脚本核对，不能借本修复放水。
- **EXPECT-04 依赖段、兜底与还原口径不变**：四个依赖段仍按工作区事实；清单任一版解析失败退回整文件暂换兜底；目标分支无 package.json 维持「文件不存在」暂移口径；验证后按快照还原不留暂换痕迹；ESLint 配置文件暂换口径不变。

## 修法（分析阶段定案）

合成方向反转：暂换版从「dev 版整体 + 工作区依赖段」改为「**工作区版整体 + dev 版 lint 守卫脚本声明**」——scripts.lint 与 scripts.pretest 是收口检查实际消费的两个 lint 守卫键（`npm run lint` 读 scripts.lint、全量测试的 pretest 生命周期读 scripts.pretest），在 dev 声明了这两个键时按 dev 版覆盖（工作区删除不得让守卫消失），其余一切字段（test、test:coverage、scripts 其他项、"//" 登记键、所有非 scripts 字段）与四个依赖段都按工作区事实。清单解析失败退回整文件暂换的兜底、目标分支无清单的暂移口径、快照还原机制均不变。实现只改 `f_stagedManifestContentOf` 一处、同步 / 异步两体共用自动生效；取舍与边界见 design.md。
