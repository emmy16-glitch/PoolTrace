import {makeScanReceipt,hashReceiptPayload} from "./liquidityStress.js";
export const RESEARCH_KEY="pooltrace.research.v1";
const MAX=12, MAX_BYTES=300000;
export function readResearch(storage){
  try{
    const rows=JSON.parse(storage.getItem(RESEARCH_KEY)||"[]");
    return Array.isArray(rows)?rows.filter(r=>r&&typeof r.payloadJson==="string"&&r.payloadJson.length<=MAX_BYTES&&/^[a-f0-9]{64}$/.test(r.sha256)&&Number.isFinite(Date.parse(r.savedAt))).slice(0,MAX):[];
  }catch{return []}
}
export async function saveResearch(storage,scanData,cryptoImpl=globalThis.crypto){
  const receipt=makeScanReceipt(scanData);
  if(!receipt)throw Error("Complete a successful scan first.");
  const payloadJson=JSON.stringify(receipt);
  if(payloadJson.length>MAX_BYTES)throw Error("Report exceeds local storage limit. Export the evidence instead.");
  const sha256=await hashReceiptPayload(payloadJson,cryptoImpl);
  const old=readResearch(storage);
  if(old.some(r=>r.sha256===sha256))return {reports:old,alreadySaved:true};
  if(old.length>=MAX)throw Error("Saved research is full (12 reports). Remove or export an older report first.");
  const reports=[{sha256,payloadJson,savedAt:new Date().toISOString()},...old];
  storage.setItem(RESEARCH_KEY,JSON.stringify(reports));
  return {reports,alreadySaved:false};
}
export function removeResearch(storage,sha256){
  const reports=readResearch(storage).filter(r=>r.sha256!==sha256);
  storage.setItem(RESEARCH_KEY,JSON.stringify(reports));return reports;
}
export function parseReport(report){
  try{const data=JSON.parse(report.payloadJson);return data.schema==="pooltrace.radar-receipt.v1"&&Array.isArray(data.scans)?data:null}catch{return null}
}
