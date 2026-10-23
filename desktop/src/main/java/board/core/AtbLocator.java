package board.core;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * atb.mjs CLI 入口定位（命令模块执行前提）：优先沿当前项目根向上找 scripts/atb.mjs
 *（本仓库自举形态），找不到再沿进程工作目录向上找（插件仓库内运行桌面端形态）。
 */
public final class AtbLocator {

  private AtbLocator() {}

  /** 依序探测项目链与工作目录链；均未命中返回 null（命令模块如实提示不可下发）。 */
  public static Path locate(Path projectRoot, Path userDir) {
    Path fromProject = walkUp(projectRoot);
    if (fromProject != null) {
      return fromProject;
    }
    return walkUp(userDir);
  }

  private static Path walkUp(Path start) {
    Path dir = start == null ? null : start.toAbsolutePath().normalize();
    while (dir != null) {
      Path cli = dir.resolve("scripts/atb.mjs");
      if (Files.isRegularFile(cli)) {
        return cli;
      }
      dir = dir.getParent();
    }
    return null;
  }
}
