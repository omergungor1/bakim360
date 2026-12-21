import { report } from "./report.mjs";
import { approved, eligible, alarmCode, pending } from "./bridge.mjs";
import {
  check,
  admin,
  can,
  visible,
  related,
  record,
  order,
  transition,
  postStock,
  day,
  stamp,
  alias,
  localTime,
  matches,
  nextDate,
  uid,
  open,
  stopped,
} from "./domain.mjs";
import { env, commit, provision } from "./store.mjs";
export const notice = (owner, parent, name) =>
  record("notice", { name }, { owner, parent });
export const job = (code, parent, data) =>
  record(
    "job",
    { state: "Sırada", attempt: 0, at: stamp(), ...data },
    { code, parent },
  );
export const aiEnabled = (t) => approved(t.company.slug, env);
export function latestAnalysis(t, id) {
  return t.rows
    .filter((a) => a.kind === "job" && a.parent === id && a.data.type === "ai")
    .sort((a, b) => (b.data.version || 0) - (a.data.version || 0))[0];
}
function analysis(r, version = 1, photo = null) {
  return job("ai-" + r.id + "-" + version, r.id, {
    type: "ai",
    provider: "supabase",
    version,
    photo,
    alarm: alarmCode(r),
  });
}
function canAnalyze(t, p, r) {
  return (
    aiEnabled(t) &&
    eligible(r) &&
    visible(p, r) &&
    (can(p, "assign") || (can(p, "perform") && r.owner === p.id))
  );
}
export function number(t, type) {
  let prefix = type + "-" + day(new Date(), t.company.zone).slice(0, 4) + "-";
  return (
    prefix +
    String(
      t.rows.reduce(
        (n, r) =>
          r.kind === "order" && r.code?.startsWith(prefix)
            ? Math.max(n, Number(r.code.slice(prefix.length)) || 0)
            : n,
        0,
      ) + 1,
    ).padStart(4, "0")
  );
}
export function view(t, p, x) {
  let list = t.rows.filter((r) => visible(p, r)),
    orders = list
      .filter((r) => r.kind === "order")
      .sort((a, b) => b.created.localeCompare(a.created)),
    assets = list.filter((r) => r.kind === "asset"),
    now = localTime(new Date(), t.company.zone);
  let detail = list.find(
      (r) => r.id === x.id && !["event", "file", "movement"].includes(r.kind),
    ),
    extra = {};
  if (detail) {
    extra = {
      detail,
      events: t.rows
        .filter(
          (r) => r.parent === detail.id && ["event", "file"].includes(r.kind),
        )
        .sort((a, b) => b.created.localeCompare(a.created)),
    };
    if (detail.kind === "asset") {
      extra.manuals = extra.events
        .filter((f) => f.kind === "file" && f.data.mime === "application/pdf")
        .map((f) => {
          let j = t.rows.find(
            (a) =>
              a.kind === "job" && a.parent === f.id && a.data.type === "pdf",
          );
          return {
            name: f.data.name,
            state: j?.data.state,
            revision: f.data.revision,
            language: f.data.language,
            hits: x.term
              ? j?.data.pages
                  ?.filter((p) => alias(p.text).includes(alias(x.term)))
                  .slice(0, 5)
              : [],
          };
        });
    }
    if (detail.kind === "order" && detail.data.type === "A") {
      extra.related = related(detail, orders, assets);
      const ai = latestAnalysis(t, detail.id)?.data;
      const active =
        !!ai && pending(ai.state) && ai.provider === "supabase" && aiEnabled(t);
      extra.ai = {
        state: active || !pending(ai?.state) ? ai?.state : "Kullanılamıyor",
        advice: ai?.advice,
        text: ai?.text,
        active,
        enabled: aiEnabled(t),
        canRequest: canAnalyze(t, p, detail) && !active,
        hasAlarm: !!alarmCode(detail),
        version: ai?.version || 0,
      };
    }
  }
  let counts = {},
    filtered = orders.filter((r) => {
      let d = r.data,
        a = assets.find((a) => a.id === r.asset);
      return (
        (!x.participant ||
          d.lines.some((l) =>
            l.sessions.some((s) => s.person === x.participant),
          )) &&
        (!x.impact || d.lines.some((l) => l.impact === x.impact)) &&
        (!x.section || a?.data.section === x.section) &&
        (!x.search ||
          alias(
            [
              r.code,
              d.symptom,
              d.alarm,
              a?.code,
              a?.data.name,
              a?.data.section,
            ].join(" "),
          ).includes(alias(x.search))) &&
        (!x.owner || x.owner === r.owner) &&
        (!x.asset || d.lines.some((l) => l.asset === x.asset))
      );
    });
  let analytics =
    can(p, "analytics") && +x.tab === 5
      ? report(filtered, x, t.company.zone)
      : {};
  filtered = filtered.filter(
    (r) =>
      (!x.from || day(r.created) >= x.from) &&
      (!x.to || day(r.created) <= x.to),
  );
  for (let f of x.filters || [])
    counts[f] = filtered.filter((r) => matches(r, f, p, now)).length;
  let selected = filtered.filter((r) => matches(r, x.filter || "Tümü", p, now));
  if (x.op === "CSV") {
    check(can(p, "export"));
    return {
      csv: [
        "Numara;Varlık;Açıklama;Durum;Bildirim",
        ...selected.map((r) =>
          [
            r.code,
            assets.find((a) => a.id === r.asset)?.code,
            r.data.symptom,
            r.data.status,
            day(r.created),
          ]
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^\s*[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(";"),
        ),
      ].join("\r\n"),
    };
  }
  let size = x.home ? 6 : 15,
    offset = (x.page || 0) * size;
  return {
    company: t.company,
    me: p.id,
    people: t.people.map(
      ({ id, name, role, username, grants, active, uid }) => ({
        id,
        name,
        role,
        active,
        grants,
        uid: !!uid,
        username: admin(p) ? username : undefined,
      }),
    ),
    counts,
    total: selected.length,
    orders: selected.slice(offset, offset + size),
    rows: list.filter((r) => !["order", "event", "file"].includes(r.kind)),
    history: admin(p)
      ? list.filter((r) => r.kind === "event").slice(0, 50)
      : [],
    ...analytics,
    now,
    ...extra,
  };
}
export async function mutate(t, p, x) {
  let { op, id } = x,
    rows = t.rows,
    changes = [],
    r = rows.find((a) => a.id === id && visible(p, a)),
    assets = rows.filter((a) => a.kind === "asset"),
    asset = assets.find((a) => a.id === x.asset && !a.data.archived);
  const managers = t.people.filter((a) => can(a, "assign")),
    notify = (people, parent, name) =>
      changes.push(...people.map((a) => notice(a.id, parent, name)));
  let before = r ? structuredClone(r.data) : null,
    oldOwner = r?.owner;
  if (op === "Personel") {
    check(admin(p));
    return { token: await provision(t, x, p) };
  }
  if (op === "Analiz iste") {
    check(canAnalyze(t, p, r));
    const previous = latestAnalysis(t, id)?.data;
    check(
      (previous?.version || 0) === x.version &&
        !(previous?.provider === "supabase" && pending(previous.state)),
      "Analiz durumu değişti. Sayfayı yenileyin.",
    );
    if (x.photo) {
      check(
        x.approved === true &&
          rows.some(
            (f) =>
              f.org === p.org &&
              f.kind === "file" &&
              f.parent === id &&
              f.id === x.photo &&
              f.data.mime.startsWith("image/"),
          ),
        "Fotoğraf onayı veya erişimi eksik.",
      );
    } else
      check(
        alarmCode(r),
        "Geçerli bir alarm kodu veya onaylı fotoğraf gerekli.",
      );
    const next = analysis(r, x.version + 1, x.photo || null);
    await commit(t, [
      next,
      record(
        "event",
        { op, photo: x.photo || null, version: next.data.version },
        { parent: id, reporter: p.id },
      ),
    ]);
    return { id };
  }
  if (op === "İnceleme aç") {
    check(
      can(p, "assign") &&
        r?.kind === "alert" &&
        !r.data.reason &&
        t.people.some((a) => a.id === x.owner && a.uid && can(a, "perform")),
    );
    let inv = order(
      r.asset,
      r.data.name,
      "Üretim devam ediyor",
      { investigation: true, stage: "Planlandı" },
      { code: number(t, "A"), owner: x.owner, reporter: p.id, parent: r.id },
    );
    r.data.reason = "İnceleme açıldı";
    r.data.investigation = inv.id;
    changes.push(
      inv,
      notice(x.owner, inv.id, inv.code + " · İnceleme görevi"),
      record("event", { op }, { parent: inv.id, reporter: p.id }),
    );
  } else if (op === "Arıza Bildir") {
    check(
      ["Üretim durdu", "Üretim devam ediyor", "Üretim yok"].includes(
        x.impact,
      ) &&
        can(p, "create") &&
        asset &&
        x.symptom?.trim() &&
        x.impact,
      "Varlık, belirti ve üretim durumunu seçin.",
    );
    let existing = rows.find(
      (o) =>
        o.kind === "order" &&
        o.data.request === x.request &&
        o.reporter === p.id,
    );
    if (x.request && existing) return { id: existing.id };
    before = null;
    oldOwner = null;
    r = order(
      asset.id,
      x.symptom,
      x.impact,
      {
        alarm: x.alarm,
        priority: x.priority,
        contact: x.contact,
        failure: x.failure,
        request: x.request,
        placement: asset.data,
      },
      { code: number(t, "A"), reporter: p.id },
    );
    notify(
      managers,
      r.id,
      r.code + " · " + r.data.symptom + (stopped(r) ? " · Üretim durdu" : ""),
    );
    if (aiEnabled(t) && alarmCode(r)) changes.push(analysis(r));
  } else if (
    ["asset", "plan", "material", "lookup", "action", "target"].includes(op)
  ) {
    check(
      (op === "material"
        ? can(p, "stock")
        : ["target", "action"].includes(op)
          ? can(p, "analytics")
          : op === "plan"
            ? can(p, "assign")
            : admin(p)) &&
        (!id || r?.kind === op),
    );
    check(x.name?.trim(), "Ad gerekli.");
    let data = { ...r?.data };
    for (let k of "name plant section group cost brand model serial critical step unit first lead checks warehouse sku min shelf period target actual due cause progress description category".split(
      " ",
    ))
      if (typeof x[k] === "string") data[k] = x[k];
    if (op === "plan") {
      check(!id);
      check(
        asset &&
          x.checks?.trim() &&
          /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x.first) &&
          Number.isFinite(Date.parse(x.first)) &&
          Number.isInteger(+x.step) &&
          +x.step > 0 &&
          +x.step <= 100 &&
          Number.isInteger(+x.lead) &&
          +x.lead >= 0 &&
          +x.lead <= 365 &&
          ["Gün", "Hafta", "Ay", "Yıl"].includes(x.unit),
      );
      data.n = 0;
    }
    if (op === "material") check(!id && x.sku && x.unit && x.warehouse);
    if (op === "material" && !r) {
      check(
        Number.isFinite(+x.balance) &&
          Number.isFinite(+x.min) &&
          +x.balance >= 0 &&
          +x.min >= 0,
      );
      Object.assign(data, { balance: +x.balance, reservations: {} });
    }
    r ??= record(op, data, { asset: asset?.id, code: x.code || null });
    r.data = data;
    if (op === "action") {
      if (x.parent) {
        check(rows.some((a) => a.kind === "target" && a.id === x.parent));
        r.parent = x.parent;
      }
      check(t.people.some((s) => s.id === x.owner && s.active));
      r.owner = x.owner;
      notify(
        [r.owner].map((id) => ({ id })),
        r.id,
        x.name,
      );
    }
  } else if (op === "Arşivle") {
    check(admin(p) && ["asset", "lookup", "plan"].includes(r?.kind));
    r.data.archived = true;
  } else if (op === "Okundu") {
    check(r?.kind === "notice");
    r.data.read = stamp();
  } else if (op === "Abone ol") {
    check(
      /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com)\//i.test(
        x.subscription.endpoint,
      ),
    );
    r = record(
      "subscription",
      { subscription: x.subscription },
      { owner: p.id },
    );
    changes.push(notice(p.id, null, "Deneme bildirimi"));
  } else if (["Giriş", "Ayır", "Tüket", "İade", "Transfer"].includes(op)) {
    let m = rows.find((a) => a.id === x.material && a.kind === "material");
    check(
      m &&
        (can(p, "stock") ||
          (["Tüket", "İade"].includes(op) &&
            can(p, "perform") &&
            r?.owner === p.id)),
    );
    if (["Ayır", "Tüket", "İade"].includes(op))
      check(
        r?.kind === "order" &&
          open(r) &&
          r.data.lines.some((l) => l.asset === x.asset),
      );
    check(typeof x.request === "string" && x.request.length === 36);
    if (rows.some((v) => v.kind === "movement" && v.code === x.request))
      return { id: m.id };
    postStock(m, x, r);
    if (op === "Transfer") {
      let dest = rows.find(
        (a) =>
          a.kind === "material" &&
          a.id === x.dest &&
          a.id !== m.id &&
          a.data.unit === m.data.unit &&
          a.data.sku === m.data.sku,
      );
      check(dest, "Aynı malzemenin farklı ambarını seçin.");
      dest.data.balance += +x.qty;
      changes.push(dest);
    }
    changes.push(
      record(
        "movement",
        { op, qty: +x.qty, material: m.id, dest: x.dest },
        {
          code: x.request,
          parent: r?.id,
          asset: x.asset || null,
          reporter: p.id,
        },
      ),
    );
    if (r) changes.push(m);
    else {
      r = m;
      before = null;
    }
  } else if (op === "Dosya") {
    check(r && ["order", "asset", "action"].includes(r.kind) && x.objectKey);
    let f = record(
      "file",
      {
        name: x.name,
        key: x.objectKey,
        mime: x.mime,
        revision: x.revision,
        language: x.language,
      },
      { parent: id, reporter: p.id },
    );
    changes.push(f);
    if (x.mime === "application/pdf" && r.kind === "asset")
      changes.push(job("pdf-" + f.id, f.id, { type: "pdf" }));
  } else if (op === "Uyarıyı kapat") {
    check(r?.kind === "alert" && can(p, "assign") && x.reason);
    r.data.reason = x.reason;
  } else {
    check(r?.kind === "order");
    transition(r, p, x, t.people, assets);
    if (op === "Ata")
      notify(
        t.people.filter((a) => [r.owner, ...r.data.helpers].includes(a.id)),
        r.id,
        r.code + " · Yeni göreviniz var",
      );
    if (op === "Kontrole Gönder")
      notify(
        t.people.filter((a) => can(a, "close")),
        id,
        r.code + " · Kontrol bekliyor",
      );
    if (op === "Düzeltmeye Gönder" && r.owner)
      changes.push(notice(r.owner, id, r.code + " · Düzeltme istendi"));
  }
  changes.unshift(r);
  if (op !== "Okundu" && op !== "Abone ol") {
    let fields = {};
    for (let k of Object.keys(r.data))
      if (
        !["contact", "request"].includes(k) &&
        JSON.stringify(before?.[k]) !== JSON.stringify(r.data[k])
      )
        fields[k] = [before?.[k], r.data[k]];
    changes.push(
      record(
        "event",
        {
          op,
          reason: x.reason,
          fields,
          oldOwner,
          owner: r.owner,
          correlation: uid(),
        },
        { parent: r.id, reporter: p.id },
      ),
    );
  }
  await commit(t, changes);
  return { id: r.id };
}
export const duePlan = (r) =>
  nextDate(r.data.first, r.data.n, r.data.step, r.data.unit);
