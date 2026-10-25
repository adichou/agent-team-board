package board.core;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;

/** O_EXCL 原子锁（独占 rename + 过期自动接管，对齐 core.mjs acquireLock/releaseLock）。 */
public final class Locks {

  private Locks() {}

  /** 获取锁；被占用抛 AtbException（含持有者与年龄）；过期自动接管重试。 */
  public static void acquire(Path lockPath, Duration stale, Map<String, Object> payload) {
    try {
      Files.createDirectories(lockPath.getParent());
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    String body;
    try {
      body = JsonUtil.MAPPER.writeValueAsString(payload);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    for (;;) {
      Path tmp = lockPath.resolveSibling(lockPath.getFileName() + ".new");
      try {
        Files.writeString(tmp, body);
        try {
          Files.move(tmp, lockPath);
          return;
        } catch (FileAlreadyExistsException occupied) {
          Files.deleteIfExists(tmp);
        }
        if (takeoverIfStale(lockPath, stale)) {
          continue;
        }
        throw busyError(lockPath);
      } catch (IOException e) {
        throw new UncheckedIOException(e);
      }
    }
  }

  private static boolean takeoverIfStale(Path lockPath, Duration stale) {
    try {
      long ageMs = System.currentTimeMillis() - Files.getLastModifiedTime(lockPath).toMillis();
      if (ageMs > stale.toMillis()) {
        Files.deleteIfExists(lockPath);
        return true;
      }
      return false;
    } catch (IOException e) {
      return false;
    }
  }

  private static AtbException busyError(Path lockPath) {
    String holder = JsonUtil.readString(lockPath);
    return new AtbException("锁被占用：" + lockPath.getFileName() + "（持有者 " + (holder == null ? "未知" : holder.trim()) + "）");
  }

  /** 获取或同 owner 幂等；异 owner 抛占用错误。 */
  public static void acquireOrOwned(Path lockPath, Duration stale, String owner) {
    try {
      acquire(lockPath, stale, Map.of("owner", owner));
    } catch (AtbException e) {
      String content = JsonUtil.readString(lockPath);
      if (content != null && content.contains("\"owner\" : \"" + owner + "\"")) {
        return;
      }
      throw e;
    }
  }

  /** 释放（幂等，忽略不存在）。 */
  public static void release(Path lockPath) {
    try {
      Files.deleteIfExists(lockPath);
    } catch (IOException ignored) {
      // 释放失败不阻断（与 Node releaseLock 静默口径一致）
    }
  }
}
