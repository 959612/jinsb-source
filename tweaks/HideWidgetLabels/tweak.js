// HideWidgetLabels - 去掉小组件底部的名称（适配 iOS 27.0.1）
// 无设置：启用就生效，关闭恢复。App 图标名称不受影响。
//
// 做法：遍历主屏幕所有 SBIconView，只处理小组件图标
//（视图类名或其 icon 类名含 Widget），把其中的名称标签子视图藏起来。
// 每 3 秒重新应用一次，新添加/翻页出现的小组件也会处理。

let on = true;
let logged = false;

function isControlCenter(iconView) {
  // 控制中心模块也是 SBWidgetIcon（fakeWidget），必须排除，
  // 否则会把控制中心图标的名称一起藏掉。
  if (String(iconView.class()).indexOf("ControlCenter") >= 0) return true;
  try {
    const loc = iconView.location();
    if (loc && String(loc).indexOf("controlCenter") >= 0) return true;
  } catch (e) {}
  return false;
}

function isWidget(iconView) {
  if (isControlCenter(iconView)) return false;
  if (String(iconView.class()).indexOf("Widget") >= 0) return true;
  try {
    const icon = iconView.icon();
    if (icon && String(icon.class()).indexOf("Widget") >= 0) return true;
  } catch (e) {}
  return false;
}

function setLabels(iconView, hidden, top) {
  // 直接通过 labelView 访问器藏名称
  for (const sel of top ? ["labelView", "_labelView", "labelAccessoryView"] : []) {
    try {
      const lv = iconView.call(sel);
      if (lv) { lv.setHidden_(hidden); lv.setAlpha_(hidden ? 0 : 1); }
    } catch (e) {}
  }
  for (const sub of iconView.subviews()) {
    const name = String(sub.class());
    if (name.indexOf("Label") >= 0) {
      try {
        if (sub.isHidden() !== hidden) sub.setHidden_(hidden);
        sub.setAlpha_(hidden ? 0 : 1);
      } catch (e) {}
    }
    setLabels(sub, hidden, false);
  }
}

function apply() {
  let widgets = 0, total = 0;
  for (const iconView of views("SBIconView")) {
    total++;
    if (isControlCenter(iconView)) { setLabels(iconView, false, true); continue; }
    if (!isWidget(iconView)) continue;
    widgets++;
    setLabels(iconView, on, true);
  }
  if (!logged) {
    logged = true;
    log("HideWidgetLabels: icons=" + total + " widgets=" + widgets + " on=" + on);
    for (const iconView of views("SBIconView")) {
      if (!isWidget(iconView)) continue;
      log("HideWidgetLabels: widget " + iconView.class() +
          " subs=" + iconView.subviews().map(s => String(s.class())).join(","));
      break;
    }
  }
}

apply();
onSwitch(state => { on = state; logged = false; apply(); });
every(3, apply);
