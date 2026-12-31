// GlobalRefresh - 实验性全局高刷（参照 Yoroin/GlobalRefresh-PiP）
// 原理：原项目是一个 App，用 AVPictureInPictureVideoCallViewController
// 做 0.1pt 隐藏画中画悬浮窗，借画中画保活 + 内容更新把全局刷新率拉到 120Hz。
// 这里尝试在 SpringBoard 里做同样的事。无设置：启用启动，关闭停止。
// 注意：画中画通常要求 App 具备相应后台模式，SpringBoard 里能否成功
// 取决于系统；日志会记录每一步结果。

let pipController = null;
let contentController = null;
let sourceView = null;
let on = true;

function step(name, fn) {
  try {
    const r = fn();
    log("GlobalRefresh: " + name + " ok" + (r && r.class ? " -> " + r.class() : ""));
    return r;
  } catch (e) {
    log("GlobalRefresh: " + name + " FAILED " + e);
    return null;
  }
}

function start() {
  if (pipController) return;
  const PiPController = cls("AVPictureInPictureController");
  const VideoCallVC = cls("AVPictureInPictureVideoCallViewController");
  const ContentSource = cls("AVPictureInPictureControllerContentSource");
  log("GlobalRefresh: classes pip=" + !!PiPController +
      " vc=" + !!VideoCallVC + " source=" + !!ContentSource);
  if (!PiPController || !VideoCallVC) return;
  try {
    log("GlobalRefresh: pipSupported=" + PiPController.isPictureInPictureSupported());
  } catch (e) { log("GlobalRefresh: supported check failed " + e); }

  const windows = views("UIWindow");
  const win = windows.length ? windows[0] : null;
  if (!win) { log("GlobalRefresh: no window"); return; }

  sourceView = step("sourceView", () => {
    const v = cls("UIView").alloc().initWithFrame_([0, 0, 10, 10]);
    v.setAlpha_(0.01);
    v.setUserInteractionEnabled_(false);
    win.addSubview_(v);
    return v;
  });
  if (!sourceView) return;

  contentController = step("contentVC", () => {
    const vc = VideoCallVC.alloc().init();
    vc.setPreferredContentSize_([300, 0.1]);
    try {
      vc.view().setBackgroundColor_(cls("UIColor").clearColor());
      vc.view().setOpaque_(false);
    } catch (e) {}
    return vc;
  });
  if (!contentController) return;

  const source = step("contentSource", () => {
    if (ContentSource) {
      return ContentSource.alloc()
        .initWithActiveVideoCallSourceView_contentViewController_(sourceView, contentController);
    }
    return null;
  });
  if (!source) return;

  pipController = step("pipController", () =>
    PiPController.alloc().initWithContentSource_(source));
  if (!pipController) return;

  step("startPiP", () => { pipController.startPictureInPicture(); return null; });
  after(2, () => {
    try {
      log("GlobalRefresh: active=" + pipController.isPictureInPictureActive() +
          " possible=" + pipController.isPictureInPicturePossible());
    } catch (e) { log("GlobalRefresh: status failed " + e); }
  });
}

function stop() {
  if (pipController) {
    step("stopPiP", () => { pipController.stopPictureInPicture(); return null; });
  }
  pipController = null;
  contentController = null;
  if (sourceView) {
    try { sourceView.removeFromSuperview(); } catch (e) {}
    sourceView = null;
  }
}

start();
onSwitch(state => { on = state; if (on) start(); else stop(); });
