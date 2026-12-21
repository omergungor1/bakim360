import {
  roles,
  defaults,
  alias,
  uid,
  record,
  order,
  line,
  day,
  nextDate,
} from "../lib/domain.mjs";
import { write, hash } from "../lib/store.mjs";
import fs from "node:fs";
if (process.argv[2] !== "--local-only" || process.env.NODE_ENV === "production")
  throw Error("Yerel kullanım için --local-only gerekli.");
fs.mkdirSync(".bakim", { recursive: true });
const credentials = [];
const ago = (m) => new Date(Date.now() - 60000 * m).toISOString();
write(
  ["AAA Metal İşleme", "AAA Boru"].map((name, k) => {
    let org = uid(),
      slug = k ? "boru" : "metal",
      company = { name, slug, id: org, zone: "Europe/Istanbul", revision: 0 },
      rows = [];
    const people = [
      "Onur Yılmaz",
      "Mert Kaya",
      "Emre Şahin",
      "Selin Akın",
      "Cem Can",
      "Burak Demir",
    ].map((name, i) => {
      let username = ["onur", "mert", "emre", "selin", "cem", "burak"][i],
        pw = uid().slice(0, 14),
        j = i === 5 ? 2 : i;
      credentials.push(slug + " " + username + " " + pw);
      return {
        org,
        id: uid(),
        uid: uid(),
        name: k ? "Deniz " + name.split(" ")[1] : name,
        username,
        alias: alias(username),
        password: hash(pw),
        role: roles[j],
        grants: defaults[j],
        active: true,
      };
    });
    let assets = [
      "CNC İşleme Merkezi",
      "Hidrolik Pres",
      "Konveyör Hattı",
      "Vidalı Kompresör",
      "Lazer Kesim Tezgâhı",
      "Paketleme Ünitesi",
      "Kaynak Robotu",
      "Soğutma Kulesi",
    ].map((name, i) =>
      record(
        "asset",
        {
          name,
          plant: "Ana Fabrika",
          section: [
            "Talaşlı İmalat",
            "Pres Hattı",
            "Montaj",
            "Yardımcı Tesisler",
          ][i % 4],
          model: "M" + i,
          cost: "30.110",
        },
        {
          code: [
            "MB15",
            "HP04",
            "KH02",
            "VK08",
            "LK12",
            "PU03",
            "KR06",
            "SK01",
          ][i],
        },
      ),
    );
    rows.push(...assets);
    for (let i = 0; i < 20; i++) {
      let a = assets[i >= 12 ? 0 : i % 8],
        owner = i % 4 === 0 ? null : people[i % 2 ? 2 : 5].id;
      let r = order(
        a.id,
        [
          "Termik alarmı tekrarladı",
          "Hidrolik yağ kaçağı",
          "Bant hizası bozuldu",
          "Basınç düşük",
          "Lens sıcaklık uyarısı",
          "Sensör hatası",
          "Eksen sapması",
          "Fan titreşimi",
        ][i % 8],
        i % 5 === 0 && i < 12 ? "Üretim durdu" : "Üretim devam ediyor",
        {
          priority: i % 5 === 0 ? "Kritik" : i % 3 === 1 ? "Yüksek" : "Normal",
          alarm: a === assets[0] ? "C21" : "",
        },
        {
          owner,
          reporter: people[3].id,
          created: i === 19 ? "2022-06-05T11:00:00Z" : ago(i * 70 + 32),
          code:
            "A-" +
            (i === 19 ? 2022 : new Date().getFullYear()) +
            "-" +
            String(42 - i).padStart(4, "0"),
        },
      );
      let d = r.data,
        l = d.lines[0];
      if (l.stops.length) l.stops[0].start = r.created;
      if (i === 2) d.lines.push(line(assets[7].id, "Üretim yok"));
      if (i === 1) {
        d.helpers = [people[5].id];
        l.sessions = [2, 5].map((j) => ({
          person: people[j].id,
          start: ago(30),
        }));
        d.start = ago(30);
      }
      if (i >= 12) {
        Object.assign(d, {
          status: "Kapalı",
          closed: ago(i * 70),
          finished: ago(i * 70 + 1),
          start: ago(i * 70 + 20),
        });
        Object.assign(l, {
          work: "Alarm kaydı incelendi, reset uygulandı.",
          method: "16 Resetlendi",
          outcome: "Geçici",
        });
      }
      d.stage =
        i >= 12
          ? "Tamamlandı"
          : !owner
            ? "Yeni"
            : ["Beklemede", "Çalışılıyor", "Planlandı"][i % 3];
      if (d.stage === "Beklemede") d.reason = "Malzeme bekleniyor";
      rows.push(r);
    }
    for (let i = 0; i < 5; i++)
      rows.push(
        record(
          "plan",
          {
            name: [
              "Yağlama ve filtre kontrolü",
              "Basınç testi",
              "Rulman kontrolü",
              "Yıllık genel bakım",
              "Optik temizlik",
            ][i],
            first: nextDate(day(), i + 1, 1, "Gün") + "T09:00",
            step: 1,
            unit: i === 3 ? "Yıl" : "Ay",
            lead: 0,
            n: 0,
            checks: "Görsel kontrol",
          },
          { asset: assets[i].id, code: "P0" + i },
        ),
      );
    for (let i = 0; i < 2; i++)
      rows.push(
        record(
          "material",
          {
            name: "6205 Rulman",
            warehouse: i ? "Yedek Ambar" : "Ana Ambar",
            sku: "0012",
            unit: "adet",
            balance: i * 12 + 2,
            min: 5,
            reservations: {},
          },
          { code: "0012-" + i },
        ),
      );
    rows.push(
      record("target", {
        name: "MTTR",
        target: 45,
        actual: 58,
        period: "2026 Q3",
        unit: "dk",
      }),
      record(
        "notice",
        { name: "MB15 · Üretim durdu" },
        { parent: rows[8].id, owner: people[0].id },
      ),
    );
    return { company, people, rows: rows.map((r) => ({ ...r, org })) };
  }),
);
fs.writeFileSync(".bakim/hesaplar.txt", credentials.join("\n"), {
  mode: 0o600,
});
console.log("Yerel örnek hazır. Hesaplar .bakim/hesaplar.txt içinde.");
