import { test, expect, type Page } from '@playwright/test';

async function boot(page: Page) {
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForFunction(() => {
    const e=(window as any).__sh;
    if(e?.ready){e.frozen=true;return true;}return false;
  });
  await expect(page.locator('.main-menu .enter-button')).toBeEnabled();
  await page.locator('.main-menu .enter-button').click();
}

test('desktop walking, camera, seasons, clock, destinations and HUD',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await boot(page);
  const moved=await page.evaluate(()=>{
    const e=(window as any).__sh,p=e.player,before=p.pos.clone();
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
    for(let i=0;i<100;i++)p.update(.016,e.cam,i*.016);
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
    return {distance:before.distanceTo(p.pos),clearance:e.nav.dist(p.pos.x,p.pos.z)};
  });
  expect(moved.distance).toBeGreaterThan(1);
  expect(moved.clearance).toBeGreaterThan(.24);
  const yaw=await page.evaluate(()=>(window as any).__sh.player.yaw);
  await page.mouse.move(200,220);await page.mouse.down({button:'right'});
  await page.mouse.move(260,225);await page.mouse.up({button:'right'});
  expect(await page.evaluate(()=>(window as any).__sh.player.yaw)).not.toBe(yaw);
  await page.keyboard.press('c');
  expect(await page.evaluate(()=>(window as any).__sh.player.third)).toBe(true);
  await page.getByRole('button',{name:'開啟天氣選項'}).click();
  await page.locator('.weather-choice').nth(1).click();
  expect(await page.evaluate(()=>(window as any).__sh.env.season)).toBe('sakura');
  await page.getByRole('button',{name:'開啟時間選項'}).click();
  await page.getByRole('button',{name:'日間',exact:true}).click();
  expect(await page.evaluate(()=>(window as any).__sh.env.hour)).toBe(13);
  await page.getByRole('button',{name:'開啟地點選項'}).click();
  await page.locator('.scene-choice').nth(3).click();
  expect(await page.evaluate(()=>(window as any).__sh.player.pos.x)).toBeLessThan(-20);
  await page.getByRole('button',{name:'隱藏操作工具列'}).click();
  await expect(page.locator('.control-dock')).toHaveCount(0);
  await page.getByRole('button',{name:'顯示操作工具列'}).click();
  await expect(page.locator('.control-dock')).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('.top-bar')).toHaveCount(0);
  await expect(page.locator('.control-dock')).toHaveCount(0);
  await page.getByRole('button',{name:'顯示操作介面 (H)'}).click();
  await page.getByRole('button',{name:'開啟畫質選項'}).click();
  await page.locator('.quality-choices>button').first().click();
  expect(await page.evaluate(()=>(window as any).__sh.quality)).toBe('low');
  await page.locator('.quality-choices>button').nth(1).click();
  expect(await page.evaluate(()=>(window as any).__sh.quality)).toBe('high');
  await page.getByRole('button',{name:'隱藏影像調校選項'}).click();
  await expect(page.getByRole('slider',{name:'曝光補償'})).toHaveCount(0);
  await page.getByRole('button',{name:'顯示影像調校選項'}).click();
  await expect(page.getByRole('slider',{name:'曝光補償'})).toBeVisible();
  const gl=await page.evaluate(()=>{const e=(window as any).__sh;e.tick(.016);return e.r.getContext().getError();});
  expect(gl).toBe(0);expect(errors).toEqual([]);
});

test('mobile split touch input and clean UI restoration',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage();await boot(page);
  const result=await page.evaluate(()=>{
    const e=(window as any).__sh,c=e.canvas,p=e.player,b=p.pos.clone(),yaw=p.yaw;
    c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:10,pointerType:'touch',clientX:80,clientY:600,bubbles:true}));
    c.dispatchEvent(new PointerEvent('pointermove',{pointerId:10,pointerType:'touch',clientX:80,clientY:550,bubbles:true}));
    for(let i=0;i<70;i++)p.update(.016,e.cam,i*.016);
    c.dispatchEvent(new PointerEvent('pointerup',{pointerId:10,pointerType:'touch',clientX:80,clientY:550,bubbles:true}));
    c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:20,pointerType:'touch',clientX:300,clientY:400,bubbles:true}));
    c.dispatchEvent(new PointerEvent('pointermove',{pointerId:20,pointerType:'touch',clientX:350,clientY:410,bubbles:true}));
    c.dispatchEvent(new PointerEvent('pointerup',{pointerId:20,pointerType:'touch',clientX:350,clientY:410,bubbles:true}));
    return {distance:b.distanceTo(p.pos),yaw:Math.abs(p.yaw-yaw),quality:e.quality};
  });
  expect(result.distance).toBeGreaterThan(.5);expect(result.yaw).toBeGreaterThan(.15);expect(result.quality).toBe('low');
  await page.getByRole('button',{name:'開啟天氣選項'}).click();
  const box=await page.locator('.settings-panel').boundingBox();expect(box!.width).toBeLessThan(390);expect(box!.height).toBeLessThan(844*.55);
  await page.getByRole('button',{name:'隱藏城市的四季選項'}).click();
  await expect(page.locator('.settings-panel')).toHaveCount(0);
  await page.getByRole('button',{name:'隱藏全部介面 (H)'}).click();
  await expect(page.getByRole('button',{name:'顯示操作介面 (H)'})).toBeVisible();
  await page.getByRole('button',{name:'顯示操作介面 (H)'}).click();
  await expect(page.locator('.control-dock')).toBeVisible();
  await context.close();
});

test('BVH lighting and interface-free photo export',async({page})=>{
  await boot(page);
  await page.keyboard.press('p');
  await expect(page.locator('main')).toHaveClass(/photo-mode/);
  const result=await page.evaluate(async()=>{
    const e=(window as any).__sh;
    const before=e.time;
    e.tick(.03);
    const paused=e.time===before;
    await e.setRayTracing(true);
    e.tick(.016);
    const gl=e.r.getContext().getError();
    const blob=await e.screenshot();
    return {paused,ray:e.rayState,triangles:e.rt?.triangles,gl,size:blob.size,type:blob.type};
  });
  expect(result.paused).toBe(true);
  expect(result.ray).toBe('on');
  expect(result.triangles).toBeGreaterThan(10000);
  expect(result.gl).toBe(0);
  expect(result.type).toBe('image/png');
  expect(result.size).toBeGreaterThan(50000);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.shutter').click()]);
  expect(download.suggestedFilename()).toMatch(/^SHIBUYA_.*\.png$/);
  await page.getByRole('button',{name:'切換九宮格構圖線'}).click();
  await expect(page.locator('.photo-grid')).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.locator('main')).not.toHaveClass(/photo-mode/);
});

test('desktop ultra: super resolution, dynamic scale, history reset and settings',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('/favicon.ico'))errors.push(m.text());});
  await boot(page);
  await page.getByRole('button',{name:'開啟畫質選項'}).click();
  await page.locator('.quality-choices .wide').click();
  await page.locator('.segmented.upscale button',{hasText:'品質'}).click();
  const state=()=>page.evaluate(()=>{const e=(window as any).__sh,p=e.post;return {q:e.quality,t:p.temporal,s:e.renderScale,w:p.w,ow:p.ow,hist:p.tsr.hist[0].width,gl:e.r.getContext().getError()};});
  let s=await state();
  expect(s.q).toBe('ultra');expect(s.t).toBe(true);expect(s.gl).toBe(0);
  expect(s.w/s.ow).toBeCloseTo(.667,1);expect(s.hist).toBe(s.ow);
  // two frames build history, a teleport must drop it, a change of render scale must not
  const h=await page.evaluate(()=>{const e=(window as any).__sh,t=e.post.tsr;e.tick(.016);const first=t.frame;e.tick(.016);const kept=!t.reset;
    e.setScale(.5);const scaled={reset:t.reset,fresh:t.fresh,w:e.post.w};e.tick(.016);
    let dropped=false;const run=t.resolve.bind(t);t.resolve=(...a:any[])=>{dropped=t.reset;return run(...a);};e.go('s109');e.tick(.016);t.resolve=run;
    const j=e.cam.projectionMatrix.elements;return {advanced:t.frame>first,kept,scaled,dropped,jitterLeft:[j[8],j[9]],ow:e.post.ow,gl:e.r.getContext().getError()};});
  expect(h.advanced).toBe(true);expect(h.kept).toBe(true);expect(h.dropped).toBe(true);
  expect(h.scaled.reset).toBe(false);expect(h.scaled.fresh).toBe(true);expect(h.scaled.w).toBe(Math.round(h.ow*.5));
  expect(h.jitterLeft).toEqual([0,0]);expect(h.gl).toBe(0);
  // too slow for the budget: the scale steps down, never below half
  const low=await page.evaluate(()=>{const e=(window as any).__sh;e.setScale(.667);e.dynamicRes=true;e.ft=.2;for(let i=0;i<400;i++){e.ft=.2;e.balanceLoad();}return e.renderScale;});
  expect(low).toBeCloseTo(.5,2);
  await page.locator('.segmented.upscale button',{hasText:'關閉'}).click();
  s=await state();expect(s.t).toBe(false);expect(s.w).toBe(s.ow);
  await page.evaluate(()=>(window as any).__sh.tick(.016));
  expect((await state()).gl).toBe(0);expect(errors).toEqual([]);
});
