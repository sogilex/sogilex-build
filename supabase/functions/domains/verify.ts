// Proof that the person connecting an address controls its DNS: a TXT record only they could have added.
// Without it, anyone could connect an address whose CNAME still points at domains.sogilex.net (left behind after
// someone disconnected or cancelled), because Cloudflare's HTTP check only sees where the address points.
// The code is derived from the account and the address (HMAC), so nothing is stored until the proof is there.

export const TXT_PREFIX = "_sogilex";
export const txtName = (host: string) => `${TXT_PREFIX}.${host}`;

export async function verifyCode(secret: string, userId: string, host: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`own-domain:${userId}:${host}`)));
  return "sogilex-verify=" + [...sig.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// DNS JSON answers give TXT data quoted, sometimes split into chunks: "\"abc\" \"def\"" -> "abcdef".
export function txtValues(answers: unknown): string[] {
  if (!Array.isArray(answers)) return [];
  return answers.filter((a) => a && a.type === 16 && typeof a.data === "string").map((a) => {
    const chunks = [...(a.data as string).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, "$1"));
    return chunks.length ? chunks.join("") : (a.data as string);
  });
}

const RESOLVERS = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"];

// True when either public resolver (over HTTPS, so the answer can't be faked on the way) has the exact record.
export async function hasTxt(name: string, value: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const results = await Promise.all(RESOLVERS.map(async (base) => {
    try {
      const res = await fetcher(`${base}?name=${encodeURIComponent(name)}&type=TXT`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return false;
      const d = await res.json();
      return d.Status === 0 && txtValues(d.Answer).some((v) => v.trim() === value);
    } catch { return false; }
  }));
  return results.some(Boolean);
}
