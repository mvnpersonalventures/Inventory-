// A listing sheet: alone, with photos, and added to a home that already exists.
const { chromium, devices } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const S=process.env.S; let n=0,bad=0; const ok=(c,m)=>{n++; if(!c)bad++; console.log((c?'ok   ':'FAIL ')+m)};
const sql=(q)=>cp.execFileSync('psql',['-h','/var/run/postgresql','-p','5544','-U','postgres','-d','app','-Atc',q]).toString().trim(); const U='http://localhost:3000';
(async()=>{
 const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}); const errs=[];
 const phone=async()=>{const c=await b.newContext({...devices['Pixel 7'],timezoneId:'UTC'});const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errs.push('pageerror '+e.message));return p};
 const enter=async(p,e,home)=>{await p.goto(U);await p.fill('#email',e);await p.click('text=Email me a code');await p.fill('#code','123456');await p.click('button:has-text("Sign in")');await p.waitForURL('**/onboarding');await p.fill('#name',home);await p.click('text=Continue');await p.waitForURL('**/house')};
 const draw=await b.newPage({viewport:{width:1200,height:900}}); await draw.setContent('<h1>Made-up listing</h1><p>LivRm 17x24 First. Kitchen 21x17 First. Roof (2017).</p>'); const pdf=await draw.pdf(); const shotOf=async(c)=>{await draw.setContent(`<body style="margin:0;background:${c}">`);return draw.screenshot({type:'jpeg'})};
 const photos=[]; for(const c of ['#c96','#69c','#9c6','#c69','#6c9'])photos.push({name:c.slice(1)+'.jpg',mimeType:'image/jpeg',buffer:await shotOf(c)});
 const p=await phone(); const shot=(x)=>p.screenshot({path:`${S}/shots/${x}.png`,fullPage:true}); const pick=(f)=>p.locator('label:has-text("Add listing sheet") input').setInputFiles(f); const file=(buffer,name='listing.pdf')=>({name,mimeType:'application/pdf',buffer});
 await enter(p,'g@test.dev','Birch Court'); const H=sql("select id from households where name='Birch Court'"); const q=(s)=>sql(s.replaceAll('$H',`'${H}'`));
 // files that won't do
 await pick(file(Buffer.from('hello'))); await p.waitForSelector("text=isn't a PDF"); ok(true,'a file that is not a PDF is refused');
 await pick(file(Buffer.concat([pdf,Buffer.alloc(400000,32)]))); await p.waitForSelector('text=That PDF is very long'); ok(true,'a very long PDF is refused before it costs anything');
 // the listing alone
 await pick(file(pdf)); await p.waitForSelector('text=Listing read'); ok(await p.locator('text=5 rooms, 6 systems and appliances, 4 with a year').count()===1,'says what the listing held'); await shot('l1-added');
 const sent=fs.readFileSync(S+'/claude.log','utf8').split('\n').filter(l=>l.includes('You copy facts')); ok(sent.length===1&&sent[0].includes('application/pdf'),'the PDF itself was read, once');
 ok(q("select count(*) from area_photos where household_id=$H")==='0'&&!(await (await fetch('http://localhost:5546/_files')).json()).some(f=>f.includes(H)),'the file is not stored');
 await p.click('text=Build from my listing'); await p.waitForSelector("text=Here's your house"); await p.waitForSelector('text=where they sit here is a guess'); ok(await p.locator('button.row').count()===5,'a listing alone gives every room, and says the layout is a guess'); await p.waitForTimeout(1200); await shot('l2-alone'); await p.click('button:has-text("Back")');
 // with photos
 await p.locator('input[multiple]').first().setInputFiles(photos); await p.waitForSelector('[aria-label="Remove room photo 5"]'); await p.click('button:has-text("Build my house")'); await p.waitForSelector("text=Here's your house",{timeout:20000}); await p.waitForTimeout(1500);
 ok(await p.locator('text=Sizes come from your listing').count()===1,'listing sizes set the scale'); ok(await p.locator('text=The listing says').count()===1&&await p.locator('button.row:has-text("Bedroom") >> text=The listing says 12′ × 20′').count()===1,'points out the one room that disagrees');
 ok(await p.locator('button.row').count()===4&&await p.locator('[aria-label="Add Rec Room"]').count()===1,'floors nobody photographed are offered, not made up'); ok(await p.locator('button.row:has-text("Gas range (2021)")').count()===1&&await p.locator('[aria-label="Year of Gas range"]').count()===0,'the range in the photo gets its year, not a twin');
 await p.click('[aria-label="Add Primary Bedroom"]'); await p.fill('[aria-label="Year of Steam boiler"]','2009'); await p.locator('label:has-text("Dryer") input').uncheck(); await p.waitForTimeout(600); await shot('l3-both');
 await p.reload(); await p.waitForSelector("text=Here's your house"); ok(await p.inputValue('[aria-label="Year of Steam boiler"]')==='2009'&&await p.locator('button.row:has-text("Primary Bedroom")').count()===1,'choices survive closing the app');
 await p.click('text=Save my house'); await p.waitForURL(U+'/');
 ok(q("select string_agg(kind||' '||coalesce(installed_on::text,'-'),', ' order by kind) from assets where household_id=$H")==='boiler 2009-07-01, dishwasher 2021-07-01, mini_split 2021-07-01, range 2021-07-01, refrigerator -, roof 2017-07-01','equipment saved once each, with ages: '+q("select string_agg(kind||' '||coalesce(installed_on::text,'-'),', ' order by kind) from assets where household_id=$H"));
 ok(q("select notes from assets where kind='range' and household_id=$H").includes('guessed from a renovation')&&q("select a.name from assets s join areas a on a.id=s.area_id where s.kind='mini_split' and s.household_id=$H")==='Kitchen','guessed years say so, and things land in their room');
 ok(q("select year_built from households where id=$H")==='1931'&&q("select count(*) from areas where household_id=$H and floor=1 and name='Primary Bedroom'")==='1'&&q("select count(*) from areas where household_id=$H and floor=-1")==='0','year built and the chosen room saved');
 ok(Number(q("select count(*) from maintenance_tasks where household_id=$H and title like 'Wash the air filters%'"))===1,'upkeep starts');
 await p.goto(U+'/assets'); await p.waitForSelector('text=Roof'); await p.waitForTimeout(400); await shot('l4-forecast');
 // later, on a home that exists
 q("update assets set installed_on=null where kind='roof' and household_id=$H"); q("update assets set installed_on='2015-01-01' where kind='range' and household_id=$H");
 await p.goto(U+'/house/photos'); await pick(photos.slice(0,2)); await p.waitForSelector('text=Listing read'); await p.click('text=See what it adds'); await p.waitForSelector('text=Check the changes'); await p.waitForTimeout(1000); await shot('l5-later'); await p.click('button:text-is("Save")'); await p.waitForURL(U+'/');
 ok(q("select string_agg(kind||' '||coalesce(installed_on::text,'-'),', ' order by kind) from assets where household_id=$H and kind in ('roof','range','dryer')")==='dryer -, range 2015-01-01, roof 2017-07-01','a second listing fills gaps, adds only what is new, and keeps ages people entered');
 // someone else's room
 const r=await phone(); await enter(r,'h@test.dev','Hazel Way'); const room=q("select id from areas where household_id=$H and name='Kitchen'");
 const res=await r.evaluate(async(id)=>(await fetch('/api/house/build',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rooms:[],systems:[{kind:'roof',name:'Mine',brand:null,room:null,area_id:id}]})})).status,room);
 ok(res===201&&sql("select area_id is null from assets where name='Mine'")==='t','cannot put things in a stranger\'s room');
 const anon=await fetch(U+'/api/house/listing',{method:'POST',body:new FormData()}); ok(anon.status===401,'reading needs a sign-in');
 console.log('page errors:',errs); if(errs.length)bad++; console.log(`${n-bad}/${n}`); await b.close(); if(bad)process.exit(1);
})().catch(e=>{console.error('CRASH',e.message.slice(0,900));console.log(`${n-bad}/${n}`);process.exit(1)});
