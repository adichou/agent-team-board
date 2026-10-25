package board.core;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 待人工决策账本（runtime/holds/holds.json，对齐 hold-states.mjs + hold-store 人工动作）。 */
public final class HoldStore {

  /** 单个待决问题（answer 为空/空白视为未答）。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class HoldQuestion {
    public String id;
    public String text;
    public String answer;
    public String answeredAt;
    public String answeredBy;
    public String note;

    public HoldQuestion() {}

    public HoldQuestion(String id, String text, String answer, String answeredAt, String answeredBy, String note) {
      this.id = id;
      this.text = text;
      this.answer = answer;
      this.answeredAt = answeredAt;
      this.answeredBy = answeredBy;
      this.note = note;
    }
  }

  /** 事件留痕。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class HoldEvent {
    public String at;
    public String kind;
    public String by;
    public String note;
  }

  /** 一轮 hold 记录。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class HoldRecord {
    public String itemId;
    public String state;
    public String round;
    public String reason;
    public String declaredAt;
    public String declaredBy;
    public String runId;
    public List<HoldQuestion> questions = new ArrayList<>();
    public List<HoldEvent> events = new ArrayList<>();
  }

  /** 全量数据（items 当前轮 + archived 历史）。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  static final class HoldData {
    public int version = 1;
    public Map<String, HoldRecord> items = new LinkedHashMap<>();
    public Map<String, List<HoldRecord>> archived = new LinkedHashMap<>();
  }

  private final Clock clock;

  public HoldStore(Clock clock) {
    this.clock = clock;
  }

  private static Path holdsFile(Path boardRoot) {
    return boardRoot.resolve("runtime/holds/holds.json");
  }

  private String nowIso() {
    return java.time.Instant.now(clock).toString();
  }

  private HoldData readData(Path boardRoot) {
    HoldData parsed = toData(JsonUtil.readTree(holdsFile(boardRoot)));
    return parsed == null ? new HoldData() : parsed;
  }

  private static HoldData toData(com.fasterxml.jackson.databind.JsonNode node) {
    try {
      return JsonUtil.MAPPER.treeToValue(node, HoldData.class);
    } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
      return null;
    }
  }

  private void writeData(Path boardRoot, HoldData data) {
    try {
      Files.createDirectories(holdsFile(boardRoot).getParent());
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    JsonUtil.writeAtomic(holdsFile(boardRoot), data);
  }

  /** 条目当前记录；无记录返回 null。 */
  public HoldRecord holdOf(Path boardRoot, String itemId) {
    return readData(boardRoot).items.get(itemId);
  }

  /** 活动记录（state=holding）。 */
  public HoldRecord activeOf(Path boardRoot, String itemId) {
    HoldRecord rec = holdOf(boardRoot, itemId);
    return rec != null && "holding".equals(rec.state) ? rec : null;
  }

  /** 活动记录清单（聚合视图）。 */
  public List<HoldRecord> listActive(Path boardRoot) {
    List<HoldRecord> out = new ArrayList<>();
    readData(boardRoot).items.forEach((id, rec) -> {
      if ("holding".equals(rec.state)) {
        out.add(rec);
      }
    });
    return out;
  }

  /** 未答数（空白答案视为未答）。 */
  public static int unansweredCount(HoldRecord rec) {
    return unansweredIds(rec).size();
  }

  /** 未答问题 id 清单。 */
  public static List<String> unansweredIds(HoldRecord rec) {
    List<String> out = new ArrayList<>();
    if (rec == null) {
      return out;
    }
    for (HoldQuestion q : rec.questions) {
      if (q.answer == null || q.answer.trim().isEmpty()) {
        out.add(q.id);
      }
    }
    return out;
  }

  private void saveRecord(Path boardRoot, String itemId, HoldRecord rec) {
    HoldData data = readData(boardRoot);
    data.items.put(itemId, rec);
    writeData(boardRoot, data);
  }

  private void pushEvent(HoldRecord rec, String kind, String by, String note) {
    HoldEvent event = new HoldEvent();
    event.at = nowIso();
    event.kind = kind;
    event.by = by;
    event.note = note;
    rec.events.add(event);
  }

  /** worker 声明待决（写入 holding 记录）。 */
  public void declare(Path boardRoot, String itemId, String reason, String declaredBy, String runId, List<HoldQuestion> questions) {
    HoldRecord rec = new HoldRecord();
    rec.itemId = itemId;
    rec.state = "holding";
    rec.round = "1";
    rec.reason = reason;
    rec.declaredAt = nowIso();
    rec.declaredBy = declaredBy;
    rec.runId = runId;
    rec.questions = new ArrayList<>(questions);
    rec.events = new ArrayList<>();
    pushEvent(rec, "declared", declaredBy, reason);
    saveRecord(boardRoot, itemId, rec);
  }

  /** 人工作答（填 answer + 事件；保持 holding，复工走 resume）。 */
  public void answer(Path boardRoot, String itemId, Map<String, String> answers, String by) {
    HoldRecord rec = holdOf(boardRoot, itemId);
    if (rec == null) {
      throw new AtbException("条目 " + itemId + " 没有待人工决策记录");
    }
    int filled = 0;
    for (HoldQuestion q : rec.questions) {
      String ans = answers.get(q.id);
      if (ans != null) {
        q.answer = ans;
        q.answeredAt = nowIso();
        q.answeredBy = by;
        filled++;
      }
    }
    pushEvent(rec, "answered", by, "已答 " + filled + " 项");
    saveRecord(boardRoot, itemId, rec);
  }

  /** 人工复工：须答完且 holding；条目 in-progress → planned 专用通路（清 owner / 认领锁）。 */
  public void resume(Path boardRoot, String itemId, String by) {
    HoldRecord rec = holdOf(boardRoot, itemId);
    if (rec == null || !"holding".equals(rec.state)) {
      throw new AtbException("条目 " + itemId + " 没有活动待人工决策记录，不能复工");
    }
    int unanswered = unansweredCount(rec);
    if (unanswered > 0) {
      throw new AtbException("条目 " + itemId + " 尚有 " + unanswered + " 项人工决策未答，答完才能复工");
    }
    ItemRepo.ItemStatusRef ref = ItemRepo.resolveStatus(boardRoot, itemId);
    ItemStatus st = ref.read();
    if (!"in-progress".equals(st.status)) {
      throw new AtbException("条目 " + itemId + " 状态已变化（当前 " + st.status + "），不能按原声明复工");
    }
    st.status = "planned";
    st.owner = null;
    st.updatedAt = nowIso();
    StatusStore.pushHistory(st, "in-progress", "planned", by, "待人工决策复工（人工补齐决策，回已计划队列）", nowIso());
    ref.write(st);
    Locks.release(boardRoot.resolve("runtime/.locks").resolve(itemId + ".lock"));
    rec.state = "resumed";
    pushEvent(rec, "resumed", by, "决策补齐，复工回已计划（planned）");
    saveRecord(boardRoot, itemId, rec);
  }

  /** 作废声明（note 留痕）。 */
  public void cancel(Path boardRoot, String itemId, String note, String by) {
    HoldRecord rec = holdOf(boardRoot, itemId);
    if (rec == null || !"holding".equals(rec.state)) {
      throw new AtbException("条目 " + itemId + " 没有活动待人工决策记录，不能作废");
    }
    rec.state = "cancelled";
    pushEvent(rec, "cancelled", by, note == null ? "" : note);
    saveRecord(boardRoot, itemId, rec);
  }

  /** 随确认完成闭环（force 越过或答完自动）。 */
  public void closeWithDone(Path boardRoot, String itemId, long unanswered, boolean forced, String by) {
    HoldRecord rec = holdOf(boardRoot, itemId);
    if (rec == null) {
      return;
    }
    rec.state = "closed-done";
    pushEvent(rec, "closed-done", by,
        forced ? "人工显式确认完成（越过 " + unanswered + " 项未答决策）" : "决策已补齐，随确认完成闭环");
    saveRecord(boardRoot, itemId, rec);
  }

  /** 决策留痕文档（runtime/holds/decisions/<ID>.md；无记录返回 false；写失败不阻断）。 */
  public static boolean renderDecisionsDoc(Path boardRoot, String itemId, String title) {
    return DecisionsDoc.render(boardRoot, itemId, title);
  }
}
