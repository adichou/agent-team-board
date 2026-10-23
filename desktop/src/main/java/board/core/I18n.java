package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javafx.beans.property.ReadOnlyStringProperty;
import javafx.beans.property.SimpleStringProperty;
import javafx.beans.property.StringProperty;

/**
 * 界面语言（REQ-20260911-005 口径）：中文原文为键、全文匹配才替换、未命中保持原文
 * （优雅降级，用户数据不误译）。语言记忆优先、无记忆按系统语言检测；
 * 手动切换持久化（DesktopPrefs）。词典资源 board/i18n/messages.json 与浏览器
 * i18n.js 共有键译文一致性由 npm 门禁兜底（BUG-20260912-001 / BUG-20260925-003）。
 */
public final class I18n {

  public static final String DEFAULT_RESOURCE = "/board/i18n/messages.json";

  private final Map<String, String> dict;
  private final StringProperty language = new SimpleStringProperty(this, "language", "zh");
  private final DesktopPrefs prefs;

  /** 默认构造：装载内置词典、记忆优先、无记忆按检测语言（App 入口用）。 */
  public I18n(DesktopPrefs prefs, String persistedLang, String detectedLang) {
    this(loadDefaultDictionary(DEFAULT_RESOURCE), prefs, persistedLang, detectedLang);
  }

  /** 全参构造（词典/记忆/检测注入，测试用）。 */
  public I18n(Map<String, String> dict, DesktopPrefs prefs, String persistedLang, String detectedLang) {
    this.dict = dict == null ? Map.of() : Map.copyOf(dict);
    this.prefs = prefs;
    String persisted = persistedLang == null ? "" : persistedLang.trim();
    String detected = detectedLang == null ? "" : detectedLang.toLowerCase();
    String initial = persisted.isEmpty() ? ("en".equals(detected) ? "en" : "zh") : persisted;
    language.set("en".equals(initial) ? "en" : "zh");
  }

  /** 装载词典资源（缺失/损坏 → 空词典，全部保持中文原文）。 */
  public static Map<String, String> loadDefaultDictionary(String resource) {
    try (InputStream in = I18n.class.getResourceAsStream(resource)) {
      return parseDictionary(in == null ? null : new String(in.readAllBytes(), StandardCharsets.UTF_8));
    } catch (Exception e) {
      return new LinkedHashMap<>();
    }
  }

  /** 解析 zh→en 平铺对象（null/损坏 → 空词典）。 */
  public static Map<String, String> parseDictionary(String json) {
    Map<String, String> out = new LinkedHashMap<>();
    try {
      JsonNode node = JsonUtil.MAPPER.readTree(json);
      node.fields().forEachRemaining(f -> out.put(f.getKey(), f.getValue().asText("")));
    } catch (Exception e) {
      // 损坏 → 空词典（优雅降级）
    }
    return out;
  }

  public ReadOnlyStringProperty languageProperty() {
    return language;
  }

  public String language() {
    return language.get();
  }

  /** 手动切换（zh ⇄ en）并持久化记忆。 */
  public void toggleLanguage() {
    setLanguage("en".equals(language.get()) ? "zh" : "en");
  }

  /** 设置语言（仅 zh/en；非法值忽略）；持久化手动选择。 */
  public void setLanguage(String lang) {
    if (!"zh".equals(lang) && !"en".equals(lang)) {
      return;
    }
    language.set(lang);
    if (prefs != null) {
      DesktopPrefs.Prefs current = prefs.load();
      prefs.save(new DesktopPrefs.Prefs(lang, current.reqSort(), current.project()));
    }
  }

  /** 翻译：en 且词典命中 → 英文；未命中 / zh / null → 原文（null → 空串）。 */
  public String t(String zh) {
    if (zh == null) {
      return "";
    }
    if (!"en".equals(language.get())) {
      return zh;
    }
    String hit = dict.get(zh);
    return hit == null || hit.isEmpty() ? zh : hit;
  }

  /** 多行逐行翻译（未命中行保持原文；null → 空列表）。 */
  public List<String> tLines(String multiline) {
    if (multiline == null) {
      return List.of();
    }
    List<String> out = new ArrayList<>();
    for (String line : multiline.split("\n", -1)) {
      out.add(t(line));
    }
    return out;
  }
}
