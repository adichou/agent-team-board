package board.ui;

import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardPaths;
import board.core.BoardService;
import board.core.CliRegistry;
import board.core.CliRunner;
import board.core.Discussions;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.Lanes;
import board.core.ProjectRegistry;
import board.vm.BoardViewModel;
import board.vm.CommandsViewModel;
import java.nio.file.Path;
import java.util.List;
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
import javafx.scene.control.CheckBox;
import javafx.scene.control.ComboBox;
import javafx.scene.control.ContentDisplay;
import javafx.scene.control.Label;
import javafx.scene.control.ListCell;
import javafx.scene.control.ListView;
import javafx.scene.control.SplitPane;
import javafx.scene.control.TextField;
import javafx.scene.control.ToggleButton;
import javafx.scene.control.Tooltip;
import javafx.scene.layout.BorderPane;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;
import javafx.scene.layout.StackPane;
import javafx.scene.layout.VBox;
import javafx.stage.Stage;

/**
 * 需求管理主窗口（REQ-20261023-001 首期）。
 * 视图层只做布线与绑定——业务分支一律在 board.core / board.vm（JaCoCo 门禁范围）。
 * 布局严格对齐条目 ui-demo.html 浏览器原型：顶栏（标题块/项目/刷新/新建）；
 * 主体三栏——左侧档位竖排侧栏、中间搜索+卡片列表、右侧详情；新建表单为右侧滑入抽屉；
 * 底部状态栏。窄窗三栏纵向堆叠。
 */
public final class App extends Application {

  private BoardViewModel vm;
  private ExecutorService worker;
  private final ListView<BoardItem> itemList = new ListView<>();
  private final TextField searchField = new TextField();
  private final ComboBox<String> sortBox = new ComboBox<>(
      FXCollections.observableArrayList("最新更新", "最早更新", "最新创建", "最早创建", "单号"));
  private final VBox lanesPane = new VBox(4);
  private final Label truncationLabel = new Label();
  private SplitPane split;
  private VBox lanesBox;
  private boolean narrowMode;
  // 模块导航（REQ-20261023-003 分轮迁移：已实现模块才出现页签，不新增空页签）
  private CommandsViewModel cmdVm;
  private StackPane boardPane;
  private javafx.scene.Node commandsRoot;
  private Label moduleSuffix = new Label("／需求");
  private ToggleButton reqTab = new ToggleButton("需求");
  private ToggleButton cmdTab = new ToggleButton("命令");
  // 窗口宽度去抖：启动布局/拖拽过程中的瞬时宽度不触发横竖切换
  private final javafx.animation.PauseTransition resizeDebounce =
      new javafx.animation.PauseTransition(javafx.util.Duration.millis(150));

  @Override
  public void start(Stage stage) {
    worker = Executors.newSingleThreadExecutor(r -> {
      Thread thread = new Thread(r, "atb-board-worker");
      thread.setDaemon(true);
      return thread;
    });
    ItemRepo items = new ItemRepo(java.time.Clock.systemUTC(), new HoldStore(java.time.Clock.systemUTC()));
    vm = new BoardViewModel(
        new BoardViewModel.ServiceBundle(new BoardService(), items, new HoldStore(java.time.Clock.systemUTC()),
            new GitTrail(), new Discussions(java.time.Clock.systemUTC()),
            new ProjectRegistry(ProjectRegistry.defaultRegistryFile())),
        worker, Platform::runLater);

    DetailPane detail = new DetailPane(vm);

    // 命令模块（REQ-20261023-003 本轮批次）：同一项目上下文，独立视图模型
    cmdVm = new CommandsViewModel(new CliRegistry(), new CliRunner(), worker, Platform::runLater,
        java.time.Clock.systemDefaultZone());
    commandsRoot = new CommandsPane(cmdVm).node();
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

    // 主体白卡（原型 main：圆角白底 + 1px 边框，四周留灰底边距）；圆角经 clip 裁剪内容
    VBox card = new VBox(split);
    card.getStyleClass().add("board-card");
    javafx.scene.shape.Rectangle clip = new javafx.scene.shape.Rectangle();
    clip.widthProperty().bind(card.widthProperty());
    clip.heightProperty().bind(card.heightProperty());
    clip.setArcWidth(14);
    clip.setArcHeight(14);
    card.setClip(clip);
    VBox.setVgrow(split, Priority.ALWAYS);

    // 新建表单抽屉：悬浮在白卡右上（原型 #editor 右侧滑入面板）
    VBox drawer = buildDrawer(detail);
    boardPane = new StackPane(card, drawer);
    boardPane.setPadding(new Insets(0, 16, 16, 16));
    StackPane.setAlignment(drawer, Pos.CENTER_RIGHT);
    StackPane.setMargin(drawer, new Insets(0, 10, 10, 0));
    root.setCenter(boardPane);
    root.setBottom(buildStatusBar());

    itemList.setCellFactory(view -> new ItemCell(vm, detail));
    // 批量逐项结果：报告更新即弹结果清单（成功/失败逐行）
    vm.batchReport().addListener((obs, old, now) -> {
      if (now != null && !now.isBlank()) {
        showBatchReport(now);
      }
    });
    itemList.getSelectionModel().selectedItemProperty().addListener((obs, old, now) -> {
      if (now != null) {
        vm.select(now);
      }
    });
    vm.visibleItems().addListener((javafx.collections.ListChangeListener<BoardItem>) change ->
        itemList.setItems(FXCollections.observableArrayList(vm.visibleItems())));
    vm.laneCounts().addListener((javafx.collections.ListChangeListener<Lanes.LabelCount>) change -> renderLanes());
    searchField.textProperty().addListener((obs, old, now) -> vm.setSearch(now));
    sortBox.getSelectionModel().select(0);
    sortBox.valueProperty().addListener((obs, old, now) -> vm.setSort(sortKeyOf(now)));
    truncationLabel.textProperty().bind(vm.truncationNotice());
    renderLanes();
    itemList.setItems(FXCollections.observableArrayList(vm.visibleItems()));

    Scene scene = new Scene(root, 1280, 800);
    UiTheme.apply(scene);
    stage.setTitle("Agent Team Board");
    stage.setScene(scene);
    stage.show();
    openDefaultProject();
    scene.widthProperty().addListener((obs, old, now) -> resizeDebounce.playFromStart());
    resizeDebounce.setOnFinished(e -> applyLayoutMode(scene.getWidth()));
    applyLayoutMode(scene.getWidth());
  }

  private void openDefaultProject() {
    Path def = new ProjectRegistry(ProjectRegistry.defaultRegistryFile())
        .defaultProjectRoot(Path.of(System.getProperty("user.dir")));
    vm.openProject(def);
    syncCommandsProject(def);
  }

  /** 模块切换：主体换为对应模块视图（项目上下文共享，后进入的模块沿用当前项目）。 */
  private void showModule(String module) {
    boolean commands = "cmd".equals(module);
    moduleSuffix.setText(commands ? "／命令" : "／需求");
    reqTab.setSelected(!commands);
    cmdTab.setSelected(commands);
    BorderPane root = (BorderPane) reqTab.getScene().getRoot();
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

  /** 顶栏（原型 header）：ATB ／模块 大标题块 ｜ 模块页签 ｜ 当前项目块 ｜ 刷新 / 深浅色 / 新建（主按钮）。 */
  private HBox buildTopBar() {
    Label atb = new Label("ATB");
    atb.getStyleClass().add("app-title");
    moduleSuffix.getStyleClass().add("title-suffix");
    HBox titleRow = new HBox(4, atb, moduleSuffix);
    titleRow.setAlignment(Pos.BASELINE_LEFT);
    Label sub = new Label("Agent Team Board 桌面端");
    sub.getStyleClass().add("app-subtitle");
    VBox titleBlock = new VBox(1, titleRow, sub);

    // 模块页签：仅列已实现模块（REQ-20261023-003 分轮迁移，不新增空页签）
    javafx.scene.control.ToggleGroup modules = new javafx.scene.control.ToggleGroup();
    reqTab.setToggleGroup(modules);
    cmdTab.setToggleGroup(modules);
    reqTab.getStyleClass().add("compact");
    cmdTab.getStyleClass().add("compact");
    reqTab.setSelected(true);
    HBox moduleTabs = new HBox(6, reqTab, cmdTab);
    moduleTabs.setAlignment(Pos.CENTER_LEFT);
    reqTab.setOnAction(e -> showModule("req"));
    cmdTab.setOnAction(e -> showModule("cmd"));

    Button choose = new Button("选择项目…");
    choose.getStyleClass().add("compact");
    choose.setOnAction(e -> {
      javafx.stage.DirectoryChooser chooser = new javafx.stage.DirectoryChooser();
      chooser.setTitle("选择本地项目根目录");
      java.io.File dir = chooser.showDialog(choose.getScene().getWindow());
      if (dir != null) {
        vm.openProject(dir.toPath());
      }
    });
    Label projectLabel = new Label("当前项目");
    projectLabel.getStyleClass().add("field-label");
    Label state = new Label();
    state.textProperty().bind(Bindings.concat(vm.projectPathLabel(), "（", vm.projectState(), "）"));
    state.getStyleClass().add("muted");
    state.setTextOverrun(javafx.scene.control.OverrunStyle.ELLIPSIS);
    state.setMaxWidth(330);
    VBox projectBlock = new VBox(4, new HBox(8, projectLabel, choose), state);

    Button refresh = new Button("↻ 刷新");
    refresh.disableProperty().bind(vm.busy());
    refresh.setOnAction(e -> vm.refreshBoard());
    Button skin = new Button("皮肤: 原型");
    skin.getStyleClass().add("compact");
    skin.setOnAction(e -> {
      Scene scene = skin.getScene();
      if (scene != null) {
        skin.setText("皮肤: " + UiTheme.toggleFamily(scene));
      }
    });
    Button theme = new Button("深色");
    theme.setOnAction(e -> {
      Scene scene = theme.getScene();
      if (scene != null) {
        theme.setText(UiTheme.toggleMode(scene) ? "浅色" : "深色");
      }
    });
    Button create = new Button("＋ 新建条目");
    create.getStyleClass().add("primary");
    create.disableProperty().bind(vm.writesAllowed().not());
    create.setOnAction(e -> vm.startCreate());

    Region spring = new Region();
    HBox.setHgrow(spring, Priority.ALWAYS);
    HBox top = new HBox(16, titleBlock, moduleTabs, spring, projectBlock, refresh, skin, theme, create);
    top.setPadding(new Insets(14, 20, 14, 20));
    top.setAlignment(Pos.CENTER_LEFT);
    top.getStyleClass().add("surface-bar");
    return top;
  }

  /** 左侧档位栏（对齐 Web 生产版左缘纵向筛选栏，REQ-20260910-012）：
   *  64px 窄栏，档位竖排文字（汉字直立自上而下、计数尾随），无标题。
   *  批量按钮不放这里——对齐 Web 版放条目区域底部（buildCenter）。 */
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

  /** 批量操作行（对齐 Web 版：位于条目区域底部，作用于当前档位内勾选条目）。 */
  private HBox buildBatchBar() {
    Button acceptAll = new Button("批量接受");
    acceptAll.getStyleClass().add("compact");
    acceptAll.disableProperty().bind(vm.writesAllowed().not());
    acceptAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.ACCEPT));
    Button planAll = new Button("批量移入计划");
    planAll.getStyleClass().add("compact");
    planAll.disableProperty().bind(vm.writesAllowed().not());
    planAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.PLAN));
    Button unplanAll = new Button("批量移出计划");
    unplanAll.getStyleClass().add("compact");
    unplanAll.disableProperty().bind(vm.writesAllowed().not());
    unplanAll.setOnAction(e -> vm.batchOp(BatchOperations.Op.UNPLAN));
    HBox bar = new HBox(8, acceptAll, planAll, unplanAll, truncationLabel);
    bar.setPadding(new Insets(8, 12, 10, 12));
    bar.getStyleClass().add("batch-bar");
    return bar;
  }

  /** 中列（原型 .list/.tools）：搜索整行 + 排序/清空一行 + 卡片列表 + 批量行。 */
  private VBox buildCenter() {
    searchField.setPromptText("搜索编号 / 标题 / 描述");
    searchField.setMaxWidth(Double.MAX_VALUE);

    sortBox.setMaxWidth(Double.MAX_VALUE);
    HBox.setHgrow(sortBox, Priority.ALWAYS);
    Button clear = new Button("清空搜索");
    clear.setOnAction(e -> {
      searchField.clear();
      vm.clearSearch();
    });
    HBox sortRow = new HBox(8, sortBox, clear);

    VBox tools = new VBox(8, searchField, sortRow);
    tools.getStyleClass().add("tools");

    itemList.getStyleClass().add("card-list");
    VBox.setVgrow(itemList, Priority.ALWAYS);
    VBox box = new VBox(tools, itemList, buildBatchBar());
    box.getStyleClass().add("list-col");
    box.setPrefWidth(330);
    return box;
  }

  /** 右侧新建抽屉（原型 #editor）：标题 + 表单 + 错误行，随 vm.formVisible 滑入滑出。 */
  private VBox buildDrawer(DetailPane detail) {
    Label heading = new Label("新建条目");
    heading.getStyleClass().add("drawer-heading");
    VBox drawer = new VBox(12, heading, detail.formNode(), detail.formErrorNode());
    drawer.getStyleClass().add("drawer");
    drawer.setMaxWidth(490);
    drawer.visibleProperty().bind(vm.formVisible());
    drawer.managedProperty().bind(vm.formVisible());
    return drawer;
  }

  /** 底部状态栏：中性面（与顶栏同底色 + 顶部细线，人工调整 2026-10-23，不再用 tint 底）；
   *  文案默认 muted 灰，错误红 / 冲突黄按内容切换语义色。 */
  private HBox buildStatusBar() {
    Label notice = new Label();
    notice.textProperty().bind(Bindings.createStringBinding(() -> {
      String error = vm.error().get();
      String conflict = vm.conflictNotice().get();
      if (!error.isBlank()) {
        return error;
      }
      if (!conflict.isBlank()) {
        return conflict;
      }
      if (vm.busy().get()) {
        return "处理中…（不阻塞窗口，重复提交已禁用）";
      }
      return "选择条目查看详情，或新建一个需求。";
    }, vm.error(), vm.conflictNotice(), vm.busy()));
    javafx.beans.value.ChangeListener<String> restyle = (obs, was, now) -> {
      boolean hasError = !vm.error().get().isBlank();
      boolean hasConflict = !vm.conflictNotice().get().isBlank();
      notice.getStyleClass().removeAll("notice", "error-text", "warn-text");
      notice.getStyleClass().add(hasError ? "error-text" : hasConflict ? "warn-text" : "notice");
    };
    vm.error().addListener(restyle);
    vm.conflictNotice().addListener(restyle);
    restyle.changed(null, null, null);
    truncationLabel.getStyleClass().add("muted");

    Button retry = new Button("重试");
    retry.getStyleClass().add("compact");
    retry.disableProperty().bind(vm.busy());
    retry.setOnAction(e -> vm.refreshBoard());
    Region spring = new Region();
    HBox.setHgrow(spring, Priority.ALWAYS);
    HBox bar = new HBox(12, notice, truncationLabel, spring, retry);
    bar.setPadding(new Insets(10, 20, 10, 20));
    bar.setAlignment(Pos.CENTER_LEFT);
    bar.getStyleClass().addAll("surface-bar", "bottom");
    return bar;
  }

  /** 档位 chips（原型 nav button：名称左、计数右，选中 tint 底 accent 字）。
   *  宽窗：竖排全宽 chips；窄窗：横向条带（原型 <760px 形态，横向滚动）。
   *  Label 最小宽取首选宽——被挤压时宁可截断整块，绝不逐字换行成竖排。 */
  /** 档位 chips（对齐 Web 生产版 filter-chip 竖排：汉字直立自上而下、计数尾随）。
   *  竖排经逐字换行实现；宽窗纵向堆叠，窄窗横向滚动条带（chip 仍竖排文字）。 */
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

  /** 竖排文字：逐字一行 + 计数尾随（对应 Web writing-mode: vertical-rl + count，gap 4px）。 */
  private static String verticalText(String label, long count) {
    return String.join("\n", label.split("")) + "\n" + count;
  }

  /** 布局模式（去抖后按稳定宽度应用）：宽窗三栏横排；窄窗（<860）纵向堆叠，
   *  档位栏转横向条带、隐藏标题与批量按钮（原型 <760px 形态）。 */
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
    alert.setTitle("批量操作结果");
    alert.setHeaderText(null);
    javafx.scene.control.TextArea area = new javafx.scene.control.TextArea(report);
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

  /** 列表卡片（原型 .card）：元信息行（勾选框+编号+类型 tag+图标组）／标题／元信息行（档位+更新时间）。
   *  图标对齐 Web 版（app.js card-act）：⧉ 复制单号常驻；✓ 接受 / ✎ 编辑 / 🗑 删除仅待接受且可写时显示，
   *  点击先选中该条目再执行（详情面板随选中联动）。 */
  private static final class ItemCell extends ListCell<BoardItem> {

    private final BoardViewModel vm;
    private final DetailPane detail;
    private final VBox card = new VBox(6);
    private final CheckBox check = new CheckBox();
    private final Label id = new Label();
    private final Button copyBtn = iconButton("⧉", "复制单号");
    private final Button acceptBtn = iconButton("✓", "接受（仅待接受）");
    private final Button editBtn = iconButton("✎", "编辑标题与描述（仅待接受）");
    private final Button deleteBtn = iconButton("🗑", "删除（仅待接受，不可恢复）");
    private final Label title = new Label();
    private final Label lane = new Label();
    private final Label time = new Label();
    private BoardItem current;

    private static Button iconButton(String glyph, String tip) {
      Button button = new Button(glyph);
      button.getStyleClass().addAll("compact", "icon-act");
      button.setTooltip(new Tooltip(tip));
      return button;
    }

    ItemCell(BoardViewModel vm, DetailPane detail) {
      this.vm = vm;
      this.detail = detail;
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
      HBox bottomRow = new HBox(8, lane, spring2, time);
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
      time.setText("更新 " + shortTime(item.updatedAt()));
      setText(null);
      setGraphic(card);
    }

    /** ISO 时间戳截短为「MM-dd HH:mm」（原型卡片右侧的短更新时间）。 */
    private static String shortTime(Object at) {
      String s = String.valueOf(at);
      return s.length() >= 16 ? s.substring(5, 16).replace('T', ' ') : s;
    }

    private static String badgesOf(BoardItem item) {
      String badges = "";
      if (item.holdBadge() != null) {
        badges = badges + " ⚠待决" + item.holdBadge().unanswered();
      }
      if (item.refineState() != null) {
        badges = badges + " ·" + item.refineState();
      }
      if (item.agentCompletedAt() != null) {
        badges = badges + " ·已上报";
      }
      return badges;
    }
  }

  @Override
  public void stop() {
    worker.shutdown();
  }
}
