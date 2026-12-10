(function(){
'use strict';
var styleId='aktProductionDashboardStyles';
if(!document.getElementById(styleId)){
 var style=document.createElement('style');style.id=styleId;
 style.textContent=[
  '.akt-intel-dashboard{display:grid;gap:16px;color:#17243a}',
  '.akt-intel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}',
  '.akt-intel-head h2{margin:0 0 5px;font-size:22px}.akt-intel-head p{margin:0;color:#64748b;font-size:13px}',
  '.akt-intel-filters{display:flex;gap:10px;flex-wrap:wrap}.akt-intel-filters label{font-size:12px;color:#64748b;min-width:145px}.akt-intel-filters select{margin-top:4px;padding:9px 10px;border:1px solid #d6deea;border-radius:10px;background:#fff;color:#17243a}',
  '.akt-intel-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}',
  '.akt-intel-kpi,.akt-intel-card{background:#fff;border:1px solid #e1e8f1;border-radius:14px;padding:14px;box-shadow:0 4px 16px rgba(20,45,80,.045)}',
  '.akt-intel-kpi span{display:block;color:#64748b;font-size:11px;font-weight:700;letter-spacing:.06em}.akt-intel-kpi strong{display:block;margin-top:6px;font-size:27px;line-height:1.1;color:#102b50}',
  '.akt-intel-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.9fr);gap:12px}',
  '.akt-intel-card h3{font-size:15px;margin:0 0 12px;color:#1d3556}.akt-intel-donut-wrap{display:flex;align-items:center;gap:16px;min-height:140px}',
  '.akt-intel-donut{width:116px;height:116px;flex:0 0 116px;border-radius:50%;display:grid;place-items:center;position:relative}.akt-intel-donut:after{content:\"\";position:absolute;inset:13px;background:#fff;border-radius:50%}.akt-intel-donut strong{z-index:1;font-size:23px;color:#102b50}',
  '.akt-intel-legend{display:grid;gap:8px;font-size:13px;color:#475569}.akt-intel-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;background:#0d9488}.akt-intel-dot.pending{background:#dbe3ed}',
  '.akt-intel-bars{display:grid;gap:11px}.akt-intel-barrow{display:grid;grid-template-columns:minmax(90px,1fr) minmax(100px,2fr) 48px;align-items:center;gap:9px;font-size:12px}.akt-intel-barlabel{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#475569}.akt-intel-track{height:10px;background:#edf1f6;border-radius:20px;overflow:hidden}.akt-intel-fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#0d9488,#2563eb)}.akt-intel-value{text-align:right;font-weight:800;color:#17365d;font-variant-numeric:tabular-nums}',
  '.akt-intel-tablewrap{overflow:auto}.akt-intel-table{width:100%;border-collapse:collapse;min-width:440px;font-size:13px}.akt-intel-table th,.akt-intel-table td{padding:10px 9px;border-bottom:1px solid #edf1f5;text-align:left}.akt-intel-table th{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}.akt-intel-table td:last-child,.akt-intel-table th:last-child{text-align:right;font-weight:800}',
  '.akt-intel-refresh{width:auto!important;padding:8px 12px!important;font-size:12px!important;background:#eef4fb!important;color:#17365d!important;border:1px solid #d8e2ee!important}',
  '.akt-intel-empty{padding:20px;text-align:center;color:#64748b;background:#f8fafc;border:1px dashed #d5deea;border-radius:12px}',
  '@media(max-width:680px){.akt-intel-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.akt-intel-kpi{padding:10px}.akt-intel-kpi strong{font-size:21px}.akt-intel-grid{grid-template-columns:1fr}.akt-intel-barrow{grid-template-columns:minmax(78px,1fr) minmax(80px,1.5fr) 42px}.akt-intel-donut-wrap{justify-content:center}}',
  '@media(max-width:390px){.akt-intel-kpi strong{font-size:18px}.akt-intel-kpi span{font-size:9px}}'
 ].join('');
 document.head.appendChild(style);
}
var originalRender=window.renderProgresoPatinadores;
var selectedModel='Todos',selectedLot='Todos';
function esc(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function clamp(value){return Math.max(0,Math.min(100,Number(value)||0));}
function fmt(value){return Number(value||0).toLocaleString('es-CO',{maximumFractionDigits:1});}
function donut(value){
 var p=clamp(value);
 return '<div class="akt-intel-donut" style="background:conic-gradient(#0d9488 0 '+p+'%,#dbe3ed '+p+'% 100%)"><strong>'+fmt(p)+'%</strong></div>';
}
function barRows(rows){
 if(!rows.length)return '<div class="akt-intel-empty">No hay porcentajes disponibles para este filtro.</div>';
 return '<div class="akt-intel-bars">'+rows.map(function(row){
  var p=clamp(row.percentage);
  return '<div class="akt-intel-barrow"><div class="akt-intel-barlabel" title="'+esc(row.label)+'">'+esc(row.label)+'</div><div class="akt-intel-track"><div class="akt-intel-fill" style="width:'+p+'%"></div></div><div class="akt-intel-value">'+fmt(p)+'%</div></div>';
 }).join('')+'</div>';
}
function tableRows(rows,headers){
 return '<div class="akt-intel-tablewrap"><table class="akt-intel-table"><thead><tr>'+headers.map(function(x){return '<th>'+esc(x)+'</th>';}).join('')+'</tr></thead><tbody>'+
 (rows.length?rows.map(function(row){return '<tr>'+row.map(function(cell){return '<td>'+cell+'</td>';}).join('')+'</tr>';}).join(''):'<tr><td colspan="'+headers.length+'" class="muted">No hay datos para mostrar.</td></tr>')+
 '</tbody></table></div>';
}
function buildLimitedDashboard(){
 var panel=document.getElementById('patinadorProgressPanel'),box=document.getElementById('patinadorProgressAdmin');
 if(!panel||!box||!window.current && typeof current==='undefined')return;
 var role=current&&current.role;
 if(role!=='Supervisor'&&role!=='Coordinador')return;
 var appView=document.getElementById('appView');
 if(appView){
  appView.classList.add('akt-limited-view');
  if(!document.getElementById('aktIntelLimitedRoleStyle')){
   var limitedStyle=document.createElement('style');limitedStyle.id='aktIntelLimitedRoleStyle';
   limitedStyle.textContent='#appView.akt-limited-view> :not(#patinadorProgressPanel){display:none!important}#appView.akt-limited-view>#patinadorProgressPanel{display:block!important;margin-top:14px}';
   document.head.appendChild(limitedStyle);
  }
 }
 panel.classList.remove('hidden');
 var source=Array.isArray(skaterWorkLotProgress)?skaterWorkLotProgress:[];
 if(skaterWorkLotProgress===null&&!skaterWorkLotProgressLoading&&!skaterWorkLotProgressError){box.innerHTML='<p class="notice">Consultando porcentajes reales de producción…</p>';cargarDatosProgresoPatinadores();return;}
 if(skaterWorkLotProgressLoading){box.innerHTML='<p class="notice">Consultando porcentajes reales de producción…</p>';return;}
 if(skaterWorkLotProgressError){box.innerHTML='<p class="error">'+esc(skaterWorkLotProgressError)+'</p><button type="button" class="secondary" id="aktIntelRetry">Reintentar</button>';var retry=document.getElementById('aktIntelRetry');if(retry)retry.onclick=function(){cargarDatosProgresoPatinadores(true);};return;}
 if(source.length&&!source.every(function(lot){return lot&&Array.isArray(lot.skaters)&&typeof lot.percentage==='number';})){
  box.innerHTML='<p class="error">El servidor no entregó un resumen protegido de porcentajes. No se mostrarán detalles de producción.</p>';return;
 }
 var models=Array.from(new Set(source.map(function(x){return String(x.model||'').trim();}).filter(Boolean))).sort();
 if(selectedModel!=='Todos'&&models.indexOf(selectedModel)<0)selectedModel='Todos';
 var filteredByModel=source.filter(function(x){return selectedModel==='Todos'||String(x.model||'')===selectedModel;});
 var codes=Array.from(new Set(filteredByModel.map(function(x){return String(x.code||'').trim();}).filter(Boolean))).sort();
 if(selectedLot!=='Todos'&&codes.indexOf(selectedLot)<0)selectedLot='Todos';
 var filtered=filteredByModel.filter(function(x){return selectedLot==='Todos'||String(x.code||'').trim()===selectedLot;});
 var skaterRows=[];
 filtered.forEach(function(lot){(Array.isArray(lot.skaters)?lot.skaters:[]).forEach(function(person){skaterRows.push({name:String(person.name||'Patinador'),model:String(lot.model||''),lot:String(lot.code||('Lote '+(lot.number||''))),percentage:clamp(person.percentage)});});});
 skaterRows.sort(function(a,b){return a.percentage-b.percentage||a.name.localeCompare(b.name,'es');});
 var bySkater=new Map();
 skaterRows.forEach(function(row){if(!bySkater.has(row.name))bySkater.set(row.name,[]);bySkater.get(row.name).push(row.percentage);});
 var skaterAverages=Array.from(bySkater.entries()).map(function(entry){var vals=entry[1];return {label:entry[0],percentage:vals.reduce(function(a,b){return a+b;},0)/vals.length};}).sort(function(a,b){return a.percentage-b.percentage;});
 var avg=filtered.length?filtered.reduce(function(sum,lot){return sum+clamp(lot.percentage);},0)/filtered.length:0;
 var lotBars=filtered.map(function(lot){return {label:String(lot.model||'Modelo')+' · '+String(lot.code||('Lote '+(lot.number||''))),percentage:lot.percentage};}).sort(function(a,b){return a.percentage-b.percentage;});
 var lotTable=filtered.map(function(lot){return [esc(lot.model||'—'),esc(lot.code||('Lote '+(lot.number||'—'))),'<b>'+fmt(clamp(lot.percentage))+'%</b>'];});
 var personTable=skaterRows.map(function(row){return [esc(row.name),esc(row.model),esc(row.lot),'<b>'+fmt(row.percentage)+'%</b>'];});
 box.innerHTML='<div class="akt-intel-dashboard">'+
  '<div class="akt-intel-head"><div><h2>Inteligencia de producción</h2><p>Indicadores de avance y entrega · Consulta por lote y modelo</p></div><button type="button" class="akt-intel-refresh" id="aktIntelRefresh">↻ Actualizar</button></div>'+
  '<div class="akt-intel-filters"><label>Modelo<select id="aktIntelModel"><option>Todos</option>'+models.map(function(m){return '<option'+(m===selectedModel?' selected':'')+'>'+esc(m)+'</option>';}).join('')+'</select></label><label>Lote<select id="aktIntelLot"><option>Todos</option>'+codes.map(function(c){return '<option'+(c===selectedLot?' selected':'')+'>'+esc(c)+'</option>';}).join('')+'</select></label></div>'+
  '<div class="akt-intel-kpis"><div class="akt-intel-kpi"><span>LOTES ACTIVOS</span><strong>'+filtered.length+'</strong></div><div class="akt-intel-kpi"><span>AVANCE PROMEDIO</span><strong>'+fmt(avg)+'%</strong></div><div class="akt-intel-kpi"><span>PATINADORES</span><strong>'+bySkater.size+'</strong></div></div>'+
  (filtered.length?'<div class="akt-intel-grid"><section class="akt-intel-card"><h3>Entregado vs. pendiente</h3><div class="akt-intel-donut-wrap">'+donut(avg)+'<div class="akt-intel-legend"><div><i class="akt-intel-dot"></i>Avance '+fmt(avg)+'%</div><div><i class="akt-intel-dot pending"></i>Pendiente '+fmt(100-avg)+'%</div></div></div></section><section class="akt-intel-card"><h3>Avance por lote</h3>'+barRows(lotBars)+'</section></div>'+
  '<section class="akt-intel-card"><h3>Avance promedio por patinador</h3>'+barRows(skaterAverages)+'</section>'+
  '<section class="akt-intel-card"><h3>Comparativo de lotes</h3>'+tableRows(lotTable,['Modelo','Lote','Avance'])+'</section>'+
  '<section class="akt-intel-card"><h3>Entrega por patinador</h3>'+tableRows(personTable,['Patinador','Modelo','Lote','Entrega'])+'</section>':
  '<div class="akt-intel-empty">No hay lotes activos para mostrar en este momento.</div>')+
  '</div>';
 var modelSelect=document.getElementById('aktIntelModel'),lotSelect=document.getElementById('aktIntelLot'),refresh=document.getElementById('aktIntelRefresh');
 if(modelSelect)modelSelect.onchange=function(){selectedModel=this.value;selectedLot='Todos';buildLimitedDashboard();};
 if(lotSelect)lotSelect.onchange=function(){selectedLot=this.value;buildLimitedDashboard();};
 if(refresh)refresh.onclick=function(){cargarDatosProgresoPatinadores(true);};
}
function buildAdminDashboard(){
 var box=document.getElementById('patinadorProgressAdmin');
 if(!box||!Array.isArray(skaterWorkLotProgress))return;
 if(!skaterWorkLotProgress.length){
  var previous=box.querySelector('.akt-admin-intel-injected');if(previous)previous.remove();
  var empty=document.createElement('div');empty.className='akt-admin-intel-injected';
  empty.innerHTML='<section class="akt-intel-dashboard akt-intel-card" style="margin-bottom:14px"><div class="akt-intel-head"><div><h2>Inteligencia de producción</h2><p>Tablero gerencial · avance por lote y entrega por patinador</p></div><button type="button" class="akt-intel-refresh" id="aktAdminIntelRefresh">↻ Actualizar</button></div><div class="akt-intel-empty" style="margin-top:14px">No hay lotes activos disponibles en este entorno de pruebas. Para mostrar porcentajes reales se necesita cargar una copia de solo lectura de los lotes activos.</div></section>';
  box.insertBefore(empty,box.firstChild);
  var emptyRefresh=document.getElementById('aktAdminIntelRefresh');if(emptyRefresh)emptyRefresh.onclick=function(){cargarDatosProgresoPatinadores(true);};
  return;
 }
 var allLots=skaterWorkLotProgress.filter(function(lot){return lot&&Array.isArray(lot.tasks);}).map(function(lot){
  var total=0,delivered=0;
  lot.tasks.forEach(function(task){
   var target=typeof unidadesObjetivoEstandar==='function'?Number(unidadesObjetivoEstandar(task)):(function(t){var lot=Number(t.lote)||0,qty=Number(t.cantidad)||0,cap=Number(t.cantidadCanasta)||0,baskets=Number(t.numCanastas)||0,unit=Number(t.cantidadUnidad)||0;if(t.continuidadDeTareaId)return Math.max(0,qty);if(lot>1)return lot;if(qty>1)return qty;if(cap>0&&baskets>0)return cap*baskets;return unit>0?unit:(lot>0?lot:(cap>0?cap:qty));})(task);
   target=Math.max(0,target||0);total+=target;delivered+=Math.min(target,Math.max(0,Number(task.entregado)||0));
  });
  return {model:String(lot.model||'Modelo'),code:String(lot.codigoLoteOperacion||('Lote '+(lot.number||''))),number:lot.number,label:String(lot.model||'Modelo')+' · '+String(lot.codigoLoteOperacion||('Lote '+(lot.number||''))),percentage:total?100*delivered/total:0,total:total,delivered:delivered};
 });
 var rows=Array.from(box.querySelectorAll('table tbody tr')).map(function(tr){
  var cells=Array.from(tr.querySelectorAll('td')).map(function(td){return td.textContent.trim();});
  if(cells.length<4)return null;
  var match=(cells[cells.length-1]||'').match(/(\d+(?:[.,]\d+)?)\s*%/);
  if(!match)return null;
  return {label:cells[0]+' · '+cells[1]+' / '+cells[2],percentage:Number(match[1].replace(',','.'))};
 }).filter(Boolean);
 var models=Array.from(new Set(allLots.map(function(lot){return lot.model;}))).sort();
 if(models.indexOf(selectedModel)<0)selectedModel='Todos';
 var modelLots=allLots.filter(function(lot){return selectedModel==='Todos'||lot.model===selectedModel;});
 var codes=Array.from(new Set(modelLots.map(function(lot){return lot.code;}))).sort();
 if(codes.indexOf(selectedLot)<0)selectedLot='Todos';
 var lots=modelLots.filter(function(lot){return selectedLot==='Todos'||lot.code===selectedLot;});
 var filteredRows=rows.filter(function(row){
  var label=String(row.label||'');
  return (selectedModel==='Todos'||label.indexOf(selectedModel)>=0)&&(selectedLot==='Todos'||label.indexOf(selectedLot)>=0);
 });
 var total=lots.reduce(function(sum,x){return sum+x.total;},0),delivered=lots.reduce(function(sum,x){return sum+x.delivered;},0),avg=total?100*delivered/total:0;
 var lotTable=lots.map(function(lot){return [esc(lot.model),esc(lot.code),'<b>'+fmt(lot.percentage)+'%</b>'];});
 var skaterTable=filteredRows.map(function(row){return [esc(row.label),'<b>'+fmt(row.percentage)+'%</b>'];});
 var html='<section class="akt-intel-dashboard akt-intel-card" style="margin-bottom:14px"><div class="akt-intel-head"><div><h2>Inteligencia de producción</h2><p>Vista gerencial de lotes activos y cumplimiento por patinador</p></div><button type="button" class="akt-intel-refresh" id="aktAdminIntelRefresh">↻ Actualizar</button></div>'+
  '<div class="akt-intel-filters" style="margin-top:12px"><label>Modelo<select id="aktAdminIntelModel"><option>Todos</option>'+models.map(function(m){return '<option'+(m===selectedModel?' selected':'')+'>'+esc(m)+'</option>';}).join('')+'</select></label><label>Lote<select id="aktAdminIntelLot"><option>Todos</option>'+codes.map(function(c){return '<option'+(c===selectedLot?' selected':'')+'>'+esc(c)+'</option>';}).join('')+'</select></label></div>'+
  '<div class="akt-intel-kpis" style="margin-top:14px"><div class="akt-intel-kpi"><span>LOTES ACTIVOS</span><strong>'+lots.length+'</strong></div><div class="akt-intel-kpi"><span>AVANCE GLOBAL</span><strong>'+fmt(avg)+'%</strong></div><div class="akt-intel-kpi"><span>UNIDADES ENTREGADAS</span><strong>'+fmt(delivered)+'</strong></div></div>'+
  '<div class="akt-intel-grid" style="margin-top:12px"><section class="akt-intel-card"><h3>Entregado vs. pendiente</h3><div class="akt-intel-donut-wrap">'+donut(avg)+'<div class="akt-intel-legend"><div><i class="akt-intel-dot"></i>Entregado '+fmt(avg)+'%</div><div><i class="akt-intel-dot pending"></i>Pendiente '+fmt(100-avg)+'%</div></div></div></section><section class="akt-intel-card"><h3>Avance por lote</h3>'+barRows(lots)+'</section></div>'+
  '<section class="akt-intel-card" style="margin-top:12px"><h3>Comparativo por patinador</h3>'+barRows(filteredRows)+'</section>'+
  '<section class="akt-intel-card" style="margin-top:12px"><h3>Tabla de lotes activos</h3>'+tableRows(lotTable,['Modelo','Lote','Avance'])+'</section>'+
  '<section class="akt-intel-card" style="margin-top:12px"><h3>Tabla comparativa de patinadores</h3>'+tableRows(skaterTable,['Patinador / lote','Entrega'])+'</section></section>';
 var old=box.querySelector('.akt-admin-intel-injected');if(old)old.remove();
 var wrapper=document.createElement('div');wrapper.className='akt-admin-intel-injected';wrapper.innerHTML=html;box.insertBefore(wrapper,box.firstChild);
 var btn=document.getElementById('aktAdminIntelRefresh');if(btn)btn.onclick=function(){cargarDatosProgresoPatinadores(true);};
 var modelSelect=document.getElementById('aktAdminIntelModel'),lotSelect=document.getElementById('aktAdminIntelLot');
 if(modelSelect)modelSelect.onchange=function(){selectedModel=this.value;selectedLot='Todos';buildAdminDashboard();};
 if(lotSelect)lotSelect.onchange=function(){selectedLot=this.value;buildAdminDashboard();};
}
if(typeof originalRender==='function'){
 window.renderProgresoPatinadores=function(){
  if(typeof current!=='undefined'&&current&&(current.role==='Supervisor'||current.role==='Coordinador')){buildLimitedDashboard();return;}
  originalRender();
  if(typeof current!=='undefined'&&current&&current.role==='Admin')buildAdminDashboard();
 };
}
})();