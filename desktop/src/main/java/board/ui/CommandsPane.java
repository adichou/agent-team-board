package board.ui;

import board.core.CliRegistry;
import board.core.CliRunner;
import board.core.CommandRecents;
import board.vm.CommandsViewModel;
import java.util.List;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.control.Alert;
import javafx.scene.control.Button;
import javafx.scene.control.ButtonType;
import javafx.scene.control.Label;
import javafx.scene.control.ScrollPane;
import javafx.scene.control.TextArea;
import javafx.scene.control.TextField;
import javafx.scene.control.ToggleButton;
import javafx.scene.control.ToggleGroup;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.VBox;

/**
 * 命令模块面板（对齐浏览器 commands 模块布局，REQ-20261023-003 本轮批次）：
 * 左缘页签（最近执行默认 / 全部命令 + 搜索）与平铺命令列表；右侧命令详情与执行
 *（说明 — 参数表单 — 命令预览 — 执行 — 输出区）与下方执行历史（最近 20 次回看）。
 * 高危命令 JavaFX 二次确认（完整命令 + 取消参数保留）；终端专属命令禁用并给终端指引；
 * serve 影响告知；未初始化项目 needsBoard 引导。仅布线与绑定，业务分支在 board.core / board.vm。
 */
final class CommandsPane {

  private static final String MONO = "-fx-font-family: 'Menlo', 'Monaco', monospace;";

  private final CommandsViewModel vm;
  private final Tr tr;
  private final VBox root = new VBox(10);
  private final VBox listBox = new VBox(4);
  private final TextField search = new TextField();
  private final VBox detailBox = new VBox(8);
  private final VBox outputBox = new VBox(6);
  private final VBox historyBox = new VBox(4);
  private final ToggleButton recentTab = new ToggleButton();
  private final ToggleButton allTab = new ToggleButton();
  // 第 3 批（REQ-20260920-004 差距④）：未初始化引导「去初始化」→ 需求模块初始化卡
  private final Runnable goInit;

  CommandsPane(CommandsViewModel vm, Tr tr, Runnable goInit) {
    this.vm = vm;
    this.tr = tr;
    this.goInit = goInit;
    recentTab.textProperty().bind(tr.bind("最近执行"));
    allTab.textProperty().bind(tr.bind("全部命令"));
    root.setPadding(new Insets(14));
    root.getStyleClass().add("board-card");

    ToggleGroup tabs = new ToggleGroup();
    recentTab.setToggleGroup(tabs);
    allTab.setToggleGroup(tabs);
    recentTab.setMaxWidth(Double.MAX_VALUE);
    allTab.setMaxWidth(Double.MAX_VALUE);
    recentTab.getStyleClass().add("compact");
    allTab.getStyleClass().add("compact");
    tr.prompt(search, "搜索命令或说明…");
    search.textProperty().addListener((obs, old, now) -> vm.setQuery(now));

    VBox side = new VBox(6, recentTab, allTab, search, listBox);
    VBox.setVgrow(listBox, Priority.ALWAYS);
    side.setPrefWidth(240);
    side.setMinWidth(210);
    ScrollPane listScroll = new ScrollPane(listBox);
    listScroll.setFitToWidth(true);
    listScroll.getStyleClass().add("cmd-list-scroll");
    VBox.setVgrow(listScroll, Priority.ALWAYS);
    side.getChildren().setAll(recentTab, allTab, search, listScroll);

    ScrollPane detailScroll = new ScrollPane(detailBox);
    detailScroll.setFitToWidth(true);
    VBox.setVgrow(detailScroll, Priority.ALWAYS);
    detailBox.setPadding(new Insets(4));

    javafx.scene.control.SplitPane split = new javafx.scene.control.SplitPane(side, detailScroll);
    split.setDividerPositions(0.24);
    root.getChildren().addAll(split);

    tabs.selectedToggleProperty().addListener((obs, old, now) -> {
      if (now == recentTab) {
        vm.switchTab("recent");
      } else if (now == allTab) {
        vm.switchTab("all");
      }
    });
    vm.tab().addListener((obs, old, now) -> renderTabs());
    vm.query().addListener((obs, old, now) -> renderList());
    vm.selected().addListener((obs, old, now) -> renderAll());
    vm.running().addListener((obs, old, now) -> renderAll());
    vm.feedback().addListener((obs, old, now) -> renderDetail());
    vm.result().addListener((obs, old, now) -> renderOutput());
    vm.history().addListener((javafx.collections.ListChangeListener<CommandsViewModel.HistoryEntry>) change ->
        renderHistory());
    vm.recents().addListener((javafx.collections.ListChangeListener<CommandRecents.Recent>) change -> renderList());
    vm.confirmPending().addListener((obs, old, now) -> {
      if (now) {
        showConfirm();
      }
    });
    tr.onLanguageChange(this::renderAll);
    renderTabs();
    renderAll();
  }

  javafx.scene.Node node() {
    return root;
  }

  /** 快捷键 / 聚焦命令搜索。 */
  void focusSearch() {
    search.requestFocus();
  }

  private void renderTabs() {
    boolean all = "all".equals(vm.tab().get());
    recentTab.setSelected(!all);
    allTab.setSelected(all);
    search.setManaged(all);
    search.setVisible(all);
    renderList();
  }

  private void renderAll() {
    renderList();
    renderDetail();
    renderOutput();
    renderHistory();
  }

  /** 左侧命令列表：全部命令（分组平铺 + 搜索过滤）或最近执行（按命令去重前 10）。 */
  private void renderList() {
    listBox.getChildren().clear();
    if ("all".equals(vm.tab().get())) {
      List<CliRegistry.Group> groups = vm.catalogModel();
      if (groups.isEmpty()) {
        listBox.getChildren().add(emptyNote(tr.t("无匹配命令。"), tr.t("清除搜索"), () -> {
          search.clear();
          vm.setQuery("");
        }));
        return;
      }
      for (CliRegistry.Group g : groups) {
        Label head = new Label(tr.t(g.label()));
        head.getStyleClass().add("muted");
        head.setPadding(new Insets(6, 2, 2, 2));
        listBox.getChildren().add(head);
        for (CliRegistry.CommandSpec c : g.commands()) {
          listBox.getChildren().add(commandButton(c, null));
        }
      }
      return;
    }
    List<CommandRecents.Recent> visible = vm.recentModel();
    if (visible.isEmpty()) {
      Label empty = new Label(tr.t("暂无最近执行：命令成功执行后，这里按命令去重展示最近 10 条，"
          + "点击在右侧回填该次参数快速再执行；也可切换「全部命令」页签选择命令。"));
      empty.setWrapText(true);
      empty.getStyleClass().add("muted");
      empty.setPadding(new Insets(6));
      listBox.getChildren().add(empty);
      return;
    }
    for (CommandRecents.Recent r : visible) {
      CliRegistry.CommandSpec c = vm.registry().findCommand(r.name());
      if (c != null) {
        listBox.getChildren().add(commandButton(c, r.at()));
      }
    }
  }

  private Button commandButton(CliRegistry.CommandSpec c, String at) {
    StringBuilder text = new StringBuilder("atb ").append(c.name());
    if (c.danger()) {
      text.append("   [").append(tr.t("需确认")).append("]");
    }
    if (c.serve()) {
      text.append("   [").append(tr.t("影响提示")).append("]");
    }
    if (c.disabled()) {
      text.append("   [").append(tr.t("终端执行")).append("]");
    }
    if (at != null) {
      text.append("   ").append(at);
    }
    Button button = new Button(text.toString());
    button.getStyleClass().add("compact");
    if (c.disabled()) {
      button.getStyleClass().add("muted");
    }
    button.setMaxWidth(Double.MAX_VALUE);
    button.setAlignment(Pos.CENTER_LEFT);
    button.setOnAction(e -> {
      if (at == null) {
        vm.selectCommand(c.name());
      } else {
        vm.selectRecent(c.name());
      }
    });
    return button;
  }

  private HBox emptyNote(String text, String action, Runnable onAction) {
    Label label = new Label(text);
    label.setWrapText(true);
    label.getStyleClass().add("muted");
    Button button = new Button(action);
    button.getStyleClass().add("compact");
    button.setOnAction(e -> onAction.run());
    HBox row = new HBox(8, label, button);
    row.setAlignment(Pos.CENTER_LEFT);
    row.setPadding(new Insets(6));
    return row;
  }

  /** 右侧详情：说明 / 选项 / 参数表单 / 附加参数 / 预览 / 告知 / 执行行。 */
  private void renderDetail() {
    detailBox.getChildren().clear();
    CliRegistry.CommandSpec spec = vm.current();
    if (spec == null) {
      Label hint = new Label(tr.t("在左侧点击命令，右侧显示说明、参数表单与执行入口；输出与执行历史在下方回显。"));
      hint.setWrapText(true);
      hint.getStyleClass().add("muted");
      detailBox.getChildren().add(hint);
      detailBox.getChildren().addAll(outputBox, historyBox);
      return;
    }
    Label title = new Label("atb " + spec.name());
    title.setStyle(MONO + "-fx-font-weight: bold;");
    detailBox.getChildren().add(title);
    Label desc = new Label(tr.t(spec.desc()));
    desc.setWrapText(true);
    detailBox.getChildren().add(desc);
    if (spec.options() != null) {
      Label options = new Label(tr.t("常用选项：") + spec.options());
      options.setWrapText(true);
      options.getStyleClass().add("muted");
      detailBox.getChildren().add(options);
    }
    if (spec.args().isEmpty()) {
      Label none = new Label(tr.t("该命令无位置参数。"));
      none.getStyleClass().add("muted");
      detailBox.getChildren().add(none);
    } else {
      for (CliRegistry.ArgSpec a : spec.args()) {
        Label fieldLabel = new Label(tr.t(a.label()) + (a.flag() == null ? "" : "  " + a.flag())
            + (a.required() ? "（" + tr.t("必填") + "）" : "（" + tr.t("可选") + "）"));
        fieldLabel.getStyleClass().add("field-label");
        TextField field = new TextField(vm.argValues().get(a.label()));
        if (a.placeholder() != null) {
          field.setPromptText(a.placeholder());
        }
        field.textProperty().addListener((obs, old, now) -> {
          vm.updateArgument(a.label(), now);
          renderPreviewAndRunRow(spec);
        });
        detailBox.getChildren().addAll(fieldLabel, field);
      }
    }
    Label extraLabel = new Label(tr.t("附加参数（可选，空白分隔）"));
    extraLabel.getStyleClass().add("field-label");
    TextField extraField = new TextField(vm.extra().get());
    extraField.setPromptText("--json --by demo");
    extraField.textProperty().addListener((obs, old, now) -> {
      vm.updateExtra(now);
      renderPreviewAndRunRow(spec);
    });
    detailBox.getChildren().addAll(extraLabel, extraField);
    detailBox.getChildren().add(previewNode(spec));
    if (spec.serve()) {
      detailBox.getChildren().add(notice(tr.t("执行影响：版本一致时为「复用现有实例」的空操作，正常回显输出；"
          + "磁盘代码较新时服务自动重启——正在使用网页看板的窗口会短暂断连，属预期而非执行失败。")));
    }
    if (spec.disabled()) {
      detailBox.getChildren().add(notice(tr.t("该命令面向本机终端环境（PATH / 常驻服务），不适合经本应用下发；")
          + tr.t("请在终端执行：") + "node scripts/atb.mjs " + spec.name()));
    }
    CommandsViewModel.Controls controls = vm.commandControls(spec);
    if (controls.needInit()) {
      VBox initBox = new VBox(6, notice(tr.t("当前项目尚未初始化看板：该命令依赖看板数据，请先初始化。")));
      Button goInitBtn = tr.button("去初始化");
      goInitBtn.getStyleClass().add("compact");
      goInitBtn.setOnAction(e -> {
        if (goInit != null) {
          goInit.run();
        }
      });
      initBox.getChildren().add(goInitBtn);
      detailBox.getChildren().add(initBox);
    }
    if (!vm.cliAvailable()) {
      detailBox.getChildren().add(notice(tr.t("未找到 atb.mjs CLI 入口：无法下发命令（请确认项目或应用来自本仓库）。")));
    }
    detailBox.getChildren().add(runRow(spec));
    // 输出区与执行历史固定挂在详情下方（无结果时为空区，历史仍可回看）
    detailBox.getChildren().addAll(outputBox, historyBox);
  }

  private javafx.scene.Node previewNode(CliRegistry.CommandSpec spec) {
    TextArea preview = new TextArea(vm.previewOf(spec));
    preview.setEditable(false);
    preview.setPrefRowCount(2);
    preview.setStyle(MONO);
    preview.getStyleClass().add("cmd-preview");
    preview.setUserData("preview");
    return preview;
  }

  private void renderPreviewAndRunRow(CliRegistry.CommandSpec spec) {
    // 就地更新预览文本与执行按钮态（不整面重建，输入不丢）
    int previewIndex = indexOfUserData("preview");
    if (previewIndex >= 0) {
      javafx.scene.Node node = detailBox.getChildren().get(previewIndex);
      if (node instanceof TextArea area) {
        area.setText(vm.previewOf(spec));
      }
    }
    int runIndex = indexOfUserData("runrow");
    if (runIndex >= 0 && detailBox.getChildren().get(runIndex) instanceof HBox row) {
      if (row.getChildren().get(0) instanceof Button run) {
        run.setDisable(runDisabled(spec));
      }
      if (row.getChildren().size() > 1 && row.getChildren().get(1) instanceof Label miss) {
        List<String> missing = vm.commandControls(spec).missing();
        miss.setText(missing.isEmpty() ? "" : tr.t("必填项缺失：") + String.join("、", missing));
      }
    }
  }

  private int indexOfUserData(String key) {
    for (int i = 0; i < detailBox.getChildren().size(); i++) {
      if (key.equals(detailBox.getChildren().get(i).getUserData())) {
        return i;
      }
    }
    return -1;
  }

  private boolean runDisabled(CliRegistry.CommandSpec spec) {
    return spec.disabled() | vm.commandControls(spec).disabled();
  }

  private HBox runRow(CliRegistry.CommandSpec spec) {
    Button run = new Button(vm.running().get() ? tr.t("执行中…") : tr.t("执行"));
    run.getStyleClass().add("primary");
    run.setDisable(runDisabled(spec));
    run.setOnAction(e -> vm.requestRun());
    List<String> missing = vm.commandControls(spec).missing();
    Label miss = new Label(missing.isEmpty() ? "" : tr.t("必填项缺失：") + String.join("、", missing));
    miss.getStyleClass().add("warn-text");
    Label feedback = new Label(tr.t(vm.feedback().get()));
    if ("err".equals(vm.feedbackKind().get())) {
      feedback.getStyleClass().add("error-text");
    } else if ("warn".equals(vm.feedbackKind().get())) {
      feedback.getStyleClass().add("warn-text");
    }
    HBox row = new HBox(10, run, miss, feedback);
    row.setAlignment(Pos.CENTER_LEFT);
    row.setUserData("runrow");
    return row;
  }

  private Label notice(String text) {
    Label label = new Label(text);
    label.setWrapText(true);
    label.getStyleClass().add("muted");
    label.setPadding(new Insets(6));
    label.setStyle(label.getStyle() + "-fx-background-color: rgba(127,127,127,0.08);"
        + "-fx-background-radius: 6;");
    return label;
  }

  /** 输出区：状态行 + 复制 + stdout / stderr（与执行历史回看联动）。 */
  private void renderOutput() {
    outputBox.getChildren().clear();
    CommandsViewModel.HistoryEntry r = vm.result().get();
    if (r == null) {
      return;
    }
    String status;
    if (r.ok()) {
      status = "✓ " + tr.t("成功") + " · " + tr.t("退出码") + " 0" + (r.durationMs() == null ? "" : " · "
          + tr.t("耗时") + " " + String.format("%.1fs", r.durationMs() / 1000.0));
    } else {
      status = "✗ " + tr.t("失败") + (r.exitCode() == null ? "" : " · " + tr.t("退出码") + " " + r.exitCode())
          + (r.spawnError() == null ? "" : " · " + r.spawnError());
    }
    Label statusLabel = new Label(status);
    statusLabel.getStyleClass().add(r.ok() ? "ok-text" : "error-text");
    Button copy = tr.button("复制输出");
    copy.getStyleClass().add("compact");
    copy.setOnAction(e -> {
      String text = CliRunner.fullOutput(new CliRunner.RunOutcome("", List.of(), r.exitCode(), r.stdout(),
          r.stderr(), null, r.durationMs(), false, false, null));
      javafx.scene.input.ClipboardContent content = new javafx.scene.input.ClipboardContent();
      content.putString(text.isEmpty() ? tr.t("（无输出）") : text);
      javafx.scene.input.Clipboard.getSystemClipboard().setContent(content);
    });
    HBox head = new HBox(10, statusLabel, copy);
    head.setAlignment(Pos.CENTER_LEFT);
    outputBox.getChildren().add(head);
    TextArea out = new TextArea(r.stdout() == null || r.stdout().isEmpty() ? tr.t("（无输出）") : r.stdout());
    out.setEditable(false);
    out.setPrefRowCount(5);
    out.setStyle(MONO);
    outputBox.getChildren().add(out);
    if (r.stderr() != null && !r.stderr().isEmpty()) {
      Label errLabel = new Label("stderr");
      errLabel.getStyleClass().add("muted");
      TextArea err = new TextArea(r.stderr());
      err.setEditable(false);
      err.setPrefRowCount(3);
      err.setStyle(MONO);
      outputBox.getChildren().addAll(errLabel, err);
    }
  }

  /** 执行历史（最近 20 次；点击回看输出）。 */
  private void renderHistory() {
    historyBox.getChildren().clear();
    Label head = new Label(tr.t("执行历史（本次会话 · 最近 20 次）"));
    head.getStyleClass().add("muted");
    historyBox.getChildren().add(head);
    if (vm.history().isEmpty()) {
      Label empty = new Label(tr.t("暂无执行记录"));
      empty.getStyleClass().add("muted");
      historyBox.getChildren().add(empty);
      return;
    }
    for (int i = 0; i < vm.history().size(); i++) {
      CommandsViewModel.HistoryEntry entry = vm.history().get(i);
      Label cmd = new Label(entry.cmd());
      cmd.setStyle(MONO);
      cmd.setMaxWidth(420);
      Label at = new Label(entry.at() + " · " + (entry.ok() ? tr.t("成功") : tr.t("失败")));
      at.getStyleClass().add(entry.ok() ? "ok-text" : "error-text");
      Button view = tr.button("回看输出");
      view.getStyleClass().add("compact");
      int index = i;
      view.setOnAction(e -> vm.selectHistory(index));
      HBox row = new HBox(8, cmd, at, view);
      row.setAlignment(Pos.CENTER_LEFT);
      historyBox.getChildren().add(row);
    }
  }

  /** 高危命令二次确认（完整命令 + 取消参数保留）。 */
  private void showConfirm() {
    Alert alert = new Alert(Alert.AlertType.CONFIRMATION);
    alert.setTitle(tr.t("确认执行该命令？"));
    alert.setHeaderText(tr.t("高危命令可能不可恢复或影响全局，请核对完整命令与参数："));
    TextArea preview = new TextArea(vm.confirmPreview().get());
    preview.setEditable(false);
    preview.setPrefRowCount(3);
    preview.setStyle(MONO);
    alert.getDialogPane().setContent(preview);
    ButtonType no = new ButtonType(tr.t("取消（返回表单，参数保留）"));
    ButtonType yes = new ButtonType(tr.t("确认执行"));
    alert.getButtonTypes().setAll(no, yes);
    DetailPane.applyTheme(alert);
    alert.showAndWait().ifPresent(type -> {
      if (type == yes) {
        vm.confirmRun();
      } else {
        vm.cancelConfirm();
      }
    });
  }
}
