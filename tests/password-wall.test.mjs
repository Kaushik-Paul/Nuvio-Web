import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/_middleware.js";

const env = { SITE_PASSWORD: "correct horse" };
const next = async () => new Response("APP", { headers: { "Cache-Control": "max-age=0" } });
const call = (request, callEnv = env) => onRequest({ request, env: callEnv, next });

function loginForm(password) {
  const form = new FormData();
  form.set("password", password);
  return new Request("https://site.test/__gate", { method: "POST", body: form });
}

async function cookieFor(password) {
  const response = await call(loginForm(password));
  return response.headers.get("Set-Cookie").split(";")[0];
}

test("shows the password page without a cookie", async () => {
  const response = await call(new Request("https://site.test/"));
  assert.equal(response.status, 401);
  assert.match(await response.text(), /type="password"/);
});

test("refuses to serve when SITE_PASSWORD is missing", async () => {
  const response = await call(new Request("https://site.test/"), {});
  assert.equal(response.status, 503);
});

test("a wrong password sets no cookie", async () => {
  const response = await call(loginForm("nope"));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("Set-Cookie"), null);
});

test("the right password sets a long-lived HttpOnly cookie", async () => {
  const response = await call(loginForm("correct horse"));
  assert.equal(response.status, 303);
  const cookie = response.headers.get("Set-Cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=34560000/);
  assert.doesNotMatch(cookie, /correct horse/);
});

test("the cookie lets requests through, marked private", async () => {
  const cookie = await cookieFor("correct horse");
  const response = await call(
    new Request("https://site.test/app.bundle.js", { headers: { Cookie: `a=b; ${cookie}` } })
  );
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "APP");
  assert.equal(response.headers.get("Cache-Control"), "private, no-cache");
});

test("a tampered cookie is rejected", async () => {
  const cookie = await cookieFor("correct horse");
  const response = await call(new Request("https://site.test/", { headers: { Cookie: cookie + "0" } }));
  assert.equal(response.status, 401);
});

test("changing the password signs every device out", async () => {
  const cookie = await cookieFor("correct horse");
  const response = await call(new Request("https://site.test/", { headers: { Cookie: cookie } }), {
    SITE_PASSWORD: "new password"
  });
  assert.equal(response.status, 401);
});

test("site icons are public, other files are not", async () => {
  for (const path of ["/favicon.ico", "/apple-touch-icon.png", "/icon-192.png"]) {
    const response = await call(new Request(`https://site.test${path}`));
    assert.equal(response.status, 200, path);
  }
  const response = await call(new Request("https://site.test/favicon.ico.bak"));
  assert.equal(response.status, 401);
});

test("the password page links the icons", async () => {
  const html = await (await call(new Request("https://site.test/"))).text();
  assert.match(html, /rel="icon" href="\/favicon.ico"/);
  assert.match(html, /rel="apple-touch-icon"/);
});
