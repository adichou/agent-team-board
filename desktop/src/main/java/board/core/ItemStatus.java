package board.core;

import com.fasterxml.jackson.annotation.JsonAnyGetter;
import com.fasterxml.jackson.annotation.JsonAnySetter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 条目状态文件（runtime/status/<ID>.json）模型——与 Node status.json 逐字段一致；
 * 未知字段经 extras 往返保留（README：展示未知字段时不丢弃数据）。
 */
public class ItemStatus {

  public String id;
  public String type;
  public String title;
  public String status;
  public String parent;
  public String owner;
  public String createdAt;
  public String updatedAt;
  public String agentCompletedAt;
  public LastReport lastReport;
  public List<HistoryEntry> history = new ArrayList<>();

  private final Map<String, Object> extras = new LinkedHashMap<>();

  @JsonAnyGetter
  public Map<String, Object> getExtras() {
    return extras;
  }

  @JsonAnySetter
  public void setExtra(String key, Object value) {
    extras.put(key, value);
  }

  /** 类型反解（wire 值；未知返回 null）。 */
  public ItemType itemType() {
    return ItemType.fromWire(type);
  }

  /** 构造浅拷贝（写回前修改用）。 */
  public ItemStatus copy() {
    try {
      return JsonUtil.MAPPER.treeToValue(JsonUtil.MAPPER.valueToTree(this), ItemStatus.class);
    } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
      throw new AtbException("状态对象序列化失败：" + e.getMessage());
    }
  }

  /** 上报摘要（lastReport）。 */
  public static class LastReport {
    public String at;
    public Double coverage;
    public String framework;
    public String summary;
    public String runId;
  }

  /** 状态历史条目。 */
  public static class HistoryEntry {
    public String at;
    public String from;
    public String to;
    public String by;
    public String note;
  }
}
