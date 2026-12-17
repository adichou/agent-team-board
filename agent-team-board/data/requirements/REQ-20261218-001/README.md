# REQ-20261218-001 优化「测试运行器」设置：删除 Python 命令配置，只显示当前项目识别到的技术栈的配置项

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:04:00.845Z

## 描述

任务设置「测试运行器」分区目前把所有技术栈的字段平铺在一起（测试目录、Swift target、scheme、destination、Python 命令、TypeScript 测试命令），不区分项目实际用了什么技术栈。Python 命令来自 REQ-20261203-001，起因项目 cam-media-man 的 Python 回归脚本；该项目后续改用 atb-lintest，不再需要 Python，该配置删除。其余字段改为按项目识别到的技术栈显示。

## 验收标准

- [ ] （待补充）
