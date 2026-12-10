# 开源依赖清单 — REQ-20261023-001

> 依据 REQ-20260909-015 开源选型规范维护；本单引入如下依赖（desktop/ Maven 工程）。

| 库 | 版本 | 引入方式 | License | 仓库地址 |
| -- | ---- | -------- | ------- | -------- |
| OpenJFX（javafx-base / javafx-graphics / javafx-controls，mac 平台包） | 25.0.1 | Maven 依赖（经阿里云镜像拉取；运行时类路径） | GPL-2.0 with Classpath Exception | https://github.com/openjdk/jfx |
| Jackson databind | 2.18.2 | Maven 依赖 | Apache-2.0 | https://github.com/FasterXML/jackson-databind |
| AtlantaFX base | 3.0.0 | Maven 依赖（用户代理样式表：Primer Light / Nord Dark / Cupertino Light / Dark 三族可切，人工定界 2026-10-23；原型族为自写 CSS） | MIT | https://github.com/mkpaz/atlantafx |
| TestNG | 7.11.0 | Maven 依赖（test scope） | Apache-2.0 | https://github.com/testng-team/testng |
| JaCoCo（jacoco-maven-plugin） | 0.8.13 | Maven 插件（构建期覆盖率门禁） | Apache-2.0 | https://github.com/jacoco/jacoco |

## 例外说明（人工批准）

- **OpenJFX 为 GPL-2.0 with Classpath Exception，不在仓库 License 白名单**。需求本单点名「Java + JavaFX 重写」，
  人工在 run-20261023-446 第 1 轮 hold 决策 q4 明确「允许例外引入，并在条目目录记 licenses.md」——据此引入并在本文件登记。
- 其余依赖均在白名单（Apache-2.0）。未 vendor 任何库源码；desktop/ 代码为对仓库自有 Node 实现的移植与自研。
- 依赖统一经中国镜像（阿里云 Maven：https://maven.aliyun.com/repository/public）拉取（人工决策 q5），pom 内
  `<repositories>/<pluginRepositories>` 显式声明，不依赖全局 settings。
