const target = process.argv[2] || process.env.AYATI_PILOT_URL;

if (!target) {
  throw new Error("Provide the pilot URL: npm run pilot:check -- https://your-staging-domain");
}

const origin = new URL(target).origin;

async function read(path, expectedContentType) {
  const response = await fetch(new URL(path, origin), {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}.`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes(expectedContentType)) {
    throw new Error(`${path} returned an unexpected content type.`);
  }

  return response;
}

const health = await (await read("/api/health", "application/json")).json();
if (health.status !== "ready" || health.checks?.database !== "ok") {
  throw new Error("The app is online, but its Supabase connection is not ready.");
}

const manifest = await (await read("/manifest.webmanifest", "application/manifest+json")).json();
if (manifest.display !== "standalone" || !Array.isArray(manifest.icons) || manifest.icons.length < 2) {
  throw new Error("The PWA manifest is incomplete.");
}

const home = await (await read("/", "text/html")).text();
if (!home.includes("Healthcare confidence layer")) {
  throw new Error("The deployed homepage is not the current AYATI pilot build.");
}

const caregiver = await (await read("/caregiver", "text/html")).text();
if (!caregiver.includes("Caregiver access") && !caregiver.includes("My Family")) {
  throw new Error("The caregiver surface did not render.");
}

console.log(`AYATI pilot is ready: ${origin}`);
console.log(`Commit: ${health.commit}`);
console.log("Checks: app, Supabase, PWA manifest, patient home, caregiver access");
