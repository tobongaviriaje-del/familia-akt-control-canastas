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
