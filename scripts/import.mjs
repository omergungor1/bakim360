import fs from "node:fs";
import { parse } from "csv-parse";
import { order, check, record, uid, alias } from "../lib/domain.mjs";
import { env, result, service, commit, local, read } from "../lib/store.mjs";
const [file, slug, source, flag] = process.argv.slice(2);
check(
  file &&
    /^[a-z0-9-]+$/.test(slug || "") &&
    /^[a-z0-9-]+$/.test(source || "") &&
    ["--dry-run", "--apply"].includes(flag),
  "Dosya, kurum, kaynak ve kip zorunlu.",
);
let db = local() ? null : service(),
  company = local()
    ? read().find((t) => t.company.slug === slug)?.company
    : await result(db.from("organizations").select().eq("slug", slug).single());
check(company);
let counts = {},
  batch = [],
  line = 1;
fs.mkdirSync(".bakim", { recursive: true });
const log = ".bakim/" + slug + "-" + source + "-" + uid() + ".jsonl";
async function flush() {
  let codes = batch.map((a) => a.asset),
    keys = batch.map((a) => a.key);
  let lookup = async (kind, values) =>
    local()
      ? read()
          .find((t) => t.company.slug === slug)
          .rows.filter((r) => r.kind === kind && values.includes(r.code))
      : await result(
          db
            .from("records")
            .select("id,code")
            .eq("org", company.id)
            .eq("kind", kind)
            .in("code", values),
        );
  let machines = new Map(
    (await lookup("asset", codes)).map((a) => [a.code, a.id]),
  );
  let seen = new Set((await lookup("job", keys)).map((a) => a.code));
  let used = new Set(
    (
      await lookup(
        "order",
        batch.map((a) => a.number),
      )
    ).map((a) => a.code),
  );
  let changes = [];
  for (let a of batch) {
    let asset = machines.get(a.asset),
      year = a.created.slice(0, 4);
    let state =
      a.company !== slug
        ? "Kurum eşleşmedi"
        : !asset
          ? "Varlık yok"
          : !a.number ||
              !a.symptom ||
              !a.work ||
              !a.id ||
              !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(a.created) ||
              !Number.isFinite(Date.parse(a.created))
            ? "Eksik veya hatalı alan"
            : seen.has(a.key)
              ? "Önceden işlendi"
              : used.has(a.number)
                ? "Numara çakıştı"
                : "Geçerli";
    let group = slug + " " + year + " " + state;
    counts[group] = (counts[group] || 0) + 1;
    fs.appendFileSync(log, JSON.stringify({ line: a.line, state }) + "\n");
    if (state !== "Geçerli") continue;
    let r = order(
      asset,
      a.symptom,
      "Bilinmiyor",
      {
        status: "Kapalı",
        stage: "Tamamlandı",
        imported: true,
        alarm: a.alarm,
        legacyPerson: a.person,
        priority: "Normal",
      },
      { code: a.number, created: new Date(a.created).toISOString() },
    );
    Object.assign(r.data.lines[0], {
      work: a.work,
      method: a.method,
      cause: a.cause,
    });
    changes.push(
      r,
      record(
        "job",
        { state: "Hazır", type: "import" },
        { parent: r.id, code: a.key },
      ),
      record(
        "event",
        { op: "Geçmiş aktarımı", reason: a.person },
        { parent: r.id },
      ),
    );
    seen.add(a.key);
    used.add(a.number);
  }
  if (flag === "--apply" && changes.length) {
    await commit({ company }, changes);
    company.revision++;
  }
  batch = [];
}
for await (let a of fs
  .createReadStream(file)
  .pipe(
    parse({
      columns: true,
      delimiter: ";",
      bom: true,
      skip_empty_lines: true,
      max_record_size: 65536,
    }),
  )) {
  a.line = ++line;
  a.key = ["history", source, "order", a.created.slice(0, 4), a.id].join(":");
  batch.push(a);
  if (batch.length === 100) await flush();
}
if (batch.length) await flush();
console.log(flag, counts, log);
