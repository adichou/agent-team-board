package board.ui;

import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardPaths;
import board.core.BoardService;
import board.core.CliRegistry;
import board.core.CliRunner;
import board.core.DesktopPrefs;
import board.core.Discussions;
import board.core.GlobalTasks;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.I18n;
import board.core.ItemRepo;
import board.core.Lanes;
import board.core.ProjectOps;
import board.core.ProjectRegistry;
import board.vm.BoardViewModel;
import board.vm.CommandsViewModel;
import board.vm.ShellViewModel;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javafx.application.Application;
import javafx.application.Platform;
import javafx.beans.binding.Bindings;
import javafx.collections.FXCollections;
import javafx.geometry.Insets;
import javafx.geometry.Orientation;
import javafx.geometry.Pos;
import javafx.scene.Scene;
import javafx.scene.control.Button;
import javafx.scene.control.ButtonType;
import javafx.scene.control.CheckBox;
import javafx.scene.control.ComboBox;
import javafx.scene.control.ContentDisplay;
import javafx.scene.control.Dialog;
import javafx.scene.control.Label;
import javafx.scene.control.ListCell;
import javafx.scene.control.ListView;
import javafx.scene.control.SplitPane;
import javafx.scene.control.TextField;
import javafx.scene.control.ToggleButton;
import javafx.scene.control.Tooltip;
import javafx.scene.input.KeyCode;
import javafx.scene.input.KeyEvent;
import javafx.scene.layout.BorderPane;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;
import javafx.scene.layout.StackPane;
import javafx.scene.layout.VBox;
import javafx.stage.Stage;
import javafx.util.Duration;

/**
 * 桌面主窗口（REQ-20261023-001 首期；REQ-20261023-003 分轮迁移）。
 * 视图层只做布线与绑定——业务分支一律在 board.core / board.vm（JaCoCo 门禁范围）。
 * 顶栏（标题/模块页签/项目选择器四态/管理项目/全局/语言/快捷键/刷新/新建）；
 * 公共入口批次（第 2 批）：项目管理侧拉面板、全局任务面板、新建目标项目条、
 * 快捷键（/ ? ←→ Esc 分层关闭 + 输入态守卫）、2s 静默轮询 + 连接指示、空态双卡、
 * 界面语言中英切换（Tr 绑定全量重绑）。窄窗三栏纵向堆叠。
 */
public final class App extends Application {

  private BoardViewModel vm;
  private ShellViewModel shellVm;
  private Tr tr;
  private ExecutorService worker;
  private final ListView<BoardItem> itemList = new ListView<>();
  private final TextField searchField = new TextField();
  private final ComboBox<String> sortBox = new ComboBox<>(
      FXCollections.observableArrayList("最新更新", "最早更新", "最新创建", "最早创建", "单号"));
  private final VBox lanesPane = new VBox(4);
  private final Label truncationLabel = new Label();
  private final ComboBox<String> projectSel = new ComboBox<>();
  private final Label pollDot = new Label("●");
  private SplitPane split;
  private VBox lanesBox;
  private boolean narrowMode;
  // 模块导航（REQ-20261023-003 分轮迁移：已实现模块才出现页签，不新增空页签）
  private CommandsViewModel cmdVm;
  private CommandsPane commandsPane;
  private StackPane boardPane;
  private javafx.scene.Node commandsRoot;
  private ProjectPanel projectPanel;
  private GlobalPanel globalPanel;
  // 第 3 批：批量行引用（档位切换时按档收窄重渲染）与选中同步
  private HBox batchBar;
  private boolean syncingSelection;
  private VBox emptyCards = new VBox(10);
  private VBox bannerBox = new VBox(4);
  private Label bannerTitle = new Label();
  private Label bannerProjectLabel = new Label();
  private Label bannerFlashLabel = new Label();
  private Label submitNote = new Label();
  private Label moduleSuffix = new Label("／需求");
  private ToggleButton reqTab = new ToggleButton();
  private ToggleButton cmdTab = new ToggleButton();
  private TextField globalSearchFocusTarget;
  private boolean selectingProject;
  // 窗口宽度去抖：启动布局/拖拽过程中的瞬时宽度不触发横竖切换
  private final javafx.animation.PauseTransition resizeDebounce =
      new javafx.animation.PauseTransition(Duration.millis(150));
  // 2s 静默轮询（浏览器轮询的桌面等价：失败保留旧数据 + 指示 ○）
  private final javafx.animation.Timeline poll =
      new javafx.animation.Timeline(new javafx.animation.KeyFrame(Duration.seconds(2),
          e -> pollOnce()));
  // 目标条切换 flash 高亮 4s 后自然消退
  private final javafx.animation.PauseTransition flashClear =
      new javafx.animation.PauseTransition(Duration.seconds(4));

  @Override
  public void start(Stage stage) {
    worker = Executors.newSingleThreadExecutor(r -> {
      Thread thread = new Thread(r, "atb-board-worker");
      thread.setDaemon(true);
      return thread;
    });
    ItemRepo items = new ItemRepo(java.time.Clock.systemUTC(), new HoldStore(java.time.Clock.systemUTC()));
    DesktopPrefs prefs = new DesktopPrefs(ProjectRegistry.defaultRegistryFile().getParent()
        .resolve("desktop-prefs.json"));
    I18n i18n = new I18n(prefs, prefs.load().lang(), Locale.getDefault().getLanguage());
    tr = new Tr(i18n);
    vm = new BoardViewModel(
        new BoardViewModel.ServiceBundle(new BoardService(), items, new HoldStore(java.time.Clock.systemUTC()),
            new GitTrail(), new Discussions(java.time.Clock.systemUTC()),
            new ProjectRegistry(ProjectRegistry.defaultRegistryFile())),
        worker, Platform::runLater);
    shellVm = new ShellViewModel(new ProjectRegistry(ProjectRegistry.defaultRegistryFile()),
        new ProjectOps("git"), new GlobalTasks(), i18n, prefs, vm, worker, Platform::runLater);

    DetailPane detail = new DetailPane(vm, tr);

    // 命令模块（REQ-20261023-003 第 1 批）：同一项目上下文，独立视图模型；
    // 第 3 批：未初始化引导「去初始化」切回需求模块（初始化卡随 projectState 显示）
    cmdVm = new CommandsViewModel(new CliRegistry(), new CliRunner(), worker, Platform::runLater,
        java.time.Clock.systemDefaultZone());
    commandsPane = new CommandsPane(cmdVm, tr, () -> showModule("req"));
    commandsRoot = commandsPane.node();
    vm.projectRoot().addListener((obs, old, now) -> syncCommandsProject(now));

    BorderPane root = new BorderPane();
    root.setTop(buildTopBar());

    VBox listPane = buildCenter();
    VBox lanes = buildLanes();
    split = new SplitPane();
    split.setOrientation(Orientation.HORIZONTAL);
    split.getItems().addAll(lanes, listPane, detail.node());
    // 竖排档位栏 64px（+左右 padding）→ 第一分割 ~0.07；中列到 0.36
    split.setDividerPositions(0.07, 0.36);
    SplitPane.setResizableWithParent(listPane, java.lang.Boolean.TRUE);

    // 主体白卡（圆角白底 + 1px 边框）；圆角经 clip 裁剪内容；空态双卡覆盖层
    VBox card = new VBox(split);
    card.getStyleClass().add("board-card");
    javafx.scene.shape.Rectangle clip = new javafx.scene.shape.Rectangle();
    clip.widthProperty().bind(card.widthProperty());
    clip.heightProperty().bind(card.heightProperty());
    clip.setArcWidth(14);
    clip.setArcHeight(14);
    card.setClip(clip);
    VBox.setVgrow(split, Priority.ALWAYS);

    // 新建表单抽屉：悬浮在白卡右上（含目标项目条 REQ-20260930-006）
    VBox drawer = buildDrawer(detail);
    buildEmptyCards();
    boardPane = new StackPane(card, emptyCards, drawer);
    boardPane.setPadding(new Insets(0, 16, 16, 16));
    StackPane.setAlignment(drawer, Pos.CENTER_RIGHT);
    StackPane.setMargin(drawer, new Insets(0, 10, 10, 0));
    root.setCenter(boardPane);
    root.setBottom(buildStatusBar());

    // 公共入口侧拉面板（管理项目 / 全局任务）：覆盖在模块内容之上、抽屉之下
    projectPanel = new ProjectPanel(shellVm, tr);
    globalPanel = new GlobalPanel(shellVm, tr);
    StackPane shell = new StackPane(root, projectPanel.node(), globalPanel.node());
    StackPane.setAlignment(projectPanel.node(), Pos.CENTER_RIGHT);
    StackPane.setAlignment(globalPanel.node(), Pos.CENTER_RIGHT);

    itemList.setCellFactory(view -> new ItemCell(vm, detail, tr));
    // 批量逐项结果：报告更新即弹结果清单（成功/失败逐行）
    vm.batchReport().addListener((obs, old, now) -> {
      if (now != null && !now.isBlank()) {
        showBatchReport(now);
      }
    });
    itemList.getSelectionModel().selectedItemProperty().addListener((obs, old, now) -> {
      if (syncingSelection) {
        return;
      }
      if (now != null) {
        vm.select(now);
      }
    });
    // 相邻导航/文档命中定位改动 selectedItem：列表选中态同步跟随（不回触 vm.select）
    vm.selectedItem().addListener((obs, old, now) -> {
      if (now == null || now.equals(itemList.getSelectionModel().getSelectedItem())) {
        return;
      }
      syncingSelection = true;
      itemList.getSelectionModel().select(now);
      itemList.scrollTo(now);
      syncingSelection = false;
    });
    vm.visibleItems().addListener((javafx.collections.ListChangeListener<BoardItem>) change ->
        itemList.setItems(FXCollections.observableArrayList(vm.visibleItems())));
    vm.laneCounts().addListener((javafx.collections.ListChangeListener<Lanes.LabelCount>) change -> renderLanes());
    searchField.textProperty().addListener((obs, old, now) -> vm.setSearch(now));
    sortBox.getSelectionModel().select(0);
    sortBox.valueProperty().addListener((obs, old, now) -> {
      vm.setSort(sortKeyOf(now));
      shellVm.setSort(sortKeyOf(now));
    });
    shellVm.sortKey().addListener((obs, old, now) -> {
      int index = List.of("updated-desc", "updated-asc", "created-desc", "created-asc", "id-asc")
          .indexOf(now);
      if (index >= 0) {
        sortBox.getSelectionModel().select(index);
      }
    });
    truncationLabel.textProperty().bind(vm.truncationNotice());
    renderLanes();
    itemList.setItems(FXCollections.observableArrayList(vm.visibleItems()));

    // 空态双卡与目标条联动
    vm.projectState().addListener((obs, old, now) -> renderEmptyCards());
    shellVm.bannerPhase().addListener((obs, old, now) -> renderBanner());
    shellVm.bannerProject().addListener((obs, old, now) -> renderBanner());
    shellVm.bannerFlash().addListener((obs, old, now) -> {
      bannerFlashLabel.setText(tr.t(now));
      if (now != null && !now.isEmpty()) {
        flashClear.playFromStart();
      }
    });
    flashClear.setOnFinished(e -> {
      shellVm.bannerFlash().set("");
      bannerFlashLabel.setText("");
    });
    shellVm.projectsState().addListener((obs, old, now) -> renderProjectSel());
    shellVm.projects().addListener((javafx.collections.ListChangeListener<String>) change -> renderProjectSel());
    shellVm.selectedProject().addListener((obs, old, now) -> renderProjectSel());

    Scene scene = new Scene(shell, 1280, 800);
    UiTheme.apply(scene);
    stage.setTitle("Agent Team Board");
    stage.setScene(scene);
    stage.show();
    shellVm.boot(Path.of(System.getProperty("user.dir")));
    syncCommandsProject(vm.projectRoot().get());
    renderProjectSel();
    renderEmptyCards();
    renderBanner();
    installShortcuts(scene);
    poll.setCycleCount(javafx.animation.Animation.INDEFINITE);
    poll.play();
    scene.widthProperty().addListener((obs, old, now) -> resizeDebounce.playFromStart());
    resizeDebounce.setOnFinished(e -> applyLayoutMode(scene.getWidth()));
    applyLayoutMode(scene.getWidth());
  }

  private void pollOnce() {
    vm.pollRefresh();
    if (shellVm.globalVisible().get()) {
      shellVm.refreshGlobal();
    }
  }

  /** 模块切换：主体换为对应模块视图（项目上下文共享，后进入的模块沿用当前项目）。 */
  private void showModule(String module) {
    boolean commands = "cmd".equals(module);
    moduleSuffix.setText(commands ? "／" + tr.t("命令") : "／" + tr.t("需求"));
    reqTab.setSelected(!commands);
    cmdTab.setSelected(commands);
    BorderPane root = (BorderPane) ((StackPane) reqTab.getScene().getRoot()).getChildren().get(0);
    root.setCenter(commands ? commandsRoot : boardPane);
    if (commands) {
      syncCommandsProject(vm.projectRoot().get());
    }
  }

  /** 命令模块进入（每次进入默认「最近执行」；项目变化重载该项目持久化最近执行）。 */
  private void syncCommandsProject(Path projectRoot) {
    if (cmdVm != null) {
      cmdVm.enter(projectRoot, projectRoot == null ? null : BoardPaths.boardRootFrom(projectRoot));
    }
  }

  /** 顶栏：标题块 ｜ 模块页签 ｜ 项目选择器（四态）+ 管理项目/全局/语言/快捷键 ｜ 刷新/深浅色/新建。 */
  private HBox buildTopBar() {
    Label atb = new Label("ATB");
    atb.getStyleClass().add("app-title");
    moduleSuffix.getStyleClass().add("title-suffix");
    HBox titleRow = new HBox(4, atb, moduleSuffix);
    titleRow.setAlignment(Pos.BASELINE_LEFT);
    Label sub = tr.label("Agent Team Board 桌面端");
    sub.getStyleClass().add("app-subtitle");
    VBox titleBlock = new VBox(1, titleRow, sub);

    // 模块页签：仅列已实现模块（不新增空页签）
    javafx.scene.control.ToggleGroup modules = new javafx.scene.control.ToggleGroup();
    reqTab.textProperty().bind(tr.bind("需求"));
    cmdTab.textProperty().bind(tr.bind("命令"));
    reqTab.setToggleGroup(modules);
    cmdTab.setToggleGroup(modules);
    reqTab.getStyleClass().add("compact");
    cmdTab.getStyleClass().add("compact");
    reqTab.setSelected(true);
    HBox moduleTabs = new HBox(6, reqTab, cmdTab);
    moduleTabs.setAlignment(Pos.CENTER_LEFT);
    reqTab.setOnAction(e -> showModule("req"));
    cmdTab.setOnAction(e -> showModule("cmd"));

    // 项目选择器（BUG-20260921-011 四态：加载中/失败重试/暂无项目/列表）
    projectSel.setPrefWidth(190);
    projectSel.getStyleClass().add("compact");
    projectSel.setOnAction(e -> {
      if (selectingProject) {
        return;
      }
      String value = projectSel.getValue();
      if (value == null) {
        return;
      }
      if ("error".equals(shellVm.projectsState().get())) {
        shellVm.refreshRegistry(); // 占位即重试入口
        return;
      }
      shellVm.switchProject(value);
    });

    Button manage = tr.button("管理项目");
    manage.getStyleClass().add("compact");
    manage.setOnAction(e -> shellVm.openPanel());
    Button globalBtn = tr.button("全局");
    globalBtn.getStyleClass().add("compact");
    globalBtn.setOnAction(e -> shellVm.openGlobal());
    Button lang = new Button("EN");
    lang.getStyleClass().add("compact");
    lang.textProperty().bind(Bindings.createStringBinding(
        () -> "en".equals(tr.language().get()) ? "中文" : "EN", tr.language()));
    lang.setOnAction(e -> shellVm.toggleLanguage());
    Button shortcuts = tr.button("快捷键 ?");
    shortcuts.getStyleClass().add("compact");
    shortcuts.setOnAction(e -> showShortcutHelp());

    Label projectLabel = tr.label("当前项目");
    projectLabel.getStyleClass().add("field-label");
    Label state = new Label();
    state.textProperty().bind(tr.bindOf(vm.projectState(),
        () -> vm.projectPathLabel().get() + "（" + projectStateLabel(vm.projectState().get()) + "）"));
    state.getStyleClass().add("muted");
    state.setTextOverrun(javafx.scene.control.OverrunStyle.ELLIPSIS);
    state.setMaxWidth(300);
    VBox projectBlock = new VBox(4, new HBox(8, projectLabel), projectSel, state);

    Button refresh = tr.button("↻ 刷新");
    refresh.disableProperty().bind(vm.busy());
    refresh.setOnAction(e -> vm.refreshBoard());
    Button skin = tr.button("皮肤: 原型");
    skin.getStyleClass().add("compact");
    skin.setOnAction(e -> {
      Scene scene = skin.getScene();
      if (scene != null) {
        skin.setText("皮肤: " + UiTheme.toggleFamily(scene));
      }
    });
    Button theme = tr.button("深色");
    theme.setOnAction(e -> {
      Scene scene = theme.getScene();
      if (scene != null) {
        theme.setText(UiTheme.toggleMode(scene) ? tr.t("浅色") : tr.t("深色"));
      }
    });
    Button create = tr.button("＋ 新建条目");
    create.getStyleClass().add("primary");
    create.disableProperty().bind(vm.writesAllowed().not().or(shellVm.submitAllowed().not()));
    create.setOnAction(e -> vm.startCreate());

    Region spring = new Region();
    HBox.setHgrow(spring, Priority.ALWAYS);
    HBox top = new HBox(12, titleBlock, moduleTabs, spring, projectBlock, manage, globalBtn, lang,
        shortcuts, refresh, skin, theme, create);
    top.setPadding(new Insets(14, 20, 14, 20));
    top.setAlignment(Pos.CENTER_LEFT);
    top.getStyleClass().add("surface-bar");
    return top;
  }

  private String projectStateLabel(String state) {
    return switch (state == null ? "none" : state) {
      case "ready" -> tr.t("已初始化");
      case "uninitialized" -> tr.t("未初始化");
      default -> tr.t("未选择项目");
    };
  }

  /** 项目选择器渲染（四态；重试占位即重试入口）。 */
  private void renderProjectSel() {
    selectingProject = true;
    String state = shellVm.projectsState().get();
    projectSel.getItems().clear();
    switch (state) {
      case "loading" -> {
        projectSel.getItems().add(tr.t("加载项目中…"));
        projectSel.setDisable(true);
      }
      case "error" -> {
        projectSel.getItems().add(tr.t("加载失败，点此重试"));
        projectSel.setDisable(false);
      }
      case "empty" -> {
        projectSel.getItems().add(tr.t("暂无项目"));
        projectSel.setDisable(true);
      }
      default -> {
        projectSel.getItems().setAll(shellVm.selectorItems());
        projectSel.setDisable(false);
        projectSel.getSelectionModel().select(shellVm.selectedProject().get());
      }
    }
    selectingProject = false;
  }

  /** 新建目标项目条（REQ-20260930-006 三态：加载中 / 无法确认（提交禁用）/ 将创建到项目）。 */
  private void renderBanner() {
    String phase = shellVm.bannerPhase().get();
    bannerBox.getStyleClass().removeAll("notice", "error-text", "warn-text");
    switch (phase) {
      case "loading" -> {
        bannerTitle.setText(tr.t("正在确认目标项目…"));
        bannerProjectLabel.setText(tr.t("项目列表加载中，暂不显示猜测性项目名"));
        bannerBox.getStyleClass().add("notice");
      }
      case "error" -> {
        bannerTitle.setText(tr.t("无法确认目标项目（项目列表加载失败）"));
        bannerProjectLabel.setText(tr.t("请在顶栏项目选择器重试后继续；提交已暂停，不会静默创建到旧项目"));
        bannerBox.getStyleClass().add("error-text");
      }
      default -> {
        bannerTitle.setText(tr.t("将创建到项目"));
        String path = shellVm.bannerProject().get();
        int idx = path.lastIndexOf('/');
        bannerProjectLabel.setText((idx < 0 ? path : path.substring(idx + 1)) + "\n" + path);
        bannerBox.getStyleClass().add("notice");
      }
    }
    submitNote.setText(shellVm.submitAllowed().get()
        ? tr.t("提交目标以上方项目条为准") : tr.t("目标项目未确认，提交已禁用"));
  }

  /** 空态双卡（REQ-20260910-005）：未初始化 → 初始化卡；无项目 → 管理项目引导卡。 */
  private void buildEmptyCards() {
    emptyCards.setAlignment(Pos.CENTER);
    emptyCards.setVisible(false);
    emptyCards.setManaged(false);
  }

  private void renderEmptyCards() {
    String state = vm.projectState().get();
    boolean uninit = "uninitialized".equals(state);
    boolean none = "none".equals(state);
    emptyCards.getChildren().clear();
    if (!uninit && !none) {
      emptyCards.setVisible(false);
      emptyCards.setManaged(false);
      return;
    }
    emptyCards.setVisible(true);
    emptyCards.setManaged(true);
    Label title = tr.label(uninit ? "当前项目尚未初始化看板" : "暂无项目");
    title.getStyleClass().add("empty-title");
    Label body = tr.label(uninit
        ? "将在项目根 agent-team-board/ 创建数据目录：条目文档在 data/ 随代码进 git，运行数据在 runtime/ 本地留存不提交。"
        : "初始化一个项目目录，或导入已有看板数据的项目；移出过的项目可随时重新导入。");
    body.setWrapText(true);
    body.getStyleClass().add("muted");
    body.setMaxWidth(420);
    body.setTextAlignment(javafx.scene.text.TextAlignment.CENTER);
    Button action = tr.button(uninit ? "初始化" : "管理项目");
    action.getStyleClass().add("primary");
    action.setOnAction(e -> {
      if (uninit) {
        shellVm.initCurrentProject(vm.projectRoot() == null ? "" : vm.projectRoot().toString());
      } else {
        shellVm.openPanel();
      }
    });
    VBox card = new VBox(10, title, body, action);
    card.setAlignment(Pos.CENTER);
    card.getStyleClass().add("detail-surface");
    card.setPadding(new Insets(24));
    card.setMaxWidth(480);
    emptyCards.getChildren().add(card);
  }

  /** 左侧档位栏（对齐 Web 生产版左缘纵向筛选栏）。 */
  private VBox buildLanes() {
    lanesPane.setPadding(new Insets(0, 0, 0, 0));
    VBox.setVgrow(lanesPane, Priority.ALWAYS);

    lanesBox = new VBox(lanesPane);
    lanesBox.setPrefWidth(64);
    lanesBox.setMinWidth(64);
    lanesBox.setPadding(new Insets(14, 10, 14, 10));
    lanesBox.getStyleClass().add("lanes");
    return lanesBox;
  }

  /** 批量操作行（对齐 Web 版 REQ-20260908-027：按当前档收窄——只显示/只作用于当前档操作；
   *  全选/全不选（BUG-20260909-002 清空选择统一走全不选）。 */
  private HBox buildBatchBar() {
    Button selectAll = tr.button("全选");
    selectAll.getStyleClass().add("compact");
    selectAll.disableProperty().bind(vm.writesAllowed().not());
    selectAll.setOnAction(e -> vm.selectAllChecks());
    Button selectNone = tr.button("全不选");
    selectNone.getStyleClass().add("compact");
    selectNone.disableProperty().bind(vm.writesAllowed().not());
    selectNone.setOnAction(e -> vm.deselectChecks());
    Button acceptAll = tr.button("批量接受");
    acceptAll.getStyleClass().add("compact");
    acceptAll.disableProperty().bind(vm.writesAllowed().not());
    acceptAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.ACCEPT));
    Button planAll = tr.button("批量移入计划");
    planAll.getStyleClass().add("compact");
    planAll.disableProperty().bind(vm.writesAllowed().not());
    planAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.PLAN));
    Button rejectAll = tr.button("驳回待接受");
    rejectAll.getStyleClass().add("compact");
    rejectAll.disableProperty().bind(vm.writesAllowed().not());
    rejectAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.REJECT_ACCEPT));
    Button unplanAll = tr.button("批量移出计划");
    unplanAll.getStyleClass().add("compact");
    unplanAll.disableProperty().bind(vm.writesAllowed().not());
    unplanAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.UNPLAN));
    HBox bar = new HBox(8, selectAll, selectNone, acceptAll, planAll, rejectAll, unplanAll,
        truncationLabel);
    bar.setPadding(new Insets(8, 12, 10, 12));
    bar.getStyleClass().add("batch-bar");
    bar.getProperties().put("byLane", Map.of(
        "submitted", List.of(selectAll, selectNone, acceptAll),
        "accepted", List.of(selectAll, selectNone, planAll, rejectAll),
        "planned", List.of(selectAll, selectNone, unplanAll)));
    renderBatchBar(bar);
    return bar;
  }

  /** 批量行按当前档收窄：非本档操作按钮隐藏（REQ-20260908-027；无操作档仅全不选清理）。 */
  @SuppressWarnings("unchecked")
  private void renderBatchBar(HBox bar) {
    Map<String, List<Button>> byLane = (Map<String, List<Button>>) bar.getProperties().get("byLane");
    List<Button> visible = byLane.getOrDefault(vm.activeLane().get(), List.of());
    for (javafx.scene.Node child : bar.getChildren()) {
      if (child instanceof Button button) {
        boolean show = visible.contains(button);
        button.setManaged(show);
        button.setVisible(show);
      }
    }
  }

  /** 中列：搜索整行（范围提示随模块）+ 反馈条 + 文档命中清单 + 排序/清空 + 卡片列表 + 批量行。 */
  private VBox buildCenter() {
    searchField.promptTextProperty().bind(tr.bind("搜索编号 / 标题 / 描述 / 文档内容"));
    searchField.setMaxWidth(Double.MAX_VALUE);

    // 搜索反馈条（REQ-20260906-015：命中条目 N 项 / 当前档可见 M 项；文档命中超限标注）
    Label feedback = new Label();
    feedback.getStyleClass().add("muted");
    feedback.setWrapText(true);
    feedback.textProperty().bind(Bindings.createStringBinding(() -> {
      String text = vm.searchFeedback().get();
      if (text.isEmpty()) {
        return "";
      }
      return vm.docsTruncated().get() ? text + tr.t("（文档命中超过 50 条，已截断）") : text;
    }, vm.searchFeedback(), vm.docsTruncated(), tr.language()));
    feedback.managedProperty().bind(feedback.visibleProperty());
    feedback.visibleProperty().bind(vm.searchFeedback().isEmpty().not());

    // 文档内容命中清单（点击定位条目与命中文档；REQ-20260906-015 docs 部分）
    ListView<board.core.DocSearch.DocHit> docsList = new ListView<>();
    docsList.getStyleClass().add("card-list");
    docsList.setPrefHeight(96);
    docsList.setCellFactory(view -> new ListCell<board.core.DocSearch.DocHit>() {
      @Override
      protected void updateItem(board.core.DocSearch.DocHit hit, boolean empty) {
        super.updateItem(hit, empty);
        setText(empty || hit == null ? null
            : hit.id() + " · " + hit.name() + ":" + hit.line() + " — " + hit.text());
      }
    });
    docsList.setItems(FXCollections.observableArrayList());
    vm.docsHits().addListener((javafx.collections.ListChangeListener<board.core.DocSearch.DocHit>) change ->
        docsList.setItems(FXCollections.observableArrayList(vm.docsHits())));
    docsList.setOnMouseClicked(e -> {
      board.core.DocSearch.DocHit hit = docsList.getSelectionModel().getSelectedItem();
      if (hit != null) {
        vm.openDocHit(hit);
      }
    });
    docsList.managedProperty().bind(docsList.visibleProperty());
    docsList.visibleProperty().bind(Bindings.createBooleanBinding(
        () -> !vm.docsHits().isEmpty(), vm.docsHits()));

    sortBox.setMaxWidth(Double.MAX_VALUE);
    HBox.setHgrow(sortBox, Priority.ALWAYS);
    Button clear = tr.button("清空搜索");
    clear.setOnAction(e -> {
      searchField.clear();
      vm.clearSearch();
      searchField.requestFocus();
    });
    HBox sortRow = new HBox(8, sortBox, clear);

    VBox tools = new VBox(8, searchField, feedback, docsList, sortRow);
    tools.getStyleClass().add("tools");

    itemList.getStyleClass().add("card-list");
    VBox.setVgrow(itemList, Priority.ALWAYS);
    batchBar = buildBatchBar();
    vm.activeLane().addListener((obs, old, now) -> renderBatchBar(batchBar));
    VBox box = new VBox(tools, itemList, batchBar);
    box.getStyleClass().add("list-col");
    box.setPrefWidth(330);
    return box;
  }

  /** 右侧新建抽屉：目标项目条 + 表单 + 错误行，随 vm.formVisible 滑入滑出。 */
  private VBox buildDrawer(DetailPane detail) {
    Label heading = tr.label("新建条目");
    heading.getStyleClass().add("drawer-heading");
    bannerTitle.getStyleClass().add("field-label");
    bannerProjectLabel.getStyleClass().add("muted");
    bannerProjectLabel.setWrapText(true);
    bannerFlashLabel.getStyleClass().add("warn-text");
    bannerBox.getChildren().addAll(bannerTitle, bannerProjectLabel, bannerFlashLabel);
    bannerBox.setPadding(new Insets(8));
    bannerBox.getStyleClass().add("detail-surface");
    submitNote.getStyleClass().add("muted");
    VBox drawer = new VBox(10, heading, bannerBox, detail.formNode(), submitNote, detail.formErrorNode());
    drawer.getStyleClass().add("drawer");
    drawer.setMaxWidth(490);
    drawer.visibleProperty().bind(vm.formVisible());
    drawer.managedProperty().bind(vm.formVisible());
    return drawer;
  }

  /** 底部状态栏：错误/冲突/过期提示 + 轮询指示（● 在线自动刷新 / ○ 刷新失败保留旧数据）+ 重试。 */
  private HBox buildStatusBar() {
    Label notice = new Label();
    notice.textProperty().bind(Bindings.createStringBinding(() -> {
      String error = vm.error().get();
      if (!error.isBlank()) {
        return tr.t(error);
      }
      String conflict = vm.conflictNotice().get();
      if (!conflict.isBlank()) {
        return tr.t(conflict);
      }
      String stale = vm.staleNotice().get();
      if (!stale.isBlank()) {
        // 分段翻译：异常文本为动态内容，词典整句匹配不覆盖（未命中保持原文）
        int split = stale.lastIndexOf("（已保留上次数据，可重试）");
        if (split > 0) {
          return tr.t("刷新失败：") + stale.substring("刷新失败：".length(), split)
              + tr.t("（已保留上次数据，可重试）");
        }
        return stale;
      }
      if (vm.busy().get()) {
        return tr.t("处理中…（不阻塞窗口，重复提交已禁用）");
      }
      return tr.t("选择条目查看详情，或新建一个需求。");
    }, vm.error(), vm.conflictNotice(), vm.staleNotice(), vm.busy(), tr.language()));
    javafx.beans.value.ChangeListener<String> restyle = (obs, was, now) -> {
      boolean hasError = !vm.error().get().isBlank();
      boolean hasConflict = !vm.conflictNotice().get().isBlank();
      boolean stale = !vm.staleNotice().get().isBlank();
      notice.getStyleClass().removeAll("notice", "error-text", "warn-text");
      notice.getStyleClass().add(hasError ? "error-text" : hasConflict || stale ? "warn-text" : "notice");
    };
    vm.error().addListener(restyle);
    vm.conflictNotice().addListener(restyle);
    vm.staleNotice().addListener(restyle);
    restyle.changed(null, null, null);
    truncationLabel.getStyleClass().add("muted");

    pollDot.getStyleClass().add("muted");
    pollDot.textProperty().bind(Bindings.createStringBinding(() -> vm.pollOk().get() ? "●" : "○",
        vm.pollOk(), tr.language()));
    pollDot.tooltipProperty().bind(Bindings.createObjectBinding(() -> new Tooltip(vm.pollOk().get()
        ? tr.t("实时刷新：每 2 秒自动读取最新数据") : tr.t("刷新失败：已保留上次数据，可重试")), vm.pollOk(),
        tr.language()));

    Button retry = tr.button("重试");
    retry.getStyleClass().add("compact");
    retry.disableProperty().bind(vm.busy());
    retry.setOnAction(e -> vm.refreshBoard());
    Region spring = new Region();
    HBox.setHgrow(spring, Priority.ALWAYS);
    HBox bar = new HBox(12, notice, truncationLabel, spring, pollDot, retry);
    bar.setPadding(new Insets(10, 20, 10, 20));
    bar.setAlignment(Pos.CENTER_LEFT);
    bar.getStyleClass().addAll("surface-bar", "bottom");
    return bar;
  }

  // ---------- 快捷键（REQ-20260910-007：只触发现有界面入口，输入态守卫） ----------

  private void installShortcuts(Scene scene) {
    scene.addEventFilter(KeyEvent.KEY_PRESSED, e -> {
      if (e.isControlDown() || e.isMetaDown() || e.isAltDown() || e.isShortcutDown()) {
        return; // 组合键保留默认行为
      }
      if (e.getCode() == KeyCode.ESCAPE) {
        if (closeTopLayer()) {
          e.consume();
        }
        return;
      }
      if (e.getCode() == KeyCode.LEFT || e.getCode() == KeyCode.RIGHT) {
        if (navDetail(e.getCode() == KeyCode.LEFT ? -1 : 1)) {
          e.consume();
        }
        return;
      }
      if (e.getCode() == KeyCode.SLASH && !typing() && !panelOpen()) {
        focusModuleSearch();
        e.consume();
      }
    });
    scene.addEventFilter(KeyEvent.KEY_TYPED, e -> {
      if ("?".equals(e.getCharacter()) && !typing() && !panelOpen()) {
        showShortcutHelp();
        e.consume();
      }
    });
  }

  private boolean typing() {
    javafx.scene.Node focus = sceneFocus();
    return focus instanceof javafx.scene.control.TextInputControl
        || focus instanceof ComboBox;
  }

  private javafx.scene.Node sceneFocus() {
    return reqTab.getScene() == null ? null : reqTab.getScene().getFocusOwner();
  }

  private boolean panelOpen() {
    return shellVm.panelVisible().get() || shellVm.globalVisible().get() || vm.formVisible().get();
  }

  /** Esc 分层关闭（一次一层）：项目面板 → 全局面板 → 新建抽屉。 */
  private boolean closeTopLayer() {
    if (shellVm.panelVisible().get()) {
      shellVm.closePanel();
      return true;
    }
    if (shellVm.globalVisible().get()) {
      shellVm.closeGlobal();
      return true;
    }
    if (vm.formVisible().get()) {
      vm.cancelCreate();
      return true;
    }
    return false;
  }

  /** ←/→ 相邻条目导航（同状态冻结范围，边界停止；对齐浏览器 drawerNeighbors 口径）。 */
  private boolean navDetail(int delta) {
    if (typing() || panelOpen() || reqTab.getScene() == null || cmdTab.isSelected()) {
      return false;
    }
    if (vm.selectedItem().get() == null) {
      return false;
    }
    return delta < 0 ? vm.navPrev() : vm.navNext();
  }

  /** / 聚焦当前模块搜索框。 */
  private void focusModuleSearch() {
    if (cmdTab.isSelected()) {
      commandsPane.focusSearch();
    } else {
      searchField.requestFocus();
    }
  }

  /** 快捷键帮助（按键 / 操作 / 生效条件 + 注记；重复按键不叠加）。 */
  private void showShortcutHelp() {
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.titleProperty().bind(tr.bind("快捷键"));
    dialog.getDialogPane().getButtonTypes().add(ButtonType.CLOSE);
    Label head = tr.label("快捷键");
    head.getStyleClass().add("drawer-heading");
    Label note = tr.label("输入框、文本域、下拉选择及输入法组合输入期间不触发以上快捷键；"
        + "带 Ctrl / ⌘ / Alt 的组合键保留默认行为。快捷键只触发现有界面入口，"
        + "不直接接受、计划、删除条目或启动批量任务。");
    note.setWrapText(true);
    note.getStyleClass().add("muted");
    note.setMaxWidth(460);
    String[][] rows = {
        {"/", "聚焦当前模块搜索框", "无弹窗且焦点不在可编辑区域"},
        {"?", "打开本快捷键帮助", "焦点不在可编辑区域且无其他弹窗"},
        {"← / →", "当前筛选列表中上一条 / 下一条详情", "详情已打开、非输入态；边界停止，不循环"},
        {"Esc", "关闭最上层可关闭面板", "一次只关一层；关闭后恢复至打开入口"},
        {"Tab / Shift+Tab", "顺序移动焦点", "沿用原生顺序"},
    };
    VBox body = new VBox(8);
    for (String[] row : rows) {
      Label line = new Label(row[0] + "    " + tr.t(row[1]) + "    （" + tr.t(row[2]) + "）");
      line.setWrapText(true);
      body.getChildren().add(line);
    }
    body.getChildren().add(note);
    dialog.getDialogPane().setContent(new javafx.scene.control.ScrollPane(body));
    dialog.getDialogPane().setPrefWidth(560);
    DetailPane.applyTheme(dialog);
    dialog.showAndWait();
  }

  /** 档位 chips（对齐 Web 生产版 filter-chip 竖排：汉字直立自上而下、计数尾随）。 */
  private void renderLanes() {
    lanesPane.getChildren().clear();
    javafx.scene.control.ScrollPane strip = null;
    HBox stripRow = null;
    if (narrowMode) {
      stripRow = new HBox(6);
      stripRow.setAlignment(Pos.CENTER_LEFT);
      strip = new javafx.scene.control.ScrollPane(stripRow);
      strip.getStyleClass().add("lane-strip");
      strip.setHbarPolicy(javafx.scene.control.ScrollPane.ScrollBarPolicy.AS_NEEDED);
      strip.setVbarPolicy(javafx.scene.control.ScrollPane.ScrollBarPolicy.NEVER);
      strip.setFitToHeight(true);
      strip.setFitToWidth(false);
      strip.setPrefHeight(112);
      lanesPane.getChildren().add(strip);
    }
    for (Lanes.LabelCount count : vm.laneCounts()) {
      Label vertical = new Label(verticalText(count.label(), count.count()));
      vertical.setTextAlignment(javafx.scene.text.TextAlignment.CENTER);
      vertical.getStyleClass().add("lane-vertical");
      ToggleButton chip = new ToggleButton();
      chip.setGraphic(vertical);
      chip.setContentDisplay(ContentDisplay.GRAPHIC_ONLY);
      chip.setMinWidth(44);
      chip.setMaxWidth(44);
      chip.setSelected(count.active());
      chip.setTooltip(new Tooltip(Lanes.hint(count.key())));
      chip.setOnAction(e -> vm.setLane(count.key()));
      if (narrowMode) {
        stripRow.getChildren().add(chip);
      } else {
        lanesPane.getChildren().add(chip);
      }
    }
  }

  /** 竖排文字：逐字一行 + 计数尾随。 */
  private static String verticalText(String label, long count) {
    return String.join("\n", label.split("")) + "\n" + count;
  }

  /** 布局模式（去抖后按稳定宽度应用）：宽窗三栏横排；窄窗纵向堆叠。 */
  private void applyLayoutMode(double width) {
    boolean narrow = width < 860;
    if (narrow == narrowMode) {
      return;
    }
    narrowMode = narrow;
    split.setOrientation(narrow ? Orientation.VERTICAL : Orientation.HORIZONTAL);
    lanesBox.getStyleClass().remove("narrow");
    if (narrow) {
      lanesBox.getStyleClass().add("narrow");
    }
    renderLanes();
  }

  /** 批量操作逐项结果弹窗（vm.batchReport 变更时触发）。 */
  private void showBatchReport(String report) {
    javafx.scene.control.Alert alert = new javafx.scene.control.Alert(
        javafx.scene.control.Alert.AlertType.INFORMATION);
    alert.titleProperty().bind(tr.bind("批量操作结果"));
    alert.setHeaderText(null);
    javafx.scene.control.TextArea area = new javafx.scene.control.TextArea(tr.tLines(report));
    area.setEditable(false);
    area.setWrapText(true);
    area.setPrefRowCount(10);
    alert.getDialogPane().setContent(area);
    alert.getDialogPane().getButtonTypes().add(javafx.scene.control.ButtonType.CLOSE);
    DetailPane.applyTheme(alert);
    alert.showAndWait();
  }

  private static String sortKeyOf(String label) {
    List<String> labels = List.of("最新更新", "最早更新", "最新创建", "最早创建", "单号");
    List<String> keys = List.of("updated-desc", "updated-asc", "created-desc", "created-asc", "id-asc");
    int index = labels.indexOf(label);
    return index < 0 ? "updated-desc" : keys.get(index);
  }

  /** 列表卡片（原型 .card）：元信息行（勾选框+编号+图标组）／标题／元信息行（档位+徽标+更新时间）。 */
  private static final class ItemCell extends ListCell<BoardItem> {

    private final BoardViewModel vm;
    private final DetailPane detail;
    private final Tr tr;
    private final VBox card = new VBox(6);
    private final CheckBox check = new CheckBox();
    private final Label id = new Label();
    private final Button copyBtn = iconButton("⧉", "复制单号");
    private final Button acceptBtn = iconButton("✓", "接受（仅待接受）");
    private final Button editBtn = iconButton("✎", "编辑标题与描述（仅待接受）");
    private final Button deleteBtn = iconButton("🗑", "删除（仅待接受，不可恢复）");
    private final Label title = new Label();
    private final Label lane = new Label();
    private final Label bugs = new Label();
    private final Label time = new Label();
    private BoardItem current;

    private static Button iconButton(String glyph, String tip) {
      Button button = new Button(glyph);
      button.getStyleClass().addAll("compact", "icon-act");
      button.setTooltip(new Tooltip(tip));
      return button;
    }

    ItemCell(BoardViewModel vm, DetailPane detail, Tr tr) {
      this.vm = vm;
      this.detail = detail;
      this.tr = tr;
      // 类型不单独展示（与 Web 版一致）：单号前缀 REQ-/BUG- 已表义
      HBox icons = new HBox(4, copyBtn, acceptBtn, editBtn, deleteBtn);
      Region spring = new Region();
      HBox.setHgrow(spring, Priority.ALWAYS);
      HBox topRow = new HBox(8, check, id, spring, icons);
      topRow.getStyleClass().add("meta-row");
      title.getStyleClass().add("card-title");
      title.setWrapText(true);
      Region spring2 = new Region();
      HBox.setHgrow(spring2, Priority.ALWAYS);
      HBox bottomRow = new HBox(8, lane, bugs, spring2, time);
      bottomRow.getStyleClass().add("meta-row");
      card.getChildren().addAll(topRow, title, bottomRow);
      card.prefWidthProperty().bind(widthProperty().subtract(28));
      check.setOnAction(e -> {
        String itemId = id.getText();
        if (check.isSelected()) {
          vm.batchChecks().add(itemId);
        } else {
          vm.batchChecks().remove(itemId);
        }
      });
      copyBtn.setOnAction(e -> {
        javafx.scene.input.ClipboardContent content = new javafx.scene.input.ClipboardContent();
        content.putString(id.getText());
        javafx.scene.input.Clipboard.getSystemClipboard().setContent(content);
      });
      // 先选中再执行：详情面板与 vm 状态随选中联动，操作语义与详情页一致
      acceptBtn.setOnAction(e -> {
        selectCurrent();
        vm.transition("accepted", false);
      });
      editBtn.setOnAction(e -> {
        selectCurrent();
        detail.runEdit();
      });
      deleteBtn.setOnAction(e -> {
        selectCurrent();
        detail.runDelete();
      });
    }

    private void selectCurrent() {
      getListView().getSelectionModel().select(current);
    }

    @Override
    protected void updateItem(BoardItem item, boolean empty) {
      super.updateItem(item, empty);
      if (empty || item == null) {
        current = null;
        setText(null);
        setGraphic(null);
        return;
      }
      current = item;
      boolean batchable = !vm.batchOpsForLane().isEmpty() && vm.writesAllowed().get();
      boolean submitted = "submitted".equals(item.status());
      boolean actsVisible = submitted && vm.writesAllowed().get();
      check.setVisible(batchable);
      check.setManaged(batchable);
      check.setSelected(vm.batchChecks().contains(item.id()));
      acceptBtn.setManaged(actsVisible);
      acceptBtn.setVisible(actsVisible);
      editBtn.setManaged(actsVisible);
      editBtn.setVisible(actsVisible);
      deleteBtn.setManaged(actsVisible);
      deleteBtn.setVisible(actsVisible);
      id.setText(item.id());
      title.setText(item.title());
      lane.setText(Lanes.label(Lanes.laneOf(item.toStatus())) + badgesOf(item));
      // 下属 Bug 概要（需求行内「🛠 N（未完成 M）」；Bug 行不显示）
      bugs.setText(item.bugCount() > 0
          ? "🛠 " + item.bugCount()
              + (item.openBugCount() > 0 ? "（" + tr.t("未完成") + " " + item.openBugCount() + "）" : "")
          : "");
      time.setText("更新 " + shortTime(item.updatedAt()));
      setText(null);
      setGraphic(card);
      // 完善徽标悬停提示（REQ-20260908-020 三态；跳转任务面板归任务模块批次）
      board.core.RefineStates.Badge badge =
          board.core.RefineStates.badge(item.status(), item.refineState());
      if (badge != null) {
        lane.setTooltip(new Tooltip(tr.t(badge.hint())));
      } else {
        lane.setTooltip(null);
      }
    }

    /** ISO 时间戳截短为「MM-dd HH:mm」。 */
    private static String shortTime(Object at) {
      String s = String.valueOf(at);
      return s.length() >= 16 ? s.substring(5, 16).replace('T', ' ') : s;
    }

    private String badgesOf(BoardItem item) {
      String badges = "";
      if (item.holdBadge() != null) {
        badges = badges + " ⚠待决" + item.holdBadge().unanswered();
      }
      // 完善徽标三态中文文案（REQ-20260908-020：仅已接受档展示；非 accepted 不显示）
      board.core.RefineStates.Badge refine = board.core.RefineStates.badge(item.status(), item.refineState());
      if (refine != null) {
        badges = badges + " ·" + tr.t(refine.label());
      }
      if (item.agentCompletedAt() != null) {
        badges = badges + " ·已上报";
      }
      return badges;
    }
  }

  @Override
  public void stop() {
    poll.stop();
    worker.shutdown();
  }
}
