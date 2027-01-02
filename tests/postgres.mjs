import { database, change } from "../api/store.ts";
import app from "../api/server.ts";
import assert from "node:assert/strict";
const env = {
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  ORIGIN: "https://test.invalid",
};
assert.match(
  env.DATABASE_URL,
  /^postgresql:\/\/postgres:test@127\.0\.0\.1:5432\/sjt_test$/,
);
const [admin, driver, other, vehicle] = await database(
  env.DATABASE_URL,
  async (q) => {
    const people = await q(
      "insert into people(name,role,code,password_hash,google_uid) values ('Admin','admin',null,null,'test'),('Driver','driver','AB',crypt('sample1234567',gen_salt('bf')),null),('Other','driver','CD',crypt('sample1234567',gen_salt('bf')),null) returning id",
    );
    const [car] = await q(
      "insert into vehicles(registration,model,rate,batta) values ('TEST1','Car',2000,0) returning id",
    );
    return [...people, car].map((p) => p.id);
  },
);
const call = async (path, body, token = "", key = crypto.randomUUID()) =>
  app.fetch(
    new Request(env.ORIGIN + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
        "Idempotency-Key": key,
      },
      body: body && JSON.stringify(body),
    }),
    env,
  );
const login = async (code) =>
  (await (await call("login", { code, password: "sample1234567" })).json())
    .token;
const a = await login("AB"),
  b = await login("CD");
assert.ok(a && b);
assert.equal((await call("data")).status, 401);
const browserLogin = await call("login",{code:"AB",password:"sample1234567"});
assert.equal(browserLogin.status,200);
const cookieHeader=browserLogin.headers.get("set-cookie");
assert.match(cookieHeader,/__Host-sjt_session=/);
for(const attr of ["HttpOnly","Secure","SameSite=Strict","Path=/","Max-Age=28800"]) assert.ok(cookieHeader.includes(attr),attr);
const cookie=cookieHeader.split(";")[0];
const browserRequest=(path,method="GET",origin=env.ORIGIN)=>app.fetch(new Request(env.ORIGIN+"/api/"+path,{method,headers:{cookie,origin,"content-type":"application/json"},...(method==="POST"?{body:"{}"}:{})}),env);
assert.equal((await browserRequest("data")).status,200);
assert.equal((await browserRequest("data")).status,200);
assert.equal((await browserRequest("action/logout","POST","https://other.invalid")).status,403);
const logout=await browserRequest("action/logout","POST");
assert.equal(logout.status,200);
assert.match(logout.headers.get("set-cookie"),/Max-Age=0/);
assert.equal((await browserRequest("data")).status,401);

const input = {
  customer: "Sample",
  route: "Local",
  vehicle,
  date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  ),
  km100: 200,
  flat: 0,
  batta: 0,
  toll: 0,
  diesel: 0,
  payment: "Cash",
};
const key = crypto.randomUUID();
for (let i = 0; i < 2; i++)
  assert.equal((await call("action/bill", input, a, key)).status, 200);
const result = await (await call("data", null, a)).json();
assert.equal(result.bills.length, 1);
assert.equal(result.bills[0].gross, 4000);
assert.equal((await (await call("data", null, b)).json()).bills.length, 0);
assert.equal(
  (await call("action/approve", { id: result.bills[0].id }, a)).status,
  403,
);
assert.equal(
  (await call("action/bill", { ...input, driver: other }, a)).status,
  403,
);
await database(env.DATABASE_URL, async (q) => {
  await q("update bills set creator=$1 where driver=$2", admin, driver);
  await q("update people set active=false where id=$1", other);
});
assert.equal((await (await call("data", null, a)).json()).bills.length, 0);
assert.equal((await call("data", null, b)).status, 401);
const adminActor = { id: admin, name: "Admin", role: "admin", provider: "google.com" };
const mutate = (op, body) => database(env.DATABASE_URL, q => change(q, adminActor, op, body, crypto.randomUUID()));
await mutate("temporary", {name:"Temp driver",code:"TEMP-TEST",password:"sample1234567"});
const temp = await database(env.DATABASE_URL, async q => (await q("select id from people where code=$1", "TEMP-TEST"))[0].id);
assert.equal((await call("action/deleteTemporary",{id:temp},a)).status,403);
await mutate("reset", {id:temp,password:"newSample123456"});
assert.equal((await call("login",{code:"TEMP-TEST",password:"newSample123456"})).status,200);
await mutate("temporary",{name:"Unused",code:"TEMP-UNUSED",password:"sample1234567"});
const unused = await database(env.DATABASE_URL, async q => (await q("select id from people where code=$1","TEMP-UNUSED"))[0].id);
await mutate("deleteTemporary",{id:unused});
assert.equal(await database(env.DATABASE_URL, async q => (await q("select id from people where id=$1",unused)).length),0);
// A driver can edit only their own bill and edits require approval again.
const billId = result.bills[0].id;
await database(env.DATABASE_URL, q => q("update bills set creator=$1,status='Approved' where id=$2",driver,billId));
assert.equal((await call("action/edit",{...input,id:billId,customer:"Updated customer"},a)).status,200);
const edited = await database(env.DATABASE_URL, async q => (await q("select status,customer from bills where id=$1",billId))[0]);
assert.equal(edited.status,"Pending");
assert.equal(edited.customer,"Updated customer");
assert.equal(await database(env.DATABASE_URL,async q=>(await q("select count(*)::int as n from audit where action='edit' and target like $1","%Updated customer%"))[0].n),1);
assert.equal((await call("action/deleteBill",{id:billId},a)).status,403);
await mutate("deleteBill",{id:billId});
assert.equal(await database(env.DATABASE_URL,async q=>(await q("select id from bills where id=$1",billId)).length),0);
await mutate("deleteDriver",{id:temp});
assert.equal((await call("login",{code:"TEMP-TEST",password:"newSample123456"})).status,401);
console.log("Database API checks passed");
