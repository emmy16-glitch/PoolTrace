import React,{useMemo,useState} from "react";
import { formatUsd } from "./services/geckoTerminal.js";
import { buildHistoryAlerts,estimateLpScenario } from "./services/liquidityHistory.js";
import "./liquidity-stress.css";
import "./liquidity-history.css";

export default function LiquidityHistoryPanel({history=[],storageAvailable=true,onClearHistory,section}){
  const [pool,setPool]=useState("");
  const [threshold,setThreshold]=useState("20");
  const [hours,setHours]=useState("24");
  const [deposit,setDeposit]=useState("1000");
  const [change,setChange]=useState("50");
  const [fees,setFees]=useState("0");
  const [confirmClear,setConfirmClear]=useState(false);
  const options=useMemo(()=>[...new Map(history.map(r=>[r.address,r])).values()].sort((a,b)=>b.at-a.at),[history]);
  const selected=options.find(r=>r.address===pool)||options[0];
  const points=history.filter(r=>r.address===selected?.address).slice(-100);
  const alerts=useMemo(()=>buildHistoryAlerts(history,{threshold:Number(threshold),windowHours:Number(hours)}),[history,threshold,hours]);
  const result=deposit.trim()&&change.trim()&&fees.trim()?estimateLpScenario({depositUsd:Number(deposit),priceChangePct:Number(change),feeUsd:Number(fees)}):null;
  const date=at=>new Date(at).toLocaleString();
  const latest=points[points.length-1],first=points[0];
  const percent=first?.tvl>0&&points.length>1?100*(latest.tvl-first.tvl)/first.tvl:null;
  const max=Math.max(...points.map(r=>r.tvl),1);
  return <>
    <article className="dashboard-panel stress-panel" hidden={section==="planner"}>
      <div className="panel-heading"><div><h2>Liquidity history &amp; alerts</h2><p>Observe actual provider snapshots and threshold crossings over time.</p></div></div>
      <p className="stress-note">Browser-local history from fresh, timestamped top-pool responses while the workspace is open. Up to 40 pools per response, five-minute minimum sampling interval, up to 2,400 records or 30 days. No backfill or background monitoring; missing pools are not counted as zero. TVL changes may reflect price movements, not withdrawals.</p>
      {!storageAvailable&&<p role="status">Browser storage unavailable. History is retained only for this session.</p>}
      <div className="stress-results"><div><span>Recorded snapshots</span><strong>{history.length}</strong></div><div><span>Observed pools</span><strong>{options.length}</strong></div><div><span>Threshold crossings</span><strong>{alerts.length}</strong></div></div>
      {selected&&<><div className="stress-fields"><label>History pool<select value={selected.address} onChange={e=>setPool(e.target.value)}>{options.map(r=><option key={r.address} value={r.address}>{r.pair} · {r.address.slice(0,6)}</option>)}</select></label></div>
      <p>{points.length} observations · latest {formatUsd(latest.tvl)} · {percent===null?"Change unavailable":percent.toFixed(2)+"% change across displayed observations"}</p>
      {points.length>=2&&<svg className="history-chart" viewBox="0 0 320 100" role="img" aria-label="Recorded liquidity history, time runs left to right" preserveAspectRatio="none"><polyline fill="none" stroke="#51d5d1" strokeWidth="2" points={points.map(r=>((r.at-first.at)/(latest.at-first.at)*316+2)+","+(96-r.tvl/max*92)).join(" ")}/></svg>}
      <div className="history-list">{points.slice(-5).reverse().map(r=><div key={r.at}><span>{date(r.at)}</span><strong>{formatUsd(r.tvl)}</strong></div>)}</div></>}
      {!selected&&<p role="status">No recorded provider snapshots yet. History starts after the first fresh response.</p>}
      <div className="stress-fields"><label>TVL decline threshold<select value={threshold} onChange={e=>setThreshold(e.target.value)}>{[5,10,20,30,50].map(n=><option key={n} value={n}>{n}%</option>)}</select></label><label>Observation window<select value={hours} onChange={e=>setHours(e.target.value)}>{[1,6,24,72].map(n=><option key={n} value={n}>{n} hours</option>)}</select></label></div>
      <div className="history-list">{alerts.slice(0,10).map(a=><div key={a.id}><span>{a.pair} · {date(a.at)}<small>{formatUsd(a.baselineTvl)} → {formatUsd(a.currentTvl)} · baseline {date(a.baselineAt)}</small></span><strong>{a.dropPct.toFixed(1)}% decline</strong></div>)}</div>
      {!alerts.length&&<p className="stress-note">No recorded crossings for this threshold and window. This is not a safety verdict.</p>}
      {history.length>0&&<button type="button" className="outline-button" onClick={()=>{if(confirmClear){onClearHistory();setConfirmClear(false);}else setConfirmClear(true);}}>{confirmClear?"Confirm clear local history":"Clear local history"}</button>}
    </article>
    <article className="dashboard-panel stress-panel" hidden={section==="history"}>
      <div className="panel-heading"><div><h2>LP position planner</h2><p>Compare a hypothetical balanced LP position with simply holding both assets.</p></div></div>
      <p className="stress-note">Assumes a full-range, 50/50 constant-product position, constant quote asset USD price, no rebalances, and manually entered fees. Not a Meteora concentrated/dynamic position quote or yield forecast.</p>
      <div className="stress-fields"><label>Initial deposit (USD)<input type="number" min="0.01" max="1000000000" value={deposit} onChange={e=>setDeposit(e.target.value)}/></label><label>Relative asset price change (%)<input type="number" min="-99.99" max="100000" value={change} onChange={e=>setChange(e.target.value)}/></label><label>Hypothetical fees earned (USD)<input type="number" min="0" max="1000000000" value={fees} onChange={e=>setFees(e.target.value)}/></label></div>
      {result?<div className="stress-results" aria-live="polite"><div><span>Hold value</span><strong>{formatUsd(result.holdUsd)}</strong></div><div><span>LP value incl. entered fees</span><strong>{formatUsd(result.lpWithFeesUsd)}</strong></div><div><span>Impermanent loss before fees</span><strong>{result.impermanentLossPct.toFixed(2)}%</strong></div><div><span>Fees needed to match hold</span><strong>{formatUsd(result.breakEvenFeesUsd)}</strong></div><div><span>LP minus hold</span><strong>{formatUsd(result.differenceUsd)}</strong></div></div>:<p role="status">Enter valid scenario amounts and a price change greater than −100%.</p>}
    </article>
  </>;
}
