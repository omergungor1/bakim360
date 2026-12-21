import {
  record,
  order,
  line,
  day,
  localTime,
  nextDate,
  can,
  open,
  alias,
} from "./domain.mjs";
import { notice, job, number, duePlan } from "./operations.mjs";
export function schedule(t, now = new Date()) {
  let changes = [],
    zone = t.company.zone,
    local = localTime(now, zone),
    people = t.people.filter((p) => can(p, "assign"));
  function add(r) {
    changes.push(r);
    t.rows.push(r);
  }
  function warn(r, name, key) {
    for (const p of people) {
      let code = key + "-" + r.id + "-" + p.id;
      if (!t.rows.some((n) => n.kind === "notice" && n.code === code))
        add({ ...notice(p.id, r.id, name), code });
    }
  }
  for (let plan of t.rows.filter(
    (r) => r.kind === "plan" && !r.data.archived,
  )) {
    let d = plan.data,
      limit = nextDate(day(now, zone), 1, +d.lead, "Gün"),
      start = d.n;
    while (duePlan(plan).slice(0, 10) <= limit && d.n - start < 50) {
      let due = duePlan(plan);
      d.n++;
      let key = plan.id + "-" + due;
      if (t.rows.some((r) => r.kind === "job" && r.code === key)) continue;
      let l = line(
        plan.asset,
        "Üretim devam ediyor",
        d.checks
          .split("\n")
          .map((n) => n.trim())
          .filter(Boolean)
          .map((name) => ({ name })),
      );
      let r = order(
        plan.asset,
        d.name,
        l.impact,
        { type: "PB", stage: "Planlandı", due, lines: [l] },
        { parent: plan.id, code: number(t, "PB") },
      );
      add(r);
      add(job(key, r.id, { state: "Hazır", type: "plan" }));
      add(record("event", { op: "Periyodik bakım açıldı" }, { parent: r.id }));
      warn(r, d.name + " · " + due, "due");
    }
    if (d.n !== start) changes.push(plan);
  }
  let groups = new Map();
  for (let r of t.rows.filter((r) => r.kind === "order" && !r.data.imported)) {
    let d = r.data;
    if (open(r) && d.due < local) warn(r, r.code + " · Bakım gecikti", "late");
    if (
      d.type !== "A" ||
      d.investigation ||
      d.status === "İptal" ||
      !(
        Date.parse(d.finished) >= +now - 604800000 &&
        Date.parse(d.finished) <= +now
      )
    )
      continue;
    for (let l of d.lines) {
      if (!l.method?.startsWith("16")) continue;
      let key = alias(d.alarm || l.component || "");
      if (!key || ["bilinmiyor", "-"].includes(key)) continue;
      let code = l.asset + "-" + key;
      if (!groups.has(code)) groups.set(code, { ids: [], asset: l.asset, key });
      groups.get(code).ids.push(r.id);
    }
  }
  for (let [code, { ids, asset, key }] of groups) {
    if (ids.length < 3) continue;
    ids.sort();
    let old = t.rows.find((r) => r.kind === "alert" && r.code === code);
    if (old?.data.reason || old?.data.ids.join() === ids.join()) continue;
    let data = {
      ids,
      name:
        t.rows.find((a) => a.id === asset)?.code +
        " · " +
        key +
        " · 7 günde " +
        ids.length +
        " reset",
    };
    if (old) {
      old.data = data;
      changes.push(old);
    } else {
      let r = record("alert", data, { code, asset });
      add(r);
      warn(r, data.name, "repeat");
    }
  }
  return changes;
}
