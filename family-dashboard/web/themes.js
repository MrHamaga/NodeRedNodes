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

// USNO solar coordinates and equation of time (https://aa.usno.navy.mil/faq/sun_approx).
// Use UTC throughout so a display's timezone and daylight saving cannot shift the horizon.
function sundDaylight(now) {
  const rad = Math.PI / 180;
  const latitude = __SUNLAT__ * rad, longitude = __SUNLON__ * rad;
  const days = (now - Date.UTC(2000,0,1,12)) / 86400000;
  const anomaly = (357.529 + .98560028 * days) * rad;
  const mean = (280.459 + .98564736 * days) * rad;
  const ecliptic = mean + rad * (1.915 * Math.sin(anomaly) + .020 * Math.sin(2 * anomaly));
  const tilt = (23.439 - .00000036 * days) * rad;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const hourAngle = 2 * Math.PI * days + longitude + mean - ascension;
  const sinAltitude = Math.sin(latitude) * Math.sin(declination)
    + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
  // Standard sunrise/sunset includes refraction and the radius of the solar disc.
  return sinAltitude >= Math.sin(-.8333 * rad);
}

// Restore before first paint. Some cast displays disable local storage.
const dashboardTheme = (() => {
  const root = document.documentElement;
  const key = 'familie.theme', seasonKey = 'familie.season';
  const element = id => document.getElementById(id);
  const colors = {winamp:'#353644',modern:'#607994',blue:'#000099',gray:'#2b2c2d',jul:'#602630',sund:'#203a45'};
  function read(name, allowed) {
    try {
      const saved = localStorage.getItem(name);
      // A retired fixed choice stays fixed, even during December's Auto switch.
      if (name === key && saved === 'family') {
        try { localStorage.setItem(key,'gray'); } catch {}
        return 'gray';
      }
      if (allowed.includes(saved)) return saved;
    } catch {}
    return 'auto';
  }
  let minute, date = clockParts();
  let choice = read(key,Object.keys(colors));
  let decoration = read(seasonKey,['none','christmas','newyear','winter','easter','summer']);
  function updateLight() {
    const theme = root.dataset.theme;
    const night = theme === 'sund' && !sundDaylight(Date.now());
    root.toggleAttribute('data-night',night);
    document.querySelector('meta[name=theme-color]').content = night ? '#131d2b' : colors[theme];
  }
  function apply() {
    const automatic = automaticSeason(+date.year,+date.month,+date.day);
    root.dataset.season = decoration === 'auto' ? automatic : decoration;
    root.classList.toggle('christmas',root.dataset.season==='christmas');
    root.dataset.theme = choice === 'auto' ? (date.month==='12' ? 'jul' : 'gray') : choice;
    const theme = root.dataset.theme;
    root.dataset.layout = theme === 'modern' ? 'winamp' : ['jul','sund'].includes(theme) ? 'gray' : theme;
    updateLight();
    const seasons = element('seasonPicker');
    if (seasons) {
      const current = seasons.querySelector('[value="'+automatic+'"]').textContent;
      seasons.options[0].textContent = 'Auto · '+current;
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
        root.dataset.layout==='winamp' ? 0 : caption.getBoundingClientRect().bottom);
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
    // Two decorative spectra. The volume scale is the real Sonos group reading.
    const bands = [6,8,7,10,9,13,12,16,14,12,10,11,9,7,8,6,9,7,12,11,14,12,10,9,
      7,6,8,5,4,7,6,4,3,5,7,10,12,11,9,8,6,5,4,6,5,7,6,4,3,2,4,3,2,3,2,1];
    for (const id of ['ampBands','spectrum']) {
      const strip = element(id);
      const step = id === 'spectrum' ? 3 : 1;
      for (let i=0;i<bands.length;i+=step) {
        const bar = document.createElement('i');
        bar.style.height = bands[i]*100/18+'%';
        strip.appendChild(bar);
      }
    }
    // The accessible date stays in the document when Classic uses pixel lettering.
    new MutationObserver(pixelDate).observe(caption,{childList:true});
    pixelDate();
  }

  function pixelDate() {
    const svg = element('ampDate'), text = element('date').textContent.toUpperCase();
    if (!text) return;
    // Five-bit rows for Danish weekdays, months and digits.
    const letters = {
      A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[15,16,16,16,16,16,15],
      D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
      G:[15,16,16,19,17,17,15], H:[17,17,17,31,17,17,17], I:[14,4,4,4,4,4,14],
      J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
      M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14],
      P:[30,17,17,30,16,16,16], R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30],
      T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4],
      Ø:[15,19,21,21,21,25,30], '.':[0,0,0,0,0,6,6],
      0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
      3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
      6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],
      9:[14,17,17,15,1,1,14]
    };
    let path='', x=0;
    for (const ch of text) {
      const rows = letters[ch] || [];
      rows.forEach((bits,y)=>{
        for(let i=0;i<5;i++) if(bits & (16>>i)) path+='M'+(x+i)+' '+y+'h1v1h-1Z';
      });
      x += ch===' ' || ch==='.' ? 4 : 6;
    }
    svg.setAttribute('viewBox','0 0 '+(x-1)+' 7');
    svg.style.width = (x-1)*2+'px';
    svg.innerHTML = '<path d="'+path+'"/>';
  }

  function tick(time, parts) {
    if (date.day!==parts.day || date.month!==parts.month || date.year!==parts.year) {
      date = parts;
      apply();
    }
    if (minute === time) return;
    minute = time;
    if (choice === 'sund') updateLight();
    const lit = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
    // Square-ended segments in Classic, with a second, chamfered set for Modern.
    const digits = time.replace(':','');
    const faces = [
      ['M0 0H42V8H0Z','M0 0H8V34H0Z'],
      ['M5 0H37L41 4 37 8H5L1 4Z','M0 5L4 1 8 5V29L4 33 0 29Z']
    ];
    element('digits').innerHTML = faces.map(([h,v],face)=>{
      const segments = [[0,0,h],[34,3,v],[34,37,v],[0,66,h],[0,37,v],[0,3,v],[0,33,h]];
      let paths = '<path d="M103 18h9v9h-9zm0 29h9v9h-9z"/>';
      [0,50,123,173].forEach((x,i) => {
        segments.forEach(([a,b,path],j) => {
          const on = lit[digits[i]].includes('abcdefg'[j]);
          if (on || face) paths += '<path transform="translate('+(x+a)+' '+b+')" opacity="'+(on?1:0.07)+'" d="'+path+'"/>';
        });
      });
      return '<g>'+paths+'</g>';
    }).join('');
  }

  return {init,tick};
})();
