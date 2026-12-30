# GLM energy and anomalies

**English** · [Español](../energia.md) · [Index](index.md)

Monitoring is optional. Enable **GLM → Energy → Record consumption**. Under meters and per-light alerts, choose Automatic, a specific entity, or None. Save and wait for two samples, up to one minute. Monitoring runs even when the browser is closed.

Check sources in Readings and diagnostics. Energy counters must be cumulative in Wh or kWh. Power is read in W or kW. Without a meter, GLM can still count light operating hours.

In Lovelace add **GLM · Energy** from the card picker or use the following configuration with your actual installation ID.

```yaml
type: custom:glm-energy
entry_id: YOUR_ENTRY_ID
details: true
```

## Interpreting readings (#37)

- Sampling takes place every 30 seconds. Hours and power-derived consumption are approximate. Very brief pulses may be missed. Energy counters take priority. If a selected counter loses its reading, coverage is marked as a gap. Intervals spanning a counter decrease or a break longer than 90 seconds are skipped. Restart sets a new reference.
- Each shared counter is summed once in scopes covering all its consumers. It is not divided arbitrarily among lights. Shared power is not counted twice either. Hours are the sum of operating hours per light. Zones and groups can overlap. A profile is the assigned profile with scheduling enabled during the sample, including manual overrides.
- Compare the current local day, week starting Monday, month or year with the complete preceding period. The current period is still in progress. Consult daily bars and download CSV for both periods. A dash means no data; Partial indicates missing time or sources. Changing a meter or assignment may leave unattributed intervals.
- GLM retains about two years of daily summaries and the most recent 200 alerts per installation. It saves in batches roughly every five minutes and when the integration unloads. Abrupt shutdown may lose the newest samples.
- The 0.21 optional sensors expose installation kWh and summed light hours per period, plus current watts. Only the original lifetime counter is cumulative. Partial periods may contain gaps.

## Diagnostics (#38)

Enable **Detect anomalies** only for lights with individual power measurements. GLM learns the median of up to 21 valid samples at the same actual brightness, with at least five samples. The minimum threshold applies even during learning. Initial values are 0.1 W, 35% tolerance with a minimum 0.05 W margin, and 120 seconds confirmation. Adjust them for consumption at minimum brightness. An anomaly is an indication worth investigating.

The binary sensor **GLM [installation] [light] consumption anomaly** activates for a persistent anomaly. Muting preserves evidence and suppresses the warning signal. Disabling detection stops learning. Anomalies never send commands.

GLM's cumulative energy sensor can be used in the Home Assistant Energy dashboard. Avoid counting the same meters again in a total.
