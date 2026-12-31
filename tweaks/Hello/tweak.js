// Hello — jinsb 示例插件
// jinsb 全局对象在 SpringBoard 内可用；用 jinsb.pref(key) 读取 package.json 里定义的偏好。

jinsb.onLoad(function () {
  if (!jinsb.pref("enabled")) {
    return;
  }
  jinsb.toast(jinsb.pref("message") || "Hello from Yan's source!");
});
