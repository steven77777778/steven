import { test, expect } from '@playwright/test';

test('shops: walking through a sliding door into modelled rooms',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('shibuya.preferences.v3',JSON.stringify({quality:'low',upscale:'off',dyn:false})));
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForFunction(()=>{const e=(window as any).__sh;if(e?.ready){e.frozen=true;return true;}return false;});
  await page.locator('.main-menu .enter-button').click();
  // stand on the pavement in front of five different kinds of shop with a sliding door
  const list=await page.evaluate(()=>{
    const e=(window as any).__sh,S=e.shops,out:any[]=[],seen=new Set();
    for(const s of S.list){const r=S.meta.rooms[s.room];if(!r.door||r.D<4||seen.has(s.type))continue;const u=r.door[0]*s.sx,x=s.x+s.dx*u+s.nx*2,z=s.z+s.dz*u+s.nz*2;
      if(e.player.room(x,z)<0||e.staff.gap(x-s.nx*3.2,z-s.nz*3.2)<1)continue;seen.add(s.type);out.push({i:s.i,type:s.type,u});if(out.length===5)break;}
    return {out,total:S.list.length};
  });
  expect(list.total).toBeGreaterThan(400);expect(list.out.length).toBe(5);
  for(const q of list.out){
    await page.evaluate(q=>{const e=(window as any).__sh,s=e.shops.list.find((k:any)=>k.i===q.i),p=e.player;p.pos.x=s.x+s.dx*q.u+s.nx*2;p.pos.z=s.z+s.dz*q.u+s.nz*2;p.yaw=Math.atan2(s.nx,s.nz);p.pitch=0;p.third=false;p.vel?.set?.(0,0,0);p.update(.016,e.cam,0);e.cam.updateMatrixWorld();e.shops.update(.016,e.cam,[],true);},q);
    await page.keyboard.down('w');
    const r=await page.evaluate(q=>{const e=(window as any).__sh,S=e.shops,s=S.list.find((k:any)=>k.i===q.i),p=e.player,shut=s.open;let open=0,v=9;
      for(let i=0;i<150&&v>-1.4;i++){p.update(.033,e.cam,i*.033);e.cam.updateMatrixWorld();S.update(.033,e.cam,[{x:p.pos.x,z:p.pos.z}],true);v=S.local(s,p.pos.x,p.pos.z)[1];if(v>-.3)open=Math.max(open,s.open);}
      const R=S.rooms[s.room];return {v,shut,open,inside:S.here===s,tris:S.tris,near:!!R.lod[0]};},q);
    await page.keyboard.up('w');
    expect(r.shut).toBeLessThan(.2);expect(r.open).toBeGreaterThan(.6);expect(r.v).toBeLessThan(-1);expect(r.inside).toBe(true);expect(r.near).toBe(true);expect(r.tris).toBeGreaterThan(50000);
  }
  const gl=await page.evaluate(()=>{const e=(window as any).__sh;e.tick(.016);return e.r.getContext().getError();});
  expect(gl).toBe(0);expect(errors).toEqual([]);
});
