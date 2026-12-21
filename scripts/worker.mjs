import { dispatchAnalysis } from "../lib/analysis-worker.mjs";
import { Worker } from "node:worker_threads";
import fs from "node:fs";
import {
  service,
  result,
  env,
  commit,
  load,
  local,
  read,
} from "../lib/store.mjs";
import { job } from "../lib/operations.mjs";
import { schedule } from "../lib/jobs.mjs";
import { stamp, uid } from "../lib/domain.mjs";
import * as push from "web-push";
import { setTimeout as sleep } from "node:timers/promises";
function extract(data) {
  return new Promise((resolve, reject) => {
    let worker = new Worker(new URL("./pdf.mjs", import.meta.url), {
      workerData: new Uint8Array(data),
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    let timer = setTimeout(() => {
      worker.terminate();
      reject(Error());
    }, 15000);
    worker.once("message", (v) => {
      clearTimeout(timer);
      resolve(v);
      worker.terminate();
    });
    worker.once("error", () => {
      clearTimeout(timer);
      reject(Error());
    });
  });
}
// Zamanı gelen plan ve görevler, kurum sürümü değişmese de her turda değerlendirilir.
const snapshots = new Map();
async function tick({ id, revision }) {
  let snapshot = snapshots.get(id);
  if (local() || !snapshot || snapshot.company.revision !== revision) {
    snapshot = await load(id, { scheduling: true });
    if (!local()) snapshots.set(id, snapshot);
  }
  let t = structuredClone(snapshot);
  const changes = schedule(t);
  if (
    !local() &&
    env.VAPID_PRIVATE_KEY &&
    env.VAPID_PUBLIC_KEY &&
    env.VAPID_CONTACT
  ) {
    push.setVapidDetails(
      env.VAPID_CONTACT,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY,
    );
    for (let n of t.rows.filter(
      (r) => r.kind === "notice" && !r.data.read && !r.data.pushDisabled,
    )) {
      for (let sub of t.rows.filter(
        (s) =>
          s.kind === "subscription" &&
          s.owner === n.owner &&
          !s.data.dead &&
          s.created <= n.created,
      )) {
        let code = n.id + "-" + sub.id;
        if (!t.rows.some((r) => r.kind === "job" && r.code === code))
          changes.push(job(code, n.id, { type: "push", sub: sub.id }));
      }
    }
  }
  if (changes.length) {
    await commit(t, changes);
    t = await load(id, { scheduling: true });
  }
  for (let j of t.rows
    .filter(
      (r) =>
        r.kind === "job" &&
        r.data.type !== "ai" &&
        ["Sırada", "İşleniyor", "Gecikti"].includes(r.data.state) &&
        r.data.at <= stamp(),
    )
    .slice(0, 10)) {
    let d = j.data,
      r = t.rows.find((a) => a.id === j.parent);
    Object.assign(d, {
      at: new Date(Date.now() + 90000).toISOString(),
      lease: uid(),
      state: "İşleniyor",
      attempt: d.attempt + 1,
    });
    await commit(t, [j]);
    t.company.revision++;
    let out = [j];
    try {
      if (d.type === "pdf" && r?.kind === "file") {
        try {
          let data = local()
            ? fs.readFileSync(".bakim/" + r.data.key)
            : await (
                await result(
                  service().storage.from("bakim-private").download(r.data.key),
                )
              ).arrayBuffer();
          d.pages = await extract(data);
          d.state = d.pages.length ? "Hazır" : "Yalnızca görüntüleme";
        } catch {
          d.state = "Yalnızca görüntüleme";
        }
      } else if (d.type === "push" && !local()) {
        let s = t.rows.find(
          (a) =>
            a.id === d.sub && a.kind === "subscription" && a.owner === r.owner,
        );
        if (
          s &&
          !s.data.dead &&
          !r.data.read &&
          t.people.some((p) => p.active && p.id === s.owner)
        ) {
          try {
            await push.sendNotification(s.data.subscription, "", {
              TTL: 180,
              timeout: 10000,
            });
          } catch (e) {
            if (![404, 410].includes(e.statusCode)) throw e;
            s.data = { dead: true };
            out.push(s);
          }
        }
        d.state = "Hazır";
      } else d.state = "Kullanılamıyor";
    } catch {
      d.state = "Gecikti";
    }
    if (d.state !== "Hazır" && d.attempt >= 15) d.state = "Başarısız";
    d.at = new Date(
      Date.now() +
        (d.state === "Gecikti"
          ? Math.min(900000, 30000 * 2 ** d.attempt)
          : 30000),
    ).toISOString();
    await commit(t, out);
    t.company.revision++;
  }
  if (!local()) await dispatchAnalysis(t, process.argv.includes("--once"));
}
do {
  try {
    let companies = local()
      ? read().map((t) => t.company)
      : await result(service().from("organizations").select("id,revision"));
    for (const id of snapshots.keys()) {
      if (!companies.some((company) => company.id === id)) snapshots.delete(id);
    }
    for (let c of companies)
      try {
        await tick(c);
      } catch {
        console.error("Kurum işlemi yeniden denenecek.", c.id);
        if (process.argv.includes("--once")) process.exitCode = 1;
      }
  } catch {
    console.error("Veritabanı bağlantısı kurulamadı.");
    if (process.argv.includes("--once")) process.exitCode = 1;
  }
  if (process.argv.includes("--once")) break;
  await sleep(30000);
} while (true);
