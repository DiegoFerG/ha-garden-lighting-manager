# GLM 0.19.0-beta.6 · Control efectivo

Tras actualizar desde Marketplace, reinicia Home Assistant y recarga el navegador. Si gestionas los recursos en YAML, cambia la URL existente a `/garden_lighting_manager/glm-actions.js?v=0.19.0-beta.6`. Conserva los permisos y las condiciones actuales.

## Comprobaciones sin accionar luces

1. En Estado y Diagnóstico comprueba el modo y el número de luces autorizadas. En modo Control, «Control efectivo» cuenta las luces disponibles con permiso y acceso al control en el último ciclo válido. Una luz apagada también puede contar. El indicador no confirma la entrega de una orden.
2. En la tarjeta Resumen filtra por zona, grupo o luz. El denominador debe coincidir con la selección. Si las tres luces están disponibles y autorizadas, espera 3/3 o 1/1 al aislar una.
3. En Luces abre Controladores externos. Comprueba los nombres de las luces vinculadas a cada combinación de entidad y estado permitido. Una luz sin condición propia no depende de la señal de otra.
4. En Lista, Cuadrícula, Compacto y Ultracompacto revisa que los estados y nombres largos se lean sin solaparse.

## Prueba de cesión en una instalación simulada

Usa cuatro luces de prueba. A y B comparten una señal, C usa otra y D no tiene restricción externa. Autoriza las cuatro y empieza con ambas señales en el estado permitido.

- Cambia la señal compartida a un estado con alias. Espera 2/4, un único aviso de cesión para A y B y controles activos para C y D. Una cesión reconocida no debe ocultar un fallo simultáneo de otra luz.
- Prueba un valor sin alias y después una señal no disponible. Deben distinguirse bloqueo y falta de señal. La tolerancia solo retrasa avisos. Comprueba que ninguna orden manual llega a A o B mientras dure el bloqueo.
- Recupera la señal y comprueba 4/4 sin recargar. Retira solo la señal individual y comprueba 3/4. Revisa también los filtros.

Los estados vacíos, unknown, unavailable, No disponible y Desconocido no conceden autoridad, incluso si una configuración anterior los hubiera indicado como valor permitido. El resto de los valores se compara de forma exacta. Los alias solo identifican estados.
