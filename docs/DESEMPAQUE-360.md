# DESEMPAQUE 360 — AKT MOTOS

## Alcance aprobado
- Módulo independiente dentro de Familia AKT; no reemplazar la aplicación actual.
- Una tablet operada por el líder de desempaque para controlar ocho puestos.
- Cuatro computadores: dos coordinadores con permisos de administración operativa; dos supervisores y un numerario con permisos de consulta.
- El líder registra solicitud a bodega, entrega física, inicio de desempaque y finalización.
- Medición separada de espera de bodega, desempaque efectivo, pausas/esperas internas y tiempo total.
- Confirmación de mercancía completa: cantidades y referencias esperadas/recibidas, faltantes, sobrantes, daños y observaciones. No declarar completa una estiba con diferencias sin resolver o documentar.
- Historial íntegro y auditoría de modificaciones. No borrar registros históricos.

## Flujo por estiba
1. Crear solicitud: requestedAt, líder y puesto previsto.
2. Registrar entrega de bodega: warehouseDeliveredAt; calcular espera de bodega.
3. Asignar trabajador y puesto; iniciar unpackingStartedAt.
4. Registrar pausas con categoría, inicio, fin y responsable; distinguir tiempo activo de improductivo.
5. Finalizar unpackingFinishedAt; registrar checklist, cantidades y novedades.
6. Calcular warehouseWaitMs, activeUnpackingMs, downtimeMs y totalElapsedMs; conservar timestamps originales.

## Roles
- LiderDesempaque: operar tablet; registrar solicitud/entrega/inicio/pausa/finalización y verificación.
- Coordinador: administrar operaciones y correcciones auditadas.
- Supervisor: solo lectura de indicadores e incidencias.
- Numerario: mismo alcance de lectura del Supervisor.
- Admin: administración global y asignación de cuentas.

## Reglas técnicas y de seguridad
- Persistencia central en servidor/base de datos; nunca usar localStorage como fuente oficial.
- Autorización por rol validada en servidor en cada endpoint.
- Una operación activa por puesto; timestamps generados por servidor; bloqueo/versionado para evitar dobles cierres.
- Mantener el módulo aislado de state.tasks, entregas, lotes y cálculos existentes.
- Pruebas para roles, cronómetros simultáneos, pausas, idempotencia, concurrencia y auditoría.
- No desplegar a producción ni cambiar el servicio activo hasta verificar almacenamiento persistente, copias de seguridad y compatibilidad con la app actual.

## Estado inicial
Se creó la rama feature/desempaque-360 y un prototipo visual independiente. El prototipo muestra datos ficticios y no escribe datos reales. Siguientes pasos: integrar endpoints persistentes y autenticación/roles, conectar la interfaz y ejecutar pruebas antes de solicitar despliegue.


## Catálogo de motos y referencias
Modelos identificados en la aplicación AKT existente:
- NKD
- CR4 125
- CR4 150
- XRS-180
- CHR

La pantalla de desempaque debe filtrar las referencias por el modelo seleccionado y leer el estándar vigente del catálogo ya guardado en Familia AKT (incluidos código/identificador, descripción, EAN cuando aplique, cantidades objetivo y puesto). No crear una segunda lista manual que se desincronice. Para CHR, conservar las referencias identificadas por número de referencia incluso cuando el EAN esté vacío o sea 0. Conservar las fotos de referencias y sus asociaciones actuales; no ocultarlas ni eliminarlas como optimización. Mostrar una foto asociada cuando la referencia la tenga.

El prototipo incorpora selectores visuales de modelo y referencia; el selector de referencias queda pendiente de conectarse al catálogo real y por ahora no inventa referencias.


## Medición por turno: día y noche
- Toda operación debe quedar asociada explícitamente al turno Día o Noche.
- Medir y presentar por separado solicitudes, estibas recibidas, estibas terminadas, espera de bodega, tiempo activo de desempaque, pausas, tiempo total, productividad y novedades/calidad.
- Permitir comparar Día vs. Noche por fecha operativa, puesto, trabajador y modelo.
- Los límites horarios de cada turno deben ser configurables por administración; no fijar horas sin confirmación de AKT.
- Si el turno Noche cruza la medianoche, la operación conserva el turno Noche y la fecha operativa de inicio del turno; no se parte en dos días calendario.
- Guardar turno, fecha operativa y timestamps del servidor en cada evento. Los coordinadores pueden corregir una asignación de turno solo con motivo y auditoría.
- Los cierres deben mostrar resumen independiente de cada turno y pendientes transferidos al siguiente turno.

## Primera integración técnica (rama de desarrollo)
- El módulo usa rutas aisladas `/api/desempaque-360/overview` y `/api/desempaque-360/events`; no modifica los endpoints de producción existentes.
- Los eventos se guardan en `DATA_DIR/desempaque-360/operations.json`, separados del estado de Control de Canastas. Escritura atómica, identificador idempotente por solicitud y bitácora de eventos.
- La sesión se valida con el inicio de sesión existente. Roles habilitados: Admin, Coordinador y LiderDesempaque para registrar; Supervisor y Numerario solo consultan.
- El administrador puede crear cuentas con los roles Numerario y LiderDesempaque desde la gestión de usuarios existente. Las contraseñas siguen el mecanismo de autenticación actual de AKT.
- El líder registra solicitud, recepción, inicio, pausas, reanudación y cierre. Las cantidades esperadas/recibidas, faltantes, sobrantes, daños y observaciones quedan asociadas al cierre.
- La interfaz ya consulta los ocho puestos desde el servidor y calcula resúmenes Día/Noche a partir de operaciones cerradas. No usa cifras de muestra.
- Las operaciones conservan `shiftId = turno + fecha operativa`; los eventos posteriores deben usar el turno y fecha originales, incluso si la operación cruza medianoche.
- La integración del catálogo real de referencias y fotos AKT todavía está pendiente. El selector de referencia no debe tratarse como funcional hasta completar esa conexión.
- Esta primera capa usa almacenamiento JSON persistente aislado y está pensada para una sola instancia del servicio. Antes de producción se debe validar respaldo/recuperación, concurrencia bajo carga y decidir si se migra a una base de datos transaccional para múltiples instancias.
- No desplegar en producción ni fusionar a `main` hasta completar pruebas funcionales, autorización por perfil, concurrencia, recuperación y verificación de que el servicio AKT existente no cambió.


## Integración de catálogo y fotografías (rama de desarrollo)

- La ruta autenticada `GET /api/desempaque-360/references?model=` consulta las tareas/estándares existentes de Familia AKT y devuelve referencias agrupadas por modelo y puesto.
- Las fotografías se resuelven desde los manifiestos existentes en `DATA_DIR/reference-photos/<modelKey>/manifest.json`; la interfaz carga la imagen usando la sesión autenticada, sin hacer públicos los archivos.
- La identificación CHR usa `numeroReferencia + puesto`; no depende del EAN. La importación del manifiesto CHR admite EAN vacío si el número de referencia y el puesto están presentes.
- Roles `LiderDesempaque`, `Supervisor` y `Numerario` pueden consultar las fotografías a través de la sesión del módulo; la carga/administración de fotografías sigue reservada al administrador.
- Esta conexión no copia ni modifica los registros de Control de Canastas. Si una referencia no tiene foto asociada en el manifiesto existente, la interfaz informa esa condición; no oculta ni elimina la referencia.
- La conexión está implementada en la rama de desarrollo, pendiente de pruebas integrales con los datos reales y revisión de permisos antes de integrar o desplegar.


## Correcciones de Coordinación

- `Admin` y `Coordinador` pueden corregir trabajador, número de estiba o datos de calidad mediante el evento `correct`.
- Toda corrección exige motivo y registra valores anteriores y nuevos en el evento de auditoría.
- El evento original de cierre y los eventos anteriores no se sobrescriben ni eliminan.
- Supervisor, Numerario y Líder no pueden ejecutar correcciones administrativas.


## Verificación por referencia en el cierre (rama de desarrollo)

- El cierre de una estiba presenta una fila por referencia del modelo seleccionado, consultada desde el catálogo AKT.
- La cantidad esperada se muestra desde el estándar existente y no se puede alterar desde el formulario de cierre.
- El líder registra unidades recibidas, daños y observaciones por cada referencia.
- El servidor valida que cada referencia pertenezca al modelo de la estiba, que no haya líneas duplicadas, que la cantidad esperada coincida con el catálogo y que los totales coincidan con la suma de las líneas.
- El historial conserva el detalle individual y el agregado de faltantes/sobrantes. Los cierres anteriores sin detalle siguen siendo compatibles y no se reescriben.
- La validación automatizada cubre detalle correcto, cantidades esperadas alteradas y discrepancias entre líneas y totales.
