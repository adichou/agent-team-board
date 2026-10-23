package board.vm;

import board.core.AtbException;
import board.core.DesktopPrefs;
import board.core.GlobalTasks;
import board.core.I18n;
import board.core.ProjectOps;
import board.core.ProjectRegistry;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Executor;
import javafx.beans.property.BooleanProperty;
import javafx.beans.property.ReadOnlyStringProperty;
import javafx.beans.property.SimpleBooleanProperty;
import javafx.beans.property.SimpleListProperty;
import javafx.beans.property.SimpleStringProperty;
import javafx.beans.property.StringProperty;
import javafx.collections.FXCollections;
import javafx.collections.ObservableList;

/**
 * 公共入口视图模型（REQ-20261023-003 第 2 批）：项目选择器四态与切换（隔离重置经
 * BoardViewModel.openProject）、管理项目面板（初始化两步走/导入/移出/目录检测/批量移出）、
 * 全局任务面板（跨项目只读聚合 + 筛选搜索）、新建目标项目条三态、语言切换与排序/项目记忆。
 * 业务规则下沉 board.core；worker/apply 执行器注入（测试同步；UI 后台线程 + FX 线程）。
 */
public final class ShellViewModel {

  private final ProjectRegistry registry;
  private final ProjectOps ops;
  private final GlobalTasks global;
  private final I18n i18n;
  private final DesktopPrefs prefs;
  private final BoardViewModel board;
  private final Executor worker;
  private final Executor apply;

  private final SimpleListProperty<String> projects =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty projectsState = new SimpleStringProperty("loading");
  private final StringProperty selectedProject = new SimpleStringProperty("");
  private final BooleanProperty panelVisible = new SimpleBooleanProperty(false);
  private final StringProperty panelMode = new SimpleStringProperty("init");
  private final StringProperty panelPath = new SimpleStringProperty("");
  private final StringProperty panelPreview = new SimpleStringProperty("");
  private final BooleanProperty panelBusy = new SimpleBooleanProperty(false);
  private final StringProperty panelNotice = new SimpleStringProperty("");
  private final BooleanProperty panelNoticeError = new SimpleBooleanProperty(false);
  private final StringProperty removeConfirmPath = new SimpleStringProperty("");
  private final SimpleListProperty<String> batchConfirmPaths =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty scanPhase = new SimpleStringProperty("idle");
  private final SimpleListProperty<ProjectOps.ScanRow> scanRows =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty scanError = new SimpleStringProperty("");
  private final BooleanProperty globalVisible = new SimpleBooleanProperty(false);
  private final BooleanProperty globalLoading = new SimpleBooleanProperty(false);
  private final StringProperty globalError = new SimpleStringProperty("");
  private final StringProperty globalQuery = new SimpleStringProperty("");
  private final StringProperty globalStatusFilter = new SimpleStringProperty("all");
  private final StringProperty globalKindFilter = new SimpleStringProperty("all");
  private final SimpleListProperty<GlobalTasks.Project> globalRows =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty bannerPhase = new SimpleStringProperty("loading");
  private final StringProperty bannerProject = new SimpleStringProperty("");
  private final StringProperty bannerFlash = new SimpleStringProperty("");
  private final BooleanProperty submitAllowed = new SimpleBooleanProperty(false);
  private final StringProperty sortKey = new SimpleStringProperty("updated-desc");

  private long generation = 0;

  public ShellViewModel(ProjectRegistry registry, ProjectOps ops, GlobalTasks global, I18n i18n,
      DesktopPrefs prefs, BoardViewModel board, Executor worker, Executor apply) {
    this.registry = registry;
    this.ops = ops;
    this.global = global;
    this.i18n = i18n;
    this.prefs = prefs;
    this.board = board;
    this.worker = worker;
    this.apply = apply;
  }

  /** apply 线程代际守卫：迟到的异步结果不覆盖新状态。 */
  private void applyIfFresh(long gen, Runnable action) {
    apply.execute(() -> {
      if (gen != generation) {
        return;
      }
      action.run();
    });
  }

  // ---------- 属性 ----------

  public ObservableList<String> projects() {
    return projects.get();
  }

  public StringProperty projectsState() {
    return projectsState;
  }

  public StringProperty selectedProject() {
    return selectedProject;
  }

  public BooleanProperty panelVisible() {
    return panelVisible;
  }

  public StringProperty panelMode() {
    return panelMode;
  }

  public StringProperty panelPath() {
    return panelPath;
  }

  public StringProperty panelPreview() {
    return panelPreview;
  }

  public BooleanProperty panelBusy() {
    return panelBusy;
  }

  public StringProperty panelNotice() {
    return panelNotice;
  }

  public BooleanProperty panelNoticeError() {
    return panelNoticeError;
  }

  public StringProperty removeConfirmPath() {
    return removeConfirmPath;
  }

  public ObservableList<String> batchConfirmPaths() {
    return batchConfirmPaths.get();
  }

  public StringProperty scanPhase() {
    return scanPhase;
  }

  public ObservableList<ProjectOps.ScanRow> scanRows() {
    return scanRows.get();
  }

  public BooleanProperty globalVisible() {
    return globalVisible;
  }

  public BooleanProperty globalLoading() {
    return globalLoading;
  }

  public StringProperty globalError() {
    return globalError;
  }

  public StringProperty globalQuery() {
    return globalQuery;
  }

  public StringProperty globalStatusFilter() {
    return globalStatusFilter;
  }

  public StringProperty globalKindFilter() {
    return globalKindFilter;
  }

  public ObservableList<GlobalTasks.Project> globalRows() {
    return globalRows.get();
  }

  public StringProperty bannerPhase() {
    return bannerPhase;
  }

  public StringProperty bannerProject() {
    return bannerProject;
  }

  public StringProperty bannerFlash() {
    return bannerFlash;
  }

  public BooleanProperty submitAllowed() {
    return submitAllowed;
  }

  public ReadOnlyStringProperty language() {
    return i18n.languageProperty();
  }

  public StringProperty sortKey() {
    return sortKey;
  }

  /** 当前看板项目根（透传，UI 联动用）。 */
  public Path boardProjectRoot() {
    return board.projectRoot().get();
  }

  // ---------- 启动与注册表 ----------

  /** 启动：恢复记忆（语言经 I18n 构造）→ 落位项目（记忆优先，回退注册表默认）→ 拉取注册表。 */
  public void boot(Path userDir) {
    DesktopPrefs.Prefs saved = prefs.load();
    if (!saved.reqSort().isEmpty()) {
      sortKey.set(saved.reqSort());
    }
    String remembered = saved.project();
    if (!remembered.isEmpty() && Files.isDirectory(Path.of(remembered))) {
      applyProject(remembered);
    } else {
      Path def = registry.defaultProjectRoot(userDir);
      if (def != null) {
        applyProject(def.toString());
      }
    }
    refreshRegistry();
  }

  /** 注册表重拉（带状态机）：loading → ok/empty 或 error（选择器即重试入口）。 */
  public void refreshRegistry() {
    projectsState.set("loading");
    refreshBanner();
    long gen = ++generation;
    worker.execute(() -> {
      List<String> list;
      try {
        list = registry.load().projects();
      } catch (RuntimeException e) {
        applyIfFresh(gen, () -> {
          projectsState.set("error");
          refreshBanner();
        });
        return;
      }
      applyIfFresh(gen, () -> {
        projects.setAll(list);
        projectsState.set(list.isEmpty() ? "empty" : "ok");
        if (selectedProject.get().isEmpty() && !list.isEmpty()) {
          selectedProject.set(list.get(0));
        }
        refreshBanner();
      });
    });
  }

  /** 选择器模型：当前项目不在列表时前置保留展示。 */
  public List<String> selectorItems() {
    List<String> out = new ArrayList<>(projects.get());
    String current = selectedProject.get();
    if (!current.isEmpty() && !out.contains(current)) {
      out.add(0, current);
    }
    return out;
  }

  // ---------- 切换与移出 ----------

  /** 切换项目：空或与当前相同跳过；否则隔离重置 + flash + 记忆。 */
  public void switchProject(String path) {
    if (path == null || path.isEmpty() || path.equals(selectedProject.get())) {
      return;
    }
    applyProject(path);
    bannerFlash.set("目标已切换（已填内容保留）");
    persistProject(path);
    refreshBanner();
  }

  private void applyProject(String path) {
    selectedProject.set(path);
    board.openProject(Path.of(path));
  }

  private void persistProject(String path) {
    DesktopPrefs.Prefs saved = prefs.load();
    prefs.save(new DesktopPrefs.Prefs(i18n.language(), saved.reqSort(), path));
  }

  // ---------- 管理项目面板 ----------

  /** 打开面板：拉注册表 + 自动目录检测。 */
  public void openPanel() {
    panelVisible.set(true);
    refreshRegistry();
    scanPanel(false);
  }

  /** 关闭面板：连同内嵌确认一起取消（取消不产生任何变更）。 */
  public void closePanel() {
    panelVisible.set(false);
    removeConfirmPath.set("");
    batchConfirmPaths.clear();
  }

  /** 操作切换：重置确认步（目标位置可能已变，须重新解析确认）。 */
  public void setPanelMode(String mode) {
    if (mode.equals(panelMode.get())) {
      return;
    }
    panelMode.set(mode);
    resetPreview();
  }

  /** 路径修改：已解析过目标时重置确认步。 */
  public void panelPathChanged() {
    if (!panelPreview.get().isEmpty()) {
      resetPreview();
    }
  }

  private void resetPreview() {
    panelPreview.set("");
  }

  /** 解析路径（两步走第一步）：展示实际将写入的目标位置；失败就地提示。 */
  public void previewPath() {
    try {
      ProjectOps.Preview preview = ops.preview(panelPath.get());
      String target = preview.initialized()
          ? "解析目标：" + preview.root() + "\n看板数据：已初始化（" + preview.dataDir() + "），可直接导入"
          : "解析目标：" + preview.root() + "\n看板数据：未初始化，将写入 " + preview.wouldWrite();
      panelPreview.set(target);
      notice("", false);
    } catch (AtbException e) {
      panelPreview.set("");
      notice(e.getMessage(), true);
    }
  }

  /** 提交：init 两步走（解析→确认）/ import 一键；提交前门（空路径/明显相对路径就地提示）。 */
  public void submitPanel() {
    String raw = panelPath.get().trim();
    if (raw.isEmpty()) {
      notice("请输入项目根目录的绝对路径", true);
      return;
    }
    if (!ProjectOps.isLikelyAbsolutePath(raw)) {
      notice("路径需为项目根的绝对路径（如 /Users/name/project）", true);
      return;
    }
    if ("import".equals(panelMode.get())) {
      runImport(raw);
      return;
    }
    if (panelPreview.get().isEmpty()) {
      previewPath();
      return;
    }
    runInit(raw);
  }

  /** 空态初始化卡（REQ-20260910-005）：对当前未初始化项目一键初始化（落位口径与面板一致）。 */
  public void initCurrentProject(String path) {
    if (path == null || path.isBlank()) {
      return;
    }
    panelMode.set("init");
    panelPath.set(path);
    runInit(path.trim());
  }

  private void runInit(String raw) {
    panelBusy.set(true);
    notice("初始化中…", false);
    worker.execute(() -> {
      String error = null;
      ProjectOps.InitOutcome outcome = null;
      try {
        outcome = ops.init(raw, registry);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      ProjectOps.InitOutcome finalOutcome = outcome;
      String finalError = error;
      apply.execute(() -> {
        panelBusy.set(false);
        if (finalError != null) {
          notice("初始化失败：" + finalError + "（输入已保留，可修改后重试）", true);
          return;
        }
        notice("初始化完成：" + finalOutcome.root()
            + (finalOutcome.gitError() == null ? "" : "（git 工作流提示：" + finalOutcome.gitError() + "）"), false);
        afterProjectAdded(finalOutcome.root());
      });
    });
  }

  private void runImport(String raw) {
    panelBusy.set(true);
    notice("导入中…", false);
    worker.execute(() -> {
      String error = null;
      String root = null;
      try {
        ops.importProject(raw, registry);
        root = ops.preview(raw).root();
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      String finalRoot = root;
      String finalError = error;
      apply.execute(() -> {
        panelBusy.set(false);
        if (finalError != null) {
          notice("导入失败：" + finalError + "（输入已保留，可修改后重试）", true);
          return;
        }
        notice("已导入：" + finalRoot, false);
        afterProjectAdded(finalRoot);
      });
    });
  }

  /** 初始化/导入成功后：注册表收敛 + 落位新项目 + 静默复扫。 */
  private void afterProjectAdded(String root) {
    refreshRegistry();
    switchProject(root);
    scanPanel(true);
  }

  /** 单项移出确认。 */
  public void requestRemove(String path) {
    removeConfirmPath.set(path);
  }

  public void cancelRemove() {
    removeConfirmPath.set("");
  }

  /** 确认移出：仅改注册表（目录与文档保留）；移出当前项目自动切剩余首项或进入无项目空态。 */
  public void confirmRemove() {
    String path = removeConfirmPath.get();
    if (path.isEmpty()) {
      return;
    }
    panelBusy.set(true);
    worker.execute(() -> {
      String error = null;
      try {
        registry.unregister(Path.of(path));
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      String finalError = error;
      apply.execute(() -> {
        panelBusy.set(false);
        removeConfirmPath.set("");
        if (finalError != null) {
          notice("移出失败：" + finalError, true);
          return;
        }
        notice("已移出：" + path + "（目录与文档保留，可随时重新导入）", false);
        settleAfterRemoval();
      });
    });
  }

  /** 移出后落位：切剩余首项或无项目空态（清空看板态与记忆）。 */
  private void settleAfterRemoval() {
    projects.setAll(registry.load().projects());
    projectsState.set(projects.get().isEmpty() ? "empty" : "ok");
    String removed = selectedProject.get();
    if (!projects.get().isEmpty()) {
      String next = projects.get().get(0);
      if (!next.equals(removed)) {
        applyProject(next);
        bannerFlash.set("目标已切换（已填内容保留）");
      }
      persistProject(next);
    } else {
      selectedProject.set("");
      board.openProject(null);
      persistProject("");
      refreshRegistry();
    }
    refreshBanner();
  }

  // ---------- 目录检测与批量移出 ----------

  /** 目录检测（silent=移出后静默复扫）；失败不沿用旧结果。 */
  public void scanPanel(boolean silent) {
    if (!silent) {
      notice("检测中…", false);
    }
    scanPhase.set("scanning");
    long gen = ++generation;
    worker.execute(() -> {
      ProjectOps.ScanReport report;
      try {
        report = ops.scan(registry);
      } catch (RuntimeException e) {
        applyIfFresh(gen, () -> {
          scanPhase.set("error");
          scanError.set(e.getMessage());
          batchConfirmPaths.clear();
        });
        return;
      }
      applyIfFresh(gen, () -> {
        scanPhase.set("done");
        scanError.set("");
        scanRows.setAll(report.rows());
        batchConfirmPaths.clear();
      });
    });
  }

  /** 检测摘要（对齐浏览器文案口径）。 */
  public String scanSummaryText() {
    if ("idle".equals(scanPhase.get())) {
      return "尚未检测目录存在性。";
    }
    if ("scanning".equals(scanPhase.get())) {
      return "检测中…";
    }
    if ("error".equals(scanPhase.get())) {
      return "检测失败：" + scanError.get() + "——不使用旧结果，请重新检测。";
    }
    List<ProjectOps.ScanRow> rows = scanRows.get();
    long missing = rows.stream().filter(r -> "missing".equals(r.state())).count();
    return "共 " + rows.size() + " 项，不存在 " + missing + " 项，检测失败 0 项。"
        + (missing == 0 ? " 未发现不存在的目录。" : "");
  }

  /** 面板行内检测状态文案。 */
  public String scanStateOf(String path) {
    if ("idle".equals(scanPhase.get()) || "scanning".equals(scanPhase.get())) {
      return "scanning".equals(scanPhase.get()) ? "检测中" : "待检测";
    }
    if ("error".equals(scanPhase.get())) {
      return "检测失败";
    }
    for (ProjectOps.ScanRow row : scanRows.get()) {
      if (row.path().equals(path)) {
        if ("exists".equals(row.state())) {
          return "存在";
        }
        return "不存在";
      }
    }
    return "待检测";
  }

  /** 批量移出候选 = 当前检测结果中仍不存在的目录。 */
  public void requestBatchRemove() {
    if (!"done".equals(scanPhase.get())) {
      return;
    }
    List<String> missing = new ArrayList<>();
    for (ProjectOps.ScanRow row : scanRows.get()) {
      if ("missing".equals(row.state())) {
        missing.add(row.path());
      }
    }
    batchConfirmPaths.setAll(missing);
  }

  public void cancelBatchRemove() {
    batchConfirmPaths.clear();
    notice("已取消，项目列表未变更。", false);
  }

  /** 确认批量移出：逐项重核实（core.removeMissing），随后落位与静默复扫。 */
  public void confirmBatchRemove() {
    if (batchConfirmPaths.isEmpty()) {
      return;
    }
    List<String> paths = List.copyOf(batchConfirmPaths);
    panelBusy.set(true);
    worker.execute(() -> {
      ProjectOps.MissingRemoval removal;
      try {
        removal = ops.removeMissing(paths, registry);
      } catch (RuntimeException e) {
        apply.execute(() -> {
          panelBusy.set(false);
          batchConfirmPaths.clear();
          notice("移出失败：" + e.getMessage(), true);
        });
        return;
      }
      apply.execute(() -> {
        panelBusy.set(false);
        batchConfirmPaths.clear();
        StringBuilder text = new StringBuilder("移出 " + removal.removed().size() + " 项");
        if (!removal.skipped().isEmpty()) {
          text.append("，跳过 ").append(removal.skipped().size()).append(" 项：");
          boolean first = true;
          for (Map.Entry<String, String> entry : removal.skipped().entrySet()) {
            if (!first) {
              text.append("；");
            }
            text.append(entry.getKey()).append("——").append(entry.getValue());
            first = false;
          }
        }
        notice(text.toString(), false);
        settleAfterRemoval();
        scanPanel(true);
      });
    });
  }

  // ---------- 全局任务面板 ----------

  /** 打开全局面板（不切换当前模块）；无数据时自动拉取。 */
  public void openGlobal() {
    globalVisible.set(true);
    if (globalRows.get().isEmpty() && !globalLoading.get()) {
      refreshGlobal();
    }
  }

  public void closeGlobal() {
    globalVisible.set(false);
  }

  /** 拉取全局聚合（逐项目容错行内呈现；整体失败保留上次数据）。 */
  public void refreshGlobal() {
    globalLoading.set(true);
    globalError.set("");
    long gen = ++generation;
    worker.execute(() -> {
      List<GlobalTasks.Project> rows;
      try {
        List<Path> roots = new ArrayList<>();
        for (String path : registry.load().projects()) {
          roots.add(Path.of(path));
        }
        rows = global.overview(roots);
      } catch (RuntimeException e) {
        applyIfFresh(gen, () -> {
          globalLoading.set(false);
          globalError.set("全局任务加载失败：" + e.getMessage() + "（已保留上一次数据，可重试）");
        });
        return;
      }
      applyIfFresh(gen, () -> {
        globalLoading.set(false);
        globalRows.setAll(rows);
      });
    });
  }

  public void setGlobalQuery(String query) {
    globalQuery.set(query);
  }

  public void setGlobalStatusFilter(String key) {
    globalStatusFilter.set(key);
  }

  public void setGlobalKindFilter(String key) {
    globalKindFilter.set(key);
  }

  /** 任务行可见性：状态档 + 类型档 + 关键词（前端过滤，不发请求）。 */
  public boolean taskVisible(GlobalTasks.Project row, GlobalTasks.Task task) {
    String status = globalStatusFilter.get();
    String kind = globalKindFilter.get();
    boolean statusOk = "all".equals(status) || GlobalTasks.statusKeyOf(task).equals(status);
    if (!statusOk) {
      return false;
    }
    if (!"all".equals(kind) && !GlobalTasks.kindOf(task).equals(kind)) {
      return false;
    }
    return GlobalTasks.matches(task, row, globalQuery.get());
  }

  /** 当前筛选与搜索下的任务计数（汇总条「N 个在工作的批量任务」口径）。 */
  public int globalVisibleTaskCount() {
    int count = 0;
    for (GlobalTasks.Project row : globalRows.get()) {
      for (GlobalTasks.Task task : row.tasks()) {
        if (taskVisible(row, task)) {
          count++;
        }
      }
    }
    return count;
  }

  /** 全局汇总条：项目数 + 任务状态分布（按全部在工作的任务口径，不随筛选缩减）。 */
  public String globalSummaryText() {
    int running = 0;
    int prepared = 0;
    int paused = 0;
    int needsAttention = 0;
    int total = 0;
    for (GlobalTasks.Project row : globalRows.get()) {
      for (GlobalTasks.Task task : row.tasks()) {
        total++;
        String key = GlobalTasks.statusKeyOf(task);
        if ("running".equals(key)) {
          running++;
        } else if ("prepared".equals(key)) {
          prepared++;
        } else if ("paused".equals(key)) {
          paused++;
        } else {
          needsAttention++; // 未结束批次状态词表外的归类不出现（overview 已过滤 aborted/finished）
        }
      }
    }
    return globalRows.get().size() + " 个项目 · " + total + " 个在工作的批量任务\n"
        + "执行中 " + running + " · 待启动 " + prepared + " · 已暂停 " + paused + " · 待核对 " + needsAttention;
  }

  /** 是否存在任一在工作的任务（全部收尾空态判定）。 */
  public boolean globalHasTasks() {
    for (GlobalTasks.Project row : globalRows.get()) {
      if (!row.tasks().isEmpty()) {
        return true;
      }
    }
    return false;
  }

  // ---------- 语言与排序 ----------

  public void toggleLanguage() {
    i18n.toggleLanguage();
    DesktopPrefs.Prefs saved = prefs.load();
    prefs.save(new DesktopPrefs.Prefs(i18n.language(), saved.reqSort(), saved.project()));
  }

  /** 排序选择：记忆持久化（浏览器 localStorage 口径）。 */
  public void setSort(String key) {
    sortKey.set(key);
    DesktopPrefs.Prefs saved = prefs.load();
    prefs.save(new DesktopPrefs.Prefs(i18n.language(), key, saved.project()));
  }

  // ---------- 新建目标条 ----------

  /** 目标条三态：loading（注册表读取中）/ error（无法确认目标，提交禁用）/ ok（将创建到项目）。 */
  private void refreshBanner() {
    String state = projectsState.get();
    if ("loading".equals(state)) {
      bannerPhase.set("loading");
      submitAllowed.set(false);
      return;
    }
    if ("ok".equals(state)) {
      bannerPhase.set("ok");
      bannerProject.set(selectedProject.get());
      submitAllowed.set(true);
    } else {
      bannerPhase.set("error");
      submitAllowed.set(false);
    }
  }

  private void notice(String text, boolean error) {
    panelNotice.set(text);
    panelNoticeError.set(error);
  }
}
