package board.ui;

import board.core.Actions;
import board.core.BoardItem;
import board.core.Discussions;
import board.core.GitTrail;
import board.core.Lanes;
import board.core.TestingEvidence;
import board.vm.BoardViewModel;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javafx.beans.binding.Bindings;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.control.Button;
import javafx.scene.control.ButtonType;
import javafx.scene.control.CheckBox;
import javafx.scene.control.Dialog;
import javafx.scene.control.Label;
import javafx.scene.control.ListView;
import javafx.scene.control.Tab;
import javafx.scene.control.TabPane;
import javafx.scene.control.TextArea;
import javafx.scene.control.TextField;
import javafx.scene.layout.FlowPane;
import javafx.scene.layout.HBox;
import javafx.scene.layout.Priority;
import javafx.scene.layout.VBox;
import javafx.stage.FileChooser;

/**
 * 右侧详情面板：元信息、文档页签（README/design/test-cases/test-report，缺失明示）、
 * 当前合法操作、待决作答、提交面板、测试证据、讨论入口与 AI 快捷提示词、新建/编辑表单。
 * 仅布线与绑定；条件逻辑经 vm/core 属性表达。
 */
final class DetailPane {

  private final BoardViewModel vm;
  private final Tr tr;
  private final VBox box = new VBox(12);
  private final Label laneTag = new Label();
  private final Label itemTitle = new Label();
  private final Label meta = new Label();
  private final TabPane docs = new TabPane();
  private final FlowPane actionButtons = new FlowPane(8, 8);
  private final VBox newForm;
  private final Label formErrorLabel = new Label();
  private final HBox extras;
  private final VBox head;
  private final VBox emptyState = new VBox(8);
  private final VBox attachmentsBox = new VBox(4);
  // 第 3 批：相邻条目导航（REQ-20260910-007 抽屉按钮 + BUG-20260903-001 冻结范围位置标注）
  private final Button prevBtn = new Button();
  private final Button nextBtn = new Button();
  private final Label navPos = new Label();
  /** 详情页签文案（对齐浏览器 DOC_LABEL；cases/coverage 为结构化测试页签 REQ-20261007-001）。 */
  private static final Map<String, String> DOC_TAB_LABEL = Map.of(
      "README.md", "说明",
      "design.md", "设计",
      "licenses.md", "开源许可",
      "cases", "测试用例",
      "coverage", "测试覆盖率",
      "test-report.md", "测试报告");

  DetailPane(BoardViewModel vm, Tr tr) {
    this.vm = vm;
    this.tr = tr;
    meta.textProperty().bind(tr.bind("未选择条目"));
    // buildNewForm 绑定 vm 属性，必须在 vm 赋值后调用（字段初始化器会先于构造器体执行）
    this.newForm = buildNewForm();
    box.setPadding(new Insets(10));
    box.setPrefWidth(430);
    box.getStyleClass().add("detail-surface");
    meta.getStyleClass().add("muted");
    VBox.setVgrow(docs, Priority.ALWAYS);
    docs.getSelectionModel().selectedItemProperty().addListener((obs, old, now) -> {
      if (now != null && now.getUserData() != null) {
        vm.loadDoc(String.valueOf(now.getUserData()));
      }
    });
    buildActions();
    this.extras = buildExtras();
    vm.selectedItem().addListener((obs, old, now) -> rebuildDocs());
    vm.allowedActions().addListener((javafx.collections.ListChangeListener<String>) change -> renderActions());
    formErrorLabel.textProperty().bind(Bindings.createStringBinding(() -> tr.t(vm.formError().get()),
        vm.formError(), tr.language()));
    formErrorLabel.getStyleClass().add("error-text");
    // 头部（原型 detail-head：类型 tag + 元信息行，大标题；相邻导航行）
    laneTag.getStyleClass().add("tag");
    laneTag.setManaged(false);
    laneTag.setVisible(false);
    itemTitle.getStyleClass().add("detail-title");
    itemTitle.setWrapText(true);
    HBox headRow = new HBox(10, laneTag, meta);
    headRow.setAlignment(Pos.CENTER_LEFT);
    prevBtn.textProperty().bind(tr.bind("← 上一条"));
    nextBtn.textProperty().bind(tr.bind("下一条 →"));
    prevBtn.getStyleClass().add("compact");
    nextBtn.getStyleClass().add("compact");
    prevBtn.setOnAction(e -> {
      vm.navPrev();
      refreshNavPos();
    });
    nextBtn.setOnAction(e -> {
      vm.navNext();
      refreshNavPos();
    });
    navPos.getStyleClass().add("muted");
    HBox navRow = new HBox(8, prevBtn, navPos, nextBtn);
    navRow.setAlignment(Pos.CENTER_LEFT);
    this.head = new VBox(6, headRow, itemTitle, navRow);

    // 空态（原型 .empty：居中标题 + 提示，未选中条目时替代全部内容区）
    emptyState.setAlignment(Pos.CENTER);
    Label emptyTitle = tr.label("选择一条需求");
    emptyTitle.getStyleClass().add("empty-title");
    Label emptySub = tr.label("在左侧查看详情、文档与可用操作。");
    emptySub.getStyleClass().add("muted");
    emptyState.getChildren().addAll(emptyTitle, emptySub);
    VBox.setVgrow(emptyState, Priority.ALWAYS);

    box.getChildren().addAll(emptyState, head, actionButtons, extras, attachmentsBox, docs);
    // 初始同步一次空态/内容可见性与按钮渲染（监听器只在选中变化时触发）
    rebuildDocs();
  }

  VBox node() {
    return box;
  }

  /** 新建表单（供 App 装入右侧抽屉）。 */
  VBox formNode() {
    return newForm;
  }

  /** 新建表单错误行（供 App 装入右侧抽屉）。 */
  Label formErrorNode() {
    return formErrorLabel;
  }

  /** 列表卡片图标入口：对当前选中条目执行编辑（先选中再调用）。 */
  void runEdit() {
    editSelected();
  }

  /** 列表卡片图标入口：对当前选中条目执行删除确认（先选中再调用）。 */
  void runDelete() {
    confirmDelete();
  }

  /** Dialog 是独立窗口，不继承主场景样式表；按当前深浅态单独挂载（App 弹窗共用）。 */
  static void applyTheme(Dialog<?> dialog) {
    dialog.getDialogPane().getStylesheets().add(UiTheme.currentUrl());
  }

  /** ISO 时间戳截短为「MM-dd HH:mm」（与列表卡片一致）。 */
  private static String shortTime(Object at) {
    String s = String.valueOf(at);
    return s.length() >= 16 ? s.substring(5, 16).replace('T', ' ') : s;
  }

  private void buildActions() {
    Button edit = new Button(Actions.EDIT);
    edit.setOnAction(e -> editSelected());
    Button delete = new Button(Actions.DELETE);
    delete.setOnAction(e -> confirmDelete());
    Button accept = new Button(Actions.ACCEPT);
    accept.setOnAction(e -> vm.transition("accepted", false));
    Button plan = new Button(Actions.PLAN);
    plan.setOnAction(e -> vm.transition("planned", false));
    Button unplan = new Button(Actions.UNPLAN);
    unplan.setOnAction(e -> vm.transition("accepted", false));
    Button rejectAccept = new Button(Actions.REJECT_ACCEPT);
    rejectAccept.setOnAction(e -> vm.transition("submitted", false));
    Button confirmDone = new Button(Actions.CONFIRM_DONE);
    confirmDone.setOnAction(e -> confirmDoneWithHold());
    Button returnPlanned = new Button(Actions.RETURN_PLANNED);
    returnPlanned.setOnAction(e -> vm.transition("planned", false));
    Button rejectDone = new Button(Actions.REJECT_DONE);
    rejectDone.setOnAction(e -> vm.transition("in-progress", false));
    Map<String, Button> byAction = new HashMap<>();
    byAction.put(Actions.EDIT, edit);
    byAction.put(Actions.DELETE, delete);
    byAction.put(Actions.ACCEPT, accept);
    byAction.put(Actions.PLAN, plan);
    byAction.put(Actions.UNPLAN, unplan);
    byAction.put(Actions.REJECT_ACCEPT, rejectAccept);
    byAction.put(Actions.CONFIRM_DONE, confirmDone);
    byAction.put(Actions.RETURN_PLANNED, returnPlanned);
    byAction.put(Actions.REJECT_DONE, rejectDone);
    for (Button button : byAction.values()) {
      button.disableProperty().bind(vm.writesAllowed().not());
      actionButtons.getChildren().add(button);
    }
    actionButtons.getProperties().put("byAction", byAction);
  }

  @SuppressWarnings("unchecked")
  private void renderActions() {
    Map<String, Button> byAction = (Map<String, Button>) actionButtons.getProperties().get("byAction");
    for (Map.Entry<String, Button> entry : byAction.entrySet()) {
      entry.getValue().setManaged(vm.allowedActions().contains(entry.getKey()));
      entry.getValue().setVisible(vm.allowedActions().contains(entry.getKey()));
    }
  }

  private void rebuildDocs() {
    docs.getTabs().clear();
    BoardItem item = vm.selectedItem().get();
    boolean none = item == null;
    head.setVisible(!none);
    head.setManaged(!none);
    actionButtons.setVisible(!none);
    actionButtons.setManaged(!none);
    extras.setVisible(!none);
    extras.setManaged(!none);
    docs.setVisible(!none);
    docs.setManaged(!none);
    emptyState.setVisible(none);
    emptyState.setManaged(none);
    refreshNavPos();
    if (none) {
      laneTag.setVisible(false);
      laneTag.setManaged(false);
      itemTitle.setText("");
      meta.setText("未选择条目");
      return;
    }
    laneTag.setText(Lanes.label(Lanes.laneOf(item.toStatus())));
    laneTag.setVisible(true);
    laneTag.setManaged(true);
    itemTitle.setText(item.title());
    meta.setText("单号 " + item.id() + " · 所有者 " + (item.owner() == null ? "—" : item.owner())
        + " · 创建 " + shortTime(item.createdAt()) + " · 更新 " + shortTime(item.updatedAt()));
    // 页签序列（对齐浏览器 drawerDocTabs）：README/设计固定 + licenses.md 插设计后 +
    // cases/coverage 固定结构化 + test-report.md 末位；缺失 .md 文档页签保留、内容为缺失说明
    List<String> docsList = vm.docsOf(item);
    List<String> tabs = new java.util.ArrayList<>(List.of("README.md", "design.md"));
    if (docsList.contains("licenses.md")) {
      tabs.add(tabs.indexOf("design.md") + 1, "licenses.md");
    }
    tabs.add("cases");
    tabs.add("coverage");
    if (docsList.contains("test-report.md")) {
      tabs.add("test-report.md");
    }
    for (String key : tabs) {
      Tab tab = new Tab(tr.t(DOC_TAB_LABEL.getOrDefault(key, key)));
      if ("cases".equals(key) || "coverage".equals(key)) {
        // 结构化测试页签（REQ-20261007-001）：数据源为条目 tests/*.json + coverage/summary.json；
        // userData 置 null → 选中不触发 loadDoc；coverage 无证据时与 cases 同源给空态提示
        tab.setUserData(null);
        Label label = new Label();
        label.setWrapText(true);
        if ("cases".equals(key)) {
          label.setText(evidenceText(item));
        } else {
          TestingEvidence.CoverageEvidence cov = vm.projectRoot().get() == null || item == null
              ? null : TestingEvidence.loadCoverage(boardRootOf(), item.id(), null);
          label.setText(cov == null || !"ok".equals(cov.status())
              ? tr.t("暂无测试覆盖率证据（条目目录 coverage/summary.json 缺失）。")
              : coverageText(cov));
        }
        tab.setContent(new VBox(label));
      } else {
        tab.setUserData(key);
        // 每个 Tab 独立 Label：同一 Node 只能有一个父节点，共用实例会只剩最后一个 Tab 持有内容
        Label label = new Label();
        label.setWrapText(true);
        label.textProperty().bind(vm.docContent());
        tab.setContent(new VBox(label));
      }
      docs.getTabs().add(tab);
    }
    renderAttachments(item);
    // 初始挂载与切换条目时都与 allowedActions 对齐一次（监听器只报变更）
    renderActions();
    // 默认落「说明」页签（选中变化触发 loadDoc；README 缺失时缺失说明随页签呈现）
    docs.getSelectionModel().selectFirst();
  }

  /** 相邻导航位置刷新（含边界禁用）。 */
  private void refreshNavPos() {
    String pos = vm.navPos();
    navPos.setText(pos);
    boolean none = pos.isEmpty();
    prevBtn.setDisable(none);
    nextBtn.setDisable(none);
  }

  /** 结构化测试证据文本（cases / coverage 页签与「测试证据」弹窗同源）。 */
  private String evidenceText(BoardItem item) {
    TestingEvidence.Evidence evidence = vm.projectRoot().get() == null || item == null
        ? null
        : TestingEvidence.load(boardRootOf(), item.id());
    TestingEvidence.Presentation presentation = TestingEvidence.presentation(evidence);
    if (presentation.empty()) {
      return tr.t("暂无结构化测试用例证据（条目目录 tests/*.json 缺失）。");
    }
    StringBuilder text = new StringBuilder();
    for (TestingEvidence.Row row : presentation.rows()) {
      text.append(row.id()).append(" — 分析：").append(row.analysisStatus())
          .append(" · 开发：").append(row.developStatus()).append('\n');
    }
    if (presentation.totals() != null) {
      text.append('\n').append(tr.t("全量用例：")).append(presentation.totals().total())
          .append("（").append(tr.t("通过")).append(' ').append(presentation.totals().passed())
          .append('）');
    }
    return text.toString();
  }

  /** 覆盖率摘要文本（coverage 页签：summary.json changed/all 统计）。 */
  private String coverageText(TestingEvidence.CoverageEvidence cov) {
    StringBuilder text = new StringBuilder(tr.t("分支覆盖率证据（条目目录 coverage/summary.json）"));
    if (cov.summary() != null && cov.summary().path("changed").isObject()) {
      var changed = cov.summary().path("changed");
      text.append("\nchanged：").append(changed.path("covered").asInt()).append(" / ")
          .append(changed.path("total").asInt());
    }
    if (cov.htmlAvailable()) {
      text.append('\n').append(tr.t("HTML 报告：条目目录 coverage/html/index.html"));
    }
    return text.toString();
  }

  /** 条目附件清单（条目目录 attachments/ 实际文件；点击查看大图）。 */
  private void renderAttachments(BoardItem item) {
    attachmentsBox.getChildren().clear();
    attachmentsBox.setManaged(false);
    attachmentsBox.setVisible(false);
    if (item == null || vm.projectRoot().get() == null) {
      return;
    }
    java.nio.file.Path dir = board.core.BoardPaths.itemsRoot(boardRootOf())
        .resolve("requirement".equals(item.type()) ? "requirements" : "bugs")
        .resolve(item.id()).resolve("attachments");
    if (!java.nio.file.Files.isDirectory(dir)) {
      return;
    }
    List<String> names;
    try (var stream = java.nio.file.Files.list(dir)) {
      names = stream.filter(java.nio.file.Files::isRegularFile)
          .map(p -> p.getFileName().toString()).sorted().toList();
    } catch (java.io.IOException e) {
      names = List.of();
    }
    if (names.isEmpty()) {
      return;
    }
    attachmentsBox.setManaged(true);
    attachmentsBox.setVisible(true);
    Label attachHead = tr.label("附件（点击查看大图）");
    attachHead.getStyleClass().add("muted");
    attachmentsBox.getChildren().add(attachHead);
    for (String name : names) {
      javafx.scene.control.Hyperlink link = new javafx.scene.control.Hyperlink(name);
      link.setOnAction(e -> previewAttachment(dir.resolve(name)));
      attachmentsBox.getChildren().add(link);
    }
  }

  private void confirmDelete() {
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle(tr.t("删除确认"));
    dialog.setContentText(tr.t("确认删除该待接受条目？目录与状态将一并移除（留痕提交随删，不自动 push）。"));
    dialog.getDialogPane().getButtonTypes().addAll(ButtonType.OK, ButtonType.CANCEL);
    applyTheme(dialog);
    dialog.showAndWait().ifPresent(type -> {
      if (type == ButtonType.OK) {
        vm.deleteItem();
      }
    });
  }

  private void confirmDoneWithHold() {
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle(tr.t("确认完成"));
    dialog.setContentText(tr.t("若存在未答人工决策将被拦截；确要按现状完成，请点「应用」按钮（等同二次确认 --force 强制完成）。"));
    dialog.getDialogPane().getButtonTypes().addAll(ButtonType.OK, ButtonType.APPLY, ButtonType.CANCEL);
    Button applyButton = (Button) dialog.getDialogPane().lookupButton(ButtonType.APPLY);
    applyButton.setText(tr.t("强制完成"));
    applyTheme(dialog);
    dialog.showAndWait().ifPresent(type -> {
      if (type == ButtonType.OK) {
        vm.transition("done", false);
      }
      if (type == ButtonType.APPLY) {
        vm.transition("done", true);
      }
    });
  }

  private void editSelected() {
    BoardItem item = vm.selectedItem().get();
    if (item == null) {
      return;
    }
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle(tr.t("编辑（仅待接受）"));
    TextField title = new TextField(item.title());
    TextArea description = new TextArea();
    description.setPromptText(tr.t("描述（README 描述/现象节整体替换）"));
    VBox form = new VBox(8, tr.label("标题"), title, tr.label("描述"), description);
    form.setPadding(new Insets(8));
    dialog.getDialogPane().setContent(form);
    dialog.getDialogPane().getButtonTypes().addAll(ButtonType.OK, ButtonType.CANCEL);
    applyTheme(dialog);
    dialog.showAndWait().ifPresent(type -> {
      if (type == ButtonType.OK) {
        vm.editItem(title.getText(), description.getText());
      }
    });
  }

  private VBox buildNewForm() {
    TextField title = new TextField();
    tr.prompt(title, "标题（去空白非空，≤120 字）");
    title.textProperty().bindBidirectional(vm.formTitle());
    TextArea description = new TextArea();
    tr.prompt(description, "描述（可空）");
    description.textProperty().bindBidirectional(vm.formDescription());
    javafx.scene.control.ToggleGroup typeGroup = new javafx.scene.control.ToggleGroup();
    javafx.scene.control.RadioButton reqType = new javafx.scene.control.RadioButton();
    reqType.textProperty().bind(tr.bind("需求"));
    javafx.scene.control.RadioButton bugType = new javafx.scene.control.RadioButton();
    bugType.textProperty().bind(tr.bind("Bug"));
    reqType.setToggleGroup(typeGroup);
    bugType.setToggleGroup(typeGroup);
    reqType.selectedProperty().addListener((obs, old, now) -> vm.formType().set(now ? "requirement" : "bug"));
    reqType.setSelected(true);
    CheckBox acceptNow = new CheckBox();
    acceptNow.textProperty().bind(tr.bind("创建并接受"));
    acceptNow.selectedProperty().bindBidirectional(vm.formAccept());
    Button addShot = tr.button("添加截图…");
    addShot.setOnAction(e -> {
      FileChooser chooser = new FileChooser();
      chooser.setTitle(tr.t("选择截图（≤9 张，单张 ≤8MB，图片）"));
      List<java.io.File> picked = chooser.showOpenMultipleDialog(addShot.getScene().getWindow());
      if (picked != null) {
        for (java.io.File file : picked) {
          try {
            byte[] data = java.nio.file.Files.readAllBytes(file.toPath());
            vm.formAttachments().add(new board.core.AttachmentRules.NewAttachment(file.getName(), null, data));
          } catch (java.io.IOException ignored) {
            // 读取失败跳过该张（校验层另行反馈张数/大小）
          }
        }
      }
    });
    ListView<String> shots = new ListView<>();
    shots.setPrefHeight(72);
    shots.setItems(javafx.collections.FXCollections.observableArrayList());
    vm.formAttachments().addListener((javafx.collections.ListChangeListener<board.core.AttachmentRules.NewAttachment>) change -> {
      javafx.collections.ObservableList<String> names = javafx.collections.FXCollections.observableArrayList();
      vm.formAttachments().forEach(att -> names.add(att.name()));
      shots.setItems(names);
    });
    Button removeShot = tr.button("移除选中截图");
    removeShot.setOnAction(e -> {
      int index = shots.getSelectionModel().getSelectedIndex();
      if (index >= 0 && index < vm.formAttachments().size()) {
        vm.formAttachments().remove(index);
      }
    });
    Button previewShot = tr.button("预览选中截图");
    previewShot.setOnAction(e -> {
      int index = shots.getSelectionModel().getSelectedIndex();
      if (index >= 0 && index < vm.formAttachments().size()) {
        board.core.AttachmentRules.NewAttachment att = vm.formAttachments().get(index);
        previewBytes(att.name(), att.data());
      }
    });
    Button submit = tr.button("创建");
    submit.disableProperty().bind(vm.writesAllowed().not());
    submit.setOnAction(e -> vm.createItem());
    Button cancel = tr.button("取消");
    cancel.setOnAction(e -> vm.cancelCreate());
    HBox typeRow = new HBox(10, reqType, bugType, acceptNow);
    HBox actionRow = new HBox(10, submit, cancel);
    submit.getStyleClass().add("primary");
    VBox form = new VBox(10, title, typeRow, description,
        new HBox(8, addShot, removeShot, previewShot), shots, actionRow);
    return form;
  }

  private HBox buildExtras() {
    Button aiDev = tr.button("AI 开发提示词");
    aiDev.setOnAction(e -> showPrompt("AI 开发调度提示词（复制到 Agent 会话执行）", vm.devPrompt()));
    Button aiRefine = tr.button("AI 分析提示词");
    aiRefine.setOnAction(e -> showPrompt("AI 分析调度提示词（复制到 Agent 会话执行）", vm.refinePrompt()));
    Button holdAnswer = tr.button("待决作答…");
    holdAnswer.setOnAction(e -> answerHoldDialog());
    Button holdResume = tr.button("待决复工");
    holdResume.setOnAction(e -> vm.resumeHold());
    Button commits = tr.button("提交面板…");
    commits.setOnAction(e -> showCommits());
    Button evidence = tr.button("测试证据…");
    evidence.setOnAction(e -> showEvidence());
    Button discussion = tr.button("文档讨论…");
    discussion.setOnAction(e -> showDiscussion());
    HBox extras = new HBox(8, aiDev, aiRefine, holdAnswer, holdResume, commits, evidence, discussion);
    extras.getStyleClass().add("extras");
    return extras;
  }

  private void showPrompt(String title, String content) {
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle(title);
    dialog.setHeaderText(title + "（可复制）");
    TextArea area = new TextArea(content);
    area.setWrapText(true);
    area.setPrefRowCount(16);
    dialog.getDialogPane().setContent(area);
    dialog.getDialogPane().getButtonTypes().add(ButtonType.CLOSE);
    applyTheme(dialog);
    dialog.showAndWait();
  }

  private void answerHoldDialog() {
    BoardItem item = vm.selectedItem().get();
    List<String> questions = vm.holdQuestions(item);
    if (questions.isEmpty()) {
      showPrompt("待决作答", "当前条目没有待人工决策问题。");
      return;
    }
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle("待决作答（" + questions.size() + " 项）");
    VBox form = new VBox(8);
    Map<String, TextField> fields = new HashMap<>();
    for (String question : questions) {
      String qid = question.substring(0, question.indexOf(':'));
      TextField field = new TextField();
      field.setPromptText(question);
      fields.put(qid, field);
      form.getChildren().addAll(new Label(question), field);
    }
    dialog.getDialogPane().setContent(form);
    dialog.getDialogPane().getButtonTypes().addAll(ButtonType.OK, ButtonType.CANCEL);
    applyTheme(dialog);
    dialog.showAndWait().ifPresent(type -> {
      if (type == ButtonType.OK) {
        Map<String, String> answers = new HashMap<>();
        fields.forEach((id, field) -> answers.put(id, field.getText()));
        vm.answerHold(answers);
      }
    });
  }

  private void showEvidence() {
    BoardItem item = vm.selectedItem().get();
    TestingEvidence.Evidence evidence = vm.projectRoot().get() == null || item == null
        ? null
        : TestingEvidence.load(boardRootOf(), item.id());
    TestingEvidence.Presentation presentation = TestingEvidence.presentation(evidence);
    StringBuilder text = new StringBuilder("结构化测试证据（条目目录 tests/*.json + coverage/summary.json）\n\n");
    for (TestingEvidence.Row row : presentation.rows()) {
      text.append(row.id()).append(" — 分析：").append(row.analysisStatus())
          .append(" · 开发：").append(row.developStatus()).append('\n');
    }
    text.append("\n分析红灯：").append(presentation.analysisRed())
        .append(" · 开发核验：").append(presentation.developVerified());
    if (presentation.problems() != null) {
      for (String problem : presentation.problems()) {
        text.append('\n').append(problem);
      }
    }
    showPrompt("测试证据", text.toString());
  }

  private java.nio.file.Path boardRootOf() {
    return board.core.BoardPaths.boardRootFrom(vm.projectRoot().get());
  }

  /** 文档讨论菜单（人工定界 2026-10-23：首期不迁移讨论面板，仅保留菜单入口；
   *  如实展示 runtime/discussions 记录概况，不做轮次操作与提示词生成）。 */
  private void showDiscussion() {
    BoardItem item = vm.selectedItem().get();
    if (item == null || vm.projectRoot().get() == null) {
      showPrompt("文档讨论", "先选择条目再查看文档讨论。");
      return;
    }
    List<Discussions.DiscussionMeta> metas =
        new Discussions(java.time.Clock.systemUTC()).listFor(boardRootOf(), item.id());
    if (metas.isEmpty()) {
      showPrompt("文档讨论", "该条目暂无文档讨论（runtime/discussions 无记录）。讨论能力未纳入首期，数据照常保留。");
      return;
    }
    Discussions.DiscussionMeta meta = metas.get(0);
    showPrompt("文档讨论（" + item.id() + "）",
        "讨论 " + meta.id + " · 共 " + meta.rounds.size() + " 轮 · 版本 v" + meta.version
            + " · 最近更新 " + meta.updatedAt
            + "\n\n讨论操作未纳入首期；完整纪要见 runtime/discussions。");
  }

  /** 附件文件预览：读盘失败可重试，解码失败经 previewBytes 反馈。 */
  private void previewAttachment(java.nio.file.Path file) {
    byte[] data;
    try {
      data = java.nio.file.Files.readAllBytes(file);
    } catch (java.io.IOException e) {
      if (confirmRetry(file.getFileName().toString(), "读取失败：" + e.getMessage())) {
        previewAttachment(file);
      }
      return;
    }
    previewBytes(file.getFileName().toString(), data);
  }

  /** 大图预览：可平移滚动；解码失败弹错误框并可重试（重新解码）。 */
  static void previewBytes(String name, byte[] data) {
    javafx.scene.image.Image image =
        new javafx.scene.image.Image(new java.io.ByteArrayInputStream(data));
    if (image.isError()) {
      if (confirmRetry(name, "图片解码失败：" + image.getException().getMessage())) {
        previewBytes(name, data);
      }
      return;
    }
    javafx.scene.image.ImageView view = new javafx.scene.image.ImageView(image);
    view.setPreserveRatio(true);
    view.setFitWidth(Math.min(720, image.getWidth()));
    javafx.scene.control.ScrollPane scroll = new javafx.scene.control.ScrollPane(view);
    scroll.setPrefSize(760, 560);
    scroll.setPannable(true);
    Dialog<ButtonType> dialog = new Dialog<>();
    dialog.setTitle("预览：" + name);
    dialog.setHeaderText(null);
    dialog.getDialogPane().setContent(scroll);
    dialog.getDialogPane().getButtonTypes().add(ButtonType.CLOSE);
    applyTheme(dialog);
    dialog.showAndWait();
  }

  /** 失败反馈 + 重试确认：返回是否选择重试。 */
  private static boolean confirmRetry(String name, String message) {
    javafx.scene.control.Alert alert = new javafx.scene.control.Alert(
        javafx.scene.control.Alert.AlertType.ERROR);
    alert.setTitle("附件加载失败");
    alert.setHeaderText(name);
    alert.setContentText(message);
    alert.getDialogPane().getButtonTypes().addAll(ButtonType.CLOSE,
        new ButtonType("重试", javafx.scene.control.ButtonBar.ButtonData.OTHER));
    applyTheme(alert);
    return alert.showAndWait().filter(t -> t.getText().equals("重试")).isPresent();
  }

  /** 提交面板：条目提交留痕索引（宽口径：主题含单号即关联；不自动 push）。 */
  private void showCommits() {
    BoardItem item = vm.selectedItem().get();
    if (item == null || vm.projectRoot().get() == null) {
      showPrompt("提交面板", "先选择条目再查看提交留痕。");
      return;
    }
    Map<String, GitTrail.ItemCommits> index =
        new GitTrail().itemCommitStatusIndex(boardRootOf(), vm.projectRoot().get());
    StringBuilder text = new StringBuilder("条目提交留痕（宽口径：提交主题含单号即关联；均只 commit 不 push）\n\n");
    GitTrail.ItemCommits mine = index.get(item.id());
    if (mine == null || mine.commits() == 0) {
      text.append("当前条目 ").append(item.id()).append("：暂无提交留痕。");
    } else {
      text.append("当前条目 ").append(item.id()).append("：").append(mine.commits())
          .append(" 次提交，最近 ").append(mine.lastCommittedAt());
    }
    if (!index.isEmpty()) {
      text.append("\n\n全部条目留痕：");
      index.entrySet().stream()
          .sorted((a, b) -> Integer.compare(b.getValue().commits(), a.getValue().commits()))
          .limit(20)
          .forEach(e -> text.append("\n").append(e.getKey()).append(" — ")
              .append(e.getValue().commits()).append(" 次"));
    }
    showPrompt("提交面板", text.toString());
  }
}
