'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const repoRoot=path.resolve(__dirname,'..');
async function freePort(){const probe=net.createServer();await new Promise((resolve,reject)=>probe.listen(0,'127.0.0.1',resolve).once('error',reject));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));return port;}
async function waitForHealth(url,child){const deadline=Date.now()+8000;while(Date.now()<deadline){if(child.exitCode!==null)throw new Error('El servidor terminó antes de iniciar.');try{if((await fetch(url+'/health')).ok)return;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}throw new Error('El servidor no respondió /health.');}
async function request(baseUrl,route,{token,method='GET',body}={}){const headers={};if(token)headers.Authorization='Bearer '+token;if(body!==undefined)headers['Content-Type']='application/json';const response=await fetch(baseUrl+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}return {status:response.status,data};}
test('cerrar turno y jornada conserva el mismo lote y todo su avance; cierre repetido es idempotente',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'akt-shift-continuity-'));const dataDir=path.join(temp,'data');fs.mkdirSync(dataDir,{recursive:true});fs.mkdirSync(path.join(temp,'public'));
 fs.copyFileSync(path.join(repoRoot,'server.js'),path.join(temp,'server.js'));
 const partial={id:'lot-ref-1',standardNKD:true,standardMoto:'CHR',ean:'770000000001',producto:'Referencia CHR',puesto:'PRE 1',cantidad:100,lote:100,entregado:35,estado:'Parcial',entregas:[{id:'delivery-1',cantidad:35,patinador:'Patinador Uno',fechaHora:'4/12/2026, 8:00 a. m.'}],canastasEntregadas:2,confirmacionesCanastas:[{cantidad:2,unidades:35,fechaHora:'4/12/2026, 8:00 a. m.'}],correcciones:[]};
 const complete={id:'lot-ref-2',standardNKD:true,standardMoto:'CHR',ean:'770000000002',producto:'Referencia CHR completa',puesto:'PRE 2',cantidad:50,lote:50,entregado:50,estado:'Entregada',entregas:[{id:'delivery-2',cantidad:50,patinador:'Patinador Dos'}],canastasEntregadas:1,confirmacionesCanastas:[{cantidad:1,unidades:50}],correcciones:[]};
 const finished={id:'lot-ref-3',standardNKD:true,standardMoto:'CHR',ean:'770000000003',producto:'Referencia lote terminado',puesto:'PRE 3',cantidad:25,lote:25,entregado:25,estado:'Entregada',entregas:[{id:'delivery-4',cantidad:25,patinador:'Patinador Uno'}],canastasEntregadas:1,confirmacionesCanastas:[{cantidad:1,unidades:25}],correcciones:[],codigoLoteOperacion:'KK712'};
 const state={users:{admin:{pass:'AdminTest123',role:'Admin',name:'Administrador'},patinadoruno:{passDia:'PatinadorTest123',role:'Patinador',name:'Patinador Uno',puestos:['PRE 1']},patinadordos:{passDia:'PatinadorTest456',role:'Patinador',name:'Patinador Dos',puestos:['PRE 3']}},tasks:[{...partial,codigoLoteOperacion:'KK711'},{...complete,codigoLoteOperacion:'KK711'},finished],tareasArchivadas:[]};
 const oldDate='2026-12-04T08:00:00.000Z';
 fs.writeFileSync(path.join(dataDir,'work-lots.json'),JSON.stringify([{id:'lot-chr-1',model:'CHR',number:1,codigoLoteOperacion:'KK711',createdAt:oldDate,updatedAt:oldDate,tasks:[{...partial,codigoLoteOperacion:'KK711'},{...complete,codigoLoteOperacion:'KK711'}]},{id:'lot-chr-2',model:'CHR',number:2,codigoLoteOperacion:'KK712',createdAt:oldDate,updatedAt:oldDate,completedAt:oldDate,tasks:[finished]}]));
 fs.writeFileSync(path.join(dataDir,'work-lot-selections.json'),JSON.stringify({'patinadoruno|CHR':{lotId:'lot-chr-1',updatedAt:oldDate,startedAt:oldDate},'patinadordos|CHR':{lotId:'lot-chr-2',updatedAt:oldDate,startedAt:oldDate}}));
 const statePath=path.join(dataDir,'state.json');fs.writeFileSync(statePath,JSON.stringify(state));
 const port=await freePort(),baseUrl='http://127.0.0.1:'+port;const child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 t.after(async()=>{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(resolve,1500).unref();});fs.rmSync(temp,{recursive:true,force:true});});
 await waitForHealth(baseUrl,child);
 const login=await request(baseUrl,'/api/login',{method:'POST',body:{username:'admin',password:'AdminTest123'}});assert.equal(login.status,200);const token=login.data.token;
 const before=JSON.parse(fs.readFileSync(statePath,'utf8'));
 const closeShift=await request(baseUrl,'/api/jornada/continuar-pendientes',{token,method:'POST',body:{usuario:'Administrador'}});
 assert.equal(closeShift.status,200,JSON.stringify(closeShift.data));assert.equal(closeShift.data.pendingCount,1);assert.equal(closeShift.data.pendingUnits,65);
 let after=JSON.parse(fs.readFileSync(statePath,'utf8'));
 assert.deepEqual(after.tasks,before.tasks,'Cerrar turno debe preservar tareas, IDs, cantidades, entregas, canastas y correcciones exactamente.');
 assert.equal(after.tasks[0].entregado,35);assert.equal(after.tasks[0].cantidad,100);assert.equal(after.tasks[0].id,'lot-ref-1');assert.equal(after.tasks[1].entregado,50);
 assert.equal(after.turnosCerrados.length,1);assert.ok(after.ultimoCierreTurno.archivo);
 const historyDir=path.join(dataDir,'history');let historyFiles=fs.readdirSync(historyDir).filter(name=>name.endsWith('.json'));assert.equal(historyFiles.length,1,'El primer cierre debe crear una copia histórica independiente.');const firstSnapshot=JSON.parse(fs.readFileSync(path.join(historyDir,historyFiles[0]),'utf8'));assert.deepEqual(firstSnapshot.tasks,before.tasks,'El archivo histórico debe conservar exactamente las tareas y movimientos originales.');assert.ok(firstSnapshot.archiveId,'Cada archivo debe tener un identificador único de archivo.');
 const progressAfterNight=await request(baseUrl,'/api/admin/work-lots/progress',{token});
 assert.equal(progressAfterNight.status,200,JSON.stringify(progressAfterNight.data));
 assert.equal(progressAfterNight.data.lots.length,1,'el lote parcial con producción del 4 de diciembre debe seguir visible hasta completar, aunque no tenga movimientos hoy.');
 assert.equal(progressAfterNight.data.lots[0].id,'lot-chr-1','La excepción del 4 de diciembre conserva el lote pendiente en el tablero.');
 assert.ok(JSON.parse(fs.readFileSync(path.join(dataDir,'work-lots.json'),'utf8')).some(lot=>lot.id==='lot-chr-1'),'Ocultar el lote no debe borrar su registro histórico ni su continuidad.');
 assert.equal(progressAfterNight.data.lots.some(lot=>lot.id==='lot-chr-2'),false,'un lote completamente terminado no debe aparecer en el tablero activo.');
 const repeated=await request(baseUrl,'/api/jornada/continuar-pendientes',{token,method:'POST',body:{usuario:'Administrador'}});
 assert.equal(repeated.status,409,'No debe duplicar el cierre si no hubo movimientos nuevos.');
 // Simular entregas nuevas del siguiente turno sin cambiar la identidad del lote.
 after.tasks[0].entregado=40;after.tasks[0].entregas.push({id:'delivery-3',cantidad:5,patinador:'Patinador Noche'});after.tasks[0].estado='Parcial';
 fs.writeFileSync(statePath,JSON.stringify(after));
 const closeDay=await request(baseUrl,'/api/jornada/cerrar',{token,method:'POST',body:{confirmacion:'CERRAR JORNADA',usuario:'Administrador'}});
 assert.equal(closeDay.status,200,JSON.stringify(closeDay.data));assert.equal(closeDay.data.remainingCount,3);
 const finalState=JSON.parse(fs.readFileSync(statePath,'utf8'));
 assert.equal(finalState.tasks[0].id,'lot-ref-1');assert.equal(finalState.tasks[0].entregado,40);assert.equal(finalState.tasks[0].cantidad,100);
 assert.equal(finalState.tasks[0].entregas.length,2);assert.equal(finalState.tasks[0].canastasEntregadas,2);assert.equal(finalState.tasks[1].entregado,50);assert.equal(finalState.tasks[2].entregado,25,'el lote completado conserva su registro sin volver a producción activa.');
 historyFiles=fs.readdirSync(historyDir).filter(name=>name.endsWith('.json'));assert.equal(historyFiles.length,2,'Cada cierre con movimientos nuevos debe conservar su propia versión histórica.');assert.equal(new Set(historyFiles).size,2,'Los cierres nunca deben sobrescribir archivos anteriores.');const snapshots=historyFiles.map(name=>JSON.parse(fs.readFileSync(path.join(historyDir,name),'utf8')));assert.equal(new Set(snapshots.map(snapshot=>snapshot.archiveId)).size,2,'Cada versión debe tener un identificador de archivo distinto.');assert.ok(snapshots.some(snapshot=>snapshot.tasks[0].entregado===35),'Debe conservarse la versión del primer cierre.');assert.ok(snapshots.some(snapshot=>snapshot.tasks[0].entregado===40),'Debe conservarse la versión posterior con el nuevo movimiento.');
 const repeatedDay=await request(baseUrl,'/api/jornada/cerrar',{token,method:'POST',body:{confirmacion:'CERRAR JORNADA',usuario:'Administrador'}});
 assert.equal(repeatedDay.status,409,'El cierre de jornada tampoco debe archivar repetidamente sin cambios.');
});
