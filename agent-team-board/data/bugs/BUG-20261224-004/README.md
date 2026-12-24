# BUG-20261224-004 设置页「受保护路径」分区一直停在「正在读取受保护路径清单…」，不显示清单也不报错

- 状态：submitted（待人工接受）
- 归属：独立 Bug
- 创建：2026-12-24T02:44:57.579Z
- 引入来源：REQ-20261220-004（经 `atb list` 核验存在；引入提交 fd4411bff。该需求上线了设置页「受保护路径」只读分区，但读取调用漏传 `components` 参数，分区自上线起一直停在加载占位语）

## 问题现象

打开任意项目的看板设置页，「受保护路径」分区永远显示加载占位语「正在读取受保护路径清单…」，既不显示清单内容也不报错，观察多久都一样。

已查明的事实（用户报告 + 看板 agent-team-board 项目实测复现 + 代码定位）：

- 接口本身正常：在页面里直接请求 `GET /api/protected-paths` 返回 200（约 0.6 秒），agent-team-board 项目当前返回「清单未配置」形态。
- 根因（代码定位，`scripts/web/app.js` 的 `f_loadProtectedPathsView`）：调用 `window.ATBActions.settings.fetchProtectedPaths()` 时没有传 `components` 参数，而该动作的实现是 `(components) => i_fetchApi('/api/protected-paths', {}, components.state.project)`，不传参数会在调用瞬间同步抛出「Cannot read properties of undefined (reading 'state')」。
- 错误为什么被丢弃：`f_protectedPathsSettingsHtml()` 先发起读取、再返回分区的 HTML。同步抛错发生在分区还没插入页面的时刻，`f_loadProtectedPathsView` 的 catch 里 `document.getElementById('protectedPathsBlock')` 取到 null，`if (block)` 直接跳过——错误既没显示也没上报，占位文字就一直留着。
- 调用链核对（四道检查步骤四）：`fetchProtectedPaths` 全仓只有这一处调用点漏传参数；同域其他动作（`fetchReleaseDiffDeclares`、`saveTaskSettingsFlow` 等）都按 `({ state })` 形态传参，没有同类问题。

scripts/tests 下没有覆盖该分区渲染的用例（缺口成因见下文「为什么原有用例没拦住」）。

## 复现步骤

1. 启动看板（`atb serve`）并打开任意项目的看板页面（复现实测用的是 agent-team-board 项目本身）。
2. 点击左上「设置」进入设置页，保持在默认的「任务流程」面板。
3. 找到「受保护路径」分区，观察超过 10 秒。

实际结果：分区一直显示「正在读取受保护路径清单…」。无论项目里有没有 `arch/protected-paths.json`、接口成功还是失败，占位语都不消失，也没有任何错误提示。

## 为什么原有用例没拦住（2026-12-24 调度员核对）

- 「设置页只读展示」在 REQ-20261220-004 里不是编号规格，只写在「界面设计」第 3 条与验收说明里；分析完成时只核对「每条编号规格至少一个用例」，没编号的内容不在核对范围内。
- 该单 test-cases.md 的未覆盖范围 UC-02 把「设置页只读展示」和人工确认操作一起列为「不处理」，理由是未实现的界面控件在自动化里只会超时、不算有效红灯，并写明「开发阶段按 UI 分区补用例，最终以人工验收为准」。设置页只是把接口返回的文字显示出来，不需要点任何控件，这个理由对它不成立。
- 上报时的检查只管「开发新增的用例要登记」，不会回头核对分析阶段答应由开发阶段补的用例，所以那句承诺没有环节兜底。
- 该需求唯一的测试文件 scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs 只测合回拦截逻辑，前端这段渲染代码没有用例。

本单用例直接补上这个缺口：四条红灯用例覆盖分区渲染的四个分支（见预期行为），其中 SC-04 同时断言请求真实发出——缺陷下请求在发出前就同步抛错，请求账本为空，一并被拦。

## 规格

修复方式见 design.md；修复后分区按接口结果渲染，编号规格如下（与 test-cases.md 的 EXPECT 条目逐项映射）：

- EXPECT-01 清单正常返回时显示文件位置与生效模式：仓库根存在 arch/protected-paths.json 且 JSON 合法、paths 非空时，打开设置页「任务流程」面板，分区离开占位语「正在读取受保护路径清单…」，显示清单文件位置 arch/protected-paths.json、生效模式条数与每条模式本身，读取请求真实发出且恰好一次。
- EXPECT-02 清单未配置时显示未配置提示：仓库根没有 arch/protected-paths.json 时，分区离开占位语，显示「未配置（仓库根没有 arch/protected-paths.json）」与「所有上报照常自动合回」的行为说明。
- EXPECT-03 清单损坏时显示解析错误与修复指引：清单文件存在但 JSON 无法解析（接口正常返回 ok=false）时，分区离开占位语，显示「清单无法解析」与修复指引「请修复 arch/protected-paths.json 后再看板重试」，不做任何增删改。
- EXPECT-04 读取失败时分区内显示失败原因：读取接口失败（如 503 带服务端 error 文案）时，分区离开占位语，在分区内显示「读取失败：原因」，请求真实发出恰好一次。

## 预期行为

修复方式：`f_loadProtectedPathsView` 调用改为 `window.ATBActions.settings.fetchProtectedPaths({ state })`（与同域其他动作的传参形态一致）。修复后分区按接口结果渲染，四个分支分别是：

### EXPECT-01 清单正常返回时显示文件位置与生效模式

前置：仓库根存在 `arch/protected-paths.json`，JSON 合法且 `paths` 非空（如 `["hooks/**", "arch/**"]`）。
打开设置页「任务流程」面板后，分区离开占位语，显示清单文件位置 `arch/protected-paths.json`、生效模式条数（如「当前生效 2 条模式」）与每条模式本身；读取请求真实发出且只发一次（只读展示，不重复拉取）。

### EXPECT-02 清单未配置时显示未配置提示

前置：仓库根没有 `arch/protected-paths.json`。
分区离开占位语，显示「未配置（仓库根没有 arch/protected-paths.json）」与「所有上报照常自动合回」的行为说明。

### EXPECT-03 清单损坏时显示解析错误与修复指引

前置：`arch/protected-paths.json` 存在但 JSON 无法解析（接口正常返回 200、`ok=false` 形态）。
分区离开占位语，显示「清单无法解析」与修复指引「请修复 arch/protected-paths.json 后再看板重试」，不做任何增删改。

### EXPECT-04 读取失败时分区内显示失败原因

前置：读取接口失败（如 503，服务端带 error 文案）。
分区离开占位语，在分区内显示「读取失败：原因」（如「读取失败：受保护路径清单暂不可读」）；请求真实发出恰好一次——缺陷下请求在发出前就同步抛错，该断言同时拦住「错误发生在请求之前」的回归。

### 界面设计

分区结构与样式沿用 REQ-20261220-004 既有设计，本单不改界面：分区标题「受保护路径」+ 一句说明文字 + 回填块（`#protectedPathsBlock`），初始占位语「正在读取受保护路径清单…」，接口返回后原地替换为四种形态之一（清单列表 / 未配置 / 解析错误 / 读取失败），无新增控件、无交互。可交互演示见[界面展示](./ui-demo.html)（按钮切换四种接口形态，含占位语初始态）。

### 界面展示

[./ui-demo.html](./ui-demo.html) —— 内联 CSS/JS、无外网依赖；展示占位语初始态与修复后的四种回填形态。

## 验收说明

- 用例映射：EXPECT-01～EXPECT-04 各对应一条红灯用例（SC-01～SC-04，文件 `scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs`），映射与引用明细见 test-cases.md。
- 红灯口径：四例在修复前已真实跑红（4 fail，失败均为断言失败 ERR_ASSERTION，非加载、取消或等待超时形态）；等待回填的 poll 超时由用例捕获后以 assert 失败收口。
- 未覆盖范围：`paths` 为空数组的回填文案分支（「当前不保护任何路径」）未单独立例，理由见 test-cases.md 未覆盖范围。
