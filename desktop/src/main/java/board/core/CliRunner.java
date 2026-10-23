package board.core;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 命令执行器（对齐 server.mjs /api/cli/run 的下发语义）：同一 CLI 入口
 * `node <atb.mjs> <命令 tokens> <args> --dir <项目根>`，cwd=项目根，参数数组逐个传递
 *（不经 shell 拼接），stdout/stderr 各自捕获并设 512KiB 上限（超出截断并标记），
 * 同一项目同一时间仅一个命令在途（内存互斥，冲突如实反馈不派生进程）。
 * 桌面端直接等待子进程收敛（无 HTTP 轮询通道，不存在「服务重启结果未知」态）；
 * 调用方须在后台线程执行（长耗时命令不得阻塞 JavaFX UI）。
 */
public final class CliRunner {

  /** 单流输出上限（字节，与 server.mjs CLI_OUTPUT_MAX_BYTES 一致）。 */
  public static final int OUTPUT_MAX_BYTES = 512 * 1024;

  /**
   * 执行结果：ok = 退出码 0 且无拉起错误；conflict=true 表示同项目占用（未派生进程）；
   * spawnError 承载拉起失败 / 中断 / 冲突原因（对齐浏览器输出区的失败语义）。
   */
  public record RunOutcome(String name, List<String> argv, Integer exitCode, String stdout, String stderr,
      String spawnError, Long durationMs, boolean truncated, boolean conflict, String conflictName) {

    /** 成功口径：退出码 0 且无拉起错误。 */
    public boolean ok() {
      return exitCode != null && exitCode == 0 && spawnError == null;
    }
  }

  private final String nodeBinary;
  private final ConcurrentHashMap<Path, String> running = new ConcurrentHashMap<>();

  /** 默认 node 解释器（PATH 查找）。 */
  public CliRunner() {
    this("node");
  }

  /** 指定解释器（测试注入成功 / 失败场景）。 */
  public CliRunner(String nodeBinary) {
    this.nodeBinary = nodeBinary;
  }

  /**
   * 同步执行一个白名单命令（调用前应经 CliRegistry.validateRunRequest 放行）。
   * atbCli 为 null 时如实返回不可下发（清单可用但执行前提缺失）。
   */
  public RunOutcome execute(Path projectRoot, CliRegistry.CommandSpec spec, List<String> args, Path atbCli) {
    Path root = projectRoot.toAbsolutePath().normalize();
    String holder = running.putIfAbsent(root, spec.name());
    if (holder != null) {
      return new RunOutcome(spec.name(), List.of(), null, "", "",
          "该项目已有命令在执行中（" + holder + "），完成后才能再次下发", null, false, true, holder);
    }
    List<String> display = new ArrayList<>();
    display.add("atb");
    display.addAll(List.of(spec.name().split(" ")));
    display.addAll(args);
    display.add("--dir");
    display.add(root.toString());
    if (atbCli == null) {
      running.remove(root);
      return new RunOutcome(spec.name(), List.copyOf(display), null, "", "",
          "未找到 atb.mjs CLI 入口（无法下发命令，请确认项目或应用来自本仓库）", null, false, false, null);
    }
    List<String> command = new ArrayList<>();
    command.add(nodeBinary);
    command.add(atbCli.toString());
    command.addAll(List.of(spec.name().split(" ")));
    command.addAll(args);
    command.add("--dir");
    command.add(root.toString());
    long started = System.nanoTime();
    boolean interrupted = false;
    Integer exitCode = null;
    String spawnError = null;
    ByteArrayOutputStream stdout = new ByteArrayOutputStream();
    ByteArrayOutputStream stderr = new ByteArrayOutputStream();
    java.util.concurrent.atomic.AtomicLong dropped = new java.util.concurrent.atomic.AtomicLong(0);
    try {
      ProcessBuilder pb = new ProcessBuilder(command);
      pb.directory(root.toFile());
      Process process = pb.start();
      Thread outDrain = drainThread("atb-cli-stdout", process.getInputStream(), stdout, dropped);
      Thread errDrain = drainThread("atb-cli-stderr", process.getErrorStream(), stderr, dropped);
      outDrain.start();
      errDrain.start();
      try {
        exitCode = process.waitFor();
        outDrain.join();
        errDrain.join();
      } catch (InterruptedException e) {
        Thread.interrupted();
        process.destroyForcibly();
        interrupted = true;
        spawnError = "执行被中断";
      }
    } catch (IOException e) {
      spawnError = "拉起失败（node 不可用？）：" + e.getMessage();
    } finally {
      running.remove(root);
    }
    long durationMs = (System.nanoTime() - started) / 1_000_000L;
    String stdoutText = interrupted ? "" : decode(stdout);
    String stderrText = interrupted ? "" : decode(stderr);
    return new RunOutcome(spec.name(), List.copyOf(display), exitCode, stdoutText, stderrText, spawnError,
        durationMs, dropped.get() > 0, false, null);
  }

  private static String decode(ByteArrayOutputStream buf) {
    return buf.toString(StandardCharsets.UTF_8);
  }

  private static Thread drainThread(String name, InputStream in, ByteArrayOutputStream buf,
      java.util.concurrent.atomic.AtomicLong dropped) {
    Thread thread = new Thread(() -> drain(in, buf, dropped), name);
    thread.setDaemon(true);
    return thread;
  }

  /** 捕获到上限为止并统计被丢弃字节数（超限截断标记 = 丢弃 > 0）；
   *  超出部分继续排空（防子进程写满管道阻塞）。 */
  private static void drain(InputStream in, ByteArrayOutputStream buf,
      java.util.concurrent.atomic.AtomicLong dropped) {
    byte[] chunk = new byte[8192];
    try {
      int read;
      while ((read = in.read(chunk)) != -1) {
        if (buf.size() < OUTPUT_MAX_BYTES) {
          int room = OUTPUT_MAX_BYTES - buf.size();
          int keep = Math.min(read, room);
          buf.write(chunk, 0, keep);
          dropped.addAndGet(Math.max(0L, read - keep));
        } else {
          dropped.addAndGet(read);
        }
      }
    } catch (IOException ignored) {
      // 进程被销毁（中断路径）等场景流提前关闭：保留已捕获内容
    } finally {
      close(in);
    }
  }

  private static void close(InputStream in) {
    try {
      in.close();
    } catch (IOException ignored) {
      // 关闭失败无碍（进程结束随之释放）
    }
  }

  /** 测试钩子：指定项目当前是否被占用。 */
  boolean isRunning(Path projectRoot) {
    return running.containsKey(projectRoot.toAbsolutePath().normalize());
  }

  /** 供 UI 复制的全量输出文本（stdout + stderr，无输出返回空串）。 */
  public static String fullOutput(RunOutcome outcome) {
    String out = java.util.Objects.requireNonNullElse(outcome.stdout(), "");
    String err = java.util.Objects.requireNonNullElse(outcome.stderr(), "");
    return (out + "\n" + err).trim();
  }
}
