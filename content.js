// Content script for scroll & stitch
(function(){
  if (window.__ScreenShottaActive__) return;
  window.__ScreenShottaActive__ = true;

  const CLEANERS = [];

  function inject(css){
    const s = document.createElement('style');
    s.textContent = css;
    document.documentElement.appendChild(s);
    CLEANERS.push(()=>s.remove());
  }

  function neutralizeSticky(){
    const H='__screenshotta_hide__';
    inject(`.${H}{visibility:hidden!important} html,body{scroll-behavior:auto!important;overscroll-behavior:none!important}`);
    const all=document.querySelectorAll('*');
    for(const el of all){
      const cs=getComputedStyle(el);
      if(cs.position==='fixed'||cs.position==='sticky') el.classList.add(H);
    }
    document.querySelectorAll('header,nav,[role="banner"],[data-sticky],[data-fixed]').forEach(el=>el.classList.add(H));
    CLEANERS.push(()=>document.querySelectorAll('.'+H).forEach(el=>el.classList.remove(H)));
  }

  function send(type,payload){return new Promise((res,rej)=>{
    chrome.runtime.sendMessage({type,payload}, r=>{
      if(chrome.runtime.lastError) return rej(chrome.runtime.lastError);
      res(r);
    });
  });}

  async function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

  async function begin(){
    const dpr=window.devicePixelRatio||1;
    const totalW=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth,innerWidth);
    const totalH=Math.max(document.documentElement.scrollHeight,document.body.scrollHeight,innerHeight);
    const viewH=innerHeight;

    neutralizeSticky();
    await send('SS_INIT',{totalW,totalH,viewH,dpr});

    const overlap=Math.max(32,Math.floor(viewH*0.1));
    const step=Math.max(64,viewH-overlap);

    for(let y=0;y<totalH;y+=step){
      const targetY=Math.min(y,totalH-viewH);
      scrollTo(0,targetY);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await sleep(80);
      await send('SS_CAPTURE',{scrollY:targetY});
      if(targetY>=totalH-viewH)break;
    }

    for(const fn of CLEANERS.reverse()){try{fn()}catch{}}
    scrollTo(0,0);
    await send('SS_DONE');
    window.__ScreenShottaActive__=false;
  }

  chrome.runtime.onMessage.addListener(msg=>{
    if(msg&&msg.type==='SS_BEGIN'){
      begin().catch(async e=>{
        console.error('[ScreenShotta] failed:',e);
        await send('SS_ABORT');
        for(const fn of CLEANERS.reverse()){try{fn()}catch{}}
        window.__ScreenShottaActive__=false;
      });
    }
  });
})(); 
