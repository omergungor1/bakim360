import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  alias,
  check,
  visible,
  uid,
  filters,
  stamp,
} from "../../lib/domain.mjs";
import {
  local,
  service,
  env,
  read,
  load,
  hash,
  result,
  commit,
} from "../../lib/store.mjs";
import { view, mutate } from "../../lib/operations.mjs";
import { isAllowedOrigin } from "../../lib/origin.mjs";
import fs from "node:fs";
import sharp from "sharp";
const sessions = (globalThis.b360Sessions ??= new Map()),
  attempts = (globalThis.b360Attempts ??= new Map());
const failure = "Giriş bilgileri doğrulanamadı.";
async function handle(req) {
  let jar = await cookies(),
    demo = local();
  check(
    !demo || ["localhost", "127.0.0.1"].includes(new URL(req.url).hostname),
  );
  check(isAllowedOrigin(req, env), "İstek kaynağı doğrulanamadı.");
  check(+req.headers.get("content-length") < 9000000);
  let form = req.headers.get("content-type")?.startsWith("multipart")
    ? await req.formData()
    : null;
  let x = form
    ? {
        op: "Dosya",
        id: form.get("id"),
        language: form.get("language"),
        revision: form.get("revision"),
      }
    : await req.json();
  check(x && typeof x.op === "string");
  for (let [k, v] of Object.entries(x)) {
    if (["helpers", "grants"].includes(k))
      check(Array.isArray(v) && v.every((s) => typeof s === "string"));
    else if (k !== "subscription")
      check(
        v == null ||
          (["string", "boolean", "number"].includes(typeof v) &&
            String(v).length <= 8000),
        "Alan biçimi geçersiz.",
      );
  }
  let db = demo ? null : service(),
    client = demo
      ? null
      : createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
          cookies: {
            getAll: () => jar.getAll(),
            setAll: (items) =>
              items.forEach(({ name, value, options }) =>
                jar.set(name, value, {
                  ...options,
                  httpOnly: true,
                  sameSite: "lax",
                }),
              ),
          },
        }),
    auth = client?.auth;
  let key = jar.get("demo-session")?.value;
  if (x.op === "Çıkış") {
    if (auth) await auth.signOut({ scope: "local" });
    sessions.delete(key);
    jar.delete("demo-session");
    return {};
  }
  if (x.op === "Şifre") {
    check(
      !demo && x.password?.length >= 10 && x.token,
      "Şifre en az 10 karakter olmalı.",
    );
    let a = await result(
      db
        .from("accounts")
        .update({ token_hash: null })
        .eq("token_hash", hash(x.token))
        .gt("expires", stamp())
        .select()
        .maybeSingle(),
    );
    check(a, "Bağlantı geçersiz veya süresi dolmuş.");
    let p = await result(
      db
        .from("staff")
        .select("uid")
        .eq("id", a.id)
        .eq("org", a.org)
        .eq("active", true)
        .single(),
    );
    await result(db.auth.admin.updateUserById(p.uid, { password: x.password }));
    return {};
  }
  if (x.op === "Giriş yap") {
    const name = alias(x.username),
      bucket = hash(x.slug + "|" + name);
    if (demo) {
      let count = (attempts.get(bucket) || []).filter(
        (n) => Date.now() - n < 600000,
      );
      attempts.set(bucket, [...count, Date.now()]);
      check(count.length < 12, failure);
      let t = read().find((t) => t.company.slug === x.slug),
        p = t?.people.find(
          (a) =>
            a.alias === name && a.active && a.password === hash(x.password),
        );
      check(p, failure);
      key = uid();
      sessions.set(key, { org: p.org, id: p.id, until: Date.now() + 28800000 });
      jar.set("demo-session", key, {
        httpOnly: true,
        sameSite: "strict",
        path: "/",
      });
    } else {
      check((await result(db.rpc("b360_limit", { k: bucket }))) <= 12, failure);
      const c = await result(
        db.from("organizations").select("id").eq("slug", x.slug).maybeSingle(),
      );
      check(c, failure);
      const p = await result(
        db
          .from("staff")
          .select("id")
          .eq("org", c.id)
          .eq("alias", name)
          .eq("active", true)
          .maybeSingle(),
      );
      check(p, failure);
      const a = await result(
        db
          .from("accounts")
          .select("email")
          .eq("org", c.id)
          .eq("id", p.id)
          .maybeSingle(),
      );
      check(
        a &&
          !(
            await auth.signInWithPassword({
              email: a.email,
              password: x.password,
            })
          ).error,
        failure,
      );
    }
    return {};
  }
  let member = demo ? sessions.get(key) : null;
  if (!demo) {
    const {
      data: { user },
    } = await auth.getUser();
    if (user)
      member = await result(
        client
          .from("staff")
          .select("id,org")
          .eq("uid", user.id)
          .eq("active", true)
          .maybeSingle(),
      );
  }
  if (!member || member.until < Date.now()) return { login: true, demo };
  let t = await load(member.org, {
      screen: x.op === "Liste" || x.op === "CSV" ? x : null,
    }),
    p = t.people.find((a) => a.id === member.id && a.active);
  if (!p) return { login: true, demo };
  if (x.op === "Liste" || x.op === "CSV")
    return {
      ...view(t, p, { ...x, filters }),
      demo,
      vapid: env.VAPID_PUBLIC_KEY,
    };
  if (x.op === "İndir") {
    let f = t.rows.find((r) => r.kind === "file" && r.id === x.id);
    check(
      f &&
        visible(
          p,
          t.rows.find((r) => r.id === f.parent),
        ),
    );
    let blob = demo
      ? fs.readFileSync(".bakim/" + f.data.key)
      : await result(db.storage.from("bakim-private").download(f.data.key));
    return new Response(blob, {
      headers: {
        "Content-Type": f.data.mime,
        "Content-Disposition": "attachment",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  check(x.op !== "Dosya" || form);
  if (form) {
    check(
      visible(
        p,
        t.rows.find(
          (a) => a.id === x.id && ["order", "asset", "action"].includes(a.kind),
        ),
      ),
    );
    let file = form.get("file");
    check(file?.size > 0 && file.size <= 8388608, "En fazla 8 MB yükleyin.");
    let buf = Buffer.from(await file.arrayBuffer());
    if (buf.subarray(0, 5).toString() === "%PDF-") x.mime = "application/pdf";
    else {
      let img = sharp(buf, { limitInputPixels: 24000000 }),
        meta = await img.metadata();
      check(
        ["jpeg", "png", "webp"].includes(meta.format),
        "PDF, JPG, WebP veya PNG seçin.",
      );
      buf = await img.rotate().toBuffer();
      x.mime = "image/" + meta.format;
    }
    x.name = file.name.slice(0, 140);
    x.objectKey = p.org + "-" + uid();
    if (demo) fs.writeFileSync(".bakim/" + x.objectKey, buf);
    else
      await result(
        db.storage
          .from("bakim-private")
          .upload(x.objectKey, buf, { contentType: x.mime }),
      );
  }
  return mutate(t, p, x);
}
export async function POST(req) {
  try {
    let v = await handle(req);
    return v instanceof Response
      ? v
      : Response.json(v, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json(
      {
        error:
          e.cause === "user"
            ? e.message
            : "İşlem tamamlanamadı. Bilgileri ve bağlantıyı kontrol edin.",
      },
      { status: 400 },
    );
  }
}
