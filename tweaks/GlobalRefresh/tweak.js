// GlobalRefresh - 全局高刷（适配 iOS 27.0.1）
// 参照 Hello 120Hz (cn.zqbb.fix120hz) 的做法：它注入 SpringBoard /
// backboardd 等进程，hook CADisplayLink 的 setPreferredFrameRateRange:
// 把刷新率范围拉到 120，并处理 accessibilityFrameRateLimitEnabled。
// jinsb 只能注入 SpringBoard，所以这里做 SpringBoard 这一半：
// 1) hook setPreferredFrameRateRange:，max/preferred 强制 120
// 2) hook UIScreen maximumFramesPerSecond 返回 120
// 3) 关闭无障碍帧率限制（若相关类存在）
// 无设置：启用就生效，关闭后 hook 自动透传恢复。

let on = true;
let logged = false;

hook("CADisplayLink", "setPreferredFrameRateRange:", (self, orig, range) => {
  if (!on) return orig(range);
  if (!logged) {
    logged = true;
    log("GlobalRefresh: displayLink range=" + JSON.stringify(range) + " -> [10,120,120]");
  }
  return orig([10, 120, 120]);
});

hook("UIScreen", "maximumFramesPerSecond", (self, orig) => {
  return on ? 120 : orig();
});

// 无障碍帧率限制：相关类存在就关掉
for (const name of ["AXSettings", "UIAccessibility", "AXSpringBoardServer"]) {
  try {
    if (cls(name)) {
      hook(name, "accessibilityFrameRateLimitEnabled", (self, orig) => {
        return on ? false : orig();
      });
      log("GlobalRefresh: hooked " + name + " accessibilityFrameRateLimitEnabled");
    }
  } catch (e) {}
}

// 记录当前屏幕信息，方便判断设备能力
try {
  const screen = cls("UIScreen").mainScreen();
  log("GlobalRefresh: maximumFramesPerSecond=" + screen.maximumFramesPerSecond());
} catch (e) {
  log("GlobalRefresh: screen check failed " + e);
}

onSwitch(state => { on = state; log("GlobalRefresh: on=" + on); });
