## 用例统计

本单共 3 项预期行为，登记 1 个真实行为红灯用例（W1c，它是 REQ-20260911-005 已有的契约用例），同一用例同时覆盖 EXPECT-01（主分组）、EXPECT-02、EXPECT-03；无占位用例。

为什么不新增用例：本单的正确结果就是「既有契约用例 W1c 由红转绿」，W1c 已经从真实页面服务读取发布版 app.js 并做 node:assert 断言，再写一个读同一资源的用例只是重复。W1c 读取的是页面实际加载的 `/app.js`（经 atb serve 真实启动后的 HTTP 响应），不是直接读源码文件；这是该契约（翻译层与应用脚本解耦）唯一可观察的形态，本单沿用不改。

既有用例影响核查（本轮未修改任何测试文件）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| W1c app.js 不引用 i18n 机制 | scripts/tests/ui/i18n/i18n-wiring.test.mjs `test_W1c_app_js_不引用_i18n_机制`（归属 REQ-20260911-005） | EXPECT-01 / 02 / 03 | 输入与预期不变：读取发布版 app.js，不得匹配 /ATBI18N/i 与 /i18n/i | 保留原样：规格就是让它按原文通过，禁止放宽断言；本单只是把它登记为本单红灯用例 | `node --test --test-name-pattern=W1c scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 红灯 |
| W1a index.html 引入顺序 | 同文件 `test_W1a_index_html_引入顺序_i18n_js_在_app_js_之前` | EXPECT-03 | 无 | 保留：修复不触碰 index.html | `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 通过 |
| W1b 顶栏存在 #btnLang | 同文件 `test_W1b_顶栏存在_btnLang_且位于快捷键按钮之前` | EXPECT-03 | 无 | 保留：修复不触碰顶栏 | 同上 → 通过 |
| W2 i18n.js 挂载 ATBI18N | 同文件 `test_W2_i18n_js_挂载_ATBI18N_并持久化` | EXPECT-02 / 03 | 无 | 保留：修复不改 i18n.js | 同上 → 通过 |
| REQ-20261127-001 的定时任务摘要相关用例 | scripts/tests 下该需求名下用例 | EXPECT-02 | 无：注释改动不影响输出文案 | 保留 | 未单独执行（注释改动不影响运行时，属开发阶段回归范围） |

未覆盖范围：EXPECT-02 中「除注释外 app.js 无其他 diff、i18n.js 无改动」属于改动范围约束，由开发收口时的 diff 审查核对，不写成自动化用例（对源码做文本比对的用例会与项目黑盒约束冲突）；修复后 W1c 转绿由开发阶段执行确认。

测试入口说明（atb/no-undeclared-entry-in-test）：W1c 所在文件属于 `ui/` 分区，调用 helper 链为 `i_openBoard`（scripts/tests/ui/lib/lite-board.mjs）→ 真实执行 `atb serve`（package.json bin 声明）→ 浏览器导航到 `http://127.0.0.1:{port}/` 看板首页，再经页面所在服务请求 `/app.js`。litenvi-node 为项目既有依赖，本单未新增依赖，未使用 t_mock/t_inject（无需控制环境边界）。

运行命令与实际结果（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-002，HEAD 71995f1f，修复前）：

- `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` → tests 4 / pass 3 / fail 1：W1c 在 i18n-wiring.test.mjs:39 `assert.doesNotMatch` 抛出 ERR_ASSERTION（诊断「app.js 不应包含 i18n 标识」）。
- `npx eslint scripts/tests/ui/i18n/i18n-wiring.test.mjs --max-warnings 0` → 0 错误 0 警告。

## 具体用例

### EXPECT-01 发布版 app.js 不含 i18n 标识

- 前置环境：看板服务由测试装配通过真实启动命令拉起，浏览器已打开看板首页。
- 系统触发：从页面所在服务读取 `/app.js` 的全文。
- 预期结果：全文不匹配 `/i18n/i`，也不匹配 `/ATBI18N/i`；即 app.js 的代码与注释里都不出现「i18n」「ATBI18N」字样（不区分大小写）。本单的做法是把第 4514 行注释改成不含该字样的措辞（例如「与翻译层动态词条一一对应」），不新增其他文件改动。

#### 正常流程

##### SC-01 发布版 app.js 全文不含 i18n 与 ATBI18N

对应 EXPECT-01。前置数据：无需看板数据。操作：`i_openBoard` 真实启动看板并打开首页 → 以 `page.request.get('/app.js')` 读取页面所在服务返回的脚本，先断言状态码 200。预期：`assert.doesNotMatch(f_appJs, /ATBI18N/i)` 与 `assert.doesNotMatch(f_appJs, /i18n/i, 'app.js 不应包含 i18n 标识')` 均通过。当前实现在第二条断言红灯（app.js 第 4514 行注释含 i18n）。

```code-ref-js
{"path":"scripts/tests/ui/i18n/i18n-wiring.test.mjs","method":"test_W1c_app_js_不引用_i18n_机制"}
```

#### 异常流程

不适用：读取脚本没有失败、取消或超时分支需要本单定义；状态码非 200 时用例已以 `assert.equal(response.status(), 200)` 报错。

### EXPECT-02 修复只改注释，页面行为与文案不变

- 前置环境：app.js 已按 EXPECT-01 修正注释。
- 用户操作：打开看板首页，查看顶栏「全局」面板里定时任务摘要（有 / 无变异测试结果两种数据均可），并切换一次语言。
- 预期结果：变异测试摘要各行的中文与英文显示和修复前一致（词条仍由 i18n.js 的动态词条提供，见其中 REQ-20261127-001 的「变异测试：核验 ◇ 条 · 断言失败 ◇ 条（没问题）」等条目）；除该注释外，app.js 没有其他 diff，i18n.js 没有改动。

#### 正常流程

##### SC-02 修正注释后同一份发布版 app.js 通过解耦校验且脚本可正常提供

对应 EXPECT-02，与 SC-01 共用 W1c（跨组用例统计只计一次）。前置数据：无需。操作同 SC-01。预期：状态码 200（脚本仍由页面服务正常提供，修正注释不破坏文件），且全文不含 i18n 标识——即修复落在注释措辞上而不是删改代码或改动 i18n.js。页面文案逐字核对与 diff 范围约束见统计部分的未覆盖说明。

```code-ref-js
{"path":"scripts/tests/ui/i18n/i18n-wiring.test.mjs","method":"test_W1c_app_js_不引用_i18n_机制"}
```

#### 异常流程

不适用：注释措辞改动不引入失败、取消、超时或竞态分支。

### EXPECT-03 不得靠放宽用例来消除红灯

- 前置环境：W1c 用例是 REQ-20260911-005 登记的既有契约用例，断言为 `doesNotMatch(/ATBI18N/i)` 与 `doesNotMatch(/i18n/i)`。
- 系统触发：提交本单修复后重新执行 i18n-wiring.test.mjs。
- 预期结果：W1c 的断言原文和用例名保持不变，并转为通过；同文件 W1a（i18n.js 在 app.js 之前引入）、W1b（顶栏有 #btnLang）、W2（i18n.js 挂载 ATBI18N）继续通过，4 个用例 0 失败。不允许通过改正则、加例外、跳过或删除用例的方式让它变绿。

#### 正常流程

##### SC-03 W1c 以原断言由红转绿，W1a / W1b / W2 保持通过

对应 EXPECT-03。前置数据：无需。操作：`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs`。预期：W1c（`test_W1c_app_js_不引用_i18n_机制`）按原文断言通过；W1a、W1b、W2 通过。修复前实测 W1c 红灯、其余 3 个通过。W1a / W1b / W2 是护栏性质的既有用例，不登记进本单引用。

```code-ref-js
{"path":"scripts/tests/ui/i18n/i18n-wiring.test.mjs","method":"test_W1c_app_js_不引用_i18n_机制"}
```

#### 异常流程

不适用：本项是对修复方式的约束，没有运行期异常分支。
