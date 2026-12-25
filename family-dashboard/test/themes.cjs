const assert = require('node:assert/strict');
const {rooms} = require('../site.example.json');

// Reuse the populated home fixtures. Keep every Sonos request inside this page.
module.exports = async function checkThemes(page) {
  const snapshot = async name => {
    if (process.env.PREVIEW) await page.screenshot({path:'dist/theme-'+name+'.png',fullPage:true});
  };
  const select = async (theme, effective=theme) => {
    await page.click('#photosBtn');
    await page.check('#themePicker [value='+theme+']');
    await page.click('#closePictures');
    assert.equal(await page.getAttribute('html','data-theme'),effective);
  };
  assert.equal(await page.getAttribute('html','data-theme'),'jul');
  assert(await page.isChecked('#themePicker [value=auto]'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('familie.theme')),null);
  assert(await page.isVisible('#harbour'));
  await snapshot('jul-idle');
  await select('gray');
  await snapshot('gray-idle');
  await select('sund');
  const checkLight = async (instant, night) => {
    await page.clock.setFixedTime(new Date(instant));
    await page.evaluate(()=>clock());
    assert.equal(await page.getAttribute('html','data-theme'),'sund');
    assert.equal(await page.getAttribute('html','data-layout'),'gray');
    assert.equal(await page.isVisible('#harbour .sundDay'),!night,instant);
    assert.equal(await page.isVisible('#harbour .sundNight'),night,instant);
    assert.equal(await page.getAttribute('meta[name=theme-color]','content'),night?'#131d2b':'#203a45');
    assert.equal(await page.evaluate(()=>localStorage.getItem('familie.theme')),'sund');
  };
  // Aarhus in winter and summer. The weather fixture always reports daytime.
  await checkLight('2026-12-20T07:48Z',true);
  await checkLight('2026-12-20T07:49Z',false);
  await checkLight('2026-12-20T14:44Z',false);
  await checkLight('2026-12-20T14:45Z',true);
  await page.reload();
  await page.waitForSelector('#tomorrow.missing');
  assert(await page.isVisible('#harbour .sundNight'));
  await snapshot('sund-night');
  // Compare dialogs with the home palette, not their own inherited values.
  // An omitted night selector used to let a whole sheet keep its day colors.
  const surfaces=async groups=>{
    const mismatches=await page.evaluate(groups=>{
      const probe=document.createElement('span');
      document.body.append(probe);
      const failures=[];
      for(const [key,selectors] of Object.entries(groups)){
        probe.style.background='var(--'+key+')';
        const expected=getComputedStyle(probe).backgroundColor;
        for(const selector of selectors){
          const el=document.querySelector(selector);
          if(!el||!el.getClientRects().length||getComputedStyle(el).backgroundColor!==expected)
            failures.push([selector,key,el&&getComputedStyle(el).backgroundColor]);
        }
      }
      probe.remove();
      return failures;
    },groups);
    assert.deepEqual(mismatches,[]);
  };
  await page.click('#plantab');
  await page.click('#openAgenda');
  await page.waitForSelector('#calList h2');
  await surfaces({paper:['#agendaBox'],tab:['#calList h2'],tile:['#closeAgenda','#calFilters button:not(.chosen)'],mark:['#calFilters .chosen']});
  await page.click('#closeAgenda');
  await page.click('#daytab');
  await page.click('#photosBtn');
  assert(await page.isHidden('#dinnerTimes')&&await page.isHidden('#photoSettings'));
  await page.click('#appearanceToggle');
  assert(await page.isHidden('#themePicker'));
  await page.click('#appearanceToggle');
  await page.click('#reminderToggle');
  await page.click('#photoToggle');
  assert(await page.isVisible('#cookHour')&&await page.isVisible('#addPictures'));
  await require('./card-themes.cjs')(page,{'#pictureBox .sectionToggle':'card-button'});
  await surfaces({paper:['#pictureBox'],tile:['#themePicker label:not(:has(:checked))','#userPictures .who'],
    mark:['#themePicker label:has(:checked)','#addPictures'],'card-surface':['#seasonPicker','#cookHour']});
  await checkLight('2026-12-20T14:44Z',false);
  await surfaces({paper:['#pictureBox'],neutral:['#closePictures']});
  await checkLight('2026-12-20T14:45Z',true);
  await surfaces({paper:['#pictureBox'],tile:['#closePictures']});
  await page.click('#closePictures');
  await page.click('#meal');
  await surfaces({paper:['#overlay .sheet'],tile:['#overlay .close','.answer.a0'],'card-surface':['#menu'],
    mark:['#save','.answer.a1'],'danger-bg':['.answer.a2']});
  await page.click('#overlay .close');
  console.log('PASS Sund night calendar, theme picker, sunset in an open dialog and meal editor');
  for (const [width,height] of [[320,640],[390,844],[800,480],[1024,600]]) {
    await page.setViewportSize({width,height});
    const moon = await page.locator('.sundMoon').boundingBox();
    const weather = await page.locator('#weatherBox').boundingBox();
    assert(moon.x+moon.width <= weather.x || moon.y >= weather.y+weather.height,
      'Moon overlaps weather at '+width);
  }
  await checkLight('2026-06-21T02:31Z',true);
  await checkLight('2026-06-21T02:32Z',false);
  await checkLight('2026-06-21T20:10Z',false);
  await checkLight('2026-06-21T20:11Z',true);
  await select('gray');
  assert.equal(await page.getAttribute('html','data-night'),null);
  assert(await page.isHidden('#harbour .sundNight'));
  await page.clock.setFixedTime(new Date('2026-12-20T13:00Z'));
  await page.evaluate(()=>clock());
  // A device with the retired choice must open Grå even when Auto would show Jul.
  assert.equal(await page.locator('#themePicker [value=family]').count(),0);
  await page.evaluate(()=>localStorage.setItem('familie.theme','family'));
  await page.reload();
  await page.waitForSelector('#tomorrow.missing');
  assert.equal(await page.getAttribute('html','data-theme'),'gray');
  assert(await page.isChecked('#themePicker [value=gray]'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('familie.theme')),'gray');
  assert(await page.isVisible('#harbour .december'));
  await select('blue');
  assert(await page.isVisible('#land .december'));
  // Use the built-in illustration as a landscape JPEG, without personal photos.
  const landscape = await page.locator('#land').screenshot({type:'jpeg',style:'.now,#weatherBox,.december { visibility:hidden }'});
  await page.route('**/familie/fotos?id=b1234567891',r=>r.fulfill({contentType:'image/jpeg',body:landscape}));
  await select('winamp');
  assert(await page.isVisible('#ampBands'));
  assert(await page.isVisible('#ampDate path'));
  assert.equal(await page.locator('#pixelScene').count(),0);
  assert(await page.isVisible('#digits'));
  await snapshot('idle');
  await page.evaluate(()=>updateImages({b1234567890:{v:1}}));
  await page.waitForSelector('.photo #scenery');
  assert(await page.isHidden('#ampBands'));
  await page.locator('#scenery').press('Enter');
  await page.waitForSelector('#largePic');
  await page.click('#hidePic');
  await page.evaluate(()=>updateImages({}));

  const plan = Object.fromEntries(rooms.map(room=>[room,{start:'07:00',stop:'08:15',volume:12}]));
  const settings = {plan,mode:'start',station:'auto',zones:rooms.slice(0,2),
    extra:{artists:[],lists:[[['Weekend','a'.repeat(22)]],[],[],[]],favs:['s45455']}};
  const speakers = {missing:[],groups:[
    {key:'pair',state:'playing',title:'La femme d’argent',artist:'Air',pause:true,next:true,stop:true,
     rooms:rooms.slice(0,2).map(name=>({name,volume:30,mute:false}))},
    ...rooms.slice(2).map(name=>({key:name,state:'stopped',rooms:[{name,volume:8,mute:false}]}))
  ]};
  await page.route('**/SmartSettings?*',r=>r.fulfill({json:r.request().url().includes('radio=')?settings:speakers}));
  await page.reload();
  await page.waitForSelector('#tomorrow.missing');
  await page.waitForSelector('#spectrum');
  assert.equal(await page.getAttribute('html','data-theme'),'winamp');
  assert.equal(await page.getAttribute('#quickVolume','style'),'--volume: 30%;');

  const fit = async selector => {
    const overflow = await page.locator(selector).evaluateAll(els=>els.filter(e=>
      e.scrollWidth>e.clientWidth+1 || e.getBoundingClientRect().right>innerWidth+1
    ).map(e=>e.id||e.className||e.tagName));
    assert.deepEqual(overflow,[],selector+' at '+page.viewportSize().width+'px: '+overflow);
  };
  for (const theme of ['winamp','modern','blue','gray','jul','sund']) {
    const waterfront = ['gray','jul','sund'].includes(theme);
    if(theme!=='winamp') {
      await select(theme);
      await page.reload();
      await page.waitForSelector('#tomorrow.missing');
      await page.waitForSelector('#nowPlaying');
      assert.equal(await page.getAttribute('html','data-theme'),theme);
      if(waterfront) {
        assert(await page.isVisible('#harbour'));
        assert.equal(await page.isVisible('#harbour .snowfall'),theme==='jul');
        assert(await page.isHidden('#land'));
        await page.evaluate(()=>updateImages({b1234567890:{v:1}}));
        await page.waitForSelector('.photo #scenery');
        assert(await page.isHidden('#harbour'));
        assert(await page.isVisible('#seasonFrame .festiveLights'));
        await page.evaluate(()=>updateImages({}));
      } else if (theme==='blue') {
        assert.equal(await page.locator('.nav').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 0, 153)');
      }
      assert.equal(await page.isVisible('.blueTitle'),theme==='blue');
      assert.equal(await page.isVisible('#digits'),theme==='modern');
    }
    const amp = theme==='winamp'||theme==='modern';
    if(amp) {
      assert.equal(await page.getAttribute('html','data-layout'),'winamp');
      assert(await page.isVisible('#spectrum'));
      assert(await page.isHidden('#ampBands'));
      assert.equal(await page.isVisible('#ampDate'),theme==='winamp');
      assert.equal(await page.evaluate(()=>localStorage.getItem('familie.theme')),theme);
    }
    const preview = name => snapshot((theme==='winamp'?'':theme+'-')+name);
    assert.equal(await page.locator('.replies svg[aria-hidden=true]').count(),8);
    const active = await page.locator('.replies [aria-pressed=true]').evaluateAll(buttons=>
      buttons.map(button=>[getComputedStyle(button).backgroundColor,getComputedStyle(button).color]));
    assert.equal(active.length,2);
    assert.notDeepEqual(active[0],active[1],theme+' needs distinct home and away selections');
    for (const [width,height] of [[1024,600],[1280,800],[800,480],[1000,480],[741,480],[740,480],[390,844],[375,812],[360,800],[320,640]]) {
      await page.setViewportSize({width,height});
      if(amp) {
        const small = await page.locator('.nav button:visible,#home button:visible').evaluateAll(buttons=>
          buttons.filter(b=>b.offsetWidth<44||b.offsetHeight<44).map(b=>b.id||b.className));
        assert.deepEqual(small,[],theme+' touch targets at '+width);
      }
      await preview('home-'+width);
      if (theme==='jul' && [1024,390,320,800].includes(width)) {
        await page.evaluate(()=>updateImages({b1234567891:{v:1}}));
        await page.waitForSelector('.photo:not(.portrait) #scenery');
        await preview('photo-'+width);
        const frame = await page.locator('#seasonFrame').boundingBox();
        const player = await page.locator('#nowPlaying').boundingBox();
        assert(Math.abs(frame.y+frame.height-player.y)<1);
        assert(await page.evaluate(()=>{
          const box = s=>document.querySelector(s).getBoundingClientRect();
          return box('.photoSnow').top>Math.max(box('#date').bottom,box('#weatherBox').bottom);
        }),'Snowflakes overlap the date or weather at '+width);
        await page.locator('#scenery').click({position:{x:24,y:frame.height-22}});
        await page.waitForSelector('#largePic');
        assert(await page.evaluate(()=>!document.getElementById('lightbox').contains(document.getElementById('seasonFrame'))));
        await page.click('#hidePic');
        await page.evaluate(()=>updateImages({}));
      }
      if (waterfront) {
        assert(await page.isHidden('.brand'));
        assert(await page.evaluate(()=>Math.abs(document.querySelector('.nav').getBoundingClientRect().left-parseFloat(getComputedStyle(document.querySelector('header')).paddingLeft))<1));
      }
      await fit('html,header,.nav,#home,.replies button,.member .who,#meal small,#tomorrow,#nowPlaying,.day');
      const issues = await page.evaluate(()=>{
        const box = s=>document.querySelector(s).getBoundingClientRect();
        const errors = [];
        for (const icon of document.querySelectorAll('#week .missingCook, #week .avatar')) {
          const mark=icon.getBoundingClientRect(), day=icon.parentElement.getBoundingClientRect();
          const number=icon.previousElementSibling.getBoundingClientRect();
          if (!mark.width || mark.right>day.right+1 || mark.bottom>day.bottom+1 ||
              (mark.left<number.right-1 && mark.top<number.bottom-1)) errors.push('cook icon');
        }
        if (innerWidth>740 && document.documentElement.scrollHeight>innerHeight+1) errors.push('height');
        for (const [a,b] of [['#date','#nowPlaying'],['#weatherBox','#nowPlaying'],['#meal','#tomorrow'],['.member:last-child','#week'],['.upcoming','.replies']]) {
          if (box(a).bottom>box(b).top+1) errors.push(a+' overlaps '+b);
        }
        if(box('#digits').right>box('#weatherBox').left) errors.push('clock');
        return errors;
      });
      assert.deepEqual(issues,[],theme+' '+width+'px: '+issues);
      if (![1024,390,320].includes(width)) continue;
      for (const [button,box,close] of [
        ['photosBtn','pictureBox','closePictures'],['weather','detailBox','wxClose'],
        ['openAgenda','agendaBox','closeAgenda'],['meal','overlay .sheet','overlay .close'],
        ['playingInfo','sound','sClose'],['radioOpen','sound','sRadio']
      ]) {
        await page.click('#'+button);
        if (box==='sound') await page.waitForSelector('#sGrid .live');
        await fit('#'+box);
        await preview(button+'-'+width);
        if (button==='playingInfo') {
          // A large increase must wait for confirmation and restore the old level.
          const slider = page.locator('.live input[type=range]').first();
          await slider.fill('65');
          await page.waitForSelector('#sConfirm');
          assert.equal(await slider.inputValue(),'30');
          assert.equal(await slider.evaluate(el=>el.style.getPropertyValue('--volume')),'30%');
          await page.click('#sNo');
        }
        await page.click('#'+close);
      }
      await page.waitForSelector('#radioSave:enabled');
      await fit('#radioSheet');
      await preview('radio-'+width);
      await page.click('#radioClose');
      await page.click('#sClose');
      await page.click('#plantab');
      await fit('#plan,.row');
      await preview('plan-'+width);
      await page.click('#daytab');
    }
  }
  await page.setViewportSize({width:1024,height:600});
  const season = async value => {
    await page.click('#photosBtn');
    await page.selectOption('#seasonPicker',value);
    await page.click('#closePictures');
    assert.equal(await page.inputValue('#seasonPicker'),value);
  };
  await select('gray');
  await season('newyear');
  const gallery = '**/familie/fotos';
  await page.route(gallery,r=>r.fulfill({json:{items:{b1234567891:{v:1}}}}));
  await page.reload();
  await page.waitForSelector('#nowPlaying');
  assert.equal(await page.inputValue('#seasonPicker'),'newyear');
  assert.equal(await page.getAttribute('html','data-theme'),'gray');
  await page.waitForSelector('.photo #scenery');
  // Sample the motion deterministically on either side of the photo.
  const motion = async (group,ms) => page.locator('#seasonFrame '+group).evaluate((el,time)=>{
    const frame = el.ownerSVGElement.getBoundingClientRect();
    return el.getAnimations({subtree:true}).map(a=>{
      a.currentTime = time;
      const target = a.effect.target, b = target.getBoundingClientRect();
      return {name:a.animationName, x:b.x+b.width/2-frame.x, y:b.y+b.height/2-frame.y,
        width:b.width, opacity:Number(getComputedStyle(target).opacity)};
    });
  },ms);
  const still = async group => {
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.deepEqual(await motion(group,0),[]);
    assert(await page.isVisible('#seasonFrame '+group+' > use'));
    await page.emulateMedia({reducedMotion:'no-preference'});
  };
  await still('.fireworks');
  const launch = await motion('.fireworks',400);
  const burst = await motion('.fireworks',1400);
  const sparks = await motion('.fireworks',2100);
  const quiet = await motion('.fireworks',5000);
  const other = await motion('.fireworks',12400);
  const wide = await page.locator('#seasonFrame').evaluate(el=>el.clientWidth);
  const peak = burst.find(p=>p.name==='bloom' && p.opacity>.5);
  assert(peak.x>wide-90 && peak.width>40);
  assert(launch.some(p=>p.name==='launch' && p.opacity>.5 && p.y>peak.y && Math.abs(p.x-peak.x)<10));
  assert(sparks.some(p=>p.name==='embers' && p.opacity>0 && p.y>peak.y));
  assert(quiet.every(p=>p.opacity===0));
  assert(other.some(p=>p.name==='bloom' && p.opacity>.5 && p.x<90));
  for (const [value,selector] of Object.entries({
    newyear:'.fireworks', winter:'.photoSnow', easter:'.easter', summer:'.summer', christmas:'.festiveLights'
  })) {
    await season(value);
    assert(await page.isVisible('.photo #scenery'));
    assert.equal(await page.getAttribute('html','data-season'),value);
    assert.equal(await page.getAttribute('html','data-theme'),'gray');
    await page.waitForSelector('#seasonFrame '+selector);
    if (value==='winter' || value==='christmas') {
      await page.setViewportSize({width:1024,height:600});
      await still('.photoSnow');
      const crystals=await page.locator('.flurry > g').evaluateAll(groups=>groups.map(g=>{
        const shape=document.querySelector(g.firstElementChild.getAttribute('href'));
        const path=shape.firstElementChild.getAttribute('d');
        const before=shape.innerHTML;
        g.dispatchEvent(new Event('animationiteration'));
        return {path,arms:shape.childElementCount,changed:before!==shape.innerHTML};
      }));
      assert.equal(new Set(crystals.map(c=>c.path)).size,6);
      assert(crystals.every(c=>c.arms===6 && c.changed));
      const start = await motion('.photoSnow',0), later = await motion('.photoSnow',3000);
      assert.equal(start.length,6);
      assert(later[0].y>start[0].y+10 && later[0].y<start[0].y+50);
      assert(later.every(p=>p.name==='drift' && (p.x<90 || p.x>wide-90)));
      await page.click('#scenery');
      await page.waitForSelector('#largePic');
      assert(await page.locator('.photoSnow').evaluate(el=>el.getAnimations({subtree:true}).every(a=>a.playState==='paused')));
      await page.click('#hidePic');
    }
    for (const [width,height] of [[1024,600],[390,844],[320,640]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>Math.abs(document.querySelector('#seasonFrame').getBoundingClientRect().bottom-
        document.querySelector('#nowPlaying').getBoundingClientRect().top)<1);
      await snapshot('season-'+value+'-'+width);
    }
  }
  await page.setViewportSize({width:1024,height:600});
  await season('newyear');
  for (const theme of ['winamp','modern','blue','sund','jul']) {
    await select(theme);
    assert.equal(await page.inputValue('#seasonPicker'),'newyear');
    assert(await page.isVisible('#seasonFrame .fireworks'));
    await snapshot('newyear-'+theme);
  }
  await season('none');
  assert(await page.isHidden('#seasonFrame'));
  assert(await page.isHidden('#harbour .december'));
  await select('jul');
  assert(await page.isHidden('.julHearts'));
  assert(await page.isHidden('#seasonFrame'));
  await season('auto');
  assert.equal(await page.evaluate(()=>localStorage.getItem('familie.season')),null);
  await page.unroute(gallery);
  await page.evaluate(()=>updateImages({}));
  await page.clock.setFixedTime(new Date('2026-12-31T23:00:00Z'));
  await page.evaluate(()=>clock());
  assert.equal(await page.getAttribute('html','data-theme'),'jul');
  assert(await page.isHidden('#harbour .december'));
  assert(await page.isVisible('#seasonFrame .fireworks'));
  await snapshot('newyear-harbour');
  await select('auto','gray');
  assert.equal(await page.evaluate(()=>localStorage.getItem('familie.theme')),null);
  for (const [instant,theme,decoration] of [
    ['2027-01-01T23:00:00Z','gray','winter'], ['2027-02-28T23:00:00Z','gray','none'],
    ['2027-03-20T23:00:00Z','gray','easter'], ['2027-03-29T21:59:59Z','gray','easter'],
    ['2027-03-29T22:00:00Z','gray','none'], ['2027-05-31T22:00:00Z','gray','summer'],
    ['2027-08-31T22:00:00Z','gray','none'],
    ['2027-11-30T22:59:59Z','gray','none'], ['2027-11-30T23:00:00Z','jul','christmas'],
    ['2027-12-30T23:00:00Z','jul','newyear'], ['2027-12-31T23:00:00Z','gray','newyear'],
    ['2028-04-16T12:00:00Z','gray','easter']
  ]) {
    await page.clock.setFixedTime(new Date(instant));
    await page.evaluate(()=>clock());
    assert.equal(await page.getAttribute('html','data-theme'),theme,instant);
    assert.equal(await page.getAttribute('html','data-season'),decoration,instant);
    assert(await page.isChecked('#themePicker [value=auto]'));
  }
  assert(await page.isHidden('#harbour .december'));
  await select('blue');
  assert(await page.isHidden('#digits'));
  assert(await page.isHidden('#land .december'));
  await page.clock.setFixedTime(new Date('2026-12-20T13:00:00Z'));
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('Storage unavailable')}});
  await page.click('#photosBtn');
  await page.check('#themePicker [value=winamp]');
  assert(await page.isVisible('#themeStatus'));
  assert.equal(await page.getAttribute('html','data-theme'),'winamp');
  await page.reload();
  await page.waitForSelector('#tomorrow.missing');
  assert.equal(await page.getAttribute('html','data-theme'),'blue');
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage disabled')}}));
  await page.reload();
  await page.waitForSelector('#tomorrow.missing');
  assert.equal(await page.getAttribute('html','data-theme'),'jul');
  assert(await page.isChecked('#themePicker [value=auto]'));
  console.log('PASS skin selection, reload, seasonal boundary, responsive panels and player');
};
