import { setTimeout as sleep } from "node:timers/promises";
import { load, commit, service, result, env } from "./store.mjs";
import { aiEnabled, latestAnalysis, notice } from "./operations.mjs";
import {
  alarmCode,
  eligible,
  createBridge,
  pollMs,
  promptFor,
  interpret,
  pending,
} from "./bridge.mjs";
import { stamp, uid, visible, check, can } from "./domain.mjs";

let client;
const active = new Map();
const after = (ms) => new Date(Date.now() + ms).toISOString();

export async function photoFor(t, r, photo, download) {
  if (!photo) return [];
  const file = t.rows.find(
    (f) =>
      f.org === t.company.id &&
      f.id === photo &&
      f.kind === "file" &&
      f.parent === r.id,
  );
  check(
    file?.data.mime.startsWith("image/") &&
      file.data.key.startsWith(t.company.id + "-"),
  );
  return [await download(file.data.key)];
}

export async function processAnalysis(org, id, once = false, deps = {}) {
  const get = deps.load || load,
    save = deps.commit || commit,
    enabled = deps.enabled || aiEnabled;
  const pause = deps.sleep || sleep;
  const lease = uid();
  let initial = await get(org),
    job = initial.rows.find((a) => a.id === id && a.kind === "job");
  if (
    !job ||
    job.data.type !== "ai" ||
    !pending(job.data.state) ||
    job.data.at > stamp()
  )
    return;
  let order = initial.rows.find((a) => a.id === job.parent);
  if (latestAnalysis(initial, job.parent)?.id !== id) return;
  const allowed = (t, r) =>
    enabled(t) &&
    eligible(r) &&
    job.data.provider === "supabase" &&
    job.data.alarm === alarmCode(r);
  if (
    !allowed(initial, order) ||
    (job.data.dispatching && job.data.remote == null)
  ) {
    // Bir önceki süreç, eklemenin sonucunu kaydetmeden durmuş olabilir.
    job.data.state = job.data.dispatching
      ? "Manuel kontrol gerekiyor"
      : "Kullanılamıyor";
    await save(initial, [job]);
    return;
  }
  Object.assign(job.data, { lease, at: after(90000), state: "İşleniyor" });
  await save(initial, [job]);
  // Kurumun başka kayıtları değişmiş olabilir. Her yazımda güncel sürümü ve sahipliği doğrula.
  async function checkpoint(patch, release = false) {
    for (let n = 0; n < 4; n++) {
      const t = await get(org),
        current = latestAnalysis(t, job.parent);
      if (current?.id !== id || current.data.lease !== lease) return false;
      const r = t.rows.find((a) => a.id === job.parent);
      const valid = allowed(t, r);
      const changes = [current];
      Object.assign(current.data, valid ? patch : { state: "Kullanılamıyor" }, {
        at: release || !valid ? after(patch.delay ?? pollMs) : after(90000),
        lease: release || !valid ? null : lease,
      });
      delete current.data.delay;
      if (valid && patch.advice) {
        for (const p of t.people.filter(
          (p) =>
            visible(p, r) &&
            (p.id === r.owner ||
              r.data.helpers?.includes(p.id) ||
              (!r.owner && can(p, "assign"))),
        ))
          changes.push(notice(p.id, r.id, r.code + " · Analiz hazır"));
      }
      try {
        await save(t, changes);
        job = current;
        return valid;
      } catch (error) {
        if (n === 3) throw error;
        await pause(100 * (n + 1));
      }
    }
  }
  let inserting = false,
    remote = job.data.remote;
  try {
    const api = deps.api || (client ??= createBridge(env));
    if (remote == null) {
      const files = await photoFor(
        initial,
        order,
        job.data.photo,
        deps.download ||
          ((key) =>
            result(service().storage.from("bakim-private").download(key))),
      );
      remote = await api.submit(
        { prompt: promptFor(order, !!files.length), files },
        async () => {
          check(await checkpoint({ dispatching: true }));
          inserting = true;
        },
      );
      if (
        !(await checkpoint(
          { remote, dispatching: false, state: "Sırada", attempt: 0 },
          once,
        )) ||
        once
      )
        return;
      await pause(pollMs);
    }
    let last = Date.now(),
      state = job.data.state;
    while (true) {
      const update = interpret(await api.read(remote), remote);
      if (!pending(update.state) || once) {
        await checkpoint({ ...update, attempt: 0 }, true);
        return;
      }
      if (Date.now() - Date.parse(job.created) > 3600000) {
        await checkpoint({ state: "Manuel kontrol gerekiyor" }, true);
        return;
      }
      if (state !== update.state || Date.now() - last >= 40000) {
        if (!(await checkpoint({ ...update, attempt: 0 }))) return;
        last = Date.now();
        state = update.state;
      }
      await pause(pollMs);
    }
  } catch {
    const attempt = (job.data.attempt || 0) + 1;
    const state =
      inserting && remote == null
        ? "Manuel kontrol gerekiyor"
        : attempt >= 8
          ? "Başarısız"
          : "Gecikti";
    await checkpoint(
      {
        state,
        attempt,
        delay: Math.min(120000, pollMs * 2 ** attempt),
        ...(remote != null ? { remote, dispatching: false } : {}),
      },
      true,
    );
  }
}
export async function dispatchAnalysis(t, once) {
  for (const j of t.rows) {
    if (active.size >= 8) break;
    if (
      j.kind !== "job" ||
      j.data.type !== "ai" ||
      !pending(j.data.state) ||
      j.data.at > stamp() ||
      active.has(j.id)
    )
      continue;
    const task = processAnalysis(t.company.id, j.id, once)
      .catch(() => {
        console.error("Analiz kuyruğu güncellenemedi.");
        if (once) process.exitCode = 1;
      })
      .finally(() => active.delete(j.id));
    active.set(j.id, task);
    if (once) await task;
  }
}
