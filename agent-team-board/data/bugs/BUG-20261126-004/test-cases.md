## 用例统计

共 3 条真实页面红灯用例。EXPECT-01 对应 SC-38，EXPECT-02 对应 SC-33 和 SC-35。沿用 REQ-20261125-005 的既有用例，在原有断言上补充本 Bug 的预期。三个方法均位于一份 UI 分区测试文件中。

| 既有用例 | 方法 | 影响与修订 |
| --- | --- | --- |
| SC-38 基本信息显示工作区路径，可以复制 | testInfoShowsCopyableWorktreePath | 有效目录操作的路径及剪贴板断言保留，增加顶部展示时下方去重、可访问名称、紧凑图标、键盘激活和反馈 |
| SC-33 查看期间工作区被合回删除，自动切回并提示 | testWorktreeMergedWhileViewingSwitchesBack | 保留清理提示、重试和文档回落，增加目录删除后返回基本信息时无旧路径及复制按钮 |
| SC-35 工作区目录无效时提示并显示路径，仍可切回 | testInvalidWorktreeDirNoticed | 保留工作区文档页的无效提示及切回行为，增加基本信息中不显示路径或复制入口 |

UI 从 `i_openReqBoard → i_openBoard` 启动真实 `scripts/atb.mjs serve` 并进入首页。经 `i_createMockAgent` 运行真实 CLI 认领和合回，通过 litenvi 的内存文件系统与 Git 隔离。键盘复制成功及清理重试均有行为验证；剪贴板拒绝沿用既有错误反馈。

执行 `node --test --test-name-pattern='SC-33|SC-35|SC-38' scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs`。预期当前因旧路径仍显示或有效路径重复展示而断言失败。

## 具体用例

### EXPECT-01 有效目录可紧凑复制

#### 正常流程

##### SC-38 基本信息显示工作区路径，可以复制

认领条目并打开详情，顶部展示与 CLI 一致的完整路径，下方无重复路径或复制入口。顶部复制控件有可访问名称及图标，无可见文字。切回看板目录后，基本信息提供唯一的路径和复制入口，通过键盘激活后检查反馈及剪贴板。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testInfoShowsCopyableWorktreePath"}
```

### EXPECT-02 无效目录隐藏复制入口

#### 异常流程

##### SC-33 查看期间工作区被合回删除，自动切回并提示

在工作区说明页打开时执行真实上报并刷新，核对目录已删除、看板说明已显示及清理仍待处理。切回基本信息后旧路径与复制按钮均消失，重试仍可完成清理。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testWorktreeMergedWhileViewingSwitchesBack"}
```

##### SC-35 工作区目录无效时提示并显示路径，仍可切回

移除工作区的 Git 指针保留目录后打开详情，基本信息中无路径或复制入口；说明页仍提示失效，切回可读原看板说明。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","method":"testInvalidWorktreeDirNoticed"}
```
