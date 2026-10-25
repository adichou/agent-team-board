package board.tests.vm;

import board.core.JsonUtil;
import board.core.LayoutMigration;
import board.core.ProjectOps;
import board.core.PublishConfig;
import board.core.TaskSettingsStore;
import board.vm.SettingsViewModel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executor;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 SV1-SV7（设置模块视图模型：六分区加载/重试/保存 + 待处理 badge + 代际守卫）。
 * 单号：REQ-20261023-003 */
public class SettingsViewModelTest {

  private Path tmp;
  private Path home;
  private Path configFile;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-svm-");
    home = Files.createDirectories(tmp.resolve("home"));
    configFile = home.resolve("build-publish.json");
  }

  private static void runGit(Path cwd, String... args) throws Exception {
    Process p = new ProcessBuilder(args).directory(cwd.toFile()).start();
    p.getErrorStream().readAllBytes();
    p.getInputStream().readAllBytes();
    assertEquals(p.waitFor(), 0, "git 失败：" + String.join(" ", args));
  }

  private static void runAll(List<Runnable> queue) {
    while (!queue.isEmpty()) {
      queue.remove(0).run();
    }
  }

  /** 带板根的已初始化项目（dev 分支 git 仓库）。 */
  private Path initializedProject(String name) throws Exception {
    Path project = Files.createDirectories(tmp.resolve(name));
    runGit(project, "git", "init", "-q", "-b", "dev");
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("runtime/status"));
    return project;
  }

  private SettingsViewModel newVm() {
    return newVm(Runnable::run, Runnable::run);
  }

  private SettingsViewModel newVm(Executor worker, Executor apply) {
    return new SettingsViewModel(new ProjectOps("git"), new LayoutMigration("git"),
        new PublishConfig(configFile, home, "git"), worker, apply);
  }

  // SV1：enter 各分区独立加载（就绪 / 未初始化错误卡 / 无项目）
  @Test
  public void enterSections() throws Exception {
    SettingsViewModel vm = newVm();
    Path project = initializedProject("proj-a");
    vm.enter(project);
    assertEquals(vm.dispatchError().get(), "", "派发设置成功 → 无错误卡");
    assertEquals(vm.homeRootValue().get(), "");
    assertEquals(vm.homeProductIdValue().get(), "proj-a", "默认产品 id = 项目目录名");
    assertFalse(vm.homeLoading().get());
    assertEquals(vm.rtValue().get(), "none");
    assertFalse(vm.rtAscConfigured().get());
    assertFalse(vm.tsAutoPlan().get());
    assertFalse(vm.tsLoading().get());
    assertTrue(vm.gitState().get().isRepo());
    assertEquals(vm.gitState().get().branch(), "dev");
    assertTrue(vm.layoutHint().get().startsWith("已是新布局"));
    assertFalse(vm.layoutLoading().get());

    // 未初始化项目：派发设置/批量任务进入错误态；布局 none 提示；Git 非 git 仓库状态
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    vm.enter(plain);
    assertTrue(vm.dispatchError().get().contains("未找到 agent-team-board"));
    assertTrue(vm.tsError().get().contains("未找到 agent-team-board"));
    assertFalse(vm.gitState().get().isRepo());
    assertEquals(vm.layoutHint().get(), "未检测到看板数据：请用「初始化项目」新建");

    // 无项目：项目相关分区错误，全局配置（官网/上架目标）仍可加载
    vm.enter(null);
    assertTrue(vm.dispatchError().get().contains("未找到 agent-team-board"));
    assertTrue(vm.tsError().get().contains("未找到 agent-team-board"));
    assertTrue(vm.gitError().get().contains("请先选择项目"));
    assertTrue(vm.layoutError().get().contains("请先选择项目"));
    assertEquals(vm.homeRootValue().get(), "", "官网配置仍加载（全局）");
    assertEquals(vm.rtValue().get(), "none");
  }

  // SV1（续）：重试清除错误（分区独立重试）
  @Test
  public void retrySections() throws Exception {
    SettingsViewModel vm = newVm();
    vm.enter(null);
    assertTrue(vm.tsError().get().contains("未找到"));
    Path project = initializedProject("proj-retry");
    vm.retrySection("task", project);
    assertEquals(vm.tsError().get(), "", "重试后清除错误");
    assertFalse(vm.tsAutoPlan().get());
    vm.retrySection("git", project);
    assertEquals(vm.gitError().get(), "");
    vm.retrySection("layout", project);
    assertEquals(vm.layoutError().get(), "");
    vm.retrySection("homepage", project);
    assertEquals(vm.homeError().get(), "");
    vm.retrySection("release", project);
    assertEquals(vm.rtError().get(), "");
    vm.retryDispatch(project);
    assertEquals(vm.dispatchError().get(), "");
  }

  // SV2：批量任务保存（成功消息 + 持久化；失败保稿；代际守卫）
  @Test
  public void saveTaskSettings() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, Runnable::run);
    Path project = initializedProject("proj-ts");
    vm.enter(project);
    runAll(queue);
    vm.tsAutoPlan().set(true);
    vm.saveTaskSettings();
    assertTrue(vm.tsBusy().get(), "worker 排队期间 busy 可见");
    runAll(queue);
    assertFalse(vm.tsBusy().get());
    assertTrue(vm.tsMessage().get().contains("已保存，仅对后续启动的任务生效"), vm.tsMessage().get());
    assertTrue(TaskSettingsStore.autoPlanOn(project.resolve("agent-team-board")));

    // 失败：runtime/tasks 做成文件 → 写入失败 → 保存失败保稿（先清理上次成功保存的目录）
    Files.delete(project.resolve("agent-team-board/runtime/tasks/settings.json"));
    Files.delete(project.resolve("agent-team-board/runtime/tasks"));
    Files.writeString(project.resolve("agent-team-board/runtime/tasks"), "占位");
    vm.saveTaskSettings();
    runAll(queue);
    assertTrue(vm.tsMessage().get().contains("保存失败"), vm.tsMessage().get());
    assertTrue(vm.tsMessage().get().contains("草稿已保留"), vm.tsMessage().get());
    assertTrue(vm.tsAutoPlan().get(), "草稿保留");
    Files.delete(project.resolve("agent-team-board/runtime/tasks"));

    // 代际守卫：旧项目的迟到保存结果不覆盖切换后的新项目状态
    Path projectB = initializedProject("proj-ts-b");
    Files.writeString(project.resolve("agent-team-board/runtime/tasks"), "占位"); // A 保存必失败
    vm.saveTaskSettings();  // T1 排队（属 A）
    vm.enter(projectB);     // 切换 → 代际+1
    queue.remove(0).run();  // T1 执行：A 写入失败 → apply 因代际不符丢弃（仅释放 busy）
    assertFalse(vm.tsMessage().get().contains("保存失败"), "迟到结果不落地");
    runAll(queue);          // T2：B 的 enter 正常收敛
    assertFalse(vm.tsBusy().get());
  }

  // SV3：官网配置保存（成功回填 / 非法路径保输入）
  @Test
  public void saveHomepage() throws Exception {
    SettingsViewModel vm = newVm();
    Path project = initializedProject("proj-hp");
    Path repo = Files.createDirectories(tmp.resolve("hp-repo"));
    runGit(repo, "git", "init", "-q", "-b", "main");
    Files.writeString(repo.resolve("a.txt"), "x");
    runGit(repo, "git", "add", ".");
    runGit(repo, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "i");
    vm.enter(project);
    vm.saveHomepage(repo.toString(), "my-app");
    assertTrue(vm.homeMessage().get().contains("已保存。旧预检已失效"), vm.homeMessage().get());
    assertEquals(vm.homeRootValue().get(), repo.toRealPath().toString(), "保存后回填规范根");
    assertEquals(vm.homeProductIdValue().get(), "my-app");

    vm.saveHomepage("relative/path", "my-app");
    assertTrue(vm.homeError().get().contains("官网仓库必须填写完整绝对路径"), vm.homeError().get());
  }

  // SV4：上架目标草稿/保存/凭据缺失提示
  @Test
  public void releaseTargetFlow() throws Exception {
    SettingsViewModel vm = newVm();
    Path project = initializedProject("proj-rt");
    vm.enter(project);
    vm.updateReleaseTarget("app-store");
    assertEquals(vm.rtMessage().get(), "有未保存的更改");
    assertEquals(vm.rtValue().get(), "app-store");
    vm.saveReleaseTarget();
    assertEquals(vm.rtValue().get(), "app-store");
    assertTrue(vm.rtMessage().get().contains("已保存。版本计划页签与发布检查按新目标即时生效"), vm.rtMessage().get());
    assertEquals(new PublishConfig(configFile, home, "git").presentation("proj-rt").releaseTarget(),
        "app-store", "持久化生效");
    assertFalse(vm.rtAscConfigured().get(), "凭据缺失提示依据");

    vm.updateReleaseTarget("none");
    vm.saveReleaseTarget();
    assertEquals(vm.rtValue().get(), "none");
  }

  // SV5：Git 切换 dev（成功刷新 / 失败可重试 / busy 防重入）
  @Test
  public void switchDevFlow() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, Runnable::run);
    Path project = Files.createDirectories(tmp.resolve("proj-git"));
    runGit(project, "git", "init", "-q", "-b", "main");
    Files.writeString(project.resolve("a.txt"), "x");
    runGit(project, "git", "add", ".");
    runGit(project, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "i");
    vm.enter(project);
    runAll(queue);
    assertEquals(vm.gitState().get().branch(), "main");
    vm.switchDev();
    assertTrue(vm.gitBusy().get());
    runAll(queue);
    assertFalse(vm.gitBusy().get());
    assertEquals(vm.gitState().get().branch(), "dev");
    assertTrue(vm.gitMessage().get().contains("已切换至 dev 分支"), vm.gitMessage().get());

    // 失败：非 git 项目 → 失败消息（可重试口径）
    Path plain = Files.createDirectories(tmp.resolve("plain-git"));
    vm.enter(plain);
    runAll(queue);
    vm.switchDev();
    runAll(queue);
    assertTrue(vm.gitMessage().get().contains("失败："), vm.gitMessage().get());
    assertTrue(vm.gitMessage().get().contains("可重试；不会丢弃工作区修改"), vm.gitMessage().get());

    // busy 防重入
    vm.switchDev();
    assertTrue(vm.gitBusy().get());
    vm.switchDev(); // busy 中忽略
    assertEquals(queue.size(), 1, "busy 期间不重复下发");
    runAll(queue);
    assertFalse(vm.gitBusy().get());
  }

  // SV6：数据布局迁移（legacy 成功 / 冲突真实冲突文案 / 失败可重试 / busy 防重入）
  @Test
  public void migrateLayoutFlow() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, Runnable::run);
    Path project = Files.createDirectories(tmp.resolve("proj-mig/docs/agent-team-board"));
    Path legacy = project.resolve("docs/agent-team-board");
    Path req = Files.createDirectories(legacy.resolve("requirements/REQ-1"));
    JsonUtil.writeAtomic(req.resolve("status.json"), Map.of("id", "REQ-1", "status", "done", "title", "t"));
    Files.writeString(req.resolve("README.md"), "# t");
    vm.enter(project);
    runAll(queue);
    assertTrue(vm.layoutLegacy().get());
    vm.migrateLayout();
    assertTrue(vm.layoutBusy().get());
    runAll(queue);
    assertFalse(vm.layoutBusy().get());
    assertTrue(vm.layoutHint().get().startsWith("已是新布局"), vm.layoutHint().get());
    assertTrue(vm.layoutMessage().get().contains("已迁移到新布局"), vm.layoutMessage().get());

    // 已是新布局再迁移：无需迁移
    vm.migrateLayout();
    runAll(queue);
    assertTrue(vm.layoutMessage().get().contains("无需迁移"), vm.layoutMessage().get());

    // 冲突：同名异内容 → 真实冲突文案
    Path project2 = Files.createDirectories(tmp.resolve("proj-mig2/docs/agent-team-board"));
    Path legacy2 = project2.resolve("docs/agent-team-board");
    Path req2 = Files.createDirectories(legacy2.resolve("requirements/REQ-2"));
    JsonUtil.writeAtomic(req2.resolve("status.json"), Map.of("id", "REQ-2", "status", "done", "title", "t"));
    Files.writeString(req2.resolve("README.md"), "# old");
    Path data2 = Files.createDirectories(project2.resolve("agent-team-board/data/requirements/REQ-2"));
    Files.writeString(data2.resolve("README.md"), "# different");
    vm.enter(project2);
    runAll(queue);
    vm.migrateLayout();
    runAll(queue);
    assertTrue(vm.layoutMessage().get().contains("迁移冲突"), vm.layoutMessage().get());
    assertTrue(vm.layoutMessage().get().contains("真实冲突：需人工核对处理"), vm.layoutMessage().get());

    // 普通失败（非冲突）：data 做成文件 → 创建目录失败 → 可重试口径
    Path project3 = Files.createDirectories(tmp.resolve("proj-mig3/docs/agent-team-board"));
    Files.writeString(Files.createDirectories(project3.resolve("docs/agent-team-board")).resolve("x.txt"), "x");
    Path board3 = Files.createDirectories(project3.resolve("agent-team-board"));
    Files.writeString(board3.resolve("data"), "占位");
    vm.enter(project3);
    runAll(queue);
    vm.migrateLayout();
    runAll(queue);
    assertTrue(vm.layoutMessage().get().contains("失败："), vm.layoutMessage().get());
    assertTrue(vm.layoutMessage().get().contains("可重试；迁移幂等"), vm.layoutMessage().get());

    // busy 防重入
    vm.migrateLayout();
    assertTrue(vm.layoutBusy().get());
    vm.migrateLayout(); // busy 中忽略
    assertEquals(queue.size(), 1, "busy 期间不重复下发");
    runAll(queue);
    assertFalse(vm.layoutBusy().get());
  }

  // SV7：待处理 badge 计数（open 计数 / 缺失损坏为 0 / 无板根为 0）
  @Test
  public void pendingBadgeCount() throws Exception {
    SettingsViewModel vm = newVm();
    Path project = initializedProject("proj-badge");
    vm.refreshPending(project);
    assertEquals(vm.pendingCount().get(), 0);
    Path pending = project.resolve("agent-team-board/runtime/dispatch/pending.json");
    JsonUtil.writeAtomic(pending, Map.of("version", 1, "items", Map.of(
        "a", Map.of("requestId", "a", "itemId", "REQ-1", "kind", "model-missing", "summary", "s",
            "status", "open", "updatedAt", "2026-10-24T01:00:00Z"),
        "b", Map.of("requestId", "b", "itemId", "REQ-2", "kind", "model-denied", "summary", "s",
            "status", "open", "updatedAt", "2026-10-24T02:00:00Z"))));
    vm.refreshPending(project);
    assertEquals(vm.pendingCount().get(), 2);
    Files.writeString(pending, "{corrupt");
    vm.refreshPending(project);
    assertEquals(vm.pendingCount().get(), 0);
    vm.refreshPending(null);
    assertEquals(vm.pendingCount().get(), 0, "无板根容错为 0");
  }

  // SV 补充：官网/上架分区读取失败（配置损坏 → 读取失败态）与修复重试清除
  @Test
  public void sectionLoadErrors() throws Exception {
    SettingsViewModel vm = newVm();
    Path project = initializedProject("proj-corrupt");
    Files.writeString(configFile, "{corrupt");
    vm.enter(project);
    assertTrue(vm.homeError().get().contains("官网配置读取失败"), vm.homeError().get());
    assertFalse(vm.homeLoading().get());
    assertTrue(vm.rtError().get().contains("官网配置读取失败"), vm.rtError().get());
    Files.delete(configFile);
    vm.retrySection("homepage", project);
    assertEquals(vm.homeError().get(), "", "修复后重试清除");
    vm.retrySection("release", project);
    assertEquals(vm.rtError().get(), "");
  }

  // SV 补充：无项目上下文保存（任务设置/上架目标如实失败并保留草稿）
  @Test
  public void saveWithoutProject() throws Exception {
    SettingsViewModel vm = newVm();
    vm.enter(null);
    vm.tsAutoPlan().set(true);
    vm.saveTaskSettings();
    assertTrue(vm.tsMessage().get().contains("保存失败"), vm.tsMessage().get());
    assertTrue(vm.tsMessage().get().contains("未找到 agent-team-board"), vm.tsMessage().get());
    assertTrue(vm.tsAutoPlan().get(), "草稿保留");
    vm.updateReleaseTarget("app-store");
    vm.saveReleaseTarget();
    assertTrue(vm.rtMessage().get().contains("保存失败"), vm.rtMessage().get());
    assertTrue(vm.rtMessage().get().contains("缺少项目上下文"), vm.rtMessage().get());
    assertEquals(vm.rtValue().get(), "app-store", "草稿保留");
  }

  // SV 补充：代际守卫全分区（排队后切换项目，迟到的加载/保存/切换/迁移结果一律丢弃；busy 迟到仍释放）
  @Test
  public void staleGuardsDropLateResults() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, Runnable::run);
    Path a = initializedProject("proj-stale-a");
    Path b = initializedProject("proj-stale-b");

    // 已初始化项目间切换：六分区迟到的加载结果不落地
    vm.enter(a);
    vm.enter(b);
    runAll(queue);
    assertEquals(vm.homeProductIdValue().get(), "proj-stale-b", "迟到加载不落地");
    assertEquals(vm.tsError().get(), "");
    assertEquals(vm.gitState().get().branch(), "dev");
    assertTrue(vm.layoutHint().get().startsWith("已是新布局"));

    // 无项目 → 有项目：null-root 错误卡的迟到 apply 丢弃
    vm.enter(null);
    vm.enter(a);
    runAll(queue);
    assertEquals(vm.tsError().get(), "", "迟到错误卡不落地");
    assertEquals(vm.gitError().get(), "");
    assertEquals(vm.layoutError().get(), "");

    // 保存类动作：迟到结果不落地
    Path repo = Files.createDirectories(tmp.resolve("stale-repo"));
    runGit(repo, "git", "init", "-q", "-b", "main");
    Files.writeString(repo.resolve("a.txt"), "x");
    runGit(repo, "git", "add", ".");
    runGit(repo, "git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "i");
    vm.saveHomepage(repo.toString(), "app");
    vm.enter(b);
    runAll(queue);
    assertEquals(vm.homeMessage().get(), "", "迟到保存消息不落地");

    vm.updateReleaseTarget("app-store");
    vm.saveReleaseTarget();
    vm.enter(a);
    runAll(queue);
    assertEquals(vm.rtMessage().get(), "", "迟到的上架保存不落地");

    vm.switchDev();
    vm.enter(b);
    runAll(queue);
    assertFalse(vm.gitBusy().get(), "迟到也释放 busy");
    assertEquals(vm.gitMessage().get(), "", "迟到的切换结果不落地");

    vm.migrateLayout();
    vm.enter(a);
    runAll(queue);
    assertFalse(vm.layoutBusy().get());
    assertEquals(vm.layoutMessage().get(), "", "迟到的迁移结果不落地");
  }

  // SV 补充：未知分区重试为 no-op（不下发加载）
  @Test
  public void retryUnknownSectionIsNoOp() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, Runnable::run);
    Path project = initializedProject("proj-retry-unknown");
    vm.retrySection("bogus", project);
    assertEquals(queue.size(), 0, "未知分区不下发");
  }

  // SV 补充：null-root 错误卡 apply 的迟到丢弃（apply 也入队延迟执行）
  @Test
  public void staleGuardsDropLateNullErrors() throws Exception {
    List<Runnable> queue = new ArrayList<>();
    SettingsViewModel vm = newVm(queue::add, queue::add);
    Path a = initializedProject("proj-stale-null");
    vm.enter(null); // null-root 分区：错误卡 apply 直接入队（未执行）
    vm.enter(a);    // 代际 +1
    runAll(queue);  // null 的 apply 迟到丢弃；a 的分区正常落地
    assertEquals(vm.tsError().get(), "", "迟到错误卡不落地");
    assertEquals(vm.gitError().get(), "");
    assertEquals(vm.layoutError().get(), "");
    assertFalse(vm.tsLoading().get());
  }
}
