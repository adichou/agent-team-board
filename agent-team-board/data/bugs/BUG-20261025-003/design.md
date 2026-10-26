# 根因分析

## 引入来源（源单）

REQ-20261007-001（已用 atb show 核验存在）。提交 e4984b3c 把 `submitPlanEdit` / `applyParsed` 改为接收可选 input，并保留 View 的 `...arguments` 转发；既有 click 接线把 MouseEvent 带入。Git blame 核验了这两个签名及 input 分支；此后 df891bd6 扩展 View 下沉，但没有改变这两处点击接线。

## 根因

`build.js` 将点击事件直接交给 `submitPlanEdit` / `applyParsed` 薄壳，薄壳原样转发；action 中的 `if (input)` 判定把事件当成业务对象，读取不存在的 name/description，使用户填写的合法值被判为空。旧 action 用例直接传对象，因此无法发现 DOM 到 action 的接线问题。

## 本轮边界

只添加页面回归和记录缺陷，不修改生产逻辑。回归保持正确业务预期，不跳过、不标预期失败、不改成断言现有错误行为。修复需另行开发。
