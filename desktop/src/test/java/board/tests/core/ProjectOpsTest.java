package board.tests.core;

import board.core.AtbException;
import board.core.BoardPaths;
import board.core.ProjectOps;
import board.core.ProjectRegistry;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 P1-P7（项目管理：preview / init / import / removeMissing / scan / 提交前门）。单号：REQ-20261023-003 */
public class ProjectOpsTest {

  private Path tmp;
  private ProjectRegistry registry;


  /** macOS 临时目录 realpath 口径（注册表 canonical 与 toAbsolutePath 在 /var symlink 上不同）。 */
  private static Path rpPath(Path p) {
    try {
      return p.toRealPath();
    } catch (java.io.IOException e) {
      return p.toAbsolutePath().normalize();
    }
  }

  private static String rp(Path p) {
    try {
      return p.toRealPath().toString();
    } catch (java.io.IOException e) {
      return p.toAbsolutePath().normalize().toString();
    }
  }

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-projops-");
    registry = new ProjectRegistry(tmp.resolve("reg.json"));
  }

  private Path dir(String name) throws Exception {
    return Files.createDirectories(tmp.resolve(name));
  }

  private Path initBoardDir(String name) throws Exception {
    Path project = dir(name);
    Files.createDirectories(project.resolve("agent-team-board/data/requirements"));
    return project;
  }

  // P1：preview 绝对路径 / 已初始化 / 未初始化 wouldWrite / 非绝对路径拒绝
  @Test
  public void previewResolvesTarget() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    Path project = initBoardDir("p1");

    ProjectOps.Preview initialized = ops.preview(project.toString());
    assertTrue(initialized.initialized());
    assertEquals(initialized.root(), rp(project));
    assertEquals(initialized.name(), "p1");
    assertEquals(initialized.dataDir(), rpPath(project).resolve("agent-team-board").toString());

    // 子目录向上命中板根
    Path nested = Files.createDirectories(project.resolve("src/app"));
    ProjectOps.Preview fromNested = ops.preview(nested.toString());
    assertTrue(fromNested.initialized());
    assertEquals(fromNested.dataDir(), rpPath(project).resolve("agent-team-board").toString());

    // 未初始化：wouldWrite = git 根（无 git 用解析目录）
    Path plain = dir("plain-proj");
    ProjectOps.Preview fresh = ops.preview(plain.toString());
    assertFalse(fresh.initialized());
    assertNull(fresh.dataDir());
    assertEquals(fresh.wouldWrite(), rpPath(plain).resolve(BoardPaths.BOARD_REL_DIR).toString());

    // git 仓库内：wouldWrite 落 git 根
    Path repo = dir("repo-root");
    Files.createDirectories(repo.resolve(".git"));
    Path inner = Files.createDirectories(repo.resolve("pkg/sub"));
    ProjectOps.Preview inRepo = ops.preview(inner.toString());
    assertEquals(inRepo.wouldWrite(), rpPath(repo).resolve(BoardPaths.BOARD_REL_DIR).toString());

    // 非绝对 / 空串
    assertNotNull(Tsupport.expectAtb(() -> ops.preview("relative/path")));
    assertNotNull(Tsupport.expectAtb(() -> ops.preview("")));
    assertNotNull(Tsupport.expectAtb(() -> ops.preview("C:\\not-absolute-on-unix")));
  }

  // P2：init 全新目录（git 不可用降级：目录照常创建 + gitError 非空）+ 已初始化拒绝
  @Test
  public void initCreatesBoardWithGitDegradation() throws Exception {
    ProjectOps ops = new ProjectOps("atb-no-such-git-binary");
    Path project = dir("fresh-proj");

    ProjectOps.InitOutcome outcome = ops.init(project.toString(), registry);
    assertNotNull(outcome.gitError()); // git 不可用 → 降级放行并回传错误（BUG-20261014-002 口径）
    assertEquals(outcome.root(), rp(project));
    assertEquals(outcome.dataDir(), rpPath(project).resolve("agent-team-board").toString());

    Path board = project.resolve("agent-team-board");
    assertTrue(Files.isDirectory(board.resolve("data/requirements")));
    assertTrue(Files.isDirectory(board.resolve("data/bugs")));
    assertTrue(Files.isDirectory(board.resolve("runtime/status")));
    assertTrue(Files.isDirectory(board.resolve("runtime/.locks")));
    assertTrue(Files.isRegularFile(board.resolve("runtime/config.json")));
    assertTrue(board.resolve("runtime/config.json").toString().contains("config.json"));
    String cfg = Files.readString(board.resolve("runtime/config.json"));
    assertTrue(cfg.contains("\"counters\""));
    assertTrue(cfg.contains("\"requirement\""));
    assertTrue(Files.isRegularFile(board.resolve("runtime/README.md")));
    String ignore = Files.readString(project.resolve(".gitignore"));
    assertEquals(ignore, BoardPaths.RUNTIME_IGNORE_LINE + "\n");
    assertTrue(registry.load().projects().contains(rp(project)));

    // 已初始化再 init 拒绝
    AtbException again = Tsupport.expectAtb(() -> ops.init(project.toString(), registry));
    assertTrue(again.getMessage().contains("已初始化"));
  }

  // P3：真实 git 工作流（dev 分支就绪）+ ignore 幂等
  @Test
  public void initGitWorkflowLandsOnDev() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    Path project = dir("git-proj");

    ProjectOps.InitOutcome outcome = ops.init(project.toString(), registry);
    assertNull(outcome.gitError(), "git 可用时不应降级：" + outcome.gitError());
    assertTrue(Files.isDirectory(project.resolve(".git")));
    ProcessBuilder pb = new ProcessBuilder("git", "symbolic-ref", "--short", "HEAD");
    pb.directory(project.toFile());
    pb.redirectErrorStream(true);
    Process p = pb.start();
    String branch = new String(p.getInputStream().readAllBytes()).trim();
    p.waitFor();
    assertEquals(branch, "dev");

    // 重复 init 幂等：ignore 不重复追加（经已初始化拒绝路径之外，直接再次 ensureRuntimeIgnore 语义）
    String ignore = Files.readString(project.resolve(".gitignore"));
    ops.init(dir("git-proj-2").toString(), registry);
    assertEquals(Files.readString(project.resolve(".gitignore")), ignore);
  }

  // P4：import 未初始化拒绝 / 已初始化登记并清 removed 闸门
  @Test
  public void importRequiresInitialized() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    Path plain = dir("plain-import");
    AtbException rejected = Tsupport.expectAtb(() -> ops.importProject(plain.toString(), registry));
    assertTrue(rejected.getMessage().contains("未初始化"));

    Path ready = initBoardDir("ready-import");
    ops.importProject(ready.toString(), registry);
    String canonical = rp(ready);
    assertTrue(registry.load().projects().contains(canonical));

    // removed 闸门清除：先移出再显式导入
    registry.unregister(ready);
    assertTrue(registry.load().removed().contains(canonical));
    ops.importProject(ready.toString(), registry);
    assertFalse(registry.load().removed().contains(canonical));
  }

  // P5：removeMissing 逐项重核实
  @Test
  public void removeMissingReverifiesCandidates() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    Path gone = dir("gone"); // 之后删除 → missing
    Path recovered = dir("recovered");
    Path stable = initBoardDir("stable");
    registry.register(gone, false);
    registry.register(recovered, false);
    registry.register(stable, false);
    String goneCanonical = rp(gone); // 删除前取 canonical（与注册表同口径）
    Files.walk(gone).sorted(java.util.Comparator.reverseOrder()).forEach(x -> {
      try {
        Files.delete(x);
      } catch (Exception e) {
        throw new IllegalStateException(e);
      }
    });

    String notInList = tmp.resolve("never-registered").toString();
    ProjectOps.MissingRemoval removal = ops.removeMissing(
        List.of(goneCanonical, rp(recovered), notInList), registry);

    assertEquals(removal.removed(), List.of(goneCanonical));
    assertTrue(removal.skipped().containsKey(rp(recovered)));
    assertTrue(removal.skipped().get(rp(recovered)).contains("已恢复存在"));
    assertTrue(removal.skipped().containsKey(notInList));
    assertTrue(removal.skipped().get(notInList).contains("已不在列表"));

    List<String> projects = registry.load().projects();
    assertFalse(projects.contains(goneCanonical));
    assertTrue(projects.contains(rp(recovered)));
    assertTrue(projects.contains(rp(stable)));
    assertTrue(registry.load().removed().contains(goneCanonical));
  }

  // P6：scan 分类与汇总
  @Test
  public void scanClassifiesProjects() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    Path missing = dir("missing-dir");
    Path fileEntry = tmp.resolve("a-file");
    Files.writeString(fileEntry, "x");
    Path ok = dir("ok-dir");
    registry.register(missing, false);
    registry.register(fileEntry, false);
    registry.register(ok, false);
    String missingCanonical = rp(missing);
    Files.walk(missing).sorted(java.util.Comparator.reverseOrder()).forEach(x -> {
      try {
        Files.delete(x);
      } catch (Exception e) {
        throw new IllegalStateException(e);
      }
    });

    ProjectOps.ScanReport report = ops.scan(registry);
    assertEquals(report.total(), 3);
    assertEquals(report.missing(), 2);
    assertEquals(report.error(), 0);
    assertTrue(report.rows().stream().anyMatch(
        r -> r.path().equals(missingCanonical) && "missing".equals(r.state())));
    assertTrue(report.rows().stream().anyMatch(
        r -> "missing".equals(r.state()) && r.reason() != null && r.reason().contains("路径不是目录")));
    assertTrue(report.rows().stream().anyMatch(
        r -> r.path().equals(rp(ok)) && "exists".equals(r.state())));
  }

  // P7：宽松绝对路径提交前门
  @Test
  public void likelyAbsolutePathGate() {
    assertTrue(ProjectOps.isLikelyAbsolutePath("/Users/x/proj"));
    assertTrue(ProjectOps.isLikelyAbsolutePath("C:\\work\\proj"));
    assertTrue(ProjectOps.isLikelyAbsolutePath("C:/work/proj"));
    assertTrue(ProjectOps.isLikelyAbsolutePath("\\\\server\\share"));
    assertFalse(ProjectOps.isLikelyAbsolutePath("relative/proj"));
    assertFalse(ProjectOps.isLikelyAbsolutePath(""));
    assertFalse(ProjectOps.isLikelyAbsolutePath(null));
  }

  // 补充：preview 不存在路径（realpath 回退）与根路径（无文件名段）；init 落在普通文件下失败
  @Test
  public void previewEdges() throws Exception {
    ProjectOps ops = new ProjectOps("git");
    ProjectOps.Preview notYet = ops.preview(tmp.resolve("not-created-yet").toString());
    assertFalse(notYet.initialized());
    assertEquals(notYet.name(), "not-created-yet");
    assertEquals(notYet.wouldWrite(), tmp.resolve("not-created-yet").resolve(BoardPaths.BOARD_REL_DIR).toString());

    ProjectOps.Preview rootPath = ops.preview("/");
    assertEquals(rootPath.name(), "/");

    Path fileEntry = tmp.resolve("a-plain-file");
    Files.writeString(fileEntry, "x");
    AtbException initFailed = Tsupport.expectAtb(
        () -> new ProjectOps("atb-no-git").init(fileEntry.resolve("sub").toString(), registry));
    assertTrue(initFailed.getMessage().contains("初始化失败"));

    assertNotNull(Tsupport.expectAtb(() -> new ProjectOps("git").removeMissing(List.of(), registry)));
    assertNotNull(Tsupport.expectAtb(() -> new ProjectOps("git").removeMissing(null, registry)));
    assertNotNull(Tsupport.expectAtb(() -> new ProjectOps("git").preview(null)));
  }

  // 补充：git 工作流分支——已有提交仓库（main→建 dev）、dev 就绪仓库（无操作）、master 回退、超时
  @Test
  public void gitWorkflowBranches() throws Exception {
    ProjectOps ops = new ProjectOps("git");

    // 已有 main 提交的仓库：建 dev 并切换 + main 已存在不补建
    Path repoMain = dir("repo-main");
    runGit(repoMain, "init", "-q", "-b", "main");
    Files.writeString(repoMain.resolve("a.txt"), "x");
    runGit(repoMain, "add", "a.txt");
    runGit(repoMain, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init");
    assertNull(ops.init(repoMain.toString(), registry).gitError());
    assertEquals(currentBranch(repoMain), "dev");
    runGit(repoMain, "rev-parse", "--verify", "-q", "refs/heads/main"); // main 保留

    // dev 就绪仓库：直接通过（devExists 且当前即 dev）
    Path repoDev = dir("repo-dev");
    runGit(repoDev, "init", "-q", "-b", "dev");
    Files.writeString(repoDev.resolve("b.txt"), "x");
    runGit(repoDev, "add", "b.txt");
    runGit(repoDev, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init");
    assertNull(ops.init(repoDev.toString(), registry).gitError());
    assertEquals(currentBranch(repoDev), "dev");

    // master 回退仓库：建 dev 切换，master 命中不补建 main
    Path repoMaster = dir("repo-master");
    runGit(repoMaster, "init", "-q", "-b", "master");
    Files.writeString(repoMaster.resolve("c.txt"), "x");
    runGit(repoMaster, "add", "c.txt");
    runGit(repoMaster, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init");
    assertNull(ops.init(repoMaster.toString(), registry).gitError());
    assertEquals(currentBranch(repoMaster), "dev");

    // 假 git 脚本组：lenient/strict 非零退出、超时（timeout 归零）、切换后分支校验失败
    Path bin = Files.createDirectories(tmp.resolve("bin"));
    Path scriptFail = bin.resolve("fail-git");
    Files.writeString(scriptFail, "#!/bin/sh\nif [ \"$1\" = init ]; then mkdir -p .git; exit 0; fi\n"
        + "if [ \"$1\" = rev-parse ]; then exit 3; fi\necho boom >&2; exit 1\n");
    Path scriptTimeout = bin.resolve("timeout-git");
    Files.writeString(scriptTimeout, "#!/bin/sh\nif [ \"$1\" = init ]; then mkdir -p .git; exit 0; fi\n"
        + "if [ \"$1\" = rev-parse ] || [ \"$1\" = symbolic-ref ]; then exit 3; fi\nsleep 30\n");
    Path scriptTimeoutAll = bin.resolve("timeout-all-git");
    Files.writeString(scriptTimeoutAll, "#!/bin/sh\nif [ \"$1\" = init ]; then mkdir -p .git; exit 0; fi\n"
        + "if [ \"$1\" = symbolic-ref ]; then exit 3; fi\nsleep 30\n");
    Path scriptEmptyBranch = bin.resolve("empty-branch-git");
    Files.writeString(scriptEmptyBranch, "#!/bin/sh\nif [ \"$1\" = init ]; then mkdir -p .git; exit 0; fi\n"
        + "if [ \"$1\" = switch ]; then exit 0; fi\nexit 0\n");
    Path scriptWrongBranch = bin.resolve("wrong-branch-git");
    Files.writeString(scriptWrongBranch, "#!/bin/sh\nif [ \"$1\" = init ]; then mkdir -p .git; exit 0; fi\n"
        + "if [ \"$1\" = switch ]; then exit 0; fi\necho wrongbranch\nexit 0\n");
    for (Path script : List.of(scriptFail, scriptTimeout, scriptTimeoutAll, scriptWrongBranch,
        scriptEmptyBranch)) {
      Files.setPosixFilePermissions(script, java.util.Set.of(
          java.nio.file.attribute.PosixFilePermission.OWNER_READ,
          java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
    }

    // 退出码分支用默认超时（脚本立即退出）；超时分支用 1s（睡眠脚本）
    Path p1 = dir("fake-fail");
    String failError = new ProjectOps(scriptFail.toString()).init(p1.toString(), registry).gitError();
    assertNotNull(failError);
    assertTrue(failError.contains("git 命令失败"), failError);

    Path p4 = dir("fake-wrong-branch");
    String wrongBranch = new ProjectOps(scriptWrongBranch.toString()).init(p4.toString(), registry).gitError();
    assertNotNull(wrongBranch);
    assertTrue(wrongBranch.contains("应为 dev"), wrongBranch);

    Path p5 = dir("fake-empty-branch");
    String emptyBranch = new ProjectOps(scriptEmptyBranch.toString()).init(p5.toString(), registry).gitError();
    assertNotNull(emptyBranch);
    assertTrue(emptyBranch.contains("未知"), emptyBranch); // 分支名解析为空 → 未知

    board.core.GitTrail.GIT_TIMEOUT_SECONDS = 1;
    try {
      Path p2 = dir("fake-timeout");
      String switchTimeout = new ProjectOps(scriptTimeout.toString()).init(p2.toString(), registry).gitError();
      assertNotNull(switchTimeout);
      assertTrue(switchTimeout.contains("超时"), switchTimeout);

      Path p3f = dir("fake-timeout-all");
      String statusTimeout = new ProjectOps(scriptTimeoutAll.toString()).init(p3f.toString(), registry).gitError();
      assertNotNull(statusTimeout);
      assertTrue(statusTimeout.contains("超时"), statusTimeout);
    } finally {
      board.core.GitTrail.GIT_TIMEOUT_SECONDS = 15;
    }
  }

  private static void runGit(Path cwd, String... args) throws Exception {
    List<String> cmd = new java.util.ArrayList<>();
    cmd.add("git");
    cmd.addAll(List.of(args));
    ProcessBuilder pb = new ProcessBuilder(cmd);
    pb.directory(cwd.toFile());
    pb.redirectErrorStream(true);
    Process p = pb.start();
    p.getInputStream().readAllBytes();
    p.waitFor();
    assertEquals(p.exitValue(), 0, "git 失败：" + String.join(" ", args));
  }

  private static String currentBranch(Path cwd) throws Exception {
    ProcessBuilder pb = new ProcessBuilder("git", "symbolic-ref", "--short", "HEAD");
    pb.directory(cwd.toFile());
    pb.redirectErrorStream(true);
    Process p = pb.start();
    p.waitFor();
    return new String(p.getInputStream().readAllBytes()).trim();
  }
}
