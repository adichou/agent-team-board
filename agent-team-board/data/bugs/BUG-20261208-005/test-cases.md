## 用例统计

新增 2 例。经 UI 分区的 `i_openBoard` 装配运行 `atb serve` 并进入业务首页。已有 SC-BUG-004-08（`scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs` 的 `test_DoubleClickLangButton`）每次点击重新定位按钮，仍验证筛选档文案恢复，输入及结果无变化。本单新增固定坐标验证。

运行 `node --test scripts/tests/ui/site/topbar-bug-20261208-005.test.mjs`。预期修复前分别在顶栏高度和固定坐标点击的验收断言失败。

## 具体用例

### EXPECT-01 英文顶栏在 1440 宽度下不折行、不变高

##### SC-01 切英文后标题和顶栏不增高

在 1440 CSS 像素宽、反馈入口可见的中文看板点击 EN。等英文生效后，标题和顶栏高度与初始值相同。

```code-ref-js
{"path":"scripts/tests/ui/site/topbar-bug-20261208-005.test.mjs","method":"testTopbarHeight"}
```

### EXPECT-02 中英文来回切换时按钮位置稳定

##### SC-02 两次点击同一位置后回到中文

记录按钮中心坐标及尺寸，点击该坐标切到英文，按钮位置及宽度维持初始值。在同一坐标再次点击，应回到中文。

```code-ref-js
{"path":"scripts/tests/ui/site/topbar-bug-20261208-005.test.mjs","method":"testLanguageButtonPosition"}
```
