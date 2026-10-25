package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Git 留痕与提交面板索引（对齐 git-flow.mjs：创建/删除留痕只 commit 不 push、
 * 非 git / 无差异 / 目录不在仓库内跳过、失败区分「数据已成功但留痕失败」）。
 */
public final class GitTrail {

  /** 一次提交。 */
  public record GitCommit(String hash, String shortHash, String subject, String authorDate) {}

  /** 留痕结果（status: committed / skipped / failed）。 */
  public record TrailResult(String status, java.util.Optional<GitCommit> commit, String shortHash, String reason) {}

  /** 条目提交状态（宽口径：主题含单号即关联）。 */
  public record ItemCommits(int commits, String lastCommittedAt) {}

  /** git 命令超时（秒）；测试可调小以覆盖超时分支。 */
  public static volatile int GIT_TIMEOUT_SECONDS = 15;

  private final String gitBinary;

  public GitTrail() {
    this("git");
  }

  /** 指定 git 可执行（测试注入失败场景）。 */
  public GitTrail(Path gitBinary) {
    this(gitBinary.toString());
  }

  private GitTrail(String gitBinary) {
    this.gitBinary = gitBinary;
  }

  private static boolean isGitRepo(Path projectRoot) {
    return projectRoot != null && Files.exists(projectRoot.resolve(".git"));
  }

  private String runGit(Path cwd, List<String> args, long timeoutSeconds) {
    try {
      List<String> command = new java.util.ArrayList<>();
      command.add(gitBinary);
      command.addAll(args);
      ProcessBuilder pb = new ProcessBuilder(command);
      pb.directory(cwd.toFile());
      pb.redirectErrorStream(false);
      Process process = pb.start();
      byte[] stdout = process.getInputStream().readAllBytes();
      byte[] stderr = process.getErrorStream().readAllBytes();
      boolean finished = process.waitFor(timeoutSeconds > 0 ? timeoutSeconds : 0, TimeUnit.SECONDS);
      if (!finished) {
        process.destroyForcibly();
        throw new AtbException("git 命令超时：" + String.join(" ", args));
      }
      if (process.exitValue() != 0) {
        throw new AtbException("git 命令失败（" + process.exitValue() + "）：" + new String(stderr).trim());
      }
      return new String(stdout);
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AtbException("git 执行被中断");
    }
  }

  /** 创建留痕（`doc: 创建条目 <单号>`；路径限定不卷入其他改动）。 */
  public TrailResult commitItemCreation(Path projectRoot, String itemId, Path itemDir) {
    return commitItemTrail(projectRoot, itemId, itemDir, "创建条目", true);
  }

  /** 删除留痕（`doc: 删除待接受条目 <单号>`；目录已移除，提交删除差异）。 */
  public TrailResult commitItemDeletion(Path projectRoot, String itemId, Path itemDir) {
    return commitItemTrail(projectRoot, itemId, itemDir, "删除待接受条目", false);
  }

  private TrailResult commitItemTrail(Path projectRoot, String itemId, Path itemDir, String actionLabel,
      boolean requireDirExists) {
    try {
      if (!isGitRepo(projectRoot)) {
        return new TrailResult("skipped", java.util.Optional.empty(), null, "非 git 仓库，无法同步提交");
      }
      if (requireDirExists && (itemDir == null || !Files.exists(itemDir))) {
        return new TrailResult("skipped", java.util.Optional.empty(), null,
            "条目目录不存在（创建可能已回滚），跳过创建提交：" + itemId);
      }
      String repoTop = runGit(projectRoot, List.of("rev-parse", "--show-toplevel"), GIT_TIMEOUT_SECONDS).trim();
      Path itemReal = Files.exists(itemDir) ? realpath(itemDir)
          : realpath(itemDir.getParent()).resolve(itemDir.getFileName());
      String itemRel = relativize(repoTop, itemReal);
      if (itemRel.startsWith("..")) {
        return new TrailResult("skipped", java.util.Optional.empty(), null, "条目目录不在当前 git 仓库内，无法同步提交");
      }
      String dirty = runGit(projectRoot, List.of("status", "--porcelain", "--", itemRel), GIT_TIMEOUT_SECONDS);
      if (dirty.trim().isEmpty()) {
        return new TrailResult("skipped", java.util.Optional.empty(), null,
            "条目目录无 git 差异（可能被 .gitignore 忽略），跳过创建提交");
      }
      String subject = "doc: " + actionLabel + " " + itemId;
      runGit(projectRoot, List.of("add", "-A", "--", itemRel), GIT_TIMEOUT_SECONDS * 2);
      runGit(projectRoot, List.of("commit", "-m", subject), GIT_TIMEOUT_SECONDS * 4);
      String hash = runGit(projectRoot, List.of("rev-parse", "HEAD"), GIT_TIMEOUT_SECONDS).trim();
      GitCommit commit = new GitCommit(hash, hash.substring(0, 7), subject, null);
      return new TrailResult("committed", java.util.Optional.of(commit), commit.shortHash(), null);
    } catch (RuntimeException e) {
      String message = String.valueOf(e.getMessage()).trim();
      if (message.length() > 120) {
        message = message.substring(0, 120);
      }
      return new TrailResult("failed", java.util.Optional.empty(), null,
          "同步提交失败：" + message + "；请在终端人工补提交该条目目录（消息含单号 " + itemId + "）");
    }
  }

  private static String relativize(String repoTop, Path itemDir) {
    Path repo = realpath(Path.of(repoTop));
    return repo.relativize(realpath(itemDir)).toString();
  }

  private static Path realpath(Path path) {
    try {
      return path.toRealPath();
    } catch (IOException e) {
      return path.toAbsolutePath().normalize();
    }
  }

  /** 条目提交索引（宽口径：主题含单号即关联；返回条目 → 提交数与最近提交时间）。 */
  public Map<String, ItemCommits> itemCommitStatusIndex(Path boardRoot, Path projectRoot) {
    Map<String, ItemCommits> out = new LinkedHashMap<>();
    if (!isGitRepo(projectRoot)) {
      return out;
    }
    try {
      String log = runGit(projectRoot, List.of("log", "--format=%H%x09%ad%x09%s", "--date=iso-strict", "-n", "2000"), GIT_TIMEOUT_SECONDS * 4);
      for (String line : log.split("\n")) {
        if (line.isEmpty()) {
          continue;
        }
        String[] parts = line.split("\t", 3);
        if (parts.length < 3) {
          continue;
        }
        String subject = parts[2];
        for (ItemStatus item : new ItemRepo(java.time.Clock.systemUTC(), new HoldStore(java.time.Clock.systemUTC())).listItems(boardRoot)) {
          if (subject.contains(item.id)) {
            ItemCommits current = out.getOrDefault(item.id, new ItemCommits(0, null));
            out.put(item.id, new ItemCommits(current.commits() + 1, parts[1]));
          }
        }
      }
    } catch (RuntimeException ignored) {
      // 索引只读：git 失败保持空索引（面板如实显示无提交）
    }
    return out;
  }
}
