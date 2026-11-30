import assert from "node:assert/strict";
import {serveKeeperReport} from "../src/lib/keeper-report-mail.ts";

const game="0b37f8c5-a1c5-4489-bccb-8ac07aa47324", owner="coach@example.invalid";
const report={id:game,team:game,home:"Test A",away:"Test B",day:"2026-11-30",events:[{kind:"save",side:"opp"},{kind:"goal",side:"opp"}]};
const deliveries=[];
const deps={origin:"https://app.example.invalid",load:async request=>request.headers.get("Authorization")==="Bearer test"?{report,recipient:owner,userId:"coach"}:null,
 deliver:async input=>{deliveries.push(input);}};
const url="https://app.example.invalid/api/keeper-report?game="+game;
const access={Authorization:"Bearer test"};
const post=(fields,headers=access)=>serveKeeperReport(new Request(url,{method:"POST",headers,body:JSON.stringify({game,...fields})}),deps);
assert.equal((await serveKeeperReport(new Request(url,{headers:access}),deps)).status,200);
assert.equal((await post({email:owner})).status,400);
assert.equal((await post({email:owner,confirmed:false})).status,400);
assert.equal((await post({email:"someone@example.invalid",confirmed:true})).status,409);
assert.equal((await post({email:owner,confirmed:true},{})).status,403);
assert.equal(deliveries.length,0);
assert.equal((await post({email:owner,confirmed:true,to:"someone@example.invalid"})).status,200);
assert.equal(deliveries.length,1);
assert.equal(deliveries[0].to,owner);
assert.match(deliveries[0].text,/Redningsprosent: 50 %/);
assert.ok(deliveries[0].text.includes("/keeperrapport?game="+game));
console.log("PASS: preview, missing confirmation, wrong address and unauthorized access send nothing; confirmed send targets only the authenticated coach.");
