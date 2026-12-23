const fs=require("fs"),assert=require("assert");const src=fs.readFileSync(require("path").join(__dirname,"..","voiceblacklist.js"),"utf8");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Fake Discord: enforces "must be in voice" and sends events back
function world({noget=false,db=["C","V"],deny=[],fail=0,store={},boot=true,here="G",guilds=[],throws=0}={}){
 const w={toasts:[],log:[],store,u:{},H:{}};
 w.emit=id=>{const s=w.u[id];w.H.voiceStateUpdate?.({guild_id:"G",user_id:id,channel_id:s.ch,mute:s.mute,deaf:s.deaf,member:{user:{username:"n"+id}}})};
 w.join=(id,ch="C")=>{w.u[id]??={mute:false,deaf:false};w.u[id].ch=ch;w.emit(id)};
 const R=(status,b={})=>({ok:status<300,status,json:()=>b,text:()=>JSON.stringify(b)});
 const phoenix={gateway:new Proxy({onSend:(o,h)=>{w.op4=h}},{get:(t,k)=>t[k]??k}),on:(n,h)=>{if(boot)w.H[n]=h;else(w.late??={})[n]=h},settings:{define:s=>(w.spec=s,w.settings=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.default])))},
  storage:{get:k=>store[k]&&JSON.parse(store[k]),set:(k,v)=>{store[k]=JSON.stringify(v)}},here:()=>({userId:"me",guildId:here}),sleep:ms=>wait(ms/10),log:{info(){},warn(){},error:e=>{w.err=e}},stores:{sql:async()=>{if(!db)throw new Error("no db");return db.map(id=>({id}))}},onUnload:f=>w.unload=f,onAccountSwitch:f=>w.sw=f,
  ui:{toast:t=>w.toasts.push(t),choose:async o=>(w.choice=o,w.pick??0),addMenuAction:a=>{(w.menu??={})[a.label]=a;return()=>{delete w.menu[a.label]}}},
  discord:{get:async p=>{if(p==="/users/@me/guilds")return R(200,guilds);if(/^\/guilds\/\w+$/.test(p))return R(200,{name:"Srv"});const id=p.split("/").pop();if(p.includes("voice-states")&&noget)return R(404,{code:10065});if(p.includes("voice-states"))return p.startsWith("/guilds/G/")&&w.u[id]?.ch?R(200,{channel_id:w.u[id].ch,...w.u[id]}):R(404);return R(200,{user:{username:"n"+id}})},
   patch:async(p,b)=>{if(throws-->0)throw new Error("no session");if(!p.startsWith("/guilds/G/"))return R(400,{code:40032});const id=p.split("/").pop(),k=Object.keys(b)[0];w.log.push([id,k,b[k],Date.now()]);await wait(3);
    if(fail-->0)return R(500);if(deny.includes(k))return R(403);if(!w.u[id]?.ch)return R(400,{code:40032});
    if(k==="channel_id")w.u[id].ch=null;else w.u[id][k]=b[k];w.emit(id);return R(200)}}};
 new Function("phoenix","Date",src)(phoenix,class extends Date{static now(){return Date.now()*10}});
 w.add=id=>w.menu["حطه في البلاك ليست الصوتي"].onPress({id});w.del=id=>w.menu["شيله من البلاك ليست الصوتي"].onPress({id});
 w.ops=()=>w.log.map(l=>l[1]+"="+l[2]).join();return w}
const ALL="mute=true,deaf=true,channel_id=null";
(async()=>{let w;
 w=world();w.join("a");w.join("b");w.add("a");await wait(700);assert.equal(w.ops(),ALL);assert(w.log.every(l=>l[0]==="a"));assert.equal(w.u.a.ch,null);assert(w.u.b.ch);console.log("ok mute, deafen, disconnect, others untouched");
 for(let i=1;i<3;i++)assert(w.log[i][3]-w.log[i-1][3]>=95);console.log("ok delay between actions");
 w.join("a");await wait(400);assert.equal(w.ops(),ALL+",channel_id=null");console.log("ok rejoin: only disconnects, already muted");
 w.del("a");await wait(200);w.log=[];w.join("a");await wait(700);assert.equal(w.ops(),"mute=false,deaf=false");assert.equal(w.u.a.ch,"C");assert.equal(w.store.lifting,"{}");console.log("ok removed: mute and deafen lifted on next join");
 w=world();w.join("a");w.u.a.mute=true;w.emit("a");w.settings.kick=false;w.add("a");await wait(400);assert.equal(w.ops(),"deaf=true");w.del("a");await wait(500);assert.equal(w.ops(),"deaf=true,deaf=false");assert(w.u.a.mute);console.log("ok a mute from someone else is not lifted");
 for(const[s,ms]of[[.5,50],[2,200],[.1,50],[9,200]]){w=world();w.settings.delay=s;w.join("a");w.add("a");await wait(ms-20);assert.equal(w.log.length,0);await wait(50);assert.equal(w.log.length,1);w.unload()}console.log("ok delay clamped to 0.5-2, and unload stops it");
 w=world({deny:["mute"]});w.join("a");w.add("a");await wait(800);assert.equal(w.ops(),ALL);assert.equal(w.toasts.length,2);w.join("a");await wait(400);assert.equal(w.toasts.length,2);console.log("ok missing permission: told once, the rest still works");
 w=world();w.join("a");w.add("a");await wait(30);w.del("a");await wait(400);assert.equal(w.log.length,0);console.log("ok removed during the delay");
 w=world();w.join("a");w.add("a");await wait(30);w.u.a.ch=null;w.emit("a");await wait(400);assert.equal(w.log.length,0);console.log("ok they leave during the delay");
 w=world();w.join("a");w.u.a.ch=null;w.add("a");await wait(500);assert.equal(w.log.length,1);console.log("ok gone without an event: one try");
 w=world({boot:false});w.join("a");w.add("a");await wait(700);assert.equal(w.ops().slice(0,20),ALL.slice(0,20));console.log("ok already in voice before the plugin started");
 w=world({fail:9});w.join("a");w.add("a");await wait(3000);assert.equal(w.log.length,3);console.log("ok server errors: 3 tries");
 w=world();w.settings.delay=.5;w.add("a");await wait(30);for(let i=0;i<20;i++){if(!w.u.a?.ch)w.join("a");await wait(100)}assert(w.log.length<=10,w.log.length);console.log("ok at most 10 requests in 30s");
 const st={};w=world({store:st});w.add("a");await wait(50);w.unload();w=world({store:st});w.H.readySupplemental({guilds:[{id:"G",voice_states:[{user_id:"a",channel_id:"C"}]}]});w.u.a={ch:"C",mute:false,deaf:false};await wait(700);assert.equal(w.ops(),ALL);console.log("ok kept after a restart");
 await wait(600);w.log=[];w.H.voiceStateUpdate({guild_id:"G2",user_id:"a",channel_id:"Z"});await wait(300);assert.equal(w.log.length,0);console.log("ok other servers untouched");
 assert(!w.menu["حطه في البلاك ليست الصوتي"].visible({id:"me"}));w.spec.show.onPress();await wait(20);assert.equal(w.choice.options[0],"na (Srv)");assert(!w.menu["شيله من البلاك ليست الصوتي"].visible({id:"a"}));w.spec.language.onChange("en");assert(w.menu["Add to voice blacklist"]);console.log("ok list button, own user hidden, language");
 const L="شيله من البلاك ليست الصوتي",A="حطه في البلاك ليست الصوتي";
 w=world({here:null});w.join("a");w.add("a");await wait(700);assert.equal(w.ops(),ALL);assert.equal(w.toasts[0],"na (Srv) صار في البلاك ليست");console.log("ok no server given: found from their voice");
 w=world({here:null});w.join("me");w.add("a");await wait(100);assert(JSON.parse(w.store.listed)["G:a"]);console.log("ok no server given: found from my voice");
 const gs=[{id:"X",name:"member",permissions:String(2n**60n+1024n)},{id:"G",name:"mod",permissions:String(2n**60n+(1n<<22n))},{id:"O",name:"own",owner:true,permissions:"0"}];
 w=world({here:null,guilds:gs,boot:false});w.join("a");w.add("a");await wait(700);assert.deepEqual(w.choice.options,["mod","own","إغلاق"]);assert.equal(w.ops().slice(0,9),"mute=true");assert(w.menu[L].visible({id:"a"}));assert(!w.menu[A].visible({id:"a"}));w.del("a");assert(!w.menu[L].visible({id:"a"}));console.log("ok no server known: asks, and can be removed");
 for(const pick of [2,-1]){w=world({here:null,guilds:gs});w.pick=pick;w.add("a");await wait(200);assert.equal(w.store.listed,undefined)}console.log("ok closing the question adds nobody");
 w=world({here:null});w.add("a");await wait(50);assert.match(w.toasts[0],/صلاحيات/);console.log("ok no server with permissions");
 for(const boot of[true]){w=world({here:"H",boot});if(!boot)w.H.voiceStateUpdate=undefined;w.join("a");if(!boot){w.H=w.late;w.join("me");w.H={}}w.add("a");await wait(800);assert.equal(w.ops().slice(0,9),"mute=true");assert(JSON.parse(w.store.listed)["G:a"])}console.log("ok another server is open: uses the one they talk in");
 w=world();w.add("a");await wait(400);assert.match(w.toasts[1],/مو في روم/);assert.equal(w.toasts.length,2);w.log=[];w.join("a");await wait(700);assert.equal(w.ops(),ALL);console.log("ok added while out of voice: says so, then acts");
 w=world({throws:2});w.join("a");w.add("a");await wait(1600);assert.equal(w.ops(),ALL);console.log("ok no API session yet: tries again");
 w=world({throws:9});w.join("a");w.add("a");await wait(1600);assert.match(w.toasts.at(-1),/no session/);assert(!("trail" in w.store));console.log("ok failure is shown");
 w=world();w.join("a");w.sw("me2");w.H.voiceStateUpdate({guild_id:"G",user_id:"z",channel_id:"C"});w.add("a");await wait(700);assert.equal(w.ops(),ALL);console.log("ok account switch");
 // the case from the user's log: every mute is undone at once
 w=world();w.join("a");const e=w.emit;w.emit=id=>{e(id);if(w.u[id].mute&&w.u[id].ch){w.u[id].mute=false;setTimeout(()=>w.u[id].ch&&e(id),30)}};w.add("a");await wait(700);assert.equal(w.ops(),ALL);assert.equal(w.u.a.ch,null);console.log("ok someone keeps unmuting them: still deafened and disconnected");
 w.del("a");await wait(300);w.emit=e;w.log=[];w.u.a.mute=true;w.u.a.deaf=false;w.join("a");await wait(400);assert(!w.ops().includes("mute"));console.log("ok a later mute that is not ours stays");
 {const deny=["mute","deaf","channel_id"];w=world({deny});w.join("a");w.add("a");await wait(700);assert.equal(w.log.length,3);assert.equal(w.toasts.length,4);w.emit("a");await wait(300);assert.equal(w.log.length,3);
 deny.length=0;w.join("a","D");await wait(700);assert.equal(w.ops(),ALL+","+ALL);assert.equal(w.toasts.length,4);console.log("ok refused in one channel: tries again in the next, without repeating messages")}
 // the case from the user's screenshots: in voice together from before, look up useless, no server given
 w=world({here:null,boot:false,noget:true,guilds:gs});w.join("a");w.op4({guild_id:"G",channel_id:"C"});w.add("a");await wait(700);assert.equal(w.choice,undefined);assert.equal(w.ops(),ALL);assert.equal(w.toasts.length,1);console.log("ok in voice with me from before: no question, acts");
 {const store={};w=world({here:null,store});w.H.ready({user:{id:"alt"}});w.join("alt");w.unload();w=world({here:null,store,boot:false,noget:true});w.join("a");w.add("a");await wait(700);assert.equal(w.choice,undefined);assert.equal(w.ops(),ALL)}console.log("ok my other account is the one in voice, after a plugin reload");
 w=world({here:"X",boot:false,noget:true,guilds:gs});w.join("a");w.op4({guild_id:"G",channel_id:"C"});w.pick=1;w.add("a");await wait(700);assert.deepEqual(w.choice.options,["member","mod","إغلاق"]);assert.equal(w.ops(),ALL);console.log("ok unsure between two servers: asks about those two only");
 {const store={listed:JSON.stringify({"G:a":{mute:false,deaf:false,name:"na"}})};w=world({store,boot:false});w.join("a");await wait(1500);assert.equal(w.ops(),ALL)}console.log("ok listed and in voice before a restart");
 w=world();w.u.b={ch:"C",mute:false,deaf:false};w.join("a");w.add("b");w.H.voiceStateUpdateBatch([{guild_id:"G",voice_states:[{user_id:"b",channel_id:"C"}]}]);await wait(700);assert.equal(w.ops(),ALL);console.log("ok batches of any shape");
 const O="قائمة المبلكين";w=world();w.add("a");await wait(100);assert.equal(w.menu[O].target,"channel");assert(w.menu[O].visible({id:"V"}));assert(!w.menu[O].visible({id:"text"}));w.join("b","New");assert(w.menu[O].visible({id:"New"}));w.menu[O].onPress({id:"V"});await wait(20);assert.deepEqual(w.choice.options,["na (Srv)","إغلاق"]);assert(!JSON.parse(w.store.listed)["G:a"]);
 w=world();w.menu[O].onPress({id:"V"});await wait(20);assert.equal(w.toasts[0],"البلاك ليست فاضي");w.spec.language.onChange("en");assert(w.menu["Voice blacklist"]&&!w.menu[O]);
 w=world({db:null});await wait(20);assert(w.menu[O].visible({id:"V"}));console.log("ok the list opens from a voice channel's menu, not a text one");
 assert.equal(w.err,undefined);
})().catch(e=>{console.error("FAIL",e);process.exit(1)});
