package board.tests.core;

import board.core.CliRegistry;
import board.core.CliRunner;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 C6-C9（命令执行器：真实 argv / 失败 / 占用互斥 / 截断 / 中断）。单号：REQ-20261023-003 */
public class CliRunnerTest {

  private Path tmp;
  private Path rootA;
  private Path rootB;
  private Path atbCli;
  private CliRegistry.CommandSpec quick;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-clirun-");
    rootA = Files.createDirectories(tmp.resolve("proj-a"));
    rootB = Files.createDirectories(tmp.resolve("proj-b"));
    atbCli = tmp.resolve("atb.mjs");
    Files.writeString(atbCli, "#!/usr/bin/env node\n");
    quick = new CliRegistry.CommandSpec("show", "查看", false, false, false, false, false, true,
        null, "query", "查询", List.of(new CliRegistry.ArgSpec("ID", false, null, null)));
  }

  private Path script(String name, String... lines) throws Exception {
    Path file = tmp.resolve(name);
    StringBuilder body = new StringBuilder("#!/bin/sh\n");
    for (String line : lines) {
      body.append(line).append('\n');
    }
    Files.writeString(file, body.toString());
    file.toFile().setExecutable(true);
    return file;
  }

  private static void waitUntil(java.util.function.BooleanSupplier condition, long timeoutMs)
      throws InterruptedException {
    long deadline = System.currentTimeMillis() + timeoutMs;
    while (!condition.getAsBoolean() && System.currentTimeMillis() < deadline) {
      Thread.sleep(30);
    }
    assertTrue(condition.getAsBoolean(), "等待条件超时");
  }

  // C6：成功执行（真实 argv / cwd / 输出 / 退出码 / 耗时）与无输出 / 非零退出
  @Test
  public void executesAndCapturesOutput() throws Exception {
    // ok 口径补漏：退出码 0 但带拉起错误（构造态）不判成功
    assertFalse(new CliRunner.RunOutcome("x", List.of(), 0, "", "", "boom", 1L, false, false, null).ok());
    CliRunner runner = new CliRunner(script("node-ok.sh",
        "echo out-line", "echo err-line >&2", "exit 0").toString());
    CliRunner.RunOutcome out = runner.execute(rootA, quick, List.of("REQ-1"), atbCli);
    assertTrue(out.ok());
    assertEquals(out.exitCode(), Integer.valueOf(0));
    assertTrue(out.stdout().contains("out-line"));
    assertTrue(out.stderr().contains("err-line"));
    assertFalse(out.truncated());
    assertFalse(out.conflict());
    assertNotNull(out.durationMs());
    assertEquals(out.argv().get(0), "atb");
    assertEquals(out.argv().get(1), "show");
    assertEquals(out.argv().get(2), "REQ-1");
    assertEquals(out.argv().get(out.argv().size() - 1), rootA.toAbsolutePath().normalize().toString(),
        "argv 末位为注入的 --dir 项目根");
    // 无输出成功（drain 零读入分支）
    CliRunner silent = new CliRunner(script("node-silent.sh", "exit 0").toString());
    CliRunner.RunOutcome quiet = silent.execute(rootA, quick, List.of(), atbCli);
    assertTrue(quiet.ok());
    assertEquals(quiet.stdout(), "");
    assertEquals(quiet.stderr(), "");
    // 非零退出判失败并保留 stderr
    CliRunner failing = new CliRunner(script("node-fail.sh", "echo bad >&2", "exit 3").toString());
    CliRunner.RunOutcome fail = failing.execute(rootA, quick, List.of(), atbCli);
    assertFalse(fail.ok());
    assertEquals(fail.exitCode(), Integer.valueOf(3));
    assertTrue(fail.stderr().contains("bad"));
  }

  // C7：拉起失败 / CLI 缺失 / 同项目占用 / 互斥释放 / 异项目不互斥
  @Test
  public void spawnFailureAndPerProjectMutex() throws Exception {
    CliRunner missing = new CliRunner(tmp.resolve("no-such-node").toString());
    CliRunner.RunOutcome spawnFail = missing.execute(rootA, quick, List.of(), atbCli);
    assertFalse(spawnFail.ok());
    assertTrue(spawnFail.spawnError().contains("拉起失败"));
    assertEquals(spawnFail.exitCode(), null);
    CliRunner runner = new CliRunner(script("node-quick.sh", "echo ok", "exit 0").toString());
    CliRunner.RunOutcome noCli = runner.execute(rootA, quick, List.of(), null);
    assertFalse(noCli.ok());
    assertTrue(noCli.spawnError().contains("未找到 atb.mjs"));
    // 占用 rootA：阻塞脚本先跑（标记文件出现即已派生），同项目再下发 → conflict 不派生
    Path marker = tmp.resolve("blocker.marker");
    CliRunner blocker = new CliRunner(script("node-block.sh",
        "echo go > \"" + marker + "\"", "sleep 5", "exit 0").toString());
    AtomicReference<CliRunner.RunOutcome> first = new AtomicReference<>();
    Thread holder = new Thread(() -> first.set(blocker.execute(rootA, quick, List.of(), atbCli)));
    holder.start();
    waitUntil(() -> Files.exists(marker), 5000);
    CliRunner.RunOutcome conflict = blocker.execute(rootA, quick, List.of(), atbCli);
    assertTrue(conflict.conflict());
    assertEquals(conflict.conflictName(), "show");
    assertTrue(conflict.spawnError().contains("已有命令在执行中"));
    // 不同项目不互斥
    CliRunner.RunOutcome other = runner.execute(rootB, quick, List.of(), atbCli);
    assertTrue(other.ok(), "不同项目互不影响");
    holder.join(10_000);
    assertTrue(first.get().ok());
    // 完成后互斥释放：同项目可再次执行
    CliRunner.RunOutcome again = runner.execute(rootA, quick, List.of(), atbCli);
    assertTrue(again.ok());
  }

  // C8：输出 512KiB 上限截断
  @Test
  public void outputTruncation() throws Exception {
    CliRunner big = new CliRunner(script("node-big.sh", "yes a | head -c 524300", "exit 0").toString());
    CliRunner.RunOutcome out = big.execute(rootA, quick, List.of(), atbCli);
    assertTrue(out.ok());
    assertTrue(out.truncated());
    assertEquals(out.stdout().getBytes(java.nio.charset.StandardCharsets.UTF_8).length,
        CliRunner.OUTPUT_MAX_BYTES, "超限输出截断到上限");
    CliRunner small = new CliRunner(script("node-small.sh", "echo tiny", "exit 0").toString());
    assertFalse(small.execute(rootA, quick, List.of(), atbCli).truncated());
  }

  // C9：等待中断 → 销毁进程、错误收尾、互斥释放
  @Test
  public void interruptionReleasesMutex() throws Exception {
    Path marker = tmp.resolve("interrupt.marker");
    CliRunner runner = new CliRunner(script("node-hang.sh",
        "echo go > \"" + marker + "\"", "sleep 30").toString());
    AtomicReference<CliRunner.RunOutcome> outcome = new AtomicReference<>();
    Thread victim = new Thread(() -> outcome.set(runner.execute(rootA, quick, List.of(), atbCli)));
    victim.start();
    waitUntil(() -> Files.exists(marker), 5000);
    victim.interrupt();
    victim.join(10_000);
    assertEquals(outcome.get().spawnError(), "执行被中断");
    assertFalse(outcome.get().ok());
    // 互斥已释放：可立即再次执行
    CliRunner quickRunner = new CliRunner(script("node-after.sh", "echo ok", "exit 0").toString());
    assertTrue(quickRunner.execute(rootA, quick, List.of(), atbCli).ok());
  }
}
