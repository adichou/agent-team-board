# BUG-20261031-002 确认面板成功提示被详情重读瞬时清空（用户几乎不可见）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-31T06:40:58.586Z

## 现象

挂起确认面板「保存草稿/保持挂起」成功后，提示写入 #confirmPanelMsg 随即被同一动作的 loadConfirmDetail(true)→renderConfirmForm 整体重建 #confirmForm 清空，提示仅存活毫秒级，用户几乎不可见，易误以为操作无效而重复点击；黑盒 SC-CONFIRM-02/03/06/07 对该提示的断言间歇失败。

## 复现步骤

1.

## 期望行为
