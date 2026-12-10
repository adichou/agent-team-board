## 用例统计

共 14 个用例，全部归入 EXPECT-01：沿用 1 个（SC-01），AI 测试补 13 个（SC-02 至 SC-14，2026-12-06）。

- 沿用的 SC-01（scripts/tests/ui/site/site-i18n.test.mjs，方法 test_SC_SITE_I18N_01_顶栏切换往返）：输入仍是一条待接受需求，保留已有全部断言并补切换前中文筛选档的基线断言，用于区分初始渲染错误和语言还原错误。其余语言测试的输入与预期不受本单影响。
- 补的 13 个写在本单专属文件 scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs：全部档位、多次往返、英文态重渲染 / 刷新 / 读取失败恢复后再切回、空看板、连点语言按钮、动态计数插值，以及翻译层的记录过期兜底、同值词条整组还原、尾随空格词条。
- 本次新增全部绿灯；另有两处只在回执里报告、不写成用例的观察（属性值不还原、代码注释里的同值组数与实际不符），见文末「测试观察」。

现有 UI 分区通过 i_openBoard 以 litenvi-node 装配环境，启动 scripts/atb.mjs serve，从看板首页进入真实需求页。运行命令：

- `node --test --test-name-pattern=SC-SITE-I18N-01 scripts/tests/ui/site/site-i18n.test.mjs`
- `node --test scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs`

## 背景说明（怎么理解这个 Bug）

英文词典里有多条中文译成同一个英文，例如「待接受」和「等待中」都是 Pending。切到英文没问题，切回中文时程序只能拿英文去反查，反查表一格只能放一条，后写入的「等待中」盖住了「待接受」，筛选档就显示错了。修复的做法是：翻成英文时把每段文字的中文原文记在这段文字自己的节点上，切回中文优先取回原文；没有记录、或记录已经对不上当前文字时，才退回反查表。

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

#### 边界与异常路径

以下用例都在 scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs，由 AI 测试补齐（单号 BUG-20261205-004）。SC-02 至 SC-08、SC-12 至 SC-14 走真实页面：点右上角语言按钮切换；SC-09 至 SC-11 直接用页面里已加载的翻译层（window.ATBI18N）在一段脱离页面的界面上片段上往返，词典和还原逻辑都是页面真实那份，用完把语言恢复原状。

##### SC-02 六档筛选档往返逐档还原

输入：待接受、已接受、已计划、开发中、待测试、已完成各一条条目，中文打开，切英文再切回中文。预期：初始六档依次为「待接受 1 / 已接受 1 / 已计划 1 / 开发中 1 / 待测试 1 / 已完成 1」；英文依次为 Pending 1 / Accepted 1 / Planned 1 / Developing 1 / In test 1 / Done 1；切回中文与初始完全一致。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_SixFilterChipsRoundTrip"}
```

##### SC-03 连续三次往返筛选档不退化

输入：一条待接受条目，连续三轮「切英文、切回中文」。预期：每轮英文为 Pending 1，每轮切回中文都是「待接受 1」——第二次起原文记录被取走又重新记下，往返多次不应退化成「等待中」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_ThreeRoundTripsKeepChip"}
```

##### SC-04 英文态重渲染筛选条后切回仍还原

输入：待接受、已接受各一条，切英文后点「已接受」档（筛选条整块重建），再切回中文。预期：英文为 Pending 1 / Accepted 1 / 其余 0；点档后选中档是 accepted；切回中文六档为「待接受 1 / 已接受 1 / 已计划 0 / 开发中 0 / 待测试 0 / 已完成 0」，选中档仍是 accepted。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_RerenderInEnglishThenRestore"}
```

##### SC-05 英文态刷新后切回中文仍还原

输入：一条待接受条目，切英文后刷新页面，再切回中文。预期：刷新后仍是英文且筛选档 Pending 1；切回中文六档为「待接受 1 / 已接受 0 / 已计划 0 / 开发中 0 / 待测试 0 / 已完成 0」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_ReloadInEnglishThenRestore"}
```

##### SC-06 往返后刷新中文筛选档正确

输入：一条待接受条目，中英往返一次后刷新。预期：刷新后按钮显示 EN，六档为「待接受 1 / 已接受 0 / 已计划 0 / 开发中 0 / 待测试 0 / 已完成 0」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_ReloadAfterRoundTrip"}
```

##### SC-07 空看板筛选档往返还原

输入：空看板，切英文再切回中文。预期：初始六档计数都是 0；英文为 Pending 0 / Accepted 0 / Planned 0 / Developing 0 / In test 0 / Done 0；切回中文与初始一致。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_EmptyBoardRoundTrip"}
```

##### SC-08 语言按钮连点两下停在中文

输入：一条待接受条目，语言按钮快速连点两下（中→英→中）。预期：停在中文——按钮显示 EN、html 的 lang 为 zh-CN，六档为「待接受 1 / 已接受 0 / 已计划 0 / 开发中 0 / 待测试 0 / 已完成 0」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_DoubleClickLangButton"}
```

##### SC-09 原文记录过期时退回词典反查

输入：脱离页面的片段里有两段文字「 待接受 」（带首尾空白）和「需求 9 的原始描述」。切英文；随后把第一段直接改写成 Running（模拟英文态下界面改了这段字，原文记录从此过期）；再切回中文。预期：切英文后为「 Pending 」（空白保留），用户内容「需求 9 的原始描述」不译；英文态再翻一次 Running 不变；切回中文第一段按词典反查为「运行中」，不被过期记录改回「待接受」，第二段原样。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_StaleRecordFallsBack"}
```

##### SC-10 同值词条逐条往返还原各自原文

输入：词典里译成同一英文的 14 组、共 28 条中文（Force close out、Reason (required)、Closing out…、Start、Confirm release、In progress、Reading…、Version、Pending、Running、Summary、Unknown、Checking、View output），每条单独一段，切英文再切回中文。预期：切英文后每条是所在组的英文；切回中文后每条是各自原文（如「强制收尾」与「确认强制收尾」各归各，不互相串）。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_EverySynonymRoundTrips"}
```

##### SC-11 尾随空格词条往返不留残段

输入：一段文字「当前分支：」（英文是带尾随空格的 Current branch: ），切英文后在英文态再翻一次，再切回中文。预期：两次英文都是 Current branch: （带尾随空格）；切回中文为「当前分支：」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_TrailingSpaceEntryRoundTrip"}
```

##### SC-12 往返不改动条目标题

输入：标题为「等待中与待接受的说明」的待接受条目，切英文再切回中文。预期：切回中文后需求列表里标题原样，筛选档为「待接受 1」、其余 0。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_RoundTripKeepsItemTitle"}
```

##### SC-13 读取失败恢复后的筛选档往返

输入：页面首次读取看板注入一次性 503（看板暂不可读），离线态切英文，等轮询自动恢复后切回中文。预期：首读失败时在线标记带 off、筛选条不显示；恢复后筛选档为 Pending 1 / Accepted 0 / Planned 0 / Developing 0 / In test 0 / Done 0，在线标记不再带 off；切回中文为「待接受 1 / 已接受 0 / 已计划 0 / 开发中 0 / 待测试 0 / 已完成 0」。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_RoundTripAfterReadRecovery"}
```

##### SC-14 英文态动态计数切回中文保留插值

输入：两个待接受条目，切英文后勾选第一条，打开批量菜单；切回中文，重新打开批量菜单。预期：英文计数「1 selected」；切回中文计数为「已选 1 项」，勾选不丢。

```code-ref-js
{"path": "scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs", "method": "test_DynamicCountRoundTrip"}
```

## 测试观察（AI 测试，未写成用例）

- 属性值不还原：修复只把原文记在文字节点上，title / aria-label 等属性没有记录。实测把一个元素的 title 设为「待接受」、aria-label 设为「版本」，切英文再切回后变成「等待中」「版本号」。当前页面没有恰好等于这些同值词条的属性值（现有属性都是更长的整句，不命中全文匹配），所以暂不构成可见问题；以后若新增这类属性会复现同类错译。
- scripts/web/i18n.js 里 BUG-20261205-004 的注释写「同值多键共 11 组」，按当前词典实际统计是 14 组（SC-10 按实际 14 组断言）。
