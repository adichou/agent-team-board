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

1.

## 期望行为
