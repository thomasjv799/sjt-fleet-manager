import React, { useState } from "react";
import { money, type Data, type Row } from "../shared.ts";

const actions: Record<string, string> = {
  deleteDriver:"Deleted driver account", deleteTemporary:"Deleted temporary driver",
  deleteBill:"Deleted bill", edit:"Edited bill", bill:"Created bill",
  approve:"Approved bill", reject:"Rejected bill", void:"Voided bill",
  driver:"Created driver account", temporary:"Created temporary driver",
  reset:"Reset driver password", toggle:"Changed driver account status",
  vehicle:"Added vehicle", rates:"Updated vehicle rates", archive:"Changed vehicle availability",
  profile:"Edited vehicle details", assign:"Assigned trip", start:"Started trip",
  renew:"Updated document expiry", snooze:"Paused document reminders",
  expense:"Recorded vehicle expense", email:"Updated email reminders",
  "login:google.com":"Signed in with Google", "login:password":"Signed in with driver ID",
  "accept-invitation":"Activated administrator account"
};
const billOps = ["bill","edit","deleteBill","approve","reject","void"];
const driverOps = ["driver","temporary","deleteDriver","deleteTemporary","reset","toggle"];
const vehicleOps = ["vehicle","rates","archive","profile","email"];
const fields: Record<string,string> = {customer:"Customer",route:"Route",date:"Trip date",driver:"Driver",vehicle:"Vehicle",gross:"Total bill",fare:"Base fare",batta:"Driver allowance",toll:"Toll",diesel:"Fuel cost",rate:"Rate per km",km100:"Distance",payment:"Payment method",status:"Bill status",name:"Driver name",code:"Driver ID",active:"Account enabled",deleted:"Account deleted",registration:"Registration",model:"Vehicle name",expiry:"Expiry date",kind:"Document",until:"Paused until",amount:"Amount",description:"Description",enabled:"Reminders enabled",lead:"Reminder lead days",time:"Pickup time"};
function decode(target: unknown): Row {
  if (typeof target !== "string") return {};
  if (target.startsWith("{")) {
    try { const obj=JSON.parse(target); if (obj && typeof obj==="object" && !Array.isArray(obj)) return obj; } catch {}
  }
  return {id:target};
}
function view(event: Row, d: Data) {
  const info=decode(event.target), op=String(event.action), id=info.id;
  const driver=(key: unknown)=>d.drivers.find(x=>x.id===key)?.name;
  const vehicle=(key: unknown)=>{const v=d.vehicles.find(x=>x.id===key);return v?[v.model,v.registration].filter(Boolean).join(" · "):undefined;};
  const doc=d.documents.find(x=>x.id===id);
  const existing=billOps.includes(op)?d.bills.find(x=>x.id===id):driverOps.includes(op)?d.drivers.find(x=>x.id===id):vehicleOps.includes(op)?d.vehicles.find(x=>x.id===id):["assign","start"].includes(op)?d.jobs.find(x=>x.id===id):op==="expense"?d.expenses.find(x=>x.id===id):doc;
  const row=info.before || info.after || info.context || existing || {};
  const category=billOps.includes(op)?"Billing":driverOps.includes(op)?"Drivers":vehicleOps.includes(op)?"Fleet":["assign","start"].includes(op)?"Trips":["renew","snooze"].includes(op)?"Documents":op==="expense"?"Expenses":op.startsWith("login:")||op==="accept-invitation"?"Access":"Other";
  const title=actions[op] || (op.startsWith("mcp:")?"Used fleet assistant":op.replace(/([a-z])([A-Z])/g,"$1 $2"));
  let subject="", description="";
  if(category==="Billing"||category==="Trips"){
    subject=[row.customer,row.route].filter(Boolean).join(" · ");
    description=[row.date&&String(row.date).slice(0,10),row.driverName||driver(row.driver),row.vehicleLabel||vehicle(row.vehicle),row.gross!=null&&money(Number(row.gross))].filter(Boolean).join(" · ");
  } else if(category==="Drivers"){
    subject=row.name||""; description=row.code&&!String(row.code).startsWith("DELETED:")?"Driver ID: "+row.code:"";
  } else if(category==="Fleet"){subject=row.vehicleLabel||[row.model,row.registration].filter(Boolean).join(" · ")||vehicle(id)||"";}
  else if(category==="Documents"){subject=[row.kind,row.vehicleLabel||vehicle(row.vehicle)].filter(Boolean).join(" · ");description=row.expiry?"Valid until "+String(row.expiry).slice(0,10):"";}
  else if(category==="Expenses"){subject=row.description||"";description=[row.vehicleLabel||vehicle(row.vehicle),row.amount!=null&&money(Number(row.amount))].filter(Boolean).join(" · ");}
  else if(category==="Access"){subject=op==="accept-invitation"?"Administrator enrollment":"Authentication";}
  if(!subject) subject=id?"Record details unavailable":"";
  const before=info.before||{}, after=info.after||{};
  const format=(key:string,v:any):string=>{
    if(v==null||v==="")return "—";
    if(["gross","fare","batta","toll","diesel","rate","amount"].includes(key))return money(Number(v));
    if(key==="km100")return (Number(v)/100)+" km";
    if(key==="driver")return driver(v)||"Driver reference unavailable";
    if(key==="vehicle")return vehicle(v)||"Vehicle reference unavailable";
    if(typeof v==="boolean")return v?"Yes":"No";
    if(["date","expiry","until"].includes(key))return String(v).slice(0,10);
    return String(v);
  };
  const deleted=op.startsWith("delete");
  const changes=Object.keys(fields).filter(k=>deleted?before[k]!=null:JSON.stringify(before[k])!==JSON.stringify(after[k]) && !!info.before && !!info.after).map(k=>({label:fields[k],before:format(k,before[k]),after:format(k,after[k])}));
  return {title,subject,description,category,id,changes,deleted,historical:!info.before&&!info.after&&!info.context&&!!existing};
}
export function ActivityLog({events,data}:{events:Row[];data:Data}){
  const [search,setSearch]=useState(""),[category,setCategory]=useState("All activity"),[limit,setLimit]=useState(50);
  const items=events.map(e=>({e,v:view(e,data)}));
  const categories=["All activity","Billing","Drivers","Fleet","Trips","Documents","Expenses","Access","Other","Deletions"];
  const visible=items.filter(({e,v})=>(category==="All activity"||(category==="Deletions"?v.deleted:v.category===category))&&[e.actor,v.title,v.subject,v.description,v.id,...v.changes.flatMap(c=>[c.label,c.before,c.after])].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="activityLog">
    <h2>Activity log <small>{events.length}</small></h2>
    <p>See who did what, when it happened, and which record was affected. Latest 500 events.</p>
    <div className="activityFilters"><input type="search" aria-label="Search activity" placeholder="Search person, vehicle, customer or action" value={search} onChange={e=>{setSearch(e.target.value);setLimit(50);}}/><select aria-label="Filter activity category" value={category} onChange={e=>{setCategory(e.target.value);setLimit(50);}}>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
    <small>{visible.length} matching events</small>
    {!visible.length&&<p>No matching activity.</p>}
    {visible.slice(0,limit).map(({e,v})=><article className="activityEntry" key={e.id}>
      <div className="activityTop"><div><span className={"badge "+(v.deleted?"red":"")}>{v.category}</span><h3>{v.title}</h3></div><time dateTime={e.at}>{new Date(e.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})} IST</time></div>
      <p><b>{e.actor||"Unknown user"}</b>{v.subject&&<> · {v.subject}</>}</p>
      {v.description&&<small>{v.description}</small>}
      {v.historical&&<small>Record details reflect the current record, not a saved historical snapshot.</small>}
      {(v.changes.length>0||v.id)&&<details><summary>{v.changes.length?(v.deleted?"View deleted record":"View changes"):"View record reference"}</summary>
        {v.changes.length>0&&<dl className="activityChanges">{v.changes.map(c=><div key={c.label}><dt>{c.label}</dt><dd>{v.deleted?c.before:<><span>{c.before}</span><span aria-hidden="true"> → </span><strong>{c.after}</strong></>}</dd></div>)}</dl>}
        {v.id&&<small>Record reference: {v.id}</small>}
      </details>}
    </article>)}
    {visible.length>limit&&<button onClick={()=>setLimit(n=>n+50)}>Show more activity</button>}
  </section>;
}
