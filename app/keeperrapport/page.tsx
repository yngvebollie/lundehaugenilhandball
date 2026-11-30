"use client";

import {useEffect,useState} from "react";
import {PublicShell} from "@/features/beta/public-shell";
import {KeeperReportEmail,requestKeeperReport} from "@/features/beta/keeper-report-email";
import {LiveSummary} from "@/features/beta/live-summary";
import {db,teamRoster} from "@/lib/beta";
import {keeperDirectory,keeperProfiles} from "@/lib/live-keepers";
import {reportId,type KeeperReport} from "@/lib/keeper-report-mail";
import "@/features/beta/live-analysis.css";

export default function KeeperReportPage(){
 const [data,setData]=useState<{report:KeeperReport;recipient:string|null}>();
 const [directory,setDirectory]=useState<ReturnType<typeof keeperDirectory>>();
 const [error,setError]=useState("");
 const [login,setLogin]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   const id=new URLSearchParams(location.search).get("game");
   if(!reportId(id))throw Error("Ugyldig rapportlenke.");
   const session=await db?.auth.getSession();
   if(!session?.data.session){if(active)setLogin("/login?role=coach&report_game="+id);return;}
   const result=await requestKeeperReport(id);
   if(!active)return;
   setData(result);
   const team=result.report.team;
   const [members,profiles]=await Promise.all([teamRoster(team).catch(()=>[]),keeperProfiles(team).catch(()=>[])]);
   if(active)setDirectory(keeperDirectory(team,members,profiles));
  }
  void load().catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"Kunne ikke hente rapporten.");});
  return()=>{active=false;};
 },[]);
 return <PublicShell><section className="grid panel panel-pad"><a href="/liveanalyse">Til liveanalyse</a><h1>Keeperrapport</h1>
  {error?<p role="alert">{error}</p>:login?<a className="btn primary" href={login}>Logg inn som trener</a>:data?<>
   <p>{data.report.home} – {data.report.away} · {data.report.day}</p>
   <KeeperReportEmail game={data.report.id} recipient={data.recipient}/>
   <LiveSummary events={data.report.events} identifyKeeper={(directory??keeperDirectory(data.report.team,[],[])).identify}/>
  </>:<p role="status">Henter rapporten …</p>}
 </section></PublicShell>;
}
