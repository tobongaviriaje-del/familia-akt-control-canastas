'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MODELS = ['NKD', 'CR4 125', 'CR4 150', 'XRS-180', 'CHR'];
const STATIONS = 8;
const WRITERS = new Set(['Admin', 'Coordinador', 'LiderDesempaque']);
const READERS = new Set([...WRITERS, 'Supervisor', 'Numerario']);

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readStore(file) {
  if (!fs.existsSync(file)) return { version: 1, operations: [], audit: [] };
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!value || value.version !== 1 || !Array.isArray(value.operations) || !Array.isArray(value.audit)) {
    throw new Error('El archivo de DESEMPAQUE 360 no tiene una estructura válida; se bloqueó la operación.');
  }
  return value;
}
function writeStore(file, store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
function nowIso() { return new Date().toISOString(); }
function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(value + 'T12:00:00Z')); }
function publicOperation(op) { return op; }

module.exports = function handleDesempaque360(req, res, ctx) {
  const url = new URL(req.url || '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/desempaque-360/')) return false;
  const token = String(req.headers.authorization || '').startsWith('Bearer ') ? String(req.headers.authorization).slice(7) : '';
  const session = ctx.sessions.get(token);
  if (!ctx.authorized(req) || !session) { json(res, 401, { ok: false, error: 'Sesión vencida. Ingresa nuevamente.' }); return true; }
  let state;
  try { state = ctx.readStateSnapshot(); } catch (error) { json(res, 503, { ok: false, error: 'No se pudo validar el perfil de acceso.' }); return true; }
  const user = state.users && state.users[session.username];
  const role = user && user.role;
  if (!user || !READERS.has(role)) { json(res, 403, { ok: false, error: 'Este perfil no tiene acceso a DESEMPAQUE 360.' }); return true; }
  const canWrite = WRITERS.has(role);
  const file = path.join(ctx.DATA_DIR, 'desempaque-360', 'operations.json');
  let store;
  try { store = readStore(file); } catch (error) { json(res, 503, { ok: false, error: error.message }); return true; }

  const photoMatch = url.pathname.match(/^\/api\/desempaque-360\/reference-photo\/(nkd|cr4125|cr4150|xrs180|chr)\/([a-f0-9]{40}\.webp)$/i);
  if (req.method === 'GET' && photoMatch) {
    const photoPath = path.join(ctx.DATA_DIR, 'reference-photos', photoMatch[1].toLowerCase(), photoMatch[2]);
    fs.readFile(photoPath, (error, data) => {
      if (error) return json(res, 404, { ok:false, error:'Fotografía no encontrada.' });
      res.writeHead(200, { 'Content-Type':'image/webp', 'Cache-Control':'private, max-age=86400' });
      res.end(data);
    });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/desempaque-360/overview') {
    const operations = store.operations.filter(x => !url.searchParams.get('status') || x.status === url.searchParams.get('status'));
    return json(res, 200, { ok: true, role, canWrite, stations: Array.from({ length: STATIONS }, (_, i) => {
      const operation = operations.find(x => x.station === i + 1 && x.status !== 'closed');
      return { station: i + 1, operation: operation ? publicOperation(operation) : null };
    }), operations: operations.slice(-250).reverse(), models: MODELS });
  }
  if (req.method === 'POST' && url.pathname === '/api/desempaque-360/catalog') {
    if (role !== 'Admin') { json(res, 403, { ok:false, error:'Solo el administrador puede importar el catálogo de demostración.' }); return true; }
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 8 * 1024 * 1024) req.destroy(); });
    req.on('end', () => {
      try {
        const body = JSON.parse(raw || '{}');
        if (body.version !== 1 || !body.models || typeof body.models !== 'object') throw new Error('El archivo de catálogo no tiene la versión o estructura esperada.');
        const normalized = {};
        for (const model of MODELS) {
          const rows = body.models[model];
          if (!Array.isArray(rows) || !rows.length || rows.length > 500) throw new Error('Faltan referencias o hay demasiadas filas para '+model+'.');
          const ids = new Set();
          normalized[model] = rows.map((row, index) => {
            const id = String(row.id || '').trim(), ean = String(row.ean || '').trim(), description = String(row.description || '').trim(), station = String(row.station || '').trim(), expectedUnits = Number(row.expectedUnits), referenceNumber = String(row.referenceNumber || '').trim();
            if (!id || id.length > 180 || ids.has(id)) throw new Error('Identificador vacío o duplicado en '+model+' (fila '+(index+1)+').');
            ids.add(id);
            if (!description || description.length > 240 || !station || station.length > 80) throw new Error('Descripción o puesto inválido en '+model+' (fila '+(index+1)+').');
            if (ean && !/^\d{5,20}$/.test(ean)) throw new Error('EAN inválido en '+model+' (fila '+(index+1)+').');
            if (!ean && model !== 'CHR' && model !== 'CR4 150') throw new Error('Falta EAN en '+model+' (fila '+(index+1)+').');
            if (model === 'CHR' && !/^\d+$/.test(referenceNumber)) throw new Error('CHR requiere número de referencia en cada fila.');
            if (!Number.isSafeInteger(expectedUnits) || expectedUnits < 1 || expectedUnits > 1000000) throw new Error('Cantidad esperada inválida en '+model+' (fila '+(index+1)+').');
            return { id, ean, referenceNumber, description, station, expectedUnits };
          });
        }
        const catalogFile = path.join(ctx.DATA_DIR, 'desempaque-360', 'catalog.json');
        fs.mkdirSync(path.dirname(catalogFile), { recursive:true });
        const temp = catalogFile + '.tmp';
        fs.writeFileSync(temp, JSON.stringify({ version:1, importedAt:nowIso(), source:String(body.source||'AKT catalog'), models:normalized, notes:body.notes||{} }, null, 2), { mode:0o600 });
        fs.renameSync(temp, catalogFile);
        return json(res, 200, { ok:true, models:Object.fromEntries(Object.entries(normalized).map(([name,rows])=>[name,rows.length])), message:'Catálogo independiente importado en el almacenamiento de DESEMPAQUE 360.' });
      } catch (error) { return json(res, 400, { ok:false, error:error.message || 'No se pudo importar el catálogo.' }); }
    });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/desempaque-360/references') {
    const requested = String(url.searchParams.get('model') || '').trim().toUpperCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
    const aliases = { 'NKD':'NKD', 'CR4 125':'CR4 125', 'CR4 150':'CR4 150', 'XRS 180':'XRS-180', 'CHR':'CHR' };
    const model = aliases[requested];
    if (!model) return json(res, 400, { ok:false, error:'Modelo no válido.' });
    const modelKey = { 'NKD':'nkd', 'CR4 125':'cr4125', 'CR4 150':'cr4150', 'XRS-180':'xrs180', 'CHR':'chr' }[model];
    const normPos = value => {
      const v=String(value||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
      let match=v.match(/^pre\s*0*(\d+)$/); if(match)return 'pre '+Number(match[1]);
      match=v.match(/^0*(\d+)\s*(derecho|izquierdo)$/); if(match)return match[2]+' '+Number(match[1]);
      match=v.match(/^(derecho|izquierdo|final(?: de linea)?)\s*0*(\d+)$/);
      if(match)return (match[1].startsWith('final')?'final':match[1])+' '+Number(match[2]);
      return v;
    };
    const normEan = value => String(value||'').trim().replace(/\s+/g,'').toUpperCase();
    const normNum = value => { const match=String(value||'').trim().match(/\d+/); return match?String(Number(match[0])):''; };
    const dir=path.join(ctx.DATA_DIR,'reference-photos',modelKey);
    let manifest={items:{}};
    try { manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')); } catch (_) {}
    const manifestItems=manifest&&manifest.items&&typeof manifest.items==='object'?Object.values(manifest.items):[];
    const catalogFile=path.join(ctx.DATA_DIR,'desempaque-360','catalog.json');
    let importedCatalog=null;
    try { importedCatalog=JSON.parse(fs.readFileSync(catalogFile,'utf8')); } catch (_) {}
    if (importedCatalog && importedCatalog.version===1 && importedCatalog.models && Array.isArray(importedCatalog.models[model])) {
      const references=importedCatalog.models[model].map(ref=>{
        const ean=normEan(ref.ean), number=normNum(ref.referenceNumber), position=normPos(ref.station);
        const item=modelKey==='chr'
          ? (ean ? manifestItems.find(x=>normEan(x.ean)===ean && normPos(x.puesto)===position) : manifestItems.find(x=>normNum(x.numeroReferencia)===number && normPos(x.puesto)===position))
          : (ean ? manifestItems.find(x=>normEan(x.ean)===ean && normPos(x.puesto)===position) : null);
        const photos=(item&&Array.isArray(item.photos)?item.photos:[]).filter(ph=>ph&&/^[a-f0-9]{40}\.webp$/i.test(String(ph.file||''))).map(ph=>({
          url:'/api/desempaque-360/reference-photo/'+modelKey+'/'+ph.file,
          alt:String(ph.alt||ref.description||'Foto de referencia')
        }));
        return { id:String(ref.id), model, referenceNumber:String(ref.referenceNumber||''), ean:String(ref.ean||''), description:String(ref.description), station:String(ref.station), expectedUnits:Number(ref.expectedUnits), photos };
      });
      return json(res,200,{ok:true,model,source:'catalogo-importado',references});
    }
    const matches = task => {
      const raw=String(task.standardMoto||task.modelo||task.modeloMoto||(task.standardNKD?'NKD':'')).trim().toUpperCase().replace(/[-_]/g,' ').replace(/\s+/g,' ');
      return (task.standardNKD||task.continuidadDeTareaId) && raw===requested;
    };
    const references=new Map();
    for (const task of (Array.isArray(state.tasks)?state.tasks:[]).filter(matches)) {
      const ean=normEan(task.ean), number=normNum(task.numeroReferencia), position=normPos(task.puesto);
      const item=modelKey==='chr'
        ? manifestItems.find(x=>normNum(x.numeroReferencia)===number && normPos(x.puesto)===position)
        : manifestItems.find(x=>normEan(x.ean)===ean && normPos(x.puesto)===position);
      const photos=(item&&Array.isArray(item.photos)?item.photos:[]).filter(ph=>ph&&/^[a-f0-9]{40}\.webp$/i.test(String(ph.file||''))).map(ph=>({
        url:'/api/desempaque-360/reference-photo/'+modelKey+'/'+ph.file,
        alt:String(ph.alt||task.producto||'Foto de referencia')
      }));
      const identity=[modelKey,modelKey==='chr'?(number||String(task.producto||'')):(ean||number||String(task.producto||'')),position].join('|');
      if (!references.has(identity)) references.set(identity,{
        id:String(task.id||identity),model,referenceNumber:String(task.numeroReferencia||''),
        ean:String(task.ean||''),description:String(task.producto||task.referencia||'Referencia sin descripción'),
        station:String(task.puesto||''),expectedUnits:Number(task.cantidad||task.lote||task.cantidadUnidad||0)||0,
        photos
      });
    }
    return json(res,200,{ok:true,model,references:[...references.values()]});
  }

  if (req.method !== 'POST' || url.pathname !== '/api/desempaque-360/events') {
    json(res, 404, { ok: false, error: 'Ruta de DESEMPAQUE 360 no encontrada.' }); return true;
  }
  if (!canWrite) { json(res, 403, { ok: false, error: 'Perfil de consulta: no puedes registrar ni modificar operaciones.' }); return true; }
  let raw = '';
  req.on('data', chunk => { raw += chunk; if (raw.length > 1000000) req.destroy(); });
  req.on('end', () => {
    try {
      store = readStore(file); // Releer al finalizar la recepción para no sobrescribir eventos concurrentes del mismo proceso.
      const body = JSON.parse(raw || '{}');
      const action = String(body.action || '');
      const requestId = String(body.requestId || '');
      if (!/^[A-Za-z0-9_-]{12,100}$/.test(requestId)) return json(res, 400, { ok: false, error: 'Cada registro requiere un identificador único de solicitud.' });
      const duplicate = store.audit.find(x => x.requestId === requestId);
      if (duplicate) return json(res, 200, { ok: true, duplicate: true, operation: store.operations.find(x => x.id === duplicate.operationId) || null });
      const station = Number(body.station);
      if (!Number.isInteger(station) || station < 1 || station > STATIONS) return json(res, 400, { ok: false, error: 'Selecciona un puesto entre 1 y 8.' });
      const shiftType = body.shiftType === 'night' ? 'Noche' : body.shiftType === 'day' ? 'Día' : '';
      const operatingDate = String(body.operatingDate || '');
      if (!shiftType || !validDate(operatingDate)) return json(res, 400, { ok: false, error: 'Indica turno Día/Noche y fecha operativa válida.' });
      const shiftId = shiftType + ':' + operatingDate;
      const timestamp = nowIso();
      let operation = body.operationId ? store.operations.find(x => x.id === String(body.operationId)) : null;
      if (body.operationId && !operation) return json(res, 404, { ok: false, error: 'No se encontró la operación indicada.' });
      if (operation && operation.station !== station) return json(res, 409, { ok: false, error: 'La operación no corresponde al puesto seleccionado.' });
      const occupied = action === 'correct' ? null : store.operations.find(x => x.station === station && x.status !== 'closed' && (!operation || x.id !== operation.id));
      if (occupied) return json(res, 409, { ok: false, error: 'El puesto ya tiene una operación abierta. Cierra o continúa esa operación.' });
      const event = { id: crypto.randomUUID(), action, at: timestamp, actor: session.username, actorName: user.name || session.username, role, station, shiftId, shiftType, operatingDate, details: {} };

      if (action === 'request-pallet') {
        if (operation) return json(res, 409, { ok: false, error: 'Esta operación ya existe.' });
        const model = String(body.model || '');
        const pallet = String(body.pallet || '').trim().slice(0, 80);
        if (!MODELS.includes(model) || !pallet) return json(res, 400, { ok: false, error: 'Selecciona un modelo válido e indica el número de estiba.' });
        operation = { id: crypto.randomUUID(), station, model, pallet, worker: '', status: 'waiting_warehouse', shiftId, shiftType, operatingDate, requestedAt: timestamp, deliveredAt: null, startedAt: null, closedAt: null, events: [], quality: null };
        event.operationId = operation.id; event.details = { model, pallet };
        store.operations.push(operation);
      } else {
        if (!operation || (operation.status === 'closed' && action !== 'correct')) return json(res, 409, { ok: false, error: 'No hay una operación abierta para este puesto.' });
        if (operation.shiftId !== shiftId) return json(res, 409, { ok: false, error: 'La operación pertenece a otro turno/fecha operativa. Conserva su turno original para cerrarla.' });
        event.operationId = operation.id;
        if (action === 'correct') {
          if (!['Admin', 'Coordinador'].includes(role)) return json(res, 403, { ok:false, error:'Solo Coordinación o Administración pueden corregir operaciones.' });
          const reason=String(body.reason||'').trim().slice(0,500);
          const changes=body.changes;
          if (!reason || !changes || typeof changes!=='object' || Array.isArray(changes)) return json(res,400,{ok:false,error:'Indica el motivo y los campos que deben corregirse.'});
          const allowed=['worker','pallet','quality'];
          if (!Object.keys(changes).length || Object.keys(changes).some(key=>!allowed.includes(key))) return json(res,400,{ok:false,error:'La corrección contiene campos no permitidos.'});
          const before={},after={};
          if (Object.prototype.hasOwnProperty.call(changes,'worker')) {
            const value=String(changes.worker||'').trim().slice(0,100);
            if (!value) return json(res,400,{ok:false,error:'El trabajador corregido no puede quedar vacío.'});
            before.worker=operation.worker; after.worker=value; operation.worker=value;
          }
          if (Object.prototype.hasOwnProperty.call(changes,'pallet')) {
            const value=String(changes.pallet||'').trim().slice(0,80);
            if (!value) return json(res,400,{ok:false,error:'El número de estiba corregido no puede quedar vacío.'});
            before.pallet=operation.pallet; after.pallet=value; operation.pallet=value;
          }
          if (Object.prototype.hasOwnProperty.call(changes,'quality')) {
            const incoming=changes.quality;
            if (!incoming || typeof incoming!=='object' || Array.isArray(incoming)) return json(res,400,{ok:false,error:'Los datos de calidad corregidos no son válidos.'});
            const current=operation.quality||{expectedUnits:0,receivedUnits:0,shortage:0,excess:0,damage:'',observations:''};
            const expected=Object.prototype.hasOwnProperty.call(incoming,'expectedUnits')?Number(incoming.expectedUnits):Number(current.expectedUnits);
            const received=Object.prototype.hasOwnProperty.call(incoming,'receivedUnits')?Number(incoming.receivedUnits):Number(current.receivedUnits);
            if (!Number.isFinite(expected)||!Number.isFinite(received)||expected<0||received<0||expected>1000000||received>1000000) return json(res,400,{ok:false,error:'Las cantidades corregidas deben ser válidas.'});
            const next={expectedUnits:expected,receivedUnits:received,shortage:Math.max(0,expected-received),excess:Math.max(0,received-expected),damage:Object.prototype.hasOwnProperty.call(incoming,'damage')?String(incoming.damage||'').trim().slice(0,1000):String(current.damage||''),observations:Object.prototype.hasOwnProperty.call(incoming,'observations')?String(incoming.observations||'').trim().slice(0,2000):String(current.observations||'')};
            before.quality={...current}; after.quality=next; operation.quality=next;
          }
          if (JSON.stringify(before)===JSON.stringify(after)) return json(res,400,{ok:false,error:'La corrección no cambia ningún dato.'});
          event.details={reason,before,after};
        } else if (action === 'receive-pallet') {
          if (operation.status !== 'waiting_warehouse') return json(res, 409, { ok: false, error: 'La estiba no está pendiente de recepción.' });
          operation.deliveredAt = timestamp; operation.status = 'received';
        } else if (action === 'start-unpack') {
          const worker = String(body.worker || '').trim().slice(0, 100);
          if (operation.status !== 'received' || !worker) return json(res, 409, { ok: false, error: 'Confirma la recepción y asigna el trabajador antes de iniciar.' });
          operation.worker = worker; operation.startedAt = timestamp; operation.status = 'unpacking'; event.details.worker = worker;
        } else if (action === 'pause') {
          const reason = String(body.reason || '').trim().slice(0, 300);
          if (operation.status !== 'unpacking' || !reason) return json(res, 400, { ok: false, error: 'Solo se puede pausar un desempaque activo e indicando el motivo.' });
          operation.status = 'paused'; event.details.reason = reason;
        } else if (action === 'resume') {
          if (operation.status !== 'paused') return json(res, 409, { ok: false, error: 'La operación no está pausada.' });
          operation.status = 'unpacking';
        } else if (action === 'close') {
          if (!['unpacking', 'paused'].includes(operation.status)) return json(res, 409, { ok: false, error: 'La operación debe estar iniciada para poder cerrarse.' });
          const expected = Number(body.expectedUnits), received = Number(body.receivedUnits);
          if (!Number.isFinite(expected) || !Number.isFinite(received) || expected < 0 || received < 0 || expected > 1000000 || received > 1000000) return json(res, 400, { ok: false, error: 'Registra cantidades esperadas y recibidas válidas.' });
          let referenceLines = [];
          if (body.referenceLines !== undefined) {
            if (!Array.isArray(body.referenceLines) || !body.referenceLines.length || body.referenceLines.length > 500) return json(res, 400, { ok:false, error:'El detalle por referencia está vacío o supera el límite permitido.' });
            const modelName = operation.model.toUpperCase().replace(/[-_]/g,' ').replace(/\s+/g,' ');
            const catalogTasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(task => {
              const rawModel = String(task.standardMoto || task.modelo || task.modeloMoto || (task.standardNKD ? 'NKD' : '')).trim().toUpperCase().replace(/[-_]/g,' ').replace(/\s+/g,' ');
              return (task.standardNKD || task.continuidadDeTareaId) && rawModel === modelName;
            });
            const seen = new Set();
            for (const line of body.referenceLines) {
              if (!line || typeof line !== 'object' || Array.isArray(line)) return json(res,400,{ok:false,error:'Una línea de referencia no es válida.'});
              const refId=String(line.referenceId||'');
              if (!refId || seen.has(refId)) return json(res,400,{ok:false,error:'Hay referencias vacías o repetidas en el cierre.'});
              seen.add(refId);
              const task=catalogTasks.find(item=>String(item.id||'')===refId);
              if (!task) return json(res,400,{ok:false,error:'Una referencia no pertenece al catálogo del modelo de esta estiba.'});
              const expectedLine=Number(task.cantidad||task.lote||task.cantidadUnidad||0)||0;
              const suppliedExpected=Number(line.expectedUnits), receivedLine=Number(line.receivedUnits);
              if (!Number.isInteger(suppliedExpected)||!Number.isInteger(receivedLine)||suppliedExpected!==expectedLine||receivedLine<0||receivedLine>1000000) return json(res,400,{ok:false,error:'Las cantidades por referencia no coinciden con el estándar o no son válidas.'});
              referenceLines.push({
                referenceId:refId, referenceNumber:String(task.numeroReferencia||''), ean:String(task.ean||''),
                description:String(task.producto||task.referencia||'Referencia sin descripción'),
                station:String(task.puesto||''), expectedUnits:expectedLine, receivedUnits:receivedLine,
                shortage:Math.max(0,expectedLine-receivedLine), excess:Math.max(0,receivedLine-expectedLine),
                damage:String(line.damage||'').trim().slice(0,500), observations:String(line.observations||'').trim().slice(0,1000)
              });
            }
            const lineExpected=referenceLines.reduce((sum,line)=>sum+line.expectedUnits,0);
            const lineReceived=referenceLines.reduce((sum,line)=>sum+line.receivedUnits,0);
            if (lineExpected!==expected || lineReceived!==received) return json(res,400,{ok:false,error:'Los totales deben coincidir con la suma del detalle por referencia.'});
          }
          operation.quality = { expectedUnits: expected, receivedUnits: received, shortage: Math.max(0, expected - received), excess: Math.max(0, received - expected), damage: String(body.damage || '').trim().slice(0, 1000), observations: String(body.observations || '').trim().slice(0, 2000), referenceLines };
          operation.closedAt = timestamp; operation.status = 'closed';
          event.details = { quality: operation.quality };
        } else return json(res, 400, { ok: false, error: 'Evento no reconocido.' });
      }
      event.operationId = operation.id;
      operation.events.push(event);
      store.audit.push({ ...event, requestId });
      writeStore(file, store);
      return json(res, 200, { ok: true, operation: publicOperation(operation) });
    } catch (error) {
      console.error('DESEMPAQUE 360: no se pudo registrar el evento:', error.message);
      return json(res, 400, { ok: false, error: 'No se pudo procesar el registro. No se aplicaron cambios.' });
    }
  });
  return true;
};
