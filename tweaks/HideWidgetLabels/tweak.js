// HideWidgetLabels - 去掉小组件底部的名称（适配 iOS 27.0.1）
// 无设置：启用就生效，关闭恢复。App 图标名称不受影响。
//
// 做法：遍历主屏幕所有 SBIconView，只处理小组件图标
//（视图类名或其 icon 类名含 Widget），把其中的名称标签子视图藏起来。
// 每 3 秒重新应用一次，新添加/翻页出现的小组件也会处理。

let on = true;
let logged = false;

function isWidget(iconView) {
  if (String(iconView.class()).indexOf("Widget") >= 0) return true;
  try {
    const icon = iconView.icon();
    if (icon && String(icon.class()).indexOf("Widget") >= 0) return true;
  } catch (e) {}
  return false;
}

function setLabels(iconView, hidden) {
  for (const sub of iconView.subviews()) {
    const name = String(sub.class());
    if (name.indexOf("Label") >= 0) {
      try {
        if (sub.isHidden() !== hidden) sub.setHidden_(hidden);
        sub.setAlpha_(hidden ? 0 : 1);
      } catch (e) {}
    }
    setLabels(sub, hidden);
  }
}

function apply() {
  let widgets = 0, total = 0;
  for (const iconView of views("SBIconView")) {
    total++;
    if (!isWidget(iconView)) continue;
    widgets++;
    setLabels(iconView, on);
  }
  if (!logged) {
    logged = true;
    log("HideWidgetLabels: icons=" + total + " widgets=" + widgets + " on=" + on);
  }
}

apply();
onSwitch(state => { on = state; logged = false; apply(); });
every(3, apply);
