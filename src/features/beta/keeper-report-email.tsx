import {useRef,useState} from "react";
import {db} from "@/lib/beta";
import {MatchEventDialog} from "./match-event-dialog";
import type {KeeperReport} from "@/lib/keeper-report-mail";

export async function requestKeeperReport(game:string,email?:string):Promise<{report:KeeperReport;recipient:string|null}>{
 const token=(await db?.auth.getSession())?.data.session?.access_token;
 if(!token)throw Error("Logg inn som trener for å åpne rapporten.");
 const response=await fetch("/api/keeper-report?"+new URLSearchParams({game}),email===undefined?{
  headers:{Authorization:"Bearer "+token},cache:"no-store",
 }:{
  method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({game,email,confirmed:true}),
 });
 const outcome=await response.json();
 if(!response.ok)throw Error(outcome.error||"Kunne ikke åpne rapporten.");
 return outcome;
}

export function KeeperReportEmail({game,recipient,request=requestKeeperReport}:{game:string;recipient?:string|null;request?:typeof requestKeeperReport}){
 const [open,setOpen]=useState(false),[address,setAddress]=useState<string|null>(),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[sent,setSent]=useState(false);
 const sending=useRef(false);
 async function review(){
  setOpen(true);setError("");setAddress(recipient);
  if(recipient!==undefined)return;
  try{setAddress((await request(game)).recipient);}
  catch(cause){setError(cause instanceof Error?cause.message:"Kunne ikke hente e-postadressen.");}
 }
 async function confirm(){
  if(!address||sending.current)return;
  sending.current=true;setBusy(true);setError("");
  try{await request(game,address);setSent(true);setOpen(false);}
  catch(cause){setError(cause instanceof Error?cause.message:"Kunne ikke sende rapporten.");}
  finally{sending.current=false;setBusy(false);}
 }
 return <div className="day-strip">
  <button className="btn" type="button" onClick={()=>void review()} disabled={sent}>Send meg rapporten på e-post</button>
  {sent&&<p role="status">Rapporten er lagt i sendekø til e-postadressen din.</p>}
  {open&&<MatchEventDialog title="Send keeperrapport på e-post" onCancel={()=>{if(!busy)setOpen(false);}}>
   <div className="grid match-event-dialog-form">
    {address?<p>Send en kort oppsummering og en lenke til <strong>{address}</strong>?</p>:!error&&<p role="status">{address===null?"Kontoen har ingen bekreftet e-postadresse.":"Henter e-postadressen din …"}</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="day-strip match-event-dialog-actions">
     <button className="btn primary" type="button" disabled={!address||busy} onClick={()=>void confirm()}>{busy?"Sender …":"Bekreft sending"}</button>
     <button className="btn" type="button" disabled={busy} onClick={()=>setOpen(false)}>Avbryt</button>
    </div>
   </div>
  </MatchEventDialog>}
 </div>;
}
