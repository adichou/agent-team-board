package board.vm;

import board.core.Actions;
import board.core.AtbException;
import board.core.AttachmentRules;
import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardService;
import board.core.Discussions;
import board.core.GitTrail;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.Lanes;
import board.core.ProjectRegistry;
import board.core.SearchRules;
import board.core.SortKeys;
import board.core.TransitionRules;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executor;
import javafx.beans.property.BooleanProperty;
import javafx.beans.property.ListProperty;
import javafx.beans.property.ObjectProperty;
import javafx.beans.property.ReadOnlyBooleanProperty;
import javafx.beans.property.ReadOnlyObjectProperty;
import javafx.beans.property.ReadOnlyStringProperty;
import javafx.beans.property.ReadOnlyStringWrapper;
import javafx.beans.property.SimpleBooleanProperty;
import javafx.beans.property.SimpleListProperty;
import javafx.beans.property.SimpleObjectProperty;
import javafx.beans.property.SimpleStringProperty;
import javafx.beans.property.StringProperty;
import javafx.collections.FXCollections;
import javafx.collections.ObservableList;

/**
 * 主视图模型：项目上下文（三态 + 代际令牌防迟到覆盖）、六档浏览、搜索排序、
 * 详情文档、表单校验、忙碌与失败保留、状态冲突解释——业务规则全部下沉 board.core。
 * worker/apply 执行器注入（测试用同步执行器；UI 用后台线程 + FX 线程应用）。
 */
public final class BoardViewModel {

  /** 服务集合。 */
  public record ServiceBundle(BoardService board, ItemRepo items, board.core.HoldStore holds, GitTrail git,
      Discussions discussions, ProjectRegistry registry) {}

  private final ServiceBundle services;
  private final Executor worker;
  private final Executor apply;

  private final ObjectProperty<Path> projectRoot = new SimpleObjectProperty<>();
  private final StringProperty projectState = new SimpleStringProperty("none");
  private final StringProperty projectPathLabel = new SimpleStringProperty("");
  private final ListProperty<BoardItem> visibleItems =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final ListProperty<Lanes.LabelCount> laneCounts =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty activeLane = new SimpleStringProperty("submitted");
  private final StringProperty searchQuery = new SimpleStringProperty("");
  private final StringProperty sortKey = new SimpleStringProperty(SortKeys.DEFAULT);
  private final ObjectProperty<BoardItem> selectedItem = new SimpleObjectProperty<>();
  private final ListProperty<String> allowedActions = new SimpleListProperty<>(FXCollections.observableArrayList());
  private final StringProperty docName = new SimpleStringProperty("");
  private final StringProperty docStatus = new SimpleStringProperty("");
  private final StringProperty docContent = new SimpleStringProperty("");
  private final BooleanProperty busy = new SimpleBooleanProperty(false);
  private final StringProperty error = new SimpleStringProperty("");
  private final StringProperty conflictNotice = new SimpleStringProperty("");
  private final BooleanProperty formVisible = new SimpleBooleanProperty(false);
  private final StringProperty formTitle = new SimpleStringProperty("");
  private final StringProperty formDescription = new SimpleStringProperty("");
  private final StringProperty formType = new SimpleStringProperty("requirement");
  private final BooleanProperty formAccept = new SimpleBooleanProperty(false);
  private final StringProperty formError = new SimpleStringProperty("");
  private final ObservableList<AttachmentRules.NewAttachment> formAttachments =
      FXCollections.observableArrayList();
  private final ObservableList<String> batchChecks = FXCollections.observableArrayList();
  private final javafx.beans.property.ReadOnlyStringWrapper batchReport =
      new javafx.beans.property.ReadOnlyStringWrapper(this, "batchReport");
  private final StringProperty truncationNotice = new SimpleStringProperty("");
  private final ListProperty<BoardItem> allItems = new SimpleListProperty<>(FXCollections.observableArrayList());
  private final BooleanProperty pollOk = new SimpleBooleanProperty(true);
  private final StringProperty staleNotice = new SimpleStringProperty("");
  // 第 3 批（REQ-20261023-003）：文档内容搜索命中（REQ-20260906-015 docs 部分）与反馈条
  private final ListProperty<board.core.DocSearch.DocHit> docsHits =
      new SimpleListProperty<>(FXCollections.observableArrayList());
  private final BooleanProperty docsTruncated = new SimpleBooleanProperty(false);
  private final StringProperty searchFeedback = new SimpleStringProperty("");
  private String lastDocsQuery;
  // 第 3 批：相邻条目导航冻结快照（BUG-20260903-001 同状态范围口径）
  private List<String> navScope = List.of();

  private long generation = 0;
  private Path boardRoot;

  public BoardViewModel(ServiceBundle services, Executor worker, Executor apply) {
    this.services = services;
    this.worker = worker;
    this.apply = apply;
  }

  // ---------- 属性 ----------

  public ReadOnlyObjectProperty<Path> projectRoot() {
    return projectRoot;
  }

  public ReadOnlyStringProperty projectState() {
    return projectState;
  }

  public ReadOnlyStringProperty projectPathLabel() {
    return projectPathLabel;
  }

  public ListProperty<BoardItem> visibleItems() {
    return visibleItems;
  }

  public ListProperty<Lanes.LabelCount> laneCounts() {
    return laneCounts;
  }

  public StringProperty activeLane() {
    return activeLane;
  }

  public StringProperty searchQuery() {
    return searchQuery;
  }

  public StringProperty sortKey() {
    return sortKey;
  }

  public ObjectProperty<BoardItem> selectedItem() {
    return selectedItem;
  }

  public ListProperty<String> allowedActions() {
    return allowedActions;
  }

  public StringProperty docName() {
    return docName;
  }

  public StringProperty docStatus() {
    return docStatus;
  }

  public StringProperty docContent() {
    return docContent;
  }

  public ReadOnlyBooleanProperty busy() {
    return busy;
  }

  public ReadOnlyStringProperty error() {
    return error;
  }

  public ReadOnlyStringProperty conflictNotice() {
    return conflictNotice;
  }

  public BooleanProperty formVisible() {
    return formVisible;
  }

  public StringProperty formTitle() {
    return formTitle;
  }

  public StringProperty formDescription() {
    return formDescription;
  }

  public StringProperty formType() {
    return formType;
  }

  public BooleanProperty formAccept() {
    return formAccept;
  }

  public ReadOnlyStringProperty formError() {
    return formError;
  }

  public ObservableList<AttachmentRules.NewAttachment> formAttachments() {
    return formAttachments;
  }

  public ObservableList<String> batchChecks() {
    return batchChecks;
  }

  /** 批量操作逐项报告（每条目一行成功/失败及原因），界面据此展示结果清单。 */
  public javafx.beans.property.ReadOnlyStringProperty batchReport() {
    return batchReport.getReadOnlyProperty();
  }

  public ReadOnlyStringProperty truncationNotice() {
    return truncationNotice;
  }

  /** 写操作闸门：已接入项目才开放写。 */
  public javafx.beans.binding.BooleanExpression writesAllowed() {
    return busy.not().and(projectState.isEqualTo("ready"));
  }

  /** 测试钩子：置忙碌态。 */
  public void markBusyForTest() {
    busy.set(true);
  }

  /** 测试钩子：直接设定相邻导航冻结快照（覆盖条目不在快照内的分支）。 */
  public void setNavScopeForTest(List<String> ids) {
    navScope = List.copyOf(ids);
  }

  /** 测试钩子：全量条目。 */
  public ObservableList<BoardItem> allItemsForTest() {
    return allItems.get();
  }

  /** 轮询健康（true = 最近一次自动刷新成功）。 */
  public ReadOnlyBooleanProperty pollOk() {
    return pollOk;
  }

  /** 刷新失败提示（保留旧数据时标明；成功清空）。 */
  public ReadOnlyStringProperty staleNotice() {
    return staleNotice;
  }

  /** 文档内容搜索命中（REQ-20260906-015 docs 部分；点击定位条目与文档）。 */
  public ListProperty<board.core.DocSearch.DocHit> docsHits() {
    return docsHits;
  }

  /** 文档命中是否超限截断（50 条上限）。 */
  public ReadOnlyBooleanProperty docsTruncated() {
    return docsTruncated;
  }

  /** 搜索反馈条（命中条目 N 项 / 当前档可见 M 项；无搜索为空）。 */
  public ReadOnlyStringProperty searchFeedback() {
    return searchFeedback;
  }

  // ---------- 项目与刷新 ----------

  /** 打开项目（登记注册表；清理选择、勾选与搜索词——切换项目按项目重置，浏览器同口径；代际 +1 后刷新）。 */
  public void openProject(Path root) {
    generation++;
    projectRoot.set(root);
    selectedItem.set(null);
    batchChecks.clear();
    formVisible.set(false);
    docName.set("");
    docStatus.set("");
    docContent.set("");
    searchQuery.set("");
    docsHits.clear();
    docsTruncated.set(false);
    searchFeedback.set("");
    lastDocsQuery = null;
    navScope = List.of();
    applyState(root);
    if (root != null && "ready".equals(projectState.get())) {
      services.registry().register(root, true);
    }
    refreshBoard();
  }

  private void applyState(Path root) {
    if (root == null) {
      projectState.set("none");
      projectPathLabel.set("");
      boardRoot = null;
      return;
    }
    boardRoot = board.core.BoardPaths.boardRootFrom(root);
    if (boardRoot == null) {
      projectState.set("uninitialized");
    } else {
      projectState.set("ready");
    }
    projectPathLabel.set(root.toAbsolutePath().normalize().toString());
  }

  /** 刷新看板（worker 载入；apply 检查代际后应用；失败保留旧内容并置错误）。 */
  public void refreshBoard() {
    Path project = projectRoot.get();
    if (project == null) {
      return;
    }
    long gen = generation;
    busy.set(true);
    error.set("");
    worker.execute(() -> {
      BoardService.BoardPayload payload;
      try {
        payload = services.board().loadBoard(project);
      } catch (RuntimeException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set("看板读取失败：" + e.getMessage() + "（可重试）");
        });
        return;
      }
      apply.execute(() -> {
        if (gen != generation) {
          return;
        }
        busy.set(false);
        boardRoot = payload.boardRoot();
        List<BoardItem> items = payload.items();
        applyItems(items);
      });
    });
  }

  /** 轮询静默刷新（浏览器 2s 轮询的桌面等价）：不置 busy、保留选择/档位/搜索；
   *  失败保留旧数据并置 staleNotice + pollOk=false；迟到结果代际守卫。 */
  public void pollRefresh() {
    Path project = projectRoot.get();
    if (project == null) {
      return;
    }
    long gen = generation;
    worker.execute(() -> {
      BoardService.BoardPayload payload;
      try {
        payload = services.board().loadBoard(project);
      } catch (RuntimeException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          pollOk.set(false);
          staleNotice.set("刷新失败：" + e.getMessage() + "（已保留上次数据，可重试）");
        });
        return;
      }
      apply.execute(() -> {
        if (gen != generation) {
          return;
        }
        pollOk.set(true);
        staleNotice.set("");
        boardRoot = payload.boardRoot();
        applyItems(payload.items());
      });
    });
  }

  private void applyItems(List<BoardItem> items) {    // 防别名：调用方可能传 allItems.get() 本身，setAll 会先清空导致清空后自加（add 空集）
    allItems.setAll(List.copyOf(items));
    List<ItemStatus> statuses = items.stream().map(BoardItem::toStatus).toList();
    laneCounts.setAll(Lanes.counts(statuses, activeLane.get()));
    SearchRules.LaneView view = SearchRules.applyLane(statuses, activeLane.get(), searchQuery.get());
    List<ItemStatus> sorted = SortKeys.sort(view.visible(), sortKey.get());
    List<BoardItem> ordered = sorted.stream().map(st -> items.stream()
        .filter(i -> i.id().equals(st.id)).findFirst().orElseThrow()).toList();
    visibleItems.setAll(ordered);
    truncationNotice.set(view.notice());
    // 搜索反馈条（REQ-20260906-015：跨档命中总数 + 当前档可见数；口径对齐浏览器 boardCountHint）
    String q = searchQuery.get();
    if (q.isEmpty()) {
      searchFeedback.set("");
    } else {
      int total = SearchRules.itemHitCount(statuses, q);
      int visible = ordered.size();
      searchFeedback.set(visible > 0
          ? "搜索命中条目 " + total + " 项（当前档可见 " + visible + " 项）"
          : "搜索命中条目 " + total + " 项（当前档可见 0 项）：当前档无可见命中，切换状态筛选可查看其他档命中");
    }
    // 相邻导航冻结快照：按存活条目剔除已删单号（快照缺失保持空）
    if (!navScope.isEmpty()) {
      java.util.Set<String> alive =
          items.stream().map(BoardItem::id).collect(java.util.stream.Collectors.toSet());
      navScope = navScope.stream().filter(alive::contains).toList();
    }
    if (selectedItem.get() != null) {
      items.stream().filter(i -> i.id().equals(selectedItem.get().id())).findFirst()
          .ifPresentOrElse(selectedItem::set, () -> selectedItem.set(null));
      if (selectedItem.get() != null) {
        allowedActions.setAll(Actions.allowed(selectedItem.get()));
      }
    }
  }

  // ---------- 浏览 ----------

  /** 切换档位（非法拒绝，保持原档）。 */
  public void setLane(String lane) {
    if (!Lanes.isValidFilter(lane)) {
      return;
    }
    activeLane.set(lane);
    batchChecks.clear();
    applyItems(allItems.get());
  }

  /** 设置搜索词（叠加当前档；非空时并行发起条目文档内容搜索）。 */
  public void setSearch(String q) {
    searchQuery.set(SearchRules.normalize(q));
    applyItems(allItems.get());
    scheduleDocSearch();
  }

  /** 一键清空搜索（无结果空态恢复；文档命中与反馈一并清空）。 */
  public void clearSearch() {
    searchQuery.set("");
    applyItems(allItems.get());
    docsHits.clear();
    docsTruncated.set(false);
    lastDocsQuery = null;
  }

  /**
   * 文档内容搜索（worker 执行；apply 代际 + 关键词双重守卫，迟到结果不落地）；
   * 同词不重复搜索；空关键词 / 未接入项目只清空。
   */
  private void scheduleDocSearch() {
    String q = searchQuery.get();
    if (q.isEmpty() || boardRoot == null) {
      docsHits.clear();
      docsTruncated.set(false);
      lastDocsQuery = null;
      return;
    }
    if (q.equals(lastDocsQuery)) {
      return;
    }
    long gen = generation;
    Path root = boardRoot;
    List<String> ids = allItems.get().stream().map(BoardItem::id).toList();
    worker.execute(() -> {
      board.core.DocSearch.SearchResult result = board.core.DocSearch.search(root, ids, q);
      apply.execute(() -> {
        if (gen != generation || !q.equals(searchQuery.get())) {
          return;
        }
        lastDocsQuery = q;
        docsHits.setAll(result.hits());
        docsTruncated.set(result.truncated());
      });
    });
  }

  /** 切换排序（非法回退默认）。 */
  public void setSort(String key) {
    sortKey.set(SortKeys.isValid(key) ? key : SortKeys.DEFAULT);
    applyItems(allItems.get());
  }

  /** 选中条目（加载详情与默认文档；null 清空选择）。 */
  public void select(BoardItem item) {
    selectedItem.set(item);
    if (item == null) {
      allowedActions.clear();
      docName.set("");
      docStatus.set("");
      docContent.set("");
      navScope = List.of();
      return;
    }
    allowedActions.setAll(Actions.allowed(item));
    // 相邻导航冻结快照：同状态范围（BUG-20260903-001：状态流转后导航不漂移）
    navScope = allItems.get().stream()
        .filter(i -> i.status().equals(item.status())).map(BoardItem::id).toList();
    List<String> docs = docsOf(item);
    loadDoc(docs.isEmpty() ? "README.md" : docs.get(0));
  }

  /** 相邻条目导航：上一条（边界停止返回 false）。 */
  public boolean navPrev() {
    return navMove(-1);
  }

  /** 相邻条目导航：下一条（边界停止返回 false）。 */
  public boolean navNext() {
    return navMove(1);
  }

  private boolean navMove(int delta) {
    BoardItem cur = selectedItem.get();
    if (cur == null) {
      return false;
    }
    int idx = navScope.indexOf(cur.id());
    if (idx < 0) {
      return false;
    }
    int target = idx + delta;
    if (target < 0 || target >= navScope.size()) {
      return false;
    }
    String id = navScope.get(target);
    allItems.get().stream().filter(i -> i.id().equals(id)).findFirst().ifPresent(this::select);
    return true;
  }

  /** 相邻导航位置（「n / total」；未选中为空）。 */
  public String navPos() {
    BoardItem cur = selectedItem.get();
    if (cur == null) {
      return "";
    }
    int idx = navScope.indexOf(cur.id());
    return idx < 0 ? "" : (idx + 1) + " / " + navScope.size();
  }

  /** 文档搜索命中定位：选中条目并加载命中文档（条目已删则忽略）。 */
  public void openDocHit(board.core.DocSearch.DocHit hit) {
    if (hit == null) {
      return;
    }
    allItems.get().stream().filter(i -> i.id().equals(hit.id())).findFirst()
        .ifPresent(item -> {
          select(item);
          loadDoc(hit.name());
        });
  }

  /** 加载文档（缺失明确说明，不生成虚假内容）。 */
  public void loadDoc(String name) {
    if (selectedItem.get() == null) {
      return;
    }
    try {
      String content = services.items().readDoc(boardRoot, selectedItem.get().id(), name);
      docName.set(name);
      docStatus.set("ok");
      docContent.set(content);
    } catch (AtbException e) {
      docName.set(name);
      docStatus.set("missing");
      docContent.set("文档不存在：" + name + "（" + e.getMessage() + "）");
    }
  }

  // ---------- 新建 ----------

  /** 打开新建面板（清空上次输入）。 */
  public void startCreate() {
    formVisible.set(true);
    formTitle.set("");
    formDescription.set("");
    formType.set("requirement");
    formAccept.set(false);
    formError.set("");
    formAttachments.clear();
  }

  /** 提交创建（忙碌阻断；失败保留输入可重试；成功收起并刷新）。 */
  public void createItem() {
    if (busy.get()) {
      return;
    }
    if (!"ready".equals(projectState.get())) {
      return;
    }
    String title;
    try {
      title = board.core.TitleRules.validate(formTitle.get());
    } catch (AtbException e) {
      formError.set(e.getMessage());
      return;
    }
    List<AttachmentRules.NewAttachment> attachments;
    try {
      AttachmentRules.parse(List.copyOf(formAttachments));
      attachments = List.copyOf(formAttachments);
    } catch (AtbException e) {
      formError.set(e.getMessage());
      return;
    }
    long gen = generation;
    busy.set(true);
    formError.set("");
    error.set("");
    worker.execute(() -> {
      try {
        ItemRepo.CreateCommand cmd = new ItemRepo.CreateCommand(
            "bug".equals(formType.get()) ? board.core.ItemType.BUG : board.core.ItemType.REQUIREMENT,
            title, formDescription.get(), null, "board", attachments, formAccept.get());
        ItemStatus created = services.items().create(boardRoot, cmd);
        services.git().commitItemCreation(projectRoot.get(), created.id, boardRoot.resolve("data")
            .resolve("bug".equals(formType.get()) ? "bugs" : "requirements").resolve(created.id));
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          formVisible.set(false);
          refreshBoard();
        });
      } catch (RuntimeException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set("创建失败：" + e.getMessage() + "（输入已保留，可重试）");
        });
      }
    });
  }

  /** 取消新建（恢复浏览，不提交）。 */
  public void cancelCreate() {
    formVisible.set(false);
    formError.set("");
  }

  // ---------- 人工状态操作 ----------

  /** 状态流转（非法流转视为冲突：刷新并解释；待决未答提示错误）。 */
  public void transition(String to, boolean force) {
    BoardItem item = selectedItem.get();
    if (item == null) {
      return;
    }
    if (busy.get()) {
      return;
    }
    long gen = generation;
    busy.set(true);
    error.set("");
    conflictNotice.set("");
    worker.execute(() -> {
      try {
        ItemStatus current = ItemRepo.resolveStatus(boardRoot, item.id()).read();
        TransitionRules.requireBoardAllowed(current.status, to);
        services.items().setStatus(boardRoot, item.id(), to, "board", null, force);
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          refreshBoard();
        });
      } catch (AtbException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          boolean conflict = e.getMessage().contains("不允许");
          if (conflict) {
            conflictNotice.set("状态冲突：条目 " + item.id() + " 已被外部修改，不能继续该操作（"
                + e.getMessage() + "）；已刷新为最新状态");
            refreshBoard();
          } else {
            error.set(e.getMessage());
          }
        });
      }
    });
  }

  /** 删除待接受条目（经确认后调用；留痕提交随删）。 */
  public void deleteItem() {
    BoardItem item = selectedItem.get();
    if (item == null) {
      return;
    }
    if (busy.get()) {
      return;
    }
    long gen = generation;
    busy.set(true);
    worker.execute(() -> {
      try {
        ItemRepo.DeletedItem deleted = services.items().delete(boardRoot, item.id(), "board");
        services.git().commitItemDeletion(projectRoot.get(), deleted.id(), deleted.dir());
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          selectedItem.set(null);
          refreshBoard();
        });
      } catch (AtbException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set(e.getMessage());
        });
      }
    });
  }

  /** 编辑待接受条目（标题/描述；失败保留表单态由界面呈现）。 */
  public void editItem(String title, String description) {
    BoardItem item = selectedItem.get();
    if (item == null) {
      return;
    }
    if (busy.get()) {
      return;
    }
    long gen = generation;
    busy.set(true);
    worker.execute(() -> {
      try {
        services.items().edit(boardRoot, item.id(), title, description, "board");
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          refreshBoard();
        });
      } catch (AtbException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set(e.getMessage());
        });
      }
    });
  }

  /** 批量操作（当前档勾选；逐项结果反馈；完成后清勾选并刷新）。 */
  public void batchOp(BatchOperations.Op op) {
    if (busy.get()) {
      return;
    }
    if (batchChecks.isEmpty()) {
      return;
    }
    if (boardRoot == null) {
      return;
    }
    List<String> ids = List.copyOf(batchChecks);
    String lane = activeLane.get();
    long gen = generation;
    busy.set(true);
    worker.execute(() -> {
      BatchOperations.BatchOutcome outcome = BatchOperations.execute(boardRoot, op, ids, lane);
      apply.execute(() -> {
        if (gen != generation) {
          return;
        }
        busy.set(false);
        batchChecks.clear();
        StringBuilder lines = new StringBuilder("批量结果：成功 ").append(outcome.succeeded())
            .append(" 项、失败 ").append(outcome.failed()).append(" 项");
        for (BatchOperations.BatchOpResult result : outcome.results()) {
          lines.append('\n').append(result.ok() ? "✓ " : "✗ ").append(result.id());
          if (!result.ok()) {
            lines.append("：").append(result.error());
          }
        }
        batchReport.set(lines.toString());
        refreshBoard();
        if (outcome.failed() > 0) {
          error.set("批量操作部分失败：成功 " + outcome.succeeded() + " 项、失败 " + outcome.failed() + " 项（"
              + outcome.results().stream().filter(r -> !r.ok()).findFirst().map(r -> r.id() + "：" + r.error())
                  .orElse("") + "）");
        }
      });
    });
  }

  /** 待决作答（答案映射）。 */
  public void answerHold(Map<String, String> answers) {
    BoardItem item = selectedItem.get();
    if (item == null) {
      return;
    }
    if (busy.get()) {
      return;
    }
    long gen = generation;
    busy.set(true);
    worker.execute(() -> {
      try {
        services.holds().answer(boardRoot, item.id(), answers, "board");
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          refreshBoard();
        });
      } catch (AtbException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set(e.getMessage());
        });
      }
    });
  }

  /** 待决复工。 */
  public void resumeHold() {
    BoardItem item = selectedItem.get();
    if (item == null) {
      return;
    }
    if (busy.get()) {
      return;
    }
    long gen = generation;
    busy.set(true);
    worker.execute(() -> {
      try {
        services.holds().resume(boardRoot, item.id(), "board");
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          refreshBoard();
        });
      } catch (AtbException e) {
        apply.execute(() -> {
          if (gen != generation) {
            return;
          }
          busy.set(false);
          error.set(e.getMessage());
        });
      }
    });
  }

  /** 当前条目 AI 开发提示词（快捷入口）。 */
  public String devPrompt() {
    Path project = projectRoot.get();
    return board.core.Prompts.devSchedulerPrompt(
        project == null ? "" : project.toAbsolutePath().normalize().toString(),
        project == null ? "" : boardRoot.resolve("runtime/dispatch/worker-spec.md").toString(),
        "scripts/atb.mjs");
  }

  /** AI 分析提示词（快捷入口）。 */
  public String refinePrompt() {
    return board.core.Prompts.refineSchedulerPrompt(
        projectRoot.get() == null ? "" : projectRoot.get().toAbsolutePath().normalize().toString(),
        "scripts/atb.mjs", false, true);
  }

  /** 全选当前档可操作项（REQ-20260908-027：仅当前档；planned 档排除已认领；busy 忽略）。 */
  public void selectAllChecks() {
    if (busy.get()) {
      return;
    }
    List<ItemStatus> statuses = allItems.get().stream().map(BoardItem::toStatus).toList();
    batchChecks.setAll(BatchOperations.operableIds(statuses, activeLane.get()));
  }

  /** 全不选（清空当前档勾选；BUG-20260909-002：清空选择统一走本入口；busy 忽略）。 */
  public void deselectChecks() {
    if (busy.get()) {
      return;
    }
    batchChecks.clear();
  }

  /** 可用批量操作键（当前档决定）。 */
  public List<String> batchOpsForLane() {
    List<String> out = new ArrayList<>();
    if ("submitted".equals(activeLane.get())) {
      out.add("接受");
    }
    if ("accepted".equals(activeLane.get())) {
      out.add("移入计划");
      out.add("驳回待接受");
    }
    if ("planned".equals(activeLane.get())) {
      out.add("移出计划");
    }
    return out;
  }

  /** 条目文档清单（详情页签数据源）。 */
  public List<String> docsOf(BoardItem item) {
    if (item == null) {
      return List.of();
    }
    try {
      return services.items().getDetail(boardRoot, item.id()).docs();
    } catch (AtbException e) {
      return List.of();
    }
  }

  /** 当前条目待决问题清单（id → 问题文本；无活动待决返回空）。 */
  public List<String> holdQuestions(BoardItem item) {
    if (item == null) {
      return List.of();
    }
    board.core.HoldStore.HoldRecord rec = services.holds().activeOf(boardRoot, item.id());
    if (rec == null) {
      return List.of();
    }
    List<String> out = new ArrayList<>();
    for (board.core.HoldStore.HoldQuestion q : rec.questions) {
      out.add(q.id + ": " + q.text);
    }
    return out;
  }
}
