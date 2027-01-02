// AutoScroll - 手指滑一下，页面一直滚，触摸屏幕停下
let on=true;
function apply(){
  if(!on) return;
  for(const v of views("UIScrollView")){
    try{ if(v.isScrollEnabled()) v.setDecelerationRate_(0.9999); }catch(e){}
  }
}
hook("UIScrollView","setDecelerationRate:",(self,orig,rate)=>{ orig(on?0.9999:rate); });
apply();
every(2,apply);
onSwitch(s=>{on=s; if(!s){for(const v of views("UIScrollView")){try{v.setDecelerationRate_(0.998);}catch(e){}}} else apply();});
log("AutoScroll ready");
