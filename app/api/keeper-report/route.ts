import {invitationUser} from "@/lib/invitation-server";
import {serveKeeperReport} from "@/lib/keeper-report-mail";
import {clubOrigin} from "@/lib/club-url";
import type {Session} from "@/lib/live-analysis";

export const runtime="nodejs";

function handle(request:Request){
 return serveKeeperReport(request,{
  origin:clubOrigin,
  async load(req,id){
   const actor=await invitationUser(req);
   if(!actor)return null;
   const {data:log,error}=await actor.db.rpc("beta_live_match",{mid:id,cmd:"read",rev:0,v:{}});
   const session=log as Session|null;
   if(error||session?.status!=="finished")return null;
   const {data:game}=await actor.db.from("beta_matches").select("id,team,home,away,opponent,day").eq("id",id).maybeSingle();
   if(!game)return null;
   return {userId:actor.user.id,recipient:actor.user.email_confirmed_at?actor.user.email??null:null,report:{
    id,team:game.team,home:game.home||"Hjemmelag",away:game.away||game.opponent,day:game.day,events:session.events,
   }};
  },
  async deliver({to,key,subject,text}){
   const apiKey=process.env.RESEND_API_KEY;
   if(!apiKey)throw Error("Report email is unavailable");
   const response=await fetch("https://api.resend.com/emails",{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":key},
    body:JSON.stringify({from:process.env.INVITE_FROM||"noreply@lundehaugenil.no",to:[to],subject,text}),
   });
   if(!response.ok||!(await response.json())?.id)throw Error("Provider did not accept the report");
  },
 });
}
export {handle as GET,handle as POST};
