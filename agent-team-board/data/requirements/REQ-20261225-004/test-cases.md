# 测试用例 — REQ-20261225-004 设置「项目目录」分区去掉「所有代码」配置项

> TDD 流程：分析轮（litenvi v2）产出并登记红灯用例，开发按已确认用例实现后跑绿。

## 用例统计

本单共登记 3 个红灯用例（全部为本单新行为），分布在 1 个新测试文件：

| 规格维度 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| SPEC-01 分类表收敛七行 | SC-01 | `scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` / `testDirsPanelSevenRows` |
| SPEC-02 提示文案七行与中英文同步 | SC-02 | 同上 / `testHintSevenRowsAndI18nSync` |
| SPEC-03 旧「所有代码」条目读取丢弃、保存不写回 | SC-03 | 同上 / `testLegacyAllCodeDropped` |

「其他功能不受影响」（消费方读取与既有交互回归，README 规格节的正文段）没有可产生红灯的新行为，不作编号规格、由既有用例护栏承接，见 UC-01。

当前红绿结果（2026-12-25 交回分析轮实测，实现已在停放工作区完成）：本单 3 例全绿、既有面板用例 6 例全绿；lint（`npx eslint <两份测试文件>`，即仓库 `npm run lint` 同规则）0 错误 0 警告。上轮分析实测 3 例红灯，首个失败点均为目标断言（SC-01 行数 `8 !== 7`、SC-03 allCode 行 `1 !== 0` 为即时 ERR_ASSERTION；SC-02 红在「七行」文案断言），非等待超时或加载错误，实现完成后随实现转绿。

**交回分析修订记录（SC-02 词典访问路径）**：开发实现后实测发现 SC-02 的词典断言访问路径写错——`i_pageI18n()` 返回的是页面 i18n 层挂载的 `globalThis.ATBI18N`，词典挂在它的 `_dict` 下（顶层键 EN / EN_DYNAMIC / ALLOWLIST），原用例写成 `dict.EN` 恒为 undefined，会先抛 TypeError 而不是落在词典断言上（上轮红灯停在更早的提示文案断言，未执行到该行）。按既有口径（同 `scripts/tests/ui/setting/i18n-toast.test.mjs`）修订为 `i_pageI18n()._dict.EN`，修订后实测词典断言命中真实词条（七行译文为 all seven rows、八行词条已删除）。执行命令：

```bash
npx eslint scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs
node --test scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs
node --test scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs
```

**分区与入口**（交接记录）：新用例在 `scripts/tests/ui/setting/`（ui 分区），入口为清单 `uiTest.startup: 'atb serve'` 真实启动 + 浏览器导航首页；helper 链 `i_openSettings → i_openBoard`（`scripts/tests/lib/lite-board.mjs` 装配，实际调用）；英文词典断言经 `i_pageI18n`（`scripts/tests/lib/i18n-page-script.mjs`）的显式 Node 契约导入（同 `i18n-toast.test.mjs` 口径，ui 入口由本文件页面用例承接）。独立观测面：`runtime/project-dirs/catalog.json` 落盘（内存卷）。

**用例影响（既有用例修订）**：本单移除「所有代码」行后，既有面板用例按新行为修订如下；修订后在实现前后均绿（上轮红灯仅本单新用例三例，随实现转绿）。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261221-004 SC-01 项目目录导航与七行分类表 | `project-dirs-panel-req-20261221-004.test.mjs` / `testProjectDirsNavAndRows` | SPEC-01 八行变七行 | 行数 8→7、行序去 allCode、「+ 添加」行清单去 allCode | 修改（断言与注释随七行更新；实现完成后已随实现转绿） | 见上方命令 |
| REQ-20261221-004 SC-02 条目显示形态与默认手动两行 | 同文件 / `testRowDisplayRules` | SPEC-01 移除 allCode 行 | 种子去掉 allCode 条目、删除 scripts 条目显示断言 | 修改（该行不存在后原断言必然失败；目录条目显示形态改由 docs 行承载） | 见上方命令 |
| REQ-20261221-004 SC-03 保存才生效与取消回滚 | 同文件 / `testSaveCancelSemantics` | SPEC-01（仅数据清理） | 种子去掉 `allCode: []` 空键 | 修改（无断言变化；种子数据与新分类表对齐） | 见上方命令 |
| REQ-20261221-004 SC-05 eslint 配置优先与只读行 | 同文件 / `testEslintConfigPriority` | SPEC-01 / SPEC-02 | 无断言变化 | 修改（注释「八行全部可改」改「七行」） | 见上方命令 |
| REQ-20261221-004 SC-06 跨分类重复被拒与范围重叠允许 | 同文件 / `testCrossCategoryDuplicateRejected` | SPEC-01 移除 allCode 行 | 范围重叠场景由 allCode+tests 改为 tests+skills 两行表达，落盘断言同步 | 修改（语义不变：跨分类范围重叠仍允许） | 见上方命令 |

不受影响的既有用例（核查依据）：`scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs` 不引用 allCode / 八行；`scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` 与 7 份 `scripts/tests/ui/build/release-diff-*.test.mjs` 只在 catalog 种子里写 `allCode: []` 空数组，读取归一丢弃未知键后无行为差异，且无任何 allCode 断言；`scripts/tests/ui/setting/i18n-toast.test.mjs` 只查词典结构与单号清洁，不绑定具体词条。

## 场景登记

- SCEN-01 无 `eslint.config.mjs` 的项目打开「项目目录」面板：分类表七行、无「所有代码」行、提示写「七行」。（对应：SPEC-01 SC-01；SPEC-02 SC-02）
- SCEN-02 有 `eslint.config.mjs` 的项目打开面板：顶部提示保持「已读取 eslint.config.mjs…」原文，四项目录类仍只读。（对应：SPEC-02 SC-02）
- SCEN-03 已保存数据遗留旧「所有代码」条目时打开面板并保存：读取静默丢弃不报错、其他分类照常显示与落盘、「所有代码」键不再写回。（对应：SPEC-03 SC-03）
- SCEN-04 在面板对其他分类增删条目、保存与取消：交互与状态反馈与去掉之前一致。（处置：UC-01）
- SCEN-05 保存校验对「所有代码」分类键的 API 层拒绝。（处置：UC-02）
- SCEN-06 清单对比、代码检视报告、测试运行器读取分类结果不变。（处置：UC-01）

## 具体用例

### SPEC-01 设置面板移除「所有代码」行

规格原文：设置面板移除「所有代码」行：「项目目录」分区的分类表由八行变七行，第一行为「测试代码」，其余六行的顺序、只读与否、默认行与手动行的显示方式都不变。

#### 正常流程

##### SC-01 分类表收敛为七行且无所有代码行

- 前置数据：无 `eslint.config.mjs` 的 JS 项目（内存卷种子 `package.json`）。
- 真实入口操作：设置 → 左栏「项目目录」导航。
- 预期：分类表恰七行，按 测试代码/构建代码/界面代码/SKILLS 文件/配置文件/产品使用文档/对外接口文件 固定顺序；无 `allCode` 行与其「+ 添加」入口；其余可改行「+ 添加」保留。
- 独立观测：面板 DOM 行的 `data-pd-row` 键序列（即时 count 与 deepEqual 断言）。
- 实际文件/方法：`scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` / `testDirsPanelSevenRows`。
- 当前状态：绿（实现已完成；上轮红灯为实得八行，`8 !== 7`）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs",
  "method": "testDirsPanelSevenRows"
}
```

### SPEC-02 提示文案同步

规格原文：提示文案同步：未检测到 `eslint.config.mjs` 时，面板顶部提示由「未检测到 eslint.config.mjs：八行都可以在下面修改或补充。」改为「未检测到 eslint.config.mjs：七行都可以在下面修改或补充。」，英文词典同步改译（seven rows）；已检测到时的提示中英文都不变。

#### 正常流程

##### SC-02 提示文案七行与中英文词典同步

- 前置数据：其一无 `eslint.config.mjs`，其二写入该文件。
- 真实入口操作：分别打开「项目目录」面板读顶部提示行；词典经页面 i18n 层 Node 契约导入核对。
- 预期：未检测到时提示逐字为「未检测到 eslint.config.mjs：七行都可以在下面修改或补充。」；EN 静态词典含该句词条且译文含 all seven rows、不再保留「八行」词条；已检测到时提示仍以「已读取 eslint.config.mjs」开头（不变项）。
- 独立观测：面板提示行文本 + `globalThis.ATBI18N._dict.EN` 词典键值（词典挂 ATBI18N 的 `_dict` 下，经 `i_pageI18n()._dict` 取）。
- 实际文件/方法：`scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` / `testHintSevenRowsAndI18nSync`。
- 当前状态：绿（实现已完成；上轮红灯为提示仍写「八行」，词典断言经交回分析修订访问路径后实测命中词条）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs",
  "method": "testHintSevenRowsAndI18nSync"
}
```

### SPEC-03 分类表收敛为七类（读取丢弃旧条目）

规格原文：分类表收敛为七类：共享存储 `agent-team-board/runtime/project-dirs/catalog.json` 的分类表、保存校验、读取接口（GET /api/project-dirs）都不再包含「所有代码」；已保存的条目里如果还有旧的「所有代码」条目，读取时静默丢弃（不报错、不影响其他分类），之后的保存把剩余七类原样落盘、旧的「所有代码」键不再写回。

#### 正常流程

##### SC-03 旧所有代码条目读取丢弃且保存不再写回

- 前置数据：catalog 预置 旧「所有代码」scripts 目录条目 + 配置文件 `config/extra.ini` + 产品使用文档 `docs/guide`。
- 真实入口操作：打开面板 → 点配置文件条目 × → 点「保存」。
- 预期：面板无「所有代码」行、其余条目正常显示（读取不报错）；保存状态「已保存」；catalog 落盘后 manual 不含 allCode 键、docs 条目原样保留、config 条目真实删除。
- 独立观测：面板 DOM + 内存卷 catalog 文件内容（非 HTTP 回包互证）。
- 实际文件/方法：`scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` / `testLegacyAllCodeDropped`。
- 当前状态：绿（实现已完成；上轮红灯为 allCode 行仍渲染、保存后 allCode 键仍写回）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs",
  "method": "testLegacyAllCodeDropped"
}
```

边界说明：「保存校验不再包含所有代码」指保存校验对 allCode 分类键按未知分类拒绝。它与读取丢弃由同一份服务端分类表（`project-dirs-store.mjs` 的分类键表）承载：分类键移除后，保存校验与读取归一自动不再认识该键；页面控件在七行面板下构造不出含 allCode 的草稿，故该半边没有独立用户可见行为，不单独登记红灯用例，见 UC-02。

## 未覆盖范围

- **UC-01 「其他功能不受影响」的回归保证不由本单红灯用例承载**：清单对比、代码检视报告、测试运行器三个消费方本来就不读「所有代码」（该行自登记起没有默认规则与匹配语义，REQ-20261221-004 人工确认第 4 条），移除后没有可产生红灯的新行为；面板增删 / 保存 / 弹窗交互（SCEN-04）与消费方读取（SCEN-06）的既有行为规格属于 REQ-20261221-004 已确认范围。回归由下列既有用例护栏承接（本轮修订后实测通过，旧面板文件 6 例全绿）：清单对比 `scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` 等 release-diff 系列；代码检视 `scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs`；面板交互 `scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` SC-02～SC-06；测试目录解析 `scripts/tests/ui/setting/project-dirs-migration-req-20261221-004.test.mjs`。（结论：不处理——被承接的回归用例已存在、本轮修订后实测通过，移除无读取方的空行不引入新风险；消费方分类结果一致性随开发收口的全量关联用例与发布前全量测试继续核验）
- **UC-02 保存校验对「所有代码」分类键的 API 层拒绝（SCEN-05）不单独登记**：该拒绝与读取丢弃共用同一份服务端分类键表，无独立用户可见行为；真实页面的保存控件构造不出含该分类的草稿，而 ui 分区禁止以写请求代替用户交互（`atb/no-fake-page-interactions-in-test`），bin 分区为此单点行为引入整套 `atb serve` 装配不成比例。主路径（读取丢弃 + 保存不写回）由 SC-03 从真实面板覆盖；分类键移除后保存校验的未知键拒绝由既有保存校验逻辑承载，开发实现时随分类表一并生效，全量测试中的跨分类重复保存用例（旧文件 SC-06）继续守护保存校验可用。（结论：不处理——保存校验随服务端分类键表移除自动收敛，主路径已由 SC-03 真实面板覆盖，无用户可见缺口）
