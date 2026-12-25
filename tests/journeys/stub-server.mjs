// Supabase stand-in: auth + REST proxy to PostgREST + storage, and a scripted Claude API.
import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs'; import cp from 'node:child_process';
export const SECRET='test-secret-test-secret-test-secret-1234';
const b64=(o)=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
export const jwt=(p)=>{const h=b64({alg:'HS256',typ:'JWT'})+'.'+b64({exp:Math.floor(Date.now()/1000)+86400,...p});return h+'.'+crypto.createHmac('sha256',SECRET).update(h).digest('base64url')};
const U={a:{id:'00000000-0000-4000-8000-00000000000a',email:'a@test.dev'},b:{id:'00000000-0000-4000-8000-00000000000b',email:'b@test.dev'},c:{id:'00000000-0000-4000-8000-00000000000c',email:'c@test.dev'},d:{id:'00000000-0000-4000-8000-00000000000d',email:'d@test.dev'},e:{id:'00000000-0000-4000-8000-00000000000e',email:'e@test.dev'},f:{id:'00000000-0000-4000-8000-00000000000f',email:'f@test.dev'}};
const user=(u)=>({...u,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01'});
export const session=(k)=>({access_token:jwt({sub:U[k].id,role:'authenticated',email:U[k].email}),token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:'r'+k,user:user(U[k])});
const files=new Map(); const body=(q)=>new Promise(r=>{const c=[];q.on('data',d=>c.push(d));q.on('end',()=>r(Buffer.concat(c)))});
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
http.createServer(async(q,s)=>{const u=new URL(q.url,'http://x');const J=(o,c=200)=>{s.writeHead(c,{'content-type':'application/json',...cors});s.end(JSON.stringify(o))};
 if(q.method==='OPTIONS'){s.writeHead(204,cors);return s.end()}
 const b=await body(q);
 if(u.pathname==='/auth/v1/otp')return J({});
 if(u.pathname==='/auth/v1/verify'){const e=JSON.parse(b);if(e.token!=='123456')return J({error_code:'otp_expired',msg:'bad'},403);return J(session(e.email[0]))}
 if(u.pathname==='/auth/v1/logout'){s.writeHead(204,cors);return s.end()}
 if(u.pathname==='/auth/v1/user'){try{const p=JSON.parse(Buffer.from(q.headers.authorization.split('.')[1],'base64url'));const f=Object.values(U).find(x=>x.id===p.sub);return f?J(user(f)):J({},401)}catch{return J({},401)}}
 if(u.pathname.startsWith('/auth/v1/admin/users/')&&q.method==='DELETE'){const id=u.pathname.split('/').pop();cp.execSync(`psql -h /var/run/postgresql -p 5544 -U postgres -d app -c "delete from auth.users where id='${id}'"`);return J({})}
 if(u.pathname.startsWith('/auth/v1/admin/users/')){const f=Object.values(U).find(x=>u.pathname.endsWith(x.id));return J(user(f))}
 if(u.pathname==='/storage/v1/bucket')return J([{id:'home-photos',name:'home-photos',public:false},{id:'scan-photos',name:'scan-photos',public:false}]);
 if(u.pathname==='/_files')return J([...files.keys()]);
 if(u.pathname.startsWith('/storage/v1/object/list/')){const bk=u.pathname.split('/').pop();const {prefix}=JSON.parse(b);const base=bk+'/'+prefix+'/';const seen=new Map();for(const k of files.keys())if(k.startsWith(base)){const [h,...t]=k.slice(base.length).split('/');seen.set(h,t.length?null:'id')}return J([...seen].map(([name,id])=>({name,id})))}
 if(u.pathname.startsWith('/storage/v1/object/')&&q.method==='DELETE'){const bk=u.pathname.split('/').pop();for(const k of JSON.parse(b).prefixes)files.delete(bk+'/'+k);return J([])}
 if(u.pathname.startsWith('/storage/v1/object/')){const k=u.pathname.replace('/storage/v1/object/','').replace(/^authenticated\//,'');if(q.method==='POST'){let d=b;const i=b.indexOf(Buffer.from([0xff,0xd8,0xff]));if(i>0)d=b.subarray(i);files.set(k,d);return J({Key:k,Id:'1'})}const f=files.get(k);if(!f)return J({},404);s.writeHead(200,{'content-type':'image/jpeg',...cors});return s.end(f)}
 if(u.pathname.startsWith('/rest/v1/')){const h={...q.headers};delete h.host;const p=http.request({port:5545,method:q.method,path:q.url.replace('/rest/v1',''),headers:h},r=>{s.writeHead(r.statusCode,{...r.headers,...cors});r.pipe(s)});return p.end(b)}
 if(u.pathname==='/v1/messages'){const r=JSON.parse(b);fs.appendFileSync(process.env.LOG,JSON.stringify({headers:{beta:q.headers['anthropic-beta']},body:{...r,messages:r.messages.map(m=>typeof m.content==='string'?m:{...m,content:m.content.map(c=>c.type==='image'?{type:'image'}:c)})}})+'\n');
  const usage={input_tokens:900,output_tokens:200,cache_read_input_tokens:1000,cache_creation_input_tokens:0};
  if(r.stream&&!r.tools){const imgs=r.messages[0].content.filter(c=>c.type==='image').length;const ask=r.messages[0].content.at(-1).text;const sys=r.system;await new Promise(z=>setTimeout(z,400));
   const B=(x1,y1,x2,y2)=>({x1,y1,x2,y2});const RM=(name,type,plan,level,box,w=null,d=null)=>({name,type,plan,level,box,width_ft:w,depth_ft:d});
   const P=(name,existing,type,level,photos,w,d,f,wl,m,c=[])=>({name,existing,type,level,photos,width_ft:w,depth_ft:d,floor_color:f,wall_color:wl,floor_material:m,connects_to:c});
   const out=sys.startsWith('You trace')?{rooms:[RM('Living Room','living',1,0,B(105,105,595,455)),RM('Kitchen','kitchen',1,0,B(605,105,1045,455)),RM('Bedroom','bedroom',1,0,B(105,465,455,795)),RM('Bath','bathroom',1,0,B(465,465,655,795)),RM('Laundry','utility',1,0,B(665,465,855,795)),RM('Garage','garage',1,0,B(865,465,1295,895))]}
   :sys.startsWith('You read')?{kind:'refrigerator',brand:'Whirlpool',model:'WRF535SWHZ',serial:'K81234567',made_year:2018,made_month:3,date_from:'serial'}
   :ask.startsWith('Every photo')?{rooms:[P('Garage','Garage','garage',0,[1],20,20,'#8d8d8a','#d9d6cf','concrete')],appliances:[{kind:'water_heater',name:'Water heater',brand:null,photo:1,box:B(860,200,1040,720)}],unusable:[]}
   :{rooms:[P('Living Room',ask.includes('- Living Room')?'Living Room':null,'living',0,[1],18,14,'#b98a5a','#dfe6e0','hardwood',['Kitchen']),P('Kitchen',ask.includes('- Kitchen')?'Kitchen':null,'kitchen',0,[2,3],16,13,'#c9b79c','#e9dcc3','tile',['Living Room']),P('Bedroom',ask.includes('- Bedroom')?'Bedroom':null,'bedroom',0,[4],13,12,'#8a6b52','#a9bccb','carpet',['Living Room']),P('Bath',ask.includes('- Bath')?'Bath':null,'bathroom',0,[5],8,7,'#dfe3e6','#bfd8d2','tile',['Bedroom'])],
     appliances:[{kind:'refrigerator',name:'French door fridge',brand:null,photo:2,box:B(100,180,340,760)},{kind:'range',name:'Gas range',brand:'GE',photo:2,box:B(560,440,800,760)},{kind:'dishwasher',name:'Dishwasher',brand:null,photo:3,box:B(520,470,740,760)}],unusable:imgs>5?[6]:[]};
   const txt=JSON.stringify(out);s.writeHead(200,{'content-type':'text/event-stream'});const ev=(o)=>s.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
   ev({type:'message_start',message:{id:'msg_h',type:'message',role:'assistant',model:r.model,content:[],stop_reason:null,stop_sequence:null,usage:{...usage,output_tokens:1}}});ev({type:'content_block_start',index:0,content_block:{type:'text',text:''}});ev({type:'content_block_delta',index:0,delta:{type:'text_delta',text:txt}});ev({type:'content_block_stop',index:0});ev({type:'message_delta',delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:900}});ev({type:'message_stop'});return s.end()}
  if(!r.stream){return J({id:'msg_s',type:'message',role:'assistant',model:r.model,stop_reason:'end_turn',stop_sequence:null,usage,content:[{type:'text',text:JSON.stringify({items:[{name:'2% Milk',brand:'Fairlife',quantity:1,unit:'bottle',expiration_date:'2026-12-28',category_guess:'dairy',confidence:.95,evidence:'Read label'},{name:'Ketchup',brand:'Heinz',quantity:1,unit:'bottle',expiration_date:null,category_guess:'condiment',confidence:.9,evidence:'Read label'},{name:'Unknown jar',brand:null,quantity:1,unit:'jar',expiration_date:null,category_guess:'other',confidence:.2,evidence:'Blurry'}]})}]})}
  const turn=r.messages.filter(m=>m.role==='assistant'&&Array.isArray(m.content)).length;
  const blocks=turn===0?[{t:'tool',name:'search_inventory',input:{query:null,room:null}},{t:'tool',name:'get_home',input:{}},{t:'tool',name:'get_work',input:{minutes_available:120}}]
   :turn===1?[{t:'tool',name:'suggest_actions',input:{shopping:[{name:'Burger buns',quantity:2,unit:'pack'},{name:'Ground beef, 80/20',quantity:4,unit:'lb'},{name:'Charcoal',quantity:1,unit:'bag'}],projects:[{title:'Clean the grill grates',kind:'todo',room:'Garage',est_minutes:30,est_cost:0}]}}]
   :[{t:'text',text:"You need three things for a BBQ for 10. You already have ketchup and milk, so skip those.\n\n- **Burger buns:** none recorded\n- **Ground beef:** 4 lb covers 10 people with seconds\n- **Charcoal:** none in the garage\n\nI assumed 10 guests and burgers. Give the grill a quick clean the day before."}];
  s.writeHead(200,{'content-type':'text/event-stream'});const ev=(o)=>s.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
  ev({type:'message_start',message:{id:'msg_'+turn,type:'message',role:'assistant',model:r.model,content:[],stop_reason:null,stop_sequence:null,usage:{...usage,output_tokens:1}}});
  for(const [i,k] of blocks.entries()){ev({type:'content_block_start',index:i,content_block:k.t==='tool'?{type:'tool_use',id:`toolu_${turn}_${i}`,name:k.name,input:{}}:{type:'text',text:''}});
   const str=k.t==='tool'?JSON.stringify(k.input):k.text;for(let j=0;j<str.length;j+=40){ev({type:'content_block_delta',index:i,delta:k.t==='tool'?{type:'input_json_delta',partial_json:str.slice(j,j+40)}:{type:'text_delta',text:str.slice(j,j+40)}});await new Promise(r=>setTimeout(r,8))}
   ev({type:'content_block_stop',index:i})}
  ev({type:'message_delta',delta:{stop_reason:turn<2?'tool_use':'end_turn',stop_sequence:null},usage:{output_tokens:200}});ev({type:'message_stop'});return s.end()}
 J({path:u.pathname},404)}).listen(5546);
