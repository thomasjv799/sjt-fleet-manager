import {database} from '../api/store.ts'
import app from '../api/server.ts'
import assert from 'node:assert/strict'
const env={DATABASE_URL:process.env.TEST_DATABASE_URL,ORIGIN:'https://sample.test',FIREBASE_KEY:'test-only'}
assert.equal(env.DATABASE_URL,'postgresql://postgres:test@127.0.0.1:5432/sjt_test')
await database(env.DATABASE_URL,q=>q("insert into admin_invitations(email,name,origin) values ('first@example.test','First',$1)",env.ORIGIN))
const original=globalThis.fetch
async function login(overrides){
 globalThis.fetch=async(url,options)=>{
 assert.match(url,/^https:\/\/identitytoolkit.googleapis.com\//)
 assert.equal(JSON.parse(options.body).requestUri,env.ORIGIN)
 return Response.json({localId:'first-uid',email:'first@example.test',emailVerified:true,providerId:'google.com',idToken:'sample',...overrides})
 }
 return (await app.fetch(new Request(env.ORIGIN+'/api/login',{method:'POST',body:JSON.stringify({credential:'test-only'})}),env)).status
}
try{
 assert.equal(await login({emailVerified:false}),401)
 assert.equal(await login({providerId:'password'}),401)
 assert.equal(await login({email:'other@example.test'}),401)
 assert.equal(await login({}),200)
 assert.equal(await login({localId:'different'}),401)
 assert.equal(await login({}),200)
 await database(env.DATABASE_URL,async q=>{
 assert.equal((await q('select * from admin_invitations')).length,0)
 assert.equal((await q("select * from people where google_uid='first-uid'")).length,1)
 })
 console.log('Verified one-time admin enrollment against fixture responses')
}finally{globalThis.fetch=original}
