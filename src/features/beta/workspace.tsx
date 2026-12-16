"use client";

import {ConnectionNotice} from "./connection-notice";
import {temporaryReadFailure} from "@/lib/workspace-refresh";
import {FeatureInfo} from "./feature-info";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Activity, BookOpen, CalendarDays, Download, Dumbbell, LogOut, Users } from "lucide-react";
import { clubRole,db, demo, readBeta, selectTeam, type Snapshot } from "@/lib/beta";

import {ClubRequestNotice} from "./club-request-notice";
import {FirstTeamSetup} from "./first-team-setup";
import { ProgramBuilder, type Run } from "./program-builder";
import {WizardGate} from "./player-wizard";
import { AthleteTraining } from "./athlete-training";
import { About } from "./about";
import { Conversation } from "./athlete-team";

import { Challenges } from "./challenges";
import {PlayerDesk} from "./player-desk";
import { CoachAgenda } from "./coach-agenda";
import {ChartNoAxesColumn,Medal,ContactRound,Volleyball,Trophy,House,Ellipsis,UserRound} from "lucide-react";
import { Kamper } from "./kamper";
import {CoachNotices} from "./team-notices";
import {ClubCrest} from "./club-crest";
import {BadgePanel} from "./badge-panel";
import {developmentVisible} from "@/lib/development/flags";
import {CourtRoom} from "./court-room";
import {courtEnabled} from "@/lib/court/client";
import {Development} from "./development";
import {ChartNoAxesColumnIncreasing} from "lucide-react";
import {LiveAnalysis} from "./live-analysis";
import {ScanLine,ClipboardList as ClipboardIcon} from "lucide-react";
import {AdminAthleteView} from "./admin-athlete-view";
import {CoachMenu,coachPageTitle} from "./coach-menu";
import {PlayerHub} from "./player-hub";
import {DirectoryPanel} from "./directory-panel";
import { TeamTools } from "./team-tools";
import {CoachRatings} from "./coach-ratings";
import { WeeklyPlanner } from "./weekly-planner";
import { QuickCoach,type QuickProgram } from "./quick-coach";

function message(error: unknown) {
  return error && typeof error==="object" && "message" in error ? String(error.message) : "Could not save. Please retry.";
}
function signedOut() { return db?.auth.signOut().then(({error})=>{if(error) throw error;}); }
export function Workspace({ athlete = false, view="dashboard" }: { athlete?: boolean;view?:"roster"|"dashboard"|"team"|"match"|"challenges"|"directory"|"badges"|"players"|"live"|"development"|"court" }) {
  const [preview,setPreview]=useState(false),[restore,remember]=useState<"club"|"coach">("coach");
  const [more,setMore]=useState(false),[hash,setHash]=useState("");
  useEffect(()=>{const follow=()=>{setHash(location.hash);setMore(false);};follow();window.addEventListener("hashchange",follow);return()=>window.removeEventListener("hashchange",follow);},[]);
  const [persona,setPersona]=useState(athlete?"liv":"coach");
  const [data,setData]=useState<Snapshot|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [readFailed,setReadFailed]=useState(false),[refreshing,setRefreshing]=useState(false),[offline,setOffline]=useState(false);
  const sequence=useRef(0);
  const reload=useCallback(async()=>{
    const request=++sequence.current;setRefreshing(true);
    if(demo&&persona==="coach"&&!sessionStorage.getItem("nhf-persona")&&!location.hash){location.replace("/login");return;}
    try {
      const next=await readBeta(persona);
      if(request!==sequence.current)return;
      if((!next&&!demo)||(next&&!next.me.squad)){location.replace(next?"/join":view==="development"?"/login?next=development":view==="court"?"/login?next="+(new URLSearchParams(location.search).get("vis")==="bank"?"bank":"court"):location.hash==="#ratings"?"/login?next=ratings":"/login");return;}
      if(request===sequence.current){setData(next);setReadFailed(false);setError("");}
    } catch(e){if(request===sequence.current){if(temporaryReadFailure(e)){setReadFailed(true);}else{setData(null);setReadFailed(false);if(message(e).startsWith("Finish joining")){location.replace("/join");return;}setError(message(e));}}}
    finally {if(request===sequence.current){setReady(true);setRefreshing(false);}}
  },[persona,view]);
  useEffect(()=>{
    void reload();
    let pending:ReturnType<typeof setTimeout>|undefined;
    const update=()=>{if(document.hidden)return;clearTimeout(pending);pending=setTimeout(()=>void reload(),150);};
    const connection=()=>{setOffline(!navigator.onLine);if(navigator.onLine)update();};
    setOffline(!navigator.onLine);
    window.addEventListener("focus",update);
    window.addEventListener("storage",update);
    window.addEventListener("pageshow",update);
    window.addEventListener("online",connection);
    window.addEventListener("offline",connection);
    document.addEventListener("visibilitychange",update);
    const timer=setInterval(update,30000);
    const listener=db?.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){sequence.current++;clearTimeout(pending);setData(null);setReadFailed(false);setRefreshing(false);setReady(true);} });
    return ()=>{sequence.current++;clearTimeout(pending);clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener("storage",update);window.removeEventListener("pageshow",update);window.removeEventListener("online",connection);window.removeEventListener("offline",connection);document.removeEventListener("visibilitychange",update);listener?.data.subscription.unsubscribe();};
  },[reload]);
  async function run(action:()=>Promise<void>){
    setBusy(true);setError("");
    try {await action();await reload();return true;} catch(e){setError(message(e));return false;} finally{setBusy(false);}
  }
  async function login(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=new FormData(e.currentTarget);
    await run(async()=>{if(!db) throw Error("Check the deployment configuration.");const {error}=await db.auth.signInWithPassword({email:String(form.get("email")).trim(),password:String(form.get("password"))});if(error)throw error;});
  }
  const notice=<><ConnectionNotice offline={offline} failed={readFailed} busy={refreshing} retry={()=>void reload()}/>{error&&<p className="error" role="alert">{error}</p>}</>;
  if(!data) return <main className="login grid"><Brand/><h1>{ready?(readFailed?"Kunne ikke åpne appen":"Team sign-in"):"Opening workspace..."}</h1>{notice}{ready && !readFailed && !demo && <form className="grid" onSubmit={login}><label>Email<input required name="email" type="email" autoComplete="username"/></label><label>Password<input required name="password" type="password" autoComplete="current-password"/></label><button disabled={busy} className="btn primary">Sign in</button></form>}{error && <button className="btn" onClick={()=>void run(async()=>{await signedOut();})}>Return to sign-in</button>}</main>;
  const coach=data.me.role==="coach";
  const teamName=data.teams.find(t=>t.id===data.me.squad)?.name;
  const account=<div className="account"><strong>{data.me.name}</strong>{data.club?.eligible&&<label>Arbeidsrolle<select aria-label="Arbeidsrolle" disabled={busy} value={preview&&data.club.active?"athlete":data.club.active?"club":"coach"} onChange={e=>{const value=e.target.value;const mode=value==="athlete"?"club":value==="club"?"club":"coach";if(value==="athlete")remember(data.club?.active?"club":"coach");setPreview(value==="athlete");setMore(false);void run(async()=>{await clubRole(mode);sessionStorage.removeItem("nhf-team:"+data.me.id);setData(null);setReady(false);});}}><option value="coach">Trener</option><option value="club">Klubbadmin</option><option value="athlete">Utøvervisning</option></select></label>}{coach?<label>Aktivt lag<select id="active-team" disabled={busy} value={data.me.squad} onChange={e=>{selectTeam(data.me.id,e.target.value);setData(null);setReady(false);void reload();}}>{data.teams.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label>:<span>{teamName}</span>}
    <a className="btn" href="/installer"><Download size={16}/>Installer appen</a>{demo&&<span className="badge orange">Local demo</span>}<button className="btn" onClick={async()=>{if(db){const {error}=await db.auth.signOut();if(error){setError(error.message);return;}}sessionStorage.removeItem("nhf-persona");location.assign("/login");}}><LogOut size={16}/>{demo?"Switch account":"Sign out"}</button></div>;
  if(!coach&&view==="court")return <main className="dev-mobile">{notice}<CourtRoom key={data.me.squad} data={data}/><nav className="dev-mobile-nav"><a href="/athlete"><House/>Hjem</a><a href="/okter" aria-current="page"><Dumbbell/>Økter</a><a href="/utvikling"><ChartNoAxesColumnIncreasing/>Min utvikling</a></nav></main>;
  if(!coach&&view==="development")return <main className="dev-mobile">{notice}<Development data={data}/><nav className="dev-mobile-nav" aria-label="Utøvermeny"><a href="/athlete"><House/> Hjem</a><a href="/utvikling" aria-current="page"><ChartNoAxesColumnIncreasing/> Min utvikling</a><a href="/merker"><Medal/> Merker</a></nav></main>;
  if(!coach) return <main className="mobile-shell athlete-screen"><div className="mobile-main grid"><Brand/>{account}{notice}<WizardGate key={data.me.id+data.me.squad} data={data} reload={reload}><AthleteTraining key={data.me.id} initialTab={view==="badges"?"Merker":view==="challenges"?"Utfordringer":"Today"} data={data} busy={busy} run={run}/></WizardGate></div></main>;
  const pageTitle=coachPageTitle(view,hash,location.search);
  const navigation=<CoachMenu view={view} hash={hash}/>;
  return <div className={"app-shell beta"+(view==="development"||view==="court"?" dev-shell":"")}><aside className="sidebar"><Brand/><nav className="nav-section" aria-label="Hovedmeny">{navigation}</nav><div className="sidebar-footer muted">Performance operations</div></aside>
    <main className={"main grid coach-main "+(view==="match"?"match-main":"")} id="overview"><div className="phone-brand"><Brand/><button aria-label="Kontomeny" aria-expanded={more} onClick={()=>setMore(!more)}><UserRound/></button></div><header className="page-head"><div><span className="eyeline">Trenerrom / {pageTitle}</span><h1>{pageTitle}</h1></div>{account}</header>{more&&<section className="phone-more"><nav aria-label="Flere trenerverktøy">{navigation}</nav>{account}</section>}
    <nav className="phone-tabs" aria-label="Trenervalg"><a className={view==="dashboard"&&(!hash||hash==="#overview")?"current":""} href="/#overview"><House/>Oversikt</a><a className={view==="dashboard"&&hash==="#weekly"?"current":""} href="/#weekly"><CalendarDays/>Kalender</a><a className={view==="match"?"current":""} href="/match"><Volleyball aria-hidden="true"/>Kamper</a><button aria-expanded={more} onClick={()=>setMore(!more)}><Ellipsis/>Mer</button></nav>{notice}
    {data.club?.eligible&&db&&!preview&&<div className="grid">
      <ClubRequestNotice key={"club-notice:"+data.me.id} active={data.club.active}/>
      <div><a className="btn" href="/klubbinnsyn">Se som klubbadmin</a></div>
    </div>}
    {view==="dashboard"&&(!hash||hash==="#overview")&&!preview&&<FirstTeamSetup key={"first-team:"+data.me.id} data={data}/>}
    {preview&&data.club?.active?<AdminAthleteView key={data.me.squad} data={data} exit={()=>{setPreview(false);void run(async()=>{await clubRole(restore);});}}/>:view==="court"?<CourtRoom key={data.me.squad} data={data}/>:view==="development"?<Development key={data.me.squad} data={data}/>:view==="live"?<LiveAnalysis key={data.me.squad} data={data}/>:view==="players"||view==="roster"?<PlayerHub key={data.me.squad} data={data} busy={busy} run={run} legacy={view==="players"}/>:view==="badges"?<BadgePanel key={data.me.squad} data={data}/>:view==="directory"?<DirectoryPanel key={String(data.club?.active)} data={data}/>:view==="challenges"?<Challenges key={data.me.squad} data={data}/>:view==="team"?<TeamTools key={data.me.squad+":"+data.admins.includes(data.me.id)} data={data} busy={busy} run={run}/>:view==="match"?<Kamper key={data.me.squad} data={data}/>:<Coach key={data.me.squad} hash={hash} data={data} busy={busy} run={run}/>}<details><summary>About the platform and account roles</summary><About/></details></main></div>;
}
function Brand(){return <div className="brand"><ClubCrest/><div>Lundehaugen IL<br/><small>Performance Platform</small></div></div>;}
function count(data:Snapshot,id:string){return data.checks.filter(c=>c.assignment===id).length;}
function Coach({data,busy,run,hash}:{data:Snapshot;busy:boolean;run:Run;hash:string}){
  const [quick,setQuick]=useState<{id:string;draft:QuickProgram}>();
  const dirty=useRef(false);
  const flagDraft=useCallback((value:boolean)=>{dirty.current=value;},[]);
  function openDraft(draft:QuickProgram){
    if(dirty.current&&!window.confirm("Replace the current program draft? Saved programs will not change."))return;
    setQuick({id:crypto.randomUUID(),draft});
    location.hash="builder";requestAnimationFrame(()=>document.getElementById("builder")?.scrollIntoView());
  }
  const players=data.roster.filter(p=>p.role==="athlete");
  const [filter,setFilter]=useState("");
  const schedule=data.plans.filter(p=>!filter || p.day===filter).sort((a,b)=>b.day.localeCompare(a.day)||a.title.localeCompare(b.title));
  function report(){
    const escape=(v:string)=>'"'+(/^[=+@\-\t\r]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';
    const csv=[["Date","Workout","Athlete","Exercises done","Exercises assigned"],...schedule.map(p=>[p.day,p.title,players.find(a=>a.id===p.athlete)?.name||"",String(count(data,p.id)),String(p.exercises.length)])].map(row=>row.map(escape).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download="NHF-training.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(!hash||hash==="#overview")return <CoachAgenda data={data}/>;
  if(hash==="#spillerplan")return <><a href="/spillere">Til spilleroversikten</a><PlayerDesk data={data} busy={busy} run={run}/></>;
  if(hash==="#ratings")return <CoachRatings key={data.me.squad} data={data}/>;
  if(hash==="#messages")return <><CoachNotices data={data} run={run} busy={busy}/><Conversation data={data}/></>;
  return <>
    <WeeklyPlanner section={hash==="#builder"?"builder":hash==="#monitor"?"monitor":"calendar"} data={data} busy={busy} run={run} onDraft={openDraft} renderBuilder={show=><>
      <QuickCoach onApply={openDraft}/>
      <ProgramBuilder key={quick?.id} initial={quick?.draft} data={data} busy={busy} run={run} onDirty={flagDraft} onCalendar={show}/>
    </>}/>
    <section className="panel panel-pad grid" id="schedule" style={hash!=="#monitor"?{display:"none"}:undefined}><header className="page-head"><FeatureInfo topic="week"><h2><CalendarDays/> Training schedule</h2></FeatureInfo><button onClick={report} className="btn"><Download size={16}/>CSV</button></header><label>Filter by day<input type="date" value={filter} onChange={e=>setFilter(e.target.value)}/></label>{schedule.map(p=><div className="result" key={p.id}><div><strong>{p.title}</strong><p className="muted">{p.day} · {players.find(a=>a.id===p.athlete)?.name}</p></div><span className="badge blue">{count(data,p.id)} / {p.exercises.length} done</span></div>)}{!schedule.length && <p>No workouts scheduled for this selection.</p>}</section></>;
}
