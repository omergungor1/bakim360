"use client";
import { useState, useEffect } from "react";
import { Field, Modal, date, time } from "./ui";
import {
  admin,
  can,
  open,
  roles,
  rights,
  defaults,
  day,
  nextDate,
  elapsed,
} from "../lib/domain.mjs";
import QRCode from "qrcode";
import { ArrowLeft, Paperclip, Printer } from "lucide-react";
const impact = ["Üretim devam ediyor", "Üretim durdu", "Üretim yok"];
const names = {
  report: "Arıza Bildir",
  asset: "Varlık",
  material: "Malzeme",
  plan: "Periyodik bakım",
  staff: "Personel",
  action: "Aksiyon",
  target: "KPI hedefi",
  lookup: "Tanım",
  filter: "Filtrele",
  columns: "Sütunlar",
  profile: "Profil",
  link: "Tek kullanımlık bağlantı",
  push: "Web bildirimleri",
  dismiss: "Uyarıyı kapat",
};
const labels = [
  "İş açma",
  "Atama",
  "Uygulama",
  "Kapatma",
  "Yeniden açma",
  "Geçmiş",
  "Stok",
  "Analiz",
  "Dışa aktarma",
];
export function Forms({
  modal,
  show,
  hidden,
  hide,
  columns,
  me,
  data,
  assets,
  run,
  go,
  q,
  error,
  busy,
  all,
  fail,
  api,
}) {
  const { type: t, r, request, url } = modal,
    d = t === "filter" ? q : r?.data || r || {},
    close = () => show(null);
  const [role, setRole] = useState(r?.role || roles[3]),
    [found, find] = useState([]),
    [selected, select] = useState(modal.asset || r?.asset || ""),
    [msg, message] = useState("");
  let people = data.people.filter((p) => p.active),
    users = people.map((p) => [p.id, p.name]),
    machines = assets
      .filter((a) => !a.data.archived)
      .map((a) => [
        a.id,
        a.code + " · " + a.data.name + " · " + (a.data.section || ""),
      ]);
  function field(
    name,
    label,
    options,
    required = true,
    value = d[name],
    props = {},
  ) {
    return (
      <Field
        key={name}
        {...{ name, label, required, value }}
        {...(Array.isArray(options) ? { options } : { type: options })}
        {...props}
      />
    );
  }
  let code = field("code", "Kod", "text", true, r?.code, {
      readOnly: !!r?.code,
    }),
    name = field("name", "Ad"),
    machine = field(
      "asset",
      "Varlık",
      machines,
      t !== "filter" && t !== "action",
      t === "filter" ? q.asset : selected,
      { onChange: (e) => select(e.target.value) },
    );
  useEffect(() => {
    if (t === "report" && selected) {
      let live = true;
      api({ op: "Liste", filter: "Açık", asset: selected })
        .then((v) => {
          if (live) find(v.orders);
        })
        .catch(() => {});
      return () => {
        live = false;
      };
    }
  }, [selected, t, api]);
  async function submit(e) {
    e.preventDefault();
    let fd = new FormData(e.currentTarget),
      x = { ...Object.fromEntries(fd), op: names[t] || t, request, id: r?.id };
    if (t === "filter") return go(q.tab, { ...Object.fromEntries(fd) }, true);
    if (t === "columns") {
      hide(columns.filter((c) => !fd.has(c)));
      return close();
    }
    if (t === "profile") {
      try {
        await (
          await navigator.serviceWorker.getRegistration()
        )?.pushManager
          .getSubscription()
          .then((s) => s?.unsubscribe());
      } catch {}
      return run({ op: "Çıkış" }, () =>
        location.replace("/giris/" + data.company.slug),
      );
    }
    if (t === "push") {
      try {
        if (!data.vapid) return message("Sunucuda Web Push yapılandırılmadı.");
        if (
          !window.PushManager ||
          (await Notification.requestPermission()) !== "granted"
        )
          return message("Bildirim izni verilmedi veya cihaz desteklemiyor.");
        x = {
          op: "Abone ol",
          subscription: await (
            await navigator.serviceWorker.ready
          ).pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: data.vapid,
          }),
        };
      } catch {
        return message("Abonelik oluşturulamadı.");
      }
    }
    if (t === "staff")
      Object.assign(x, {
        active: fd.has("active"),
        grants: fd.getAll("grants"),
        reset: fd.has("reset"),
      });
    if (t === "Ata") x.helpers = fd.getAll("helpers");
    if (t === "action" && r?.kind === "target") {
      delete x.id;
      x.parent = r.id;
    }
    if (["asset", "material", "plan", "target", "action", "lookup"].includes(t))
      x.op = t;
    if (t === "report") return run(x, (v) => go(1, { id: v.id }));
    if (["Giriş", "Transfer", "Ayır", "Tüket", "İade"].includes(t)) {
      if (r.kind === "material") {
        delete x.id;
        x.material = r.id;
      }
    }
    run(x);
  }
  let line = r?.data?.lines?.find((l) => l.asset === selected);
  let content = {
    dismiss: (
      <>
        <p>{d.name}</p>
        {d.ids?.map((id) => (
          <button type="button" key={id} onClick={() => go(1, { id })}>
            {data.orders.find((o) => o.id === id)?.code ||
              "Destekleyen kaydı aç"}
          </button>
        ))}
        <button
          type="button"
          onClick={() =>
            show({ type: "İnceleme aç", r, request: crypto.randomUUID() })
          }
        >
          İnceleme aç
        </button>
        {field("reason", "Kapatma gerekçesi")}
      </>
    ),
    "İnceleme aç": field(
      "owner",
      "Sorumlu",
      people
        .filter((p) => p.uid && can(p, "perform"))
        .map((p) => [p.id, p.name]),
    ),
    profile: (
      <>
        <h2>{me.name}</h2>
        <p>
          {me.role} · {data.company.name}
        </p>
      </>
    ),
    push: (
      <p>Bu cihazda bildirimlere izin verin ve deneme bildirimi alın. {msg}</p>
    ),
    columns: columns.map((c) => (
      <label key={c}>
        <input type="checkbox" name={c} defaultChecked={!hidden.includes(c)} />
        {c}
      </label>
    )),
    filter: (
      <>
        {field("from", "Bildirim başlangıcı", "date", false)}
        {field("to", "Bildirim sonu", "date", false)}
        {machine}
        {field("owner", "Sorumlu", users, false)}
        {field("participant", "Çalışan", users, false)}
        {field("impact", "Üretim", impact, false)}
        {field("section", "Bölüm", "text", false)}
      </>
    ),
    report: (
      <>
        <Scanner machines={machines} select={select} />
        <div key={selected}>{machine}</div>
        {found.map((o) => (
          <button
            key={o.id}
            type="button"
            className="warning"
            onClick={() => go(1, { id: o.id })}
          >
            Açık · {o.code} · {o.data.symptom} →
          </button>
        ))}
        {field("symptom", "Gözlenen belirti", "area")}
        {field("impact", "Üretim durumu", impact)}
        {field(
          "priority",
          "Öncelik",
          ["Normal", "Yüksek", "Kritik"],
          true,
          "Normal",
        )}
        {field("alarm", "Alarm kodu", "text", false)}
        {field("failure", "Arıza zamanı", "datetime-local", false)}
        {field("contact", "İletişim", "tel", false)}
      </>
    ),
    asset: (
      <>
        {code}
        {name}
        {[
          "Tesis",
          "Bölüm",
          "Masraf merkezi",
          "Grup",
          "Seri numarası",
          "Marka",
          "Model",
        ].map((s, i) =>
          field(
            ["plant", "section", "cost", "group", "serial", "brand", "model"][
              i
            ],
            s,
            "text",
            i < 2,
          ),
        )}
        {field(
          "critical",
          "Kritiklik",
          ["Normal", "Yüksek", "Kritik"],
          true,
          d.critical || "Normal",
        )}
      </>
    ),
    lookup: (
      <>
        {code}
        {name}
        {field("category", "Kategori", [
          "Neden",
          "Bileşen",
          "Belirti",
          "Yöntem",
          "İş türü",
          "Öncelik",
          "Bekleme",
          "Vardiya",
        ])}
      </>
    ),
    material: (
      <>
        {code}
        {name}
        {field("sku", "Malzeme kodu")}
        {field("warehouse", "Ambar")}
        {field("shelf", "Raf", "text", false)}
        {field("unit", "Birim")}
        {field("balance", "Açılış miktarı", "number", true, 0, {
          min: 0,
          step: "any",
        })}
        {field("min", "Alt sınır", "number", true, 0, { min: 0, step: "any" })}
      </>
    ),
    plan: (
      <>
        {code}
        {name}
        {machine}
        {field("first", "İlk bakım", "datetime-local")}
        {field("step", "Tekrar aralığı", "number", true, 1, { min: 1 })}
        {field("unit", "Dönem", ["Gün", "Hafta", "Ay", "Yıl"], true, "Ay")}
        {field("lead", "Kaç gün önce açılsın?", "number", true, 7, { min: 0 })}
        {field("checks", "Kontroller (her satıra bir madde)", "area")}
      </>
    ),
    target: (
      <>
        {name}
        {field("period", "Dönem (ör. 2026 Ç4)")}
        {field("unit", "Birim")}
        {field("target", "Hedef", "number")}
        {field("actual", "Gerçekleşen", "number")}
      </>
    ),
    action: (
      <>
        {field(
          "name",
          "Aksiyon",
          "text",
          true,
          r?.kind === "target" ? d.name + " iyileştirmesi" : d.name,
        )}
        {machine}
        {field("owner", "Sorumlu", users, true, r?.owner)}
        {field("cause", "Neden")}
        {field("description", "Plan ve doğrulama", "area")}
        {field("due", "Termin", "date")}
        {field(
          "progress",
          "Durum",
          ["Açık", "Devam ediyor", "Doğrulandı", "Kapalı"],
          true,
          d.progress || "Açık",
        )}
      </>
    ),
    staff: (
      <>
        {field("name", "Ad soyad")}
        {field("username", "Kullanıcı adı")}
        {field("role", "Rol", roles, true, role, {
          onChange: (e) => setRole(e.target.value),
        })}
        <label>
          <input
            type="checkbox"
            name="active"
            defaultChecked={r?.active ?? true}
          />
          Aktif
        </label>
        {r && (
          <label>
            <input name="reset" type="checkbox" />
            Yeni şifre bağlantısı oluştur
          </label>
        )}
        <div className="checks" key={role}>
          {rights.map((v, i) => (
            <label key={v}>
              <input
                name="grants"
                type="checkbox"
                value={v}
                disabled={role === roles[0]}
                defaultChecked={(role === r?.role
                  ? r.grants
                  : defaults[roles.indexOf(role)]
                ).includes(v)}
              />
              {labels[i]}
            </label>
          ))}
        </div>
      </>
    ),
    Ata: (
      <>
        {field(
          "owner",
          "Sorumlu",
          people
            .filter((p) => p.uid && can(p, "perform"))
            .map((p) => [p.id, p.name]),
          true,
          r?.owner,
        )}
        <p>Diğer katılımcılar</p>
        {people
          .filter((p) => can(p, "perform"))
          .map((p) => (
            <label key={p.id}>
              <input
                name="helpers"
                value={p.id}
                type="checkbox"
                defaultChecked={d.helpers?.includes(p.id)}
              />
              {p.name}
            </label>
          ))}
      </>
    ),
    "Varlık ekle": (
      <>
        {machine}
        {field("impact", "Üretim durumu", impact)}
      </>
    ),
    Başlat: field("shift", "Vardiya"),
    "Devam Et": field("shift", "Vardiya"),
    Kaydet: (
      <>
        {field("component", "Bileşen", "text", true, line?.component)}
        {field(
          "cause",
          "Doğrulanan neden veya bilinmeme gerekçesi",
          "text",
          true,
          line?.cause,
        )}
        {field(
          "method",
          "Yöntem",
          [
            "16 Resetlendi",
            "18 Ayarlandı",
            "20 Değiştirildi",
            "Onarıldı",
            ...all("lookup")
              .filter((a) => a.data.category === "Yöntem" && !a.data.archived)
              .map((a) => a.code + " " + a.data.name),
          ],
          true,
          line?.method,
        )}
        {field("work", "Yapılan iş", "area", true, line?.work)}
        {field(
          "outcome",
          "Sonuç",
          ["Geçici", "Kalıcı", "Bilinmiyor"],
          true,
          line?.outcome || "Bilinmiyor",
        )}
        {!line?.parts.length && (
          <label>
            <input type="checkbox" name="none" defaultChecked={line?.none} />
            Malzeme veya hizmet kullanılmadı
          </label>
        )}
        {line?.checks.map((c, i) => (
          <div key={i}>
            {field(
              "check" + i,
              c.name,
              ["Uygun", "Uygun değil", "Atlandı"],
              true,
              c.result,
            )}
            {field(
              "note" + i,
              "Ölçüm ve birim / atlama nedeni",
              "text",
              false,
              c.note,
            )}
          </div>
        ))}
      </>
    ),
  }[t];
  if (["Giriş", "Transfer", "Ayır", "Tüket", "İade"].includes(t))
    content = (
      <>
        {r.kind === "order" &&
          field(
            "material",
            "Malzeme",
            all("material").map((m) => [
              m.id,
              m.data.name +
                " · " +
                m.data.warehouse +
                " · " +
                m.data.balance +
                " " +
                m.data.unit,
            ]),
          )}
        {t === "Transfer" &&
          field(
            "dest",
            "Hedef ambar",
            all("material")
              .filter(
                (m) =>
                  m.id !== r.id &&
                  m.data.sku === d.sku &&
                  m.data.unit === d.unit,
              )
              .map((m) => [m.id, m.data.warehouse]),
          )}
        {field("qty", "Miktar", "number", true, 1, { step: "any", min: 0 })}
      </>
    );
  return (
    <Modal title={names[t] || t} close={close} error={error}>
      {url ? (
        <>
          <p>
            30 dakika geçerlidir. Bağlantıyı yalnızca hesap sahibiyle paylaşın.
          </p>
          <textarea readOnly value={url} />
          <button onClick={() => navigator.clipboard.writeText(url)}>
            Kopyala
          </button>
          <a
            href={
              "https://wa.me/?text=" +
              encodeURIComponent("Bakım 360 şifrenizi belirleyin " + url)
            }
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp ile paylaş
          </a>
        </>
      ) : (
        <form onSubmit={submit}>
          {modal.asset && (
            <input type="hidden" name="asset" value={modal.asset} />
          )}
          {content ||
            field("reason", t === "Not ekle" ? "Not" : "Gerekçe", "area")}
          <button className="primary" disabled={busy}>
            {{
              profile: "Çıkış yap",
              filter: "Uygula",
              report: "Arıza Bildir",
              push: "Etkinleştir ve dene",
            }[t] || "Kaydet"}
          </button>
        </form>
      )}
    </Modal>
  );
}

function Label({ r }) {
  let [qr, set] = useState("");
  useEffect(() => {
    QRCode.toDataURL(location.origin + "/?tab=3&id=" + r.id).then(set);
  }, [r.id]);
  return (
    <div className="label">
      {qr && (
        <div
          style={{
            width: 160,
            height: 160,
            background: "url(" + qr + ") center/contain",
          }}
        />
      )}
      <b>
        {r.code} · {r.data.name}
      </b>
      <p>{r.data.section}</p>
      <button onClick={() => window.print()}>
        <Printer />
        Etiketi yazdır
      </button>
    </div>
  );
}
export function Details({
  data,
  asset,
  all,
  me,
  who,
  run,
  go,
  q,
  popup,
  show,
  save,
  busy,
}) {
  const r = data.detail,
    d = r.data,
    k = r.kind,
    O = k === "order",
    active = O && open(r),
    work = active && d.stage !== "Tamamlandı",
    manager = can(me, "assign"),
    worker =
      can(me, "perform") &&
      (admin(me) || r.owner === me.id || d.helpers?.includes(me.id)),
    back = () => go(q.tab, { id: "", page: q.page }, true);
  const act = (op, a, form = false) => (
    <button
      key={op}
      disabled={busy}
      onClick={() =>
        form
          ? show({ type: op, r, asset: a, request: crypto.randomUUID() })
          : run({ id: r.id, asset: a, op })
      }
    >
      {op}
    </button>
  );
  const jump = (id) => go(1, { id });
  const props = {
    plant: "Tesis",
    section: "Bölüm",
    cost: "Masraf merkezi",
    group: "Grup",
    brand: "Marka",
    model: "Model",
    serial: "Seri no",
    critical: "Kritiklik",
    first: "İlk tarih",
    step: "Aralık",
    unit: "Birim",
    lead: "Ön süre (gün)",
    checks: "Kontrol listesi",
    warehouse: "Ambar",
    shelf: "Raf",
    balance: "Stok",
    min: "Alt sınır",
    sku: "Malzeme kodu",
    cause: "Neden",
    due: "Termin",
    description: "Plan",
    progress: "Durum",
    alarm: "Alarm",
    priority: "Öncelik",
    failure: "Arıza zamanı",
    contact: "İletişim",
    stage: "Aşama",
    status: "Durum",
    reason: "Gerekçe",
  };
  return (
    <div className="details">
      <button onClick={back}>
        <ArrowLeft />
        Listeye dön
      </button>
      <h1>
        {r.code} {O ? d.symptom : d.name}
      </h1>
      <div className="actions">
        {work && manager && act("Ata", null, true)}
        {work && manager && d.type === "A" && act("Varlık ekle", null, true)}
        {work && me.id === r.owner && !d.accepted && act("Kabul Et")}
        {work && worker && act("Kontrole Gönder")}
        {active && d.stage === "Tamamlandı" && can(me, "close") && (
          <>
            {act("Kapat")}
            {act("Düzeltmeye Gönder", null, true)}
          </>
        )}
        {active && act("Not ekle", null, true)}
        {active && can(me, "close") && act("İptal", null, true)}
        {O && !active && can(me, "reopen") && act("Yeniden Aç", null, true)}
        {k === "asset" && (
          <>
            <button onClick={() => go(1, { asset: r.id })}>İş geçmişi</button>
            {can(me, "create") && (
              <button onClick={() => popup("report", { asset: r.id })}>
                Arıza Bildir
              </button>
            )}
            {admin(me) && <button onClick={() => popup(k, r)}>Düzenle</button>}
          </>
        )}
        {k === "action" && can(me, "analytics") && (
          <button onClick={() => popup(k, r)}>Güncelle</button>
        )}
        {admin(me) &&
          !d.archived &&
          ["asset", "plan", "lookup"].includes(k) &&
          act("Arşivle", null, true)}
        {k === "material" && can(me, "stock") && (
          <>
            {act("Giriş", null, true)}
            {act("Transfer", null, true)}
          </>
        )}
      </div>
      <section className="panel box">
        <h2>
          {O
            ? d.type === "A"
              ? "Arıza Detayı"
              : "Periyodik bakım"
            : "Genel bilgiler"}
        </h2>
        <p>
          {date(r.created)} · {time(r.created)}{" "}
          {r.reporter && " · Bildiren " + who(r.reporter)}
        </p>
        {(O || r.owner) && (
          <p>
            Sorumlu · {who(r.owner)} {d.accepted && "· Kabul edildi"}
          </p>
        )}
        {r.asset && (
          <button className="link" onClick={() => go(3, { id: r.asset })}>
            {asset(r.asset)?.code} · {asset(r.asset)?.data.name}
          </button>
        )}
        <div className="facts">
          {Object.entries(props).map(
            ([key, label]) =>
              d[key] != null && (
                <div key={key}>
                  <p>{label}</p>
                  {String(d[key])}
                </div>
              ),
          )}
          {k === "material" && (
            <div>
              Kullanılabilir ·{" "}
              {d.balance -
                Object.values(d.reservations).reduce((s, n) => s + n, 0)}{" "}
              {d.unit}
            </div>
          )}
        </div>
        {k === "asset" && <Label r={r} />}
        {k === "material" &&
          all("movement")
            .filter((m) => [m.data.material, m.data.dest].includes(r.id))
            .map((m) => (
              <p key={m.id}>
                {date(m.created)} · {m.data.op} · {m.data.qty} {d.unit}
              </p>
            ))}
      </section>
      {O &&
        d.lines.map((l) => {
          let id = l.asset,
            mine = l.sessions.find((s) => s.person === me.id && !s.end);
          return (
            <section key={id} className="panel box">
              <h2>
                {asset(id)?.code} · {asset(id)?.data.name}
              </h2>
              <p>
                {l.impact} · Duruş {Math.round(elapsed(l.stops))} dk
              </p>
              <div className="actions">
                {work &&
                  worker &&
                  r.owner &&
                  (mine ? (
                    <>
                      {act("Beklet", id, true)}
                      {act("Çalışmayı Bitir", id)}
                    </>
                  ) : (
                    act(
                      d.stage === "Beklemede" ? "Devam Et" : "Başlat",
                      id,
                      true,
                    )
                  ))}
                {active &&
                  (worker || manager) &&
                  l.impact === "Üretim durdu" &&
                  act("Üretimi Başlatıldı Olarak Kaydet", id)}
              </div>
              {l.sessions.map((s, i) => (
                <p key={i}>
                  {who(s.person)} · {s.shift} · {date(s.start)} {time(s.start)}{" "}
                  – {s.end ? time(s.end) : "Çalışılıyor"}
                </p>
              ))}
              <h2>Yapılan İş</h2>
              <p>
                {[l.component, l.cause, l.method, l.work, l.outcome]
                  .filter(Boolean)
                  .join(" · ") || "Sonuç kaydedilmedi."}
              </p>
              {l.checks.map((c, i) => (
                <p key={i}>
                  {c.name} · {c.result || "Yanıt bekliyor"} {c.note}
                </p>
              ))}
              {work && worker && act("Kaydet", id, true)}
              <h2>Malzeme ve hizmet</h2>
              {l.parts.map((m, i) => (
                <p key={i}>
                  {m.name} · {m.qty} {m.unit}
                </p>
              ))}
              {l.none && !l.parts.length && <p>Kullanılmadı</p>}
              <div className="actions">
                {work && can(me, "stock") && act("Ayır", id, true)}
                {work &&
                  (can(me, "stock") || (worker && r.owner === me.id)) && (
                    <>
                      {act("Tüket", id, true)}
                      {act("İade", id, true)}
                    </>
                  )}
              </div>
            </section>
          );
        })}
      {data.related && (
        <section className="panel box">
          <h2>İlişkili İş Emirleri</h2>
          {data.related.map((o) => (
            <button key={o.id} className="row" onClick={() => jump(o.id)}>
              <div>
                {o.code} · {asset(o.asset)?.code} · {o.data.symptom}
                <p>
                  {date(o.created)} ·{" "}
                  {
                    [
                      "",
                      "Model ve belirti",
                      "Model ve alarm",
                      "Varlık ve belirti",
                      "Varlık ve alarm",
                    ][o.score]
                  }{" "}
                  · {o.data.lines[0].work} · {o.data.lines[0].outcome}
                </p>
              </div>
            </button>
          ))}
          {!data.related.length && <p>Eşleşen geçmiş arıza yok.</p>}
          <h2>Yapay Zekâ Yorumu</h2>
          <Analysis
            key={r.id + "-" + data.ai?.version}
            data={data}
            run={run}
            busy={busy}
          />
        </section>
      )}
      <section className="panel box">
        <h2>Geçmiş ve Ekler</h2>
        {["order", "asset", "action"].includes(k) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(new FormData(e.currentTarget));
            }}
          >
            <input type="hidden" name="id" value={r.id} />
            {k === "asset" && (
              <>
                <Field name="revision" label="Belge revizyonu" />
                <Field name="language" label="Dil" value="Türkçe" />
              </>
            )}
            <input
              required
              aria-label="Dosya"
              type="file"
              name="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
            />
            <button>
              <Paperclip />
              Ekle · en fazla 8 MB
            </button>
          </form>
        )}
        {data.manuals?.length > 0 && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(3, { term: e.currentTarget.term.value }, true);
              }}
            >
              <Field label="Kılavuzlarda ara" name="term" value={q.term} />
              <button>Ara</button>
            </form>
            {data.manuals.map((m, i) => (
              <div key={i}>
                <b>
                  {m.name} · {m.revision} {m.language} · {m.state}
                </b>
                {m.hits?.map((h) => (
                  <p key={h.page}>
                    Sayfa {h.page} · {h.text}
                  </p>
                ))}
              </div>
            ))}
          </>
        )}
        {data.events.map((e) =>
          e.kind === "file" ? (
            <Attachment key={e.id} file={e} run={run} save={save} />
          ) : (
            <p className="event" key={e.id}>
              {date(e.created)} {time(e.created)} ·{" "}
              {e.reporter ? who(e.reporter) : "Sistem"} ·{" "}
              {names[e.data.op] || e.data.op} {e.data.reason}{" "}
              {e.data.op === "Ata" && "→ " + who(e.data.owner)}
            </p>
          ),
        )}
      </section>
    </div>
  );
}

function Analysis({ data, run, busy }) {
  const [photo, choose] = useState("");
  const [approved, confirm] = useState(false);
  const ai = data.ai;
  if (!ai) return null;
  const photos = data.events.filter(
    (f) => f.kind === "file" && f.data.mime.startsWith("image/"),
  );
  const labels = {
    summary: "Özet",
    causes: "Olası nedenler",
    observations: "Güvenli gözlemler",
    limitations: "Sınırlamalar",
  };
  return (
    <div className="grid gap-3">
      <p role="status">
        {ai.state ||
          (!ai.enabled
            ? "Bu kurum için AI Bridge etkin değil."
            : !ai.hasAlarm
              ? "Analiz için alarm kodu veya onaylı bir fotoğraf gerekli."
              : "Henüz analiz istenmedi.")}
      </p>
      {ai.advice && (
        <>
          {Object.entries(labels).map(([key, label]) => (
            <div key={key}>
              <b>{label}</b>
              <p>{ai.advice[key]}</p>
            </div>
          ))}
          <p className="warning">
            Bu yorum bilgi amaçlıdır. Müdahale ve devreye alma kararlarında
            yetkili personel ve tesis prosedürleri esastır.
          </p>
        </>
      )}
      {ai.text && !ai.advice && <p>{ai.text}</p>}
      {ai.canRequest && (photos.length > 0 || ai.hasAlarm) && (
        <>
          {photos.length > 0 && (
            <label>
              Analize eklenecek fotoğraf
              <select
                value={photo}
                onChange={(e) => {
                  choose(e.target.value);
                  confirm(false);
                }}
              >
                <option value="">Fotoğraf gönderme</option>
                {photos.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.data.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {photo && (
            <label>
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => confirm(e.target.checked)}
              />
              Fotoğrafı kontrol ettim. Kişisel veya gizli bilgi içermiyor. AI
              Bridge ile paylaşılmasını onaylıyorum.
            </label>
          )}
          {ai.state === "Manuel kontrol gerekiyor" && (
            <p>
              Yeni istekten önce AI Bridge kuyruğunu kontrol edin. Önceki işlem
              hâlâ sürüyor olabilir.
            </p>
          )}
          <button
            disabled={busy || (photo ? !approved : !ai.hasAlarm)}
            onClick={() =>
              run({
                op: "Analiz iste",
                id: data.detail.id,
                version: ai.version,
                photo,
                approved,
              })
            }
          >
            {photo
              ? "Fotoğrafla analiz iste"
              : ai.state
                ? "Alarmı yeniden analiz et"
                : "Alarmı analiz et"}
          </button>
        </>
      )}
    </div>
  );
}

function Attachment({ file, run, save }) {
  const [url, set] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  let d = file.data;
  return (
    <div>
      <button
        className="link"
        onClick={() =>
          run({ op: "İndir", id: file.id }, (b) => save(b, d.name))
        }
      >
        {d.name} · İndir
      </button>
      {d.mime.startsWith("image/") && (
        <button
          onClick={() =>
            url
              ? set("")
              : run({ op: "İndir", id: file.id }, (b) =>
                  set(URL.createObjectURL(b)),
                )
          }
        >
          {url ? "Önizlemeyi kapat" : "Önizle"}
        </button>
      )}
      {url && (
        <div
          role="img"
          aria-label={d.name}
          style={{
            height: 300,
            background: "url(" + url + ") center/contain no-repeat",
          }}
        />
      )}
    </div>
  );
}
function Scanner({ machines, select }) {
  let [msg, set] = useState("");
  return (
    <label>
      QR etiketi tara
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={async (e) => {
          let file = e.target.files[0];
          try {
            if (!file || file.size > 8388608) throw Error();
            let detector = new BarcodeDetector({ formats: ["qr_code"] });
            let [code] = await detector.detect(file),
              url = new URL(code.rawValue);
            let found = machines.find(
              ([id]) =>
                url.origin === location.origin &&
                url.searchParams.get("id") === id,
            );
            if (!found) throw Error();
            select(found[0]);
            set(found[1]);
          } catch {
            set("Kod okunamadı veya cihaz desteklemiyor. Listeden seçin.");
          }
        }}
      />
      <small>{msg}</small>
    </label>
  );
}
