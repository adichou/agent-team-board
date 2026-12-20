# BUG-20261216-016 用例文档

## 用例统计

- 总数：3 例，全部为本单新登记的红灯用例（真实行为用例，无未实现占位）；分析轮实测三例全红，修复后应全绿。
- 按预期行为分组（Bug 用例按预期行为分组）：
  - EXPECT-01 新建版本入口不受已发布选中影响 → SC-01（1 例）
  - EXPECT-02 面板输入与回车提交生效 → SC-02（1 例）
  - EXPECT-03 默认建议版本号可直接创建 → SC-03（1 例）
- 测试文件与方法：scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs › `testNewVersionPanelOpensWhenPublishedSelected` / `testEnterSubmitsCreateWhenPublishedSelected` / `testCreateWithSuggestedVersionWhenPublishedSelected`（真实页面黑盒：lite 链 spawn atb serve + 共享浏览器，经真实控件操作与生产 HTTP 接口观测）。
- 用例影响（本单对既有用例的影响）：无。本单为缺陷分析轮，不改业务实现；服务端创建接口与数据层均未改动。按「改动入口反查全部调用方」口径核对：本单涉及的入口是前端锁清单 `VERSION_WRITE_CONTROLS`（scripts/web/build.js），反查全部测试文件——既有 UI 用例（release-plan-create / release-info-tabs / release-run-steps / release-publish-auth / release-diff / release-stability / build-log / build-branch-hint / build-service-contract / scheduled-release-*）没有任何用例引用 `#bldNewBtn` / `#bldCreateBtn` / `#bldNewVersion`，也没有用例覆盖已发布只读锁（这正是缺陷漏测的原因），故无既有用例受影响；服务端契约既有用例 release-plan-create-req-20261215-004.test.mjs 分析轮实测保持全绿（2/2 通过），作基线。
- 分析轮实测（2026-12-16，工作区 atb/BUG-20261216-016）：
  - 本单用例：`node --test scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs` → 3 例全红，均红在「＋ 新建版本」`toBeEnabled` 断言（Expected: enabled，Received: disabled，按钮带只读锁 disabled 与 title），单跑循环多次结果一致（确定性红灯，非环境偶发）。
  - 基线：`node --test scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs` → 2/2 通过（服务端创建通道正常，缺陷只在界面锁层）。
  - 静态检查：`npm run lint`（eslint . --max-warnings 0）→ 0 错误 0 警告。
- 未覆盖范围（不登记用例，说明去处）：
  - 已发布版本自身写操作锁定不放宽（删除入口、发布按钮保持禁用）——护栏性质回归，按登记口径不进条目用例，由 BUG-20261216-020 的用例（其 SC-02）覆盖。
  - 清单对比行 / 重试 / 条目跳转的解锁——与本单同一根因的查看类控件，属 BUG-20261216-020 范围，本单不重复登记。

## 具体用例

### EXPECT-01 新建版本入口不受已发布选中影响

#### 正常流程

##### SC-01 已发布版本选中时新建版本按钮可点且面板可打开

- 对应预期行为：EXPECT-01。前置数据：一条已发布版本（version.json 种子 `release.confirmedAt`，服务端推导 `release.published`；2.0.2，列表唯一版本，页面默认自动选中——真实默认态）。
- 真实入口操作：真实页面点版本页签行右上「＋ 新建版本」。
- 明确预期与独立观测：按钮 enabled（locator 可用性断言）；点击后新建面板的版本号输入框 `#bldNewVersion` 与「创建版本计划」按钮 `#bldCreateBtn` 可见（元素可见性断言，不读内部状态字段）。
- 实际文件/方法：scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs › `testNewVersionPanelOpensWhenPublishedSelected`

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs",
  "method": "testNewVersionPanelOpensWhenPublishedSelected"
}
```

### EXPECT-02 面板输入与回车提交生效

#### 正常流程

##### SC-02 已发布版本选中时面板输入生效且回车可直接创建

- 对应预期行为：EXPECT-02。前置数据：同 SC-01（一条已发布版本 2.0.2 且被默认选中）。
- 真实入口操作：开面板，把版本号输入框改为 9.9.9 后按 Enter（键盘提交路径）。
- 明确预期与独立观测：生产接口观测账本 `f.requests('POST', '/api/build/version')` 恰好 1 条且请求体 `version` 为输入的 9.9.9（输入与回车事件都未被锁拦截）；随后页面文本出现 9.9.9（新版本页签渲染成功）。
- 实际文件/方法：scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs › `testEnterSubmitsCreateWhenPublishedSelected`

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs",
  "method": "testEnterSubmitsCreateWhenPublishedSelected"
}
```

### EXPECT-03 默认建议版本号可直接创建

#### 正常流程

##### SC-03 已发布版本选中时按建议版本号直接创建成功

- 对应预期行为：EXPECT-03。前置数据：同 SC-01（种子 2.0.2，面板自动建议下一版本号为 2.0.3）。
- 真实入口操作：开面板后不碰输入框，直接点「创建版本计划」（默认值路径）。
- 明确预期与独立观测：请求体 `version` 为自动建议的 2.0.3（面板默认值可直接提交，不需要手工输入）；随后页面文本出现 2.0.3（新版本页签渲染成功）。
- 实际文件/方法：scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs › `testCreateWithSuggestedVersionWhenPublishedSelected`

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs",
  "method": "testCreateWithSuggestedVersionWhenPublishedSelected"
}
```
