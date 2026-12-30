# Energía y anomalías de GLM

[English](en/energy.md) · **Español** · [Índice](es/index.md)

El registro es opcional. Activa **GLM → Energía → Registrar consumo**. En Sensores y alertas por luz selecciona Automático, una entidad concreta o Ninguno. Guarda y espera dos muestras, hasta un minuto. El registro funciona con el navegador cerrado.

Comprueba las fuentes en Lecturas y diagnóstico. El contador debe ser acumulativo en Wh o kWh. La potencia se lee en W o kW. Sin medidor se pueden contabilizar horas de encendido.

En Lovelace añade **GLM · Energía** desde el selector o usa esta configuración con el identificador real de instalación.

```yaml
type: custom:glm-energy
entry_id: TU_ID_DE_INSTALACION
details: true
```

## Cómo interpretar las cifras (#37)

- Muestreo cada 30 segundos. Las horas y los consumos derivados de potencia son aproximados. Los pulsos muy breves pueden pasar inadvertidos. El contador tiene prioridad. Si lo seleccionas y pierde la lectura, se marca un hueco. Se omite el intervalo de un descenso del contador o una interrupción de más de 90 segundos. Al reiniciar se establece una nueva referencia.
- Cada contador compartido se suma una vez por conjunto que incluya todos sus miembros. No se reparte entre luces arbitrariamente. La potencia compartida tampoco se suma dos veces. Las horas son la suma de horas por luz. Las zonas y grupos pueden solaparse. El perfil es el asignado con horario habilitado durante la muestra, incluso en intervenciones manuales.
- Compara día, semana desde el lunes, mes o año en hora local con el periodo anterior completo. El periodo actual aún está en curso. Consulta las barras diarias y descarga **CSV** para ambos periodos. Una raya indica ausencia de datos. Parcial indica tiempo o fuentes sin cobertura. Los cambios de contador y de asignación pueden dejar intervalos sin atribuir.
- GLM conserva unas dos anualidades de resúmenes diarios y los últimos 200 avisos por instalación. Guarda por lotes de unos cinco minutos y al descargar la integración. Un apagado abrupto puede perder las muestras más recientes.

En 0.21 los sensores opcionales ofrecen kWh de instalación y suma de horas por luz para cada periodo, además de potencia actual en W. Solo el contador histórico original es acumulativo. Los periodos parciales pueden tener lagunas.

## Diagnóstico (#38)

Activa **Detectar anomalías** solo en luces con medición individual de potencia. Se aprende la mediana de hasta 21 muestras válidas al mismo porcentaje de brillo real, con un mínimo de cinco. El umbral mínimo se aplica incluso durante el aprendizaje. Los valores iniciales son 0,1 W, 35 % de tolerancia con un margen mínimo de 0,05 W y 120 segundos de confirmación. Ajústalos según el consumo a brillo mínimo. Una anomalía es un indicio que conviene comprobar.

El sensor binario **GLM [instalación] [luz] consumption anomaly** se activa ante una anomalía persistente. Silenciar conserva la evidencia y desactiva la señal de aviso. Desactivar la detección detiene el aprendizaje. No se envían órdenes por anomalías.

El sensor de energía acumulada de GLM puede usarse en el panel energético de Home Assistant. Evita contabilizar de nuevo los mismos medidores en un total.
