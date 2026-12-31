// CapsuleLite - 轻量状态栏胶囊（iOS 27.0.1，双卡适配）
// 无设置：启用就生效，关闭恢复。不要与 DuoBar Capsule/Ring 同时开启。
//
// 设计取舍（针对 DuoBar 在双卡机上频繁报错/注销）：
// - 每 3 秒刷新一次（原版 0.4 秒），不跟随灵动岛，不做动画，不用约束定位
// - 找不到信号图标也不报错：只隐藏能找到的原生图标，胶囊照常显示
// - 任何一步失败都恢复原生图标，绝不留下空白状态栏

let on = true;
let items = [];        // {bar, battery, panel, label, hidden:Set, key}
let loggedError = false;
const TAG = 771001;

function opt(obj, sel) {
  try { return obj[sel](); } catch (e) { return null; }
}

function className(v) {
  return String(v).split(":")[0].replace("<", "");
}

function findBar(battery) {
  let v = battery.superview();
  for (let i = 0; v && i < 14; i++, v = v.superview()) {
    if (/STUIStatusBar/.test(className(v))) return v;
  }
  return null;
}

// 收集状态栏右侧的原生图标（信号/Wi-Fi/网络类型），找不到也不强求
function nativeIcons(bar) {
  const found = [];
  let count = 0;
  function walk(parent, depth) {
    if (depth > 8 || count > 200) return;
    for (const v of parent.subviews()) {
      count++;
      const name = className(v);
      if (/StatusBar/.test(name) && /(Cellular|Wifi|WiFi|StringView)/.test(name) && /View$/.test(name)) {
        found.push(v);
      } else if (!/BatteryView|Label|ImageView/.test(name)) {
        walk(v, depth + 1);
      }
    }
  }
  try { walk(opt(bar, "foregroundView") || bar, 0); } catch (e) {}
  return found;
}

function networkLabel(bar) {
  const data = opt(bar, "currentData") || opt(bar, "currentAggregatedData");
  if (data) {
    const wifi = opt(data, "wifiEntry");
    if (wifi && opt(wifi, "isEnabled")) return "Wi-Fi";
  }
  // 从网络类型文字视图里读（5G/4G/LTE/3G）
  for (const v of nativeIcons(bar)) {
    if (!/StringView/.test(className(v))) continue;
    const text = opt(v, "text");
    if (text && /^(5G|4G|LTE|3G|2G|E)$/.test(String(text).trim())) {
      return text === "LTE" ? "4G" : String(text).trim();
    }
  }
  return "4G";
}

function makePanel(bar) {
  const panel = cls("UIView").alloc().initWithFrame_([0, 0, 92, 22]);
  panel.setTag_(TAG);
  panel.setUserInteractionEnabled_(false);
  const layer = panel.layer();
  layer.setCornerRadius_(11);
  layer.setMasksToBounds_(true);
  const label = cls("UILabel").alloc().initWithFrame_([4, 1, 84, 20]);
  label.setTextAlignment_(1);
  label.setFont_(cls("UIFont").boldSystemFontOfSize_(12));
  label.setAdjustsFontSizeToFitWidth_(true);
  panel.addSubview_(label);
  whenGone(panel, "setHidden:", 1);
  return { panel, label };
}

function restore(item) {
  for (const v of Array.from(item.hidden)) {
    try { v.setHidden_(false); } catch (e) {}
  }
  item.hidden.clear();
  if (item.panel) { try { item.panel.removeFromSuperview(); } catch (e) {} }
  item.attached = false;
  item.key = null;
}

function update(item) {
  const { bar, battery } = item;
  if (!bar.window() || !battery.window() || bar.isHidden()) return;
  const level = battery.chargePercent();
  if (!Number.isFinite(level) || level < 0 || level > 1) return;
  const pct = Math.round(level * 100);
  const net = networkLabel(bar);
  const key = pct + ":" + net;
  const [, , bw] = bar.bounds();
  const [bx, by, w, h] = battery.convertRect_toView_(battery.bounds(), bar);
  if (!(w >= 10 && bx > bw * 0.5)) return;  // 位置异常就跳过，不报错不隐藏

  if (!item.panel) {
    const made = makePanel(bar);
    item.panel = made.panel;
    item.label = made.label;
  }
  if (!item.panel.isDescendantOfView_(bar)) bar.addSubview_(item.panel);

  const tint = opt(bar, "foregroundColor") || cls("UIColor").labelColor();
  const dark = String(tint) === String(cls("UIColor").whiteColor());
  item.panel.setBackgroundColor_(
    cls("UIColor").colorWithWhite_alpha_(dark ? 1 : 0, 0.18));
  item.label.setTextColor_(tint);
  if (item.key !== key) {
    item.label.setText_(net + "  " + pct + "%");
    item.key = key;
  }
  // 固定在电池图标右边缘对齐，不跟随灵动岛
  item.panel.setCenter_([bx + w - 46, by + h / 2]);

  // 隐藏原生图标（电池 + 右侧信号/Wi-Fi/类型），找不到的跳过
  const targets = [battery];
  for (const v of nativeIcons(bar)) {
    try {
      const [x, , sw] = v.convertRect_toView_(v.bounds(), bar);
      if (x > bw * 0.5 && x + sw <= bx + w + 2) targets.push(v);
    } catch (e) {}
  }
  for (const v of targets) {
    if (!item.hidden.has(v)) {
      whenGone(v, "setHidden:", 0);
      item.hidden.add(v);
    }
    if (!v.isHidden()) v.setHidden_(true);
  }
  item.attached = true;
}

function discover() {
  for (const battery of views("_UIBatteryView")) {
    try {
      if (!battery.window()) continue;
      if (items.some(it => battery.isEqual_(it.battery))) continue;
      const bar = findBar(battery);
      if (bar) items.push({ bar, battery, hidden: new Set(), attached: false, key: null });
    } catch (e) {}
  }
  items = items.filter(it => it.battery.window() || it.hidden.size);
}

function refresh() {
  if (!on) return;
  discover();
  for (const item of items) {
    try { update(item); }
    catch (e) {
      restore(item);  // 失败就恢复原生，绝不留空白
      if (!loggedError) { log("update failed, restored native: " + e); loggedError = true; }
    }
  }
}

refresh();
log("started items=" + items.length);
every(3, refresh);

onSwitch(enabled => {
  on = enabled;
  if (!enabled) items.forEach(restore);
  else refresh();
  log(enabled ? "on" : "off");
});
