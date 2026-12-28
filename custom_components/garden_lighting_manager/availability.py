"""Report outages independently from authorization and delivery."""

def missing(value):
    return value is None or value.strip().casefold() in {
        "", "unknown", "unavailable", "no disponible", "desconocido",
    }


def authorized(light, value):
    """Only an explicit, available state grants a configured guard."""
    return not light["guard"] or (not missing(value) and value == light["required"])


class Availability:
    def __init__(self):
        self.started = {}
        self.details = {}

    def record(self, pair, down, now, log):
        """Keep short edges even when HA coalesces two updates into one cycle."""
        if down and pair not in self.started:
            self.started[pair] = now
            log.append(dict(at=now, light=pair[0], required=pair[1], outage="started"))
        elif not down and pair in self.started:
            start = self.started.pop(pair)
            log.append(dict(at=now, light=pair[0], required=pair[1],
                            outage="recovered", start=start,
                            duration=round(max(0, now - start), 3)))

    def observe(self, lights, entity, value, now, log):
        if entity in lights:
            self.record((entity, None), value not in ("on", "off"), now, log)
        for light in lights.values():
            if entity == light["guard"]:
                required = light["required"]
                self.record((entity, required), missing(value), now, log)

    def update(self, lights, status, now, grace, log, external_states=()):
        # Labels explain denied access and never participate in the control gate.
        aliases = {
            (item["entity"], item["required"], item["value"]): item["alias"].strip()
            for item in external_states
        }
        groups = {}
        unavailable, failed, pending, deadlines = [], [], [], []
        outages = {}
        for key, row in status.items():
            light = lights[key]
            if row["actual"] is None:
                unavailable.append(key)
                outages[key, None] = None
            if row["phase"] == "failed" or row["gate"] == "error" or (
                row["phase"] == "pending" and row["delivery"].get("error")
            ):
                failed.append(key)
            entity = light["guard"]
            value = row["authority"]
            if authorized(light, value):
                continue
            pair = (entity, light["required"])
            alias = aliases.get((*pair, value))
            kind = "unknown" if missing(value) else ("external" if alias else "blocked")
            group = groups.setdefault(pair, dict(
                entity=entity, required=pair[1], value=value, lights=[],
                kind=kind, alias=alias, pending=False,
            ))
            group["lights"].append(key)
            if group["kind"] == "unknown":
                outages[pair] = group

        for pair in list(self.started):
            if pair not in outages:
                self.record(pair, False, now, log)
        for pair, group in outages.items():
            self.record(pair, True, now, log)
            deadline = self.started[pair] + grace
            if deadline > now:
                deadlines.append(deadline)
                if group is not None:
                    group["pending"] = True
                else:
                    pending.append(pair[0])
        self.details = dict(
            authorities=list(groups.values()), unavailable=unavailable,
            pending=pending, delivery_failures=failed,
            blocked=[k for k, r in status.items() if r["gate"] == "blocked"],
        )
        return deadlines
