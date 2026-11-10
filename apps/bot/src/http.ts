// Helper HTTP kecil untuk Worker. Respons error cuma berisi kode singkat (tanpa detail/isi request).

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

/**
 * Cek header `Authorization: Bearer <DEVICE_TOKEN>`. Dibandingkan lewat hash SHA-256 + XOR
 * supaya waktunya konstan (tidak bocorkan berapa karakter yang cocok). Token kosong selalu ditolak.
 */
export async function isAuthorized(request: Request, deviceToken: string | undefined): Promise<boolean> {
  const header = request.headers.get("authorization") ?? "";
  if (!deviceToken || !header.startsWith("Bearer ")) return false;
  const [a, b] = await Promise.all([sha256(header.slice(7).trim()), sha256(deviceToken)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** Baca body JSON dengan batas ukuran. `undefined` kalau rusak/kebesaran. */
export async function readJson(request: Request, maxBytes = 512 * 1024): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return undefined;
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > maxBytes) return undefined;
  const text = new TextDecoder().decode(bytes);
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
