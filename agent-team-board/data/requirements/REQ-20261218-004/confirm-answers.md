# REQ-20261218-004 待人工确认分析答复

## q1

答复：选①，交开发在停放工作区解决冲突后收尾。分析本轮不必解冲突、不必改业务源码：按现有文档补全直接收尾（refine done），条目转入计划即可。冲突留给开发处理：在停放的工作区里合并 load-stack-support.mjs 与 registry.mjs 的两个版本，保留本单人工批准的 2 行行内豁免（依据 q1 答复，lint 恢复 0 错 0 警后再上报），package.json 的 exports 与 REQ-20261218-002 取并集，然后复跑本单关联用例、report --run、run receipt --result reported。
补充说明：开发顺序由调度把握——本单的开发安排在 BUG-20261218-004（栈目录契约导出统一改 i_ 前缀并移除 exports）合回主分支之后，届时导出名与 exports 以该条目的最终口径为准，不再按裸名加 exports 合回一遍。
