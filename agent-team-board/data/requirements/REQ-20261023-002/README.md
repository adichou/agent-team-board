# REQ-20261023-002 桌面客户端支持 Windows 平台

- 状态：submitted（待人工接受）
- 创建：2026-10-23T11:36:44.961Z

## 描述

把 REQ-20261023-001 交付的 JavaFX 桌面客户端扩展到 Windows。现状：desktop/pom.xml 三个 JavaFX 依赖硬编码 <classifier>mac</classifier>（首期人工定界 q1 仅 macOS），Windows 无法加载原生库；代码层已跨平台（java.nio.file.Path、DirectoryChooser），文件 IO 编码已核验无遗留（JsonUtil 显式 UTF-8、Files.writeString 重载 JDK 保证 UTF-8）。范围：1) pom 改造为按构建机 OS 自动选择 classifier（os-maven-plugin 的 ${os.detected.classifier} 或等价 profile 方案），mac 与 win 可构建可运行；2) GitTrail 两处 new String(bytes) 解码显式指定 StandardCharsets.UTF_8（摆脱对 JDK18+ JEP 400 默认字符集的依赖）；3) Windows 环境要求写入文档：JDK 25 + Maven + Git for Windows 在 PATH（GitTrail 经 ProcessBuilder 调外部 git）。验收含 Windows 实测：mvn verify 全绿、javafx:run 启动、六档浏览/搜索排序、新建含中文标题与描述的条目、创建/删除留痕 commit 成功且提交信息中文不乱码。数据格式与既有 agent-team-board/data、runtime 兼容不变。待人工确认：最低 Windows 版本（10/11）；是否需要 Windows ARM64（OpenJFX Maven Central 无 win-aarch64 平台包，若需要须换 jpackage 定制链路，建议首期不做）；jpackage 安装包（.msi）是否纳入本单或另立条目。

## 验收标准

- [ ] （待补充）
