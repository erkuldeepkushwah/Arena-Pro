import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CalendarDays, ChevronRight, Clock3, RefreshCw, Trophy } from "lucide-react";

type Match = Record<string, unknown>;
type MatchBucket = "live" | "upcoming" | "results";

const API_URL = "https://arena-pro-cricket-api.kuldeepjasyatra.workers.dev/api/cricket";

function text(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return "";
}

function teamsOf(match: Match): string[] {
  const value = match.teams ?? match.teamInfo ?? match.teamNames;
  if (Array.isArray(value)) {
    return value.map((team) => typeof team === "string" ? team : text((team as Match)?.name || (team as Match)?.shortname)).filter(Boolean);
  }
  const team1 = text(match.team1 || match.t1);
  const team2 = text(match.team2 || match.t2);
  if (team1 || team2) return [team1, team2].filter(Boolean);
  return text(match.name || match.matchName).split(/\s+vs\s+/i).map((team) => team.trim()).filter(Boolean);
}

function bucketOf(match: Match): MatchBucket {
  const status = text(match.status || match.statusText || match.state).toLowerCase();
  if (match.matchEnded === true || /won by|drawn|match drawn|tied|no result|abandoned|result/.test(status)) return "results";
  if (match.matchStarted === true || /live|in progress|innings|need \d+ runs|opt to (bat|bowl)|stumps|rain|break/.test(status)) return "live";
  const dateValue = match.dateTimeGMT || match.dateTimeGmt || match.startTime || match.date;
  const date = dateValue ? Date.parse(text(dateValue)) : NaN;
  if ((Number.isFinite(date) && date > Date.now()) || /not started|starts at|upcoming|scheduled|fixture/.test(status)) return "upcoming";
  return "results";
}

function scoreOf(match: Match): string {
  const value = match.score || match.scoreLines || match.scores;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.map((line) => {
      if (typeof line === "string") return line;
      const row = line as Match;
      const team = text(row.inning || row.team);
      const runs = row.runs ?? row.r;
      const wickets = row.wickets ?? row.w;
      const overs = row.overs ?? row.o;
      return [team, runs !== undefined ? `${runs}/${wickets ?? 0}` : "", overs ? `(${overs} ov)` : ""].filter(Boolean).join(" ");
    }).filter(Boolean).join(" · ");
  }
  if (value && typeof value === "object") {
    const row = value as Match;
    return [text(row.inning || row.team), row.runs !== undefined ? `${row.runs}/${row.wickets ?? 0}` : "", row.overs ? `(${row.overs} ov)` : ""].filter(Boolean).join(" ");
  }
  return "";
}

function matchKey(match: Match, index: number): string {
  return text(match.id || match.matchId || match.unique_id || match.name) || `match-${index}`;
}

export const CricketMatches: React.FC = () => {
  const [matches, setMatches] = useState<Match[]>([]);
  const [activeBucket, setActiveBucket] = useState<MatchBucket>("live");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(API_URL, { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || "Cricket score service is not ready.");
      const rows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.matches) ? payload.matches : [];
      const indiaMatches = rows.filter((match: Match) => teamsOf(match).some((team) => /\bindia\b/i.test(team)));
      setMatches(indiaMatches);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load cricket matches.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const counts = useMemo(() => ({
    live: matches.filter((match) => bucketOf(match) === "live").length,
    upcoming: matches.filter((match) => bucketOf(match) === "upcoming").length,
    results: matches.filter((match) => bucketOf(match) === "results").length,
  }), [matches]);

  const visibleMatches = matches.filter((match) => bucketOf(match) === activeBucket);
  const tabs: { id: MatchBucket; label: string; icon: React.ElementType }[] = [
    { id: "live", label: "Live", icon: Activity },
    { id: "upcoming", label: "Upcoming", icon: CalendarDays },
    { id: "results", label: "Results", icon: Trophy },
  ];

  return (
    <section className="px-5 mb-7" aria-label="India cricket matches">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#2563eb] font-bold">Cricket Centre</p>
          <h2 className="text-[#1f2937] font-extrabold text-[19px]">India Matches</h2>
        </div>
        <button onClick={() => void refresh()} aria-label="Refresh cricket matches" className="w-10 h-10 bg-white border border-gray-100 rounded-full flex items-center justify-center text-[#2563eb] shadow-sm">
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="bg-white rounded-2xl p-1.5 grid grid-cols-3 gap-1 border border-gray-100 shadow-sm mb-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setActiveBucket(id)} className={`rounded-xl py-2.5 px-1 flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors ${activeBucket === id ? "bg-[#2563eb] text-white shadow-sm" : "text-gray-500 hover:bg-gray-50"}`}>
            <Icon className="w-3.5 h-3.5" />
            {label}
            <span className={`text-[10px] ${activeBucket === id ? "text-white/80" : "text-gray-400"}`}>{counts[id]}</span>
          </button>
        ))}
      </div>

      {loading && matches.length === 0 ? (
        <div className="bg-white rounded-2xl p-5 text-center text-sm text-gray-500 border border-gray-100">Loading India matches…</div>
      ) : error ? (
        <div className="bg-white rounded-2xl p-4 border border-amber-100">
          <p className="text-sm font-semibold text-gray-800">Scores are temporarily unavailable</p>
          <p className="text-xs text-gray-500 mt-1">{error}</p>
        </div>
      ) : visibleMatches.length === 0 ? (
        <div className="bg-white rounded-2xl p-5 text-center border border-gray-100">
          <p className="text-sm font-semibold text-gray-700">{activeBucket === "live" ? "No India match is live right now" : activeBucket === "upcoming" ? "No upcoming India fixture found" : "No recent India results found"}</p>
          <p className="text-xs text-gray-400 mt-1">Match list refreshes automatically every 15 minutes.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleMatches.slice(0, 5).map((match, index) => {
            const teams = teamsOf(match);
            const score = scoreOf(match);
            const matchName = text(match.name || match.matchName) || teams.join(" vs ") || "India match";
            const dateText = text(match.dateTimeGMT || match.dateTimeGmt || match.date);
            const status = text(match.status || match.statusText || match.state);
            const venue = text(match.venue);
            return (
              <article key={matchKey(match, index)} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-[0_3px_14px_rgba(15,23,42,0.035)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${activeBucket === "live" ? "bg-red-500 animate-pulse" : activeBucket === "upcoming" ? "bg-blue-500" : "bg-emerald-500"}`} />
                      <span className="text-[10px] uppercase tracking-wider font-bold text-gray-500">{text(match.matchType || match.format || "Cricket")} · {activeBucket}</span>
                    </div>
                    <h3 className="font-extrabold text-gray-900 text-[14px] leading-snug">{matchName}</h3>
                    {teams.length > 0 && <p className="text-xs text-gray-500 mt-1">{teams.join("  •  ")}</p>}
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 shrink-0 mt-1" />
                </div>
                {score && <div className="mt-3 rounded-xl bg-[#f4f7ff] px-3 py-2 text-[13px] font-bold text-[#1e3a8a]">{score}</div>}
                <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500">
                  {dateText && <span className="inline-flex items-center gap-1"><Clock3 className="w-3 h-3" />{dateText}</span>}
                  {venue && <span>{venue}</span>}
                  {!score && status && <span>{status}</span>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="text-[10px] text-gray-400 text-right mt-2">Scores by CricketData · May be a few minutes behind</p>
    </section>
  );
};
