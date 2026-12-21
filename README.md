# Garden Lighting Manager · GLM

[Acciones y condiciones de activación](docs/Acciones.md)

[English](README.en.md) · [Guía de configuración](docs/Guia.md) · [Contribuciones](CONTRIBUTING.md) · [MIT](LICENSE)

Integración personalizada para Home Assistant con perfiles solares y horarios, ambientes y acciones temporales. Las luces se gestionan individualmente mediante entidades `light`. No exige una marca concreta ni un servidor adicional.

**0.7.0 · Versión preliminar.** Empieza en observación. En ese modo el panel muestra objetivos y permite simular sesiones sin enviar órdenes. Las pruebas locales usan dispositivos simulados. Las zonas y los grupos de 0.6.0 se probaron en observación en HA. Queda validar el cambio de programación durante el fin de semana, el nuevo diagnóstico y el control físico en HA.

En **Acciones**, pulsa **Buscar** para elegir una entidad por nombre o ID. La acción abierta muestra el estado actual y evalúa las condiciones del borrador cada segundo sin ejecutar la acción. En una acción temporal, el disparador debe cambiar al estado indicado cuando se cumplan las condiciones. **Diagnóstico → Actualizar** muestra el último resultado automático registrado por acción desde la carga de la integración. Los resultados se mantienen en memoria y se descartan al editar la acción. Una sesión activa puede quedar inhibida en una luz concreta.

## Instalación

1. Si usas HACS, abre **Repositorios personalizados** y añade `https://github.com/DiegoFerG/ha-garden-lighting-manager` como **Integración**. Descarga Garden Lighting Manager. [Abrir en HACS](https://my.home-assistant.io/redirect/hacs_repository/?owner=DiegoFerG&repository=ha-garden-lighting-manager&category=integration).
2. Alternativa manual sin HACS. Copia únicamente la carpeta [custom_components/garden_lighting_manager](custom_components/garden_lighting_manager) dentro de `/config/custom_components/` y comprueba que existe `/config/custom_components/garden_lighting_manager/manifest.json`.
3. Reinicia Home Assistant. En **Ajustes → Dispositivos y servicios → Añadir integración**, busca Garden Lighting Manager. Elige un nombre y una selección de luces.
4. Abre **GLM** en la barra lateral desde una cuenta administradora. Recarga el navegador si tenías la sesión abierta. Comprueba los estados en observación.
5. Antes de activar el control, revisa individualmente los permisos de escritura, los límites del regulador y las automatizaciones que ya controlan cada luz. [Procedimiento de prueba y reversión](docs/Guia.md).

Si actualizas desde 0.1.0, se conserva la entrada y se inicializan las luces originales en observación. No hay migración automática de programas externos.

## Ejemplo rápido

1. En **Perfiles**, revisa el ejemplo Access. Cambia las horas y los brillos a tu gusto.
2. En **Acciones**, crea «Peli en la piscina» con prioridad 60, duración 180 minutos y todas las luces al 5 %.
3. En **Asignaciones**, fija una luz al 0 % para apagarla y otra al 10 %. En Arrival asigna un 75 % a la segunda y excluye la primera con −1.
4. Guarda y abre **Estado**. Inicia la película y después Arrival. El segundo objetivo pasa del 10 al 75 %. Cancela Arrival y comprueba que recupera el 10 %. Al acabar la película se recalcula el perfil vigente.
5. Para Android Auto, elige el interruptor de Arrival en los favoritos de la aplicación Companion. Su nombre depende de la entrada de GLM.

## Zonas y grupos

En **Zonas y grupos** crea zonas por ubicación y grupos por función. Marca los miembros de cada conjunto y guarda. Una luz admite varias zonas y grupos. Estas etiquetas solo organizan las luces en GLM. No cambian el cableado, el controlador ni los permisos de envío de órdenes.

- En **Estado** filtra las tarjetas sin cambiar las acciones. Desmarca los filtros para ver todas las luces.
- En **Acciones → Destinatarios → Zonas y grupos** selecciona una o varias zonas o grupos. Basta coincidir con una opción de cada categoría seleccionada. Por ejemplo, Piscina y Grupo 2 incluye solo los miembros de ese grupo dentro de la piscina. Una luz que coincide varias veces se procesa una sola vez.
- Al guardar cambios de miembros se recalculan también las acciones en curso. Los ajustes individuales se conservan y solo se aplican dentro de la selección. Al volver al modo individual o global vuelven a contar todos los ajustes guardados. Desvincula las acciones antes de eliminar una zona o grupo.
- **Aplicar perfil** copia la asignación a las luces seleccionadas en ese momento. Revisa la lista y pulsa **Guardar**. Cada luz mantiene un solo perfil aunque pertenezca a varios grupos. El horario y los permisos de control no cambian.
- Exporta una copia antes de actualizar. Las configuraciones anteriores se admiten sin crear grupos automáticamente. Para volver a una versión anterior restaura también su configuración.

## Programaciones semanales

En **Perfiles**, la programación predeterminada conserva las escenas existentes. Pulsa **Nueva programación** para partir de una copia independiente o duplica una variante. Ponle un nombre, selecciona los días y ajusta las escenas. Cada día admite una sola variante habilitada por perfil. Al deshabilitarla, los días libres vuelven a la predeterminada.

Para apagar a las 00:15 salvo las noches del viernes y el sábado, mantén el apagado predeterminado a las 00:15 y selecciona **Día siguiente**. Crea una variante para **V y S** con apagado a las **02:00 del día siguiente**. Guarda y comprueba en **Estado** el próximo cambio. La noche del sábado termina así el domingo a las 02:00.

Las horas fijas usan la zona horaria de Home Assistant. **Automático por orden** conserva la interpretación anterior de medianoche. Para evitar ambigüedades, indica el día explícitamente y ordena las escenas por hora de ejecución. Al cambiar al horario de verano, las 02:00 inexistentes en Madrid se ejecutan a las 03:00. En otoño se usa la primera aparición de las 02:00.

## Alcance

- Colecciones dinámicas de escenas y efectos, asignación individual o global, excepciones, prioridades y bloqueos selectivos.
- Hora fija, amanecer, ocaso y elevación solar en ambas direcciones. El calendario usa la ubicación y la zona horaria configuradas en HA.
- Acciones manuales, disparadores por estado y servicio para automatizaciones de HA. Persistencia de configuraciones y vencimientos.
- Panel, sensor de diagnóstico, interruptores por efecto, control condicionado por entidad de autoridad y [adaptador opcional para un regulador Shelly independiente](extras/shelly/README.md).

El panel GLM es administrativo. Se pueden usar los interruptores de efecto desde otros paneles de HA, según los permisos de cada usuario. No publiques exportaciones de tu instalación ni secretos.
