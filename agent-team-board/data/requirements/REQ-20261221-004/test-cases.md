# 测试用例 — REQ-20261221-004 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取

> 状态：AI 分析定稿（v2 红灯登记）。本单为「新增设置分区 + 三处消费方换数据源 + 旧数据迁移」，
> 全部用例为真实入口黑盒（lite 装配：内存卷 + 内存 Git + 真实服务端），红灯用例断言尚未实现的
> 面板 / catalog 读取与四组分组，首个失败点均为 ERR_ASSERTION（即时断言，非等待超时或加载错误）。

## 用例统计

- 总数：17 个红灯用例（SC-01 ～ SC-17），全部为本单新行为，分布在 6 个测试文件（4 个新建 + 2 个修订转登记）。
- 规格维度对应：
  - SPEC-01 设置分区（八行分类表与显示规则）：SC-01、SC-02（`scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs`）。
  - SPEC-02 保存才生效：SC-03（同上文件）。
  - SPEC-03 添加弹窗：SC-04（同上文件）。
  - SPEC-04 eslint.config.mjs 优先：SC-05（同上文件）。
  - SPEC-05 存储、迁移与任务流程调整：SC-07、SC-08（`scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs`）、SC-14（`scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs`）。
  - SPEC-06 清单对比四组：SC-09、SC-10、SC-11（`scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs`）、SC-15、SC-16（`scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs`）、SC-17（`scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs`）。
  - SPEC-07 检视五检查项映射：SC-12（`scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs`）。
  - SPEC-08 三处读取一致：SC-11（跨组计入 SPEC-06）、SC-13（检视方向）。
  - SPEC-09 保存校验：SC-06（panel 文件）。
- 未实现占位：无；全部为可执行断言红灯。
- 界面文案（无编号验收项）：新增与修改文案随面板实现进 `scripts/web/i18n.js` 中英文同步，由既有 i18n 双语同步用例守护；本单页面用例的可见文案断言（如「有未保存的更改」「已读取 eslint.config.mjs」）覆盖中文主文案。
- 用例影响（既有用例反查与处置，均已随本单直接修订或删除；反查范围 = 「清单对比补充文件」分区与声明接口的全部测试调用方、清单对比三组断言用例、测试目录输入框与 testing.testDirs 声明用例、检视分类用例）：
- 开发随动修正（2026-12-25，AI 开发阶段留痕）：① SC-07 种子里的旧任务设置文件漏写 runtime/ 前缀（生产存储位置是 <dataDir>/runtime/tasks/settings.json），夹具常量已在开发侧对齐生产事实（断言与预期不变，属用例之外的辅助代码调整；SC-14 的同类修正已恢复认领版本——该用例断言不依赖种子路径，恢复后验证全绿）；② SC-09 的 extra 断言把「不进候选」扩到了 bin 入口与内部实现，与 README SPEC-06（只规定测试代码不进候选）、design 风险节（JS 入口文件落入添加文件候选）及既有 015-004 / 021 用例（未归类文件如实留候选，本单不修订）直接矛盾——开发侧无法在不改任一已确认用例的前提下调和，SC-09 修改已恢复认领版本并交回 AI 分析修订断言口径；2026-12-25 分析复核（run-20261225-044246-586b）确认矛盾成立并修订 SC-09：断言收窄为「测试代码条目命中不进四组与候选 extra」，bin 入口与内部实现作为未命中条目的未归类文件改为正向断言照旧留候选（extra 恰含两文件），登记引用块与方法名不变（领取时已有登记，done 核验免红灯重跑）；修订后 SC-09 与同文件 SC-10 / SC-11、关联用例 015-004 / 021 复跑全绿；③ 019-005 滚动用例长清单改经 catalog 预置「对外接口文件」目录条目（Swift target 自动归类随本单撤除）；④ 014 滚动用例的滚动目标改用 catalog 预置的文档条目（原目标依赖已撤除的自动归类，014 本就是修订行，此处补记目标修正）。

- 开发随动修正（2026-12-25，合回冲突解决轮留痕，dev 侧 REQ-20261219-004「发布模块特性开关」并入后的叠加）：⑤ SC-09 / SC-11 打不开清单对比页签——开关特性合入后标准模式默认不渲染「发布」页签，两例公共辅助 `f_openDiffTab` 点不到入口；解决走用例之外的装配层缺省：lite-board.mjs 新增 `i_setDefaultStorageSeed`（文件级 localStorage 缺省种子，node:test 每文件独立进程故只影响声明它的文件，用例显式传入 storageSeed 时以其为准），本测试文件模块顶层声明显式开启发布模块——沿 019-004 在 lite-build-util i_openBuild 的同款缺省口径，各用例标题与正文一字未动（上报用例保护核对通过）；⑥ 本单分区 HTML 去掉 `task-settings` 类（改由 `project-dirs-settings` 专有类承载卡片样式，style.css 同组规则补 `.project-dirs-settings .ts-block` 间距）——settings.test.mjs SC-SETTING-03 以 `.task-settings` 全局唯一断言任务流程错误区，本分区同屏并存破坏其 strict mode 恰一语义，属实现侧缺陷修正，不改任何用例。
- 遗留（非本单范围，如实留痕）：既有用例 003 面板 SC-01、settings-homepage-offline HP-OFFLINE-01、settings-layout SC-SETTINGS-LAYOUT-01 的设置左栏「恰七类入口」断言与 019-004 新增的「模块开关」第八分区冲突（019-004 合入时漏更这三处，dev 现网即红）。本轮曾按「新增分区由该单把既有计数用例 N→N+1」惯例代为修订为八类，被上报用例保护检查拦下（已确认用例开发阶段不得修改）——已按系统指引把三个用例逐字恢复认领时版本，红的状态与 dev 现网一致，待 019-004 归属侧或分析阶段修订；本单不因它们延期合回。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 009 SC-01～SC-05 设置分区用例 | `scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs`（已删除） | SPEC-05 移除「清单对比补充文件」分区 | 分区 DOM 与 rdDeclare 控件全部消失 | 整文件删除；存储迁移由 SC-07 接替，面板手动行增删与弹窗校验由 SC-02/03/04 接替 | `node --test scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs` |
| 009 SC-07/SC-08 检视声明用例 | `scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs`（已删除） | SPEC-07 检视改读 catalog（旧 declares 存储退役） | 预置旧 declares 的种子与存储观测路径失效 | 整文件删除；「声明文件进检视配置变更」由 SC-12 以 catalog 条目接替，「改分类即生效」由 SC-13 接替 | `node --test scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` |
| 018 接口层用例（SC-01～08） | `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`（已删除） | SPEC-05/06：声明接口与路由撤除、三组改四组 | declare/undeclare/preview-dir/declares 接口 404，groups 结构变化 | 整文件删除；增删校验由 SC-04/SC-06 接替，分组与匹配由 SC-09/SC-10 接替，移出由 SC-11 接替 | `node --test scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` |
| 018 规则用例（SC-01～SC-13） | `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（已删除） | SPEC-06 页签不再用内置规则判定四类（api 自动归类撤除）；声明接口下线 | api 组来源、stack 提示语义、声明接口断言全部失效 | 整文件删除；config/docs 默认规则保留的回归由 024 SC-03/SC-04 与 015-004 SC-01 承担；api 撤除由 SC-09 承担；跨版本沿用/改判/移出由 SC-03/SC-06/SC-11 承担 | 同上（project-dirs-release-diff） |
| 018 SC-16/SC-17 添加文件残余用例 | `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（已删除） | SPEC-05 分区移除、SPEC-06 移出走 catalog | SC-16 的移出存储观测失效；SC-17 的提示断言由 024 SC-04 继续守护 | 整文件删除；移出与标记由 SC-11 接替（「页签无添加入口」为页签结构前提，SC-09/SC-11 操作路径不涉及入口，不再单列） | 同上（project-dirs-release-diff） |
| 013 SC-01～SC-03 包装器用例 | `scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs`（已删除） | SPEC-06 bin 入口文件不再自动归公开接口组 | 包装器解析与 api 断言对象消失 | 整文件删除；「bin 入口落候选」由 SC-09 断言 | 同上（project-dirs-release-diff） |
| 009 SC-06 页签撤入口与移出 | `scripts/tests/ui/build/release-diff-entry-move-req-20261220-009.test.mjs`（已删除） | SPEC-06/08 移出改写 catalog | 旧声明存储观测失效 | 整文件删除；「移出保留且回写存储」由 SC-11 接替 | 同上（project-dirs-release-diff） |
| 024 SC-05 排除优先于手动声明 | `release-diff-config-scope-bug-20261217-024.test.mjs` `testExcludedPathsOverrideManualDeclare` | SPEC-06 手动条目源改 catalog | 声明接口（POST declare）撤除，前后对比改单段 | 修订：三条排除路径改经 catalog 预置为配置文件手动条目，「排除优先」断言不变（保持绿） | `node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` |
| 014 SC-02 移出后滚动保持 | `release-diff-scroll-bug-20261220-014.test.mjs` `testKeepsScrollAfterRemove` | SPEC-05 分区移除、SPEC-06 手动条目源改 catalog | 经设置分区手填的添加手段消失；改造后 api 组清空使长清单改由条目承担 | 修订：手动条目（主路径 + 55 条文档条目）经 catalog 预置；开发随动补记（统计节修正说明④）：滚动目标改用 catalog 预置文档条目（原目标依赖已撤除的自动归类）；滚动保持断言不变（保持绿） | `node --test scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs` |
| 017 SC-01 提示词六要素 | `release-diff-prompt-req-20261216-017.test.mjs` `testReleaseDiffPromptContainsAnalysisBrief` | SPEC-06 对外接口组改读 catalog | bin/exports 入口文件不再自动归类，提示词断言对象需经条目提供 | 修订：catalog 预置 bin/cli 与 dist/index.js 为对外接口文件条目，六要素断言不变（保持绿） | `node --test scripts/tests/ui/build/release-diff-prompt-req-20261216-017.test.mjs` |
| 017 SC-01 提示词复制（页面） | `release-diff-prompt-ui-req-20261216-017.test.mjs` `testDiffPromptCopiesPromptWithSuccessFeedback` | SPEC-06 同上 | bin/cli 不再必然出现在提示词 | 修订：关键事实断言改用 package.json 与 README.md（保持绿） | `node --test scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` |
| 001 SC-01/SC-02 提示词带声明 | `release-diff-prompt-declares-bug-20261221-001.test.mjs` `testPromptIncludesManuallyDeclaredFiles` / `testReleasedPromptIncludesManuallyDeclaredFiles` | SPEC-06 推论条款：提示词按四组列清单、手动条目源改 catalog | 声明接口下线；分组名「公开接口变更」改「对外接口文件」 | 修订并转登记为本单红灯（SC-15/SC-16）：catalog 预置手动条目，断言新组名与计数（红灯） | `node --test scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` |
| 015 SC-03 无变更如实表述 | `release-check-diff-coverage-bug-20261220-015.test.mjs` `testCheckReqDescriptionNoDiffTruthful` | SPEC-06 推论条款：发布检查说明按四组表述 | 「三类均无变更」措辞随四组更新 | SC-01 修订 catalog 预置 bin/cli.js（保持绿）；SC-03 断言改「四组均无变更」并转登记为本单红灯（SC-17） | `node --test scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs` |
| 018 SC-01 运行器保存读回 | `test-runner-save-bug-20261217-018.test.mjs` `test_SC01_测试运行器设置通过按钮保存并读回` | SPEC-05 移除「测试目录」输入框 | #trtDirs 填写与读回断言失效 | 修订：只保留 TS 命令字段的保存读回（BUG-20261217-018 守卫点不变，保持绿） | `node --test scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs` |
| 001 SC-07/SC-08 运行器字段显隐 | `test-runner-settings-req-20261218-001.test.mjs` `test_SC_07_…` / `test_SC_08_…` | SPEC-05 移除「测试目录」输入框 | #trtDirs 显隐断言失效 | 修订：字段显隐断言不再包含 #trtDirs（技术栈提示与不适用字段断言不变，保持绿） | `node --test scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs` |
| 015-004 SC-01/SC-02 清单对比三组 | `release-diff-req-20261215-004.test.mjs` | SPEC-06 分组改四组 | api 期望本就为空；分组键 config/api/docs 保留且新增 skills | 不修订（核查依据：逐键断言不锁分组总数，api 为空的期望在四组口径下继续成立） | `node --test scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` |
| 021 SC-01～SC-08 已发布锚点还原 | `release-diff-released-bug-20261218-021.test.mjs` | SPEC-06 分组改四组 | 种子无 api 归类对象（api 期望为空），锚点口径不变 | 不修订（核查依据：api 空期望与文档/提示词断言在四组口径下继续成立） | `node --test scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs` |
| 005 SC-01/SC-02 滚动行为 | `release-diff-scroll-bug-20261219-005.test.mjs` | SPEC-06 长清单来源变化（Swift target 自动归类撤除） | 夹具长清单原依赖 api 组自动归类 | 开发随动修订（统计节修正说明③）：catalog 预置「对外接口文件」目录条目承担长清单，滚动断言不变（保持绿） | `node --test scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs` |
| 024 SC-03/SC-04 共享扩展名与提示 | `release-diff-config-scope-bug-20261217-024.test.mjs` | SPEC-06 配置默认规则保留 | 无 | 不修订（核查依据：配置文件默认行沿用现行判定并集与 atb-lintest 例外口径，未识别技术栈提示保留） | `node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` |
| testing.testDirs 声明类用例（012-001 复验消费、019 检视测试目录、002/015/016-009/018-014/016-012/022-003 等） | `scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` 等 | SPEC-05 找测试目录改读 catalog | 种子经任务设置 API 写 testing.testDirs | 不修订（核查依据：catalog 缺失时首读迁移把任务设置旧值并入测试代码，解析结果与原值一致，行为经迁移链路保持；「迁移后改动旧键不再生效」这一新行为由 SC-14 断言） | `node --test scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` |
| 检视分类既有用例（005、013-005、017-002、015-005、020-020 等） | `scripts/tests/ui/requirements/*.test.mjs` | SPEC-07 命中条目才改变归类 | 种子不含 catalog | 不修订（核查依据：无 catalog 时首读迁移为空表，条目匹配不命中，全部走既有自动规则，预期不变） | 随全量 |

## 场景登记

- SCEN-01 设置保存后清单对比页签与检视报告读到相同条目（对应：SPEC-06 SC-11）
- SCEN-02 旧测试目录与旧补充声明首读迁移一次、旧文件保留、重复读取不重复（对应：SPEC-05 SC-07）
- SCEN-03 同一条目在两个分类重复保存被拒并提示所在分类，范围重叠允许（对应：SPEC-09 SC-06）
- SCEN-04 页签移出手动条目删除 catalog 并同步设置面板（对应：SPEC-06 SC-11）
- SCEN-05 迁移完成后改动任务设置旧测试目录键不再影响找测试（对应：SPEC-05 SC-14）
- SCEN-06 未命中任何条目的变更文件保持既有归类、需求说明文档变更不受影响（对应：SPEC-07 SC-12）
- SCEN-07 与清单对比同源的提示词与发布检查说明按四组列清单、组名同步（对应：SPEC-06 SC-15）
- SCEN-08 已发布版本锚点还原口径下手动条目照常生效（对应：SPEC-06 SC-16）
- SCEN-09 检视报告生成只读、不改写 catalog（处置：UC-01）

## 具体用例

### SPEC-01 设置模块新增「项目目录」分区：左栏「任务流程」之后新增平级分区，面板为八行固定顺序的分类表，目录条目显示「目录/*」、文件条目显示具体路径，可改行可增删、只读行不可改，三个文件类分默认行与手动行两行显示

#### 正常流程

##### SC-01 项目目录导航与八行分类表

对应 SPEC-01。前置：无 eslint.config.mjs 的 JS 项目（package.json）。操作：打开设置 → 点「项目目录」导航。预期：导航出现「项目目录」，面板八行按固定顺序排列；四个可改行有「+ 添加」；顶部提示「未检测到 eslint.config.mjs」。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testProjectDirsNavAndRows"
}
```

##### SC-02 条目显示形态与默认手动两行

对应 SPEC-01。前置：catalog 预置手动条目（所有代码目录 scripts、配置文件 config/extra.ini、产品使用文档目录 docs/guide）。预期：目录条目显示「目录/*」、文件条目显示具体路径；配置文件默认行含 package.json 且不带 ×、手动行带 × 与「+ 添加」；对外接口行显示自动判定说明句；构建代码空行无「未配置」占位。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testRowDisplayRules"
}
```

### SPEC-02 修改要点「保存」才生效：添加、删除都只是未保存的更改，点「保存」才落盘生效，点「取消」回到上次保存的样子，无更改时两个按钮不可点

#### 正常流程

##### SC-03 保存才生效与取消回滚

对应 SPEC-02。前置：catalog 含配置文件手动条目 config/extra.ini。操作：点 × 删除后分别走「取消」与「保存」。预期：更改后保存栏显示「有未保存的更改」、反馈「已删除 config/extra.ini」；取消后条目回滚、catalog 未变、按钮回到不可点；保存后 catalog 真实删除该条目、状态「已保存」。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testSaveCancelSemantics"
}
```

### SPEC-03 添加弹窗按目录或按文件：所有「+ 添加」打开同一弹窗，按目录加一条「目录/*」、按文件加一条或多条具体文件，只收仓库根相对路径，回车等同添加、Esc 关闭

#### 正常流程

##### SC-04 添加弹窗模式与路径校验

对应 SPEC-03（正常 + 异常流程）。操作：依次打开产品使用文档（按文件）、测试代码（按目录）、配置文件弹窗。预期：模式按分类默认选中；按文件与按目录各产生草稿条目且未保存不落盘；绝对路径与含 .. 路径被拒并保留已填内容；回车等同添加、Esc 关闭。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testAddDialogModesAndValidation"
}
```

### SPEC-04 eslint.config.mjs 优先：有该文件时测试代码、构建代码、界面代码、SKILLS 文件四项只读且取值来自该文件（未显式写的取插件缺省值），没有该文件时八行全部可改

#### 正常流程

##### SC-05 eslint 配置优先与只读行

对应 SPEC-04。前置：其一 eslint.config.mjs 声明 testDir/browserDir/skillsDir（buildToolDir 未写）；其二无该文件。预期：有文件时顶部提示已读取、四行显示配置值（构建代码为空）且无 × 无「+ 添加」、其余四行可改；无文件时提示未检测到、测试代码行可改。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testEslintConfigPriority"
}
```

### SPEC-05 存储、迁移与「任务流程」面板的调整：八个分类按项目存一份供三处读取，旧测试目录与旧补充清单首读自动迁移一次，「任务流程」移除清单对比补充文件分区与测试目录输入框，测试运行器改取测试代码目录条目

#### 正常流程

##### SC-07 旧数据首读迁移一次且旧文件保留

对应 SPEC-05。前置：旧任务设置 testing.testDirs=['custom/tests'] 与旧声明（config/docs/api 各一条）。预期：面板各行显示迁移条目；catalog 落盘且 migratedAt 非空、manual 与旧数据一一对应；旧文件原样保留；重新读取后条目不翻倍。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs",
  "method": "testLegacyMigrationOnce"
}
```

#### 异常流程

##### SC-14 旧任务设置测试目录不再是来源

对应 SPEC-05（迁移后不再作为来源）。前置：catalog 存在（迁移完成形态，测试代码含 seeded/tests）+ 旧任务设置仍留 custom/tests。操作：一笔提交同时新增两个目录下的测试文件，生成检视报告。预期：catalog 条目下的文件归测试用例变更，旧任务设置键下的文件不再归测试用例变更。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs",
  "method": "testLegacyTestDirsNotASource"
}
```

##### SC-08 任务流程面板移除分区与测试目录输入框

对应 SPEC-05。操作：打开设置 → 任务流程面板。预期：无「清单对比补充文件」分区；测试运行器分区无 #trtDirs 输入框且留「测试目录已移到项目目录的测试代码」指引；保存按钮保留。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs",
  "method": "testFlowPanelAdjustments"
}
```

### SPEC-06 发布模块的清单对比读取「项目目录」：页签分组改为 SKILLS 文件、配置文件、产品使用文档、对外接口文件四组，按分类条目（默认行加手动行）匹配归组，手动条目带标记且可移出，测试代码变更不列入

#### 正常流程

##### SC-09 页签四组按条目归组且测试代码不列入候选

对应 SPEC-06。前置：catalog 预置 docs 目录、api 文件、skills 目录、tests 目录条目；dev 一笔提交触碰命中文件、测试文件、bin 入口与内部实现。预期：载荷分组恰为四组且各归其位；配置默认规则命中 package.json；测试代码条目命中的变更不在任何分组也不在候选 extra（README SPEC-06 只排除测试代码）；bin 入口与内部实现未命中任何条目，不进四组、照旧留在候选 extra——候选 extra 恰含这两个未归类文件（清单对比不再按内置规则自动归类公开接口的落点，与 design 风险节及既有 015-004 / 021「未归类文件如实留候选」口径一致；2026-12-25 交回分析修订：原断言误把两者并入「不进候选」，见统计节修正说明②）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs",
  "method": "testDiffTabFourGroups"
}
```

##### SC-10 文件条目优先与目录最长匹配

对应 SPEC-06 匹配优先级。前置：catalog 含配置目录 scripts/*、SKILLS 目录 scripts/ext/*、文档文件 scripts/tests-plan.md。预期：文件条目胜出目录条目、更长目录条目胜出、其余文件归配置目录条目且无重复归组。

```code-ref-js
{
  "path": "scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs",
  "method": "testDiffMatchPrecedence"
}
```

#### 异常流程

##### SC-11 设置保存同步页签且页签移出回写存储

对应 SPEC-06 / SPEC-08。操作：设置面板按文件添加 docs/extra.md 保存 → 打开页签 → 点行上「移出」→ 回设置。预期：保存后 catalog 落盘；页签按新条目归组并带「补充」标记；移出后该文件从页签消失、catalog 手动条目删除、设置手动行不再含它。

```code-ref-js
{
  "path": "scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs",
  "method": "testSettingsSaveSyncsWithDiffTab"
}
```

##### SC-15 提示词清单带手动条目归类且与页签一致

对应 SPEC-06 推论条款（提示词与页签同源、按四组列清单）。前置：catalog 预置 tools/gen-docs.mjs 与无变更路径 docs/note.md 归对外接口文件、package.json 改归产品使用文档。预期：页签对外接口组恰含新增文件；提示词含「对外接口文件（1）」与 A 标记、改归文件出现在产品使用文档；无变更路径不凭空出现、内部实现不进清单。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs",
  "method": "testPromptIncludesManuallyDeclaredFiles"
}
```

##### SC-16 已发布版本提示词同样带手动条目归类

对应 SPEC-06 推论条款（发布锚点口径）。前置：发布锚点夹具 + catalog 预置 commands/release.md 归对外接口文件。预期：提示词按锚点生成并含「对外接口文件（1）」与 A commands/release.md；发布后新提交不出现。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs",
  "method": "testReleasedPromptIncludesManuallyDeclaredFiles"
}
```

##### SC-17 无变更时发布检查说明如实表述

对应 SPEC-06 推论条款（发布检查需求「本次发布变更清单」节按四组表述）。预期：四组均无变更时说明写明「四组均无变更」且不虚构变更条目（红灯：现说明为三类措辞）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs",
  "method": "testCheckReqDescriptionNoDiffTruthful"
}
```

### SPEC-07 条目详情的代码检视报告读取「项目目录」：测试代码、SKILLS 文件、配置文件、产品使用文档、对外接口文件条目命中的变更文件归入对应检查项，未命中的仍按现有规则归类

#### 正常流程

##### SC-12 检视五检查项按条目映射且未命中走现有规则

对应 SPEC-07（含「未命中按现有规则归类」「需求说明文档变更不受影响」两个保留口径的断言）。前置：catalog 预置五类条目，条目关联一笔提交触碰命中文件、未命中文件与条目 README。预期：载荷新增 skills 数组（SKILLS 文件变更检查项）；五类条目命中的文件各归其检查项（对外接口文件条目优先于共享配置扩展名）；未命中的新增导出文件按现有规则归公开接口变更；条目 README 归需求说明文档变更；落盘报告含「## SKILLS 文件变更」小节。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs",
  "method": "testReviewFiveCategoryMapping"
}
```

### SPEC-08 三处读取一致：设置、清单对比、代码检视读同一份存储，设置保存后页签与之后生成的检视报告按新条目读取，页签移出后设置手动条目消失，检视生成只读

#### 正常流程

##### SC-13 设置保存后检视按新条目分类

对应 SPEC-08（设置 → 检视方向）。前置：条目关联提交新增 tools/gen2.mjs（未命中任何条目）。操作：设置面板把它添加为对外接口文件并保存，回需求视图生成检视报告。预期：catalog 落盘手动条目；检视公开接口变更含该文件（保存即生效）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs",
  "method": "testReviewReadsSavedEntries"
}
```

豁免专用用例：「检视生成只读、不改写 catalog」属不发生写操作的负向口径，红灯核验无法对「不发生的事」断言红灯；现状检视生成（i_runDevChanges）无任何存储写通道，既有检视用例约束其行为不变，开发收口时以 SC-13 的 catalog 独立观测复核生成前后内容一致。

### SPEC-09 保存时的校验：完全相同的条目不能同时出现在两个分类里（拒绝并提示所在分类），范围重叠的目录条目允许

#### 异常流程

##### SC-06 跨分类重复被拒与范围重叠允许

对应 SPEC-09。操作：草稿把 shared.md 同时加进产品使用文档与配置文件后保存；去重后保存；再预置范围重叠的目录条目保存。预期：跨分类重复保存被拒、错误点名所在分类、catalog 不落盘；去重后保存成功；范围重叠（scripts 与 scripts/tests）保存成功并真实落盘。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testCrossCategoryDuplicateRejected"
}
```

## 未覆盖范围

- UC-01 检视报告生成不改写 catalog（SCEN-09 处置）：负向口径无法断言红灯；现状 i_runDevChanges 无存储写通道，由既有检视用例回归保障，开发收口时以 catalog 内容前后一致复核（结论：不做——负向口径无法对本轮断言红灯，保持既有检视用例回归与 catalog 独立观测承担）。
- 清单对比「未识别技术栈提示」在新口径下的展示形态：本单保留提示（config-scope-024 SC-04 继续守护其文案），其「其余文件只列出你手动添加的」措辞指向 catalog 手动条目后仍然成立，不单独登记用例。
- 「所有代码」「构建代码」「界面代码」三个分类暂无消费方（人工确认第 4 条）：本单只验证其在面板中的配置与展示（SC-01/SC-05/SC-06），不为它们定义读取行为。
