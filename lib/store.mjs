import { createClient } from "@supabase/supabase-js";
import {
  alias,
  check,
  roles,
  defaults,
  uid,
  record,
  admin,
} from "./domain.mjs";
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
export const env = process.env;
export const hash = (t) => createHash("sha256").update(t).digest("hex");
export const service = () =>
  createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
export async function result(q) {
  let { data, error } = await q;
  if (error) {
    if (error.code === "23505")
      check(false, "Bu kod veya kullanıcı adı zaten kayıtlı.");
    if (error.message === "conflict")
      check(false, "Kayıt değişti. Yenileyip tekrar deneyin.");
    throw error;
  }
  return data;
}
export const local = () =>
  env.BAKIM_DEMO === "1" && env.NODE_ENV !== "production";
export const file =
  env.BAKIM_TEST === "1" ? ".bakim/test.json" : ".bakim/demo.json";
export const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
export const write = (db) => fs.writeFileSync(file, JSON.stringify(db));
export async function load(org, { scheduling = false, screen = null } = {}) {
  if (local()) return read().find((t) => t.company.id === org);
  const db = service(),
    company = await result(
      db.from("organizations").select().eq("id", org).single(),
    ),
    people = await result(db.from("staff").select().eq("org", org));
  let rows = [];
  const detailId =
    typeof screen?.id === "string" &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(screen.id)
      ? screen.id
      : null;
  for (let i = 0; ; i += 1000) {
    let query = db.from("records").select().eq("org", org);
    if (scheduling)
      query = query.not(
        "kind",
        "in",
        "(event,movement,lookup,target,action,material)",
      );
    // Listeye tüm kurumun işlem geçmişini taşımayın. Ayrıntının kendi
    // olayları ve personel hareketleri için yetkiyi view() ayrıca denetler.
    if (screen) {
      query = detailId
        ? query.or(`kind.neq.event,parent.eq.${detailId}`)
        : query.not("kind", "in", "(event,movement,job)");
    }
    let batch = await result(
      query
        .order("created", { ascending: false })
        .order("id")
        .range(i, i + 999),
    );
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  if (screen?.tab === 7 && !screen.id) {
    rows.push(
      ...(await result(
        db
          .from("records")
          .select()
          .eq("org", org)
          .eq("kind", "event")
          .order("created", { ascending: false })
          .order("id")
          .limit(50),
      )),
    );
  }
  return { company, people, rows };
}
export async function commit(t, changes, person = null, account = null) {
  let { id, revision } = t.company;
  if (local()) {
    const all = read(),
      a = all.find((s) => s.company.id === id);
    check(a.company.revision === revision, "Kayıt değişti, tekrar deneyin.");
    if (person) {
      check(
        !a.people.some((s) => s.id !== person.id && s.alias === person.alias),
        "Kullanıcı adı kullanılıyor.",
      );
      a.people = [person, ...a.people.filter((p) => p.id !== person.id)];
      check(a.people.some(admin), "Son yönetici devre dışı bırakılamaz.");
    }
    for (let r of changes) {
      check(
        !r.code ||
          !a.rows.some(
            (o) => o.id !== r.id && o.kind === r.kind && o.code === r.code,
          ),
        "Kod zaten kayıtlı.",
      );
      a.rows = [{ ...r, org: id }, ...a.rows.filter((o) => o.id !== r.id)];
    }
    a.company.revision++;
    write(all);
    return;
  }
  await result(
    service().rpc("b360_commit", {
      company: id,
      expected: revision,
      changes,
      person,
      account,
    }),
  );
}
export async function provision(t, x, actor, password) {
  const db = local() ? null : service(),
    old = t.people.find((a) => a.id === x.id),
    username = x.username?.trim() || old?.username || "",
    key = alias(username),
    role = x.role || old?.role;
  check(
    /^[a-z0-9._-]{2,50}$/.test(key) &&
      roles.includes(role) &&
      !t.people.some((p) => p.alias === key && p.id !== old?.id),
    "Kullanıcı adı geçersiz veya kullanımda.",
  );
  const person = {
    ...old,
    id: old?.id || uid(),
    org: t.company.id,
    name: x.name || old?.name,
    username,
    alias: key,
    role,
    active: x.active ?? old?.active ?? true,
    grants: x.grants || defaults[roles.indexOf(role)],
  };
  check(
    typeof person.active === "boolean" &&
      Array.isArray(person.grants) &&
      person.grants.every((v) => defaults[0].includes(v)),
  );
  check(person.name?.trim(), "Ad soyad girin.");
  let account = null,
    token,
    created;
  if (!old || x.reset) {
    token = randomBytes(32).toString("hex");
    if (db) {
      let email = old
        ? (
            await result(
              db
                .from("accounts")
                .select()
                .eq("org", person.org)
                .eq("id", person.id)
                .single(),
            )
          ).email
        : uid() + "@" + (env.LOGIN_DOMAIN || "login.bakim360.com");
      if (!old) {
        let { user } = await result(
          db.auth.admin.createUser({
            email,
            password: password || randomBytes(32).toString("hex"),
            email_confirm: true,
          }),
        );
        created = person.uid = user.id;
      }
      account = {
        id: person.id,
        email,
        token_hash: password ? null : hash(token),
        expires: new Date(Date.now() + 1800000).toISOString(),
      };
    } else person.uid ??= uid();
  }
  try {
    await commit(
      t,
      [
        record(
          "event",
          {
            op: old
              ? x.reset
                ? "Şifre bağlantısı"
                : "Personel güncellendi"
              : "Personel eklendi",
            name: person.name,
            role,
            active: person.active,
            grants: person.grants,
          },
          { owner: person.id, reporter: actor?.id },
        ),
      ],
      person,
      account,
    );
  } catch (e) {
    if (created) {
      const { data, error } = await db
        .from("staff")
        .select("id")
        .eq("uid", created)
        .maybeSingle();
      if (!error && !data) await db.auth.admin.deleteUser(created);
    }
    throw e;
  }
  return account && !password ? token : null;
}
