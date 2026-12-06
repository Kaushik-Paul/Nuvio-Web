// Password wall for the whole site (Cloudflare Pages Function middleware).
//
// Every request passes through here. Without the right cookie, the visitor gets a small
// password page. A correct password sets a long-lived HttpOnly cookie, so each device asks
// only once. The cookie holds an HMAC of the password, not the password itself, so changing
// SITE_PASSWORD signs out every device.
//
// SITE_PASSWORD is a Pages secret, set by the deploy workflow from the GitHub secret of the
// same name. If it is missing, the site refuses to serve rather than opening up.

const COOKIE_NAME = "nuvio_gate";
const LOGIN_PATH = "/__gate";
// Browsers cap cookie lifetime at 400 days.
const COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const FAILED_LOGIN_DELAY_MS = 1000;
// Site icons (from static/) are public, so the password page and the browser tab show them
// before sign-in. They hold nothing private.
const PUBLIC_PATHS = new Set([
  "/favicon.ico",
  "/favicon-32.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png"
]);

const encoder = new TextEncoder();

async function gateToken(password) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode("nuvio-gate-v1"));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
}

function sameText(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

function gatePage(message, status) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Nuvio</title>
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #0d0d0f; color: #f2f2f2; font: 16px/1.5 system-ui, sans-serif; }
  form { width: min(320px, calc(100vw - 32px)); display: grid; gap: 12px; }
  h1 { margin: 0 0 4px; font-size: 22px; font-weight: 600; }
  input, button { font: inherit; padding: 12px 14px; border-radius: 10px; border: 1px solid #333; }
  input { background: #18181b; color: inherit; }
  button { background: #f2f2f2; color: #0d0d0f; border: 0; font-weight: 600; cursor: pointer; }
  p { margin: 0; color: #ff8a80; font-size: 14px; min-height: 21px; }
</style>
</head>
<body>
<form method="post" action="${LOGIN_PATH}">
  <h1>Nuvio</h1>
  <input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required>
  <button type="submit">Enter</button>
  <p>${message}</p>
</form>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex"
    }
  });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const password = env.SITE_PASSWORD;
  if (!password) {
    return new Response("Site password is not configured.", {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }

  const url = new URL(request.url);
  if (PUBLIC_PATHS.has(url.pathname)) return next();

  const token = await gateToken(password);

  if (url.pathname === LOGIN_PATH) {
    if (request.method !== "POST") return Response.redirect(new URL("/", url).toString(), 303);
    let given = "";
    try {
      given = String((await request.formData()).get("password") || "");
    } catch {
      given = "";
    }
    if (given && sameText(await gateToken(given), token)) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: "/",
          "Cache-Control": "no-store",
          "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Secure; HttpOnly; SameSite=Lax`
        }
      });
    }
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return gatePage("Wrong password.", 401);
  }

  if (sameText(readCookie(request, COOKIE_NAME), token)) {
    const response = await next();
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex");
    // Responses depend on the cookie, so shared caches must not reuse them.
    headers.set("Cache-Control", "private, no-cache");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }

  return gatePage("", 401);
}
