# BUG-20261224-004 设置页「受保护路径」分区一直停在「正在读取受保护路径清单…」，不显示清单也不报错

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-24T02:44:57.579Z

## 现象

现象：设置页「受保护路径」分区永远显示「正在读取受保护路径清单…」。接口本身正常（页面内直接请求 /api/protected-paths 200，约 0.6 秒返回；agent-team-board 当前返回「清单未配置」）。
原因：scripts/web/app.js 的 f_protectedPathsSettingsHtml 里调用 window.ATBActions.settings.fetchProtectedPaths() 没有传 components 参数，而该动作的实现是 (components) => i_fetchApi('/api/protected-paths', {}, components.state.project)，调用时同步抛出「Cannot read properties of undefined (reading 'state')」。f_loadProtectedPathsView 的 catch 会把错误写进分区，但 f_protectedPathsSettingsHtml 是先发起读取、后返回分区的 HTML，同步抛错时分区还没进页面，readBlock() 取到空，错误被丢弃，占位文字就一直留着。已在看板 agent-team-board 项目设置页实测复现。
引入来源：REQ-20261220-004（fd4411bff）。scripts/tests 下没有覆盖该分区的用例。
期望：分区显示清单内容或「未配置」提示；读取失败时在分区内显示「读取失败：原因」；同步补上覆盖用例（正常返回、未配置、读取失败三种）。

## 复现步骤

1. 打开任意项目的看板，进入「设置」页。
2. 找到「受保护路径」分区，观察超过 10 秒。

## 为什么原有用例没拦住（2026-12-24 调度员核对）

- 「设置页只读展示」在 REQ-20261220-004 里不是编号规格，只写在「界面设计」第 3 条与验收说明里；分析完成时只核对「每条编号规格至少一个用例」，没编号的内容不在核对范围内。
- 该单 test-cases.md 的未覆盖范围 UC-02 把「设置页只读展示」和人工确认操作一起列为「不处理」，理由是未实现的界面控件在自动化里只会超时、不算有效红灯，并写明「开发阶段按 UI 分区补用例，最终以人工验收为准」。设置页只是把接口返回的文字显示出来，不需要点任何控件，这个理由对它不成立。
- 上报时的检查只管「开发新增的用例要登记」，不会回头核对分析阶段答应由开发阶段补的用例，所以那句承诺没有环节兜底。
- 该需求唯一的测试文件 scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs 只测合回拦截逻辑，前端这段渲染代码没有用例。

## 期望行为

修复时补渲染用例：渲染设置页后断言分区文字不是占位语「正在读取受保护路径清单…」，分别覆盖接口正常返回、清单未配置、读取失败三种情况。
