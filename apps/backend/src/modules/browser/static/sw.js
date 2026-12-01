importScripts("/scram/scramjet.all.js");

const JAR_PUSH_DELAY_MS = 500;
const JAR_WAIT_MS = 1500;

let scramjet = null;
let jarLoaded = false;
let jarWaiters = [];
let pushTimer = null;

function isHost(client) {
  try {
    return new URL(client.url).pathname === "/host.html";
  } catch {
    return false;
  }
}

async function hosts() {
  const all = await self.clients.matchAll({ type: "window" });
  return all.filter(isHost);
}

function markJarLoaded() {
  jarLoaded = true;
  for (const wake of jarWaiters) wake();
  jarWaiters = [];
}

function jarReady() {
  if (jarLoaded) return Promise.resolve();
  return new Promise((resolve) => {
    jarWaiters.push(resolve);
    setTimeout(resolve, JAR_WAIT_MS);
    hosts().then((list) => {
      for (const client of list) client.postMessage({ imb: "jar-request" });
    });
  });
}

function pushJarSoon() {
  if (pushTimer) return;
  pushTimer = setTimeout(async () => {
    pushTimer = null;
    const jar = scramjet.cookieStore.dump();
    for (const client of await hosts()) client.postMessage({ imb: "jar", jar });
  }, JAR_PUSH_DELAY_MS);
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.imb === "jar-load") {
    event.stopImmediatePropagation();
    if (!event.source || !isHost(event.source)) return;
    if (typeof data.jar !== "string") return;
    try {
      scramjet.cookieStore.load(data.jar);
    } catch {
      scramjet.cookieStore.load("{}");
    }
    markJarLoaded();
    return;
  }

  if (data.scramjet$type === "cookie" && !("scramjet$token" in data)) {
    event.stopImmediatePropagation();
    if (typeof data.cookie === "string" && typeof data.url === "string") {
      scramjet.cookieStore.setCookies([data.cookie], new URL(data.url));
    }
  }
});

const { ScramjetServiceWorker } = $scramjetLoadWorker();
scramjet = new ScramjetServiceWorker();

const setCookies = scramjet.cookieStore.setCookies.bind(scramjet.cookieStore);
scramjet.cookieStore.setCookies = (...args) => {
  const result = setCookies(...args);
  pushJarSoon();
  return result;
};

const ISOLATED_DESTINATIONS = new Set(["document", "iframe", "frame", "worker", "sharedworker"]);

function isolated(request, response) {
  if (!ISOLATED_DESTINATIONS.has(request.destination) && request.mode !== "navigate") {
    return response;
  }
  try {
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return response;
  }
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  event.respondWith(
    (async () => {
      await scramjet.loadConfig();
      if (scramjet.route(event)) {
        await jarReady();
        return isolated(event.request, await scramjet.fetch(event));
      }
      return fetch(event.request);
    })(),
  );
});
