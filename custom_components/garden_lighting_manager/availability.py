"""Report outages independently from authorization and delivery."""

def missing(value):
    return value is None or value.strip().casefold() in {
        "", "unknown", "unavailable", "no disponible", "desconocido",
    }


class Availability:
    def __init__(self):
        self.started = {}
        self.details = {}

    def update(self, lights, status, now, grace, log):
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
            if not entity or value == light["required"]:
                continue
            pair = (entity, light["required"])
            group = groups.setdefault(pair, dict(
                entity=entity, required=pair[1], value=value, lights=[],
                kind="unknown" if missing(value) else "external", pending=False,
            ))
            group["lights"].append(key)
            if group["kind"] == "unknown":
                outages[pair] = group

        for pair in list(self.started):
            if pair not in outages:
                start = self.started.pop(pair)
                log.append(dict(at=now, light=pair[0], required=pair[1],
                                outage="recovered", start=start,
                                duration=round(now - start, 3)))
        for pair, group in outages.items():
            if pair not in self.started:
                self.started[pair] = now
                log.append(dict(at=now, light=pair[0], required=pair[1],
                                outage="started"))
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
