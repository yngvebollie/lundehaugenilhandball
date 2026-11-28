import {useState,type FormEvent} from "react";
import {clock,keeperOutcomes,kinds,type KeeperOutcome,type KeeperShotPatch,type Logged} from "@/lib/live-analysis";
import {keeperValue,type keeperDirectory} from "@/lib/live-keepers";
import {LiveGoal} from "./live-goal";
import {MatchEventDialog} from "./match-event-dialog";

export const keeperOutcomeLabel=(kind:Logged["kind"])=>kind==="goal"?"Baklengsmål":kinds[kind];

export function KeeperShotEditor({shot,directory,onCancel,onSave,busy,error}:{
 shot:Logged;directory:ReturnType<typeof keeperDirectory>;onCancel:()=>void;
 onSave:(patch:KeeperShotPatch)=>void;busy:boolean;error:string;
}){
 const initial=directory.identify(shot.keeper);
 const [keeper,setKeeper]=useState(initial.id);
 const [kind,setKind]=useState(shot.kind as KeeperOutcome);
 const [x,setX]=useState(shot.x);
 const [y,setY]=useState(shot.y);
 const [invalid,setInvalid]=useState("");
 const onTarget=kind==="save"||kind==="goal";
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy)return;
  if(!keeper){setInvalid("Velg keeper.");return;}
  if(onTarget&&(x===null||y===null)){setInvalid("Trykk i målet for å velge treffpunkt.");return;}
  const selected=directory.entries.get(keeper);
  onSave({kind,keeper:selected?keeperValue(selected):shot.keeper,x:onTarget?x:null,y:onTarget?y:null});
 }
 return <MatchEventDialog title="Rett skudd" onCancel={()=>{if(!busy)onCancel();}}>
  <form className="grid match-event-dialog-form keeper-shot-edit" onSubmit={submit}>
   <p>{shot.period}. omgang · {clock(shot.ms)}</p>
   <div className="live-pair">
    <label>Keeper<select required value={keeper} disabled={busy} onChange={event=>{setKeeper(event.target.value);setInvalid("");}}>
     <option value="">Velg keeper</option>
     {initial.id&&!directory.entries.has(initial.id)&&<option value={initial.id}>{initial.name} (tidligere registrert)</option>}
     {[...directory.entries.values()].map(player=><option key={player.id} value={player.id}>{player.name}</option>)}
    </select></label>
    <label>Utfall<select data-event-focus value={kind} disabled={busy} onChange={event=>{setKind(event.target.value as KeeperOutcome);setInvalid("");}}>
     {keeperOutcomes.map(outcome=><option key={outcome} value={outcome}>{keeperOutcomeLabel(outcome)}</option>)}
    </select></label>
   </div>
   {onTarget&&<><p>Trykk i målet for å endre treffpunktet.</p><LiveGoal shots={[{...shot,kind,x,y}]} disabled={busy} onPick={(nextX,nextY)=>{setX(nextX);setY(nextY);setInvalid("");}}/></>}
   {(invalid||error)&&<p role="alert">{invalid||error}</p>}
   <div className="day-strip match-event-dialog-actions">
    <button type="submit" className="btn primary" disabled={busy}>{busy?"Lagrer …":"Lagre skudd"}</button>
    <button type="button" className="btn" disabled={busy} onClick={onCancel}>Avbryt</button>
   </div>
  </form>
 </MatchEventDialog>;
}
