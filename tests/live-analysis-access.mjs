import assert from "node:assert/strict";
export async function checkLive(pg,login,team,reg,mid){
 const rpc=(cmd,rev=0,v={})=>pg.query("select public.beta_live_match($1,$2,$3,$4) s",[mid,cmd,rev,v]).then(x=>x.rows[0].s);
 const season=()=>pg.query("select public.beta_live_season($1,$2) s",[team,reg]).then(x=>x.rows[0].s);
 assert.equal((await rpc("read")).status,"idle");await assert.rejects(rpc("event"));
 const first=await rpc("start");assert.equal(first.status,"running");await assert.rejects(rpc("start"));
 const event={kind:"save",side:"opp",keeper:"Testkeeper",x:0,y:100,phase:"7 m",origin:"7 m"};
 await assert.rejects(rpc("event",1,{...event,x:101}));await assert.rejects(rpc("event",1,{...event,keeper:""}));
 const log=await rpc("event",1,event);assert.equal(log.events[0].x,0);assert.equal(log.events[0].y,100);
 await pg.exec("begin");
 try {
  const technical={kind:"technical_error",side:"own",phase:"Etablert",origin:"Ukjent",player:"",keeper:""};
  const own=await rpc("event",2,technical);
  assert.equal(own.events.at(-1).player,"");
  const assigned=await rpc("event",3,{...technical,player:"Spiller A"});
  assert.equal(assigned.events.at(-1).player,"Spiller A");
  const opponent=await rpc("event",4,{...technical,side:"opp",player:"Spiller A",keeper:"Testkeeper"});
  assert.deepEqual(opponent.events.slice(1).map(({side,kind,player,keeper,x,y})=>({side,kind,player,keeper,x,y})),[
   {side:"own",kind:"technical_error",player:"",keeper:"",x:null,y:null},
   {side:"own",kind:"technical_error",player:"Spiller A",keeper:"",x:null,y:null},
   {side:"opp",kind:"technical_error",player:"",keeper:"",x:null,y:null},
  ]);
  assert.equal((await rpc("read")).events.length,4);
 } finally {await pg.exec("rollback");}
 const edit=(rev,seq,patch)=>pg.query("select beta_live_keeper_shot_edit($1,$2,$3,$4) s",[mid,rev,seq,patch]).then(x=>x.rows[0].s);
 await pg.exec("begin");
 try {
  const changed=await edit(2,log.events[0].seq,{kind:"goal",keeper:"Ny Testkeeper",x:30,y:40});
  assert.equal(changed.version,3);
  assert.deepEqual(changed.events[0],{...log.events[0],kind:"goal",keeper:"Ny Testkeeper",x:30,y:40});
  assert.equal(changed.started,log.started);
  assert.equal(changed.elapsed,log.elapsed);
  const wide=await edit(3,log.events[0].seq,{kind:"wide",keeper:"Ny Testkeeper",x:30,y:40});
  assert.equal(wide.events[0].x,null);
  await pg.exec("savepoint conflict");
  await assert.rejects(edit(2,log.events[0].seq,{kind:"save",keeper:"Ny Testkeeper",x:30,y:40}));
  await pg.exec("rollback to savepoint conflict");
  await pg.exec("savepoint foreign_shot");
  await assert.rejects(edit(4,999,{kind:"save",keeper:"Ny Testkeeper",x:30,y:40}));
  await pg.exec("rollback to savepoint foreign_shot");
 } finally {await pg.exec("rollback");}
 await assert.rejects(rpc("event",1,event));assert.equal((await rpc("read")).events.length,1);
 const paused=await rpc("pause",2);assert.equal(paused.started,null);await assert.rejects(rpc("event",3,event));
 const again=await rpc("read");assert.equal(again.elapsed,paused.elapsed);
 const second=await rpc("period",3);assert.equal(second.period,2);
 const goal=await rpc("event",4,{...event,side:"own",kind:"goal",player:"Spiller A",assist:"Spiller B"});assert.equal(goal.events[1].assist,"Spiller B");assert.equal(goal.events[1].period,2);
 await rpc("undo",5);assert.equal((await season())[0].events.length,1);
 assert.equal((await rpc("finish",6)).status,"finished");await assert.rejects(rpc("event",7,event));await assert.rejects(rpc("resume",7));
 await assert.rejects(edit(7,log.events[0].seq,{kind:"save",keeper:"Testkeeper",x:30,y:40}));
 assert.equal((await pg.query("select score from beta_matches where id=$1",[mid])).rows[0].score,"12-11");
 await login(4);assert.equal((await rpc("read")).status,"finished");
 await pg.exec("reset role;insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000904','outsider@example.invalid');insert into beta_members(id,name,role,squad) values('00000000-0000-4000-8000-000000000904','Unrelated coach','coach','00000000-0000-4000-8000-000000000020');set role authenticated");
 for(const person of [2,904]){await login(person);await assert.rejects(rpc("read"));await assert.rejects(season());await assert.rejects(rpc("undo",7));await assert.rejects(edit(7,log.events[0].seq,{kind:"save",keeper:"Testkeeper",x:30,y:40}));}
 await login(1);
}
