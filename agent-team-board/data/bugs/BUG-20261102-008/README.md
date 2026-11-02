# BUG-20261102-008 切项目后续跑提示词卡复用旧项目获取态

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-02T09:09:13.373Z

## 现象

两个项目同单号的已确认分析项：主项目点击复制续跑提示词并挂起current响应，切第二项目重新打开确认面板；新项目仍显示旧的正在获取，无复制入口。project.switchProject未重置state.confirms.resume及resumeBusy，按itemId缓存跨项目复用；旧响应释放后也不会为新项目生成有效提示卡。期望新项目拥有独立续跑状态、旧响应不影响新项目。按用户统一决定单独排期，本轮保留latePromptCannotCopyOrMutateNewProject旧例，不改产品。

## 复现步骤

1.

## 期望行为
