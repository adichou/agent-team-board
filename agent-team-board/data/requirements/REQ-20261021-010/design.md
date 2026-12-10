# 设计

公共 utils 保留 openBoard、clipboard、PROJECT_ROOT、BOARD_ROOT。需求目录 req-util 提供 itemDirectory、lane、row、readState、readItems、openItem；设置目录 setting_util 提供 openHomepageSettings。使用现有命名导出函数，无需新增类或兼容转发。

两个业务工具依赖公共 utils，互不依赖。baord-data 引用公共常量和需求条目路径方法；任何工具模块不得导入 baord-data。现有用例仅调整导入，保留全部动作与断言。
