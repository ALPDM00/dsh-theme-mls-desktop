// Native dialog keeps the closing click off the conversation and restores focus.
// Only the canvas is drawn frame by frame. The veil fades independently below it.
function mountQuotaOverlay(variant, reduced, onClosed) {
  const neural = variant === 'neural';
  const copy = neural ? {
    warning:['链接','突破！'], heading:'!  神经_保护场_覆盖!', corner:['链接','正在重定向…'],
    final:'链接准备', status:'核心过载中…', fault:'神经网络_干扰 [控制丢失]', log:'未能同步[丢失]', channel:'同步通道'
  } : {
    warning:['额度','耗尽！'], heading:'!  额度耗尽!', corner:['额度','耗尽'],
    final:'额度耗尽', status:'额度耗尽', fault:'可用额度 [ 0 ]', log:'额度不足', channel:'额度通道'
  };
  const host = document.createElement('dialog');
  host.id = 'mar-quota-overlay';
  host.setAttribute('aria-label', '额度耗尽，点击或按 Escape 返回');
  host.dataset.variant = variant;
  host.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;box-shadow:none;overflow:hidden;outline:none;z-index:2147483647;cursor:pointer;touch-action:none;-webkit-app-region:no-drag';
  const style = document.createElement('style');
  style.textContent = '#mar-quota-overlay::backdrop{background:transparent;backdrop-filter:none}';
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;background:#000;pointer-events:none';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;background:transparent';
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas unavailable');
  host.append(style,veil,canvas);
  const red='#e80000', blue='#2500f4', black='#000', dim='#980000';
  const fonts='"Noto Sans SC","Source Han Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
  let left,topEdge,scale;
  const sat=v=>Math.min(1,Math.max(0,v));
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function cross(x,y,size,t,c){
    rect(x-size/2,y-t/2,size,t,c);
    rect(x-t/2,y-size/2,t,size,c);
  }
  function fade(a,draw){
    if(a<=0)return;
    g.save();g.globalAlpha*=sat(a);draw();g.restore();
  }
  function clip(x,y,w,h,draw){
    g.save();g.beginPath();g.rect(x,y,w,h);g.clip();draw();g.restore();
  }
  function label(s,x,y,size,c,weight=400,align='left'){
    g.font=weight+' '+size+'px '+fonts;
    g.fillStyle=c;g.textAlign=align;g.fillText(s,x,y);
  }
  // 用可见笔画边界定位，保持各平台中文字体和反色框对齐。
  function title(s,x,y,w,h,c){
    g.save();g.textAlign='left';g.font='400 108px '+fonts;
    const m=g.measureText(s);
    g.translate(x,y);
    g.scale(w/(m.actualBoundingBoxRight+m.actualBoundingBoxLeft),h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));
    g.fillStyle=c;g.fillText(s,m.actualBoundingBoxLeft,m.actualBoundingBoxAscent);
    g.restore();
  }
  function log(x,y,lines,count=lines.length,align='left'){
    lines.slice(0,count).forEach((s,i)=>{if(s)label(s,x,y+13*i,9,dim,500,align)});
  }
  const warning=new Path2D('M-56 -7L-7 -56H7L56 -7V42L42 56H-42L-56 42Z M-46 -3V46H46V-3L0 -49Z M-5 -33H5V14H-5Z M-5 23H5V37H-5Z');
  function icon(x){
    g.save();g.translate(x,540);g.fillStyle=black;g.fill(warning,'evenodd');g.restore();
  }
  function screws(l,r){
    for(const x of [l,r-14])for(const y of [444,621]){
      rect(x,y,14,14,black);
      g.beginPath();g.arc(x+7,y+7,3.4,0,Math.PI*2);g.fillStyle=red;g.fill();
      label('警报',x===l?x+17:x-19,y+10,8,black,600);
      rect(x===l?x-22:x+22,y===444?y:y+13,14,1,dim);
    }
  }
  function matrix(f,right){
    const end=right-32;
    clip(Math.max(906,right-618),468,610,144,()=>{
      for(let i=0;i<16;i++){
        const x=end-569+(i%8)*72.25, y=471+Math.floor(i/8)*72;
        const fill=sat((f-31.9-i*1.04)/4.3);
        function cell(ink){
          cross(x+32,y+32,64,1.5,ink);
          label('NC-'+(1+i),x+37,y+30,8,ink,500);
        }
        if(fill<1)cell(black);
        if(fill>0)clip(x,y,64,65*fill,()=>{
          rect(x,y,64,65,black);cell(red);
        });
      }
    });
  }
  function opening(f){
    if(f===10)return;
    const l=[764,748,728,708,680,672,597,552,473,366][f-14]??768;
    rect(l,444,1728-2*l,191,red);
    icon(l+95.5);
    if(f>=20)matrix(f,1728-l);
    screws(l,1728-l);
  }
  function panel(f){
    const h=[23,37,44,54,60][f-24]??64;
    rect(220,444,1289,191,red);
    for(const x of [220,1445]){
      for(const y of [444-h,635]){
        rect(x,y,64,h,red);
        cross(x+32,y+h/2,h,1,'#700000');rect(x+29.5,y+h/2-2.5,5,5,black);
      }
    }
    const mark=['0001','1011','0110','0110','0111'];
    mark.forEach((s,i)=>[...s].forEach((v,j)=>{if(+v)rect(185+j*7,458-h+i*7,7,7,red)}));
    screws(220,1509);
    if(f>24)label('C-702',299,486-h,30,red,500);
    fade([0,.34,.34,.02,.82,.82,.32][f-24]??1,()=>{
      icon(315.5);
      title(copy.warning[0],413,470,111,53,black);
      title(copy.warning[1],413,553,131,53,black);
      matrix(f,1509);
    });
    fade((f-30)/13,()=>{
      g.strokeStyle=red;g.lineWidth=3;
      g.stroke(new Path2D('M321 681H301V654H316V676H310V660H306V676M322 654V680M328 653V680H333V653'));
      log(342,665,[copy.status,'系统重置 · '+copy.fault],1+Number(f>44));
      log(220,723,[copy.status,'系统重置',copy.fault,'WD-1'],Math.max(0,Math.floor((f-34)/5)));
    });
  }
  function telemetry(f){
    for(const x of [32,1696])for(const y of [86,994]){
      cross(x,y,64,1,dim);rect(x-2,y-2,4,4,red);
    }
    const emblem=['11111111111111111111','11111100111111001111','11100110011110010011','11000011001100100011','11000001100101000011','11001000110110001011','11000010011100100011','11100001011001000111','11110000111100001111','11101001100110010111','11000110011001100011','11000000100100000011','11100001011010000111','11110010111101001111','11100111111111100111','11101111111111110111','11100111111111100111','11100111111111100111','11110111111111101111','11111111111111111111'];
    emblem.forEach((s,i)=>[...s].forEach((v,j)=>{if(+v)rect(43+j*4,98+i*4,2.7,2.7,red)}));
    const errors=neural?['确认未同步','确认未同步','确认未同步','确认未同步','']:['额度不足','额度不足','额度不足','额度不足',''];
    log(43,195,[copy.status,'系统重置','3M8472-398 '+copy.fault,'',...errors,'无法恢复',...errors,'无法恢复',...errors,copy.log,neural?'连接断开':'请求暂停','! 冲突 !','终端输出'],Math.floor((f-24)*.82));
    log(1684,107,[copy.fault,'[ 正在重新执行… ]'],Math.floor((f-24)/5),'right');
    log(43,954,['F1-3','运行模块异常信号','定位    [ 错 ]'],Math.floor((f-24)/7));
    log(1684,968,['异常模式','警告状态'],Math.floor((f-24)/6),'right');
  }
  function dataPanel(f){
    const a=[.32,.05,.05,.77,.32,.32][f-65]??1;
    g.save();
    // 整个面板同时显隐，保持条形图与蓝底的混色一致。
    const layer=buffer.getContext('2d');
    layer.clearRect(0,0,722,404);
    layer.fillStyle=blue;layer.fillRect(0,0,720,402);
    const bar=(x,y,w,h,c)=>{layer.fillStyle=c;layer.fillRect(x,y,w,h)};
    for(let i=0;i<7;i++){
      const y=24+i*50.7, end=[78,81,82,84,85,86,87][i];
      const p=sat((f-71-i*1.25)/(end-71-i*1.25))**2.55;
      const d=112*p, color=f>=end?red:black;
      const xl=162-d,xr=360+d;
      bar(xl,y,198,43,color);bar(xr,y,198,43,color);
      bar(360-d,y+14,2*d,15,color);
      bar(xl+87,y+14,d,15,blue);bar(471,y+14,d,15,blue);
      layer.fillStyle=color===red?black:blue;
      layer.font='500 18px '+fonts;
      layer.fillText('NNC-'+(i+1),xl+8,y+28);layer.fillText('NNC-'+(i+1),xr+136,y+28);
      if(f>=end){
        layer.fillStyle=red;layer.textAlign='center';layer.font='500 8px '+fonts;
        layer.fillText(copy.channel+'['+(i+1)+']',360,y+6);layer.textAlign='left';
        for(const x of [29,677]){
          bar(x,y,15,1,'#6800ab');bar(x,y+42,15,1,'#6800ab');
          for(let k=0;k<10;k++)bar(x+k+3,y+16+k,1.3,2,'#b30055');
        }
      }
    }
    for(const x of [0,706])for(const y of [0,388])bar(x,y,14,14,red);
    g.globalAlpha=a;g.drawImage(buffer,684.5,338.5);
    for(const y of [339,738]){
      const len=14+sat((f-64)/12)*sat((90-f)/6)*110;
      rect(681-len,y,len,3,red);rect(1408,y,len,3,red);
      for(const x of [684,1391])rect(x,y+(y<500?-7:8),14,3,red);
    }
    g.save();g.translate(638,368);g.rotate(Math.PI/2);label('W7',0,0,40,red,400);g.restore();
    if(f>=69)label(copy.heading,709,318,28,red,500);
    log(699,766,[copy.status,'系统重置','3M8472-398 '+copy.fault,'',...Array.from({length:4},(_,i)=>copy.channel+' A'+(i*2+1)+' . . . . [ '+(neural?'未同步':'已耗尽')+' ]'+(i<3?'  '+copy.channel+' A'+(i*2+2)+' . . . . [ '+(neural?'未同步':'已耗尽')+' ]':'')),'',copy.log,neural?'连接断开':'请求暂停','终端输出'],Math.max(0,Math.floor((f-72)*.76)));
    g.restore();
  }
  const buffer=document.createElement('canvas');buffer.width=722;buffer.height=404;
  function corners(f){
    if(f<95||f===97)return;
    for(let i=0;i<4;i++){
      const right=i%2,bottom=i>=2,x=right?1239:43,y=bottom?904:97;
      const border=right?1217:511;
      rect(border,y,1,79,'#49132b');rect(border-(right?80:0),y+39,80,1,'#49132b');
      {
        rect(x,y,445,79,red);
        const tx=right?x+434:x+11,align=right?'right':'left';
        label(copy.corner[0],tx,y+30,29,black,500,align);label(copy.corner[1],tx,y+72,29,black,500,align);
        const qx=x+(right?11:378);
        rect(qx,y+11,57,57,black);rect(qx+1.5,y+12.5,54,54,red);
        let seed=1093+371*i+Math.floor(f/3);
        for(let a=0;a<49;a++){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          if(seed>>>31)rect(qx+3+(a%7)*7.25,y+14+Math.floor(a/7)*7.25,7.5,7.5,black);
        }
      }
    }
  }
  function grid(f){
    fade((f-111)/16,()=>{
      for(let x=72+144*Math.floor(left/144);x<1728-left+26;x+=144)
        for(let y=558+144*Math.floor((topEdge-558)/144);y<1080-topEdge+26;y+=144)
          cross(x,y,51,1.55,'#1a1a1a');
    });
  }
  function band(f){
    if(f<92||f===94)return;
    const a=[.31,.31,0,.8,.8,.27][f-92]??1;
    const invert=(f-91)%12<6;
    // 以 144 px 为一格向外展开。最后只反色，不收回或回到开头。
    if(f>=126){
      const colors=['#bf0000','#9f0000','#860000'];
      const count=f===126?1:Math.max(3,Math.ceil((432-left)/144));
      for(let j=0;j<count;j++)for(const x of [288-j*144,1296+j*144]){
        rect(x,486,144,144,colors[Math.min(j,2)]);cross(x+72,558,51,2.6,red);
      }
    }
    fade(a,()=>{
      rect(432,486,864,144,red);
      for(const x of [504,1224])cross(x,558,51,2.5,black);
      if(invert)rect(598,496,532,114,black);
      title(copy.final,653,502,425,100,invert?red:black);
    });
  }
  function render(f){
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
    g.setTransform(scale,0,0,scale,-left*scale,-topEdge*scale);
    if(f<24){opening(f);return}
    grid(f);
    if(f<=125){
      // 网格逐块盖掉旧面板，上下两半反向退出。
      g.save();
      if(f>=116){
        const k=f-116;
        const x=[432,720,1152,1440,1584,1728,1728,1728,1728,1728][k];
        const mid=[0,144,288,432,576,720,864,1152,1296,1440][k];
        const inner=[0,0,0,0,0,144,432,720,1008,1440][k];
        g.beginPath();
        g.rect(x,0,1728-x,198);
        g.rect(mid,198,1728-mid,144);
        g.rect(inner,342,1728-inner,144);
        if(f<125)g.rect(0,486,1728,144);
        else g.rect(1440,486,144,55);
        g.rect(0,630,1728-inner,144);
        g.rect(0,774,1728-mid,144);
        g.rect(0,918,1728-x,162);
        g.clip();
      }
      telemetry(f);panel(f);
      if(f>=65)dataPanel(f);
      corners(f);
      g.restore();
    }
    band(f);
  }
  let frame=reduced?133:8, timer=0, raf=0, closing=false, disposed=false, start, darken;
  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(window.innerWidth*dpr));
    canvas.height=Math.max(1,Math.round(window.innerHeight*dpr));
    scale=Math.min(canvas.width/1728,canvas.height/1080);
    left=(1728-canvas.width/scale)/2;
    topEdge=(1080-canvas.height/scale)/2;
    render(frame);
  }
  function tick(){
    if(disposed||closing)return;
    try {
      const t=8+(performance.now()-start)*.03;
      const next=Math.floor(t);
      if(next!==frame)render(frame=next);
      // Once the strip is full, wake only at the six-frame inversion boundary.
      if(frame<127)raf=requestAnimationFrame(tick);
      else timer=setTimeout(tick,Math.ceil((6-(t-127)%6)*1000/30));
    } catch(err) { dispose(); }
  }
  function stop(){
    clearTimeout(timer);cancelAnimationFrame(raf);
    window.removeEventListener('resize',resize);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    stop();
    if(host.open)host.close();
    host.remove();
    onClosed();
  }
  function dismiss(event){
    event.preventDefault();
    event.stopPropagation();
    if(closing||disposed)return;
    closing=true;
    stop();
    if(reduced){dispose();return}
    // An early click reverses the reveal from the current shade.
    if(darken && darken.playState==='running')darken.pause();
    host.style.transition='opacity 460ms ease-out';
    host.style.opacity='0';
    timer=setTimeout(dispose,480);
  }
  host.addEventListener('click',dismiss);
  host.addEventListener('cancel',dismiss);
  host.addEventListener('close',dispose);
  host.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(['Escape','Enter',' '].includes(event.key))dismiss(event);
  });
  try {
    resize();
    document.body.appendChild(host);
    host.showModal();
    window.addEventListener('resize',resize);
    if(!reduced){
      start=performance.now();
      darken=veil.animate([{opacity:0},{opacity:1}],{duration:920,easing:'ease-out'});
      raf=requestAnimationFrame(tick);
    }
  } catch(err) { dispose(); throw err; }
  return dispose;
}
