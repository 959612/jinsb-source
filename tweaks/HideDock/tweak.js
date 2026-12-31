// HideDock - 隐藏 Dock 背景（适配 iOS 27.0.1，普通 iPhone 的 SBDockView，也兼容 iPad / iPhone Duo 的浮动 Dock）
//
// 原理：
// 1. Hook SBDockView 的 setBackgroundAlpha:，把 SpringBoard 设置的背景透明度按偏好缩放。
//    这样滑向负一屏 / App 资源库时系统自己的淡出动画仍然正常，只是背景整体变透明。
// 2. iOS 27 的 Dock 带 Liquid Glass，再尝试用 SpringBoard 自己的 sbh_removeGlass() 去掉玻璃层，
//    并隐藏背景/材质子视图和阴影图层（不碰图标列表）。
// 3. 浮动 Dock（SBFloatingDockPlatterView）按官方 ClearDock 的做法处理。
// 关闭插件或 jinsb 退出后台时，whenGone / onSwitch 会把背景恢复原样。

let on = true;

function opacity() {
  const v = Number(pref("opacity"));
  return isNaN(v) ? 0 : Math.max(0, Math.min(100, v)) / 100;
}

// 1) 背景透明度缩放
hook("SBDockView", "setBackgroundAlpha:", (self, orig, alpha) => {
  orig(on ? alpha * opacity() : alpha);
});

function isBackgroundPart(view) {
  const name = String(view.class());
  if (name.indexOf("IconList") >= 0) return false;          // 图标列表不能动
  return name.indexOf("Material") >= 0 ||
         name.indexOf("Glass") >= 0 ||
         name.indexOf("WallpaperEffect") >= 0 ||
         name.indexOf("MultiLayer") >= 0 ||
         name.indexOf("Backdrop") >= 0 ||
         name === "UIImageView";                             // 阴影图
}

function applyDock(dock) {
  const hide = on && opacity() === 0;
  whenGone(dock, "setBackgroundAlpha:", 1);
  try { dock.setBackgroundAlpha_(1); } catch (e) {}          // 经过上面的 hook 缩放
  // 去掉 / 恢复玻璃层（SpringBoard 自己的方法，没有就跳过）
  try {
    if (dock.sbh_hasGlass() === hide) hide ? dock.sbh_removeGlass() : dock.sbh_applyDockGlass();
  } catch (e) {}
  // 背景子视图
  try {
    const bg = dock.backgroundView();
    if (bg) {
      whenGone(bg, "setHidden:", 0);
      if (bg.isHidden() !== hide) bg.setHidden_(hide);
    }
  } catch (e) {}
  for (const part of dock.subviews()) {
    if (!isBackgroundPart(part)) continue;
    const isShadow = String(part.class()) === "UIImageView";
    const hidden = hide && (!isShadow || !!pref("shadow"));
    whenGone(part, "setHidden:", 0);
    if (part.isHidden() !== hidden) part.setHidden_(hidden);
  }
}

function applyPlatter(platter) {
  const clear = on && opacity() === 0;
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
  for (const dock of views("SBDockView")) applyDock(dock);
  for (const platter of views("SBFloatingDockPlatterView")) applyPlatter(platter);
}

apply();
onPrefs(apply);
onSwitch(state => { on = state; apply(); });
every(5, apply);   // 后来才创建的 Dock（旋转、另一块屏幕）也处理
