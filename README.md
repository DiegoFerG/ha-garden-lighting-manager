# Garden Lighting Manager (GLM)

Integración para Home Assistant. La versión 0.1.0 funciona en modo observación. Permite seleccionar luminarias y consultar cuántas están encendidas. No envía órdenes. Los perfiles solares, ambientes, prioridades y controles temporales están en desarrollo.

## Instalación con HACS

1. En HACS abre el menú de repositorios personalizados.
2. Añade https://github.com/DiegoFerG/ha-garden-lighting-manager con tipo **Integración**.
3. Descarga Garden Lighting Manager y reinicia Home Assistant.
4. En Ajustes → Dispositivos y servicios → Añadir integración busca **Garden Lighting Manager**.
5. Selecciona las luces que quieres observar. Puedes crear varias selecciones. El sensor cuenta las luces encendidas y muestra las desconocidas o no disponibles en sus atributos.

## Instalación manual

Copia la carpeta `custom_components/garden_lighting_manager` en la carpeta `custom_components` de la configuración de Home Assistant. Reinicia y continúa desde el paso 4.

## Diseño previsto

- Perfiles y escenas horarias o solares configurables por luminaria.
- Ambientes y acciones temporales con prioridades y cancelación.
- Recuperación individual al terminar una acción y respeto del control local.
- Colecciones dinámicas sin un número prefijado de escenas.

Los identificadores seleccionados se almacenan en la instancia local de Home Assistant. No incluyas datos de la instalación en incidencias públicas.

[English guide](README.en.md) · [Contribuir](CONTRIBUTING.md) · [Licencia MIT](LICENSE)
