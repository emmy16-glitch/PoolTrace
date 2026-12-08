import React, { useMemo } from "react";
import { ArrowUpRight, ChartLineUp, MagnifyingGlass, ShieldWarning, Waves } from "@phosphor-icons/react";
import { buildPoolConcentration } from "./services/marketSignals.js";
import "./guided-presets.css";

const PRESETS = [
  { id: "illusion", number: "01", title: "The $456M illusion", description: "Compare today’s loaded TVL with the dated anomaly case and inspect flagged records.", Icon: ShieldWarning },
  { id: "drain", number: "02", title: "PumpSwap drain", description: "Inspect the largest live PumpSwap removals and their Solscan evidence.", Icon: Waves },
  { id: "whale", number: "03", title: "Whale moves pool to pool", description: "Check for same-sender remove → add patterns; absent sequences stay absent.", Icon: MagnifyingGlass },
  { id: "top-volume", number: "04", title: "Top real pools", description: "Rank the loaded, non-anomalous pools by provider-reported 24H volume.", Icon: ChartLineUp }
];
function snapshotStatus(status, pools) {
  if (status === "ready") return "LIVE · " + pools.length + " loaded";
  if (status === "stale") return "CACHED · " + pools.length + " loaded";
  if (status === "loading") return "LOADING LIVE DATA";
  if (status === "error") return "PROVIDER UNAVAILABLE";
  if (status === "empty") return "NO POOLS RETURNED";
  return "WAITING FOR PROVIDER";
}
export default function GuidedPresets({ pools = [], status = "loading", variant = "workspace", onSelect }) {
  const concentration = useMemo(() => buildPoolConcentration(pools), [pools]);
  return <section className={"guided-presets guided-presets-" + variant} aria-label="Guided investigation presets">
    <div className="guided-presets-heading"><div><span className="guided-presets-kicker">{variant === "landing" ? "TRY IT FIRST" : "START WITH A REAL EXAMPLE"}</span><h2>{variant === "landing" ? "Four clicks. See what PoolTrace catches." : "Try a guided investigation"}</h2></div><span className={"guided-presets-status status-" + status}>{snapshotStatus(status, pools)}</span></div>
    <div className="guided-presets-grid">{PRESETS.map(({ id, number, title, description, Icon }) => <button className="guided-preset-button" type="button" key={id} onClick={() => onSelect?.(id)} aria-label={"Open preset: " + title}><span className="guided-preset-index">{number}</span><span className="guided-preset-icon"><Icon size={20} weight="duotone" aria-hidden="true"/></span><span className="guided-preset-copy"><strong>{title}</strong><small>{description}</small></span><ArrowUpRight className="guided-preset-arrow" size={17} aria-hidden="true"/></button>)}</div>
    <p className="guided-presets-note">Every preset uses live provider records or a clearly dated historical case study. Missing data stays unavailable; no sample market figures are substituted.</p>
  </section>;
}
