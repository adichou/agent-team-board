package board.tests.core;

import board.core.AtbException;
import board.core.BoardPaths;
import board.core.JsonUtil;
import board.core.LayoutMigration;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertThrows;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 L1-L7（数据布局迁移：探测 / 迁移 / 冲突 / 特例 / 核验）。单号：REQ-20261023-003 */
public class LayoutMigrationTest {

  private Path tmp;
  private final LayoutMigration migration = new LayoutMigration("git");

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-migrate-");
  }

  private static void runGit(Path cwd, String... args) throws Exception {
    Process p = new ProcessBuilder(args).directory(cwd.toFile()).start();
    p.getErrorStream().readAllBytes();
    p.getInputStream().readAllBytes();
    assertEquals(p.waitFor(), 0, "git 失败：" + String.join(" ", args));
  }

  private Path legacyProject(String name) throws IOException {
    Path project = Files.createDirectories(tmp.resolve(name));
    Files.createDirectories(project.resolve("docs/agent-team-board"));
    return project;
  }

  private Path modernProject(String name) throws IOException {
    Path project = Files.createDirectories(tmp.resolve(name));
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("runtime/status"));
    return project;
  }

  private Path itemDir(Path legacy, String type, String id, String status, String title) throws IOException {
    Path dir = Files.createDirectories(legacy.resolve(type).resolve(id));
    JsonUtil.writeAtomic(dir.resolve("status.json"), Map.of("id", id, "status", status, "title", title));
    Files.writeString(dir.resolve("README.md"), "# " + title + "\n");
    return dir;
  }

  // L1：探测三态 + hint 文案
  @Test
  public void layoutStateProbe() throws Exception {
    Path legacy = legacyProject("p-legacy");
    var st = migration.state(legacy);
    assertTrue(st.legacy());
    assertFalse(st.modern());
    assertEquals(st.projectRoot(), legacy.toRealPath());
    assertEquals(st.legacyDir(), legacy.toRealPath().resolve("docs/agent-team-board"));
    assertTrue(LayoutMigration.hint(st).startsWith("检测到旧布局"));

    // 子目录向上命中
    Path nested = Files.createDirectories(legacy.resolve("src/main"));
    assertEquals(migration.state(nested).projectRoot(), legacy.toRealPath());

    Path modern = modernProject("p-modern");
    st = migration.state(modern);
    assertFalse(st.legacy());
    assertTrue(st.modern());
    assertTrue(LayoutMigration.hint(st).startsWith("已是新布局"));

    Path modernRt = Files.createDirectories(tmp.resolve("p-modern-rt/agent-team-board/runtime"));
    st = migration.state(modernRt.getParent());
    assertFalse(st.legacy());
    assertTrue(st.modern(), "仅 runtime 标记也算新布局");

    Path plain = Files.createDirectories(tmp.resolve("p-plain"));
    st = migration.state(plain);
    assertFalse(st.legacy());
    assertFalse(st.modern());
    assertEquals(LayoutMigration.hint(st), "未检测到看板数据：请用「初始化项目」新建");
  }

  // L2：未跟踪迁移主干（文档 → data；status.json → runtime/status；其余 → runtime）
  @Test
  public void migrateUntracked() throws Exception {
    Path project = legacyProject("m-plain");
    Path legacy = project.resolve("docs/agent-team-board");
    itemDir(legacy, "requirements", "REQ-20260901-001", "done", "标题一");
    itemDir(legacy, "bugs", "BUG-20260901-001", "submitted", "缺陷一");
    Files.createDirectories(legacy.resolve("requirements/REQ-20260901-001/attachments"));
    Files.writeString(legacy.resolve("requirements/REQ-20260901-001/attachments/shot.png"), "png");
    JsonUtil.writeAtomic(legacy.resolve("config.json"), Map.of("version", 1));
    Files.writeString(legacy.resolve("README.md"), "runtime readme");
    Files.createDirectories(legacy.resolve(".locks"));

    var result = migration.migrate(project, null);
    assertTrue(result.changed());
    Path board = project.resolve("agent-team-board");
    assertTrue(Files.isRegularFile(board.resolve("data/requirements/REQ-20260901-001/README.md")));
    assertTrue(Files.isRegularFile(board.resolve("data/requirements/REQ-20260901-001/attachments/shot.png")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/status/REQ-20260901-001.json")));
    assertTrue(Files.isRegularFile(board.resolve("data/bugs/BUG-20260901-001/README.md")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/config.json")), "应用数据归 runtime");
    assertTrue(Files.isRegularFile(board.resolve("runtime/README.md")));
    assertTrue(Files.isDirectory(board.resolve("runtime/.locks")));
    assertFalse(Files.exists(project.resolve("docs")), "空旧目录树清理");
    assertEquals(result.items(), 2);
    assertEquals(result.moved().plain(), 8, "README×2+attachments目录+status×2+config+README+locks");
    assertEquals(result.moved().gitMv(), 0);
    assertEquals(result.moved().untracked(), 0);
    assertEquals(result.moved().duplicate(), 0);
    assertTrue(Files.readString(project.resolve(".gitignore")).contains("agent-team-board/runtime/"));
    assertTrue(migration.state(project).modern());
  }

  // L3：git 跟踪口径（git mv / untrack / plain 三路）
  @Test
  public void migrateTracked() throws Exception {
    Path project = legacyProject("m-git");
    runGit(project, "git", "init", "-q", "-b", "main");
    Path legacy = project.resolve("docs/agent-team-board");
    Path req = itemDir(legacy, "requirements", "REQ-20260901-002", "done", "标题二");
    Files.writeString(req.resolve("design.md"), "设计");
    JsonUtil.writeAtomic(legacy.resolve("config.json"), Map.of("version", 2));
    runGit(project, "git", "add", "docs");
    runGit(project, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "legacy");

    var result = migration.migrate(project, null);
    assertTrue(result.changed());
    assertEquals(result.moved().gitMv(), 2, "跟踪文档 git mv（README/design）");
    assertEquals(result.moved().untracked(), 2, "应用数据退出索引（status.json/config.json）");
    assertEquals(result.moved().plain(), 0);
    Path board = project.resolve("agent-team-board");
    assertTrue(Files.isRegularFile(board.resolve("data/requirements/REQ-20260901-002/README.md")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/status/REQ-20260901-002.json")));
    // 跟踪状态核对：文档仍被跟踪且路径已更新；应用数据不再被跟踪
    Process p = new ProcessBuilder("git", "ls-files").directory(project.toFile()).start();
    String tracked = new String(p.getInputStream().readAllBytes());
    p.waitFor();
    assertTrue(tracked.contains("agent-team-board/data/requirements/REQ-20260901-002/README.md"));
    assertFalse(tracked.contains("agent-team-board/runtime/"));
    assertFalse(tracked.contains("docs/agent-team-board"), "旧前缀残留兜底退出索引");
    assertTrue(Files.isRegularFile(board.resolve("runtime/config.json")), "本地保留");
  }

  // L4：嵌套下属 Bug 递归 + 非条目杂项归 runtime
  @Test
  public void migrateNestedBugsAndStray() throws Exception {
    Path project = legacyProject("m-nested");
    Path legacy = project.resolve("docs/agent-team-board");
    Path req = itemDir(legacy, "requirements", "REQ-20260901-003", "done", "宿主");
    Path nested = Files.createDirectories(req.resolve("bugs/BUG-20260901-003"));
    JsonUtil.writeAtomic(nested.resolve("status.json"), Map.of("id", "BUG-20260901-003", "status", "accepted", "title", "下属"));
    Files.writeString(nested.resolve("README.md"), "# 下属\n");
    Files.writeString(legacy.resolve("requirements/stray.txt"), "非条目杂项");

    var result = migration.migrate(project, null);
    assertTrue(result.changed());
    Path board = project.resolve("agent-team-board");
    assertTrue(Files.isRegularFile(board.resolve("data/requirements/REQ-20260901-003/bugs/BUG-20260901-003/README.md")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/status/BUG-20260901-003.json")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/requirements/stray.txt")), "杂项归 runtime");
    assertEquals(result.items(), 2, "宿主 + 下属均入清单");
  }

  // L5：冲突与幂等
  @Test
  public void migrateConflictsAndIdempotent() throws Exception {
    Path project = legacyProject("m-conflict");
    Path legacy = project.resolve("docs/agent-team-board");
    Path req = itemDir(legacy, "requirements", "REQ-20260901-004", "done", "冲突");
    // 同名异内容 → 冲突（双方保留）
    Path dataTarget = Files.createDirectories(
        project.resolve("agent-team-board/data/requirements/REQ-20260901-004"));
    Files.writeString(dataTarget.resolve("README.md"), "不同内容");
    AtbException e = expectAtb(() -> migration.migrate(project, null));
    assertTrue(e.getMessage().startsWith("迁移冲突"), e.getMessage());
    assertTrue(Files.isRegularFile(req.resolve("README.md")), "源保留");
    assertTrue(Files.isRegularFile(dataTarget.resolve("README.md")), "目标保留");

    // 同名同内容：未跟踪源 → 清源计 dup；已跟踪源且目标未跟踪 → 让位 git mv
    Path project2 = legacyProject("m-dup");
    Path legacy2 = project2.resolve("docs/agent-team-board");
    Path req2 = itemDir(legacy2, "requirements", "REQ-20260901-005", "done", "重复");
    Path data2 = Files.createDirectories(
        project2.resolve("agent-team-board/data/requirements/REQ-20260901-005"));
    Files.writeString(data2.resolve("README.md"), Files.readString(req2.resolve("README.md")));
    var result = migration.migrate(project2, null);
    assertEquals(result.moved().duplicate(), 1, "重复副本判重");
    assertTrue(Files.isRegularFile(data2.resolve("README.md")));

    Path project3 = legacyProject("m-dup-git");
    runGit(project3, "git", "init", "-q", "-b", "main");
    Path legacy3 = project3.resolve("docs/agent-team-board");
    Path req3 = itemDir(legacy3, "requirements", "REQ-20260901-006", "done", "重复跟踪");
    runGit(project3, "git", "add", "docs");
    runGit(project3, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "l");
    Path data3 = Files.createDirectories(
        project3.resolve("agent-team-board/data/requirements/REQ-20260901-006"));
    Files.writeString(data3.resolve("README.md"), Files.readString(req3.resolve("README.md")));
    result = migration.migrate(project3, null);
    assertTrue(result.changed());
    assertTrue(Files.isRegularFile(data3.resolve("README.md")));

    // 目录-目录递归合并；目录-文件类型冲突
    Path project4 = legacyProject("m-merge");
    Path legacy4 = project4.resolve("docs/agent-team-board");
    Path req4 = itemDir(legacy4, "requirements", "REQ-20260901-007", "done", "合并");
    Files.createDirectories(req4.resolve("attachments"));
    Files.writeString(req4.resolve("attachments/b.txt"), "b");
    Path data4 = Files.createDirectories(
        project4.resolve("agent-team-board/data/requirements/REQ-20260901-007/attachments"));
    Files.writeString(data4.resolve("a.txt"), "a");
    result = migration.migrate(project4, null);
    assertTrue(Files.isRegularFile(data4.resolve("a.txt")));
    assertTrue(Files.isRegularFile(data4.resolve("b.txt")), "目录递归合并");

    Path project5 = legacyProject("m-type");
    Path legacy5 = project5.resolve("docs/agent-team-board");
    Path req5 = itemDir(legacy5, "requirements", "REQ-20260901-008", "done", "类型");
    Files.createDirectories(req5.resolve("attachments"));
    Path data5 = Files.createDirectories(
        project5.resolve("agent-team-board/data/requirements/REQ-20260901-008"));
    Files.writeString(data5.resolve("attachments"), "文件占位");
    e = expectAtb(() -> migration.migrate(project5, null));
    assertTrue(e.getMessage().contains("类型不一致"), e.getMessage());

    // 文件 → 目录：类型冲突（源文件、目标目录）
    Path project6 = legacyProject("m-type2");
    Path legacy6 = project6.resolve("docs/agent-team-board");
    itemDir(legacy6, "requirements", "REQ-20260901-012", "done", "类型二");
    Files.createDirectories(
        project6.resolve("agent-team-board/data/requirements/REQ-20260901-012/README.md"));
    e = expectAtb(() -> migration.migrate(project6, null));
    assertTrue(e.getMessage().contains("类型不一致"), e.getMessage());
    assertTrue(e.getMessage().contains("源为文件"), e.getMessage());

    // 幂等：已是新布局 → changed=false；无数据 → 抛错
    Path modern = modernProject("m-modern");
    var r2 = migration.migrate(modern, null);
    assertFalse(r2.changed());
    assertEquals(r2.reason(), "已是新布局（agent-team-board/），无需迁移");
    Path plain = Files.createDirectories(tmp.resolve("m-none"));
    assertThrows(AtbException.class, () -> migration.migrate(plain, null));
  }

  // L6：skills 特例 / 显式目标 / 幂等重入（!exists(src) 分支）
  @Test
  public void migrateSkillsSpecialAndReentry() throws Exception {
    Path project = legacyProject("m-skills");
    Path legacy = project.resolve("docs/agent-team-board");
    itemDir(legacy, "requirements", "REQ-20260901-009", "done", "特例");
    Files.writeString(legacy.resolve("batch-execution.md"), "详解");
    // 无 skills/agent-team-board/SKILL.md 标记 → 归 runtime 共享文档
    var result = migration.migrate(project, null);
    assertTrue(Files.isRegularFile(project.resolve("agent-team-board/runtime/batch-execution.md")));

    Path project2 = legacyProject("m-skills2");
    Path legacy2 = project2.resolve("docs/agent-team-board");
    itemDir(legacy2, "requirements", "REQ-20260901-010", "done", "特例二");
    Files.writeString(legacy2.resolve("batch-execution.md"), "详解");
    Files.createDirectories(project2.resolve("skills/agent-team-board"));
    Files.writeString(project2.resolve("skills/agent-team-board/SKILL.md"), "# skill");
    result = migration.migrate(project2, null);
    assertTrue(Files.isRegularFile(project2.resolve("skills/agent-team-board/batch-execution.md")),
        "本仓库标记：迁 skills/agent-team-board/");

    // 显式 skillsDir（调用方指定）
    Path project3 = legacyProject("m-skills3");
    Path legacy3 = project3.resolve("docs/agent-team-board");
    itemDir(legacy3, "requirements", "REQ-20260901-011", "done", "特例三");
    Files.writeString(legacy3.resolve("batch-execution.md"), "详解");
    Path explicit = project3.resolve("docs-target/spec");
    migration.migrate(project3, explicit);
    assertTrue(Files.isRegularFile(explicit.resolve("batch-execution.md")));

    // 幂等重入：再跑一次（已 modern → changed=false）
    var again = migration.migrate(project3, explicit);
    assertFalse(again.changed(), "已 modern 无需迁移");

    // movePath 幂等分支直测：源不存在 → 静默 no-op（不抛不计数）
    LayoutMigration.Moves moves = new LayoutMigration.Moves();
    migration.movePath(project3, project3.resolve("no-such-src"), project3.resolve("dst-any"), null, moves, false);
    assertTrue(moves.plain().isEmpty());
  }

  // L7：verifyInventory 纯函数（清单键 / 状态标题不一致）
  @Test
  public void verifyInventoryRules() {
    Map<String, LayoutMigration.Item> before = new LinkedHashMap<>();
    Map<String, LayoutMigration.Item> after = new LinkedHashMap<>();
    before.put("REQ-1", new LayoutMigration.Item("done", "t1"));
    after.put("REQ-1", new LayoutMigration.Item("done", "t1"));
    LayoutMigration.verifyInventory(before, after); // 一致 → 通过

    after.put("REQ-2", new LayoutMigration.Item("done", "t2"));
    AtbException e = expectAtb(() -> LayoutMigration.verifyInventory(before, after));
    assertTrue(e.getMessage().contains("条目清单不一致"), e.getMessage());

    after.remove("REQ-2");
    after.put("REQ-1", new LayoutMigration.Item("planned", "t1"));
    e = expectAtb(() -> LayoutMigration.verifyInventory(before, after));
    assertTrue(e.getMessage().contains("状态/标题不一致"), e.getMessage());
    assertTrue(e.getMessage().contains("REQ-1"), e.getMessage());

    after.put("REQ-1", new LayoutMigration.Item("done", "t9"));
    e = expectAtb(() -> LayoutMigration.verifyInventory(before, after));
    assertTrue(e.getMessage().contains("状态/标题不一致"), e.getMessage());

    after.put("REQ-1", null);
    e = expectAtb(() -> LayoutMigration.verifyInventory(before, after));
    assertTrue(e.getMessage().contains("缺失"), e.getMessage());
  }

  /** 捕获 AtbException 供消息断言（TestNG assertThrows 返回 void）。 */
  private static AtbException expectAtb(org.testng.Assert.ThrowingRunnable run) {
    try {
      run.run();
    } catch (AtbException ex) {
      return ex;
    } catch (Throwable ex) {
      throw new AssertionError("应抛 AtbException，实际 " + ex, ex);
    }
    throw new AssertionError("应抛 AtbException");
  }

  // L8：部分迁移续跑（data 已有条目并入清单基线；同内容判重的已跟踪组合；索引残留兜底）
  @Test
  public void migrateResumeMergesInventories() throws Exception {
    Path project = legacyProject("m-resume");
    runGit(project, "git", "init", "-q", "-b", "main");
    Path legacy = project.resolve("docs/agent-team-board");
    Path reqA = itemDir(legacy, "requirements", "REQ-1", "done", "甲");
    Path reqB = itemDir(legacy, "requirements", "REQ-2", "planned", "乙");
    Files.writeString(reqB.resolve("design.md"), "设计"); // 源保持未跟踪
    // 已迁入新布局的 REQ-A：README 同内容且目标已跟踪；状态文件就位（新布局形态）
    Path data = Files.createDirectories(project.resolve("agent-team-board/data/requirements/REQ-1"));
    Files.writeString(data.resolve("README.md"), Files.readString(reqA.resolve("README.md")));
    Path dataB = Files.createDirectories(project.resolve("agent-team-board/data/requirements/REQ-2"));
    Files.writeString(dataB.resolve("design.md"), "设计"); // 目标已跟踪、同内容
    Files.createDirectories(project.resolve("agent-team-board/runtime/status"));
    JsonUtil.writeAtomic(project.resolve("agent-team-board/runtime/status/REQ-1.json"),
        Map.of("id", "REQ-1", "status", "done", "title", "甲"));
    runGit(project, "git", "add",
        "docs/agent-team-board/requirements/REQ-1",
        "docs/agent-team-board/requirements/REQ-2/README.md",
        "docs/agent-team-board/requirements/REQ-2/status.json",
        "agent-team-board");
    runGit(project, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "partial");
    // 索引残留：入索引但工作区缺失的旧前缀文件（兜底退出索引）
    Files.writeString(legacy.resolve("requirements/ghost.txt"), "g");
    runGit(project, "git", "add", "docs/agent-team-board/requirements/ghost.txt");
    Files.delete(legacy.resolve("requirements/ghost.txt"));

    var result = migration.migrate(project, null);
    assertTrue(result.changed());
    assertEquals(result.items(), 2, "宿主清单 = 旧布局 ∪ 已迁入 data");
    assertEquals(result.moved().duplicate(), 3,
        "README/design/status 同内容判重（源跟踪或未跟踪 × 目标跟踪组合）");
    assertTrue(result.moved().untracked() >= 2, "status 退索引 + 兜底 ghost");
    Process p = new ProcessBuilder("git", "ls-files").directory(project.toFile()).start();
    String tracked = new String(p.getInputStream().readAllBytes());
    p.waitFor();
    assertFalse(tracked.contains("docs/agent-team-board"), "旧前缀全部退出索引");
  }

  // L9：git 容错口径（超时吞于 isGitRepo / 失败取 stdout / 假 mv 留源 → 壳清理容错）
  @Test
  public void migrateGitFaults() throws Exception {
    Path bin = Files.createDirectories(tmp.resolve("bin"));
    Path scriptTimeout = bin.resolve("timeout-git");
    Files.writeString(scriptTimeout, "#!/bin/sh\nsleep 30\n");
    Path scriptFailStdout = bin.resolve("fail-stdout-git");
    Files.writeString(scriptFailStdout, "#!/bin/sh\nif [ \"$1\" = rev-parse ]; then exit 0; fi\n"
        + "if [ \"$1\" = ls-files ]; then echo ls-files-boom; exit 1; fi\nexit 0\n");
    Path scriptFakeMv = bin.resolve("fake-mv-git");
    Files.writeString(scriptFakeMv, "#!/bin/sh\nif [ \"$1\" = rev-parse ]; then exit 0; fi\n"
        + "if [ \"$1\" = ls-files ]; then printf 'docs/agent-team-board/requirements/REQ-9/README.md\\n\\ndocs/agent-team-board/requirements/REQ-9/status.json\\n'; exit 0; fi\n"
        + "exit 0\n");
    for (Path script : List.of(scriptTimeout, scriptFailStdout, scriptFakeMv)) {
      Files.setPosixFilePermissions(script, java.util.Set.of(
          java.nio.file.attribute.PosixFilePermission.OWNER_READ,
          java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
    }

    // 超时：isGitRepo 吞掉超时异常 → 按无 git 仓库迁移成功
    board.core.GitTrail.GIT_TIMEOUT_SECONDS = 1;
    try {
      Path t = legacyProject("m-fake-timeout");
      itemDir(t.resolve("docs/agent-team-board"), "requirements", "REQ-7", "done", "超时");
      assertTrue(new LayoutMigration(scriptTimeout.toString()).migrate(t, null).changed());
    } finally {
      board.core.GitTrail.GIT_TIMEOUT_SECONDS = 15;
    }

    // 失败且 stderr 为空：错误消息取 stdout
    Path f = legacyProject("m-fake-fail");
    itemDir(f.resolve("docs/agent-team-board"), "requirements", "REQ-8", "done", "失败");
    AtbException e = expectAtb(() -> new LayoutMigration(scriptFailStdout.toString()).migrate(f, null));
    assertTrue(e.getMessage().contains("ls-files-boom"), e.getMessage());

    // 假 mv 不动文件：源残留于旧目录（壳清理容错保留），索引残留兜底退出
    Path k = legacyProject("m-fake-mv");
    Path legacyK = k.resolve("docs/agent-team-board");
    itemDir(legacyK, "requirements", "REQ-9", "done", "留源");
    var result = new LayoutMigration(scriptFakeMv.toString()).migrate(k, null);
    assertTrue(result.changed());
    assertTrue(Files.isRegularFile(legacyK.resolve("requirements/REQ-9/README.md")), "源残留保留");
    assertTrue(result.moved().untracked() >= 1, "兜底退出索引");
  }

  // L10：父目录不可读（wx 无 r）——空壳上溯清理遇 IOException 容错返回，迁移本体仍成功
  @Test
  public void migrateToleratesUnreadableParent() throws Exception {
    Path project = legacyProject("m-noread");
    Path legacy = project.resolve("docs/agent-team-board");
    itemDir(legacy, "requirements", "REQ-20260901-013", "done", "不可读");
    Path docs = project.resolve("docs");
    Files.setPosixFilePermissions(docs, java.util.Set.of(
        java.nio.file.attribute.PosixFilePermission.OWNER_WRITE,
        java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
    try {
      var result = migration.migrate(project, null);
      assertTrue(result.changed(), "数据迁移本体成功");
      assertTrue(Files.isRegularFile(
          project.resolve("agent-team-board/data/requirements/REQ-20260901-013/README.md")));
    } finally {
      Files.setPosixFilePermissions(docs, java.util.Set.of(
          java.nio.file.attribute.PosixFilePermission.OWNER_READ,
          java.nio.file.attribute.PosixFilePermission.OWNER_WRITE,
          java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
    }
  }
}
