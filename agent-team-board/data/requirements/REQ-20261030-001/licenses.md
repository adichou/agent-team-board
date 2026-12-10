# 定时任务使用的开源依赖

看板使用 cron-parser 读取任务的 cron 表达式并计算触发时间。当前项目的 npm 锁文件和已安装包均为 5.10.6。

| 库 | 版本 | 引入方式 | 许可证 | 上游仓库 |
| --- | --- | --- | --- | --- |
| cron-parser | 5.10.6 | npm 运行依赖，清单声明 `^5.10.6`，由锁文件锁定 | MIT | [cron-parser](https://github.com/harrisiirak/cron-parser) |
