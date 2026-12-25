const assert = require('node:assert/strict');
const pw = require(process.env.PW_MODULE || 'playwright');
const {html} = require('../build.cjs').build();

(async () => {
  const browser = await pw.chromium.launch({executablePath:process.env.PW_EXE});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const first='b1234567890', second='b1234567891';
    const items = {[first]:{v:1}, [second]:{v:1}};
    const photos = {};
    for (const [id,width] of [[first,90],[second,160]]) {
      photos[id] = await page.screenshot({clip:{x:0,y:0,width,height:120},type:'jpeg'});
    }
    await page.route('**/*', route => {
      const {pathname,searchParams} = new URL(route.request().url());
      if (pathname==='/familie') return route.fulfill({contentType:'text/html',body:html});
      if (pathname.endsWith('/puls')) return route.fulfill({body:'ok'});
      if (pathname.endsWith('/fotos')) {
        const id = searchParams.get('id');
        return route.fulfill(id ? {contentType:'image/jpeg',body:photos[id]} : {json:{items}});
      }
      if (pathname.endsWith('/madplan')) return route.fulfill({json:{days:{}}});
      return route.fulfill({status:404,body:''});
    });
    await page.clock.install();
    await page.goto('http://127.0.0.1/familie');
    const expectPhoto = async width => {
      await page.waitForFunction(w => {
        const pic=document.getElementById('largePic');
        return pic.getClientRects().length && pic.complete && pic.naturalWidth===w;
      },width,{timeout:3000});
    };
    const advance = seconds => page.clock.fastForward(seconds*1000);
    const closed = async () => assert(await page.isHidden('#lightbox'));
    await page.click('#scenery');
    await expectPhoto(90);
    await advance(60);
    await expectPhoto(160);
    await advance(60);
    await expectPhoto(90);
    await page.click('#oldPic');
    await expectPhoto(160);
    await advance(60);
    await expectPhoto(90);
    await page.click('#largePic');
    await advance(61);
    await closed();
    await page.locator('#scenery').press('Enter');
    await expectPhoto(160);
    await advance(60);
    await expectPhoto(90);
    await page.keyboard.press('Escape');
    await closed();
    await page.click('#photosBtn');
    if(await page.isHidden('#photoSettings'))await page.click('#photoToggle');
    await page.click('[data-preview="'+first+'"]');
    await advance(60);
    await expectPhoto(90);
    await advance(31);
    await closed();
    await page.click('#closePictures');
    await page.reload();
    await page.waitForSelector('.photo #scenery');
    assert(await page.locator('#frameLabel').evaluate(el=>el.hidden));
    const remote = require('node:fs').readFileSync(require.resolve('../tv/app/assets/remote.js'),'utf8');
    assert(await page.evaluate(remote));
    const key = k => page.evaluate(k=>familieTv.key(k),k);
    const frame = page.locator('#wakeHub');
    assert(await page.locator('#frameLabel').evaluate(el=>!el.hidden));
    assert.equal(await page.inputValue('#frameDelay'),'2');
    await advance(119);
    assert(await frame.isHidden());
    await key('Down');
    assert.equal(await page.evaluate(()=>familieTv.selected.id),'scenery');
    await advance(119);
    assert(await frame.isHidden());
    await advance(1);
    assert(await frame.isVisible());
    assert(await page.isHidden('#tv-cursor'));
    assert.deepEqual(await frame.boundingBox(),{x:0,y:0,width:1280,height:720});
    const slide = await page.getAttribute('#scenery','src');
    await advance(60);
    await page.waitForFunction(src=>document.getElementById('scenery').src!==src,slide,{timeout:3000});
    assert(await frame.isVisible());
    assert.equal(await key('OK'),true);
    assert(await frame.isHidden());
    await closed();
    assert(await page.isVisible('#tv-cursor'));
    await key('OK');
    await page.waitForSelector('#largePic',{timeout:3000});
    await key('Back');
    await closed();
    await advance(120);
    assert(await frame.isVisible());
    assert.equal(await key('Back'),true);
    assert(await frame.isHidden());
    assert.equal(await key('Back'),false);
    await page.click('#photosBtn');
    if(await page.isHidden('#photoSettings'))await page.click('#photoToggle');
    await page.selectOption('#frameDelay','0');
    await key('Back');
    await advance(125);
    assert(await frame.isHidden());
    console.log('PASS TV idle delay, remote activity, wake, Back and device setting');
    assert.deepEqual(errors,[]);
    console.log('PASS photo click, rotation, wraparound, arrows, exit, keyboard and gallery preview');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
