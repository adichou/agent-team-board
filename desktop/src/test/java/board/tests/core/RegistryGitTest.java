package board.tests.core;

import board.core.AtbException;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.ProjectRegistry;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 P1（项目注册表）、G1-G3（Git 留痕与提交面板索引）。单号：REQ-20261023-001 */
public class RegistryGitTest {

  private Path tmp;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-git-");
  }

  private Path newBoard(Path project) throws IOException {
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    return board;
  }

  // P1：注册幂等、移出 removed、隐式回播闸门、显式导入恢复、默认播种、路径分类
  @Test
  public void projectRegistry() throws IOException {
    Path regFile = tmp.resolve("registry/projects.json");
    Path projA = Files.createDirectories(tmp.resolve("a"));
    Path projB = Files.createDirectories(tmp.resolve("b"));
    ProjectRegistry reg = new ProjectRegistry(regFile);
    reg.register(projA, false);
    reg.register(projA, false); // 幂等
    assertEquals(reg.load().projects(), List.of(projA.toRealPath().toString()));
    assertEquals(reg.defaultProjectRoot(tmp.resolve("c")), projA.toRealPath());
    reg.unregister(projA);
    assertTrue(reg.load().removed().contains(projA.toRealPath().toString()));
    // 移出后不再回播默认
    ProjectRegistry reg2 = new ProjectRegistry(regFile);
    assertEquals(reg2.defaultProjectRoot(projA), null);
    // 显式导入清除 removed
    reg2.register(projA, true);
    assertFalse(reg2.load().removed().contains(projA.toRealPath().toString()));
    // 默认播种：空表 + 新 cwd（独立注册表文件验证）
    Path projC = Files.createDirectories(tmp.resolve("c"));
    assertEquals(new ProjectRegistry(tmp.resolve("registry2/projects.json")).defaultProjectRoot(projC), projC.toRealPath());
    // 路径分类
    assertEquals(ProjectRegistry.classify(projB).state(), "exists");
    assertEquals(ProjectRegistry.classify(tmp.resolve("gone")).state(), "missing");
    Files.writeString(tmp.resolve("file"), "x");
    assertEquals(ProjectRegistry.classify(tmp.resolve("file")).state(), "missing");
    assertEquals(ProjectRegistry.classify(tmp.resolve("file/deeper")).state(), "missing");
    // 移出未注册项目报错
    Tsupport.expectAtb(() -> reg2.unregister(projB));
  }

  // G1/G3：创建/删除留痕提交（真实临时 git 仓库）；非 git 跳过；无差异跳过；失败区分
  @Test
  public void gitTrailCommits() throws IOException, InterruptedException {
    ItemRepo repo = new ItemRepo(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC), new HoldStore(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC)));
    // 非 git 项目：创建照常、留痕 skipped（数据成功但留痕跳过，不提示重复创建）
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    Path plainBoard = newBoard(plain);
    String plainId = repo.create(plainBoard, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "非 git", "", null, "human", List.of(), false)).id;
    GitTrail.TrailResult skipped = new GitTrail().commitItemCreation(plain, plainId, plainBoard.resolve("data/requirements/" + plainId));
    assertEquals(skipped.status(), "skipped");
    assertTrue(skipped.reason().contains("非 git 仓库"));
    // git 项目
    Path proj = Files.createDirectories(tmp.resolve("proj"));
    runGit(proj, "init", "-q");
    runGit(proj, "config", "user.email", "t@t");
    runGit(proj, "config", "user.name", "t");
    runGit(proj, "commit", "-q", "--allow-empty", "-m", "init");
    Path board = newBoard(proj);
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "留痕单", "", null, "human", List.of(), false)).id;
    Path itemDir = board.resolve("data/requirements/" + id);
    GitTrail trail = new GitTrail();
    GitTrail.TrailResult created = trail.commitItemCreation(proj, id, itemDir);
    assertEquals(created.status(), "committed");
    assertNotNull(created.shortHash());
    assertTrue(created.commit().get().subject().equals("doc: 创建条目 " + id));
    // 无差异（重复提交同目录）→ skipped
    GitTrail.TrailResult again = trail.commitItemCreation(proj, id, itemDir);
    assertEquals(again.status(), "skipped");
    assertTrue(again.reason().contains("无 git 差异"));
    // 删除留痕
    repo.delete(board, id, "human");
    GitTrail.TrailResult deleted = trail.commitItemDeletion(proj, id, itemDir);
    assertEquals(deleted.status(), "committed");
    assertTrue(deleted.commit().get().subject().equals("doc: 删除待接受条目 " + id));
    // 目录不存在 → skipped
    GitTrail.TrailResult ghost = trail.commitItemCreation(proj, id, itemDir);
    assertEquals(ghost.status(), "skipped");
    // 目录在仓库外 → skipped
    Path outside = Files.createDirectories(tmp.resolve("outside/item"));
    assertEquals(trail.commitItemCreation(proj, "REQ-20260901-002", outside).status(), "skipped");
    // 失败分支：git 可执行不可用（环境变量注入坏 PATH 的 git 目录）→ failed 不抛
    GitTrail broken = new GitTrail(tmp.resolve("no-git-bin"));
    GitTrail.TrailResult failed = broken.commitItemCreation(plain, plainId, plainBoard.resolve("data/requirements/" + plainId));
    assertEquals(failed.status(), "skipped"); // 非 git 仓库判定先行跳过（不触 git 命令）
    Path board2 = newBoard(proj);
    String id2 = repo.create(board2, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "失败注入", "", null, "human", List.of(), false)).id;
    assertEquals(broken.commitItemCreation(proj, id2, board2.resolve("data/requirements/" + id2)).status(), "failed");
  }

  // G2：提交面板索引（主题含单号即关联；无提交为空）
  @Test
  public void commitIndex() throws IOException, InterruptedException {
    Path proj = Files.createDirectories(tmp.resolve("proj2"));
    runGit(proj, "init", "-q");
    runGit(proj, "config", "user.email", "t@t");
    runGit(proj, "config", "user.name", "t");
    runGit(proj, "commit", "-q", "--allow-empty", "-m", "init");
    Path board = newBoard(proj);
    ItemRepo repo = new ItemRepo(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC), new HoldStore(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC)));
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "索引单", "", null, "human", List.of(), false)).id;
    GitTrail trail = new GitTrail();
    trail.commitItemCreation(proj, id, board.resolve("data/requirements/" + id));
    Map<String, GitTrail.ItemCommits> index = trail.itemCommitStatusIndex(board, proj);
    assertEquals(index.get(id).commits(), 1);
    assertNotNull(index.get(id).lastCommittedAt());
    assertFalse(index.containsKey("REQ-20260901-999"));
  }

  private static void runGit(Path cwd, String... args) throws IOException, InterruptedException {
    ProcessBuilder pb = new ProcessBuilder(gitCommand(args));
    pb.directory(cwd.toFile());
    pb.redirectErrorStream(true);
    Process p = pb.start();
    p.waitFor();
    if (p.exitValue() != 0) {
      throw new IOException("git " + String.join(" ", args) + " 失败：" + new String(p.getInputStream().readAllBytes()));
    }
  }

  private static List<String> gitCommand(String... args) {
    List<String> cmd = new java.util.ArrayList<>();
    cmd.add("git");
    cmd.addAll(List.of(args));
    return cmd;
  }
}
