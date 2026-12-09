import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const recoverySessionCookieName = "hope-recovery-session";

function createRecoverySessionProof(sessionId: string) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    throw new Error(
      "Missing required Supabase environment variable: SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createHmac("sha256", serviceRoleKey)
    .update(`password-recovery:${sessionId}`)
    .digest("base64url");
}

export async function getRecoverySessionStatus(
  supabase: SupabaseClient,
  recoveryProof?: string,
) {
  const { data, error } = await supabase.auth.getClaims();
  if (error) {
    return { isRecoverySession: false, error };
  }

  const claims = data?.claims;
  const amr = claims?.amr;
  const isRecoveryAmr =
    Array.isArray(amr) &&
    amr.some(
      (method) =>
        method === "recovery" ||
        (typeof method !== "string" && method.method === "recovery"),
    );
  const isOtpAmr =
    Array.isArray(amr) &&
    amr.some(
      (method) =>
        method === "otp" ||
        (typeof method !== "string" && method.method === "otp"),
    );
  const sessionId = claims?.session_id;
  const expectedProof =
    isOtpAmr && typeof sessionId === "string"
      ? createRecoverySessionProof(sessionId)
      : null;
  const actualProof = recoveryProof ? Buffer.from(recoveryProof) : null;
  const expectedProofBytes = expectedProof
    ? Buffer.from(expectedProof)
    : null;
  const recoveryProofMatches = Boolean(
    actualProof &&
      expectedProofBytes &&
      actualProof.length === expectedProofBytes.length &&
      timingSafeEqual(actualProof, expectedProofBytes),
  );

  return {
    isRecoverySession: isRecoveryAmr || recoveryProofMatches,
    error: null,
  };
}

export function createRecoverySessionCookieValue(sessionId: string) {
  return createRecoverySessionProof(sessionId);
}
