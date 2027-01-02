import React, {useState,useRef} from "react";
import {PlusCircle,Receipt,LogOut,Moon,Sun} from "lucide-react";
import {money,today,paymentMethods,type Data,type Row} from "../shared.ts";
import "./driver.css";
type Props={data:Data;busy:boolean;error:string;notice:string;dark:boolean;toggleTheme:()=>void;submit:(body:Row,key:string)=>Promise<boolean>;logout:()=>Promise<void>};
export function DriverPortal({data,busy,error,notice,dark,toggleTheme,submit,logout}:Props){
 const [tab,setTab]=useState("trip"),[customer,setCustomer]=useState(""),[route,setRoute]=useState(""),[vehicle,setVehicle]=useState(""),[payment,setPayment]=useState<string>(""),[fixed,setFixed]=useState(false),[km,setKm]=useState(""),[flat,setFlat]=useState(""),[batta,setBatta]=useState(""),[toll,setToll]=useState(""),[fuel,setFuel]=useState(""),[diesel,setDiesel]=useState(false);
 const key=useRef(crypto.randomUUID());
 const cars=data.vehicles.filter(x=>x.active),car=cars.find(x=>x.id===vehicle)||cars[0],isFixed=fixed||car?.rate==null;
 const paise=(s:string)=>Math.round(Number(s||0)*100);
 const fare=isFixed?paise(flat):Math.round(paise(km)*Number(car?.rate||0)/100),b=batta===""?Number(car?.batta||0):paise(batta),t=paise(toll);
 const navigate=(value:string)=>{setTab(value);window.scrollTo(0,0)};
 const numberField=(label:string,value:string,change:(v:string)=>void,placeholder="0",required=false)=><label>{label}<input type="number" inputMode="decimal" min={required?".01":"0"} step=".01" value={value} onChange={e=>change(e.target.value)} placeholder={placeholder} required={required}/></label>;
 return <div className={"shell driverShell"+(dark?" dark":"")}><main className="driverMain">
 <header className="driverHeader"><div className="driverBrand"><img src="/icon.svg" alt=""/><div><strong>St Joseph’s Travels</strong><small>{data.actor.name} · Driver</small></div></div><div className="actions"><button aria-label="Change appearance" onClick={toggleTheme}>{dark?<Sun/>:<Moon/>}</button><button onClick={logout}><LogOut size={18}/> Sign out</button></div></header>
 <h1>{tab==="trip"?"Log trip":"Old bills"}</h1>
 {notice&&<div className="feedback" role="status">{notice}</div>}{error&&<p role="alert">{error}</p>}
 {tab==="trip"?<section className="driverCard"><form onSubmit={async e=>{e.preventDefault();if(!car||busy)return;const saved=await submit({vehicle:car.id,customer:customer.trim(),route:route.trim(),date:today(),payment,km100:isFixed?0:paise(km),flat:isFixed?paise(flat):0,batta:b,toll:t,diesel:diesel?paise(fuel):0},key.current);if(saved){key.current=crypto.randomUUID();setCustomer("");setRoute("");setPayment("");setKm("");setFlat("");setBatta("");setToll("");setFuel("");setDiesel(false);navigate("bills");}}}>
 <h2><i>1</i> Trip details</h2><label>Payment method<select required value={payment} onChange={e=>setPayment(e.target.value)}><option value="" disabled>Select payment method</option>{paymentMethods.map(p=><option key={p}>{p}</option>)}</select><small>Record how the customer paid outside the app. No payment is processed here.</small></label>
 <label>Customer name *<input required maxLength={160} value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="e.g. Anandhu Krishna"/></label>
 <label>Vehicle<select required value={car?.id||""} onChange={e=>{setVehicle(e.target.value);setBatta("");}}>{cars.map(c=><option key={c.id} value={c.id}>{c.model} · {c.registration}</option>)}</select></label>
 <label>Destination *<input required maxLength={160} value={route} onChange={e=>setRoute(e.target.value)} placeholder="e.g. Thrissur"/></label>
 <h2><i>2</i> Fare</h2><label className="driverSwitch"><input type="checkbox" checked={isFixed} disabled={car?.rate==null} onChange={e=>setFixed(e.target.checked)}/>Fixed fare</label>
 {isFixed?numberField("Fixed fare (₹)",flat,setFlat,"0",true):numberField("Total KM · "+money(car?.rate||0)+"/km",km,setKm,"0",true)}
 {numberField("Driver Batta (₹)",batta,setBatta,String(Number(car?.batta||0)/100))}
 {numberField("Toll & Parking (₹)",toll,setToll)}
 <label className="driverSwitch"><input type="checkbox" checked={diesel} onChange={e=>setDiesel(e.target.checked)}/>Add diesel expense</label>{diesel&&numberField("Diesel expense (₹)",fuel,setFuel)}
 <h2><i>3</i> Check the bill</h2><div className="driverTotal">{[[isFixed?"Fixed fare":"Distance fare",fare],["Driver Batta",b],["Toll & Parking",t],["Customer total",fare+b+t]].map(([label,value])=><div key={label}><span>{label}</span><strong>{money(Number(value))}</strong></div>)}</div>
 <button disabled={busy||!car||!payment||fare<=0||!customer.trim()||!route.trim()}>{busy?"Submitting…":"Submit for approval"}</button>
 </form></section>:<div className="driverBills">{!data.bills.length&&<section>No bills submitted yet.</section>}{data.bills.map(x=>{const v=data.vehicles.find(c=>c.id===x.vehicle);return <section className="driverCard" key={x.id}><div className="driverBillHead"><strong>{x.customer}</strong><strong>{money(x.gross)}</strong></div><div className="driverBillHead"><span>{v? v.model+" · "+v.registration:"Vehicle unavailable"}</span><span className={"badge "+(x.status==="Approved"?"green":x.status==="Rejected"||x.status==="Void"?"red":"")}>{x.status==="Approved"?"Accepted by Owner":x.status==="Pending"?"Pending approval":x.status}</span></div><p>{x.route}</p><div className="driverMeta">{x.date} · {x.km100?x.km100/100+" km":"Fixed fare"} · {x.payment}</div><details><summary>View bill</summary><div className="driverTotal">{(["fare","batta","toll","diesel","gross"] as const).map(k=><div key={k}><span>{{fare:"Fare",batta:"Driver Batta",toll:"Toll & Parking",diesel:"Diesel expense",gross:"Customer total"}[k]}</span><strong>{money(x[k]||0)}</strong></div>)}</div></details></section>})}</div>}
 <nav className="driverNav" aria-label="Driver navigation"><button className={tab==="trip"?"current":""} aria-current={tab==="trip"?"page":undefined} onClick={()=>navigate("trip")}><PlusCircle/>Log trip</button><button className={tab==="bills"?"current":""} aria-current={tab==="bills"?"page":undefined} onClick={()=>navigate("bills")}><Receipt/>Old bills</button></nav>
 </main></div>;
}
