'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const handle = require('../lib/desempaque-360');

function fixture(tasks = []) {
  const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'desempaque360-'));
  const sessions = new Map([
    ['leader-token', { username: 'lider', expires: Date.now() + 60000 }],
    ['super-token', { username: 'supervisor', expires: Date.now() + 60000 }],
    ['coord-token', { username: 'coordinador', expires: Date.now() + 60000 }],
    ['admin-token', { username: 'admin', expires: Date.now() + 60000 }],
  ]);
  const users = {
    lider: { role: 'LiderDesempaque', name: 'Líder' },
    supervisor: { role: 'Supervisor', name: 'Supervisor' },
    coordinador: { role: 'Coordinador', name: 'Coordinador' },
    admin: { role: 'Admin', name: 'Administrador' },
  };
  const ctx = {
    DATA_DIR, sessions,
    authorized(req) {
      const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
      const session = sessions.get(token);
      return !!session && session.expires > Date.now();
    },
    readStateSnapshot() { return { users, tasks }; },
  };
  return { DATA_DIR, ctx };
}
function request(ctx, { method = 'GET', url = '/api/desempaque-360/overview', token = 'leader-token', body } = {}) {
  const req = new EventEmitter();
  req.method = method; req.url = url;
  req.headers = { authorization: 'Bearer ' + token };
  const result = {};
  const res = {
    writeHead(status, headers) { result.status = status; result.headers = headers; },
    end(data) { result.body = data ? JSON.parse(data) : null; },
  };
  const handled = handle(req, res, ctx);
  if (body !== undefined) {
    req.emit('data', Buffer.from(JSON.stringify(body)));
    req.emit('end');
  }
  return new Promise(resolve => setImmediate(() => resolve({ handled, ...result })));
}
const base = (action, station, requestId, extra = {}) => ({
  action, station, requestId, shiftType: 'night', operatingDate: '2026-12-16', ...extra,
});

test('líder puede registrar el ciclo completo; el turno noche conserva la fecha operativa al cruzar medianoche', async t => {
  const { DATA_DIR, ctx } = fixture();
  t.after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));
  const created = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('request-pallet', 1, 'request-night-000001', { model: 'NKD', pallet: 'EST-001' }) });
  assert.equal(created.status, 200);
  const op = created.body.operation;
  assert.equal(op.shiftId, 'Noche:2026-12-16');
  assert.equal(op.status, 'waiting_warehouse');

  const received = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('receive-pallet', 1, 'receive-night-000001', { operationId: op.id }) });
  assert.equal(received.status, 200);
  const started = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('start-unpack', 1, 'start-night-000001', { operationId: op.id, worker: 'Operario 1' }) });
  assert.equal(started.status, 200);
  const paused = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('pause', 1, 'pause-night-000001', { operationId: op.id, reason: 'Cambio de herramienta' }) });
  assert.equal(paused.status, 200);
  const resumed = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('resume', 1, 'resume-night-000001', { operationId: op.id }) });
  assert.equal(resumed.status, 200);
  const closed = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('close', 1, 'close-night-000001', { operationId: op.id, expectedUnits: 10, receivedUnits: 9 }) });
  assert.equal(closed.status, 200);
  assert.equal(closed.body.operation.status, 'closed');
  assert.equal(closed.body.operation.shiftId, 'Noche:2026-12-16');
  assert.equal(closed.body.operation.quality.shortage, 1);
  assert.equal(closed.body.operation.events.length, 6);
});

test('reintento idempotente no duplica solicitud y un puesto no admite dos operaciones abiertas', async t => {
  const { DATA_DIR, ctx } = fixture();
  t.after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));
  const body = base('request-pallet', 2, 'request-night-000002', { model: 'CHR', pallet: 'EST-002' });
  const first = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body });
  const retry = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body });
  const conflict = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', body: base('request-pallet', 2, 'request-night-000003', { model: 'NKD', pallet: 'EST-003' }) });
  assert.equal(first.status, 200);
  assert.equal(retry.body.duplicate, true);
  assert.equal(conflict.status, 409);
});

test('Supervisor consulta pero no puede registrar; no existe ruta de borrado', async t => {
  const { DATA_DIR, ctx } = fixture();
  t.after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));
  const view = await request(ctx, { token: 'super-token' });
  assert.equal(view.status, 200);
  assert.equal(view.handled, true);
  assert.equal(view.body.canWrite, false);
  const denied = await request(ctx, { method: 'POST', url: '/api/desempaque-360/events', token: 'super-token', body: base('request-pallet', 3, 'request-night-000004', { model: 'NKD', pallet: 'EST-004' }) });
  assert.equal(denied.status, 403);
  const deletion = await request(ctx, { method: 'DELETE', url: '/api/desempaque-360/events' });
  assert.equal(deletion.status, 404);
});

test('catálogo de referencias es de solo lectura y CHR identifica por número aunque no tenga EAN', async t => {
  const tasks = [
    { id:'chr-ref-1', standardNKD:true, standardMoto:'CHR', numeroReferencia:'125', ean:'', producto:'Referencia CHR', puesto:'PRE 22', cantidad:4 },
    { id:'nkd-ref-1', standardNKD:true, standardMoto:'NKD', ean:'770123', producto:'Referencia NKD', puesto:'PRE 01', cantidad:8 },
  ];
  const { DATA_DIR, ctx } = fixture(tasks);
  t.after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));
  const chrDir = path.join(DATA_DIR, 'reference-photos', 'chr');
  fs.mkdirSync(chrDir, { recursive:true });
  fs.writeFileSync(path.join(chrDir,'manifest.json'), JSON.stringify({ items:{
    '125|pre 22': { numeroReferencia:'125', ean:'', puesto:'PRE 22', photos:[{ file:'a'.repeat(40)+'.webp', alt:'Foto CHR' }] }
  }}));
  const chr = await request(ctx, { url:'/api/desempaque-360/references?model=CHR' });
  assert.equal(chr.status,200);
  assert.equal(chr.handled,true);
  assert.equal(chr.body.references.length,1);
  assert.equal(chr.body.references[0].referenceNumber,'125');
  assert.equal(chr.body.references[0].photos.length,0); // EAN vacío: conservar referencia, no inventar asociación fotográfica.
  const nkd = await request(ctx, { url:'/api/desempaque-360/references?model=NKD' });
  assert.equal(nkd.body.references.length,1);
  assert.equal(nkd.body.references[0].ean,'770123');
  const invalid = await request(ctx, { url:'/api/desempaque-360/references?model=MODEL-X' });
  assert.equal(invalid.status,400);
});


test('Admin importa catálogo aislado y las referencias devuelven cantidades estándar y fotos asociadas', async t => {
  const { DATA_DIR, ctx } = fixture();
  t.after(() => fs.rmSync(DATA_DIR, { recursive:true, force:true }));
  const catalog = { version:1, source:'Prueba AKT', models:{
    'NKD':[{id:'nkd:1:pre01',ean:'7701234567890',referenceNumber:'',description:'Referencia NKD',station:'Pre01',expectedUnits:600}],
    'CR4 125':[{id:'cr4125:1:pre01',ean:'7701234567891',referenceNumber:'',description:'Referencia CR4 125',station:'Pre01',expectedUnits:270}],
    'CR4 150':[{id:'cr4150:1:pre01',ean:'7701234567892',referenceNumber:'',description:'Referencia CR4 150',station:'Pre01',expectedUnits:110}],
    'XRS-180':[{id:'xrs:1:pre01',ean:'7701234567893',referenceNumber:'',description:'Referencia XRS',station:'Pre01',expectedUnits:62}],
    'CHR':[{id:'chr:1:pre01',ean:'',referenceNumber:'1',description:'Referencia CHR sin EAN',station:'Pre01',expectedUnits:300}]
  }};
  const denied=await request(ctx,{method:'POST',url:'/api/desempaque-360/catalog',token:'coord-token',body:catalog});
  assert.equal(denied.status,403);
  const imported=await request(ctx,{method:'POST',url:'/api/desempaque-360/catalog',token:'admin-token',body:catalog});
  assert.equal(imported.status,200);
  assert.equal(imported.body.models['XRS-180'],1);
  const chr=await request(ctx,{url:'/api/desempaque-360/references?model=CHR'});
  assert.equal(chr.status,200);
  assert.equal(chr.body.references.length,1);
  assert.equal(chr.body.references[0].expectedUnits,300);
  assert.equal(chr.body.references[0].ean,'');
  const nkd=await request(ctx,{url:'/api/desempaque-360/references?model=NKD'});
  assert.equal(nkd.body.references[0].expectedUnits,600);
  const invalid={...catalog,models:{...catalog.models,NKD:[{...catalog.models.NKD[0],expectedUnits:0}]}};
  const rejected=await request(ctx,{method:'POST',url:'/api/desempaque-360/catalog',token:'admin-token',body:invalid});
  assert.equal(rejected.status,400);
  const retained=await request(ctx,{url:'/api/desempaque-360/references?model=NKD'});
  assert.equal(retained.body.references[0].expectedUnits,600);
});

test('Coordinación corrige una operación cerrada dejando intacto el evento original y registrando auditoría', async t => {
  const { DATA_DIR, ctx } = fixture();
  t.after(() => fs.rmSync(DATA_DIR, { recursive:true, force:true }));
  const baseUrl='/api/desempaque-360/events';
  const created=await request(ctx,{method:'POST',url:baseUrl,body:base('request-pallet',4,'request-correct-0001',{model:'NKD',pallet:'EST-004'})});
  const op=created.body.operation;
  await request(ctx,{method:'POST',url:baseUrl,body:base('receive-pallet',4,'receive-correct-001',{operationId:op.id})});
  await request(ctx,{method:'POST',url:baseUrl,body:base('start-unpack',4,'start-correct-00001',{operationId:op.id,worker:'Operario A'})});
  const closed=await request(ctx,{method:'POST',url:baseUrl,body:base('close',4,'close-correct-0001',{operationId:op.id,expectedUnits:10,receivedUnits:8})});
  assert.equal(closed.status,200);
  const correction=await request(ctx,{method:'POST',url:baseUrl,token:'coord-token',body:base('correct',4,'correct-audit-0001',{operationId:op.id,reason:'Verificación del documento original',changes:{quality:{expectedUnits:12,receivedUnits:8,observations:'Conteo corregido'}}})});
  assert.equal(correction.status,200);
  assert.equal(correction.body.operation.quality.shortage,4);
  const closeEvent=correction.body.operation.events.find(event=>event.action==='close');
  const correctionEvent=correction.body.operation.events.find(event=>event.action==='correct');
  assert.equal(closeEvent.details.quality.expectedUnits,10);
  assert.equal(correctionEvent.details.reason,'Verificación del documento original');
  assert.equal(correctionEvent.details.before.quality.expectedUnits,10);
  assert.equal(correctionEvent.details.after.quality.expectedUnits,12);
  const denied=await request(ctx,{method:'POST',url:baseUrl,token:'super-token',body:base('correct',4,'correct-denied-0001',{operationId:op.id,reason:'No autorizado',changes:{worker:'Otro'}})});
  assert.equal(denied.status,403);
});


test('cierre valida y conserva cantidades por referencia contra el catálogo del modelo', async t => {
  const tasks = [
    { id:'nk-001', standardNKD:true, standardMoto:'NKD', numeroReferencia:'A-01', ean:'770001', producto:'Pastilla de freno', puesto:'PRE 01', cantidad:6 },
    { id:'nk-002', standardNKD:true, standardMoto:'NKD', numeroReferencia:'A-02', ean:'770002', producto:'Cable de clutch', puesto:'PRE 02', cantidad:4 },
  ];
  const { DATA_DIR, ctx } = fixture(tasks);
  t.after(() => fs.rmSync(DATA_DIR, { recursive:true, force:true }));
  const route='/api/desempaque-360/events';
  const created=await request(ctx,{method:'POST',url:route,body:base('request-pallet',5,'request-lines-0001',{model:'NKD',pallet:'EST-LINEAS-01'})});
  const op=created.body.operation;
  await request(ctx,{method:'POST',url:route,body:base('receive-pallet',5,'receive-lines-001',{operationId:op.id})});
  await request(ctx,{method:'POST',url:route,body:base('start-unpack',5,'start-lines-00001',{operationId:op.id,worker:'Operario B'})});
  const lines=[
    {referenceId:'nk-001',expectedUnits:6,receivedUnits:5,damage:'Una unidad golpeada',observations:'Caja abierta'},
    {referenceId:'nk-002',expectedUnits:4,receivedUnits:4,damage:'',observations:''}
  ];
  const closed=await request(ctx,{method:'POST',url:route,body:base('close',5,'close-lines-00001',{operationId:op.id,expectedUnits:10,receivedUnits:9,referenceLines:lines})});
  assert.equal(closed.status,200);
  assert.equal(closed.body.operation.quality.referenceLines.length,2);
  assert.equal(closed.body.operation.quality.referenceLines[0].shortage,1);
  assert.equal(closed.body.operation.quality.referenceLines[0].damage,'Una unidad golpeada');
  assert.equal(closed.body.operation.quality.shortage,1);
});

test('cierre por referencia rechaza cantidades que no coinciden con estándar o total', async t => {
  const tasks=[{id:'nk-003',standardNKD:true,standardMoto:'NKD',numeroReferencia:'A-03',producto:'Filtro',puesto:'PRE 03',cantidad:3}];
  const { DATA_DIR, ctx }=fixture(tasks);
  t.after(()=>fs.rmSync(DATA_DIR,{recursive:true,force:true}));
  const route='/api/desempaque-360/events';
  const created=await request(ctx,{method:'POST',url:route,body:base('request-pallet',6,'request-lines-0002',{model:'NKD',pallet:'EST-LINEAS-02'})});
  const op=created.body.operation;
  await request(ctx,{method:'POST',url:route,body:base('receive-pallet',6,'receive-lines-002',{operationId:op.id})});
  await request(ctx,{method:'POST',url:route,body:base('start-unpack',6,'start-lines-00002',{operationId:op.id,worker:'Operario C'})});
  const invalid=await request(ctx,{method:'POST',url:route,body:base('close',6,'close-lines-00002',{operationId:op.id,expectedUnits:3,receivedUnits:2,referenceLines:[{referenceId:'nk-003',expectedUnits:4,receivedUnits:2}]})});
  assert.equal(invalid.status,400);
  const overview=await request(ctx);
  assert.equal(overview.body.operations[0].status,'unpacking');
});
