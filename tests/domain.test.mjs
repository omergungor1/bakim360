import test from "node:test";
import assert from "node:assert/strict";
import {
  order,
  record,
  roles,
  defaults,
  alias,
  transition,
  open,
  old,
  elapsed,
  nextDate,
  postStock,
  visible,
  filters,
  related,
} from "../lib/domain.mjs";
import { schedule } from "../lib/jobs.mjs";
import { report } from "../lib/report.mjs";
import { view, mutate } from "../lib/operations.mjs";
let people = roles.map((role, i) => ({
  id: String(i),
  uid: String(i),
  org: "a",
  name: role,
  active: true,
  role,
  grants: defaults[i],
}));
let [admin, manager, tech, operator] = people;
let t = () => ({
  company: { id: "a", zone: "Europe/Istanbul" },
  people,
  rows: [],
});
test("Kurum, roller, atama, kullanıcı adı ve görünür liste", async () => {
  assert.equal(alias(" ÖmEr "), "omer");
  let r = order(
    "a",
    "Deneme",
    "Üretim durdu",
    {},
    { org: "a", owner: tech.id },
  );
  assert.ok(visible(tech, r));
  assert.ok(!visible({ ...admin, org: "b" }, r));
  assert.ok(!visible({ ...tech, active: false }, r));
  let data = t();
  data.rows.push(r);
  assert.equal(view(data, operator, { filters }).total, 0);
  assert.equal(view(data, admin, { filters }).counts["Üretim Durdu"], 1);
  await assert.rejects(mutate(data, tech, { op: "Personel", role: roles[0] }));
  transition(r, manager, { op: "Ata", owner: admin.id }, people);
  assert.ok(!visible(tech, r));
});
test("Teknik bitiş, üretim ve idari kapanış ayrıdır", () => {
  let r = order("a", "Arıza", "Üretim durdu", {}, { owner: tech.id });
  let act = (op, x = {}, p = tech) => transition(r, p, { op, ...x }, people);
  act("Kabul Et");
  act("Başlat");
  assert.throws(() => act("Başlat"));
  act("Beklet", { reason: "Malzeme" });
  act("Devam Et");
  act("Çalışmayı Bitir");
  act("Kaydet", {
    work: "Reset",
    cause: "Bilinmiyor",
    method: "16 Resetlendi",
    none: true,
  });
  assert.equal(r.data.lines[0].outcome, "Geçici");
  act("Kontrole Gönder");
  assert.throws(() => act("Kapat", {}, manager));
  act("Üretimi Başlatıldı Olarak Kaydet");
  assert.throws(() => act("Kapat"));
  act("Kapat", {}, manager);
  assert.ok(!open(r));
});
test("Ay sonu, yıllık erken açılış ve tekilleştirme", () => {
  assert.equal(nextDate("2024-01-31", 1, 1, "Ay"), "2024-02-29");
  assert.equal(nextDate("2024-01-31", 2, 1, "Ay"), "2024-03-31");
  let data = t();
  data.rows.push(
    record(
      "plan",
      {
        n: 0,
        lead: 20,
        first: "2027-01-15T09:00",
        unit: "Yıl",
        step: 1,
        checks: "Kontrol",
      },
      { asset: "a" },
    ),
  );
  assert.equal(schedule(data, new Date("2026-12-25T12:00Z")).length, 0);
  schedule(data, new Date("2026-12-26T12:00Z"));
  assert.equal(schedule(data, new Date("2026-12-26T12:00Z")).length, 0);
  assert.equal(data.rows.filter((r) => r.kind === "order").length, 1);
  assert.ok(!data.rows.some((r) => r.data.type === "ai"));
});
test("Son birim ve rezervasyon", () => {
  let m = record("material", { balance: 1, reservations: {} }),
    r = order("a"),
    s = order("b");
  postStock(m, { op: "Ayır", qty: 1 }, r);
  assert.throws(() => postStock(m, { op: "Ayır", qty: 1 }, s));
  postStock(m, { op: "Tüket", asset: "a", qty: 1 }, r);
  assert.equal(m.data.balance, 0);
  assert.throws(() => postStock(m, { op: "Tüket", asset: "a", qty: 1 }, r));
});
test("240 saat, çakışan duruşlar ve kişi süreleri", () => {
  let r = order("a"),
    start = new Date(Date.now() - 3600000).toISOString(),
    end = new Date(Date.now() - 1800000).toISOString();
  assert.equal(old(r, Date.parse(r.created) + 864000000), false);
  assert.ok(old(r, Date.parse(r.created) + 867600000));
  let l = r.data.lines[0];
  l.sessions = [
    { start, end, person: "a" },
    { start, end, person: "b" },
  ];
  l.stops = l.sessions;
  let { mttr, metrics } = report([r], {});
  assert.equal(mttr, null);
  assert.equal(
    metrics.staff.reduce((a, b) => a + b.minutes, 0),
    60,
  );
  assert.equal(metrics.machines[0].minutes, 30);
  assert.equal(elapsed(l.sessions), 30);
});
test("Üç ve dört reset için tek uyarı, PB hariç", () => {
  let data = t(),
    add = () => {
      let r = order("a", "Alarm", "Üretim devam ediyor", {
        alarm: "C21",
        finished: new Date().toISOString(),
        status: "Kapalı",
      });
      r.data.lines[0].method = "16 Resetlendi";
      data.rows.push(r);
    };
  add();
  add();
  add();
  schedule(data);
  add();
  schedule(data);
  assert.equal(data.rows.filter((r) => r.kind === "alert").length, 1);
  assert.equal(data.rows.find((r) => r.kind === "alert").data.ids.length, 4);
  assert.equal(related(data.rows[0], data.rows, []).length, 3);
});
