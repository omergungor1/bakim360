import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
test("Şirket ayrımı, kısıtlar ve eşzamanlı kayıt", async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[])",
  );
  await db.exec(
    fs.readFileSync("supabase/migrations/202612200001_bakim.sql", "utf8"),
  );
  let {
    rows: [a, b],
  } = await db.query(
    "insert into organizations(slug,name) values('aa','A'),('bb','B') returning id",
  );
  let id = crypto.randomUUID();
  const write = (org, rev, changes) =>
    db.query("select b360_commit($1,$2,$3)", [
      org.id,
      rev,
      JSON.stringify(changes),
    ]);
  await write(a, 0, [{ id, kind: "asset", data: {} }]);
  await assert.rejects(write(a, 0, []), /conflict/);
  await assert.rejects(
    write(b, 0, [
      { id: crypto.randomUUID(), kind: "order", asset: id, data: {} },
    ]),
    /foreign key/,
  );
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from records"), /permission denied/);
  assert.equal((await db.query("select * from organizations")).rows.length, 0);
  await db.close();
});
