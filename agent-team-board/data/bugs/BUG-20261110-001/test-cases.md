## 用例统计与影响

新增 1 条真实页面回归用例，用请求闸门明确制造首次状态读取失败，再经页面重试验证快照恢复。保留 SC-BUILD-FLOW-12 和 build-snapshot.test.mjs 的正常恢复与失效目标验证。前次全量偶发失败尚不能仅凭表现归因到首次读取失败，新增用例验证已有缺陷记录中的明确路径。

| 预期行为 | 用例/方法 | 输入与预期 | 修订与依据 | 命令 |
| --- | --- | --- | --- | --- |
| 首次失败后重试恢复 | SC-BUILD-RESTORE-01 / testRestoreAfterRetry | 页面切分支浏览；刷新时 /api/build/state 一次 503；点击重试后状态请求被闸门挂起；释放后恢复 branches，刷新仍保留，无业务写请求。 | 新增，用可控环境边界固定请求先后，不依赖真实睡眠。 | node --test scripts/tests/ui/build/build-restore-bug-20261110-001.test.mjs |
| 正常刷新恢复 | SC-BUILD-FLOW-12 | 页面实际切分支浏览后刷新并恢复；保留 active 断言。 | 原用例只等容器可见就直接注入快照，可能与尚未完成的初始加载写快照竞争；改为真实页签操作并等待数据就绪，保证输入成立。 | node --test scripts/tests/ui/build/build-workflows.test.mjs |

## 具体用例

### 首次失败后的重试恢复

#### SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签

从页面切换到分支浏览并核对存储；刷新时注入一次 503，验证错误与重试入口。重试响应被闸门挂起时不产生业务写入；释放后分支浏览恢复，快照仍为 branches，再次刷新保持该页签。

```code-ref-js
{"path":"scripts/tests/ui/build/build-restore-bug-20261110-001.test.mjs","method":"testRestoreAfterRetry"}
```

### 既有回归：正常刷新恢复

#### SC-BUILD-FLOW-12 构建页签快照恢复

保留的既有回归用例（原属 REQ-20261031-004 blackbox 套件）：版本列表就绪后真实点击分支浏览建立快照，带 view=build 刷新后落回分支页签、不断默认页签。本单把该用例从「等容器可见后直接注入快照」改为真实页签操作并等待数据就绪，消除初始加载与注入存储的输入竞态；恢复断言保留。补此引用卡便于在页签里直接运行核对结果。

```code-ref-js
{"path":"scripts/tests/ui/build/build-workflows.test.mjs","method":"testBuildTabSnapshotRestore"}
```
