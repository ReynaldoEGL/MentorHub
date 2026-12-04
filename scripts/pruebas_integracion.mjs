import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
// Ejecutar solo con una base PostgreSQL LOCAL, vacía y desechable.
// MENTORHUB_TEST_DATABASE_URL=postgres://.../mentorhub_test node scripts/pruebas_integracion.mjs
const repo=fileURLToPath(new URL('..',import.meta.url)).replace(/\/$/,'');
const url=process.env.MENTORHUB_TEST_DATABASE_URL;
if (!url) throw Error('Define MENTORHUB_TEST_DATABASE_URL para una base local vacía.');
const target=new URL(url);
if (!['127.0.0.1','localhost','[::1]'].includes(target.hostname) || target.pathname !== '/mentorhub_test') {
  throw Error('Por seguridad debe ser una base LOCAL llamada mentorhub_test.');
}
process.env.DATABASE_URL=url;
process.env.JWT_SECRET='local-integration-test-secret-32-characters-only';
process.env.NODE_ENV='test';
process.env.DATABASE_SSL='false';
// Nunca se envían correos reales desde la prueba.
for (const key of ['SMTP_HOST','SMTP_PORT','SMTP_SECURE','SMTP_USER','SMTP_PASS','SMTP_FROM']) process.env[key]='';
process.env.UPLOAD_DIR=await mkdtemp(join(tmpdir(),'mentorhub-integration-'));
let db,server,appPool;
try {
 const {pool}=await import(repo+'/backend/src/db/pool.js'); appPool=pool; db=pool;
 const existing=await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public'");
 if(existing.rowCount) throw Error('La base de prueba no está vacía. No se modificará.');
 // Simula una instalación anterior y verifica que sus usuarios sobrevivan a la migración 004.
 await db.query("CREATE TABLE schema_migrations(filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
 for(const name of ['001_initial.sql','002_tutorias_individuales.sql','003_reserva_tutorias.sql']){
   await db.query(await readFile(repo+'/backend/migrations/'+name,'utf8'));
   await db.query('INSERT INTO schema_migrations(filename) VALUES($1)',[name]);
 }
 await db.query("INSERT INTO users(full_name,email,password_hash,role) VALUES('Test Admin','admin@test.invalid',crypt('demo1234',gen_salt('bf',12)),'admin'),('Other Admin','other@test.invalid',crypt('demo1234',gen_salt('bf',12)),'admin')");
 const migrate=()=>console.log(execFileSync(process.execPath,['src/db/migrate.js'],{cwd:repo+'/backend',env:process.env,encoding:'utf8'}));
 migrate(); migrate();
 const seed=await readFile(repo+'/scripts/datos_prueba.sql','utf8');
 await db.query(seed); await db.query(seed);
 const count=async(t)=>Number((await db.query('SELECT COUNT(*) FROM '+t)).rows[0].count);
 for(const [t,n] of Object.entries({users:74,mentor_profiles:12,availabilities:84,tutoring_offerings:288,appointments:204,document_requests:312,notifications:720,tutoring_assignment_audit:204})){assert.equal(await count(t),n,t); console.log('OK count',t,n);}
 const {default:app}=await import(repo+'/backend/src/app.js');
 server=app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port+'/api';
 async function request(path,{method='GET',token,body,status=200,form}={}){
 const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:form??(body?JSON.stringify(body):undefined)});
 const data=await res.json(); assert.equal(res.status,status,method+' '+path+' '+JSON.stringify(data)); console.log('OK',method,path,status);return data;}
 const login=async(email)=>request('/auth/login',{method:'POST',body:{email,password:'demo1234'}});
 const a=await login('admin@test.invalid'), m=await login('mentor01@mentorhub-demo.test'), s=await login('tutorado01@mentorhub-demo.test'), other=await login('tutorado06@mentorhub-demo.test');
 const admin=a.token,mentor=m.token,student=s.token;
 const offers=await request('/tutorias/disponibles?limit=20',{token:student});
 assert.equal(offers.pagination.total,84);assert.ok(!offers.offerings[0].location_or_link);
 const off=(await db.query("SELECT id FROM tutoring_offerings o WHERE mentor_id=$1 AND start_at>NOW() AND status='abierta' AND NOT EXISTS(SELECT 1 FROM appointments WHERE offering_id=o.id AND status IN ('solicitada','confirmada','realizada')) ORDER BY start_at LIMIT 1",[m.user.id])).rows[0];
 await request('/tutorias/'+off.id+'/reservar',{method:'POST',token:student,body:{},status:403});
 await request('/tutorias/'+off.id+'/asignar',{method:'POST',token:mentor,body:{mentee_id:s.user.id},status:403});
 const assignment=await request('/tutorias/'+off.id+'/asignar',{method:'POST',token:admin,body:{mentee_id:s.user.id},status:201});
 const id=assignment.appointment.id;
 assert.equal(assignment.appointment.mentor_id,m.user.id); assert.equal(assignment.appointment.mentee_id,s.user.id);
 await request('/tutorias/'+off.id+'/asignar',{method:'POST',token:admin,body:{mentee_id:other.user.id},status:409});
 await request('/citas/'+id,{token:other.token,status:403});
 await request('/citas/'+id+'/notas',{method:'PATCH',token:student,body:{notes:'No'},status:403});
 await request('/citas/'+id+'/estado',{method:'PATCH',token:mentor,body:{status:'cancelada'},status:403});
 await request('/citas/'+id+'/estado',{method:'PATCH',token:mentor,body:{status:'realizada'},status:400});
 const docs=await request('/solicitudes-documentos?appointment_id='+id,{token:student});assert.equal(docs.pagination.total,0);
 const doc=await request('/citas/'+id+'/solicitudes-documentos',{method:'POST',token:mentor,body:{title:'Prueba integración',due_at:new Date(Date.now()+86400000).toISOString()},status:201});
 const did=doc.request.id;
 const form=()=>{const f=new FormData();f.set('file',new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),'test.pdf');return f;};
 const delivery=await request('/solicitudes-documentos/'+did+'/entrega',{method:'POST',token:student,form:form(),status:201});
 await request('/solicitudes-documentos/'+did+'/entrega',{method:'POST',token:student,form:form(),status:409});
 await request('/solicitudes-documentos/'+did+'/revision',{method:'PATCH',token:mentor,body:{status:'rechazado',comment:'Corregir',delivery_version:delivery.delivery.version_id}});
 const newer=await request('/solicitudes-documentos/'+did+'/entrega',{method:'POST',token:student,form:form(),status:201});
 await request('/solicitudes-documentos/'+did+'/revision',{method:'PATCH',token:mentor,body:{status:'aceptado',delivery_version:delivery.delivery.version_id},status:409});
 await request('/solicitudes-documentos/'+did+'/revision',{method:'PATCH',token:mentor,body:{status:'aceptado',delivery_version:newer.delivery.version_id}});
 const own=await request('/solicitudes-documentos?appointment_id='+id,{token:student});assert.equal(own.pagination.total,1);
 await request('/citas/not-a-uuid',{token:student,status:400});
 await request('/admin/usuarios/'+a.user.id+'/rol',{method:'PATCH',token:admin,body:{role:'mentor'},status:403});
 const b=(await db.query("SELECT id FROM users WHERE email='other@test.invalid'")).rows[0];
 await request('/admin/usuarios/'+b.id+'/rol',{method:'PATCH',token:admin,body:{role:'mentor'},status:403});
 const raw=randomBytes(32).toString('hex'); await db.query("INSERT INTO password_resets(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+interval '30 min')",[s.user.id,createHash('sha256').update(raw).digest('hex')]);
 await request('/auth/reset-password',{method:'POST',body:{token:raw,password:'new-demo-pass'}});
 await request('/auth/me',{token:student,status:401});
 await request('/auth/reset-password',{method:'POST',body:{token:raw,password:'new-demo-pass'},status:400});
 console.log('ALL INTEGRATION CHECKS PASSED');
} finally {if(server)await new Promise(r=>server.close(r)); if(appPool) await appPool.end(); await rm(process.env.UPLOAD_DIR,{recursive:true,force:true});}
