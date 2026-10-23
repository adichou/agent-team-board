package board.tests.core;

import board.core.DesktopPrefs;
import board.core.I18n;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 I1-I3（语言词典 / 初始检测与记忆 / 桌面偏好持久化）。单号：REQ-20261023-003 */
public class DesktopPrefsI18nTest {

  private Path tmp;
  private Map<String, String> dict;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-i18n-");
    dict = new LinkedHashMap<>();
    dict.put("需求", "Requirements");
    dict.put("全局任务", "Global tasks");
    dict.put("加载项目中…", "Loading projects…");
    dict.put("批量结果：成功", "Batch result: ok");
  }

  // I1：zh 恒原文；en 命中英文 / 未命中保持原文；null/空 → 空串；tLines 逐行
  @Test
  public void translationRules() {
    DesktopPrefs prefs = new DesktopPrefs(tmp.resolve("prefs.json"));
    I18n zh = new I18n(dict, prefs, "", "zh");
    assertEquals(zh.language(), "zh");
    assertEquals(zh.t("需求"), "需求");
    assertEquals(zh.t("未收录的用户标题保持原文"), "未收录的用户标题保持原文");
    assertEquals(zh.t(null), "");
    assertEquals(zh.t(""), "");

    I18n en = new I18n(dict, prefs, "en", "zh");
    assertEquals(en.language(), "en");
    assertEquals(en.t("需求"), "Requirements");
    assertEquals(en.t("用户数据标题（未收录）"), "用户数据标题（未收录）");
    assertEquals(en.t(null), "");
    assertEquals(en.tLines("需求\n用户数据标题（未收录）\n全局任务"),
        List.of("Requirements", "用户数据标题（未收录）", "Global tasks"));
    assertEquals(en.tLines(null), List.of());
  }

  // I2：记忆优先；无记忆按检测语言；切换持久化
  @Test
  public void languageInitAndPersist() {
    Path file = tmp.resolve("a.json");
    DesktopPrefs prefs = new DesktopPrefs(file);
    prefs.save(new DesktopPrefs.Prefs("en", "", ""));
    I18n restored = new I18n(dict, prefs, prefs.load().lang(), "zh");
    assertEquals(restored.language(), "en"); // 手动记忆优先于检测

    I18n detectedEn = new I18n(dict, new DesktopPrefs(tmp.resolve("b.json")), "", "en");
    assertEquals(detectedEn.language(), "en"); // 系统英文 → en
    I18n detectedZh = new I18n(dict, new DesktopPrefs(tmp.resolve("c.json")), "", "zh-CN");
    assertEquals(detectedZh.language(), "zh"); // 其余 → zh 默认

    DesktopPrefs savePrefs = new DesktopPrefs(tmp.resolve("d.json"));
    I18n toggle = new I18n(dict, savePrefs, "", "zh");
    toggle.toggleLanguage();
    assertEquals(toggle.language(), "en");
    assertEquals(savePrefs.load().lang(), "en");
    toggle.toggleLanguage();
    assertEquals(toggle.language(), "zh");
    assertEquals(savePrefs.load().lang(), "zh");
    toggle.setLanguage("en");
    assertEquals(savePrefs.load().lang(), "en");
    toggle.setLanguage("fr"); // 非法语言忽略
    assertEquals(toggle.language(), "en");
  }

  // I3：prefs 缺失/损坏回默认；往返；保存失败静默
  @Test
  public void prefsPersistence() throws Exception {
    DesktopPrefs missing = new DesktopPrefs(tmp.resolve("none.json"));
    assertEquals(missing.load(), new DesktopPrefs.Prefs("", "", ""));

    Path file = tmp.resolve("p.json");
    DesktopPrefs prefs = new DesktopPrefs(file);
    prefs.save(new DesktopPrefs.Prefs("en", "created-desc", "/tmp/x"));
    assertEquals(prefs.load(), new DesktopPrefs.Prefs("en", "created-desc", "/tmp/x"));

    try {
      Files.writeString(file, "{oops");
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
    assertEquals(prefs.load(), new DesktopPrefs.Prefs("", "", "")); // 损坏回默认

    DesktopPrefs unwritable = new DesktopPrefs(tmp.resolve("dir-as-file.json").resolve("inner.json"));
    Path blocker = tmp.resolve("dir-as-file.json");
    Files.writeString(blocker, "not-a-dir");
    DesktopPrefs blocked = new DesktopPrefs(blocker.resolve("prefs.json"));
    blocked.save(new DesktopPrefs.Prefs("en", "", "")); // 父路径为普通文件 → 静默不抛
    assertTrue(Files.isRegularFile(blocker));
    assertFalse(Files.exists(blocker.resolve("prefs.json")));
  }

  // I1/I2 补充：空译文回退原文、无 prefs 实例、词典装载与解析容错
  @Test
  public void dictionaryEdgeCases() {
    Map<String, String> withEmpty = new LinkedHashMap<>(dict);
    withEmpty.put("空词条", "");
    I18n en = new I18n(withEmpty, null, "en", "zh"); // prefs 为 null：不持久化不报错
    assertEquals(en.t("空词条"), "空词条"); // 空译文视为未命中
    en.setLanguage("zh");
    assertEquals(en.language(), "zh");

    assertEquals(new I18n(null, null, null, null).language(), "zh"); // null 词典/记忆/检测 → zh 默认
    assertEquals(new I18n(null, null, null, "en").language(), "en");
    assertEquals(new I18n(dict, null, null, "zh").t("需求"), "需求"); // null 词典未命中保持原文
    // 默认构造：装载内置词典资源（资源存在侧）
    I18n bundled = new I18n(new DesktopPrefs(tmp.resolve("bundled.json")), "", "zh");
    assertEquals(bundled.language(), "zh");
    assertFalse(I18n.loadDefaultDictionary(board.core.I18n.DEFAULT_RESOURCE).isEmpty());

    assertTrue(I18n.loadDefaultDictionary("/board/i18n/not-exist.json").isEmpty()); // 资源缺失 → 空词典
    assertTrue(I18n.parseDictionary(null).isEmpty()); // null → 空
    assertTrue(I18n.parseDictionary("{oops").isEmpty()); // 损坏 → 空
    assertEquals(I18n.parseDictionary("{\"a\":\"b\",\"c\":\"d\"}").size(), 2); // 正常解析
  }
}
