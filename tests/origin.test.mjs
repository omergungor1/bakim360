import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedOrigin } from "../lib/origin.mjs";

const local = "http://127.0.0.1:3610";
const domain = "bakim360.vercel.app";
const hosted = { VERCEL: "1", VERCEL_ENV: "production", APP_ORIGIN: local };

function request(host, origin) {
  const headers = new Headers();
  if (host) headers.set("host", host);
  if (origin) headers.set("origin", origin);
  return new Request(local + "/api", { method: "POST", headers });
}

test("Vercel'de yerel APP_ORIGIN canlı adresi engellemez", () => {
  assert.ok(isAllowedOrigin(request(domain, "https://" + domain), hosted));
  for (const host of ["bakim360-preview.vercel.app", "bakim.example.org"]) {
    assert.ok(
      isAllowedOrigin(request(host, "https://" + host), {
        ...hosted,
        VERCEL_ENV: "preview",
      }),
    );
  }
});

test("Vercel'de eksik, yabancı ve yanlış protokollü kaynak reddedilir", () => {
  for (const origin of [
    null,
    "null",
    local,
    "http://" + domain,
    "https://" + domain + ".example.org",
    "https://other.vercel.app",
    "https://" + domain + ":8443",
  ]) {
    const req = request(domain, origin);
    req.headers.set("x-forwarded-host", "other.vercel.app");
    assert.equal(isAllowedOrigin(req, hosted), false);
  }
  assert.equal(
    isAllowedOrigin(request(null, "https://" + domain), hosted),
    false,
  );
});

test("Yerel ve ters vekil kurulumları APP_ORIGIN değerini korur", () => {
  const req = request("127.0.0.1:3610", local);
  assert.ok(isAllowedOrigin(req, {}));
  assert.ok(isAllowedOrigin(req, { APP_ORIGIN: local + "/" }));
  assert.ok(isAllowedOrigin(req, { ...hosted, VERCEL_ENV: "development" }));
  assert.equal(
    isAllowedOrigin(req, { APP_ORIGIN: "https://bakim.example.org" }),
    false,
  );
});
