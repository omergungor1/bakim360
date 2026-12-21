import { day, elapsed, localTime } from "./domain.mjs";
export function report(rows, x, zone) {
  let period = (s) => s && (!x.from || s >= x.from) && (!x.to || s <= x.to);
  let pm = rows.filter(
    (r) =>
      r.data.type === "PB" &&
      r.data.status !== "İptal" &&
      period(r.data.due?.slice(0, 10)),
  );
  let faults = rows.filter(
    (r) =>
      r.data.type === "A" && r.data.status !== "İptal" && !r.data.investigation,
  );
  let done = faults.filter(
    (r) => r.data.finished && period(day(r.data.finished, zone)),
  );
  let valid = done.filter(
    (r) =>
      r.data.start && Date.parse(r.data.finished) >= Date.parse(r.data.start),
  );
  let sample = valid.length,
    mttr = sample
      ? Math.round(
          valid.reduce(
            (s, r) =>
              s +
              (Date.parse(r.data.finished) - Date.parse(r.data.start)) / 60000,
            0,
          ) / sample,
        )
      : null;
  let start = x.from ? Date.parse(x.from + "T00:00:00+03:00") : 0,
    end = x.to
      ? Math.min(Date.now(), Date.parse(x.to + "T00:00:00+03:00") + 86400000)
      : Date.now();
  let staff = new Map(),
    machines = new Map(),
    response = [],
    missing = 0;
  function person(id) {
    if (!staff.has(id))
      staff.set(id, {
        id,
        assigned: 0,
        joined: 0,
        finished: 0,
        closed: 0,
        minutes: 0,
      });
    return staff.get(id);
  }
  for (let r of faults) {
    let d = r.data,
      inPeriod = period(day(r.created, zone)),
      ids = new Set();
    if (inPeriod) {
      if (r.owner) person(r.owner).assigned++;
      if (d.finisher) person(d.finisher).finished++;
      if (d.closer) person(d.closer).closed++;
      if (d.start && d.start >= r.created)
        response.push((Date.parse(d.start) - Date.parse(r.created)) / 60000);
      else missing++;
    }
    for (let l of d.lines) {
      if (!machines.has(l.asset))
        machines.set(l.asset, { id: l.asset, count: 0, stops: [], active: [] });
      let m = machines.get(l.asset);
      m.stops.push(...l.stops);
      m.active.push(...l.sessions);
      if (inPeriod) {
        m.count++;
        for (let s of l.sessions) {
          ids.add(s.person);
          person(s.person).minutes += elapsed([s]);
        }
      }
    }
    for (let id of ids) person(id).joined++;
  }
  return {
    mttr,
    sample,
    metrics: {
      invalid: done.length - sample,
      missing,
      response: response.length
        ? Math.round(response.reduce((a, b) => a + b, 0) / response.length)
        : null,
      pm: pm.length,
      onTime: pm.filter(
        (r) =>
          r.data.finished &&
          localTime(new Date(r.data.finished), zone) <= r.data.due,
      ).length,
      staff: [...staff.values()],
      machines: [...machines.values()]
        .map((m) => ({
          id: m.id,
          count: m.count,
          minutes: Math.round(elapsed(m.stops, start, end)),
          active: Math.round(elapsed(m.active, start, end)),
        }))
        .filter((m) => m.count || m.minutes || m.active)
        .sort((a, b) => b.minutes - a.minutes),
    },
  };
}
