package board.ui;

import atlantafx.base.theme.CupertinoDark;
import atlantafx.base.theme.CupertinoLight;
import atlantafx.base.theme.NordDark;
import atlantafx.base.theme.PrimerLight;
import javafx.application.Application;
import javafx.scene.Scene;

/**
 * 皮肤体系（REQ-20261023-001，人工定界 2026-10-23：三族并存可切换）：
 * <ul>
 *   <li><b>原型族</b>（默认）：Modena + app-skin*.css 全量定制
 *       （条目 ui-demo.html 原型设计令牌：浅 #4468d9 靛蓝 / 深 #141a25）；</li>
 *   <li><b>AtlantaFX 族</b>：Primer Light / Nord Dark + app*.css 布局适配；</li>
 *   <li><b>Cupertino 族</b>：Cupertino Light / Dark（iOS 风）+ app-cupertino*.css 布局适配。</li>
 * </ul>
 * 用户代理样式表全局作用于所有窗口（含 Dialog）；族 × 深浅共六种组合。
 */
final class UiTheme {

  enum Family { PROTOTYPE, ATLANTAFX, CUPERTINO }

  private static Family family = Family.PROTOTYPE;
  private static boolean dark;

  private UiTheme() {}

  /** 场景挂载当前态：控件皮肤（全局用户代理样式表）+ 对应族样式表。 */
  static void apply(Scene scene) {
    Application.setUserAgentStylesheet(currentUa());
    scene.getStylesheets().setAll(currentUrl());
  }

  /** 族内切换深浅。返回新态供调用方刷新按钮文案。 */
  static boolean toggleMode(Scene scene) {
    dark = !dark;
    apply(scene);
    return dark;
  }

  /** 循环切换皮肤族（原型 → AtlantaFX → Cupertino → 原型）。返回新族显示名。 */
  static String toggleFamily(Scene scene) {
    family = switch (family) {
      case PROTOTYPE -> Family.ATLANTAFX;
      case ATLANTAFX -> Family.CUPERTINO;
      case CUPERTINO -> Family.PROTOTYPE;
    };
    apply(scene);
    return familyLabel();
  }

  static boolean isDark() {
    return dark;
  }

  static String familyLabel() {
    return switch (family) {
      case PROTOTYPE -> "原型";
      case ATLANTAFX -> "AtlantaFX";
      case CUPERTINO -> "Cupertino";
    };
  }

  private static String currentUa() {
    return switch (family) {
      case PROTOTYPE -> Application.STYLESHEET_MODENA;
      case ATLANTAFX -> dark ? new NordDark().getUserAgentStylesheet()
          : new PrimerLight().getUserAgentStylesheet();
      case CUPERTINO -> dark ? new CupertinoDark().getUserAgentStylesheet()
          : new CupertinoLight().getUserAgentStylesheet();
    };
  }

  static String currentUrl() {
    String name = switch (family) {
      case PROTOTYPE -> dark ? "app-skin-dark.css" : "app-skin.css";
      case ATLANTAFX -> dark ? "app-dark.css" : "app.css";
      case CUPERTINO -> dark ? "app-cupertino-dark.css" : "app-cupertino.css";
    };
    return UiTheme.class.getResource(name).toExternalForm();
  }
}
