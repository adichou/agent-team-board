package board.ui;

import board.core.ProjectOps;
import board.vm.ShellViewModel;
import javafx.beans.binding.Bindings;
import javafx.collections.FXCollections;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.control.Button;
import javafx.scene.control.ComboBox;
import javafx.scene.control.Label;
import javafx.scene.control.ScrollPane;
import javafx.scene.control.TextField;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.Region;
import javafx.scene.layout.VBox;

/**
 * 管理项目侧拉面板（REQ-20260910-005 / 010，对齐浏览器 #projModalWrap）：
 * 操作表单（初始化两步走 / 导入一键）+ 检测条（摘要 / 重新检测 / 一键移出）+
 * 项目列表（切换 / 移出）+ 单项与批量移出确认。仅布线与绑定；业务在 ShellViewModel/core。
 */
final class ProjectPanel {

  private final ShellViewModel vm;
  private final Tr tr;
  private final VBox root = new VBox(10);
  private final ComboBox<String> mode = new ComboBox<>();
  private final TextField path = new TextField();
  private final Label preview = new Label();
  private final Label notice = new Label();
  private final Button submit = new Button();
  private final Label scanSummary = new Label();
  private final Button scanBtn = new Button();
  private final Button removeMissingBtn = new Button();
  private final VBox list = new VBox(6);
  private final VBox removeConfirm = new VBox(8);
  private final VBox batchConfirm = new VBox(8);

  ProjectPanel(ShellViewModel vm, Tr tr) {
    this.vm = vm;
    this.tr = tr;
    root.getStyleClass().add("side-drawer");
    root.setPadding(new Insets(14));
    root.visibleProperty().bind(vm.panelVisible());
    root.managedProperty().bind(vm.panelVisible());

    // 头部
    Label title = tr.label("项目管理");
    title.getStyleClass().add("drawer-heading");
    Label scope = tr.label("初始化、导入或移出项目；移出仅移出列表，目录与文档保留");
    scope.getStyleClass().add("muted");
    scope.setWrapText(true);
    Button close = new Button("✕");
    close.getStyleClass().add("compact");
    close.setOnAction(e -> vm.closePanel());

    // 操作表单
    Label modeLabel = tr.label("操作");
    mode.getItems().addAll("初始化项目（在新目录创建看板数据）", "导入项目（加入已有看板数据的项目）");
    mode.getSelectionModel().select(0);
    mode.setMaxWidth(Double.MAX_VALUE);
    mode.getSelectionModel().selectedIndexProperty().addListener((obs, old, now) ->
        vm.setPanelMode(now != null && now.intValue() == 1 ? "import" : "init"));
    Label pathLabel = tr.label("项目根目录绝对路径");
    pathLabel.getStyleClass().add("field-label");
    tr.prompt(path, "/absolute/path/to/project");
    path.textProperty().addListener((obs, old, now) -> vm.panelPathChanged());
    path.textProperty().addListener((obs, old, now) -> vm.panelPath().set(now));
    preview.setWrapText(true);
    preview.getStyleClass().add("muted");
    notice.setWrapText(true);
    Button cancel = tr.button("关闭");
    cancel.setOnAction(e -> vm.closePanel());
    submit.getStyleClass().add("primary");
    submit.setOnAction(e -> vm.submitPanel());
    submit.disableProperty().bind(vm.panelBusy());
    HBox formFoot = new HBox(8, cancel, submit);
    formFoot.setAlignment(Pos.CENTER_RIGHT);
    VBox form = new VBox(8, modeLabel, mode, pathLabel, path, preview, notice, formFoot);

    // 检测条
    scanSummary.setWrapText(true);
    scanBtn.getStyleClass().add("compact");
    scanBtn.textProperty().bind(tr.bind("重新检测"));
    scanBtn.setOnAction(e -> vm.scanPanel(false));
    removeMissingBtn.getStyleClass().addAll("compact", "warn");
    removeMissingBtn.setOnAction(e -> vm.requestBatchRemove());
    HBox scanActs = new HBox(8, scanBtn, removeMissingBtn);
    scanActs.setAlignment(Pos.CENTER_LEFT);
    VBox scanBar = new VBox(6, scanSummary, scanActs);

    // 项目列表
    Label listHead = tr.label("已注册项目");
    listHead.getStyleClass().add("muted");
    ScrollPane listScroll = new ScrollPane(list);
    listScroll.setFitToWidth(true);
    VBox.setVgrow(listScroll, Priority.ALWAYS);

    // 单项移出确认
    removeConfirm.visibleProperty().bind(vm.removeConfirmPath().isNotEmpty());
    removeConfirm.managedProperty().bind(vm.removeConfirmPath().isNotEmpty());
    Label removeText = new Label();
    removeText.setWrapText(true);
    removeText.textProperty().bind(Bindings.concat(tr.bind("确认移出该项目？仅移出注册列表，目录与文档保留："),
        vm.removeConfirmPath()));
    Button removeCancel = tr.button("取消");
    removeCancel.setOnAction(e -> vm.cancelRemove());
    Button removeOk = tr.button("确认移出");
    removeOk.getStyleClass().add("danger");
    removeOk.setOnAction(e -> vm.confirmRemove());
    removeConfirm.getChildren().addAll(removeText, new HBox(8, removeCancel, removeOk));
    removeConfirm.getStyleClass().add("confirm-box");

    // 批量移出确认
    javafx.beans.binding.BooleanBinding batchPending = javafx.beans.binding.Bindings.isNotEmpty(vm.batchConfirmPaths());
    batchConfirm.visibleProperty().bind(batchPending);
    batchConfirm.managedProperty().bind(batchPending);
    Label batchText = new Label();
    batchText.setWrapText(true);
    batchText.textProperty().bind(Bindings.createStringBinding(
        () -> tr.t("确认移出以下不存在目录？确认时会逐项重新核实（已恢复存在 / 已不在列表的跳过）：")
            + String.join("；", vm.batchConfirmPaths()),
        vm.batchConfirmPaths(), tr.language()));
    Button batchCancel = tr.button("取消");
    batchCancel.setOnAction(e -> vm.cancelBatchRemove());
    Button batchOk = tr.button("确认移出");
    batchOk.getStyleClass().add("danger");
    batchOk.setOnAction(e -> vm.confirmBatchRemove());
    batchConfirm.getChildren().addAll(batchText, new HBox(8, batchCancel, batchOk));
    batchConfirm.getStyleClass().add("confirm-box");

    root.getChildren().addAll(new HBox(8, title, new Region(), close), scope, form, scanBar, listHead,
        listScroll, batchConfirm, removeConfirm);

    // 状态驱动渲染
    vm.panelMode().addListener((obs, old, now) -> syncSubmitLabel());
    vm.panelPreview().addListener((obs, old, now) -> {
      preview.setText(now);
      syncSubmitLabel();
    });
    vm.panelNotice().addListener((obs, old, now) -> {
      notice.setText(now);
      notice.getStyleClass().removeAll("error-text", "muted");
      notice.getStyleClass().add(vm.panelNoticeError().get() ? "error-text" : "muted");
    });
    vm.panelNoticeError().addListener((obs, old, now) -> {
      notice.getStyleClass().removeAll("error-text", "muted");
      notice.getStyleClass().add(now ? "error-text" : "muted");
    });
    vm.panelBusy().addListener((obs, old, now) -> syncSubmitLabel());
    vm.scanPhase().addListener((obs, old, now) -> renderScan());
    vm.scanRows().addListener((javafx.collections.ListChangeListener<ProjectOps.ScanRow>) change -> renderScan());
    vm.projects().addListener((javafx.collections.ListChangeListener<String>) change -> renderList());
    vm.selectedProject().addListener((obs, old, now) -> renderList());
    tr.onLanguageChange(this::renderAll);
    renderAll();
  }

  private void renderAll() {
    syncSubmitLabel();
    renderScan();
    renderList();
    if (vm.panelNotice().get() != null) {
      notice.setText(vm.panelNotice().get());
    }
  }

  /** 提交按钮文案：导入一键 / 初始化两步（解析路径 → 确认初始化）。 */
  private void syncSubmitLabel() {
    if (vm.panelBusy().get()) {
      submit.setText(tr.t("处理中…"));
      return;
    }
    if ("import".equals(vm.panelMode().get())) {
      submit.setText(tr.t("导入项目"));
      return;
    }
    submit.setText(vm.panelPreview().get().isEmpty() ? tr.t("解析路径") : tr.t("确认初始化"));
  }

  private void renderScan() {
    scanSummary.setText(vm.scanSummaryText());
    scanBtn.setDisable("scanning".equals(vm.scanPhase().get()));
    int missing = 0;
    for (ProjectOps.ScanRow row : vm.scanRows()) {
      if ("missing".equals(row.state())) {
        missing++;
      }
    }
    removeMissingBtn.setText(tr.t("移出所有不存在目录") + "（" + missing + "）");
    removeMissingBtn.setDisable(missing == 0);
  }

  private void renderList() {
    list.getChildren().clear();
    if (vm.projects().isEmpty()) {
      Label empty = tr.label("暂无项目。使用上方表单初始化或导入项目。");
      empty.setWrapText(true);
      empty.getStyleClass().add("muted");
      list.getChildren().add(empty);
      return;
    }
    for (String project : vm.projects()) {
      Label name = new Label(shortName(project) + (project.equals(vm.selectedProject().get()) ? "  [当前]" : ""));
      Label pathLabel = new Label(project);
      pathLabel.getStyleClass().add("muted");
      Label state = new Label(vm.scanStateOf(project));
      VBox info = new VBox(2, name, pathLabel, state);
      Button switchBtn = tr.button("切换");
      switchBtn.getStyleClass().add("compact");
      switchBtn.setOnAction(e -> vm.switchProject(project));
      Button removeBtn = tr.button("移出");
      removeBtn.getStyleClass().addAll("compact", "warn");
      removeBtn.setOnAction(e -> vm.requestRemove(project));
      HBox row = new HBox(8, info, new Region(), switchBtn, removeBtn);
      HBox.setHgrow(info, Priority.ALWAYS);
      info.setMinWidth(0);
      pathLabel.setWrapText(true);
      list.getChildren().add(row);
    }
  }

  private static String shortName(String path) {
    int idx = path.lastIndexOf('/');
    return idx < 0 ? path : path.substring(idx + 1);
  }

  javafx.scene.Node node() {
    return root;
  }
}
