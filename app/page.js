"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarClock,
  Boxes,
  Warehouse,
  ChartNoAxesCombined,
  ListChecks,
  Settings2,
  Bell,
  PanelLeft,
  Search,
  Plus,
  Factory,
  ChevronRight,
  ArrowRight,
  CalendarDays,
  CirclePause,
  TriangleAlert,
  Timer,
  LogOut,
  ChevronLeft,
  SlidersHorizontal,
  MoreHorizontal,
  Download,
  Printer,
  Menu,
  Check,
  Clock3,
} from "lucide-react";
import {
  can,
  admin,
  filters,
  uid,
  day,
  nextDate,
  open,
  stopped,
  alias,
} from "../lib/domain.mjs";
import { Brand, Login, Modal, Field, date, time, initials } from "./ui";
import Loader from "./Loader";
import { Forms, Details } from "./work";
const tabs = [
    "Genel Bakış",
    "İş Emirleri",
    "Periyodik Bakım",
    "Varlıklar",
    "Malzeme ve Ambar",
    "İş Zekâsı",
    "Aksiyonlar",
    "Yönetim",
    "Bildirimler",
  ],
  icons = [
    LayoutDashboard,
    ClipboardList,
    CalendarClock,
    Boxes,
    Warehouse,
    ChartNoAxesCombined,
    ListChecks,
    Settings2,
    Bell,
  ];
const kinds = [
  "",
  "order",
  "plan",
  "asset",
  "material",
  "",
  "action",
  "staff",
  "notice",
];
const initial = { tab: 0, page: 0, filter: "Tümü", search: "" };
export async function api(x) {
  let form = x instanceof FormData;
  let res = await fetch("/api", {
    method: "POST",
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? x : JSON.stringify(x),
  });
  if (res.ok && x.op === "İndir") return res.blob();
  let data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function save(blob, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function App() {
  const router = useRouter();
  let [data, set] = useState(),
    [q, query] = useState(initial),
    [modal, show] = useState(),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [mini, toggle] = useState(false),
    [entry, login] = useState({}),
    [menu, expand] = useState(false),
    [hidden, hide] = useState([]),
    seq = useRef(0);
  let { tab, id } = q;
  const fail = useCallback(
    (e) =>
      err(
        e.message === "Failed to fetch"
          ? "Bağlantıyı kontrol edin."
          : e.message,
      ),
    [],
  );
  const refresh = useCallback(
    async function refresh(state) {
      let n = ++seq.current;
      try {
        let d = await api({ ...state, op: "Liste", home: state.tab === 0 });
        if (n === seq.current) set({ ...d, loadedQuery: state });
      } catch (e) {
        if (n === seq.current) fail(e);
      }
    },
    [fail],
  );
  useEffect(() => {
    let load = () => {
      login({
        slug: decodeURIComponent(location.pathname.split("/")[2] || ""),
        token: location.hash.slice(1),
      });
      let s = {
        ...initial,
        ...Object.fromEntries(new URLSearchParams(location.search)),
      };
      s.tab = Number(s.tab);
      s.page = Number(s.page);
      query(s);
      refresh(s);
      show(null);
      err("");
    };
    queueMicrotask(load);
    window.addEventListener("popstate", load);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => window.removeEventListener("popstate", load);
  }, [refresh]);
  useEffect(() => {
    if (data?.loadedQuery !== q || modal || busy) return;
    let polling = false;
    const h = setInterval(
      async () => {
        if (document.hidden || polling) return;
        polling = true;
        await refresh(q);
        polling = false;
      },
      data?.ai?.active ? 5000 : 30000,
    );
    return () => clearInterval(h);
  }, [q, modal, refresh, data, busy]);
  function go(t, patch = {}, keep = false) {
    let s = { ...(keep ? q : initial), tab: t, page: 0, id: "", ...patch };
    history.pushState({}, "", location.pathname + "?" + new URLSearchParams(s));
    query(s);
    expand(false);
    show(null);
    err("");
    refresh(s);
    window.scrollTo(0, 0);
  }
  function popup(type, r) {
    err("");
    show({ type, r, request: uid() });
  }
  async function run(x, after) {
    if (busy) return;
    const current = seq.current;
    wait(true);
    err("");
    try {
      let v = await api(x);
      if (current !== seq.current) return;
      if (v.login) {
        set(v);
        show(null);
        return;
      }
      if (after) await after(v);
      else if (v.token)
        show({
          type: "link",
          url: location.origin + "/giris/" + data.company.slug + "#" + v.token,
        });
      else {
        show(null);
        await refresh(q);
      }
    } catch (e) {
      fail(e);
    } finally {
      wait(false);
    }
  }
  async function sign(e) {
    e.preventDefault();
    let fields = Object.fromEntries(new FormData(e.currentTarget));
    if (fields.slug) {
      login({ slug: fields.slug.trim(), token: "" });
      router.push("/giris/" + encodeURIComponent(fields.slug.trim()));
      return;
    }
    await run(
      { ...fields, ...entry, op: entry.token ? "Şifre" : "Giriş yap" },
      () => {
        localStorage.setItem("company", entry.slug);
        location.replace("/giris/" + entry.slug + location.search);
      },
    );
  }
  if (!data && !error) return <Loader />;
  if (!data)
    return (
      <div className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6">
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => location.reload()}>
          Yeniden dene
        </button>
      </div>
    );
  if (data.login || entry.token)
    return (
      <Login
        {...entry}
        demo={data.demo}
        submit={sign}
        error={error}
        busy={busy}
      />
    );
  let { people, rows, orders, counts, company, total, detail } = data,
    me = people.find((p) => p.id === data.me),
    who = (id) => people.find((p) => p.id === id)?.name || "Atanmamış",
    all = (k) => rows.filter((r) => r.kind === k),
    assets = all("asset"),
    asset = (id) => assets.find((a) => a.id === id),
    inbox = all("notice"),
    unread = inbox.filter((r) => !r.data.read).length;
  let allowed = [
    true,
    true,
    can(me, "assign") || can(me, "perform"),
    true,
    can(me, "stock") || can(me, "perform"),
    can(me, "analytics"),
    can(me, "analytics") || all("action").length,
    admin(me),
    true,
  ];
  let add = [
    can(me, "create"),
    can(me, "create"),
    can(me, "assign"),
    admin(me),
    can(me, "stock"),
    can(me, "analytics"),
    can(me, "analytics"),
    admin(me),
  ][tab];
  let action = [
    "Arıza Bildir",
    "Arıza Bildir",
    "Plan oluştur",
    "Varlık ekle",
    "Malzeme ekle",
    "Hedef ekle",
    "Aksiyon ekle",
    "Personel ekle",
  ][tab];
  let list = (tab === 7 ? people : all(kinds[tab])).filter((r) =>
    alias(JSON.stringify(r)).includes(alias(q.search)),
  );
  let plans = all("plan")
    .filter((r) => !r.data.archived)
    .map((r) => ({
      ...r,
      due: nextDate(r.data.first, r.data.n, r.data.step, r.data.unit),
    }))
    .sort((a, b) => a.due.localeCompare(b.due));
  let stats = [
    ["Açık", "Açık iş emri", ClipboardList, "blue"],
    ["Üretim Durdu", "Üretimi durduran", TriangleAlert, "red"],
    ["Beklemede", "Bekleyen iş", CirclePause, "amber"],
    ["Geciken", "Geciken bakım", CalendarClock, "purple"],
  ];
  if (me.role === "Teknisyen")
    stats[0] = ["Bana Atananlar", "Bana atanan", ClipboardList, "blue"];
  let stages = ["Yeni", "Planlandı", "Çalışılıyor", "Beklemede", "Tamamlandı"],
    colors = ["#3e83ec", "#8b72ce", "#079d91", "#f5ad39", "#9cadbf"],
    angle = 0;
  let ring = stages
    .map((s, i) => {
      let a = angle;
      angle += (360 * counts[s]) / (counts["Açık"] || 1);
      return colors[i] + " " + a + "deg " + angle + "deg";
    })
    .join(",");
  let ctx = {
    data,
    me,
    who,
    asset,
    assets,
    all,
    run,
    go,
    popup,
    save,
    modal,
    show,
    refresh,
    q,
    fail,
    busy,
    api,
  };
  let openOrder = (id) =>
    go(1, { id, page: tab === 1 ? q.page : 0 }, tab === 1);
  let nav = (
    <>
      {tabs.slice(0, 8).map((s, i) => {
        let I = icons[i];
        return allowed[i] ? (
          <button
            className={tab === i ? "active" : ""}
            key={s}
            title={s}
            onClick={() => go(i)}
          >
            <I />
            <span>{s}</span>
          </button>
        ) : null;
      })}
    </>
  );
  let columns = ["İş emri", "Varlık / Açıklama", "Öncelik", "Durum", "Sorumlu"];
  let table = (
    <section className="panel overflow-hidden">
      <div className="panelHead">
        <h2>
          {tab === 0 ? "Son iş emirleri" : "İş emirleri"} <small>{total}</small>
        </h2>
        {!tab ? (
          <button className="link" onClick={() => go(1)}>
            Tümünü gör <ArrowRight />
          </button>
        ) : (
          <button onClick={() => popup("columns")}>
            <Settings2 /> Sütunlar
          </button>
        )}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {columns.map((s) => !hidden.includes(s) && <th key={s}>{s}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((r) => {
              let a = asset(r.asset),
                d = r.data,
                status = open(r) ? d.stage : d.status;
              let cells = [
                <button
                  className="code"
                  key="code"
                  onClick={(event) => {
                    event.stopPropagation();
                    openOrder(r.id);
                  }}
                >
                  {r.code}
                </button>,
                <div key="name">
                  <strong>
                    {a?.code} · {a?.data.name}
                  </strong>
                  <p>
                    {stopped(r) && open(r) && (
                      <b className="text-red-700">Üretim durdu · </b>
                    )}
                    {d.symptom}
                  </p>
                </div>,
                <span key="priority" className={"priority " + d.priority}>
                  {d.priority}
                </span>,
                <span key="stage" className={"badge " + status}>
                  {status}
                </span>,
                <span className="person" key="person">
                  {r.owner && <i>{initials(who(r.owner))}</i>}
                  {who(r.owner)}
                  {r.owner && !people.find((p) => p.id === r.owner)?.active
                    ? " · Yeniden ata"
                    : ""}
                </span>,
              ];
              return (
                <tr onClick={() => openOrder(r.id)} key={r.id}>
                  {cells.map(
                    (c, i) =>
                      !hidden.includes(columns[i]) && <td key={i}>{c}</td>,
                  )}
                  <td>
                    <ChevronRight size={15} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!orders.length && <p className="empty">Gösterilecek iş emri yok.</p>}
      {tab === 1 && (
        <div className="pager">
          <button
            disabled={!q.page}
            onClick={() => go(1, { page: q.page - 1 }, true)}
          >
            <ChevronLeft />
          </button>
          {q.page + 1} / {Math.max(1, Math.ceil(total / 15))}
          <button
            disabled={total <= (q.page + 1) * 15}
            onClick={() => go(1, { page: q.page + 1 }, true)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
  let filterbar = (
    <div className="filters">
      {tab === 5 &&
        ["Bu ay", "Bu çeyrek"].map((label, i) => (
          <button
            key={label}
            onClick={() => {
              let today = day(),
                m = +today.slice(5, 7);
              go(
                5,
                {
                  from:
                    today.slice(0, 5) +
                    String(i ? m - ((m - 1) % 3) : m).padStart(2, "0") +
                    "-01",
                  to: today,
                },
                true,
              );
            }}
          >
            {label}
          </button>
        ))}
      <select
        aria-label="Hızlı filtre"
        value={q.filter}
        onChange={(e) => go(tab, { filter: e.target.value }, true)}
      >
        {filters.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <button onClick={() => popup("filter")}>
        <SlidersHorizontal /> Filtrele
      </button>
      <button onClick={() => go(tab)}>Temizle</button>
      {can(me, "export") && (
        <button
          onClick={() =>
            run({ ...q, op: "CSV" }, (v) =>
              save(new Blob(["\ufeff" + v.csv]), "is-emirleri.csv"),
            )
          }
        >
          <Download /> CSV
        </button>
      )}
    </div>
  );
  return (
    <div className={"shell " + (mini ? "mini" : "")}>
      <aside>
        <Brand />
        <button
          className="org"
          onClick={() => popup("profile")}
          title={company.name}
        >
          <Factory />
          <span>{company.name}</span>
        </button>
        <nav>{nav}</nav>
        <div className="profile">
          <i>{initials(me.name)}</i>
          <span>
            {me.name}
            <small>{me.role}</small>
          </span>
          <button aria-label="Çıkış" onClick={() => popup("profile")}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="main">
        <header>
          <button
            className="desktop"
            aria-label="Menüyü daralt"
            onClick={() => toggle(!mini)}
          >
            <PanelLeft />
          </button>
          <button
            className="mobile"
            aria-label="Menü"
            onClick={() => expand(!menu)}
          >
            <Menu />
          </button>
          <form
            key={q.search}
            onSubmit={(e) => {
              e.preventDefault();
              go(
                tab > 1 ? tab : 1,
                { search: e.target.search.value },
                tab === 1,
              );
            }}
          >
            <Search />
            <input
              name="search"
              defaultValue={q.search}
              aria-label="Ara"
              placeholder="İş emri, varlık veya kod ara…"
            />
          </form>
          <button
            className="bell"
            aria-label={"Bildirimler " + unread}
            onClick={() => go(8)}
          >
            <Bell />
            {!!unread && <b>{unread}</b>}
          </button>
          <button onClick={() => popup("profile")}>
            <i>{initials(me.name)}</i>
          </button>
        </header>
        <div className="content">
          {error && !modal && (
            <p role="alert" className="error">
              {error}{" "}
              <button
                onClick={() => {
                  err("");
                  refresh(q);
                }}
              >
                Yeniden dene
              </button>
            </p>
          )}
          {data.loadedQuery !== q ? (
            error ? null : (
              <Loader label={id ? "Kayıt yükleniyor…" : "Liste yükleniyor…"} />
            )
          ) : !allowed[tab] ? (
            <p>Bu sayfaya erişim yetkiniz yok.</p>
          ) : id ? (
            detail?.id === id ? (
              <Details {...ctx} />
            ) : (
              <button onClick={() => go(tab, { page: q.page }, true)}>
                Kayıt bulunamadı veya erişim yok. Listeye dön
              </button>
            )
          ) : (
            <>
              <div className="title">
                <div>
                  <h1>{tabs[tab]}</h1>
                  <p>
                    {date(data.now, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      weekday: "long",
                    })}{" "}
                    · {company.name}
                  </p>
                </div>
                {add && (
                  <button
                    className="primary"
                    onClick={() =>
                      popup(
                        tab < 2 ? "report" : tab === 5 ? "target" : kinds[tab],
                      )
                    }
                  >
                    <Plus />
                    {action}
                  </button>
                )}
              </div>
              {(tab === 0 || tab === 5) && (
                <>
                  {tab === 5 && filterbar}
                  <div className="stats">
                    {stats.map(([f, label, I, c]) => (
                      <button
                        className="panel"
                        key={f}
                        onClick={() => go(1, { ...q, tab: 1, filter: f })}
                      >
                        <span className={"tile " + c}>
                          <I />
                        </span>
                        <div>
                          <p>{label}</p>
                          <strong>{counts[f]}</strong>
                        </div>
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                  {all("alert")
                    .filter((r) => !r.data.reason)
                    .map((r) => (
                      <button
                        className="warning"
                        key={r.id}
                        onClick={() => popup("dismiss", r)}
                      >
                        <TriangleAlert />
                        {r.data.name}
                      </button>
                    ))}
                  {can(me, "stock") &&
                    all("material")
                      .filter((m) => m.data.balance < m.data.min)
                      .map((m) => (
                        <button
                          key={m.id}
                          className="warning"
                          onClick={() => go(4)}
                        >
                          {m.data.warehouse} · {m.data.name} kritik seviyede (
                          {m.data.balance} {m.data.unit})
                        </button>
                      ))}
                  {tab === 5 && (
                    <section className="panel box">
                      <h2>Arıza analizi</h2>
                      <h1>
                        MTTR ·{" "}
                        {data.mttr === null
                          ? "Yetersiz veri"
                          : data.mttr + " dk"}
                      </h1>
                      <p>
                        Dönem içinde teknik olarak biten {data.sample} arızada
                        ilk müdahaleden teknik bitişe ortalama süre. Beklemeler
                        dahil.
                      </p>
                      {data.metrics && (
                        <>
                          <p>
                            Geçersiz süre · {data.metrics.invalid} · Ortalama
                            ilk müdahale · {data.metrics.response ?? "—"} dk ·
                            Başlangıç eksik · {data.metrics.missing}
                          </p>
                          <p>
                            Zamanında bakım ·{" "}
                            {data.metrics.pm
                              ? data.metrics.onTime +
                                " / " +
                                data.metrics.pm +
                                " (%" +
                                Math.round(
                                  (100 * data.metrics.onTime) / data.metrics.pm,
                                ) +
                                ")"
                              : "Veri yok"}{" "}
                            · İlk termin esas alınır, iptaller hariç.
                          </p>
                          <h2>Varlık ve Arıza</h2>
                          <p>
                            Bildirim dönemindeki arıza sayısı ve döneme düşen
                            makine dakikaları. Çakışmalar bir kez sayılır.
                          </p>
                          {data.metrics.machines.map((m) => (
                            <button
                              key={m.id}
                              onClick={() =>
                                go(1, {
                                  ...q,
                                  tab: 1,
                                  asset: m.id,
                                  filter: "Arızalar",
                                })
                              }
                            >
                              {asset(m.id)?.code} · {m.count} arıza ·{" "}
                              {m.minutes} dk duruş · {m.active} dk aktif çalışma
                            </button>
                          ))}
                          <h2>Personel</h2>
                          <p>
                            Bildirim dönemindeki arızalar · Katılım başına kişi
                            süresi
                          </p>
                          {data.metrics.staff.map((m) => (
                            <button
                              key={m.id}
                              onClick={() =>
                                go(1, {
                                  ...q,
                                  tab: 1,
                                  participant: m.id,
                                  filter: "Arızalar",
                                })
                              }
                            >
                              {who(m.id)} · {m.assigned} atama · {m.joined}{" "}
                              katılım · {Math.round(m.minutes)} dk ·{" "}
                              {m.finished} teknik bitiş · {m.closed} kapanış
                            </button>
                          ))}
                        </>
                      )}
                      <p>MTBF · Yetersiz veri. Çalışma saati kaydı gerekli.</p>
                      {all("target").map((r) => (
                        <button key={r.id} onClick={() => popup("action", r)}>
                          {r.data.period} · {r.data.name} · Hedef{" "}
                          {r.data.target} / Gerçekleşen {r.data.actual}{" "}
                          {r.data.unit} · Aksiyon ekle
                        </button>
                      ))}
                      <button onClick={() => window.print()}>
                        <Printer /> Yazdır
                      </button>
                    </section>
                  )}
                  <div className="dashboard">
                    {table}
                    <div className="stack">
                      <section className="panel">
                        <div className="panelHead">
                          <h2>İş emri dağılımı</h2>
                        </div>
                        <div className="distribution">
                          <div
                            className="wheel"
                            style={{
                              background: counts["Açık"]
                                ? "conic-gradient(" + ring + ")"
                                : "#e6ebf1",
                            }}
                          >
                            <button onClick={() => go(1, { filter: "Açık" })}>
                              <b>{counts["Açık"]}</b>Açık
                            </button>
                          </div>
                          <div>
                            {stages.map((s, i) => (
                              <button
                                key={s}
                                onClick={() =>
                                  go(1, { ...q, tab: 1, filter: s })
                                }
                              >
                                <em style={{ background: colors[i] }} />
                                {s}
                                <b>{counts[s]}</b>
                              </button>
                            ))}
                          </div>
                        </div>
                      </section>
                      {allowed[2] && (
                        <section className="panel">
                          <div className="panelHead">
                            <h2>Yaklaşan bakımlar</h2>
                            <button
                              className="link"
                              aria-label="Tüm bakımlar"
                              onClick={() => go(2)}
                            >
                              <ArrowRight />
                            </button>
                          </div>
                          {plans.slice(0, 3).map((r) => (
                            <button
                              key={r.id}
                              className="plan"
                              onClick={() => go(2, { id: r.id })}
                            >
                              <span>
                                {r.due.slice(8, 10)}
                                <small>{date(r.due, { month: "short" })}</small>
                              </span>
                              <div>
                                {r.data.name}
                                <p>
                                  {asset(r.asset)?.code} · {r.due.slice(11)}
                                </p>
                              </div>
                            </button>
                          ))}
                          {!plans.length && <p className="empty">Plan yok.</p>}
                        </section>
                      )}
                    </div>
                  </div>
                </>
              )}
              {tab === 1 && (
                <>
                  {filterbar}
                  {table}
                </>
              )}
              {tab > 1 && tab !== 5 && (
                <>
                  {tab === 8 && (
                    <button className="secondary" onClick={() => popup("push")}>
                      Web bildirimleri
                    </button>
                  )}
                  {tab === 7 && (
                    <>
                      <button
                        className="secondary"
                        onClick={() => popup("lookup")}
                      >
                        Tanım ekle
                      </button>
                      {all("lookup").map((l) => (
                        <button key={l.id} onClick={() => go(7, { id: l.id })}>
                          {l.code} · {l.data.category} · {l.data.name}{" "}
                          {l.data.archived ? "(Pasif)" : ""}
                        </button>
                      ))}
                    </>
                  )}
                  <section className="panel">
                    {list.map((r) => {
                      let d = r.data || r;
                      return (
                        <button
                          className="row"
                          key={r.id}
                          onClick={() =>
                            tab === 7
                              ? popup("staff", r)
                              : tab === 8
                                ? run({ op: "Okundu", id: r.id }, () =>
                                    r.parent
                                      ? go(
                                          all("action").some(
                                            (a) => a.id === r.parent,
                                          )
                                            ? 6
                                            : 1,
                                          { id: r.parent },
                                        )
                                      : refresh(q),
                                  )
                                : go(tab, { id: r.id, page: q.page }, true)
                          }
                        >
                          <div>
                            <b>
                              {r.code && r.code + " · "}
                              {d.name}
                            </b>
                            <p>
                              {[
                                d.role,
                                d.plant,
                                d.section,
                                d.warehouse,
                                asset(r.asset)?.code,
                                d.description,
                                tab === 8
                                  ? date(r.created) + " " + time(r.created)
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          <span>
                            {d.archived || d.active === false
                              ? "Pasif"
                              : tab === 2
                                ? date(nextDate(d.first, d.n, d.step, d.unit))
                                : tab === 4
                                  ? d.balance +
                                    " " +
                                    d.unit +
                                    (d.balance == 0
                                      ? " · Tükendi"
                                      : d.balance < d.min
                                        ? " · Kritik"
                                        : "")
                                  : tab === 8
                                    ? d.read
                                      ? "Okundu"
                                      : "Yeni"
                                    : d.progress}
                          </span>
                          <ChevronRight />
                        </button>
                      );
                    })}
                    {!list.length && <p className="empty">Kayıt bulunamadı.</p>}
                  </section>
                  {tab === 7 && (
                    <section className="panel box">
                      <h2>Personel hareketleri</h2>
                      {data.history.map((e) => (
                        <button
                          key={e.id}
                          onClick={() => e.parent && go(1, { id: e.parent })}
                        >
                          {date(e.created)} · {who(e.reporter)} · {e.data.op}{" "}
                          {e.data.name}
                        </button>
                      ))}
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
      {menu && (
        <div className="mobileMenu">
          <Brand />
          {nav}
          <button onClick={() => popup("profile")}>Profil</button>
        </div>
      )}
      <div className="bottom">
        {[
          "Ana Sayfa",
          "İşlerim",
          can(me, "create") ? "Arıza Bildir" : "Varlıklar",
          "Bildirimler",
          "Diğer",
        ].map((s, i) => {
          let I = [
            LayoutDashboard,
            ClipboardList,
            can(me, "create") ? Plus : Boxes,
            Bell,
            MoreHorizontal,
          ][i];
          return (
            <button
              key={s}
              onClick={() =>
                [
                  () => go(0),
                  () => go(1, { filter: "Bana Atananlar" }),
                  () => (can(me, "create") ? popup("report") : go(3)),
                  () => go(8),
                  () => expand(!menu),
                ][i]()
              }
            >
              <I />
              {s}
            </button>
          );
        })}
      </div>
      {modal && (
        <Forms
          key={modal.request}
          {...ctx}
          error={error}
          hidden={hidden}
          hide={hide}
          columns={columns}
        />
      )}
    </div>
  );
}
