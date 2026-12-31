// HideDock - 只隐藏 Dock 背景，保留图标（适配 iOS 27.0.1）
//
// 1.0.0 的问题：隐藏了 Dock 的某个子视图，结果把图标一起藏了（iOS 27 的 Dock 结构里
// 玻璃/材质容器和图标是绑在一起的）。1.0.1 改为只用 SpringBoard 自己的背景透明度：
// Hook SBDockView 的 setBackgroundAlpha: 并按偏好缩放——这是成熟插件在 iPhone 上用的做法，
// 只影响背景，图标不受影响，滑向负一屏 / App 资源库时系统的淡出动画也保持正常。
// 浮动 Dock（iPad / iPhone Duo）仍按官方 ClearDock 的做法去掉玻璃和阴影。
// 同时把 1.0.0 可能藏掉的子视图恢复显示。

let on = true;

function opacity() {
  const v = Number(pref("opacity"));
  return isNaN(v) ? 0 : Math.max(0, Math.min(100, v)) / 100;
}

hook("SBDockView", "setBackgroundAlpha:", (self, orig, alpha) => {
  orig(on ? alpha * opacity() : alpha);
});

function applyDock(dock) {
  whenGone(dock, "setBackgroundAlpha:", 1);
  try { dock.setBackgroundAlpha_(1); } catch (e) {}   // 经过上面的 hook 缩放
  // 恢复 1.0.0 可能藏掉的东西：背景视图和所有子视图都显示出来
  try {
    const bg = dock.backgroundView();
    if (bg && bg.isHidden()) bg.setHidden_(false);
  } catch (e) {}
  for (const part of dock.subviews()) {
    try { if (part.isHidden()) part.setHidden_(false); } catch (e) {}
  }
  // 如果 1.0.0 去掉了玻璃层，把它装回去（背景透明度由 hook 控制）
  try { if (!dock.sbh_hasGlass()) dock.sbh_applyDockGlass(); } catch (e) {}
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
every(5, apply);
