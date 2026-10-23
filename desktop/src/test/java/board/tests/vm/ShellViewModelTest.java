package board.tests.vm;

import board.core.BoardService;
import board.core.DesktopPrefs;
import board.core.GlobalTasks;
import board.core.I18n;
import board.core.ItemRepo;
import board.core.ProjectOps;
import board.core.ProjectRegistry;
import board.vm.BoardViewModel;
import board.vm.ShellViewModel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executor;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 S1-S8（公共入口视图模型：选择器四态 / 切换 / 面板 / 移出 / 检测 / 全局 / 语言 / 排序记忆）。单号：REQ-20261023-003 */
public class ShellViewModelTest {

  private Path tmp;
  private Path projA;
  private Path projB;
  private Path regFile;
  private final Clock fixed = Clock.fixed(Instant.parse("2026-10-24T08:00:00Z"), ZoneOffset.UTC);
  private DesktopPrefs prefs;
  private I18n i18n;
  private ProjectRegistry registry;


  /** macOS 临时目录 realpath 口径（注册表 canonical 与 toAbsolutePath 在 /var symlink 上不同）。 */
  private static String rp(Path p) {
    try {
      return p.toRealPath().toString();
    } catch (java.io.IOException e) {
      return p.toAbsolutePath().normalize().toString();
    }
  }

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-shell-");
    projA = newProject("projA");
    projB = newProject("projB");
    regFile = tmp.resolve("reg.json");
    registry = new ProjectRegistry(regFile);
    prefs = new DesktopPrefs(tmp.resolve("prefs.json"));
    i18n = new I18n(Map.of("全局任务", "Global tasks"), prefs, "", "zh");
  }

  private Path newProject(String name) throws Exception {
    Path project = Files.createDirectories(tmp.resolve(name));
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    return project;
  }

  private ShellViewModel newShell() {
    return newShell(Runnable::run, Runnable::run, registry);
  }

  private ShellViewModel newShell(Executor worker, Executor apply, ProjectRegistry reg) {
    BoardViewModel board = new BoardViewModel(
        new BoardViewModel.ServiceBundle(new BoardService(), new ItemRepo(fixed,
            new board.core.HoldStore(fixed)), new board.core.HoldStore(fixed), new board.core.GitTrail(),
            new board.core.Discussions(fixed), reg),
        worker, apply);
    return new ShellViewModel(reg, new ProjectOps("atb-no-git-binary"), new GlobalTasks(), i18n, prefs,
        board, worker, apply);
  }

  private static final class ThrowingRegistry extends ProjectRegistry {
    ThrowingRegistry(Path file) {
      super(file);
    }

    @Override
    public RegistryData load() {
      throw new IllegalStateException("注入的注册表读取失败");
    }
  }

  // S1：注册表四态 + 选择器模型（当前项目不在列表时前置）
  @Test
  public void registryStates() {
    ShellViewModel shell = newShell();
    shell.refreshRegistry();
    assertEquals(shell.projectsState().get(), "empty"); // 空表
    assertEquals(shell.selectorItems(), List.of());

    registry.register(projA, false);
    registry.register(projB, false);
    shell.refreshRegistry();
    assertEquals(shell.projectsState().get(), "ok");
    assertEquals(shell.projects(), List.of(rp(projA),
        rp(projB)));
    assertEquals(shell.selectedProject().get(), rp(projA)); // 空选择回首个
    assertEquals(shell.selectorItems().size(), 2);

    // 当前项目不在列表：前置保留展示
    shell.selectedProject().set(tmp.resolve("outside").toString());
    assertEquals(shell.selectorItems().get(0), tmp.resolve("outside").toString());

    // 读取失败 → error 态
    ShellViewModel failing = newShell(Runnable::run, Runnable::run, new ThrowingRegistry(regFile));
    failing.refreshRegistry();
    assertEquals(failing.projectsState().get(), "error");
  }

  // S1 附加：loading 态可见 + 代际守卫（迟到刷新不覆盖新状态；延迟执行器）
  @Test
  public void loadingStateObservable() {
    List<Runnable> deferred = new ArrayList<>();
    ShellViewModel shell = newShell(deferred::add, Runnable::run, registry);
    shell.refreshRegistry();
    assertEquals(shell.projectsState().get(), "loading");
    assertEquals(shell.bannerPhase().get(), "loading");
    assertFalse(shell.submitAllowed().get());
    shell.refreshRegistry(); // 代际 +1：第一次结果将过期
    deferred.forEach(Runnable::run);
    assertEquals(shell.projectsState().get(), "empty"); // 以最新一次为准
    assertEquals(shell.scanSummaryText(), "尚未检测目录存在性。"); // idle 态摘要
    assertEquals(shell.scanStateOf("any"), "待检测");

    // scanning 态摘要与批量移出门（检测未完成不产生候选）
    shell.scanPanel(false);
    assertEquals(shell.scanPhase().get(), "scanning");
    assertEquals(shell.scanSummaryText(), "检测中…");
    assertEquals(shell.scanStateOf("any"), "检测中");
    shell.requestBatchRemove();
    assertTrue(shell.batchConfirmPaths().isEmpty());
    deferred.forEach(Runnable::run);
    assertEquals(shell.scanPhase().get(), "done");
  }

  // S2：切换项目（同项目跳过 / 隔离重置 + flash + 记忆）
  @Test
  public void switchProjectBehavior() {
    registry.register(projA, false);
    registry.register(projB, false);
    ShellViewModel shell = newShell();
    shell.boot(tmp);
    String a = rp(projA);
    String b = rp(projB);
    assertEquals(shell.selectedProject().get(), a);

    shell.switchProject(a); // 同项目跳过：不产生 flash、不重开
    shell.switchProject(null); // 空目标跳过
    shell.switchProject(""); // 空串跳过
    assertEquals(shell.bannerFlash().get(), "");

    shell.switchProject(b);
    assertEquals(shell.selectedProject().get(), b);
    assertEquals(rp(shell.boardProjectRoot()), b);
    assertTrue(shell.bannerFlash().get().contains("目标已切换"));
    assertEquals(prefs.load().project(), b);
  }

  // S3：初始化两步走 / 导入一键 / 校验与失败保留输入
  @Test
  public void panelInitAndImport() throws Exception {
    registry.register(projA, false);
    ShellViewModel shell = newShell();
    shell.boot(tmp);
    shell.openPanel();
    assertTrue(shell.panelVisible().get());

    // 空路径 / 相对路径提交前门
    shell.submitPanel();
    assertTrue(shell.panelNoticeError().get());
    assertTrue(shell.panelNotice().get().contains("绝对路径"));
    shell.panelPath().set("relative/path");
    shell.submitPanel();
    assertTrue(shell.panelNotice().get().contains("绝对路径"));

    // 同模式切换 no-op；空预览下路径变化 no-op
    shell.setPanelMode("init");
    shell.panelPathChanged();

    // init 两步：解析 → 确认
    Path fresh = tmp.resolve("fresh-panel");
    Files.createDirectories(fresh);
    shell.setPanelMode("init");
    shell.panelPath().set(fresh.toString());
    shell.submitPanel();
    assertTrue(shell.panelPreview().get().contains(rp(fresh)));
    assertFalse(shell.panelBusy().get());
    shell.submitPanel(); // 第二步执行初始化
    assertTrue(shell.panelNotice().get().contains("初始化完成"));
    assertEquals(shell.selectedProject().get(), rp(fresh));
    assertTrue(registry.load().projects().contains(rp(fresh)));

    // 已初始化目录再 init → 报错保留输入
    shell.panelPath().set(projB.toString());
    shell.panelPathChanged();
    assertEquals(shell.panelPreview().get(), "");
    shell.submitPanel();
    assertTrue(shell.panelPreview().get().contains("已初始化"));
    shell.submitPanel();
    assertTrue(shell.panelNoticeError().get());
    assertTrue(shell.panelNotice().get().contains("已初始化"));
    assertEquals(shell.panelPath().get(), projB.toString()); // 输入保留

    // 模式切换重置确认步
    shell.setPanelMode("import");
    assertEquals(shell.panelPreview().get(), "");

    // 导入：已初始化目录一键成功
    shell.panelPath().set(projB.toString());
    shell.submitPanel();
    assertTrue(shell.panelNotice().get().contains("已导入"));
    assertEquals(shell.selectedProject().get(), rp(projB));

    // 导入未初始化目录 → 报错
    Path plain = Files.createDirectories(tmp.resolve("plain-panel"));
    shell.panelPath().set(plain.toString());
    shell.submitPanel();
    assertTrue(shell.panelNoticeError().get());
    assertTrue(shell.panelNotice().get().contains("未初始化"));
    assertEquals(shell.panelPath().get(), plain.toString());
  }

  // S4：移出确认 / 移出当前项目自动切首项 / 无剩余空态 / 取消不变更
  @Test
  public void removeSettlement() {
    String a = rp(projA);
    String b = rp(projB);
    registry.register(projA, false);
    registry.register(projB, false);
    ShellViewModel shell = newShell();
    shell.refreshRegistry();
    shell.switchProject(a);

    // 移出非当前项目
    shell.requestRemove(b);
    assertEquals(shell.removeConfirmPath().get(), b);
    shell.cancelRemove();
    assertEquals(shell.removeConfirmPath().get(), "");
    assertTrue(registry.load().projects().contains(b)); // 取消不变更
    shell.requestRemove(b);
    shell.confirmRemove();
    assertEquals(shell.removeConfirmPath().get(), "");
    assertTrue(!registry.load().projects().contains(b));
    assertEquals(shell.selectedProject().get(), a); // 当前不动

    // 移出当前项目 → 自动切剩余首项（仅剩 A 自己时不适用，先补一个）
    Path projC = null;
    try {
      projC = newProject("projC");
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
    registry.register(projC, false);
    shell.requestRemove(a);
    shell.confirmRemove();
    assertEquals(shell.selectedProject().get(), rp(projC));

    // 移出最后一项 → 无项目空态：目标条禁提交 + 看板清空
    shell.requestRemove(rp(projC));
    shell.confirmRemove();
    assertNull(shell.boardProjectRoot());
    assertEquals(shell.bannerPhase().get(), "error");
    assertFalse(shell.submitAllowed().get());
    assertEquals(prefs.load().project(), "");

    // 空确认路径早退（取消后再确认不产生变更）
    shell.confirmRemove();
    shell.confirmBatchRemove();
    assertTrue(registry.load().projects().isEmpty());

    // 确认时目标已不在注册表 → 移出失败如实提示
    shell.requestRemove(tmp.resolve("ghost").toString());
    shell.confirmRemove();
    assertTrue(shell.panelNoticeError().get());
    assertTrue(shell.panelNotice().get().contains("移出失败"));

    // 重启：候选 cwd 在 removed 闸门内 → 默认项目为 null（不再回播）
    registry.register(tmp, false);
    registry.unregister(tmp);
    ShellViewModel rebooted = newShell();
    rebooted.boot(tmp);
    assertEquals(rebooted.selectedProject().get(), "");
    assertEquals(rebooted.boardProjectRoot(), null);
  }

  // S5：目录检测（自动/摘要/状态文案/失败不沿用旧结果）与批量移出确认
  @Test
  public void scanAndBatchRemove() throws Exception {
    Path gone = Files.createDirectories(tmp.resolve("gone-dir"));
    registry.register(projA, false);
    registry.register(gone, false);
    ShellViewModel shell = newShell();
    shell.boot(tmp);

    shell.scanPanel(false);
    assertEquals(shell.scanPhase().get(), "done");
    assertTrue(shell.scanSummaryText().contains("共 2 项"));
    assertTrue(shell.scanSummaryText().contains("不存在 0 项")); // gone 尚未删除
    assertTrue(shell.scanSummaryText().contains("未发现不存在的目录"));
    assertEquals(shell.scanStateOf(rp(gone)), "存在");
    assertEquals(shell.scanStateOf(rp(projA)), "存在");
    assertEquals(shell.scanStateOf(tmp.resolve("never").toString()), "待检测");

    // 无缺失项：批量移出无候选；空候选确认早退
    shell.requestBatchRemove();
    assertTrue(shell.batchConfirmPaths().isEmpty());
    shell.confirmBatchRemove();
    assertTrue(registry.load().projects().contains(rp(gone)));

    // 有缺失项：确认 → 逐项重核实执行；取消 → 不变更
    String goneCanonical = rp(gone);
    Files.walk(gone).sorted(java.util.Comparator.reverseOrder()).forEach(x -> {
      try {
        Files.delete(x);
      } catch (Exception e) {
        throw new IllegalStateException(e);
      }
    });
    shell.scanPanel(true); // 静默复扫
    assertEquals(shell.scanPhase().get(), "done");
    assertEquals(shell.scanStateOf(goneCanonical), "不存在");
    assertTrue(shell.scanSummaryText().contains("不存在 1 项"));
    assertFalse(shell.scanSummaryText().contains("未发现"));
    shell.requestBatchRemove();
    assertEquals(shell.batchConfirmPaths(), List.of(goneCanonical));
    // 确认前目录恢复存在 → 逐项重核实跳过并说明（两项覆盖分隔拼接）
    Path recovered2 = null;
    try {
      recovered2 = Files.createDirectories(tmp.resolve("recovered2"));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
    registry.register(recovered2, false);
    shell.scanPanel(true);
    shell.requestBatchRemove();
    assertEquals(shell.batchConfirmPaths().size(), 1); // recovered2 存在 → 非候选
    // 将 recovered2 目录移除后重扫，使两项均成为候选后再恢复
    java.util.List<Path> toDelete = new java.util.ArrayList<>();
    toDelete.add(recovered2);
    for (Path dir : toDelete) {
      Files.walk(dir).sorted(java.util.Comparator.reverseOrder()).forEach(x -> {
        try {
          Files.delete(x);
        } catch (Exception e) {
          throw new IllegalStateException(e);
        }
      });
    }
    shell.scanPanel(true);
    shell.requestBatchRemove();
    assertEquals(shell.batchConfirmPaths().size(), 2);
    Files.createDirectories(gone);
    Files.createDirectories(recovered2);
    shell.confirmBatchRemove();
    assertTrue(shell.panelNotice().get().contains("跳过 2 项"));
    assertTrue(shell.panelNotice().get().contains("已恢复存在"));
    assertTrue(shell.panelNotice().get().contains("；"));
    assertTrue(registry.load().projects().contains(goneCanonical));
    // 真移除路径
    Files.walk(gone).sorted(java.util.Comparator.reverseOrder()).forEach(x -> {
      try {
        Files.delete(x);
      } catch (Exception e) {
        throw new IllegalStateException(e);
      }
    });
    shell.scanPanel(true);
    shell.requestBatchRemove();
    shell.confirmBatchRemove();
    assertFalse(registry.load().projects().contains(goneCanonical));
    assertTrue(shell.panelNotice().get().contains("移出"));

    // 检测失败 → 不沿用旧结果
    ShellViewModel failing = newShell(Runnable::run, Runnable::run, new ThrowingRegistry(regFile));
    failing.openPanel();
    assertEquals(failing.scanPhase().get(), "error");
    assertTrue(failing.scanSummaryText().contains("检测失败"));
    assertEquals(failing.scanStateOf("any"), "检测失败");
  }

  // S6：全局面板（打开/刷新/筛选/搜索/汇总/空态/失败）
  @Test
  public void globalPanelBehavior() throws Exception {
    registry.register(projA, false);
    // 造四种执行状态的 develop 任务（汇总条状态分布）
    Path board = projA.resolve("agent-team-board");
    String[] statuses = {"running", "prepared", "paused", "needs_attention"};
    for (int i = 0; i < statuses.length; i++) {
      Path batchDir = board.resolve("runtime/dispatch/batches/batch-20261024-00" + (i + 1));
      Files.createDirectories(batchDir);
      Files.writeString(batchDir.resolve("batch.json"), "{\"batchId\":\"batch-20261024-00" + (i + 1) + "\","
          + "\"status\":\"" + statuses[i] + "\",\"aborted\":false,\"candidates\":[],\"retryItems\":{},"
          + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"lastActivityAt\":\"2026-10-24T08:00:00Z\"}");
    }
    Path batchDir = board.resolve("runtime/dispatch/batches/batch-20261024-001");

    ShellViewModel shell = newShell();
    shell.boot(tmp);
    shell.openGlobal();
    assertTrue(shell.globalVisible().get());
    assertEquals(shell.globalRows().size(), 1);
    assertTrue(shell.globalHasTasks());
    assertEquals(shell.globalVisibleTaskCount(), 4);
    assertTrue(shell.globalSummaryText().contains("1 个项目"));
    assertTrue(shell.globalSummaryText().contains("4 个在工作的批量任务"));
    assertTrue(shell.globalSummaryText().contains("执行中 1"));
    assertTrue(shell.globalSummaryText().contains("待启动 1"));
    assertTrue(shell.globalSummaryText().contains("已暂停 1"));
    assertTrue(shell.globalSummaryText().contains("待核对 1"));

    GlobalTasks.Project row = shell.globalRows().get(0);
    GlobalTasks.Task task = row.tasks().get(0);
    assertTrue(shell.taskVisible(row, task));
    shell.setGlobalStatusFilter("paused");
    assertFalse(shell.taskVisible(row, task));
    shell.setGlobalStatusFilter("all");
    shell.setGlobalKindFilter("refine");
    assertFalse(shell.taskVisible(row, task));
    shell.setGlobalKindFilter("develop");
    assertTrue(shell.taskVisible(row, task));
    shell.setGlobalQuery("projA");
    assertTrue(shell.taskVisible(row, task));
    shell.setGlobalQuery("no-such-token");
    assertFalse(shell.taskVisible(row, task));
    assertEquals(shell.globalVisibleTaskCount(), 0); // 过滤后计数随筛选
    shell.setGlobalQuery("");
    shell.closeGlobal();
    assertFalse(shell.globalVisible().get());
    shell.openGlobal(); // 已有数据：不重复拉取
    assertEquals(shell.globalRows().size(), 1);

    // 拉取进行中重复 openGlobal：不重复下发（loading 态守卫）
    List<Runnable> deferredGlobal = new ArrayList<>();
    ShellViewModel busy = newShell(deferredGlobal::add, Runnable::run, registry);
    busy.refreshGlobal();
    assertTrue(busy.globalLoading().get());
    busy.openGlobal(); // loading 中 → 不再触发
    assertEquals(deferredGlobal.size(), 1);
    deferredGlobal.forEach(Runnable::run);
    assertFalse(busy.globalLoading().get());

    // 状态档命中（第二 operand 为真）
    shell.setGlobalStatusFilter("running");
    assertTrue(shell.taskVisible(row, task));
    shell.setGlobalStatusFilter("all");
    assertTrue(shell.taskVisible(row, task));

    // 全部项目无任务：hasTasks false（行非空但任务为空）
    try {
      Path quiet = newProject("quiet");
      ProjectRegistry quietReg = new ProjectRegistry(tmp.resolve("quiet-reg.json"));
      quietReg.register(quiet, false);
      ShellViewModel quietShell = newShell(Runnable::run, Runnable::run, quietReg);
      quietShell.refreshGlobal();
      assertEquals(quietShell.globalRows().size(), 1);
      assertFalse(quietShell.globalHasTasks());
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }

    // 注册表读取失败 → globalError、保留空数据、无任务
    ShellViewModel failing = newShell(Runnable::run, Runnable::run, new ThrowingRegistry(regFile));
    failing.openGlobal();
    assertTrue(failing.globalError().get().contains("失败"));
    assertTrue(failing.globalRows().isEmpty());
    assertFalse(failing.globalHasTasks());
  }

  // S7：语言切换 + 新建目标条三态
  @Test
  public void languageAndBanner() {
    registry.register(projA, false);
    ShellViewModel shell = newShell();
    shell.boot(tmp);
    assertEquals(shell.language().get(), "zh");
    // 空注册表（独立注册表，不经 boot 播种）：目标条 error、提交禁用
    ShellViewModel empty = newShell(Runnable::run, Runnable::run,
        new ProjectRegistry(tmp.resolve("empty-reg-" + System.nanoTime() + ".json")));
    empty.refreshRegistry();
    assertEquals(empty.bannerPhase().get(), "error");
    assertFalse(empty.submitAllowed().get());
    shell.toggleLanguage();
    assertEquals(shell.language().get(), "en");
    assertEquals(prefs.load().lang(), "en");
    shell.toggleLanguage();
    assertEquals(shell.language().get(), "zh");

    // ok 态：显示将创建到项目 + 提交开放（boot 已选中注册表首项）
    assertEquals(shell.bannerPhase().get(), "ok");
    assertTrue(shell.submitAllowed().get());
    assertEquals(shell.bannerProject().get(), rp(projA));

    // 空态初始化卡：空路径忽略；有效路径一键初始化并落位
    shell.initCurrentProject("");
    assertEquals(shell.selectedProject().get(), rp(projA));
    try {
      Path fresh = Files.createDirectories(tmp.resolve("banner-fresh"));
      shell.initCurrentProject(fresh.toString());
      assertTrue(shell.panelNotice().get().contains("初始化完成"));
      assertEquals(shell.selectedProject().get(), rp(fresh));
      assertTrue(registry.load().projects().contains(rp(fresh)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  // S8：排序记忆 + 项目记忆恢复 + 记忆失效回退 + 真实 git 初始化无降级提示
  @Test
  public void sortAndProjectMemory() throws Exception {
    registry.register(projA, false);
    ShellViewModel shell = newShell();
    shell.boot(tmp);
    shell.setSort("created-desc");
    assertEquals(prefs.load().reqSort(), "created-desc");

    ShellViewModel rebooted = newShell();
    rebooted.boot(tmp);
    assertEquals(rebooted.sortKey().get(), "created-desc");
    assertEquals(rebooted.selectedProject().get(), rp(projA));
    assertEquals(rp(rebooted.boardProjectRoot()), rp(projA));

    // 记忆指向有效项目 → 直接落位记忆项目
    registry.register(projB, false);
    prefs.save(new DesktopPrefs.Prefs("zh", "", rp(projB)));
    ShellViewModel remembered = newShell();
    remembered.boot(tmp);
    assertEquals(remembered.selectedProject().get(), rp(projB));

    // 记忆指向不存在的目录 → 回退注册表默认（首个注册项）
    prefs.save(new DesktopPrefs.Prefs("zh", "", tmp.resolve("deleted-project").toString()));
    ShellViewModel fallback = newShell();
    fallback.boot(tmp);
    assertEquals(fallback.selectedProject().get(), rp(projA));

    // 真实 git 初始化：无降级提示（gitError null 分支）；null 目标忽略
    try {
      Path gitFresh = Files.createDirectories(tmp.resolve("git-fresh"));
      BoardViewModel board = new BoardViewModel(
          new BoardViewModel.ServiceBundle(new BoardService(), new ItemRepo(fixed,
              new board.core.HoldStore(fixed)), new board.core.HoldStore(fixed), new board.core.GitTrail(),
              new board.core.Discussions(fixed), registry),
          Runnable::run, Runnable::run);
      ShellViewModel gitShell = new ShellViewModel(registry, new ProjectOps("git"), new GlobalTasks(),
          i18n, prefs, board, Runnable::run, Runnable::run);
      gitShell.initCurrentProject(gitFresh.toString());
      assertFalse(gitShell.panelNoticeError().get());
      assertTrue(gitShell.panelNotice().get().contains("初始化完成"));
      assertFalse(gitShell.panelNotice().get().contains("git 工作流提示"));
      gitShell.initCurrentProject(null);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }
}
