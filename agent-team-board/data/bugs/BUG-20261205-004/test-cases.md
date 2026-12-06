## 用例统计

1 个回归用例，归入 EXPECT-01。沿用现有 SC-SITE-I18N-01（scripts/tests/ui/site/site-i18n.test.mjs，方法 test_SC_SITE_I18N_01_顶栏切换往返）。输入仍是一条待接受需求，保留已有全部断言并补切换前中文筛选档的基线断言，用于区分初始渲染错误和语言还原错误。其余语言测试的输入与预期不受本单影响。

现有 UI 分区通过 i_openBoard 以 litenvi-node 装配环境，启动 scripts/atb.mjs serve，从看板首页进入真实需求页。运行命令为 `node --test --test-name-pattern=SC-SITE-I18N-01 scripts/tests/ui/site/site-i18n.test.mjs`。

## 受影响用例与修订说明（2026-12-06 开发交回分析）

- 受影响用例：SC-SITE-I18N-01（scripts/tests/ui/site/site-i18n.test.mjs，方法 test_SC_SITE_I18N_01_顶栏切换往返）第 41 行——切回中文后的筛选档断言。
- 修订原因（开发交回，证据 run-20261206-807）：该断言原为精确 `innerText() === '待接受 1'`，但筛选档元素已随 REQ-20261010-012 改为竖排布局（writing-mode: vertical-rl + flex），档位文案与计数是两个 flex 盒子，浏览器 innerText 在盒间恒插入换行（初始中文态实测即「待接受\n1」），精确相等在任何语言态都无法通过，属用例断言写错，不是业务实现问题。
- 修订内容：断言改为 `toHaveText('待接受 1')` 空白归一化形态（与切换前基线断言同口径）。只改断言形态，不改业务语义——预期文本仍是「待接受 1」，切回中文若显示「等待中 1」断言仍会失败。
- 词典同值覆盖修复（scripts/web/i18n.js，zh→en 改写前 WeakMap 记录原文、切回 zh 校验还原）已在工作区停放落地，修订后本用例预期绿。

## 具体用例

### EXPECT-01 需求筛选档往返后恢复中文原文

#### 正常流程

##### SC-01 中文筛选档切换英文后可还原

以一条待接受需求进入中文首页。独立观察同一筛选档的初始中文文案、第一次点击语言按钮后的英文文案，以及第二次点击后的中文文案，依次应为「待接受 1」「Pending 1」「待接受 1」。切回中文若显示「等待中 1」即为词典同值覆盖回归，断言失败；工作区含词典修复时本用例应为绿。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n.test.mjs", "method": "test_SC_SITE_I18N_01_顶栏切换往返"}
```
