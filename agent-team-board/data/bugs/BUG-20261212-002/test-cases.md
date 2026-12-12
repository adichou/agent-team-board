# 用例 — BUG-20261212-002 开板新增定时发布分区外溢：设置分区计数断言 4→5 修订

## 用例统计

本单不新增产品行为用例，交付物是**修订 2 条他人条目的既有已确认用例**（设置分区计数与清单断言 4→5），修订在本文档列明依据后于本单工作区内完成并验证：

- 总用例数：受影响并修订 2 例（HP-OFFLINE-01、SC-SETTINGS-LAYOUT-01）；不受影响、核查后确认无需改动 5 例（HP-OFFLINE-02、HP-OFFLINE-03、SC-SETTINGS-LAYOUT-02～04）。
- 预期行为对应：EXPECT-01（计数与清单与确认布局一致）→ 修订的 2 例；EXPECT-02（官网下线与其余断言零放宽、修订后全绿）→ 同 2 例的保留断言与同文件其余用例的回归。
- 涉及测试文件：`scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`（3 例）、`scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（4 例）。
- 执行结果（如实）：修订前两例实测红灯（均 `5 !== 4`，ERR_ASSERTION 断言失败，非超时/取消）；修订后 `npm run lint` 0 错误 0 警告，两文件全量 `node --test` 分别 3/3、4/4 全绿；交叉验证同装配面的 REQ-20261210-013 设置用例 SC-SR-01/02 全绿，未产生新外溢。
- 本单声明**没有红灯用例**（refine done 以 `--no-red-tests` 收尾）：本单无新增产品行为，登记红灯的门槛对象不存在；两条受影响用例修订前的红灯已在下方影响表留痕，修订后必须为绿——这正是本单的验收本身。故本文档不设 code-ref-js 登记块。
- 未覆盖范围：无。本单断言维度单一（设置页分区计数与清单），不涉及取消、超时、竞态等分支；「旧装配（无定时发布分区）下断言仍失败」由断言仍精确计数 5 保证（未放宽为不等式），不在本轮实测（需回退装配，无独立环境）。

### 用例影响（修订登记）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| HP-OFFLINE-01 设置页分区且无官网入口 | scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage（原名 testSettingsNavHasFourSectionsWithoutHomepage，随修订更名） | EXPECT-01 / EXPECT-02：确认布局由四类演进为五类（REQ-20261210-013 SC-1 新增「定时发布」，插在「任务流程」后） | 预期 1 计数断言 4→5、中文清单加入「定时发布」、英文清单加入「Scheduled release」；预期 4 面板遍历加入「定时发布」（原遗漏第五面板）；用例名「四类」改「五类」 | 修改：按确认后的五分区事实更新计数、清单与遍历；官网下线断言（无入口/面板/字段/文案、英文无 Website configuration）与场景步骤逐字保留。原因：断言事实过时（5 !== 4 确定性红灯），如实更新为唯一不放宽的修法（BUG-20261212-002 design.md 修订决策依据） | `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs`（修订前 HP-OFFLINE-01 红灯 5!==4；修订后 3/3 绿） |
| SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入 | scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts | EXPECT-01 / EXPECT-02：同上，确认布局四类→五类 | 预期 1 计数断言 4→5；草稿保留、面板切换、零保存等其余断言与操作步骤不变 | 修改：仅计数断言 4→5 与注释/单号注记。原因：同上（5 !== 4 确定性红灯；修订依据与不放宽边界见 design.md） | `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs`（修订前 SC-SETTINGS-LAYOUT-01 红灯 5!==4；修订后 4/4 绿） |
| HP-OFFLINE-02 / HP-OFFLINE-03 / SC-SETTINGS-LAYOUT-02～04（5 例） | 同上两文件各自方法 | 无变化：不断言分区数量与清单（官网下线存在性断言在五分区下依然成立） | 无 | 保留（核查后未动）：逐例读断言确认不受分区数影响，且修订后随所在文件全量跑绿 | 随所在文件 `node --test` 全量执行，均绿 |

## 具体用例

### EXPECT-01 分区计数与清单断言与确认后的五分区布局一致

#### 正常流程

##### SC-01 修订后的 HP-OFFLINE-01 在五分区装配下通过并精确断言五入口

对应预期行为：EXPECT-01。前置数据：标准看板（含 REQ-20261210-013 合入的装配）。入口操作：`i_openSettings` 打开真实设置页，清点左栏「设置分区」导航。预期：恰 5 个分类入口，顺序 任务流程 / 定时发布 / 上架目标 / Git 工作流 / 数据布局；英文界面恰 5 个入口且无 Website configuration；「定时发布」面板可切入并展示内容。独立观测：`nav.getByRole('button')` 计数与 `allTextContents` 清单为精确 deepEqual，不是不等式放宽。实际文件/方法：settings-homepage-offline-req-20261210-006.test.mjs / testSettingsNavHasFiveSectionsWithoutHomepage。本轮结果：修订前红灯（5 !== 4），修订后绿。

##### SC-02 修订后的 SC-SETTINGS-LAYOUT-01 在五分区装配下通过且草稿断言不变

对应预期行为：EXPECT-01。前置数据：标准看板。入口操作：打开设置页，编辑自动计划草稿并跨面板往返，上架目标单选往返。预期：左栏恰 5 个分类入口、无「官网配置」；草稿保留与零保存断言逐字不变且通过。实际文件/方法：settings-layout-req-20261031-001.test.mjs / testSettingsPanelSwitchKeepsDrafts。本轮结果：修订前红灯（5 !== 4），修订后绿。

### EXPECT-02 官网下线与其余既有断言零放宽，修订后全绿

#### 正常流程

##### SC-03 同文件其余用例随修订回归全绿（保留断言未受影响）

对应预期行为：EXPECT-02。前置数据：同上。入口操作：两个文件全量 `node --test`。预期：HP-OFFLINE-02/03（官网读写下线、读失败分区隔离）、SC-SETTINGS-LAYOUT-02～04（保存落盘、响应式、读失败重试）全部通过，证明修订未波及保留断言；`npm run lint` 0 错误 0 警告。实际文件/方法：上述两文件全部用例。本轮结果：3/3 与 4/4 全绿，lint 通过；SC-SR-01/02 交叉验证绿。

#### 异常流程

豁免专用用例：本单为既有确认用例断言的事实性修订，无新增错误处理行为；断言仍精确计数（非放宽），旧装配下失败由断言本身保证，无独立旧环境可实测，已在用例统计「未覆盖范围」如实登记。
