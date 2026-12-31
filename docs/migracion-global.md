# Migración de Garden Lighting Manager a Global Lighting Manager

[English](en/migration-global.md) · **Español**

El cambio de dominio `garden_lighting_manager` → `global_lighting_manager` requiere una instalación nueva. No instales ambas integraciones a la vez. La prueba de campo de la beta 4 debe completarse antes de publicar la estable 0.21.0.

## Antes de borrar Garden

1. Crea y descarga una copia completa de Home Assistant. Guarda también la versión instalada de Garden (por ejemplo, v0.21.0-beta.3) y cualquier recurso o automatización externa. Anota si el respaldo independiente, como LOGO!, está disponible.
2. En GLM, guarda los cambios pendientes. En **Configuración → Copias y ajustes**, pulsa **Descargar configuración**. Comprueba que el JSON contiene `version: 1` y `cfg`, con luces, perfiles y acciones. Conserva una copia privada; no la publiques en GitHub.
3. Anota nombres de instalaciones, entidades GLM, ID de entrada, permisos individuales y automatizaciones que usen GLM. Exporta una copia por instalación. No exportes solo una revisión anterior.
4. Cancela las acciones temporales y los temporizadores locales activos. Comprueba el respaldo antes de retirar GLM. Pasa Garden a Observación y verifica que no hay dos controladores enviando órdenes.
5. Elimina las entradas Garden de **Ajustes → Dispositivos y servicios**. Desinstala el paquete Garden en Marketplace y reinicia. No borres las entidades de los dispositivos físicos. Comprueba que no queda el componente antiguo activo.

## Instalar Global e importar

1. Una vez publicada la beta Global, instala la versión indicada en el mismo repositorio renombrado. Si Marketplace conserva el registro anterior, retíralo y añade la nueva URL del repositorio. Reinicia Home Assistant.
2. Añade Global Lighting Manager y crea una instalación con el mismo nombre y al menos una luz existente. Empieza en Observación.
3. En **GLM → Configuración → Copias y ajustes**, carga el archivo JSON (o pega el contenido en el área JSON). Pulsa **Previsualizar importación**. La copia pasa a un borrador local con todos los permisos `live` deshabilitados. Comprueba luces, zonas, grupos, perfiles, calendarios, acciones, pulsadores, condiciones, parámetros de entrega y respaldo.
4. Pulsa **Guardar** y revisa resultado y diagnóstico. No actives Control hasta verificar que Garden ya no está activo y que el respaldo está preparado. Reautoriza las luces individualmente y activa Control cuando corresponda.
5. Comprueba cada dispositivo, gestos y escenas, cancelación de acciones, transiciones y la recuperación de autoridad. En una instalación con LOGO!, verifica que el heartbeat y las automatizaciones externas apuntan a las entidades correctas antes de devolverle el control a HA.

## Qué se conserva y qué debes revisar

El JSON v1 contiene configuración GLM, no es una copia integral de HA: no incluye sesiones activas, estados manuales en curso, históricos de consumo, diario de decisiones, revisiones anteriores ni ajustes externos. Los permisos reales se desactivan al importar. La nueva entrada HA tiene otro ID. No se garantiza que entidades generadas por GLM conserven sus IDs ni su histórico. Las luces físicas mantienen sus entidades si no se eliminan sus integraciones.

Los tipos de tarjeta `custom:glm-*` no cambian. Global intenta migrar un único recurso Lovelace local existente a `/global_lighting_manager/glm-actions.js`; para recursos YAML o duplicados, corrígelo manualmente y recarga el navegador. Actualiza los enlaces `/garden-lighting` a `/global-lighting`, servicios `garden_lighting_manager.*` a `global_lighting_manager.*`, ID de entrada y entidades GLM en automatizaciones, tarjetas y supervisión externa. No hagas un reemplazo de los IDs de las luces físicas.

### Si Control está deshabilitado

En Estado o Diagnóstico, abre «¿Por qué no puedo activar Control?». Los permisos individuales de Luces no cambian el modo maestro ni conceden la autoridad externa. Guarda la configuración, autoriza las luces, comprueba el motor, la disponibilidad y las consignas. Si hay una guardia de autoridad, verifica el valor actual y el requerido y coordina la cesión desde el respaldo; no quites la guardia para forzar el control. Sin respaldo externo no es necesario configurar una guardia. Cancela las sesiones activas antes de activar Control; activarlo puede enviar órdenes inmediatamente.

### Validación pendiente en la instalación real

- [ ] Verificar servicios `global_lighting_manager.*`, entidades nuevas e ID de entrada de todas las automatizaciones externas.
- [ ] Comprobar heartbeat, pérdida y retorno de autoridad de LOGO! (si existe), sin coexistencia con Garden.
- [ ] Verificar tarjetas, gestos y programación tras reiniciar. Confirmar que Observación no emite órdenes.

## Regresión

Si la prueba falla, mantén el respaldo a cargo de las luces, deshabilita Global y retira sus entradas y paquete antes de reinstalar Garden. Restaura la copia completa HA previa al cambio si necesitas recuperar entidades e históricos, o instala la misma versión Garden y usa su copia JSON en Observación. No actives ambos motores. Comprueba el recurso Lovelace y las automatizaciones del respaldo antes de restablecer Control.
