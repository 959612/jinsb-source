// AutoScroll v1.0.1 - 手指滑一下一直滚，触摸停下
let on=true;
function fix(v){ try{ if(on && v.isScrollEnabled() && v.decelerationRate()<0.999) v.setDecelerationRate_(0.9999); }catch(e){} }
hook("UIScrollView","setDecelerationRate:",(self,orig,rate)=>{ orig(on?0.9999:rate); });
hook("UIScrollView","didMoveToWindow",(self,orig)=>{ orig(); fix(self); });
hook("UIScrollView","layoutSubviews",(self,orig)=>{ orig(); fix(self); });
for(const c of ["UIScrollView","UITableView","UICollectionView","UITextView","WKScrollView"]) for(const v of views(c)) fix(v);
every(1,()=>{ for(const c of ["UITableView","UICollectionView"]) for(const v of views(c)) fix(v); });
onSwitch(s=>{on=s;});
log("AutoScroll 1.0.1 ready");
