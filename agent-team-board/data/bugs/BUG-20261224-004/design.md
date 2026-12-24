# 设计 — BUG-20261224-004 设置页「受保护路径」分区一直停在「正在读取受保护路径清单…」，不显示清单也不报错

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261220-004（经 `atb list` 核验真实存在）。该需求的开发提交 fd4411bff 上线了设置页「受保护路径」只读分区；分区渲染壳与回填逻辑都在当次落地，但读取调用漏传 `components` 参数，分区自上线起从未成功渲染过内容。该单 test-cases.md 的 UC-02 把「设置页只读展示」列入未覆盖范围（理由对纯展示分区不成立，见 README「为什么原有用例没拦住」），缺陷因此没有用例拦截。

## 根因分析

调用链（`scripts/web/app.js`）：

1. 设置页渲染任务流程面板时调用 `f_protectedPathsSettingsHtml()`（约 7766 行）：它先 `void f_loadProtectedPathsView()` 发起读取，再 return 分区 HTML——分区此刻还没插入页面。
2. `f_loadProtectedPathsView()`（约 7776 行）第一行就 `await window.ATBActions.settings.fetchProtectedPaths()`，没有传 `components`。
3. 动作实现（`scripts/web/actions/settings.mjs` 约 42 行）是 `(components) => i_fetchApi('/api/protected-paths', {}, components.state.project)`——`components` 为 undefined，读取 `components.state` 时同步抛 TypeError，`fetch` 根本没有发出（红灯用例 SC-04 的请求账本断言可拦住这一点）。
4. 同步抛错落入本函数自己的 catch，但 catch 里 `document.getElementById('protectedPathsBlock')` 取到 null（分区还没进页面），`if (block)` 跳过——错误被静默丢弃，占位语「正在读取受保护路径清单…」永不消失。

全仓核对：`fetchProtectedPaths` 只有这一处调用点；同域其余动作都按 `({ state })` 传参，无同类漏传。

## 方案

最小修复一行：`f_loadProtectedPathsView` 的调用改为 `window.ATBActions.settings.fetchProtectedPaths({ state })`。`f_loadProtectedPathsView` 所在页面环境里 `state` 是既有全局（同文件其他动作调用点同款写法）。

修复后时序自洽：调用合法后 `fetch` 真实发起，`await` 返回时分区 HTML 已随面板插入页面，四个渲染分支（清单列表 / 未配置 / 解析错误 / 读取失败）与 catch 分支各自按既有文案原地回填；分区随页面重绘被移除时迟到回包照旧丢弃（既有 `if (!block) return` 逻辑不动）。

**开源选型（REQ-20260909-015）**：本单是一行参数修复，不引入任何依赖，无需评估开源库；不创建 licenses.md。

## 风险与边界

- 改动面只有 app.js 一行调用；分区 HTML、渲染分支文案、服务端接口均不动，REQ-20261220-004 的既有行为（清单匹配、合回拦截）不受影响。
- `state.project` 在页面装配期即就绪（其他同款调用点同环境下正常工作），无新增时序风险；接口失败时用户第一次获得分区内的「读取失败：原因」提示，不再静默。
- 回归防护：四条红灯用例覆盖四个渲染分支并断言请求真实发出恰好一次；用例文件 `scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs`。
