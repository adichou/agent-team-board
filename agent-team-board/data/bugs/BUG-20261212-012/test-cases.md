# BUG-20261212-012 测试用例

## 用例统计

共两条既有登记用例。SC-01 恢复草稿和现场成果的断言，并通过双提交净差异校验装配。SC-02 继续检验确认面板失败归类。

工作区使用人工确认的本地 litenvi-node 1.2.0 链接。虚拟 Git 以三笔提交装配加入再移除软链接的历史，避免依赖 `git rm --cached` 和对被忽略路径执行 `git add -f`。SC-01 走 Agent CLI 上报；SC-02 走真实看板。确认重试入口的合回行为和验证兜底未在本轮新增自动化。

```sh
node --test scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs scripts/tests/ui/tasks/confirm-classify-nonregular-file-bug-20261212-012.test.mjs
npm run lint
```

本轮实际执行两条关联用例，均通过。SC-01 与 SC-02 沿用领取时的引用与具名方法。


## 具体用例

### EXPECT-01 工作分支中间提交曾加入软链接，最终树已移除该路径且工作区仍保留被忽略的软链接时，从上报或确认重试入口合回应成功，dev 不含该路径，合回后清理工作区。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs","method":"testPollutedBranchMergesBackAfterSymlinkRemoved"}
```

##### SC-01 污染分支合回成功

认领后构造三笔污染提交，恢复忽略规则并保留磁盘软链接，再提交草稿文件和写入现场文件。通过真实 `atb report` 上报。检查输出无非常规文件错误，dev 前进、工作区被清理、最终树无软链接。

### EXPECT-02 同一分支同时有草稿提交和未提交的普通文件时，上报合回应把两份成果以原内容带进 dev；验证期间若文件持续变化，或整理后有计划外未提交改动，继续按现行规则阻止合回。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs","method":"testPollutedBranchMergesBackAfterSymlinkRemoved"}
```

##### SC-01 草稿和现场内容进入 dev

沿用 SC-01。上报前确认两提交净差异只含草稿文件，另写未提交的现场文件。上报后独立读取 dev，核对草稿和现场文件均进入分组提交且内容逐字一致。验证期间持续变化及计划外未提交改动的兜底行为由既有回归覆盖，本轮没有新增这两项用例。

### EXPECT-03 同一分支整理提交时，分组提交应包含真正变化的文件，排除最终差异里已不存在的路径，并且不会因显式暂存被忽略的软链接而失败。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs","method":"testPollutedBranchMergesBackAfterSymlinkRemoved"}
```

##### SC-01 分组提交排除历史软链接

沿用 SC-01。装配时确认软链接确实进入过提交历史。上报后检查 dev 的分组提交路径包含两个真实成果与报告，排除历史软链接。

### EXPECT-04 最终差异或未提交改动确实含非常规文件时应阻止合回；确认面板应点名路径，给出移除或改为普通文件后重新核验的指引，并保留可展开的完整原始输出。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-classify-nonregular-file-bug-20261212-012.test.mjs","method":"testPanelClassifiesNonRegularFileReason"}
```

##### SC-02 确认面板明确归类

在确认记录中提供合回写出的原始失败原因，通过真实看板打开确认面板。核对分类、路径、处理指引及折叠区原文，确认打开面板没有发出确认请求。
