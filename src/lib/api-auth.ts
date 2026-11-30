import type { DecodedIdToken } from "firebase-admin/auth";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { ADMIN_EMAIL } from "@/lib/admin";

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

async function googleBlocked(decoded: DecodedIdToken) {
  if (decoded.firebase.sign_in_provider !== "google.com") return false;
  const snapshot = await getAdminDb().doc(`users/${decoded.uid}/profile/current`).get();
  return snapshot.get("googleSignIn") === false;
}

export async function uidFromRequest(request: Request): Promise<string | null> {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (await googleBlocked(decoded)) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function adminFromRequest(
  request: Request,
): Promise<string | null> {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const email = decoded.email?.toLowerCase();
    if (!email || email !== ADMIN_EMAIL) return null;
    if (await googleBlocked(decoded)) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}
