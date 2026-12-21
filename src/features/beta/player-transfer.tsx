import {useCallback,useEffect,useState} from "react";
import {db} from "@/lib/beta";

type Request = {id:string;player:string;source:string;target:string;status:"pending"|"approved"|"declined"|"withdrawn"};
type Destination = {id:string;name:string};
const statuses={pending:"Til behandling",approved:"Godkjent",declined:"Avslått",withdrawn:"Trukket"};

function invitation(value:string) {
  const trimmed=value.trim();
  if (!trimmed.includes("://")) return trimmed;
  const url=new URL(trimmed);
  const code=url.searchParams.get("athlete_code")||url.searchParams.get("team_code")||url.searchParams.get("link")||url.searchParams.get("invite");
  if (!code) throw Error("Lenken inneholder ingen spillerinvitasjon.");
  return code;
}

export function PlayerTransfer({team}:{team?:string}) {
  const [requests,setRequests]=useState<Request[]>([]);
  const [code,setCode]=useState("");
  const [destination,setDestination]=useState<Destination>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [notice,setNotice]=useState("");
  const [confirming,setConfirming]=useState<string>();
  const load=useCallback(async()=>{
    if (!db) return;
    const result=await db.rpc("beta_player_transfer",{action:team?"inbox":"mine",team}).throwOnError();
    setRequests(result.data);
    setLoaded(true);
  },[team]);
  const message=(failure:unknown)=>failure&&typeof failure==="object"&&"message" in failure?String(failure.message):"Kunne ikke behandle klubbbyttet.";
  useEffect(()=>{void load().catch(failure=>setError(message(failure)));},[load]);
  async function run(task:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);setError("");setNotice("");
    try { await task(); }
    catch(failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  if (!db) return null;
  const client=db;
  const pending=requests.some(request=>request.status==="pending");
  async function decide(request:Request,action:"approve"|"decline"|"withdraw") {
    await run(async()=>{
      await client.rpc("beta_player_transfer",{action,team,request_id:request.id}).throwOnError();
      setConfirming(undefined);
      setNotice(statuses[action==="approve"?"approved":action==="decline"?"declined":"withdrawn"]);
      await load();
    });
  }
  return <section className="panel panel-pad grid">
    <h3>{team?"Klubbbyttesøknader":"Søk om klubbbytte"}</h3>
    {loaded&&!team&&!pending&&<form className="grid" onSubmit={event=>{
      event.preventDefault();
      void run(async()=>{
        const credential=invitation(code);
        if (destination) {
          await client.rpc("beta_player_transfer",{action:"submit",credential,team:destination.id}).throwOnError();
          setDestination(undefined);setCode("");setNotice("Søknaden er sendt til det nye laget.");
          await load();
        } else {
          const result=await client.rpc("beta_player_transfer",{action:"preview",credential}).throwOnError();
          setDestination(result.data);
        }
      });
    }}>
      <label>Klubbkode eller invitasjonslenke<input required maxLength={500} value={code} disabled={busy}
        onChange={event=>{setCode(event.target.value);setDestination(undefined);}}/></label>
      {destination&&<p>Mottakerlag <strong>{destination.name}</strong>. Det nye laget må godkjenne søknaden før du flyttes.</p>}
      <button className="btn primary" disabled={busy||!code.trim()}>{destination?"Send klubbbyttesøknad":"Finn mottakerlag"}</button>
    </form>}
    {loaded&&team&&!requests.length&&<p>Ingen klubbbyttesøknader.</p>}
    {requests.map(request=><div key={request.id} className="grid">
      <strong>{team?request.player:request.target}</strong>
      <span>{request.source} → {request.target} · {statuses[request.status]}</span>
      {request.status==="pending"&&<div className="day-strip">{team?<>
        {confirming===request.id?<div className="grid" role="group" aria-label="Bekreft klubbbytte">
          <p>Flytte {request.player} fra {request.source} til {request.target}?</p>
          <div className="day-strip">
            <button type="button" className="btn primary" disabled={busy} onClick={()=>void decide(request,"approve")}>
              {busy?"Godkjenner …":"Bekreft klubbbytte"}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={()=>setConfirming(undefined)}>Avbryt</button>
          </div>
        </div>:<>
          <button type="button" className="btn primary" disabled={busy||!!confirming} onClick={()=>setConfirming(request.id)}>Godkjenn klubbbytte</button>
          <button type="button" className="btn" disabled={busy||!!confirming} onClick={()=>void decide(request,"decline")}>Avslå</button>
        </>}
      </>:<button className="btn" disabled={busy} onClick={()=>void decide(request,"withdraw")}>Trekk søknaden</button>}</div>}
    </div>)}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
