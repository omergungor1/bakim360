import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import {
  approved,
  bridgeUrl,
  createBridge,
  interpret,
  promptFor,
  alarmCode,
} from "../lib/bridge.mjs";
import { processAnalysis, photoFor } from "../lib/analysis-worker.mjs";
import { record, order, filters } from "../lib/domain.mjs";
import { job, view } from "../lib/operations.mjs";
const env = {
  BRIDGE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_trial",
  BRIDGE_EMAIL: "fixture@example.invalid",
  BRIDGE_PASSWORD: "fixture",
  BRIDGE_ORGS: "metal, boru",
};
const advice = {
  summary: "Kısa özet",
  causes: "Olası neden",
  observations: "Gözlem",
  limitations: "Veri sınırlı",
};
const completed = {
  id: "external",
  status: "completed",
  result: { text: JSON.stringify({ ...advice, sources: [] }) },
};
function tenant() {
  const r = order(
    "a",
    "Gizli operatör bilgisi",
    "Üretim durdu",
    { alarm: "C21", contact: "Gizli" },
    { org: "org", owner: "u" },
  );
  const j = job("ai-" + r.id, r.id, {
    type: "ai",
    provider: "supabase",
    version: 1,
    alarm: "C21",
  });
  const t = {
    company: { id: "org", slug: "metal", zone: "Europe/Istanbul" },
    people: [
      {
        org: "org",
        id: "u",
        name: "Usta",
        role: "Teknisyen",
        grants: ["perform"],
        active: true,
      },
    ],
    rows: [r, j],
  };
  let calls = 0;
  const deps = {
    enabled: () => true,
    load: async () => structuredClone(t),
    commit: async (_, changes) => {
      for (const a of changes) {
        const i = t.rows.findIndex((f) => f.id === a.id);
        if (i < 0) t.rows.push(a);
        else t.rows[i] = structuredClone(a);
      }
    },
    sleep: async () => {},
    api: {
      submit: async (args, mark) => {
        assert.doesNotMatch(args.prompt, /Gizli/);
        await mark();
        calls++;
        return "external";
      },
      read: async () => completed,
    },
  };
  return {
    r,
    t,
    j,
    deps,
    run: (once = false) => processAnalysis("org", j.id, once, deps),
    calls: () => calls,
  };
}
test("Ayrı Supabase oturumu, iş gönderimi, fotoğraf ve cihaz sorgusu", async () => {
  const calls = [];
  const api = createBridge(env, (url, key, options) => {
    assert.equal(url, bridgeUrl);
    assert.equal(key, env.BRIDGE_SUPABASE_PUBLISHABLE_KEY);
    options.global.fetch = async (url, o) => {
      const u = new URL(url);
      assert.equal(u.origin, bridgeUrl);
      const path = u.pathname;
      calls.push(path);
      if (path === "/auth/v1/token") {
        assert.equal(JSON.parse(o.body).email, env.BRIDGE_EMAIL);
        return Response.json({
          access_token: "trial",
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user: { id: "user" },
        });
      }
      assert.equal(new Headers(o.headers).get("authorization"), "Bearer trial");
      if (path === "/rest/v1/bridge_devices")
        return new Response(null, { headers: { "content-range": "0-1/2" } });
      if (path.includes("/storage/v1/object/ai-bridge/user/in/"))
        return Response.json({ Key: "fixture" });
      if (path.endsWith("/ai-bridge/user/out/pic")) return new Response("png");
      assert.equal(path, "/rest/v1/jobs");
      if (o.method === "POST") {
        let row = JSON.parse(o.body);
        assert.equal(u.searchParams.get("select"), "id");
        assert.equal(row.prompt, "Örnek");
        if (row.type === "text") assert.deepEqual(row.inputs, []);
        else assert.match(row.inputs[0], /^user\/in\/[a-f0-9-]+\/0$/);
        return Response.json({ id: "external" });
      }
      if (u.searchParams.has("limit")) return Response.json([]);
      assert.equal(u.searchParams.get("id"), "eq.external");
      return Response.json({
        ...completed,
        result: { ...completed.result, images: ["user/out/pic"] },
      });
    };
    return createClient(url, key, options);
  });
  assert.equal(await api.checkAccess(), 2);
  assert.equal(await api.submit({ prompt: "Örnek" }), "external");
  await api.submit({
    type: "image",
    prompt: "Örnek",
    files: [new Blob(["img"], { type: "image/png" })],
  });
  assert.deepEqual(await api.read("external"), {
    ...completed,
    result: { ...completed.result, images: ["user/out/pic"] },
  });
  assert.equal((await api.images("external"))[0].size, 3);
  assert.equal(calls.filter((p) => p === "/auth/v1/token").length, 1);
});
test("İzin dışı kurum, demo, PB ve yabancı dosya dışarı çıkmaz", async () => {
  assert.ok(approved("boru", env));
  assert.ok(
    !approved("b", env) &&
      !approved("metal", { ...env, BAKIM_DEMO: "1" }) &&
      !approved("metal", { ...env, BRIDGE_EMAIL: "" }),
  );
  const { r, t, deps, run, calls } = tenant();
  deps.enabled = () => false;
  await run();
  assert.equal(calls(), 0);
  r.data.type = "PB";
  assert.throws(() => promptFor(r));
  r.data.alarm = "05551234567";
  assert.equal(alarmCode(r), "");
  t.rows.push(
    record(
      "file",
      { mime: "image/png", key: "org-x" },
      { org: "başka", parent: r.id, id: "f" },
    ),
  );
  await assert.rejects(photoFor(t, r, "f", () => assert.fail()));
});
test("Dört saniyelik yoklama, bildirim ve gizli uzak kimlik", async () => {
  const { run, t, r, calls, deps } = tenant();
  const states = ["queued", "assigned", "processing"];
  const delays = [];
  deps.sleep = async (ms) => delays.push(ms);
  deps.api.read = async (id) =>
    states.length ? { id, status: states.shift() } : completed;
  await run();
  await run();
  assert.deepEqual(delays, [4000, 4000, 4000, 4000]);
  assert.equal(calls(), 1);
  assert.equal(t.rows.filter((r) => r.kind === "notice").length, 1);
  const v = view(t, t.people[0], { id: r.id, filters });
  assert.deepEqual(v.ai.advice, advice);
  assert.ok(!JSON.stringify(v).includes("external"));
});
test("Yeniden başlatmada mevcut uzak iş sorgulanır", async () => {
  const { t, calls, run } = tenant();
  await run(true);
  assert.equal(t.rows[1].data.remote, "external");
  t.rows[1].data.at = "";
  await run(true);
  assert.equal(calls(), 1);
  assert.equal(t.rows[1].data.state, "Hazır");
});
test("Yanıt kaybında tekrar ekleme yok, eski yanıt yeniyi ezmez", async () => {
  const first = tenant();
  first.deps.api.submit = async (_, mark) => {
    await mark();
    throw Error();
  };
  await first.run();
  assert.equal(first.t.rows[1].data.state, "Manuel kontrol gerekiyor");
  const next = tenant();
  next.deps.api.read = async () => {
    next.t.rows.push(job("v2", next.r.id, { type: "ai", version: 2 }));
    return completed;
  };
  await next.run();
  assert.ok(!next.t.rows.some((a) => a.data.advice || a.kind === "notice"));
});
test("Arıza, manuel inceleme ve doğrulanamayan kaynaklar", () => {
  for (const [status, state] of [
    ["failed", "Başarısız"],
    ["needs_review", "Manuel kontrol gerekiyor"],
  ])
    assert.deepEqual(interpret({ id: 2, status, error: "gizli" }, 2), {
      state,
    });
  for (const text of [
    "hatalı",
    JSON.stringify({ ...advice, sources: ["yabancı"] }),
  ])
    assert.equal(
      interpret({ ...completed, result: { text } }, "external").state,
      "Yanıt doğrulanamadı",
    );
  assert.throws(() => interpret(completed, "farklı"));
});
test("Onaylanan iş emri fotoğrafı ve yeniden deneme", async () => {
  const { r, j, t, run, deps, calls } = tenant();
  const file = record(
    "file",
    { mime: "image/png", key: "org-private" },
    { org: "org", parent: r.id },
  );
  t.rows.push(file);
  j.data.photo = file.id;
  deps.download = async (key) => {
    assert.equal(key, file.data.key);
    return new Blob(["test"], { type: "image/png" });
  };
  const submit = deps.api.submit;
  deps.api.submit = async (args, mark) => {
    assert.equal(args.files.length, 1);
    assert.match(args.prompt, /Fotoğraftaki/);
    return submit(args, mark);
  };
  deps.api.read = async () => {
    throw Error("bağlantı");
  };
  await run();
  assert.equal(t.rows[1].data.state, "Gecikti");
  t.rows[1].data.at = "";
  deps.api.read = async () => completed;
  await run();
  assert.equal(calls(), 1);
  assert.equal(t.rows[1].data.state, "Hazır");
  const hidden = view(
    t,
    { ...t.people[0], id: "other" },
    { id: r.id, filters },
  );
  assert.equal(hidden.ai, undefined);
});
