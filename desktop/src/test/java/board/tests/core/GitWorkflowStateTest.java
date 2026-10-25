package board.tests.core;

import board.core.AtbException;
import board.core.ProjectOps;
import java.nio.file.Files;
import java.nio.file.Path;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotEquals;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertThrows;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 GW1-GW2（设置页 Git 工作流：branchState 只读 / switchDev 人工切换）。单号：REQ-20261023-003 */
public class GitWorkflowStateTest {

  private Path tmp;
  private final ProjectOps ops = new ProjectOps("git");

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-gw-");
  }

  private static void runGit(Path cwd, String... args) throws Exception {
    Process p = new ProcessBuilder(args).directory(cwd.toFile()).start();
    p.getErrorStream().readAllBytes();
    p.getInputStream().readAllBytes();
    assertEquals(p.waitFor(), 0, "git 失败：" + String.join(" ", args));
  }

  private static String gitOut(Path cwd, String... args) throws Exception {
    Process p = new ProcessBuilder(args).directory(cwd.toFile()).start();
    String out = new String(p.getInputStream().readAllBytes());
    String err = new String(p.getErrorStream().readAllBytes());
    assertEquals(p.waitFor(), 0, "git 失败：" + String.join(" ", args) + " " + err);
    return out.trim();
  }

  private Path repo(String name, String branch, boolean commit) throws Exception {
    Path repo = Files.createDirectories(tmp.resolve(name));
    runGit(repo, "git", "init", "-q", "-b", branch);
    if (commit) {
      Files.writeString(repo.resolve("a.txt"), "x");
      runGit(repo, "git", "add", ".");
      runGit(repo, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init");
    }
    return repo;
  }

  // GW1：branchState 只读（非仓库 / 当前分支 / dev 存在性 / 主分支解析）
  @Test
  public void branchStateRead() throws Exception {
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    var st = ops.branchState(plain);
    assertFalse(st.isRepo());
    assertNull(st.branch());
    assertFalse(st.devExists());
    assertNull(st.mainBranch());

    Path mainRepo = repo("main-repo", "main", true);
    st = ops.branchState(mainRepo);
    assertTrue(st.isRepo());
    assertEquals(st.branch(), "main");
    assertFalse(st.devExists());
    assertEquals(st.mainBranch(), "main");

    runGit(mainRepo, "git", "branch", "dev");
    assertTrue(ops.branchState(mainRepo).devExists(), "refs/heads/dev 存在即已就绪");

    Path devRepo = repo("dev-repo", "dev", true);
    st = ops.branchState(devRepo);
    assertEquals(st.branch(), "dev");
    assertTrue(st.devExists(), "当前在 dev 即已就绪");
    assertNull(st.mainBranch(), "dev 仓库无 main/master → null");

    Path masterRepo = repo("master-repo", "master", true);
    assertEquals(ops.branchState(masterRepo).mainBranch(), "master", "无 main 有 master 回退 master");

    Path empty = repo("empty-repo", "main", false);
    st = ops.branchState(empty);
    assertTrue(st.isRepo());
    assertEquals(st.branch(), "main", "未出生分支名可读");
    assertFalse(st.devExists());
    assertNull(st.mainBranch(), "未出生 main 不算存在");
  }

  // GW2：switchDev（非仓库拒绝 / 创建并切换 / 已在 dev / main 出生保障与 master 回退）
  @Test
  public void switchDevFlow() throws Exception {
    Path plain = Files.createDirectories(tmp.resolve("plain2"));
    assertThrows("非 git 项目拒绝", AtbException.class, () -> ops.switchDev(plain));

    Path mainRepo = repo("sw-main", "main", true);
    var outcome = ops.switchDev(mainRepo);
    assertTrue(outcome.devCreated());
    assertTrue(outcome.switched());
    assertEquals(outcome.after().branch(), "dev");
    assertEquals(ops.branchState(mainRepo).branch(), "dev", "切换后当前分支 dev");
    assertTrue(ops.branchState(mainRepo).devExists());

    var again = ops.switchDev(mainRepo);
    assertFalse(again.devCreated());
    assertFalse(again.switched(), "已在 dev 无操作");
    assertEquals(again.after().branch(), "dev");

    // dev 已存在但当前不在 dev（回到 main）：切换不重建
    runGit(mainRepo, "git", "switch", "-q", "main");
    var back = ops.switchDev(mainRepo);
    assertFalse(back.devCreated(), "dev 已存在不重建");
    assertTrue(back.switched(), "发生切换");
    assertEquals(back.after().branch(), "dev");

    // 有提交、当前 master、无 main：master 即主分支，不补建 main
    Path masterRepo = repo("sw-master", "master", true);
    outcome = ops.switchDev(masterRepo);
    assertTrue(outcome.devCreated());
    assertEquals(ops.branchState(masterRepo).mainBranch(), "master");
    Process probe = new ProcessBuilder("git", "rev-parse", "--verify", "--quiet", "refs/heads/main")
        .directory(masterRepo.toFile()).start();
    probe.getInputStream().readAllBytes();
    probe.getErrorStream().readAllBytes();
    assertNotEquals(probe.waitFor(), 0, "master 存在时不补建 main");

    // 有提交、仅 dev 分支（无 main/master）：根提交上补建 main
    Path devOnly = repo("sw-devonly", "dev", true);
    ops.switchDev(devOnly);
    assertEquals(ops.branchState(devOnly).mainBranch(), "main", "根提交补建 main");
  }
}
