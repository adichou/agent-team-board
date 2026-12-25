# 用例 — BUG-20261225-002 设置页新增模块开关分区后三个存量分区计数用例断言 7→8 修订

## 用例统计

本单不新增产品行为用例，交付物是**修订 3 条他人条目的既有已确认用例**（设置分区计数与清单断言 7→8），修订依据在下方影响表列明，已于本单工作区内完成修订并实测验证：

- 总用例数：受影响并修订 3 例（SC-01、HP-OFFLINE-01、SC-SETTINGS-LAYOUT-01）；不受影响、核查后确认无需改动的，有三组——①三个红灯文件内的其余 8 例（SC-02/03/04、HP-OFFLINE-02/03、SC-SETTINGS-LAYOUT-02/03/04）；②同装配面的设置页其余用例（settings.test.mjs 15 例）；③REQ-20261219-004 自有用例（build-flag-beta 2 例、build-flag-default 4 例）。
- 预期行为对应：EXPECT-01（计数与清单与确认后的八分区布局一致）→ 修订的 3 例（SC-1 / SC-2 / SC-3）；EXPECT-02（其余断言零放宽、修订后全绿）→ 同 3 例的保留断言与同装配面回归（SC-4）。
- 涉及测试文件：`scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`（4 例）、`scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`（3 例）、`scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（4 例）。
- 执行结果（如实）：修订前三文件实测红灯——4 例 1 红、3 例 1 红、4 例 1 红，均红在各自第一条分区计数断言（`8 !== 7`，ERR_ASSERTION，非超时/取消/加载错误）；修订后 `npm run lint` 0 错误 0 警告，三文件全量 `node --test` 分别 4/4、3/3、4/4 全绿；交叉验证 settings.test.mjs 15/15 绿、build-flag-beta 2/2 绿、build-flag-default 4/4 绿，未产生新外溢。
- 本单声明**没有红灯用例**（refine done 以 `--no-red-tests` 收尾）：本单无新增产品行为——页面八分区是 REQ-20261219-004 已确认交付且实现正确的现状，登记红灯的门槛对象不存在；三条受影响用例修订前的红灯已在下方影响表留痕，修订后必须为绿——这正是本单的验收本身。故本文档不设 code-ref-js 登记块。
- 未覆盖范围：UC-1（旧装配下断言仍精确失败，不在本轮实测），见文末登记。

### 四道固定检查的核对留痕

1. **影响通道（写预期行为前列全）**：受影响对象是「设置页左栏分区清单的测试断言」。从用户入口看，左栏分区只经设置页一个通道到达用户；从对象出发反查（被谁断言、在哪里清点），断言分四类落点——中文导航计数与清单、英文导航清单、面板遍历切换、特定按钮存在性/面板内容。前两类与遍历各有一处过时（即三条红灯），存在性与内容类不受第八分区影响（核查依据见下方影响表第 4 行）。
2. **控件清单（写用例前逐控件列「点击后独立结果」）**：本单新增/改动的可点击控件为零（不改生产代码）。左栏八个入口按钮的「点下去」独立结果由修订后的 HP-OFFLINE-01 预期 4 遍历覆盖（每面板切入后 `.cx-config` 可见）；「模块开关」面板内开关项的点击结果属 REQ-20261219-004 自己的用例覆盖（build-flag-beta / build-flag-default，交叉验证绿），本单不重复登记。
3. **测试数据形状**：本单断言对象是导航按钮清单（`allTextContents` / `count()`），不涉及工具输出提取；种子沿用既有标准看板装配，无新增测试数据。
4. **上下文调用链（Bug 定根因）**：能力入口是 `scripts/web/app.js` 的 `f_paintSettingsView`（约 8340 行，无条件渲染八个 `settings-nav-item`），消费方是经 `i_openSettings` 打开设置页的全部 UI 用例。反查全部设置分区计数使用点：`scripts/tests/` 下对「设置分区」导航的精确总数断言仅三条（即三个红灯文件）；`site-nav.test.mjs` / `site-layout.test.mjs` / `layout-req-20261124-001.test.mjs` / `project.test.mjs` 等顶栏导航用例已随 74b998dc5 修订且与本断言无交集；其余 20 余处设置导航引用均为特定按钮存在性（如「官网配置」=0、「定时发布」=1）或面板内部断言，第八分区不影响其结果。**无其他使用点存在同类问题，不扩大改动范围，无需挂起征求人工意见。**

### 用例影响（修订登记）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 设置导航新增项目目录面板且默认面板不变 | scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs / testProjectDirsPanelAddedAndSwitchable | EXPECT-01 / EXPECT-02：确认布局由七类演进为八类（REQ-20261219-004 SPEC-04 新增「模块开关」插在「数据布局」之后） | 预期 2 计数断言 7→8、中文清单末尾加入「模块开关」 | 修改：按确认后的八分区事实更新计数与清单；默认面板、面板切换、英文 Project directories 断言与场景步骤不变。原因：断言事实过时（8 !== 7 确定性红灯），如实更新为唯一不放宽的修法（参照 BUG-20261212-002 同类先例） | `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`（修订前 4 例 1 红；修订后 4/4 绿） |
| HP-OFFLINE-01 设置页八类分区且无官网入口（标题「七类」改「八类」） | scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage（方法名按该文件既有注记保留不改——多处既有条目文档按名引用） | EXPECT-01 / EXPECT-02：同上 | 预期 1 计数 7→8、中文清单加入「模块开关」；预期 4 面板遍历加入「模块开关」（原遍历缺第八面板）；预期 5 英文清单加入「Module flags」 | 修改：计数、中英文清单与遍历补第八分区；官网下线断言（无入口/面板/字段/文案、英文无 Website configuration）逐字保留。原因：同上 | `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`（修订前 3 例 1 红；修订后 3/3 绿） |
| SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入 | scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | EXPECT-01 / EXPECT-02：同上 | 预期 1 计数断言 7→8 | 修改：仅计数断言与注释/单号注记；草稿保留、面板切换、零保存断言与切换步骤不动。原因：同上 | `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（修订前 4 例 1 红；修订后 4/4 绿） |
| SC-02/03/04、HP-OFFLINE-02/03、SC-SETTINGS-LAYOUT-02/03/04（8 例） | 同上三文件各自方法 | 无变化：不断言分区总数；「受保护路径」分区计数、官网下线存在性、保存落盘、响应式、读失败重试在八分区下依然成立 | 无 | 保留（核查后未动）：逐例读断言确认不涉及分区总数，修订后随所在文件全量跑绿 | 随所在文件 `node --test` 全量执行，均绿 |
| settings.test.mjs（15 例）、build-flag-beta / build-flag-default（2+4 例） | scripts/tests/ui/setting/settings.test.mjs、scripts/tests/ui/build/… | 无变化：前者已随 74b998dc5 适配模块开关口径，后两者是 REQ-20261219-004 自有用例 | 无 | 保留（核查后未动），作为同装配面交叉验证 | `node --test scripts/tests/ui/setting/settings.test.mjs` 15/15 绿；`node --test scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs` 2/2 绿；`node --test scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` 4/4 绿 |

## 具体用例

### EXPECT-01 分区计数与清单断言与确认后的八分区布局一致

#### 正常流程

##### SC-1 修订后的 SC-01 精确断言八入口且默认面板不变

对应预期行为：EXPECT-01。前置数据：标准看板（含 REQ-20261219-004 合入的装配）。入口操作：`i_openSettings` 打开真实设置页，等导航绘制完成后清点左栏「设置分区」。预期：恰 8 个分类入口，deepEqual 清单为 任务流程 / 项目目录 / 定时发布 / 依赖库调试 / 上架目标 / Git 工作流 / 数据布局 / 模块开关；默认面板仍为任务流程，「项目目录」仍插在第二位。独立观测：`nav.getByRole('button').allTextContents()` 精确 deepEqual + `names.length` 等值断言，不是不等式放宽。实际文件/方法：project-dirs-panel-req-20261224-003.test.mjs / testProjectDirsPanelAddedAndSwitchable。本轮结果：修订前红灯（8 !== 7），修订后绿。

##### SC-2 修订后的 HP-OFFLINE-01 中英文清单与面板遍历均含第八分区

对应预期行为：EXPECT-01。前置数据：标准看板。入口操作：打开设置页清点左栏，遍历全部面板，再切英文界面清点导航。预期：中文恰 8 个入口且无「官网配置」，deepEqual 清单含「模块开关」；八个面板均可切入并展示 `.cx-config` 内容（遍历含「模块开关」）；英文导航恰 8 个入口且无 Website configuration，deepEqual 清单含 Module flags。独立观测：中英文两条 `allTextContents` deepEqual 与逐面板 `.settings-panel:not([hidden]) .cx-config` 可见断言。实际文件/方法：settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage。本轮结果：修订前红灯（8 !== 7），修订后绿。

##### SC-3 修订后的 SC-SETTINGS-LAYOUT-01 精确断言八入口且草稿断言不变

对应预期行为：EXPECT-01。前置数据：标准看板。入口操作：打开设置页清点左栏，编辑自动计划草稿并跨面板往返，上架目标单选往返。预期：左栏恰 8 个分类入口、无「官网配置」；草稿保留与零保存断言逐字不变且通过。独立观测：`nav.getByRole('button').count()` 等值断言 8 + `#tsAutoPlan` checked / `input[name="releaseTarget"][value="app-store"]` checked。实际文件/方法：settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts。本轮结果：修订前红灯（8 !== 7），修订后绿。

#### 异常流程

豁免专用用例：本单为既有确认用例断言的事实性修订，无新增错误处理行为；断言仍精确计数（非放宽），旧装配（无第八分区）下修订后的断言仍应失败——由断言形态本身保证（等值/deepEqual，非「至少」不等式），无独立旧环境可实测，已在文末「未覆盖范围」UC-1 如实登记。

### EXPECT-02 其余既有断言零放宽、修订后相关文件与同装配面用例全绿

#### 正常流程

##### SC-4 同文件其余用例与同装配面用例随修订回归全绿（保留断言未受影响）

对应预期行为：EXPECT-02。前置数据：同上。入口操作：三个修订文件全量 `node --test`，并对同装配面的 settings.test.mjs、build-flag-beta、build-flag-default 交叉验证。预期：SC-02/03/04（受保护路径分区、只读形态）、HP-OFFLINE-02/03（官网读写下线、读失败局部隔离）、SC-SETTINGS-LAYOUT-02/03/04（保存落盘、响应式、读失败重试）全部通过，证明修订未波及保留断言；同装配面用例全绿；`npm run lint` 0 错误 0 警告。独立观测：逐文件 `# tests / # pass / # fail` 计数与 lint 退出码。实际文件/方法：上述五份测试文件全部用例。本轮结果：4/4、3/3、4/4 全绿；settings.test.mjs 15/15、build-flag-beta 2/2、build-flag-default 4/4 全绿；lint 通过。

#### 异常流程

豁免专用用例：修订只更新过时事实，不新增异常分支；失败恢复类既有用例（HP-OFFLINE-03、SC-SETTINGS-LAYOUT-04 等）已在 SC-4 随文件全量回归覆盖，不另设专用用例。

## 场景登记

- SCEN-1 三条用例的中文分区计数与清单断言过时（各 1 处，`8 !== 7` 稳定红灯）——按确认布局如实修订为八入口并在清单补「模块开关」（对应：EXPECT-01 SC-1）
- SCEN-2 英文导航清单断言过时（缺 Module flags）与面板遍历断言缺第八面板——同批修订，保持中英同步与「八面板均可切换」成立（对应：EXPECT-01 SC-2）
- SCEN-3 断言修订不得放宽验证标准（精确计数而非不等式），且草稿/官网下线等保留断言逐字不动（对应：EXPECT-01 SC-3）
- SCEN-4 修订波及面核查：三文件其余 8 例与同装配面用例（settings.test.mjs、build-flag-beta/default）不受第八分区影响，全量回归留证（对应：EXPECT-02 SC-4）
- SCEN-5 「旧装配（无第八分区）下修订后断言仍应失败」的实测验证（处置：UC-1）

## 未覆盖范围

- UC-1 旧装配（回退 REQ-20261219-004 后的页面，无「模块开关」第八分区）下修订后的断言仍应失败，以证明修订未放宽验证标准。（结论：不在本轮实测——需要一份回退已合入需求的独立装配环境，本单无此环境；保障改为断言形态本身：计数为等值断言、清单为 deepEqual，不含「至少」类不等式，第八分区缺席时必然失配。与 BUG-20261212-002 先例同一口径。）
