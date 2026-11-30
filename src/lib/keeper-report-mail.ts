import type {Session} from "./live-analysis";

export const reportId=(id:unknown):id is string=>typeof id==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
export type KeeperReport={id:string;team:string;home:string;away:string;day:string;events:Session["events"]};
type RequestDependencies={
 load:(request:Request,id:string)=>Promise<{recipient:string|null;userId:string;report:KeeperReport}|null>;
 deliver:(input:{to:string;key:string;subject:string;text:string})=>Promise<void>;
 origin:string;
};
const result=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function serveKeeperReport(request:Request,deps:RequestDependencies){
 const sending=request.method==="POST";
 let id:unknown=new URL(request.url).searchParams.get("game"),email:unknown,confirmation:unknown;
 if(sending){
  try{
   const raw=await request.text();
   if(raw.length>1000)return result({error:"Ugyldig forespørsel."},400);
   ({game:id,email,confirmed:confirmation}=JSON.parse(raw));
  }catch{return result({error:"Ugyldig forespørsel."},400);}
  if(confirmation!==true||typeof email!=="string")return result({error:"Bekreft mottaker før du sender rapporten."},400);
 }
 if(!reportId(id))return result({error:"Ugyldig kamp."},400);
 const loaded=await deps.load(request,id);
 if(!loaded)return result({error:"Logg inn med trenertilgang til den ferdige rapporten."},403);
 if(!sending)return result({report:loaded.report,recipient:loaded.recipient});
 if(!loaded.recipient||loaded.recipient!==email)return result({error:"Adressen samsvarer ikke med den bekreftede e-postadressen på kontoen din."},409);
 const report=loaded.report;
 const against=report.events.filter(event=>event.side==="opp");
 const saved=against.filter(event=>event.kind==="save").length;
 const goals=against.filter(event=>event.kind==="goal").length;
 const percent=saved+goals?Math.round(100*saved/(saved+goals))+" %":"–";
 const link=new URL("/keeperrapport?game="+id,deps.origin).href;
 try{
  await deps.deliver({
   to:loaded.recipient,key:"keeper-report/"+loaded.userId+"/"+id+"/"+new Date().toISOString().slice(0,10),
   subject:"Keeperrapport · "+report.home+" – "+report.away,
   text:[report.home+" – "+report.away+" · "+report.day,"Redninger: "+saved+" · Baklengsmål: "+goals+" · Redningsprosent: "+percent,"Åpne rapporten i appen (innlogging kreves):",link].join("\n\n"),
  });
 }catch{return result({error:"Kunne ikke bekrefte utsendingen. Du kan prøve igjen. Rapporten ligger lagret i appen."},502);}
 return result({sent:true});
}
