// The clock and both automatic choices must agree on the local calendar day.
const zone = 'Europe/Copenhagen';
const fmt = new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function clockParts() {
  const parts = {};
  fmt.formatToParts(new Date()).forEach(v=>parts[v.type]=v.value);
  return parts;
}

function automaticSeason(year, month, day) {
  if ((month===12 && day===31) || (month===1 && day===1)) return 'newyear';
  if (month===12) return 'christmas';
  if (month<=2) return 'winter';
  if (month>=6 && month<=8) return 'summer';
  if (month===3 || month===4) {
    // Gregorian Easter Sunday (Meeus/Jones/Butcher). Compare whole calendar
    // days in UTC so the spring daylight saving change can't shift the range.
    const floor = Math.floor, a = year%19, b = floor(year/100), c = year%100;
    const d = floor(b/4), e = b%4, f = floor((b+8)/25), g = floor((b-f+1)/3);
    const h = (19*a+b-d-g+15)%30, i = floor(c/4), k = c%4;
    const l = (32+2*e+2*i-h-k)%7, m = floor((a+11*h+22*l)/451);
    const n = h+l-7*m+114;
    const easter = Date.UTC(year,floor(n/31)-1,n%31+1);
    const offset = (Date.UTC(year,month-1,day)-easter)/86400000;
    if (offset>=-7 && offset<=1) return 'easter';
  }
  return 'none';
}

// Restore before first paint. Some cast displays disable local storage.
const dashboardTheme = (() => {
  const root = document.documentElement;
  const key = 'familie.theme', seasonKey = 'familie.season';
  const element = id => document.getElementById(id);
  const colors = {family:'#103c40',winamp:'#37374f',blue:'#000099',gray:'#2b2c2d',jul:'#602630'};
  function read(name, allowed) {
    try {
      const saved = localStorage.getItem(name);
      if (allowed.includes(saved)) return saved;
    } catch {}
    return 'auto';
  }
  let minute, date = clockParts();
  let choice = read(key,Object.keys(colors));
  let decoration = read(seasonKey,['none','christmas','newyear','winter','easter','summer']);
  function apply() {
    const automatic = automaticSeason(+date.year,+date.month,+date.day);
    root.dataset.season = decoration === 'auto' ? automatic : decoration;
    root.classList.toggle('christmas',root.dataset.season==='christmas');
    root.dataset.theme = choice === 'auto' ? (date.month==='12' ? 'jul' : 'gray') : choice;
    root.dataset.layout = root.dataset.theme === 'jul' ? 'gray' : root.dataset.theme;
    document.querySelector('meta[name=theme-color]').content = colors[root.dataset.theme];
    const seasons = element('seasonPicker');
    if (seasons) {
      const current = seasons.querySelector('[value="'+automatic+'"]').textContent;
      seasons.options[0].textContent = 'Auto · '+current;
      if (element('pixelScene').clientWidth) landscape(root.dataset.season==='christmas');
    }
  }
  apply();

  function remember(name, value) {
    apply();
    const status = element('themeStatus');
    try {
      if (value === 'auto') localStorage.removeItem(name);
      else localStorage.setItem(name, value);
      status.hidden = true;
    } catch {
      status.textContent = 'Valget gælder kun, indtil siden genindlæses.';
      status.hidden = false;
    }
    sun();
  }

  function prepareSnow() {
    // Keep six different silhouettes on screen. Grow a new set of identical
    // arms for each crystal only while it is invisible between falls.
    document.querySelectorAll('.flurry > g').forEach((group,i)=>{
      const crystal=document.querySelector(group.firstElementChild.getAttribute('href'));
      function grow(){
        const n=(min,range)=>(min+Math.random()*range).toFixed(2);
        const fork=(y,w,h)=>'M-'+w+' -'+(y+h)+'L0 -'+y+' '+w+' -'+(y+h);
        const tip=n(14,2), width=n(3,1.7);
        const arms=[
          'M0 0V-'+tip+fork(5,width,3)+fork(10,3,3),
          'M0 0V-'+tip+'M-3 -5H3'+fork(9,width,4),
          'M0 0V-8L-3 -11 0 -'+tip+' 3 -11 0 -8',
          'M0 0V-'+tip+'M0 -7L6.06 -3.5'+fork(10,width,3),
          'M0 0V-'+tip+fork(6,width,4)+'M-2 -12H2',
          'M0 0V-'+tip+fork(8,width,5)
        ];
        crystal.setAttribute('stroke-width',n(1.35,.55));
        crystal.setAttribute('transform','rotate('+n(0,60)+')');
        crystal.innerHTML=[0,60,120,180,240,300].map(angle=>
          '<path transform="rotate('+angle+')" d="'+arms[i]+'"/>').join('');
      }
      grow();
      group.addEventListener('animationiteration',grow);
    });
  }

  function init() {
    prepareSnow();
    const picker = element('themePicker');
    const seasons = element('seasonPicker');
    seasons.value = decoration;
    seasons.addEventListener('change', () => {
      decoration = seasons.value;
      remember(seasonKey, decoration);
    });
    picker.querySelector('[value="'+choice+'"]').checked = true;
    picker.addEventListener('change', event => {
      choice = event.target.value;
      remember(key, choice);
    });
    apply();
    // Decorations end at the top of the player in every layout.
    const frame = element('seasonFrame'), player = element('nowPlaying');
    const caption = element('date'), weather = element('weatherBox');
    const fitFrame = new ResizeObserver(()=>{
      const height = frame.parentElement.clientHeight - player.offsetHeight;
      const bottom = frame.parentElement.getBoundingClientRect().bottom - player.offsetHeight;
      const textBottom = Math.max(weather.getBoundingClientRect().bottom,
        root.dataset.theme==='winamp' ? 0 : caption.getBoundingClientRect().bottom);
      const room = Math.max(0, bottom - textBottom - 6);
      frame.style.height = Math.max(0,height)+'px';
      frame.style.setProperty('--fall', -Math.min(160,Math.max(0,room-12))+'px');
      frame.style.setProperty('--rise', -Math.min(58,room*.56)+'px');
      frame.style.setProperty('--burst-size', Math.min(1,room/94));
      frame.classList.toggle('compact',height<180);
    });
    fitFrame.observe(frame.parentElement);
    fitFrame.observe(player);
    fitFrame.observe(caption);
    fitFrame.observe(weather);
    // CSS gives the clock the space left above the optional transport controls.
    // Keep the sun circular when that area changes shape.
    const scene = element('pixelScene');
    new ResizeObserver(() => {
      if (scene.clientWidth) landscape(root.dataset.season==='christmas');
    }).observe(scene);
    // Decorative spectrum, independent of the actual volume meter.
    for (const height of [6,10,8,7,9,12,10,7,6,8,5,4,8,7,5,6,4,3,4,2]) {
      const bar = document.createElement('i');
      bar.style.height = height * 3 + 'px';
      element('spectrum').appendChild(bar);
    }
  }

  function tick(time, parts) {
    if (date.day!==parts.day || date.month!==parts.month || date.year!==parts.year) {
      date = parts;
      apply();
    }
    if (minute === time) return;
    minute = time;
    const lit = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
    const h = 'M5 0H37L41 4 37 8H5L1 4Z', v = 'M0 5L4 1 8 5V29L4 33 0 29Z';
    const segments = [[0,0,h],[34,3,v],[34,37,v],[0,66,h],[0,37,v],[0,3,v],[0,33,h]];
    const digits = time.replace(':','');
    let paths = '<path d="M103 18h9v9h-9zm0 29h9v9h-9z"/>';
    [0,50,123,173].forEach((x,i) => {
      segments.forEach(([a,b,path],j) => {
        const on = lit[digits[i]].includes('abcdefg'[j]);
        paths += '<path transform="translate('+(x+a)+' '+b+')" opacity="'+(on?1:0.08)+'" d="'+path+'"/>';
      });
    });
    element('digits').innerHTML = paths;
  }

  // Draw at native pixel-art resolution, with a stable sky between refreshes.
  function landscape(holiday) {
    const canvas = element('pixelScene');
    const c = canvas.getContext('2d');
    if (!c) return;
    let seed = 500;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function rect(x,y,w,h,color) {
      c.fillStyle = color;
      c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),h);
    }
    const sky = c.createLinearGradient(0,0,0,65);
    ['#090e22','#1d2352','#694376','#ed795b','#ffca6c'].forEach((color,i)=>sky.addColorStop(i/4,color));
    rect(0,0,270,71,sky);
    for(let i=0;i<60;i++) rect(rand()*270,rand()*36,1,1,'#d0d5ff9a');
    const radius = Math.max(1,Math.round(13 * canvas.clientWidth * canvas.height / (canvas.clientHeight * canvas.width)));
    for(let y=-radius;y<=radius;y++) {
      const r = Math.round(13 * Math.sqrt(1-(y/radius)**2));
      rect(177-r,45+y,2*r,1,y<0?'#ffe28a':'#ffb95a');
    }
    for(let i=0;i<28;i++) rect(108+rand()*170,32+rand()*20,4+rand()*20,1,'#ffb68050');
    function ridge(points,color) {
      for(let j=1;j<points.length;j++) {
        let [x,y] = points[j-1];
        const [end,target] = points[j];
        for(;x<end;x++) {
          rect(x,y+rand()*1.5,1,50,color);
          y += (target-y)/(end-x);
        }
      }
    }
    ridge([[0,44],[105,51],[130,31],[157,48],[169,43],[188,51],[215,32],[245,49],[270,30]],'#503765');
    ridge([[0,48],[104,40],[144,53],[159,48],[180,55],[202,44],[224,48],[255,33],[270,40]],'#242246');
    rect(0,55,270,16,'#453963');
    for(let i=0;i<300;i++) rect(rand()*270,55+rand()*16,rand()*11,1,'#9b668c80');
    for(let i=0;i<52;i++) rect(177+(rand()-.5)*25,55+rand()*16,rand()*8,1,'#ffb068bd');
    ridge([[0,35],[96,46],[115,42],[138,56],[164,62],[181,75],[194,63],[222,57],[249,40],[270,37]],'#0c1022');
    function pine(x,y,height) {
      for(let j=0;j<height;j++) {
        const w = Math.floor(j*.25*(.57+(j%5)/8));
        rect(x-w,y+j,2*w+1,1,'#0c1022');
      }
    }
    for(let i=0;i<34;i++) {
      const x = rand()*65;
      pine(90+x,30+x*.45-rand()*9,22);
      pine(270-x,22+x*.56-rand()*7,23);
    }
    const shade = c.createLinearGradient(0,0,172,0);
    shade.addColorStop(0,'#060b11');
    shade.addColorStop(.68,'#060b11fa');
    shade.addColorStop(.94,'#060b1100');
    rect(0,0,270,71,shade);
    if (holiday) {
      for(let i=0;i<75;i++) rect(125+rand()*145,rand()*65,1,1,'#fdffffba');
      pine(148,29,39);
      rect(147,24,2,7,'#ffdd70');
      rect(145,26,6,2,'#ffdd70');
      for(let j=0;j<12;j++) rect(147+Math.sin(j*2.7)*(j/2),37+j*2,2,2,['#ff6a53','#ffdf68','#91ff80'][j%3]);
    }
  }
  return {init,tick};
})();
