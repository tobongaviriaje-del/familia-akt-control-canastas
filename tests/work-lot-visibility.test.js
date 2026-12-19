'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const repoRoot=path.resolve(__dirname,'..');
async function freePort(){
 const probe=net.createServer();
 await new Promise((resolve,reject)=>probe.listen(0,'127.0.0.1',resolve).once('error',reject));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));return port;
}
async function waitForHealth(url,child){
 const deadline=Date.now()+8000;
 while(Date.now()<deadline){if(child.exitCode!==null)throw new Error('El servidor terminó antes de iniciar.');try{if((await fetch(url+'/health')).ok)return;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
 throw new Error('El servidor no respondió /health.');
}
async function request(baseUrl,route,{token,method='GET',body}={}){
 const headers={};if(token)headers.Authorization='Bearer '+token;if(body!==undefined)headers['Content-Type']='application/json';
 const response=await fetch(baseUrl+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}return {status:response.status,data};
}
test('Patinadores y Administración reciben el lote de trabajo realmente seleccionado',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'akt-work-lot-visibility-'));
 const dataDir=path.join(temp,'data');fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(path.join(temp,'public'));
 fs.copyFileSync(path.join(repoRoot,'server.js'),path.join(temp,'server.js'));
 fs.copyFileSync(path.join(repoRoot,'public/icon.svg'),path.join(temp,'public/icon.svg'));
 const now=new Date(Date.now()-5*60*60*1000).toISOString(),old='2024-01-15T12:00:00-05:00',exceptionDate='2026-12-04T12:00:00-05:00';
 const state={users:{patinador1:{pass:'Patinador123',role:'Patinador',name:'Patinador Uno',puestos:['PRE 1','PRE 26']},patinador2:{pass:'Patinador456',role:'Patinador',name:'Patinador Dos',puestos:['PRE 1']},admin:{pass:'Admin12345',role:'Admin',name:'Administrador'}},tasks:[{id:'active-today',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-TODAY',puesto:'PRE 1',ean:'EAN-TODAY',cantidad:80,entregado:12},{id:'active-old',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-OLD',puesto:'PRE 1',ean:'EAN-OLD',cantidad:80,entregado:10},{id:'active-expired',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-EXPIRED',puesto:'PRE 1',ean:'EAN-EXPIRED',cantidad:80,entregado:10},{id:'active-complete',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-COMPLETE',puesto:'PRE 1',ean:'EAN-COMPLETE',cantidad:80,entregado:80},{id:'active-dec5',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-DEC-5',puesto:'PRE 1',ean:'EAN-DEC-5',cantidad:80,entregado:10},{id:'stale-cr4',standardNKD:true,standardMoto:'CR4 125',codigoLoteOperacion:'CR4-STALE',puesto:'PRE 1',ean:'EAN-STALE',cantidad:80,entregado:0},{id:'nkd-kk888-active',standardNKD:true,standardMoto:'NKD',codigoLoteOperacion:'KK888',puesto:'PRE 026',ean:'EAN-NKD-ACTIVE',cantidad:80,entregado:20,entregas:[{cantidad:20,fechaHora:now}]},{id:'cr4-duplicate-kk888',standardNKD:true,standardMoto:'CR4 125',codigoLoteOperacion:'CR4-888',puesto:'PRE 1',ean:'EAN-CR4-888',cantidad:80,entregado:0}]};
 const lots=[
  {id:'chr-old-1',model:'CHR',number:1,codigoLoteOperacion:'CHR-OLD',createdAt:old,updatedAt:old,tasks:[{id:'old1',codigoLoteOperacion:'CHR-OLD',ean:'EAN-OLD',puesto:'PRE 1',cantidad:80,entregado:10,entregas:[{cantidad:10,fechaHora:'4/12/2026, 12:00:00 p. m.'}]}]},
  {id:'chr-expired-0',model:'CHR',number:0,codigoLoteOperacion:'CHR-EXPIRED',createdAt:old,updatedAt:old,tasks:[{id:'expired0',codigoLoteOperacion:'CHR-EXPIRED',ean:'EAN-EXPIRED',puesto:'PRE 1',cantidad:80,entregado:10,entregas:[{cantidad:10,fechaHora:'15/1/2024, 12:00:00 p. m.'}]}]},
  {id:'chr-complete-4',model:'CHR',number:4,codigoLoteOperacion:'CHR-COMPLETE',createdAt:exceptionDate,updatedAt:now,tasks:[{id:'complete4',codigoLoteOperacion:'CHR-COMPLETE',ean:'EAN-COMPLETE',puesto:'PRE 1',cantidad:80,entregado:80,entregas:[{cantidad:80,fechaHora:now}]}]},
  {id:'chr-worked-dec-5',model:'CHR',number:8,codigoLoteOperacion:'CHR-DEC-5',createdAt:old,updatedAt:old,tasks:[{id:'workeddec5',codigoLoteOperacion:'CHR-DEC-5',puesto:'PRE 1',cantidad:80,entregado:10,entregas:[{cantidad:10,fechaHora:'5/12/2026, 9:15:00 a. m.'}]}]},
  {id:'chr-created-december-but-not-worked',model:'CHR',number:6,codigoLoteOperacion:'CHR-NOT-WORKED',createdAt:exceptionDate,updatedAt:old,tasks:[{id:'notworked',codigoLoteOperacion:'CHR-NOT-WORKED',puesto:'PRE 1',cantidad:80,entregado:10,entregas:[{cantidad:10,fechaHora:'15/1/2024, 12:00:00 p. m.'}]}]},
  {id:'chr-today-2',model:'CHR',number:2,updatedAt:now,tasks:[{id:'today2',puesto:'PRE 1',cantidad:80,entregado:10}]},
  {id:'chr-today-3',model:'CHR',number:3,codigoLoteOperacion:'CHR-TODAY',createdAt:now,updatedAt:now,tasks:[{id:'today3',codigoLoteOperacion:'CHR-TODAY',ean:'EAN-TODAY',puesto:'PRE 1',cantidad:80,entregado:20,entregas:[{cantidad:20,fechaHora:now}]}]},
  {id:'chr-next-4',model:'CHR',number:4,updatedAt:old,tasks:[{id:'next4',puesto:'PRE 1',cantidad:80,entregado:0}]},
  {id:'chr-old-5',model:'CHR',number:5,updatedAt:old,tasks:[{id:'old5',puesto:'PRE 1',cantidad:80,entregado:0}]},
  {id:'cr4-stale-1',model:'CR4 125',number:1,codigoLoteOperacion:'CR4-STALE',createdAt:old,updatedAt:old,tasks:[{id:'stale1',codigoLoteOperacion:'CR4-STALE',ean:'EAN-STALE',puesto:'PRE 1',cantidad:80,entregado:0}]},
  {id:'mislabeled-nkd-kk888',model:'CR4 125',number:888,codigoLoteOperacion:'KK888',createdAt:now,updatedAt:now,tasks:[{id:'nkd-kk888-snapshot',ean:'EAN-NKD-SNAPSHOT',puesto:'PRE 26',cantidad:80,entregado:20,entregas:[{cantidad:20,fechaHora:now}]}]},
  // El EAN y puesto guardados ya no coinciden con state.tasks, pero la instantánea
  // del lote conserva una entrega real de hoy y debe seguir visible.
  {id:'chr-today-stale-ean',model:'CHR',number:9,createdAt:old,updatedAt:old,tasks:[{id:'chr-stale-snapshot',ean:'EAN-RETIRED',puesto:'PRE 99',cantidad:80,entregado:15,entregas:[{cantidad:15,fechaHora:now}]}]}
 ];
 fs.writeFileSync(path.join(dataDir,'state.json'),JSON.stringify(state));
 fs.writeFileSync(path.join(dataDir,'work-lots.json'),JSON.stringify(lots));
 fs.writeFileSync(path.join(dataDir,'work-lot-selections.json'),JSON.stringify({'patinador1|CHR':{lotId:'chr-today-3',startedAt:now,updatedAt:now},'patinador2|CR4 125':{lotId:'cr4-stale-1',startedAt:old,updatedAt:old},'patinador2|CHR':{lotId:'chr-expired-0',startedAt:old,updatedAt:old}}));
 const beforeState=fs.readFileSync(path.join(dataDir,'state.json'),'utf8'),beforeLots=fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8'),beforeSelections=fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8');
 const port=await freePort(),baseUrl='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(async()=>{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1500).unref();});fs.rmSync(temp,{recursive:true,force:true});});
 await waitForHealth(baseUrl,child);
 const login=await request(baseUrl,'/api/login',{method:'POST',body:{username:'patinador1',password:'Patinador123'}});
 assert.equal(login.status,200,JSON.stringify(login.data));
 const result=await request(baseUrl,'/api/work-lots?model=CHR&username=patinador1',{token:login.data.token});
 assert.equal(result.status,200,JSON.stringify(result.data));
 assert.equal(result.data.lot.id,'chr-today-3');
 assert.deepEqual(result.data.lots.map(x=>x.id),['chr-today-2','chr-today-3','chr-next-4']);
 const adminLogin=await request(baseUrl,'/api/login',{method:'POST',body:{username:'admin',password:'Admin12345'}});
 assert.equal(adminLogin.status,200,JSON.stringify(adminLogin.data));
 const dashboard=await request(baseUrl,'/api/admin/work-lots/progress',{token:adminLogin.data.token});
 assert.equal(dashboard.status,200,JSON.stringify(dashboard.data));
 assert.deepEqual(dashboard.data.lots.map(x=>x.id),['chr-today-3','chr-complete-4','chr-today-stale-ean','mislabeled-nkd-kk888'],'Debe mostrar los lotes trabajados hoy, incluso si llegaron al 100%, y ocultar lotes de jornadas anteriores aunque tengan entregas parciales.');
 assert.ok(!dashboard.data.lots.some(x=>x.id==='cr4-stale-1'),'Una selección marcada hoy sin movimientos reales de producción no debe activar un lote antiguo.');
 assert.ok(dashboard.data.lots.some(x=>x.id==='chr-today-stale-ean'),'Un lote trabajado hoy debe permanecer visible aunque el EAN y puesto de su instantánea ya no coincidan con state.tasks.');
 const correctedModel=dashboard.data.lots.find(x=>x.id==='mislabeled-nkd-kk888');
 assert.equal(correctedModel.model,'NKD','El código de operación único debe resolver NKD aunque la ficha histórica tenga un modelo incorrecto y el EAN de la instantánea esté desactualizado.');
 assert.equal(correctedModel.codigoLoteOperacion,'KK888');
 assert.ok(correctedModel.tasks.some(task=>task.puesto==='PRE 26'),'Debe conservar la referencia visible en PRE 26 al normalizar el puesto activo PRE 026.');
 const favicon=await request(baseUrl,'/favicon.ico');
 assert.equal(favicon.status,200,'el navegador debe recibir el icono y no un 404');
 assert.match(favicon.data,/svg/i);
 assert.equal(fs.readFileSync(path.join(dataDir,'state.json'),'utf8'),beforeState,'consultar lotes visibles no debe cambiar el estado productivo');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8'),beforeLots,'ocultar lotes antiguos no debe borrar ni reescribir históricos');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8'),beforeSelections,'GET /api/work-lots no debe crear ni actualizar selecciones del patinador.');
});


test('Supervisor recibe porcentajes y Coordinación conserva el detalle de lotes',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'akt-supervisor-lot-dedup-'));
 const dataDir=path.join(temp,'data');fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(path.join(temp,'public'));
 fs.copyFileSync(path.join(repoRoot,'server.js'),path.join(temp,'server.js'));
 fs.copyFileSync(path.join(repoRoot,'public/icon.svg'),path.join(temp,'public/icon.svg'));
 const now=new Date(Date.now()-5*60*60*1000).toISOString(),old='2024-01-15T12:00:00-05:00';
 const users={
  ana:{pass:'AnaTest123',role:'Patinador',name:'Ana',puestos:['PRE 1']},
  beto:{pass:'BetoTest123',role:'Patinador',name:'Beto',puestos:['PRE 1']},
  carlos:{pass:'CarlosTest123',role:'Patinador',name:'Carlos',puestos:['PRE 1']},
  supervisor:{pass:'Supervisor123',role:'Supervisor',name:'Supervisor'},
  coordinador:{pass:'Coordinador123',role:'Coordinador',name:'Coordinador'}
 };
 const state={users,tasks:[
  {id:'active-voge-180',standardNKD:true,standardMoto:'VOGE 180',codigoLoteOperacion:'VOGE-180-HOY',ean:'VOGE-EAN',puesto:'PRE 1',cantidad:100,entregado:30},
  {id:'active-voge-80',standardNKD:true,standardMoto:'VOGE 180',codigoLoteOperacion:'VOGE-80',ean:'VOGE-EAN-80',puesto:'PRE 1',cantidad:100,entregado:10},
  {id:'active-voge-81',standardNKD:true,standardMoto:'VOGE 180',codigoLoteOperacion:'VOGE-81',ean:'VOGE-EAN-81',puesto:'PRE 1',cantidad:100,entregado:20},
  {id:'active-cr4-125',standardNKD:true,standardMoto:'CR4 125',codigoLoteOperacion:'CR4-125-HOY',ean:'CR4-EAN',puesto:'PRE 1',cantidad:200,entregado:50},
  {id:'active-cr4-legacy-date',standardNKD:true,standardMoto:'CR4 125',codigoLoteOperacion:'CR4-125-LEGACY-DATE',ean:'CR4-LEGACY-EAN',puesto:'PRE 2',cantidad:200,entregado:28}
 ]};
 const event=(id,patinador,cantidad)=>({id,patinador,cantidad,fechaHora:now});
 const duplicateTask=(id,delivered,movement)=>({id,ean:'VOGE-EAN',puesto:'PRE 1',cantidad:100,entregado:delivered,entregas:[movement]});
 const lots=[
  {id:'voge-180-copy-a',model:'VOGE 180',number:180,codigoLoteOperacion:'VOGE-180-HOY',updatedAt:now,tasks:[duplicateTask('voge-a',30,event('voge-ana-20','Ana',20))]},
  {id:'voge-180-copy-b',model:'VOGE 180',number:180,codigoLoteOperacion:'VOGE-180-HOY',updatedAt:now,tasks:[duplicateTask('voge-b',30,event('voge-beto-10','Beto',10))]},
  // Una instantánea de la misma operación con código antiguo debe consolidarse con el lote 180.
  {id:'voge-180-copy-c',model:'VOGE 180',number:180,codigoLoteOperacion:'VOGE-180-ANTIGUO',updatedAt:now,tasks:[duplicateTask('voge-c',10,event('voge-beto-10','Beto',10))]},
  // Los lotes 80 y 81 son operaciones distintas y nunca deben fusionarse.
  {id:'voge-lot-80',model:'VOGE 180',number:80,codigoLoteOperacion:'VOGE-80',updatedAt:now,tasks:[{id:'voge-80-task',ean:'VOGE-EAN-80',puesto:'PRE 1',cantidad:100,entregado:10,entregas:[event('voge-80-event','Ana',10)]}]},
  {id:'voge-lot-81',model:'VOGE 180',number:81,codigoLoteOperacion:'VOGE-81',updatedAt:now,tasks:[{id:'voge-81-task',ean:'VOGE-EAN-81',puesto:'PRE 1',cantidad:100,entregado:20,entregas:[event('voge-81-event','Beto',20)]}]},
  // El código identifica CR4 125 de forma única, aunque el EAN histórico coincida con VOGE 180.
  {id:'cr4-125-stale-ean',model:'CR4 125',number:125,codigoLoteOperacion:'CR4-125-HOY',updatedAt:now,tasks:[{id:'cr4-stale-ean-task',ean:'VOGE-EAN',puesto:'PRE 1',cantidad:200,entregado:50,entregas:[event('cr4-beto-50','Beto',50)]}]},
  // El movimiento heredado tiene fecha antigua, pero el patinador volvió a seleccionar hoy este lote pendiente.
  {id:'cr4-125-legacy-date',model:'CR4 125',number:126,codigoLoteOperacion:'CR4-125-LEGACY-DATE',updatedAt:old,tasks:[{id:'cr4-legacy-date-task',ean:'CR4-LEGACY-EAN',puesto:'PRE 2',cantidad:200,entregado:28,entregas:[{id:'cr4-legacy-28',patinador:'Carlos',cantidad:28,fechaHora:'9/12/2026, 8:00:00 a. m.'}]}]}
 ];
 fs.writeFileSync(path.join(dataDir,'state.json'),JSON.stringify(state));
 fs.writeFileSync(path.join(dataDir,'work-lots.json'),JSON.stringify(lots));
 fs.writeFileSync(path.join(dataDir,'work-lot-selections.json'),JSON.stringify({
  'ana|VOGE 180':{lotId:'voge-180-copy-a',startedAt:now,updatedAt:now},
  'beto|VOGE 180':{lotId:'voge-180-copy-b',startedAt:now,updatedAt:now},
  'carlos|CR4 125':{lotId:'cr4-125-stale-ean',startedAt:now,updatedAt:now},
  'ana|CR4 125':{lotId:'cr4-125-legacy-date',startedAt:old,updatedAt:now}
 }));
 const beforeState=fs.readFileSync(path.join(dataDir,'state.json'),'utf8');
 const beforeLots=fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8');
 const beforeSelections=fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8');
 const port=await freePort(),baseUrl='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(async()=>{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1500).unref();});fs.rmSync(temp,{recursive:true,force:true});});
 await waitForHealth(baseUrl,child);
 const login=await request(baseUrl,'/api/login',{method:'POST',body:{username:'supervisor',password:'Supervisor123'}});
 assert.equal(login.status,200,JSON.stringify(login.data));
 const dashboard=await request(baseUrl,'/api/admin/work-lots/progress',{token:login.data.token});
 assert.equal(dashboard.status,200,JSON.stringify(dashboard.data));
 const coordinatorLogin=await request(baseUrl,'/api/login',{method:'POST',body:{username:'coordinador',password:'Coordinador123'}});
 assert.equal(coordinatorLogin.status,200,JSON.stringify(coordinatorLogin.data));
 const coordinatorDashboard=await request(baseUrl,'/api/admin/work-lots/progress',{token:coordinatorLogin.data.token});
 assert.equal(coordinatorDashboard.status,200,JSON.stringify(coordinatorDashboard.data));
 assert.equal(dashboard.data.role,'Supervisor');
 assert.equal(coordinatorDashboard.data.role,'Coordinador');
 assert.ok(dashboard.data.lots.every(lot=>!Object.prototype.hasOwnProperty.call(lot,'tasks')),'La respuesta del Supervisor no debe incluir tareas ni referencias.');
 assert.ok(dashboard.data.lots.every(lot=>typeof lot.percentage==='number'&&Array.isArray(lot.patinadores)),'Supervisor debe recibir porcentajes de avance por lote y porcentajes de entrega por patinador.');
 assert.ok(coordinatorDashboard.data.lots.every(lot=>Array.isArray(lot.tasks)),'Coordinación conserva el detalle operativo autorizado.');
 assert.ok(dashboard.data.lots.every(lot=>!JSON.stringify(lot).includes('VOGE-EAN')),'La respuesta del Supervisor no debe filtrar EAN ni referencias.');
 assert.ok(dashboard.data.lots.some(lot=>lot.model==='VOGE 180'&&lot.number===80),'El lote 80 debe permanecer visible.');
 assert.ok(dashboard.data.lots.some(lot=>lot.model==='VOGE 180'&&lot.number===81),'El lote 81 debe permanecer visible y separado del 80.');
 const legacyDateLot=dashboard.data.lots.find(lot=>lot.codigoLoteOperacion==='CR4-125-LEGACY-DATE');
 assert.equal(legacyDateLot,undefined,'Una selección de hoy sin movimientos positivos de hoy no debe reactivar un lote que solo tuvo producción en una jornada anterior.');
 assert.equal(fs.readFileSync(path.join(dataDir,'state.json'),'utf8'),beforeState,'La consulta del Supervisor no debe modificar el estado.');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8'),beforeLots,'La consolidación visual no debe modificar ni borrar los lotes guardados.');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8'),beforeSelections,'La consulta no debe modificar las selecciones.');
});


test('Coordinación conserva referencias y Supervisor recibe resumen al cruzar medianoche',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'akt-nkd-selected-lot-'));
 const dataDir=path.join(temp,'data');fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(path.join(temp,'public'));
 fs.copyFileSync(path.join(repoRoot,'server.js'),path.join(temp,'server.js'));
 fs.copyFileSync(path.join(repoRoot,'public/icon.svg'),path.join(temp,'public/icon.svg'));
 const now=new Date().toISOString();
 const state={users:{
  patinador1:{pass:'Patinador123',role:'Patinador',name:'Patinador Uno',puestos:['PRE 1']},
  coordinador:{pass:'Coordinador123',role:'Coordinador',name:'Coordinador'},
  supervisor:{pass:'Supervisor123',role:'Supervisor',name:'Supervisor'}
 },tasks:[
  {id:'active-chr',standardNKD:true,standardMoto:'CHR',codigoLoteOperacion:'CHR-HOY',puesto:'PRE 1',ean:'EAN-CHR',cantidad:80,entregado:10}
 ]};
 const lot={id:'nkd-kk890',model:'NKD',number:890,codigoLoteOperacion:'KK890',createdAt:now,updatedAt:now,tasks:[
  {id:'nkd-kk890-ref',codigoLoteOperacion:'KK890',ean:'EAN-NKD-890',puesto:'PRE 1',cantidad:100,entregado:25,entregas:[{id:'kk890-event-1',patinador:'Patinador Uno',cantidad:25,fechaHora:now}]}
 ]};
 fs.writeFileSync(path.join(dataDir,'state.json'),JSON.stringify(state));
 fs.writeFileSync(path.join(dataDir,'work-lots.json'),JSON.stringify([lot]));
 fs.writeFileSync(path.join(dataDir,'work-lot-selections.json'),JSON.stringify({'patinador1|NKD':{lotId:lot.id,startedAt:new Date(Date.now()-30*60*60*1000).toISOString(),updatedAt:new Date(Date.now()-30*60*60*1000).toISOString()}}));
 const beforeState=fs.readFileSync(path.join(dataDir,'state.json'),'utf8');
 const beforeLots=fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8');
 const beforeSelections=fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8');
 const port=await freePort(),baseUrl='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(async()=>{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1500).unref();});fs.rmSync(temp,{recursive:true,force:true});});
 await waitForHealth(baseUrl,child);
 for(const [username,password,expectedRole] of [['coordinador','Coordinador123','Coordinador'],['supervisor','Supervisor123','Supervisor']]){
  const login=await request(baseUrl,'/api/login',{method:'POST',body:{username,password}});
  assert.equal(login.status,200,JSON.stringify(login.data));
  const dashboard=await request(baseUrl,'/api/admin/work-lots/progress',{token:login.data.token});
  assert.equal(dashboard.status,200,JSON.stringify(dashboard.data));
  assert.equal(dashboard.data.lots.length,1,'Debe aparecer el lote NKD 890 seleccionado durante el turno anterior aunque haya cruzado medianoche y aún no tenga entregas.');
  const visible=dashboard.data.lots[0];
  assert.equal(visible.model,'NKD');
  assert.equal(visible.number,890);
  assert.equal(visible.codigoLoteOperacion,'KK890');
  if(expectedRole==='Supervisor'){
   assert.equal(visible.tasks,undefined,'Supervisor no debe recibir referencias del lote.');
   assert.equal(typeof visible.percentage,'number','Supervisor debe recibir el porcentaje de avance del lote.');
   assert.equal(dashboard.data.soloLectura,true,'La consulta del Supervisor sigue siendo de solo lectura.');
  }else{
   assert.equal(visible.tasks.length,1,'Coordinación conserva el detalle de referencias.');
   assert.equal(visible.tasks[0].ean,'EAN-NKD-890');
  }
 }
 assert.equal(fs.readFileSync(path.join(dataDir,'state.json'),'utf8'),beforeState,'La consulta no debe modificar el estado productivo.');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8'),beforeLots,'La consulta no debe reescribir ni borrar lotes.');
 assert.equal(fs.readFileSync(path.join(dataDir,'work-lot-selections.json'),'utf8'),beforeSelections,'La consulta no debe modificar selecciones.');
});

test('GET autenticados no recrean state.json si el archivo persistente desaparece',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'akt-readonly-get-snapshot-'));
 const dataDir=path.join(temp,'data');fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(path.join(temp,'public'));
 fs.copyFileSync(path.join(repoRoot,'server.js'),path.join(temp,'server.js'));
 fs.copyFileSync(path.join(repoRoot,'public/icon.svg'),path.join(temp,'public/icon.svg'));
 const stateFile=path.join(dataDir,'state.json');
 fs.writeFileSync(stateFile,JSON.stringify({users:{
  admin:{pass:'AdminTest123',role:'Admin',name:'Administrador'},
  patinador1:{pass:'Patinador123',role:'Patinador',name:'Patinador Uno',puestos:['PRE 1']}
 },tasks:[]}));
 fs.writeFileSync(path.join(dataDir,'work-lots.json'),'[]');
 fs.writeFileSync(path.join(dataDir,'work-lot-selections.json'),'{}');
 const port=await freePort(),baseUrl='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(async()=>{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1500).unref();});fs.rmSync(temp,{recursive:true,force:true});});
 await waitForHealth(baseUrl,child);
 const admin=await request(baseUrl,'/api/login',{method:'POST',body:{username:'admin',password:'AdminTest123'}});
 const skater=await request(baseUrl,'/api/login',{method:'POST',body:{username:'patinador1',password:'Patinador123'}});
 assert.equal(admin.status,200,JSON.stringify(admin.data));assert.equal(skater.status,200,JSON.stringify(skater.data));
 fs.unlinkSync(stateFile);
 const reads=[
  ['/api/work-lots/overview?model=CHR',admin.data.token],
  ['/api/admin/work-lots/progress',admin.data.token],
  ['/api/admin/reference-photos/diagnostic',admin.data.token],
  ['/api/work-lots?model=CHR&username=patinador1',skater.data.token]
 ];
 for(const [route,token] of reads){
  const result=await request(baseUrl,route,{token});
  assert.notEqual(result.status,200,route+' no debe responder con un estado recreado.');
  assert.equal(fs.existsSync(stateFile),false,route+' no debe crear un state.json nuevo al fallar la lectura.');
 }
});
