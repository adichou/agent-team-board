# 测试用例 — REQ-20261218-016

## 用例统计

新增 2 条 UI 黑盒用例，使用已有 litenvi 看板装配打开真实发布模块。旧用例检查页签顺序、基本信息旧字段和发布操作，均无位置断言，预期仍成立。窄屏及版本列表加载反馈通过演示检查。

运行 `node --test scripts/tests/ui/build/release-header-req-20261218-016.test.mjs`。

### SPEC-01 页签布局

**SPEC-01 页签布局**：有足够宽度时，四个页签在版本名称右侧同排显示，保留当前顺序和选中反馈；点击页签打开对应内容。窄屏可以换行，页签保持可见可操作。

##### SC-01 在版本名右侧切换页签

宽屏打开无关联条目的版本，核对页签和标题的相对位置。选择需求和 Bug 后，应选中该页签并有空态反馈。实测红灯：页签仍在标题栏外。

```code-ref-js
{"path":"scripts/tests/ui/build/release-header-req-20261218-016.test.mjs","method":"testTabsBesideVersionTitle"}
```

### SPEC-02 元数据位置

**SPEC-02 元数据位置**：更新时间和关联单数量移入基本信息正文，并从标题栏移除。显示当前版本的更新时间和关联总数，无关联时显示 0；其他页签不显示基本信息字段。

##### SC-02 基本信息展示更新时间和零关联单

打开已有更新时间且没有关联单的版本；基本信息显示更新时间和数量 0，标题栏无重复字段，切换清单对比后隐藏基本信息。实测红灯：基本信息缺少更新时间。

```code-ref-js
{"path":"scripts/tests/ui/build/release-header-req-20261218-016.test.mjs","method":"testMetadataInInfoPane"}
```
