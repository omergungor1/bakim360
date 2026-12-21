// Tek kuruma, yeni kayıt ekleyen ve tekrar çalıştırıldığında mevcut veriyi koruyan örnek yükleyici.
import assert from "node:assert/strict";
import {
  record,
  order,
  day,
  nextDate,
  uid,
  roles,
  defaults,
  admin,
  filters,
  localTime,
  open,
} from "../lib/domain.mjs";
import { service, result, load, commit, local } from "../lib/store.mjs";
import { report } from "../lib/report.mjs";
import { view } from "../lib/operations.mjs";
import { schedule } from "../lib/jobs.mjs";

const batch = "cnc-pilot-v1",
  slug = "bakim360",
  mode = process.argv[2] || "--preview";
const iso = (d) => new Date(d).toISOString(),
  minutes = (s, n) => iso(Date.parse(s) + n * 60000);
const date = (s, n) => nextDate(s, n, 1, "Gün");
const instant = (s, h = "09:00") =>
  iso((s.includes("T") ? s : s + "T" + h) + ":00+03:00");
const pad = (n) => String(n).padStart(2, "0");
const sampleNames = [
  "Zeynep Gür",
  "Cenk Ergin",
  "Ezgi Yalçın",
  "Kerem Tunç",
  "Derya Aras",
  "Umut Işık",
  "Ekin Sarp",
  "Barış Ay",
  "Defne Aydın",
  "Özgür Güney",
];
function staff(org, i) {
  const role = [1, 2, 2, 2, 2, 2, 3, 3, 4, 1][i],
    alias = "ornek.cnc." + pad(i + 1);
  return {
    id: uid(),
    org,
    uid: null,
    name: sampleNames[i],
    username: alias,
    alias,
    active: false,
    role: roles[role],
    grants: defaults[role],
  };
}
const inventory = [
  [
    "MB",
    5,
    "Dik İşleme Merkezi",
    "Mazak",
    "VCN-530C",
    "Prizmatik İşleme",
    "Freze",
  ],
  [
    "AX",
    4,
    "5 Eksen İşleme Merkezi",
    "DMG MORI",
    "DMU 50",
    "Beş Eksen Hücresi",
    "Freze",
  ],
  [
    "YM",
    3,
    "Yatay İşleme Merkezi",
    "Makino",
    "a51nx",
    "Paletli Üretim",
    "Freze",
  ],
  ["TT", 4, "CNC Torna", "Okuma", "LB3000 EX II", "Tornalama", "Torna"],
  ["KT", 2, "Kayar Otomat", "Citizen", "Cincom L20", "Mikro Parça", "Torna"],
  ["TS", 2, "Silindirik Taşlama", "Studer", "S33", "Hassas Taşlama", "Taşlama"],
  ["ED", 2, "Tel Erozyon", "Sodick", "AL400G", "Elektro Erozyon", "Erozyon"],
  [
    "CM",
    2,
    "Koordinat Ölçüm Cihazı",
    "ZEISS",
    "CONTURA",
    "Kalite Laboratuvarı",
    "Metroloji",
  ],
  [
    "KP",
    1,
    "Vidalı Kompresör",
    "Atlas Copco",
    "GA 55",
    "Basınçlı Hava",
    "Kompresör",
  ],
  [
    "SG",
    1,
    "Proses Soğutma Grubu",
    "Daikin",
    "EWAT",
    "Merkezi Soğutma",
    "Soğutma",
  ],
];
const catalog = [
  [
    "Mekanik Ambar",
    [
      "6205-2RS rulman",
      "7208 hassas rulman çifti",
      "Hidrolik filtre 10 µm",
      "Pnömatik valf 5/2",
      "Kaplin elastomeri",
      "Tahrik kayışı 8M",
      "O-ring seti",
      "Silecek lastiği",
      "Soğutma sıvısı pompası",
      "Takım tutucu yay paketi",
      "Döner rakor",
      "Hava filtresi",
      "Hidrolik hortum DN10",
      "Mil keçesi 35×52",
      "Talaş konveyör zinciri",
      "Basınç regülatörü",
    ],
  ],
  [
    "Elektrik ve Otomasyon",
    [
      "Endüktif sensör M12",
      "Pano filtre fanı 230 V",
      "PT100 sıcaklık probu",
      "Enkoder kablosu 5 m",
      "24 V DC güç kaynağı",
      "Kontaktör 25 A",
      "Emniyet rölesi",
      "Seviye şalteri",
      "Servo sürücü fanı",
      "Basınç transmitteri",
      "Sınır anahtarı",
      "Pano termostatı",
      "Sigorta 10 A",
      "Motor koruma şalteri",
    ],
  ],
  [
    "Yağ ve Sarf Deposu",
    [
      "Kızak yağı ISO VG 68|L",
      "Hidrolik yağ ISO VG 46|L",
      "Kesme sıvısı konsantresi|L",
      "Yüksek devir gresi|kg",
      "Tel erozyon reçinesi|kg",
      "Dielektrik filtre",
      "Soğutma sıvısı filtresi",
      "Yağ emici ped",
      "Temizleme bezi|kg",
      "Kompresör yağı|L",
      "Korozyon önleyici|L",
      "Pirinç tel Ø0,25|kg",
    ],
  ],
  [
    "Hücre Yan Ambarı",
    [
      "Ölçüm prob ucu Ø3",
      "Seramik prob mili",
      "Pens ER32",
      "Çektirme cıvatası BT40",
      "Taş bileme elması",
      "Takım ölçme ucu",
      "Karbür matkap Ø8",
      "Hassas ayar pulu",
      "Çene bağlama vidası",
      "Sıkma pensi Ø12",
    ],
  ],
];
// Belirti, bileşen, neden, yapılan iş, stok sırası ve alarm sınıfı.
const cases = [
  [
    "Takım değiştirici çevrimi tamamlanmıyor",
    "ATC konum sensörü",
    "Sensör sinyali aralıklı kesiliyor",
    "Konum sensörü değiştirildi, referans çevrimi kayıtları karşılaştırıldı.",
    16,
    "ATC-07",
  ],
  [
    "İş mili sıcaklığı yükseliyor",
    "Mil sıcaklık probu",
    "Prob kalibrasyon sapması",
    "Prob yenilendi, referans ölçümle fark giderildi.",
    18,
    "C21",
  ],
  [
    "X ekseninde takip hatası",
    "X ekseni enkoderi",
    "Kablo hareket bölgesinde temas kaybı",
    "Enkoder kablosu yenilendi, konum tekrar edilebilirliği doğrulandı.",
    19,
    "SV-41",
  ],
  [
    "Kesme sıvısı debisi düşüyor",
    "Filtre grubu",
    "Filtrede ince talaş birikimi",
    "Filtre değiştirildi, debi kontrolü kaydedildi.",
    36,
    "CL-12",
  ],
  [
    "Palet kilitleme süresi uzadı",
    "Hidrolik ünite",
    "Filtre fark basıncı yükselmiş",
    "Hidrolik filtre yenilendi, kilitleme süreleri karşılaştırıldı.",
    2,
    "HY-06",
  ],
  [
    "Taret indeksleme sırasında bekliyor",
    "Taret valfi",
    "Valf bobini arızası",
    "Valf grubu yenilendi, konum geri bildirimi doğrulandı.",
    3,
    "TR-15",
  ],
  [
    "Ayna basıncı kararlı değil",
    "Ayna hidrolik hattı",
    "Hortum bağlantısında kaçak",
    "Hortum yenilendi ve sızdırmazlık kontrolü kaydedildi.",
    12,
    "HY-14",
  ],
  [
    "Çubuk sürme boyunda sapma",
    "Sürücü limit anahtarı",
    "Anahtarda mekanik aşınma",
    "Limit anahtarı değiştirildi, numune ölçüleri doğrulandı.",
    26,
    "BF-03",
  ],
  [
    "Taşlanan yüzeyde dalgalanma",
    "Bileme ünitesi",
    "Elmas uçta aşınma",
    "Bileme elması yenilendi, yüzey pürüzlülüğü ölçüldü.",
    46,
    "GR-08",
  ],
  [
    "Taş mili titreşimi arttı",
    "Tahrik kayışı",
    "Kayış profili aşınmış",
    "Kayış değiştirildi, titreşim ölçümü kayıt altına alındı.",
    5,
    "GR-11",
  ],
  [
    "Dielektrik iletkenliği yüksek",
    "İyon değiştirici",
    "Reçine kapasitesi tükenmiş",
    "Reçine değiştirildi, iletkenlik kontrolü yapıldı.",
    34,
    "ED-32",
  ],
  [
    "Tel kopması sıklaştı",
    "Yıkama hattı",
    "Filtre geçirgenliği azalmış",
    "Dielektrik filtre yenilendi, kesim numunesi incelendi.",
    35,
    "ED-09",
  ],
  [
    "Referans küresinde ölçüm sapması",
    "Temaslı ölçüm probu",
    "Prob ucunda yüzey hasarı",
    "Ölçüm ucu yenilendi ve referans küresi raporu incelendi.",
    42,
    "PR-05",
  ],
  [
    "Ölçümde tekrarlanabilirlik düşük",
    "Prob uzatması",
    "Seramik milde hasar",
    "Prob mili değiştirildi, doğrulama serisi tamamlandı.",
    43,
    "PR-11",
  ],
  [
    "Hat basıncı düşüyor",
    "Emiş filtresi",
    "Filtrede partikül birikimi",
    "Emiş filtresi yenilendi, basınç eğrisi değerlendirildi.",
    11,
    "AP-02",
  ],
  [
    "Kompresör basınç alarmı",
    "Basınç sensörü",
    "Transmitter çıkışı kararsız",
    "Basınç transmitteri yenilendi, kıyas ölçümü kaydedildi.",
    25,
    "AP-17",
  ],
  [
    "Soğutma suyu seviyesi hatalı",
    "Seviye kontrolü",
    "Şalter kontağı aşınmış",
    "Şalter yenilendi, seviye göstergesi doğrulandı.",
    23,
    "CH-03",
  ],
  [
    "Gidiş suyu sıcaklığı dalgalanıyor",
    "Sıcaklık ölçümü",
    "Probda aralıklı sinyal kaybı",
    "Sıcaklık probu yenilendi, sıcaklık eğrisi incelendi.",
    18,
    "CH-09",
  ],
  [
    "Pano sıcaklık uyarısı",
    "Pano havalandırması",
    "Fan yataklarında aşınma",
    "Pano fanı yenilendi, termal kontrol kaydedildi.",
    17,
    "PT-04",
  ],
  [
    "Eksen hareketinde düzensiz ses",
    "Merkezi yağlama",
    "Yağ dağıtıcıda kirlilik",
    "Dağıtıcı temizlendi, yağlama kaydı kontrol edildi.",
    null,
    "LU-01",
  ],
];
const recipes = {
  Freze: [0, 1, 2, 3, 18, 19],
  Torna: [5, 6, 3, 18, 19],
  Taşlama: [8, 9, 3, 19],
  Erozyon: [10, 11, 18],
  Metroloji: [12, 13],
  Kompresör: [14, 15, 18],
  Soğutma: [16, 17, 18],
};
const controls = {
  Freze: [
    "İş mili ve takım değiştirici",
    "Takım magazini konum kontrolü",
    "İş mili titreşim kaydı",
    "Kızak yağlama kontrolü",
  ],
  Torna: [
    "Taret ve ayna",
    "Ayna basınç kaydı",
    "Taret indeks kontrolü",
    "Kızak koruyucu kontrolü",
  ],
  Taşlama: [
    "Taş mili ve soğutma",
    "Mil titreşim kaydı",
    "Bileme ünitesi kontrolü",
    "Filtre durumu",
  ],
  Erozyon: [
    "Tel kılavuz ve dielektrik",
    "İletkenlik kaydı",
    "Tel kılavuz aşınması",
    "Filtre basınç farkı",
  ],
  Metroloji: [
    "Ölçüm sistemi doğrulama",
    "Referans küre kontrolü",
    "Prob doğrulaması",
    "Ortam sıcaklık kaydı",
  ],
  Kompresör: [
    "Basınçlı hava sistemi",
    "Filtre fark basıncı",
    "Hava kaçak kontrolü",
    "Yağ seviyesi",
  ],
  Soğutma: [
    "Soğutma devresi",
    "Gidiş ve dönüş sıcaklığı",
    "Hat sızdırmazlığı",
    "Filtre kontrolü",
  ],
};

function generate(company, people, manager, base) {
  const rows = [],
    assets = [],
    stock = [],
    orders = [],
    plans = [],
    today = day(base),
    origin = instant(date(today, -410));
  const add = (kind, data, attrs = {}) => {
    const r = record(
      kind,
      { ...data, batch },
      { created: origin, org: company.id, ...attrs },
    );
    rows.push(r);
    return r;
  };
  const event = (r, op, created, reporter, reason, extra = {}) =>
    add(
      "event",
      { op, reason, correlation: uid(), ...extra },
      { parent: r.id, created, reporter },
    );
  const [lead, ...rest] = people.map((p) => p.id),
    tech = rest.slice(0, 5),
    operators = rest.slice(5, 7),
    keeper = rest[7],
    supervisors = [lead, rest[8]];
  for (const [
    i,
    [prefix, count, name, brand, model, section, group],
  ] of inventory.entries()) {
    for (let j = 1; j <= count; j++) {
      const code = prefix + pad(prefix === "MB" ? 10 + j : j);
      const a = add(
        "asset",
        {
          name: name + " " + pad(j),
          plant: "Hassas İşleme Fabrikası",
          section,
          group,
          brand,
          model,
          serial: "CNC-ÖR-" + code + "-" + (2018 + (assets.length % 8)),
          cost: "30." + String(110 + i),
          critical: i === 1 || i >= 8 ? "Kritik" : j % 2 ? "Yüksek" : "Normal",
        },
        { code },
      );
      assets.push(a);
      event(
        a,
        "Varlık kaydı",
        origin,
        lead,
        section + " · " + brand + " " + model,
      );
    }
  }
  const movement = (op, m, qty, created, r, dest) =>
    add(
      "movement",
      { op, material: m.id, qty, dest: dest?.id },
      {
        created,
        reporter: op === "Tüket" ? r.owner : keeper,
        parent: r?.id,
        asset: r?.asset,
      },
    );
  for (const [i, [warehouse, items]] of catalog.entries()) {
    for (const [j, s] of items.entries()) {
      const [name, unit = "adet"] = s.split("|"),
        sku = "00" + String(101 + stock.length);
      stock.push(
        add(
          "material",
          {
            warehouse,
            sku,
            name,
            unit,
            min: unit === "L" ? 20 : 3 + (j % 4),
            shelf:
              "ABCD"[i] +
              "-" +
              pad(1 + Math.floor(j / 4)) +
              "-" +
              pad((j % 4) + 1),
            balance: 0,
            reservations: {},
          },
          { code: sku + "-" + (i + 1) },
        ),
      );
    }
  }
  for (const k of [0, 2, 3, 11, 16, 18, 30, 36]) {
    const m = stock[k];
    const dest = add(
      "material",
      {
        ...m.data,
        warehouse: catalog[3][0],
        shelf: "D-04-" + pad(k + 1),
        reservations: {},
      },
      { code: m.data.sku + "-4" },
    );
    stock.push(dest);
    movement("Transfer", m, 2, instant(date(today, -150)), null, dest);
  }
  for (const [i, [category, names]] of Object.entries({
    Neden: [
      "Mekanik aşınma",
      "Bağlantı gevşekliği",
      "Filtre tıkanması",
      "Elektriksel temas kaybı",
    ],
    Bekleme: [
      "Malzeme bekleniyor",
      "Yetkili servis bekleniyor",
      "Üretim planı bekleniyor",
    ],
    Vardiya: ["Gündüz", "Akşam", "Gece"],
    Yöntem: ["Temizlendi", "Kalibre edildi", "Revize edildi"],
    Bileşen: [
      "İş mili",
      "Takım magazini",
      "Servo sürücü",
      "Hidrolik ünite",
      "Ölçüm probu",
    ],
  }).entries()) {
    names.forEach((name, j) =>
      add(
        "lookup",
        { category, name },
        { code: "CNC-" + (i + 1) + pad(j + 1) },
      ),
    );
  }
  const make = (
    a,
    type,
    created,
    symptom,
    impact,
    owner,
    extra = {},
    parent = null,
  ) => {
    const r = order(
      a.id,
      symptom,
      impact,
      {
        type,
        batch,
        priority: impact === "Üretim durdu" ? "Kritik" : "Normal",
        ...extra,
      },
      {
        org: company.id,
        created,
        owner,
        parent,
        reporter: type === "A" ? operators[orders.length % 2] : null,
      },
    );
    rows.push(r);
    orders.push(r);
    const l = r.data.lines[0];
    if (l.stops.length) l.stops[0].start = created;
    event(
      r,
      type === "A" ? "Arıza Bildir" : "Periyodik bakım açıldı",
      created,
      r.reporter,
      impact,
    );
    if (owner) {
      r.data.stage = "Planlandı";
      event(r, "Ata", minutes(created, 3), lead, null, { owner });
    }
    return r;
  };
  const complete = (
    r,
    start,
    duration,
    i,
    c,
    reset = false,
    review = false,
  ) => {
    const d = r.data,
      l = d.lines[0],
      end = minutes(start, duration),
      pm = d.type === "PB",
      shift =
        +localTime(new Date(start)).slice(11, 13) < 16 ? "Gündüz" : "Akşam";
    const closer = supervisors[i % 2];
    Object.assign(d, {
      accepted: minutes(start, -2),
      start,
      stage: "Tamamlandı",
      finished: end,
      finisher: r.owner,
    });
    event(r, "Kabul Et", d.accepted, r.owner);
    event(r, "Başlat", start, r.owner, shift);
    if (i % 9 === 4 && duration > 60) {
      const pause = minutes(start, 20),
        resume = minutes(start, 43);
      l.sessions.push(
        { person: r.owner, start, end: pause, shift },
        { person: r.owner, start: resume, end, shift },
      );
      event(r, "Beklet", pause, r.owner, "Malzeme bekleniyor");
      event(r, "Devam Et", resume, r.owner);
    } else l.sessions.push({ person: r.owner, start, end, shift });
    if (!pm && !review && i % 7 === 0) {
      const other = tech[(tech.indexOf(r.owner) + 2) % 5];
      d.helpers = [other];
      l.sessions.push({
        person: other,
        start: minutes(start, 5),
        end: minutes(end, -3),
        shift,
      });
      event(
        r,
        "Destek çalışması",
        minutes(start, 5),
        other,
        "İkinci teknisyen katıldı.",
      );
    }
    if (pm) {
      for (const item of l.checks) item.result = "Uygun";
      Object.assign(l, {
        work:
          "Kontrol listesi tamamlandı. " +
          l.checks[0].name +
          " sonucu bakım formuna kaydedildi.",
        cause: "Planlı bakım",
        method: "Kontrol edildi",
        outcome: "Kalıcı",
        none: true,
      });
    } else {
      const [, component, cause, work, index] = c;
      Object.assign(l, {
        component,
        cause: reset
          ? "Kesin neden belirlenemedi. Sıcaklık sinyali kesintisi izleniyor."
          : cause,
        work: reset
          ? "Alarm kaydı alındı. Sıfırlama sonrası tekrar takibi başlatıldı."
          : work,
        method: reset
          ? "16 Resetlendi"
          : index === null
            ? "Temizlendi"
            : "20 Değiştirildi",
        outcome: reset ? "Geçici" : "Kalıcı",
        none: reset || index === null,
      });
      if (!l.none) {
        const m = stock[index],
          qty = m.data.unit === "kg" ? 5 : 1;
        l.parts.push({
          material: m.id,
          qty,
          name: m.data.name,
          unit: m.data.unit,
        });
        movement("Tüket", m, qty, minutes(end, -5), r);
        event(
          r,
          "Tüket",
          minutes(end, -5),
          r.owner,
          m.data.name + " · " + qty + " " + m.data.unit,
        );
      }
    }
    event(r, "Çalışmayı Bitir", end, r.owner);
    event(r, "Kontrole Gönder", minutes(end, 1), r.owner, l.work);
    if (l.stops.length) {
      l.stops[0].end = minutes(end, 4);
      l.impact = "Üretim devam ediyor";
      event(r, "Üretimi Başlatıldı Olarak Kaydet", l.stops[0].end, r.owner);
    }
    if (!review) {
      Object.assign(d, {
        status: "Kapalı",
        closer,
        closed: minutes(end, 12 + (i % 33)),
      });
      event(r, "Kapat", d.closed, closer, "Kontrol tamamlandı.");
    }
  };

  for (let i = 0; i < 196; i++) {
    const a =
      assets[
        i % 11 === 0 ? 4 : i % 13 === 0 ? 6 : (i * 7 + Math.floor(i / 19)) % 26
      ];
    const options = recipes[a.data.group],
      idx =
        a.code === "MB15" && i % 3 === 0
          ? 1
          : a.code.startsWith("YM") && i % 3 === 2
            ? 4
            : a.code.startsWith("KT") && i % 4 === 1
              ? 7
              : options[(i + Math.floor(i / 7)) % options.length],
      c = cases[idx];
    const created = instant(
      date(today, -365 + Math.floor((i * 355) / 196)),
      pad([7, 10, 13, 16, 8, 12][i % 6]) + ":" + pad((i * 23) % 60),
    );
    const stop = i % 5 !== 2 && i % 7 !== 3;
    const r = make(
      a,
      "A",
      created,
      c[0],
      stop ? "Üretim durdu" : "Üretim devam ediyor",
      tech[(i + Math.floor(i / 6)) % 5],
      {
        alarm: c[5],
        priority: stop ? (i % 4 ? "Yüksek" : "Kritik") : "Normal",
      },
    );
    complete(
      r,
      minutes(created, 7 + ((i * 17) % 41)),
      25 +
        ((i * 31) % 103) +
        (a.code === "MB15" ? 65 : 0) +
        (i % 23 === 0 ? 110 : 0),
      i,
      c,
    );
  }
  for (let i = 0; i < 3; i++) {
    const created = instant(date(today, -6 + 2 * i), "10:20");
    const r = make(
      assets[4],
      "A",
      created,
      cases[1][0],
      "Üretim durdu",
      tech[i],
      { alarm: "C21" },
    );
    complete(r, minutes(created, 12), 24 + i * 3, i + 1, cases[1], true);
  }
  for (let i = 0; i < 4; i++) {
    const created = instant(date(today, -43 - i * 62));
    const r = make(
      assets[i],
      "A",
      created,
      "Aynı arıza için ikinci bildirim",
      "Üretim devam ediyor",
      null,
    );
    Object.assign(r.data, {
      status: "İptal",
      closed: minutes(created, 14),
      reason: "Mükerrer bildirim",
    });
    event(r, "İptal", r.data.closed, lead, r.data.reason);
  }
  const running = "Üretim devam ediyor",
    halt = "Üretim durdu";
  const current = [
    [4, 1, 34, "Yeni", halt],
    [15, 6, 71, "Çalışılıyor", halt],
    [21, 10, 125, "Planlandı", running],
    [24, 15, 210, "Beklemede", running],
    [12, 5, 380, "Tamamlandı", running],
    [23, 12, 500, "Yeni", running],
    [8, 2, 720, "Planlandı", running],
    [19, 8, 1510, "Tamamlandı", running],
    [25, 17, 2100, "Beklemede", running],
    [3, 3, 3230, "Yeni", running],
    [9, 4, 16210, "Beklemede", running],
    [17, 7, 20000, "Planlandı", running],
  ];
  current.forEach(([ai, ci, age, stage, impact], i) => {
    const c = cases[ci],
      created = minutes(base, -age),
      owner = stage === "Yeni" ? null : manager.id;
    const r = make(assets[ai], "A", created, c[0], impact, owner, {
      alarm: c[5],
      stage,
      priority: impact === halt ? "Kritik" : i % 2 ? "Normal" : "Yüksek",
    });
    const d = r.data,
      l = d.lines[0];
    d.stage = stage;
    if (stage === "Tamamlandı")
      complete(r, minutes(created, 14), 49, i + 1, c, false, true);
    if (stage === "Çalışılıyor" || stage === "Beklemede") {
      d.accepted = minutes(created, 9);
      d.start = minutes(created, 15);
      event(r, "Kabul Et", d.accepted, owner);
      event(r, "Başlat", d.start, owner);
      const s = { person: owner, start: d.start, shift: "Akşam" };
      l.sessions.push(s);
      if (stage === "Beklemede") {
        s.end = minutes(d.start, 23);
        d.reason = i === 8 ? "Yetkili servis bekleniyor" : "Malzeme bekleniyor";
        event(r, "Beklet", s.end, owner, d.reason);
      }
    }
    if (i === 2 || i === 6) {
      const m = stock[c[4]];
      m.data.reservations[r.id] = 1;
      movement("Ayır", m, 1, minutes(created, 5), r);
      event(r, "Ayır", minutes(created, 5), keeper, m.data.name + " · 1 adet");
    }
  });
  for (const [i, a] of assets.entries()) {
    const step = [
      1, 2, 1, 3, 2, 1, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 2, 3, 2, 3, 3, 1,
      1,
    ][i];
    const [title, ...checks] = controls[a.data.group];
    const offsets = [
      -4, 2, 7, 11, -2, 1, 8, 10, -1, 5, 12, 9, 3, 16, 6, 13, 15, 18, 4, 17, 14,
      19, 20, 21, 0, 22,
    ];
    const first = nextDate(date(today, offsets[i]) + "T13:00", -12, 1, "Ay");
    const plan = add(
      "plan",
      {
        first,
        n: 0,
        step,
        unit: "Ay",
        lead: 5,
        checks: checks.join("\n"),
        name: title + " · " + a.code,
      },
      { code: "PL-" + a.code, asset: a.id },
    );
    plans.push(plan);
  }
  for (const i of [5, 12, 22, 24]) {
    const a = assets[i];
    plans.push(
      add(
        "plan",
        {
          first: nextDate(
            date(today, i === 22 ? 14 : i + 17) + "T15:00",
            -1,
            1,
            "Yıl",
          ),
          n: 0,
          step: 1,
          unit: "Yıl",
          lead: 20,
          checks:
            "Yetkili servis formu\nYıllık doğrulama raporu\nUygunsuzluk takibi",
          name: "Yıllık servis ve doğrulama · " + a.code,
        },
        { code: "YS-" + a.code, asset: a.id },
      ),
    );
  }
  let seq = 0;
  for (const p of plans) {
    const a = assets.find((a) => a.id === p.asset),
      d = p.data;
    for (;;) {
      const due = nextDate(d.first, d.n, d.step, d.unit),
        at = instant(due);
      if (due.slice(0, 10) > date(today, d.lead)) break;
      d.n++;
      seq++;
      const created = instant(date(due.slice(0, 10), -d.lead), "06:00");
      if (created > base) {
        d.n--;
        break;
      }
      const done = due.slice(0, 10) < date(today, -5);
      const r = make(
        a,
        "PB",
        created,
        d.name,
        "Üretim yok",
        done ? tech[(seq + 1) % 5] : seq % 3 ? manager.id : null,
        { due, stage: "Planlandı" },
        p.id,
      );
      r.data.lines[0].checks = d.checks.split("\n").map((name) => ({ name }));
      add(
        "job",
        { type: "plan", state: "Hazır", attempt: 0, at: created },
        { parent: r.id, code: p.id + "-" + due, created },
      );
      if (done)
        complete(
          r,
          minutes(at, seq % 7 === 0 ? 75 : -145),
          40 + ((seq * 17) % 81),
          seq,
        );
    }
  }
  const counters = {};
  for (const r of orders.sort((a, b) => a.created.localeCompare(b.created))) {
    const key = r.data.type + "-" + day(r.created).slice(0, 4);
    counters[key] = (counters[key] || 0) + 1;
    r.code = key + "-" + String(counters[key]).padStart(4, "0");
  }
  // Açılış ve ikmal miktarlarını geçmiş tüketim ile son bakiyeye göre denkleştir.
  const net = new Map(stock.map((m) => [m.id, 0]));
  for (const r of rows.filter(
    (x) => x.kind === "movement" && x.data.op !== "Ayır",
  )) {
    const d = r.data;
    net.set(d.material, net.get(d.material) - d.qty);
    if (d.dest) net.set(d.dest, net.get(d.dest) + d.qty);
  }
  for (const [i, m] of stock.entries()) {
    const d = m.data;
    d.balance = { 25: 0, 2: 1, 36: 2, 46: 0 }[i] ?? d.min * 2 + ((i * 13) % 19);
    const receipt = d.balance - net.get(m.id),
      topup = Math.floor(receipt / 4);
    if (topup > 0 && d.balance >= topup) {
      movement("Giriş", m, receipt - topup, origin);
      movement("Giriş", m, topup, instant(date(today, -42)));
    } else movement("Giriş", m, receipt, origin);
    event(m, "Stok açılışı", origin, keeper, d.warehouse + " · " + d.shelf);
  }
  const mon = Number(today.slice(5, 7)),
    quarter =
      today.slice(0, 4) + "-" + pad(1 + Math.floor((mon - 1) / 3) * 3) + "-01";
  const tasks = [
    [
      4,
      "MB15 sıcaklık alarmının tekrarını incele",
      "Mil probu sinyalinde aralıklı sapma",
      "C21 kayıtlarını vardiya ve yük profili ile karşılaştırıp servis değerlendirmesi alın.",
    ],
    [
      9,
      "Palet kilitleme gecikmelerini azalt",
      "Filtre değişiminde termin sapması",
      "Filtre tedarik süresini ve emniyet stokunu gözden geçirin.",
    ],
    [
      24,
      "Basınç sensörü için ikmal planı",
      "Yedek basınç transmitteri tükendi",
      "Kritik parçaların teslim süresini tedarikçiyle doğrulayın.",
    ],
    [
      21,
      "Tel kopma kayıtlarını sınıflandır",
      "Dielektrik filtre ömründe değişkenlik",
      "Kesim süresi ve filtre değişim kayıtlarını haftalık kıyaslayın.",
    ],
    [
      12,
      "Taret arızaları için servis analizi",
      "Valf arızalarında tekrar görülüyor",
      "Valf seri numaralarını servis kayıtlarıyla eşleştirin.",
    ],
    [
      23,
      "Ölçüm sapması kontrol planı",
      "Prob doğrulama süresi değişken",
      "Referans küre raporları için aylık inceleme kaydı açın.",
    ],
    [
      6,
      "Yedek enkoder kablosu standardı",
      "Kablo tedarikinde gecikme",
      "Uyumlu stok kodları ve raf bilgilerini güncelleyin.",
    ],
    [
      19,
      "Bileme elması tedarik kontrolü",
      "Sarf miktarı hedefin üzerinde",
      "Bileme periyotlarını ve sarf kayıtlarını karşılaştırın.",
    ],
  ];
  for (let k = 0; k < 4; k++) {
    const from = nextDate(quarter, -k, 3, "Ay"),
      to = k ? date(nextDate(from, 3, 1, "Ay"), -1) : today;
    const stats = report(orders, { from, to }, company.zone);
    const period =
      from.slice(0, 4) + " Ç" + (1 + (Number(from.slice(5, 7)) - 1) / 3);
    const metrics = [
      ["Ortalama onarım süresi", 70, stats.mttr, "dk"],
      [
        "Zamanında periyodik bakım",
        95,
        Math.round((100 * stats.metrics.onTime) / stats.metrics.pm),
        "%",
      ],
      ["İlk müdahale süresi", 30, stats.metrics.response, "dk"],
    ];
    for (const [j, [name, target, actual, unit]] of metrics.entries()) {
      if (!Number.isFinite(actual)) continue;
      const created = k ? instant(to, "19:00") : base;
      const targetRow = add(
        "target",
        { period, name, target, actual, unit, from, to },
        { created },
      );
      if (j === 2) continue;
      const [idx, label, cause, description] = tasks[2 * k + j];
      const action = add(
        "action",
        {
          name: label,
          cause,
          description,
          due: date(to, k ? 24 : 10 + j * 5),
          progress:
            k > 1
              ? "Kapalı"
              : k === 1
                ? "Doğrulandı"
                : j
                  ? "Açık"
                  : "Devam ediyor",
        },
        {
          created,
          parent: targetRow.id,
          owner: manager.id,
          asset: assets[idx].id,
        },
      );
      event(action, "Aksiyon açıldı", created, lead, period + " · " + name);
      if (k)
        event(
          action,
          action.data.progress,
          instant(date(to, 19)),
          supervisors[1],
          "Dönem değerlendirmesi kaydedildi.",
        );
    }
  }
  const t = { company, people: [manager, ...people], rows };
  const generated = schedule(t, new Date(base));
  for (const r of generated) {
    assert.ok(["alert", "notice"].includes(r.kind));
    r.org = company.id;
    r.data.batch = batch;
    if (r.kind === "notice") r.data.pushDisabled = true;
  }
  for (const r of orders.filter(
    (r) => open(r) && r.data.type === "A" && r.data.priority === "Kritik",
  )) {
    add(
      "notice",
      {
        name:
          r.code +
          " · " +
          assets.find((a) => a.id === r.asset).code +
          " · " +
          r.data.symptom,
        pushDisabled: true,
      },
      { owner: manager.id, parent: r.id, created: r.created },
    );
  }
  add(
    "event",
    { op: "CNC örnek verisi yüklendi", base },
    { code: batch, created: base },
  );
  return rows;
}

function verify(company, team, manager, rows) {
  const all = (k) => rows.filter((r) => r.kind === k),
    orders = all("order"),
    mats = all("material"),
    ids = new Set(rows.map((r) => r.id)),
    codes = new Set();
  const staffIds = new Set([...team, manager].map((p) => p.id));
  assert.equal(ids.size, rows.length);
  for (const r of rows) {
    assert.equal(r.org, company.id);
    assert.equal(r.data.batch, batch);
    if (r.code) {
      const key = r.kind + ":" + r.code;
      assert(!codes.has(key), key);
      codes.add(key);
    }
    if (r.parent) assert(ids.has(r.parent));
    if (r.asset) assert(ids.has(r.asset));
    if (r.owner) assert(staffIds.has(r.owner));
    if (r.reporter) assert(staffIds.has(r.reporter));
  }
  assert.equal(all("asset").length, 26);
  assert.equal(all("plan").length, 30);
  assert.equal(all("job").filter((r) => r.data.type !== "plan").length, 0);
  for (const r of orders) {
    const d = r.data,
      l = d.lines[0];
    if (d.status === "Kapalı") {
      assert(
        Date.parse(r.created) <= Date.parse(d.start) &&
          Date.parse(d.start) < Date.parse(d.finished) &&
          Date.parse(d.finished) <= Date.parse(d.closed) &&
          Date.parse(d.closed) <= Date.now(),
      );
      assert(
        l.work &&
          l.sessions.length &&
          (l.none || l.parts.length) &&
          l.checks.every((c) => c.result),
      );
      assert(l.stops.every((s) => Date.parse(s.start) <= Date.parse(s.end)));
    }
    for (const item of l.parts)
      assert(
        all("movement").some(
          (m) =>
            m.parent === r.id &&
            m.data.material === item.material &&
            m.data.qty === item.qty,
        ),
      );
  }
  for (const m of mats) {
    let balance = 0,
      reserved = 0;
    for (const { data: d } of all("movement").sort((a, b) =>
      a.created.localeCompare(b.created),
    )) {
      if (m.id === d.dest) balance += d.qty;
      if (m.id === d.material) {
        if (d.op === "Ayır") reserved += d.qty;
        else balance += d.op === "Giriş" ? d.qty : -d.qty;
      }
      assert(balance >= reserved, m.code);
    }
    assert.equal(m.data.balance, balance);
    assert.equal(
      Object.values(m.data.reservations).reduce((a, b) => a + b, 0),
      reserved,
    );
  }
  const t = { company, people: [manager, ...team], rows };
  const stats = view(t, manager, { tab: 5, filters, op: "Liste" });
  assert.equal(stats.total, orders.length);
  assert.equal(
    stats.counts["Açık"] + stats.counts["Kapalı"] + stats.counts["İptal"],
    orders.length,
  );
  const origin = all("event").find((r) => r.code === batch).data.base;
  const replay = schedule(structuredClone(t), new Date(origin));
  assert.equal(replay.length, 0, "Tekrarlanan plan veya uyarı");
  console.log({
    rows: rows.length,
    MB: Math.round(Buffer.byteLength(JSON.stringify(rows)) / 1e4) / 100,
    assets: all("asset").length,
    warehouses: new Set(mats.map((m) => m.data.warehouse)).size,
    sku: new Set(mats.map((m) => m.data.sku)).size,
    stockCards: mats.length,
    critical: mats.filter((m) => m.data.balance < m.data.min).length,
    movements: all("movement").length,
    plans: all("plan").length,
    actions: all("action").length,
    targets: all("target").length,
    alerts: all("alert").length,
    events: all("event").length,
    orders: stats.counts,
    mttr: stats.mttr,
    response: stats.metrics.response,
    onTime: stats.metrics.onTime,
    top: stats.metrics.machines
      .slice(0, 3)
      .map((m) => [rows.find((a) => a.id === m.id).code, m.minutes]),
  });
}

async function main() {
  assert(["--preview", "--apply", "--verify"].includes(mode));
  const base = iso(Date.now());
  if (mode === "--preview") {
    const company = { id: uid(), slug, zone: "Europe/Istanbul" },
      manager = {
        ...staff(company.id, 0),
        role: roles[0],
        uid: uid(),
        active: true,
      },
      team = sampleNames.map((_, i) => staff(company.id, i));
    verify(company, team, manager, generate(company, team, manager, base));
    return;
  }
  assert(
    !local() &&
      new URL(process.env.SUPABASE_URL).hostname ===
        "htplybgxrdtclgnhbukc.supabase.co",
  );
  const db = service(),
    company = await result(
      db.from("organizations").select().eq("slug", slug).single(),
    );
  let t = await load(company.id);
  const manager = t.people.find(
    (p) => admin(p) && p.alias === "yonetici" && p.uid,
  );
  assert(manager);
  const team = sampleNames.map((name, i) => {
    const next = staff(company.id, i),
      found = t.people.find((p) => p.alias === next.alias);
    if (found)
      assert(!found.uid && found.name === name && found.role === next.role);
    return found || next;
  });
  if (!t.rows.some((r) => r.kind === "event" && r.code === batch)) {
    assert.equal(mode, "--apply", "Henüz yüklenmedi");
    const rows = generate(company, team, manager, base);
    verify(company, team, manager, rows);
    assert(
      !t.rows.some(
        (a) =>
          a.data.batch === batch ||
          (a.code && rows.some((r) => r.kind === a.kind && r.code === a.code)),
      ),
      "Mevcut kayıtla çakışma",
    );
    assert.equal(
      t.rows.filter((r) => r.kind === "subscription" && !r.data.dead).length,
      0,
      "Etkin bildirim aboneliği var",
    );
    for (const person of team) {
      if (t.people.some((p) => p.id === person.id)) continue;
      await commit(t, [], person);
      t.company.revision++;
    }
    await commit(t, rows);
    console.log("Aktarım tamamlandı.");
    t = await load(company.id);
  } else console.log("Örnek kümesi mevcut. Yazma yapılmadı.");
  assert(team.every((a) => t.people.some((b) => a.id === b.id)));
  verify(
    t.company,
    team,
    manager,
    t.rows.filter((r) => r.data.batch === batch),
  );
}
main().catch((e) => {
  console.error(
    e.code || "Hata",
    e.message,
    e.stack?.split("\n").find((v) => v.includes("cnc-pilot.mjs")),
  );
  process.exitCode = 1;
});
