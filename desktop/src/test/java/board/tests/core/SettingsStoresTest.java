package board.tests.core;

import board.core.AtbException;
import board.core.DispatchSettings;
import board.core.JsonUtil;
import board.core.PublishConfig;
import board.core.TaskSettingsStore;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertThrows;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 TS1-TS2 / DS1-DS2 / PC1-PC4（设置域存储：批量任务设置 / 派发设置与待处理 / 官网配置与上架目标）。
 * 单号：REQ-20261023-003 */
public class SettingsStoresTest {

  private Path tmp;
  private Path home;
  private Path configFile;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-settings-");
    home = Files.createDirectories(tmp.resolve("home"));
    configFile = home.resolve("build-publish.json");
  }

  private Path newBoard(String name) throws Exception {
    Path board = Files.createDirectories(tmp.resolve(name).resolve("agent-team-board"));
    Files.createDirectories(board.resolve("runtime"));
    return board;
  }

  private static void runGit(Path cwd, String... args) throws Exception {
    Process p = new ProcessBuilder(args).directory(cwd.toFile()).start();
    p.getErrorStream().readAllBytes();
    p.getInputStream().readAllBytes();
    assertEquals(p.waitFor(), 0, "git 失败：" + String.join(" ", args));
  }

  private Path gitRepoWithMain(String name, String branch) throws Exception {
    Path repo = Files.createDirectories(tmp.resolve(name));
    runGit(repo, "git", "init", "-q", "-b", branch);
    Files.writeString(repo.resolve("a.txt"), "x");
    runGit(repo, "git", "add", ".");
    runGit(repo, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init");
    return repo;
  }

  // ---------- TS1：批量任务设置读取（宽松读，仅严格 true 视为开启） ----------

  @Test
  public void taskSettingsLoadLoose() throws Exception {
    Path board = newBoard("ts-a");
    assertFalse(TaskSettingsStore.autoPlanOn(board), "缺失 → 默认关闭");
    TaskSettingsStore.saveAutoPlan(board, true);
    assertTrue(TaskSettingsStore.autoPlanOn(board));
    TaskSettingsStore.saveAutoPlan(board, false);
    assertFalse(TaskSettingsStore.autoPlanOn(board));

    Path loose = newBoard("ts-b");
    JsonUtil.writeAtomic(loose.resolve("runtime/tasks/settings.json"),
        Map.of("refine", Map.of("autoPlanAfterDone", true)));
    assertTrue(TaskSettingsStore.autoPlanOn(loose), "严格 true 视为开启");
    JsonUtil.writeAtomic(loose.resolve("runtime/tasks/settings.json"),
        Map.of("refine", Map.of("autoPlanAfterDone", "true")));
    assertFalse(TaskSettingsStore.autoPlanOn(loose), "字符串 true 不算开启");
    JsonUtil.writeAtomic(loose.resolve("runtime/tasks/settings.json"),
        Map.of("refine", Map.of("autoPlanAfterDone", 1)));
    assertFalse(TaskSettingsStore.autoPlanOn(loose), "数字 1 不算开启");
    Files.writeString(loose.resolve("runtime/tasks/settings.json"), "{corrupt");
    assertFalse(TaskSettingsStore.autoPlanOn(loose), "损坏 → 默认关闭");
    // refine 非对象（历史脏数据）：保存重建该分区
    JsonUtil.writeAtomic(loose.resolve("runtime/tasks/settings.json"), Map.of("refine", "脏数据"));
    assertFalse(TaskSettingsStore.autoPlanOn(loose));
    TaskSettingsStore.saveAutoPlan(loose, true);
    assertTrue(TaskSettingsStore.autoPlanOn(loose));
  }

  // ---------- TS2：批量任务设置保存（其他分区原样保留） ----------

  @Test
  public void taskSettingsSavePreservesSections() throws Exception {
    Path board = newBoard("ts-save");
    JsonUtil.writeAtomic(board.resolve("runtime/tasks/settings.json"), Map.of(
        "version", 1,
        "agents", Map.of("refine", java.util.List.of("zcode"), "develop", java.util.List.of("codex")),
        "models", Map.of("refine", Map.of("zcode", Map.of("source", "manual", "model", "g-1"))),
        "refine", Map.of("autoPlanAfterDone", false),
        "quality", Map.of("enforceChangedBranch100", true)));
    TaskSettingsStore.saveAutoPlan(board, true);
    assertTrue(TaskSettingsStore.autoPlanOn(board));
    var node = JsonUtil.readTree(board.resolve("runtime/tasks/settings.json"));
    assertEquals(node.path("agents").path("refine").get(0).asText(), "zcode", "agents 分区保留");
    assertEquals(node.path("models").path("refine").path("zcode").path("model").asText(), "g-1", "models 分区保留");
    assertTrue(node.path("quality").path("enforceChangedBranch100").asBoolean(), "quality 分区保留");
    assertEquals(node.path("version").asInt(), 1);
    TaskSettingsStore.saveAutoPlan(board, true); // 幂等
    assertTrue(TaskSettingsStore.autoPlanOn(board));
  }

  // ---------- DS1：派发设置读取（容错 / 未初始化报错） ----------

  @Test
  public void dispatchSettingsLoad() throws Exception {
    assertThrows("未初始化（无板根）→ 错误卡", AtbException.class, () -> DispatchSettings.load(null));
    Path board = newBoard("ds-a");
    assertNull(DispatchSettings.load(board), "缺失 → null（成功态，默认生效）");
    JsonUtil.writeAtomic(board.resolve("runtime/dispatch/settings.json"),
        Map.of("codex", Map.of("enabled", false)));
    assertNotNull(DispatchSettings.load(board));
    Files.writeString(board.resolve("runtime/dispatch/settings.json"), "{corrupt");
    assertNull(DispatchSettings.load(board), "损坏 → 静默默认（浏览器 readJson 容错同口径）");
    assertTrue(DispatchSettings.pendingOpen(null).isEmpty(), "待处理：无板根容错为空");
  }

  // ---------- DS2：模型待处理计数 ----------

  @Test
  public void dispatchPendingCount() throws Exception {
    Path board = newBoard("ds-pending");
    assertTrue(DispatchSettings.pendingOpen(board).isEmpty(), "缺失 → 空");
    Path pending = board.resolve("runtime/dispatch/pending.json");
    JsonUtil.writeAtomic(pending, Map.of("version", 1, "items", Map.of(
        "a", Map.of("requestId", "a", "itemId", "REQ-1", "kind", "model-missing",
            "summary", "s", "status", "open", "updatedAt", "2026-10-24T01:00:00Z"),
        "b", Map.of("requestId", "b", "itemId", "REQ-2", "kind", "config-unresolved",
            "summary", "s", "status", "resolved", "updatedAt", "2026-10-24T02:00:00Z"),
        "c", Map.of("requestId", "c", "itemId", "REQ-3", "kind", "model-denied",
            "summary", "s", "status", "open", "updatedAt", "2026-10-24T03:00:00Z"))));
    var open = DispatchSettings.pendingOpen(board);
    assertEquals(open.size(), 2, "仅 open 计数");
    assertEquals(open.get(0).requestId(), "c", "按 updatedAt 倒序（最新在前）");
    JsonUtil.writeAtomic(pending, Map.of("version", 1));
    assertTrue(DispatchSettings.pendingOpen(board).isEmpty(), "无 items → 空");
    Files.writeString(pending, "{corrupt");
    assertTrue(DispatchSettings.pendingOpen(board).isEmpty(), "损坏 → 空（计数 0）");
  }

  // ---------- PC1：发布配置读取 ----------

  @Test
  public void publishConfigRead() throws Exception {
    PublishConfig config = new PublishConfig(configFile, home, "git");
    var view = config.presentation("proj");
    assertEquals(view.rootDirectory(), "", "缺失 → 默认空根");
    assertEquals(view.releaseTarget(), "none", "默认不涉及");
    assertFalse(config.ascConfigured());
    assertEquals(view.productId(), "proj", "默认产品 id = 项目目录名");

    JsonUtil.writeAtomic(configFile, Map.of("homepageRepoRoot", "/tmp/x", "revision", 3,
        "productIds", Map.of("proj", "my-app"), "releaseTargets", Map.of("proj", "app-store")));
    view = config.presentation("proj");
    assertEquals(view.rootDirectory(), "/tmp/x");
    assertEquals(view.productId(), "my-app");
    assertEquals(view.releaseTarget(), "app-store");
    assertEquals(config.presentation("other").releaseTarget(), "none", "其他项目默认");
    JsonUtil.writeAtomic(configFile, Map.of("releaseTargets", Map.of("proj", "bogus")));
    assertEquals(config.presentation("proj").releaseTarget(), "none", "持久化非法值回默认 none");
    Files.writeString(configFile, "{corrupt");
    assertThrows("损坏 → 官网配置读取失败", AtbException.class, config::read);
    Files.writeString(configFile, "[]");
    assertThrows("根不是对象 → 官网配置读取失败", AtbException.class, config::read);
  }

  // ---------- PC2：官网仓库校验与保存 ----------

  @Test
  public void publishConfigValidateRepo() throws Exception {
    PublishConfig config = new PublishConfig(configFile, home, "git");
    assertThrows("null → 空路径拒绝", AtbException.class, () -> config.saveHomepageRoot(null));
    assertThrows("空白 → 空路径拒绝", AtbException.class, () -> config.saveHomepageRoot("  "));
    assertThrows("相对路径拒绝", AtbException.class, () -> config.saveHomepageRoot("relative/path"));
    assertThrows("不存在拒绝", AtbException.class, () -> config.saveHomepageRoot(tmp.resolve("missing").toString()));
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    assertThrows("非 git 仓库拒绝", AtbException.class, () -> config.saveHomepageRoot(plain.toString()));
    Path repo = gitRepoWithMain("hp-repo", "main");
    Path sub = Files.createDirectories(repo.resolve("sub"));
    assertThrows("子目录（非仓库根）拒绝", AtbException.class, () -> config.saveHomepageRoot(sub.toString()));
    Path master = gitRepoWithMain("hp-master", "master");
    assertThrows("无 main 分支拒绝", AtbException.class, () -> config.saveHomepageRoot(master.toString()));

    config.saveHomepageRoot(repo.toString());
    assertEquals(config.read().path("revision").asInt(), 1, "根变更 revision+1");
    assertEquals(config.read().path("homepageRepoRoot").asText(), repo.toRealPath().toString());
    config.saveHomepageRoot(repo.toRealPath().toString());
    assertEquals(config.read().path("revision").asInt(), 1, "同根保存 revision 不变");
  }

  // ---------- PC3：官网产品 id 映射 ----------

  @Test
  public void publishConfigProductId() throws Exception {
    PublishConfig config = new PublishConfig(configFile, home, "git");
    config.saveProductId("proj", "  ");
    assertFalse(config.read().has("productIds"), "空串不落映射");
    config.saveProductId("proj", "proj");
    assertFalse(config.read().has("productIds"), "等于项目名不落映射");
    assertThrows(AtbException.class, () -> config.saveProductId("proj", "bad id!"));
    assertThrows("缺项目上下文", AtbException.class, () -> config.saveProductId(null, "my-app"));
    config.saveProductId("proj", "My.App-1");
    assertEquals(config.presentation("proj").productId(), "My.App-1");
    config.saveProductId("proj", "");
    assertEquals(config.presentation("proj").productId(), "proj", "清空回默认");
  }

  // ---------- PC4：上架目标与 ASC 凭据存在性 ----------

  @Test
  public void publishConfigReleaseTargetAndAsc() throws Exception {
    PublishConfig config = new PublishConfig(configFile, home, "git");
    assertThrows("非法值整体拒绝", AtbException.class, () -> config.saveReleaseTarget("proj", "bogus"));
    assertThrows("缺项目上下文", AtbException.class, () -> config.saveReleaseTarget(null, "app-store"));
    config.saveReleaseTarget("proj", "app-store");
    assertEquals(config.presentation("proj").releaseTarget(), "app-store");
    config.saveReleaseTarget("proj", "none");
    assertEquals(config.presentation("proj").releaseTarget(), "none", "none 清映射回默认");
    assertFalse(config.ascConfigured());
    Path ascDir = Files.createDirectories(home.resolve(".appstoreconnect"));
    Files.writeString(ascDir.resolve("config.json"), "{}");
    assertTrue(config.ascConfigured(), "仅检测存在性，不读内容");
  }

  // ---------- PC 补充：空白/null 入参与脏分区重建 ----------

  @Test
  public void publishConfigRobustInputs() throws Exception {
    PublishConfig config = new PublishConfig(configFile, home, "git");
    assertThrows("空白项目名拒绝", AtbException.class, () -> config.saveProductId("  ", "my-app"));
    config.saveProductId("proj", "my-app");
    config.saveProductId("proj", null);
    assertFalse(config.read().has("productIds"), "null 产品 id 等同清空");

    JsonUtil.writeAtomic(configFile, Map.of("productIds", "脏数据"));
    config.saveProductId("proj", "my-app");
    assertEquals(config.presentation("proj").productId(), "my-app", "非对象分区重建");
  }

  // ---------- PC 补充：git 容错（超时 / 失败取 stdout） ----------

  @Test
  public void publishConfigGitFaults() throws Exception {
    Path bin = Files.createDirectories(tmp.resolve("bin"));
    Path scriptTimeout = bin.resolve("timeout-git");
    Files.writeString(scriptTimeout, "#!/bin/sh\nsleep 30\n");
    Path scriptFailStdout = bin.resolve("fail-stdout-git");
    Files.writeString(scriptFailStdout, "#!/bin/sh\necho validate-boom\nexit 1\n");
    for (Path script : java.util.List.of(scriptTimeout, scriptFailStdout)) {
      Files.setPosixFilePermissions(script, java.util.Set.of(
          java.nio.file.attribute.PosixFilePermission.OWNER_READ,
          java.nio.file.attribute.PosixFilePermission.OWNER_EXECUTE));
    }
    Path dir = Files.createDirectories(tmp.resolve("accessible"));
    board.core.GitTrail.GIT_TIMEOUT_SECONDS = 1;
    try {
      AtbException timeout = expectAtb(
          () -> new PublishConfig(configFile, home, scriptTimeout.toString()).saveHomepageRoot(dir.toString()));
      assertTrue(timeout.getMessage().contains("超时"), timeout.getMessage());
    } finally {
      board.core.GitTrail.GIT_TIMEOUT_SECONDS = 15;
    }
    AtbException stdout = expectAtb(
        () -> new PublishConfig(configFile, home, scriptFailStdout.toString()).saveHomepageRoot(dir.toString()));
    assertTrue(stdout.getMessage().contains("validate-boom"), stdout.getMessage());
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
}
