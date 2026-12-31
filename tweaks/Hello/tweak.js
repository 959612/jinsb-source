// Hello - jinsb 示例插件
// tweak.js 里可用的全局函数：cls / views / hook / pref / onPrefs / onSwitch / every / after / whenGone / log / device
function hello() {
  if (!pref("enabled")) return;
  log(pref("message") || "Hello from Yan's source!");
}
hello();
onPrefs(hello);
onSwitch(state => { if (state) hello(); });
