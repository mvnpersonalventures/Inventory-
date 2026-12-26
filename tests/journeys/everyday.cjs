const { chromium, devices } = require('playwright'); const fs=require('fs');
const S=process.env.S; let n=0,bad=0; const ok=(c,m)=>{n++; if(!c)bad++; console.log((c?'ok   ':'FAIL ')+m)};
const day=(o)=>new Date(Date.now()+o*864e5).toISOString().slice(0,10);
(async()=>{
 const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}); const errs=[];
 const phone=async()=>{const c=await b.newContext({...devices['Pixel 7'],timezoneId:'America/Chicago',permissions:['notifications']});const p=await c.newPage();p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errs.push('pageerror '+e.message)); p.on('console',m=>m.type()==='error'&&errs.push(m.text().slice(0,300))); p.on('dialog',d=>{console.log('   dialog:',d.message());d.accept()}); return {c,p}};
 const {c,p}=await phone(); const shot=(x,full=true)=>p.screenshot({path:`${S}/shots/${x}.png`,fullPage:full});
 const signIn=async(p,e,next='/')=>{await p.goto('http://localhost:3000'+next);await p.fill('#email',e);await p.click('text=Email me a code');await p.fill('#code','123456');await p.click('button:has-text("Sign in")')};
 const api=(p,m,u,d)=>p.evaluate(async([m,u,d])=>{const r=await fetch(u,{method:m,headers:{'content-type':'application/json'},body:d&&JSON.stringify(d)});return {s:r.status,j:await r.json().catch(()=>null)}},[m,u,d]);
 await p.goto('http://localhost:3000/'); await shot('01-signin'); await signIn(p,'a@test.dev');
 await p.waitForURL('**/onboarding'); ok(true,'new user goes to onboarding'); await p.fill('#name','Maple Street'); await p.click('text=Continue');
 await p.waitForURL('**/house'); await p.waitForSelector('text=Build your house'); await p.click('text=Answer a few questions'); await p.waitForURL('**by=questions'); await p.fill('#year','1998'); await shot('02-wizard');
 await p.click('text=Build my house'); await p.waitForURL('http://localhost:3000/'); await p.waitForSelector('[data-room]');
 ok(await p.locator('[data-room]').count()>=11,'house model shows all rooms: '+await p.locator('[data-room]').count());
 // appliances via UI
 await p.goto('http://localhost:3000/assets/new'); await p.selectOption('#kind','water_heater'); await p.selectOption('#area_id',{label:'Utility Closet'}); await p.fill('#installed_on','2014-05-01'); await shot('03-asset-new'); await p.click('button:has-text("Add appliance")');
 await p.waitForURL(/assets\/[0-9a-f-]{36}/); await p.waitForSelector('text=to fail in the next year'); await shot('04-asset');
 ok(await p.locator('text=Flush tank sediment').count()===1,'upkeep created with the appliance');
 const html=await p.goto('http://localhost:3000/assets/new').then(()=>p.locator('#area_id option').evaluateAll(o=>o.map(x=>[x.textContent,x.value]))); const room=Object.fromEntries(html);
 for(const a of [{kind:'refrigerator',name:'French door fridge',area_id:room['Kitchen'],installed_on:'2019-03-01'},{kind:'dishwasher',name:'Dishwasher',area_id:room['Kitchen'],installed_on:'2017-06-01',condition:'fair'},{kind:'furnace',name:'Furnace',area_id:room['Attic'],installed_on:'2008-10-01'},{kind:'roof',name:'Roof',area_id:null,installed_on:'2010-07-01'},{kind:'garage_door',name:'Garage door opener',area_id:room['Garage'],installed_on:'2021-01-01'}]) ok((await api(p,'POST','/api/assets',a)).s===201,'added '+a.name);
 ok((await api(p,'POST','/api/assets',{kind:'spaceship',name:'x',area_id:null})).s===400,'bad appliance type refused');
 // plan
 await p.goto('http://localhost:3000/plan'); await p.click('button:has-text("Add")'); await p.fill('#f-title','Repaint the guest room'); await p.fill('#f-hours','6'); await p.fill('#f-est_cost','120'); await p.selectOption('#f-kind','remodel'); await p.selectOption('#f-area_id',{label:'Bedroom 2'}); await shot('05-plan-edit',false); await p.click('dialog button:has-text("Save")');
 await p.waitForSelector('text=Repaint the guest room >> visible=true'); await p.click('button:has-text("2 hrs")'); await p.waitForTimeout(300); await shot('06-plan');
 ok(await p.locator('text=in total, most urgent first').count()===1,'time filter picks work that fits');
 const before=await p.locator('[aria-label^="Mark done: Replace water filter"]').count(); await p.locator('[aria-label^="Mark done: Replace water filter"]').first().click(); await p.waitForTimeout(1200);
 await p.reload(); await p.click('summary:has-text("Later")'); const wf=await p.locator('details li:has-text("Replace water filter")').innerText(); ok(before>0 && /Jun 2\d, 2027/.test(wf),'water filter done, next due in 6 months: '+wf.replace(/\n/g,' | '));
 // fridge scan
 await p.goto('http://localhost:3000/scan'); await shot('07-scan-pick'); await p.click('text=Upstairs Refrigerator'); await p.waitForURL('**/scan/*'); const fridge=p.url().split('/').pop();
 const jpg=await (async()=>{const q=await c.newPage();await q.setContent('<body style="background:#7ab;font:60px sans-serif">Fairlife 2%<br>Heinz</body>');const x=await q.screenshot({type:'jpeg'});await q.close();return x})();
 const scan=async(mode)=>{await p.goto('http://localhost:3000/scan/'+fridge);await p.locator('input[multiple]').setInputFiles({name:'f.jpg',mimeType:'image/jpeg',buffer:jpg});await p.waitForSelector('text=Find items in 1 photo');await p.click('text=Find items in 1 photo');await p.waitForSelector('text=Found 3');if(mode==='add')await p.click('text=New groceries going in');await shot('08-review');await p.click('button:has-text("Save 2 items")');await p.waitForURL('**/areas/*');await p.waitForSelector('text=2% Milk')};
 const qty=()=>p.locator('li:has-text("2% Milk") output .font-semibold').innerText();
 await scan('count'); ok(await qty()==='1','scan adds milk'); await scan('count'); ok(await qty()==='1','recounting does not double stock'); await scan('add'); ok(await qty()==='2','restocking adds to stock'); await shot('09-fridge');
 await p.click('li:has-text("2% Milk") [aria-label="One less"]'); await p.waitForTimeout(700); await p.reload(); ok(await qty()==='1','quantity button persists');
 await p.goto('http://localhost:3000/inventory'); await shot('10-inventory'); await p.fill('[type=search]','fairlife mil'); await p.keyboard.press('Enter'); await p.waitForSelector('text=Results for'); ok(await p.locator('text=2% Milk').count()===1,'search finds by brand and name');
 await p.goto('http://localhost:3000/inventory?q=' + encodeURIComponent('x),id.neq.0,(')); ok(await p.locator('text=Nothing matches').count()===1,'search input cannot alter the query');
 // home + ask
 await p.goto('http://localhost:3000/'); await p.waitForTimeout(500); await shot('11-home'); await p.emulateMedia({colorScheme:'dark'}); await p.waitForTimeout(200); await shot('21-dark',false); await p.emulateMedia({colorScheme:'light'}); await p.click('button:has-text("Main floor")'); await p.waitForTimeout(200); await shot('12-main-floor',false); await p.click('[aria-label="Turn the house"]'); await p.waitForTimeout(200); await shot('13-turned',false);
 await p.click('[data-room][aria-label^="Kitchen"]',{force:true}); await p.click('a:has-text("Open room")'); await p.waitForURL('**/areas/*'); await p.waitForSelector('h1:has-text("Kitchen")'); await shot('14-kitchen'); ok(true,'tapping a room opens it');
 await p.goto('http://localhost:3000/'); await p.fill('[name=q]',"I'm planning a BBQ, what do I need to buy?"); await p.keyboard.press('Enter'); await p.waitForURL('**/ask'); await p.waitForSelector('text=Add 3',{timeout:15000}); await p.waitForSelector('text=quick clean'); await p.waitForTimeout(300); await shot('15-ask');
 ok(await p.locator('[aria-label=Stop]').count()===0,'stop button goes away when done'); await p.click('text=Add 3'); await p.waitForSelector('text=Added. Open list'); await p.click('button:has-text("Add 1")'); await p.waitForTimeout(800);
 await p.goto('http://localhost:3000/shopping-list'); ok(await p.locator('text=Burger buns').count()===1,'assistant list saved to shopping list'); await p.click('[aria-label="Got Charcoal"]'); await p.waitForTimeout(600); await shot('16-shopping');
 await p.goto('http://localhost:3000/ask'); await p.waitForTimeout(600); ok(await p.locator('text=quick clean').count()===1,'chat survives navigation');
 await p.goto('http://localhost:3000/assets'); await shot('17-assets');
 // editor
 await p.goto('http://localhost:3000/house'); await p.waitForSelector('polygon[aria-label^="Garage"]'); const g=p.locator('polygon[aria-label^="Garage"]'); await g.scrollIntoViewIfNeeded(); const bx=await g.boundingBox();
 await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2); await p.mouse.down(); await p.mouse.move(bx.x+bx.width/2+18,bx.y+bx.height/2,{steps:4}); await p.mouse.up(); await p.waitForTimeout(700); await shot('18-editor'); const moved=await g.boundingBox(); await p.reload(); await p.waitForSelector('polygon[aria-label^="Garage"]'); const kept=await g.boundingBox();
 console.log('   drag',bx.x,moved.x,kept.x); const mid=b=>b.x+b.width/2; ok(mid(moved)>mid(bx)+3 && Math.abs(mid(kept)-mid(moved))<1,'dragged room stays where it was dropped');
 await p.mouse.move(kept.x+kept.width/2,kept.y+kept.height/2); await p.mouse.down(); await p.mouse.move(kept.x-60,kept.y+kept.height/2,{steps:4}); await p.mouse.up(); await p.waitForTimeout(300); ok(await p.locator("text=Rooms can't overlap").count()===1,'overlapping drop refused');
 // settings/offline
 await p.goto('http://localhost:3000/settings'); await p.waitForTimeout(600); await shot('19-settings');
 await p.waitForTimeout(2500); await c.setOffline(true); await p.goto('http://localhost:3000/shopping-list'); ok(await p.locator('text=Burger buns').count()===1,'shopping list opens offline'); ok(await p.locator('text=Offline. Showing').count()===1,'offline banner'); await p.goto('http://localhost:3000/'); await p.waitForSelector('canvas'); await p.waitForTimeout(1500); ok(await p.locator('[data-room]').count()>=11&&await p.locator('svg a').count()===0,'house opens offline, in 3D'); await c.setOffline(false);
 // second person
 const {p:q}=await phone(); await signIn(q,'b@test.dev'); await q.waitForURL('**/onboarding');
 await p.goto('http://localhost:3000/settings/household'); await p.fill('[type=email]','b@test.dev'); await p.click('button:has-text("Invite")'); const link=(await p.locator('p.break-all').innerText()).trim(); await shot('20-family');
 for(const u of ['/areas/'+fridge]){const r=await q.goto('http://localhost:3000'+u); ok(r.status()===404||q.url().includes('onboarding'),'stranger cannot open '+u.slice(0,7))}
 ok((await api(q,'POST','/api/items',{area_id:fridge,name:'x'})).s===403,'stranger cannot write');
 const {p:r}=await phone(); await r.goto(link); ok(r.url().includes('token'),'invite survives sign-in redirect'); await r.fill('#email','b@test.dev'); await r.click('text=Email me a code'); await r.fill('#code','123456'); await r.click('button:has-text("Sign in")'); await r.click('button:has-text("Join Maple Street")'); await r.waitForURL('http://localhost:3000/'); await r.waitForSelector('[data-room]'); ok(await r.locator('h1:has-text("Maple Street")').count()===1,'invited person joins the home');
 await r.goto('http://localhost:3000/settings/household'); ok(await r.locator('text=Invite someone').count()===0,'members cannot invite');
 // sign out clears
 await p.goto('http://localhost:3000/settings'); await p.click('text=Sign out'); await p.waitForURL('**/sign-in'); await p.waitForTimeout(1200); ok(await p.evaluate(async()=>{for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())if(!/_next|icons|sign-in/.test(r.url))return false;return true}),'sign-out clears saved pages');
 ok((await fetch('http://localhost:3000/api/cron/reminders')).status===401,'cron needs its secret');
 require('child_process').execSync(`psql -h /var/run/postgresql -p 5544 -U postgres -d app -c "insert into push_subscriptions (endpoint,user_id,household_id,p256dh,auth) select 'https://127.0.0.1:9/x','00000000-0000-4000-8000-00000000000a',id,'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM','tBHItJI5svbpez7KI4CCXg' from households limit 1; update maintenance_tasks set next_due_on=current_date where title='Clean gutters'"`); const cr=await fetch('http://localhost:3000/api/cron/reminders',{headers:{authorization:'Bearer cron-secret'}}); ok(cr.status===200,'cron runs: '+await cr.text());
 console.log('browser errors:',[...new Set(errs)]); console.log(`${n-bad}/${n}`); await b.close();
})().catch(e=>{console.error('CRASH',e.message.slice(0,900));process.exit(1)});
