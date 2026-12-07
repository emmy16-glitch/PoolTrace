import React,{useState} from "react";
import {ArrowRight,BookmarkSimple,Check,Trash} from "@phosphor-icons/react";
import {parseReport} from "./services/savedResearch.js";
import {hashReceiptPayload} from "./services/liquidityStress.js";
import {formatUsd,isValidSolanaAddress} from "./services/geckoTerminal.js";
export default function SavedResearch({reports,onRemove,onOpenPool}){
  const [open,setOpen]=useState("");
  const [notice,setNotice]=useState("");
  const [confirm,setConfirm]=useState("");
  const exportReport=async report=>{
    try{
      if(await hashReceiptPayload(report.payloadJson)!==report.sha256)throw Error("Stored content differs from its digest.");
      const url=URL.createObjectURL(new Blob([JSON.stringify({algorithm:"SHA-256",sha256:report.sha256,payloadJson:report.payloadJson},null,2)],{type:"application/json"}));
      const link=document.createElement("a");link.href=url;link.download="pooltrace-research-"+report.sha256.slice(0,8)+".json";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice("Report exported.");
    }catch(e){setNotice(e.message||"Export failed.")}
  };
  return <article className="dashboard-panel saved-research">
    <div className="panel-heading"><div><h2>Saved research</h2><p>Past scans, stored in this browser. Not a live feed.</p></div></div>
    {notice&&<p role="status">{notice}</p>}
    {!reports.length&&<p className="source-note">No reports saved yet. Run a liquidity scan, then select Save research.</p>}
    {reports.map(report=>{const data=parseReport(report);if(!data)return null;const events=data.scans.reduce((n,s)=>n+(Array.isArray(s.events)?s.events.length:0),0);return <div className="research-record" key={report.sha256}>
      <button className="investigation-action" type="button" aria-expanded={open===report.sha256} onClick={()=>setOpen(open===report.sha256?"":report.sha256)}>
        <BookmarkSimple size={21}/><span><strong>Liquidity scan</strong><small>{new Date(report.savedAt).toLocaleString()} · {events} sampled events · {data.coverage?.successful??"—"} pools</small></span><ArrowRight size={16}/>
      </button>
      {open===report.sha256&&<div className="research-record-body"><p>Captured {data.completedAt?new Date(data.completedAt).toLocaleString():"time unavailable"}. Historical provider evidence, not a current risk assessment.</p>
        {data.scans.map((s,i)=><div className="saved-evidence-pool" key={i}><button className="investigation-action" type="button" disabled={!isValidSolanaAddress(s.pool?.address)} onClick={()=>onOpenPool({address:s.pool.address})}><span><strong>{s.pool?.pair||"Pool"}</strong><small>{s.status} · {formatUsd(s.pool?.liquidityUsd)} reported TVL at capture</small></span><ArrowRight size={16}/></button>
        {(s.events||[]).map((e,j)=><div className="saved-event" key={j}><span>{e.kind||"event"} · {formatUsd(e.volumeUsd)}</span>{e.txHash&&<a href={"https://solscan.io/tx/"+encodeURIComponent(e.txHash)} target="_blank" rel="noreferrer">Transaction ↗</a>}</div>)}</div>)}
        <div className="research-actions"><button className="outline-button" type="button" onClick={()=>exportReport(report)}>Export JSON</button><button className="outline-button" type="button" onClick={()=>{if(confirm!==report.sha256){setConfirm(report.sha256);return}try{onRemove(report.sha256);setConfirm("");setNotice("Report removed.")}catch{setNotice("Could not remove report.")}}}><Trash size={15}/>{confirm===report.sha256?"Confirm remove":"Remove report"}</button></div>
      </div>}
    </div>})}
  </article>;
}
