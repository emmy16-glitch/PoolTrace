import { getRankablePools, TVL_STABILITY_THRESHOLDS } from "./poolQuality.js";
import { isValidSolanaAddress } from "./solanaAddress.js";
export const HISTORY_KEY="pooltrace.history.v1";
const DAY=86400000, LIMIT=2400, MAX_POOLS=40, MIN_INTERVAL=300000;
const valid=n=>typeof n==="number"&&Number.isFinite(n);
function clean(row,now){
  return row && isValidSolanaAddress(row.address) && valid(row.at) && row.at>=now-30*DAY && row.at<=now && valid(row.tvl)&&row.tvl>=0;
}
export function sanitizeHistory(records, now=Date.now()){
  const unique=new Map();
  for(const row of Array.isArray(records)?records.slice(-LIMIT*2):[]){
    if(clean(row,now))unique.set(row.address+"|"+row.at,{address:row.address,at:row.at,tvl:row.tvl,pair:String(row.pair||"Unknown").slice(0,100)});
  }
  return [...unique.values()].sort((a,b)=>a.at-b.at).slice(-LIMIT);
}
export function findRecentTvlBaseline(records, address, currentTvlUsd, { now = Date.now(), windowHours = 24 } = {}) {
  const cutoff = now - windowHours * 60 * 60 * 1000;
  const rows = sanitizeHistory(records, now)
    .filter((row) => row.address === address && row.at >= cutoff)
    .sort((a, b) => a.at - b.at);

  if (rows.length >= 2) {
    const previous = rows[rows.length - 2];
    const latest = rows[rows.length - 1];
    const denominator = Math.max(Math.abs(previous.tvl), Math.abs(latest.tvl), 0.000001);
    const changePct = Math.abs(latest.tvl - previous.tvl) / denominator * 100;
    if (changePct <= TVL_STABILITY_THRESHOLDS.recheckTolerancePct) {
      return { tvlUsd: latest.tvl, source: "recent stable history", at: latest.at };
    }
  }

  const previousMaterial = [...rows].reverse().find((row) =>
    row.tvl >= TVL_STABILITY_THRESHOLDS.minimumBaselineUsd
  );
  if (previousMaterial) {
    return { tvlUsd: previousMaterial.tvl, source: "recent history baseline", at: previousMaterial.at };
  }

  return {
    tvlUsd: valid(currentTvlUsd) && currentTvlUsd >= 0 ? currentTvlUsd : null,
    source: "loaded list snapshot",
    at: null
  };
}

export function recordPoolSnapshot(records,pools,providerFetchedAt,{now=Date.now()}={}){
  const history=sanitizeHistory(records,now);
  const at=Date.parse(providerFetchedAt||"");
  if(!valid(at)||at>now||now-at>10*60000)return history;
  const latest=new Map(history.map(row=>[row.address,row.at]));
  const candidates=getRankablePools(pools).filter(p=>isValidSolanaAddress(p.address)&&valid(p.liquidityUsd)&&p.liquidityUsd>=0).slice(0,MAX_POOLS);
  for(const pool of candidates){
    if(latest.has(pool.address)&&at-latest.get(pool.address)<MIN_INTERVAL)continue;
    history.push({address:pool.address,at,tvl:pool.liquidityUsd,pair:String(pool.pair||"Unknown").slice(0,100)});
    latest.set(pool.address,at);
  }
  return sanitizeHistory(history,now);
}
export function loadHistory(storage,now=Date.now()){
  try{return sanitizeHistory(JSON.parse(storage.getItem(HISTORY_KEY)||"[]"),now);}catch{return [];}
}
export function persistHistory(storage,records){
  try{storage.setItem(HISTORY_KEY,JSON.stringify(records));return true;}catch{return false;}
}
export function buildHistoryAlerts(history,{threshold=20,windowHours=24,now=Date.now()}={}){
  if(!valid(threshold)||threshold<=0||threshold>100||!valid(windowHours)||windowHours<=0)return [];
  const grouped=new Map(),alerts=[];
  for(const row of sanitizeHistory(history,now)){
    const rows=grouped.get(row.address)||[];
    const baseline=rows.find(r=>row.at-r.at<=windowHours*3600000&&r.tvl>0);
    if(baseline){
      const drop=(baseline.tvl-row.tvl)/baseline.tvl*100;
      if(drop>=threshold){
        const previous=rows[rows.length-1];
        const previousDrop=previous?(baseline.tvl-previous.tvl)/baseline.tvl*100:0;
        if(previousDrop<threshold)alerts.push({id:row.address+"|"+row.at,address:row.address,pair:row.pair,at:row.at,baselineAt:baseline.at,baselineTvl:baseline.tvl,currentTvl:row.tvl,dropPct:drop});
      }
    }
    rows.push(row);grouped.set(row.address,rows);
  }
  return alerts.sort((a,b)=>b.at-a.at).slice(0,100);
}
export function estimateLpScenario({depositUsd,priceChangePct,feeUsd=0}={}){
  if(!valid(depositUsd)||depositUsd<=0||depositUsd>1e9||!valid(priceChangePct)||priceChangePct<=-100||priceChangePct>100000||!valid(feeUsd)||feeUsd<0||feeUsd>1e9)return null;
  const ratio=1+priceChangePct/100;
  const holdUsd=depositUsd*(1+ratio)/2;
  const lpWithoutFeesUsd=depositUsd*Math.sqrt(ratio);
  const lpWithFeesUsd=lpWithoutFeesUsd+feeUsd;
  return {holdUsd,lpWithoutFeesUsd,lpWithFeesUsd,impermanentLossPct:100*(lpWithoutFeesUsd/holdUsd-1),differenceUsd:lpWithFeesUsd-holdUsd,breakEvenFeesUsd:Math.max(0,holdUsd-lpWithoutFeesUsd)};
}
