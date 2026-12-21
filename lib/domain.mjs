export const roles = [
  "Kurum Yöneticisi",
  "Ustabaşı",
  "Teknisyen",
  "Operatör",
  "Ambar Görevlisi",
];
export const rights = [
  "create",
  "assign",
  "perform",
  "close",
  "reopen",
  "history",
  "stock",
  "analytics",
  "export",
];
export const defaults = [
  rights,
  ["create", "assign", "close", "reopen", "history", "analytics"],
  ["create", "perform", "history"],
  ["create"],
  ["stock"],
];
export const can = (p, r) =>
  !!p?.active && (p.role === roles[0] || p.grants.includes(r));
export const admin = (p) => p?.active && p.role === roles[0];
export const alias = (s) =>
  s
    .trim()
    .normalize("NFC")
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
export function check(ok, msg = "Bu işlem için yetkiniz yok.") {
  if (!ok) throw new Error(msg, { cause: "user" });
}
export const day = (d = new Date(), zone = "Europe/Istanbul") =>
  new Date(d).toLocaleDateString("sv-SE", { timeZone: zone });
export const uid = () => crypto.randomUUID();
export const stamp = () => new Date().toISOString();
export const record = (kind, data, extra = {}) => ({
  kind,
  id: uid(),
  created: stamp(),
  data,
  ...extra,
});
export const open = (r) => r.data.status === "Açık";
export const stopped = (r) =>
  r.data.lines.some((l) => l.impact === "Üretim durdu");
export function visible(p, r) {
  if (!p?.active || !r || p.org !== r.org) return false;
  if (r.kind === "notice") return p.id === r.owner;
  if (["subscription", "job"].includes(r.kind)) return false;
  if (admin(p)) return true;
  switch (r.kind) {
    case "order":
      return (
        r.owner === p.id ||
        r.reporter === p.id ||
        r.data.helpers?.includes(p.id) ||
        can(p, "assign") ||
        can(p, "close") ||
        can(p, "analytics") ||
        (can(p, "history") && !open(r))
      );
    case "asset":
    case "lookup":
      return true;
    case "plan":
      return can(p, "perform") || can(p, "assign");
    case "material":
      return can(p, "stock") || can(p, "perform");
    case "movement":
      return can(p, "stock");
    case "alert":
      return can(p, "assign");
    case "target":
    case "action":
      return can(p, "analytics") || p.id === r.owner;
    default:
      return false;
  }
}
export function nextDate(first, n, step, unit) {
  let d = new Date(first.slice(0, 10) + "T00:00Z"),
    v = n * step;
  if (["Gün", "Hafta"].includes(unit))
    d.setUTCDate(d.getUTCDate() + v * (unit === "Gün" ? 1 : 7));
  else {
    let a = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + v * (unit === "Yıl" ? 12 : 1));
    d.setUTCDate(
      Math.min(
        a,
        new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
  }
  return d.toISOString().slice(0, 10) + first.slice(10);
}
export const localTime = (date = new Date(), zone = "Europe/Istanbul") =>
  date
    .toLocaleString("sv-SE", { timeZone: zone })
    .replace(" ", "T")
    .slice(0, 16);
export const old = (r, now = Date.now()) =>
  open(r) && now - Date.parse(r.created) > 864000000;
export const filters = [
  "Tümü",
  "Bana Atananlar",
  "Açık",
  "Kapalı",
  "İptal",
  "Atanmamış",
  "Üretim Durdu",
  "Malzeme Bekliyor",
  "PB",
  "Geciken",
  "10 Günü Aşan",
  "Çalışılıyor",
  "Beklemede",
  "Tamamlandı",
  "Yeni",
  "Planlandı",
  "Arızalar",
];
export function matches(r, f, p, now = localTime()) {
  const d = r.data;
  return [
    true,
    r.owner === p.id && open(r),
    open(r),
    d.status === "Kapalı",
    d.status === "İptal",
    open(r) && !r.owner,
    stopped(r) && open(r),
    open(r) && d.stage === "Beklemede" && d.reason?.includes("Malzeme"),
    d.type === "PB",
    open(r) && d.due < now,
    old(r),
    ...filters.slice(11, 16).map((s) => open(r) && d.stage === s),
    d.type === "A",
  ][filters.indexOf(f)];
}
export function line(asset, impact, checks = []) {
  return {
    asset,
    impact,
    initial: impact,
    checks,
    sessions: [],
    parts: [],
    stops: impact === "Üretim durdu" ? [{ start: stamp() }] : [],
  };
}
export function order(asset, symptom, impact, extra = {}, attrs = {}) {
  return record(
    "order",
    {
      status: "Açık",
      stage: "Yeni",
      type: "A",
      symptom,
      priority: "Normal",
      lines: [line(asset, impact)],
      ...extra,
    },
    { asset, ...attrs },
  );
}
export function related(r, rows, assets) {
  const d = r.data,
    a = assets.find((a) => a.id === r.asset);
  return rows
    .filter(
      (x) =>
        x.id !== r.id &&
        x.data.status === "Kapalı" &&
        x.data.type === "A" &&
        !x.data.investigation,
    )
    .map((x) => {
      const same = x.asset === r.asset,
        model =
          a?.data.model &&
          assets.some((b) => b.id === x.asset && b.data.model === a.data.model);
      const alarm = d.alarm && alias(d.alarm) === alias(x.data.alarm || ""),
        sym = alias(d.symptom)
          .split(/\s+/)
          .some((w) => w.length > 3 && alias(x.data.symptom).includes(w));
      return {
        ...x,
        score:
          same && alarm
            ? 4
            : same && sym
              ? 3
              : model && alarm
                ? 2
                : model && sym
                  ? 1
                  : 0,
      };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score || b.created.localeCompare(a.created))
    .slice(0, 5);
}
export function transition(r, p, x, people, assets) {
  let d = r.data,
    now = stamp(),
    l = d.lines.find((l) => l.asset === x.asset) || d.lines[0],
    op = x.op;
  const sessions = d.lines.flatMap((l) => l.sessions),
    running = sessions.filter((s) => !s.end),
    mine = l.sessions.find((s) => s.person === p.id && !s.end);
  const reason = () => check(x.reason?.trim(), "Gerekçe girin.");
  const responsible = (id) =>
    people.some((s) => s.active && s.id === id && s.uid && can(s, "perform"));
  const manager = can(p, "assign"),
    worker =
      can(p, "perform") &&
      (p.id === r.owner || d.helpers?.includes(p.id) || admin(p));
  if (op === "Yeniden Aç") {
    check(!open(r) && can(p, "reopen"));
    reason();
    Object.assign(d, {
      status: "Açık",
      stage: "Planlandı",
      closed: null,
      finished: null,
      reason: x.reason,
    });
    return;
  }
  check(open(r), "İş emri açık değil.");
  if (op === "Not ekle") {
    reason();
    return;
  }
  if (op === "Kapat") {
    check(
      can(p, "close") &&
        d.stage === "Tamamlandı" &&
        !running.length &&
        !stopped(r) &&
        d.lines.every((l) => l.work && (l.none || l.parts.length)),
      "Kapanış koşulları sağlanmadı.",
    );
    Object.assign(d, { status: "Kapalı", closed: now, closer: p.id });
    return;
  }
  if (op === "Düzeltmeye Gönder") {
    check(can(p, "close") && d.stage === "Tamamlandı");
    reason();
    Object.assign(d, { stage: "Planlandı", finished: null, reason: x.reason });
    return;
  }
  if (op === "Üretimi Başlatıldı Olarak Kaydet") {
    check((worker || manager) && l.impact === "Üretim durdu");
    l.stops.at(-1).end = now;
    l.impact = "Üretim devam ediyor";
    return;
  }
  if (op === "İptal") {
    check(can(p, "close") && !running.length && !stopped(r));
    reason();
    Object.assign(d, { status: "İptal", closed: now, reason: x.reason });
    return;
  }
  check(d.stage !== "Tamamlandı");
  if (op === "Ata") {
    check(
      manager && responsible(x.owner) && !running.length,
      "Aktif bir teknisyen seçin ve açık oturumları bitirin.",
    );
    r.owner = x.owner;
    d.helpers = (x.helpers || []).filter(
      (id) => responsible(id) && id !== x.owner,
    );
    d.accepted = null;
    d.stage = "Planlandı";
    return;
  }
  if (op === "Varlık ekle") {
    check(
      ["Üretim durdu", "Üretim devam ediyor", "Üretim yok"].includes(
        x.impact,
      ) &&
        manager &&
        assets.some((a) => a.id === x.asset && !a.data.archived) &&
        !d.lines.some((l) => l.asset === x.asset) &&
        d.type === "A",
    );
    d.lines.push(line(x.asset, x.impact));
    return;
  }
  check(worker);
  switch (op) {
    case "Kabul Et":
      check(r.owner === p.id && !d.accepted);
      d.accepted = now;
      break;
    case "Başlat":
    case "Devam Et":
      check(
        !running.some((s) => s.person === p.id) &&
          r.owner &&
          (op === "Devam Et") === (d.stage === "Beklemede"),
      );
      l.sessions.push({ person: p.id, start: now, shift: x.shift });
      d.start ??= now;
      d.stage = "Çalışılıyor";
      break;
    case "Beklet":
    case "Çalışmayı Bitir":
      check(mine);
      if (op === "Beklet") {
        reason();
        check(running.length === 1);
        d.reason = x.reason;
        d.stage = "Beklemede";
      } else if (running.length === 1) d.stage = "Planlandı";
      mine.end = now;
      break;
    case "Kaydet":
      check(
        x.work?.trim() && x.cause?.trim() && x.method,
        "Yapılan işi, nedeni ve yöntemi belirtin.",
      );
      Object.assign(l, {
        work: x.work,
        cause: x.cause,
        component: x.component,
        method: x.method,
        outcome: x.method.startsWith("16") ? "Geçici" : x.outcome,
        none: !!x.none,
        checks: l.checks.map((c, i) => ({
          ...c,
          result: x["check" + i],
          note: x["note" + i],
        })),
      });
      break;
    case "Kontrole Gönder":
      check(
        !running.length &&
          d.lines.every(
            (a) =>
              a.sessions.length &&
              a.work &&
              (a.none || a.parts.length) &&
              a.checks.every(
                (c) => c.result && (c.result !== "Atlandı" || c.note),
              ),
          ),
        "Her varlık için çalışmayı bitirin, sonuçları ve malzeme beyanını kaydedin.",
      );
      d.stage = "Tamamlandı";
      d.finished = now;
      d.finisher = p.id;
      break;
    default:
      check(false);
  }
}
export function postStock(m, x, r) {
  let d = m.data,
    n = Number(x.qty);
  check(n > 0 && Number.isFinite(n), "Miktar pozitif olmalı.");
  let key = r?.id,
    held = d.reservations[key] || 0,
    free = d.balance - Object.values(d.reservations).reduce((a, b) => a + b, 0);
  if (x.op === "Giriş") d.balance += n;
  else if (x.op === "Ayır") {
    check(r && free >= n, "Kullanılabilir stok yetersiz.");
    d.reservations[key] = held + n;
  } else if (x.op === "Tüket") {
    check(r && free + held >= n, "Stok yetersiz.");
    d.reservations[key] = Math.max(0, held - n);
    d.balance -= n;
    r.data.lines
      .find((l) => l.asset === x.asset)
      .parts.push({ material: m.id, qty: n, name: d.name, unit: d.unit });
  } else if (x.op === "Transfer") {
    check(free >= n, "Stok yetersiz.");
    d.balance -= n;
  } else if (x.op === "İade") {
    let l = r.data.lines.find((l) => l.asset === x.asset),
      sum = l.parts
        .filter((a) => a.material === m.id)
        .reduce((s, a) => s + a.qty, 0);
    check(sum >= n, "İade miktarı fazla.");
    d.balance += n;
    l.parts.push({ material: m.id, qty: -n, name: d.name, unit: d.unit });
  } else check(false);
}
export function elapsed(intervals, min = 0, max = Date.now()) {
  let end = min,
    total = 0;
  for (const i of [...intervals].sort((a, b) =>
    a.start.localeCompare(b.start),
  )) {
    let a = Math.max(end, Date.parse(i.start)),
      b = Math.min(max, i.end ? Date.parse(i.end) : max);
    if (b > a) {
      total += b - a;
      end = b;
    }
  }
  return total / 60000;
}
