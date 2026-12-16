"use client";

import {useEffect, useState} from "react";
import {db} from "@/lib/beta";

type Team = {id: string; name: string};
type TeamView = {
  name: string;
  members: {id: string; name: string; role: "coach" | "athlete"}[];
  matches: {id: string; day: string; opponent: string; home: string | null; away: string | null; competition: string | null; score: string | null; completed: boolean}[];
};

export default function ClubReadView() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [selected, setSelected] = useState("");
  const [team, setTeam] = useState<TeamView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!db) { setError("Klubbinnsyn krever innlogging."); return; }
    let current = true;
    void db.rpc("beta_club_team_view", {target: null}).then(({data, error}) => {
      if (!current) return;
      if (error) setError(error.message);
      else setTeams(data);
    });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!selected || !db) return;
    let current = true;
    void db.rpc("beta_club_team_view", {target: selected}).then(({data, error}) => {
      if (!current) return;
      if (error) setError(error.message);
      else setTeam(data);
    });
    return () => { current = false; };
  }, [selected]);

  return <main className="main grid" style={{maxWidth: 960, margin: "0 auto"}}>
    <header className="day-strip">
      <h1>Se som klubbadmin</h1>
      <a className="btn" href="/">Tilbake til oversikten</a>
    </header>
    <p>Skrivebeskyttet lagvisning. Lagoppslag logges internt.</p>
    {teams && <label>Velg lag<select value={selected} onChange={event => {
      setTeam(null);
      setError("");
      setSelected(event.target.value);
    }}>
      <option value="">Velg et lag</option>
      {teams.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
    </select></label>}
    {error && <p role="alert">{error}</p>}
    {!error && (!teams || selected && !team) && <p role="status">{teams ? "Henter laget …" : "Henter lag …"}</p>}
    {team && <>
      <h2>{team.name}</h2>
      <section className="grid" aria-labelledby="club-read-members">
        <h3 id="club-read-members">Trenere og spillere</h3>
        {team.members.length ? <ul>{team.members.map(member => <li key={member.id}>{member.name} · {member.role === "coach" ? "Trener" : "Spiller"}</li>)}</ul> : <p>Ingen registrerte lagmedlemmer.</p>}
      </section>
      <section className="grid" aria-labelledby="club-read-matches">
        <h3 id="club-read-matches">Kamper i aktiv sesong</h3>
        {team.matches.length ? <ul>{team.matches.map(match => <li key={match.id}>
          <time dateTime={match.day}>{new Date(match.day + "T12:00:00").toLocaleDateString("nb-NO")}</time>
          {" · "}{match.home && match.away ? match.home + " – " + match.away : match.opponent}
          {" · "}{match.completed ? match.score || "Spilt" : "Kommende"}{match.competition && " · " + match.competition}
        </li>)}</ul> : <p>Ingen registrerte kamper.</p>}
      </section>
    </>}
  </main>;
}
