// HideDock - 隐藏程序坞底板，图标直接显示在墙纸上（适配 iOS 27.0.1）
//
// 参照 kolbicz 的 Cyanide「隐藏程序坞背景」实现：
// iOS 27 的 SBDockView 把图标放在玻璃视图（_glassView / backgroundView）里面，
// 直接隐藏它会连图标一起藏掉（1.0.0 的问题），调背景透明度也去不掉玻璃（1.0.1 的问题）。
// 正确做法：用一个普通 UIView 替换 _glassView，把图标列表移进去，再把玻璃视图移除；
// 同时让 SpringBoard 重新上玻璃的方法（深浅色切换时调用）失效，底板就不会自己回来。
// 关闭插件时恢复这些方法并重新上玻璃，底板回来；注销同样恢复。

let on = true;

function opacity() {
  const v = Number(pref("opacity"));
  return isNaN(v) ? 0 : Math.max(0, Math.min(100, v)) / 100;
}
function hiding() { return on && opacity() === 0; }

// 阻止 SpringBoard 把玻璃加回来
const turnGlass1 = always("UIView", "sbh_applyDockGlassWithUserInterfaceStyle:", 0);
const turnGlass2 = always("UIView", "sbh_applyDockGlassWithGrouping:userInterfaceStyle:", 0);
const turnApply = always("SBDockView", "_applyGlass", 0);
function setGlassBlocked(blocked) {
  turnGlass1(blocked); turnGlass2(blocked); turnApply(blocked);
}

// 把 1.0.0 藏掉的图标恢复显示
function unhideIcons(view) {
  for (const sub of view.subviews()) {
    const name = String(sub.class());
    if (name.indexOf("IconList") >= 0 || name.indexOf("IconView") >= 0) {
      try { if (sub.isHidden()) sub.setHidden_(false); } catch (e) {}
    }
    unhideIcons(sub);
  }
}

function sameObject(a, b) {
  try { return String(a.description()) === String(b.description()); } catch (e) { return false; }
}

function hideBackplate(dock) {
  const glass = dock.backgroundView();
  const icons = dock.dockListView();
  if (!glass || !icons) return;
  if (String(glass.class()) === "UIView") return;   // 已经换成普通视图了
  const plain = cls("UIView").new();
  dock.addSubview_(plain);
  try { dock.setValue_forKey_(plain, "_glassView"); } catch (e) {}
  if (!sameObject(dock.backgroundView(), plain)) {
    plain.removeFromSuperview();
    log("HideDock: could not swap the glass view");
    return;
  }
  plain.addSubview_(icons);
  if (!sameObject(icons.superview(), plain)) {
    try { dock.setValue_forKey_(glass, "_glassView"); } catch (e) {}
    plain.removeFromSuperview();
    log("HideDock: could not move the icons");
    return;
  }
  glass.removeFromSuperview();
  dock.setNeedsLayout();
  dock.layoutIfNeeded();
  try { dock._updateCornerRadii(); } catch (e) {}
  try { dock._updateBackgroundUserInterfaceStyle(); } catch (e) {}
}

function showBackplate(dock) {
  try { dock._applyGlass(); } catch (e) {}
  try { dock._updateCornerRadii(); } catch (e) {}
  try { dock._updateBackgroundUserInterfaceStyle(); } catch (e) {}
}

function applyPlatter(platter) {
  const clear = hiding();
  whenGone(platter, "sbh_applyDockGlass", 0);
  try {
    if (platter.sbh_hasGlass() === clear) clear ? platter.sbh_removeGlass() : platter.sbh_applyDockGlass();
  } catch (e) {}
  for (const part of platter.subviews()) {
    if (String(part.class()) !== "UIImageView") continue;
    const hidden = clear && !!pref("shadow");
    whenGone(part, "setHidden:", 0);
    if (part.isHidden() !== hidden) part.setHidden_(hidden);
  }
}

function apply() {
  setGlassBlocked(hiding());
  for (const dock of views("SBDockView")) {
    unhideIcons(dock);
    if (hiding()) hideBackplate(dock); else showBackplate(dock);
  }
  for (const platter of views("SBFloatingDockPlatterView")) applyPlatter(platter);
}

apply();
onPrefs(apply);
onSwitch(state => { on = state; apply(); });
every(5, apply);
