const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

function mtdApiHost() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;
  try {
    return new URL(apiUrl).hostname;
  } catch {
    return null;
  }
}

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

const MAX_BYTES = 2 * 1024 * 1024;

export async function GET(request) {
  const src = new URL(request.url).searchParams.get("src") ?? "";
  if (!isAllowedLogoUrl(src)) {
    return new Response("Logótipo não encontrado", { status: 404 });
  }

  let upstream;
  try {
    upstream = await fetch(src, { redirect: "error", signal: AbortSignal.timeout(8_000) });
  } catch {
    return new Response("Logótipo indisponível", { status: 502 });
  }

  const contentType = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !contentType.startsWith("image/")) {
    return new Response("Logótipo indisponível", { status: 502 });
  }

  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_BYTES) {
    return new Response("Logótipo demasiado grande", { status: 502 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
