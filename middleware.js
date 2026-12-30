// Self-contained on purpose (no imports): Vercel Routing Middleware for this static site.

/**
 * The gclid page, a port of ante27 src/app/page.tsx and src/components/GclidModal.tsx.
 *
 * Any page visited with a ?gclid longer than 15 characters shows the gclid page in place, so the address bar keeps
 * the visitor's own URL (e.g. /?gclid=EAIaIQobChMI...). Only when MTD (NEXT_PUBLIC_API_URL, ACCOUNT_ID) returns at
 * least one brand; otherwise, or on any failure, the visitor gets the normal page.
 *
 * MTD admin for this site: https://mtd.antetechnologies.com/accounts/1404?tab=landing-pages
 */

/** As in ante27: the gclid must be longer than this. */
const MIN_GCLID_LENGTH = 15;

/** The same headers vercel.json sets on the site's pages, plus no caching: the brands come live from MTD. */
const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-cache, no-store, max-age=0, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Lets the request go on to the static page (what next() from @vercel/functions does). */
const next = () => new Response(null, { headers: { "x-middleware-next": "1" } });

// ---- MTD logos (same rules as api/mtd-logo.mjs) ----

/** MTD stores brand logos on Vercel Blob storage, or serves them from its own API (NEXT_PUBLIC_API_URL). */
const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";
const PLACEHOLDER = "/gclid-assets/placeholder.svg";

function mtdApiHost() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;
  try {
    return new URL(apiUrl).hostname;
  } catch {
    return null;
  }
}

/** Absolute URL of a logo as MTD gives it: a full URL, or a file name under the API's /files/brands/. */
function mtdLogoSource(logo) {
  if (!logo) return null;
  if (logo.startsWith("https://") || logo.startsWith("http://")) return logo;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!apiUrl) return null;
  return `${apiUrl}/files/brands/${encodeURIComponent(logo)}`;
}

/** Only https logos from MTD's own hosts are fetched by /api/mtd-logo. */
function isAllowedLogoUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  return url.hostname.endsWith(BLOB_HOST_SUFFIX) || url.hostname === mtdApiHost();
}

/** Same-origin address of an MTD logo (so the CSP's img-src 'self' covers it), or the placeholder, as in ante27. */
function mtdLogoUrl(logo) {
  const source = mtdLogoSource(logo);
  if (!source || !isAllowedLogoUrl(source)) return PLACEHOLDER;
  return `/api/mtd-logo?src=${encodeURIComponent(source)}`;
}

// ---- MTD client (port of ante27 src/lib/mtd.ts) ----

const stripTrailingSlash = (value) => value.replace(/\/+$/, "");

async function getJson(url) {
  // Not cached: brands added or removed in MTD must show on the next visit.
  const response = await fetch(url, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`MTD API returned ${response.status} for ${url}`);
  }

  return response.json();
}

/** The account's first landing page's brands, in order. Null when MTD is not configured or fails. */
async function getLandingPagePartners() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const accountId = process.env.ACCOUNT_ID;

  if (!apiUrl || !accountId) {
    return null;
  }

  try {
    const baseUrl = stripTrailingSlash(apiUrl);
    const landingPages = await getJson(
      `${baseUrl}/public/landing-pages/account/${encodeURIComponent(accountId)}`,
    );
    const landingPage = landingPages[0];

    if (!landingPage) {
      return [];
    }

    const pageBrands = await getJson(
      `${baseUrl}/public/page-brands/landing-page/${encodeURIComponent(landingPage.id)}`,
    );

    return pageBrands
      .map(({ brand, ...pageBrand }) => ({
        id: brand.id || pageBrand.id,
        name: brand.name,
        logo: brand.lightLogoUrl || brand.darkLogoUrl || brand.lightLogo || brand.darkLogo || "",
        bonusText: pageBrand.isBonusTextOverridden ? pageBrand.overrideBonusText || "" : brand.bonusText || "",
        partnerUrl: pageBrand.overrideLink || brand.link || "#",
        isMobile: pageBrand.isMobile ?? false,
        order: pageBrand.order,
      }))
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    console.error("Unable to load MTD landing-page brands", error);
    return null;
  }
}

const PARTNER_CHECK_TIMEOUT_MS = 4_000;

/** The brands, or null after a few seconds, so a slow API never holds the visitor's request. */
function loadPartners() {
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), PARTNER_CHECK_TIMEOUT_MS));
  return Promise.race([getLandingPagePartners(), timeout]);
}

// ---- gclid page (port of ante27 GclidModal.tsx: same markup and classes, styled by /gclid-assets/gclid.css) ----

const TITLE = "Melhores Casinos 2026 · Norraph";

const intentBadges = [
  ["✓", "Ofertas verificadas", "border-emerald-400/30 text-emerald-300"],
  ["€", "Bónus exclusivos", "border-fuchsia-400/30 text-fuchsia-300"],
  ["◇", "Acesso rápido", "border-cyan-400/30 text-cyan-300"],
  ["18+", "Jogo responsável", "border-red-400/30 text-red-300"],
];

/** Escapes text and attribute values the way React does. */
const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[c]);

function intentBadgeGroup(duplicate = false) {
  const items = intentBadges
    .map(
      ([icon, badge, tone]) =>
        `<li class="shrink-0 rounded-full border bg-white/3 px-3 py-1.5 ${tone}"><span class="mr-1.5">${esc(icon)}</span>${esc(badge)}</li>`,
    )
    .join("");
  return `<ul class="flex shrink-0 gap-2 pr-2 ${duplicate ? "intent-marquee-copy" : ""}"${duplicate ? ' aria-hidden="true"' : ""}>${items}</ul>`;
}

function starRating(rating) {
  const stars = "★★★★★";
  return (
    `<span class="relative inline-block text-base leading-none tracking-wider" aria-label="${esc(`${rating.toFixed(1)} de 5 estrelas`)}">` +
    `<span class="text-white/20" aria-hidden="true">${stars}</span>` +
    `<span class="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-(--accent)" style="width:${(rating / 5) * 100}%" aria-hidden="true">${stars}</span>` +
    `</span>`
  );
}

function partnerCard(partner, position, gclid) {
  const score = Math.max(0, 9.9 - position * 0.1);
  const stars = Math.max(4, 5 - position * 0.1);
  const imageUrl = mtdLogoUrl(partner.logo);
  // As in ante27: the gclid is appended to the partner URL.
  const href = `${partner.partnerUrl}${encodeURIComponent(gclid)}`;

  const bonus = partner.bonusText
    ? `<span class="block"><span class="block text-[0.65rem] font-black uppercase tracking-[0.2em] text-cyan-300">Oferta em destaque</span><span class="mt-1 block text-base font-black leading-snug text-[#d4af37] sm:text-xl">${esc(partner.bonusText)}</span></span>`
    : "";

  return (
    `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer sponsored" class="group grid grid-cols-[7.5rem_1fr] items-center gap-x-4 gap-y-3 rounded-[1.75rem] border border-[#3b3155] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition hover:-translate-y-0.5 hover:border-cyan-400/50 sm:grid-cols-[13rem_1fr] sm:gap-x-8 sm:p-7">` +
    `<span class="flex min-w-0 flex-col items-start justify-center">` +
    `<span class="flex h-20 w-full items-center justify-start sm:h-24">` +
    `<img alt="${esc(`${partner.name} logo`)}" loading="lazy" width="208" height="96" decoding="async" class="max-h-20 max-w-full w-auto object-contain sm:max-h-24" style="color:transparent" src="${esc(imageUrl)}"/>` +
    `</span>` +
    `<span class="mt-2 flex items-center gap-2">${starRating(stars)}<span class="text-sm font-extrabold text-white">${score.toFixed(1)}<span class="ml-1 font-medium text-white/35"></span></span></span>` +
    `</span>` +
    `<span class="min-w-0">${bonus}<span class="mt-4 block rounded-2xl bg-[linear-gradient(100deg,#26dced_0%,#6f8cff_52%,#b51df0_100%)] px-4 py-3.5 text-center text-xs font-black uppercase tracking-[0.16em] text-white shadow-[0_8px_30px_rgba(89,80,255,0.25)] transition group-hover:brightness-110 sm:text-sm">Jogar em ${esc(partner.name)}</span></span>` +
    `</a>`
  );
}

function gclidModal(partners, gclid) {
  return (
    `<div role="dialog" aria-modal="true" aria-labelledby="gclid-modal-title" class="fixed inset-0 z-100 overflow-y-auto bg-[#070310] text-white">` +
    `<section class="relative isolate overflow-hidden border-b border-white/5">` +
    `<div class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_-20%,rgba(106,25,180,0.35),transparent_58%),linear-gradient(180deg,#10051d_0%,#090311_100%)]"></div>` +
    `<div class="mx-auto w-full max-w-5xl px-4 pb-7 pt-10 text-center sm:pb-9 sm:pt-12">` +
    `<span class="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-300/8 px-4 py-2 text-[0.65rem] font-black uppercase tracking-[0.24em] text-cyan-300"><span class="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#67e8f9]"></span>Ofertas exclusivas</span>` +
    `<h1 id="gclid-modal-title" class="mx-auto max-w-3xl text-2xl font-black uppercase leading-tight text-white sm:text-3xl md:text-4xl">Melhores <span class="text-(--accent)">Casinos</span> 2026</h1>` +
    `<div class="intent-marquee mt-6 text-[0.6rem] font-black uppercase tracking-wider whitespace-nowrap"><div class="intent-marquee-track">${intentBadgeGroup()}${intentBadgeGroup(true)}</div></div>` +
    `</div>` +
    `</section>` +
    `<section class="relative mx-auto max-w-5xl px-4 py-7 sm:py-9">` +
    `<div class="pointer-events-none absolute inset-x-1/4 top-0 h-40 bg-fuchsia-700/8 blur-3xl"></div>` +
    `<div class="relative grid gap-5">${partners.map((partner, position) => partnerCard(partner, position, gclid)).join("")}</div>` +
    `</section>` +
    `</div>`
  );
}

/** The whole document, as ante27's root layout serves it: lang pt-PT, Inter on <html>, not indexed. */
function gclidDocument(partners, gclid) {
  return (
    `<!DOCTYPE html><html lang="pt-PT" class="LINzvG_variable h-full antialiased"><head><meta charset="utf-8"/>` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"/>` +
    `<link rel="preload" href="/gclid-assets/5f7025a340c0f0da-s.p.27fa3ydrbgk29.woff2" as="font" crossorigin="" type="font/woff2"/>` +
    `<link rel="stylesheet" href="/gclid-assets/gclid.css"/>` +
    `<title>${esc(TITLE)}</title>` +
    `<meta name="robots" content="noindex, nofollow"/>` +
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>` +
    `</head><body class="flex min-h-full flex-col">${gclidModal(partners, gclid)}</body></html>`
  );
}

export default async function middleware(request) {
  try {
    return await handle(request);
  } catch (error) {
    // Never break the site: on any failure the visitor gets the normal page.
    console.error("gclid middleware failed", error);
    return next();
  }
}

async function handle(request) {
  const gclid = new URL(request.url).searchParams.get("gclid") ?? "";

  if (gclid.length > MIN_GCLID_LENGTH) {
    const partners = await loadPartners();

    if (partners && partners.length > 0) {
      return new Response(gclidDocument(partners, gclid), { headers: HEADERS });
    }
  }

  return next();
}

export const config = {
  matcher: [
    // Every page (not API routes or files with an extension). The gclid length is checked above.
    "/((?!api/|.*\\..*).*)",
  ],
};
