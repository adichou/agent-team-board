package board.ui;

import board.core.GlobalTasks;
import board.vm.ShellViewModel;
import javafx.beans.binding.Bindings;
import javafx.collections.FXCollections;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.control.Button;
import javafx.scene.control.Label;
import javafx.scene.control.ScrollPane;
import javafx.scene.control.TextField;
import javafx.scene.control.ToggleButton;
import javafx.scene.control.ToggleGroup;
import javafx.scene.layout.FlowPane;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;
import javafx.scene.layout.VBox;

/**
 * 全局任务侧拉面板（BUG-20260910-004，对齐浏览器 #globalPanel）：跨项目只读聚合，
 * 头部（标题/关闭）常驻 + 副标题与搜索同排（BUG-20260910-015）+ 状态/类型筛选 chips +
 * 项目分组任务行（状态/类型/当前项/计数/时间）。只读：暂停/终止等操作不出现在全局，
 * 到对应项目的任务模块执行（桌面任务模块批次落地后补行内跳转）。
 */
final class GlobalPanel {

  private static final String[][] STATUS_FILTERS = {
      {"all", "全部"}, {"running", "执行中"}, {"prepared", "待启动"}, {"paused", "已暂停"},
      {"needs_attention", "待核对"}};
  private static final String[][] KIND_FILTERS = {
      {"all", "全部类型"}, {"develop", "AI 开发"}, {"refine", "AI 分析"}, {"summary", "AI 总结"},
      {"translate", "AI 翻译"}, {"docscheck", "AI 校对"}};

  private final ShellViewModel vm;
  private final Tr tr;
  private final VBox root = new VBox(10);
  private final VBox body = new VBox(8);
  private final Label summary = new Label();
  private final FlowPane statusChips = new FlowPane(6, 6);
  private final FlowPane kindChips = new FlowPane(6, 6);

  GlobalPanel(ShellViewModel vm, Tr tr) {
    this.vm = vm;
    this.tr = tr;
    root.getStyleClass().add("side-drawer");
    root.setPadding(new Insets(14));
    root.visibleProperty().bind(vm.globalVisible());
    root.managedProperty().bind(vm.globalVisible());

    Label title = tr.label("全局任务");
    title.getStyleClass().add("drawer-heading");
    Button close = new Button("✕");
    close.getStyleClass().add("compact");
    close.setOnAction(e -> vm.closeGlobal());

    Label scope = tr.label("跨项目批量任务");
    scope.getStyleClass().add("muted");
    TextField search = new TextField();
    tr.prompt(search, "搜项目 / 条目编号…");
    search.textProperty().addListener((obs, old, now) -> vm.setGlobalQuery(now));
    HBox tools = new HBox(8, scope, search);
    HBox.setHgrow(search, Priority.ALWAYS);

    summary.setWrapText(true);
    ScrollPane scroll = new ScrollPane(body);
    scroll.setFitToWidth(true);
    VBox.setVgrow(scroll, Priority.ALWAYS);

    root.getChildren().addAll(new HBox(8, title, new Region(), close), tools, summary,
        statusChips, kindChips, scroll);

    vm.globalRows().addListener((javafx.collections.ListChangeListener<GlobalTasks.Project>) change -> render());
    vm.globalLoading().addListener((obs, old, now) -> render());
    vm.globalError().addListener((obs, old, now) -> render());
    vm.globalQuery().addListener((obs, old, now) -> render());
    vm.globalStatusFilter().addListener((obs, old, now) -> render());
    vm.globalKindFilter().addListener((obs, old, now) -> render());
    tr.onLanguageChange(this::render);
    render();
  }

  private void render() {
    renderChips();
    summary.textProperty().unbind();
    summary.setText(tr.t(vm.globalSummaryText()));
    body.getChildren().clear();

    if (vm.globalLoading().get()) {
      body.getChildren().add(muted(tr.t("正在加载全局任务…")));
      return;
    }
    if (!vm.globalError().get().isEmpty()) {
      Label error = new Label(tr.t(vm.globalError().get()));
      error.setWrapText(true);
      error.getStyleClass().add("error-text");
      body.getChildren().add(error);
      return;
    }
    if (vm.globalRows().isEmpty()) {
      body.getChildren().add(muted(tr.t("尚无注册项目。全局总览聚合所有已注册项目的批量任务，请先在「管理项目」初始化或导入项目。")));
      return;
    }
    if (!vm.globalHasTasks()) {
      Label head = tr.label("所有项目的批量任务均已收尾");
      head.getStyleClass().add("drawer-heading");
      body.getChildren().addAll(head,
          muted(tr.t("到各项目的任务模块可启动新的 AI 开发 / AI 分析任务（AI 总结到发布模块「文档编写」页启动）；新任务登记运行后会自动出现在这里。")));
      return;
    }
    int visible = 0;
    for (GlobalTasks.Project row : vm.globalRows()) {
      VBox group = renderGroup(row);
      if (group != null) {
        body.getChildren().add(group);
      }
      for (GlobalTasks.Task task : row.tasks()) {
        if (vm.taskVisible(row, task)) {
          visible++;
        }
      }
    }
    if (visible == 0) {
      body.getChildren().add(muted(tr.t("当前筛选与搜索下没有匹配的任务。")));
    }
  }

  private VBox renderGroup(GlobalTasks.Project row) {
    if ("error".equals(row.status())) {
      Label error = new Label(row.name() + "：" + tr.t(row.error()));
      error.setWrapText(true);
      error.getStyleClass().add("error-text");
      VBox group = new VBox(4, new Label(row.name()), error);
      group.getStyleClass().add("global-group");
      return group;
    }
    VBox tasks = new VBox(6);
    for (GlobalTasks.Task task : row.tasks()) {
      if (vm.taskVisible(row, task)) {
        tasks.getChildren().add(renderTask(task));
      }
    }
    if (tasks.getChildren().isEmpty()) {
      return null;
    }
    Label head = new Label(row.name() + " · " + row.root() + " · "
        + tasks.getChildren().size() + " " + tr.t("个任务"));
    head.getStyleClass().add("muted");
    head.setWrapText(true);
    VBox group = new VBox(6, head, tasks);
    group.getStyleClass().add("global-group");
    return group;
  }

  private VBox renderTask(GlobalTasks.Task task) {
    Label status = new Label(statusLabel(task));
    status.getStyleClass().add("tag");
    if (task.pauseRequested()) {
      status.setText(status.getText() + "  [" + tr.t("已请求暂停") + "]");
    }
    Label kind = new Label(kindLabel(task));
    kind.getStyleClass().add("tag");
    HBox top = new HBox(8, status, kind);
    Label mid;
    if (task.current() == null) {
      mid = muted(tr.t("待启动：请在对应项目的 Agent 会话粘贴调度提示词后登记运行"));
    } else if (isDocumentKind(task.kind())) {
      mid = new Label(tr.t("版本：") + verOf(task) + " · " + tr.t("进度") + " "
          + task.counts().done() + "/" + task.counts().total()
          + (task.currentFile() == null ? "" : " · " + tr.t("当前文件") + " " + task.currentFile())
          + " · " + tr.t("执行会话") + " " + task.current().owner());
      mid.setWrapText(true);
    } else {
      mid = new Label(tr.t("当前：") + task.current().itemId() + " " + task.current().title()
          + " · " + tr.t("子代理会话") + " " + task.current().owner());
      mid.setWrapText(true);
    }
    Label meta = new Label(countsText(task) + " · " + tr.t("创建") + " " + shortTime(task.createdAt())
        + " · " + tr.t("活动") + " " + shortTime(task.lastActivityAt()));
    meta.getStyleClass().add("muted");
    meta.setWrapText(true);
    VBox card = new VBox(4, top, mid, meta);
    card.getStyleClass().add("task-card");
    return card;
  }

  private String countsText(GlobalTasks.Task task) {
    GlobalTasks.Counts counts = task.counts();
    String doneLabel = switch (GlobalTasks.kindOf(task)) {
      case "refine" -> tr.t("已完成");
      case "summary" -> tr.t("已总结");
      case "translate" -> tr.t("已翻译");
      case "docscheck" -> tr.t("已核查");
      default -> tr.t("已上报");
    };
    return doneLabel + " " + counts.done() + counts.reported() + " · " + tr.t("异常") + " "
        + (counts.failed() + counts.blocked() + counts.interrupted()) + " · " + tr.t("待处理") + " "
        + counts.remaining() + " · " + tr.t("共") + " " + counts.total();
  }

  private void renderChips() {
    statusChips.getChildren().clear();
    kindChips.getChildren().clear();
    ToggleGroup statusGroup = new ToggleGroup();
    for (String[] filter : STATUS_FILTERS) {
      ToggleButton chip = tr.toggle(filter[1]);
      chip.getStyleClass().add("compact");
      chip.setToggleGroup(statusGroup);
      chip.setSelected(filter[0].equals(vm.globalStatusFilter().get()));
      chip.setOnAction(e -> vm.setGlobalStatusFilter(filter[0]));
      statusChips.getChildren().add(chip);
    }
    ToggleGroup kindGroup = new ToggleGroup();
    for (String[] filter : KIND_FILTERS) {
      ToggleButton chip = tr.toggle(filter[1]);
      chip.getStyleClass().add("compact");
      chip.setToggleGroup(kindGroup);
      chip.setSelected(filter[0].equals(vm.globalKindFilter().get()));
      chip.setOnAction(e -> vm.setGlobalKindFilter(filter[0]));
      kindChips.getChildren().add(chip);
    }
  }

  private String statusLabel(GlobalTasks.Task task) {
    String key = GlobalTasks.statusKeyOf(task);
    return switch (key) {
      case "running" -> tr.t("执行中");
      case "prepared" -> tr.t("待启动");
      case "paused" -> tr.t("已暂停");
      case "needs_attention" -> tr.t("执行状态待核对");
      case "aborted" -> tr.t("已终止");
      default -> key;
    };
  }

  private String kindLabel(GlobalTasks.Task task) {
    String kind = GlobalTasks.kindOf(task);
    String label = GlobalTasks.KIND_LABELS.get(kind);
    return label == null ? tr.t("未知类型") : tr.t(label);
  }

  private static boolean isDocumentKind(String kind) {
    return "summary".equals(kind) || "translate".equals(kind) || "docscheck".equals(kind);
  }

  private static String verOf(GlobalTasks.Task task) {
    return task.verId() == null ? "—" : task.verId();
  }

  private static Label muted(String text) {
    Label label = new Label(text);
    label.setWrapText(true);
    label.getStyleClass().add("muted");
    return label;
  }

  private static String shortTime(Object at) {
    String s = String.valueOf(at);
    return s.length() >= 16 ? s.substring(5, 16).replace('T', ' ') : s;
  }

  javafx.scene.Node node() {
    return root;
  }
}
