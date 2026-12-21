import { service, result, load, provision } from "../lib/store.mjs";
import { roles, check } from "../lib/domain.mjs";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
const [slug, name, username, fullName] = process.argv.slice(2);
check(
  slug && name && username && fullName,
  "Şirket kodu, şirket adı, kullanıcı adı, ad soyad girin.",
);
const db = service();
let company = await result(
  db.from("organizations").select().eq("slug", slug).maybeSingle(),
);
company ??= await result(
  db.from("organizations").insert({ slug, name }).select().single(),
);
let t = await load(company.id);
check(!t.people.length, "Şirketin zaten yöneticisi var.");
let password = randomBytes(20).toString("base64url");
fs.mkdirSync(".bakim", { recursive: true });
let path = ".bakim/" + slug + "-" + Date.now() + ".txt";
fs.writeFileSync(path, username + " " + password, { mode: 0o600, flag: "wx" });
await provision(
  t,
  { username, name: fullName, role: roles[0] },
  null,
  password,
);
console.log("/giris/" + slug + " • İlk erişim bilgileri " + path);
