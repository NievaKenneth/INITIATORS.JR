import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "@/lib/supabase/env";
import {
  createRecoverySessionCookieValue,
  recoverySessionCookieName,
} from "@/lib/supabase/recovery";

type ConfirmationType = "email" | "recovery" | "invite";
type ConfirmationPath = "/login" | "/reset-password";
type ConfirmationCredential =
  | { tokenHash: string; code?: never }
  | { code: string; tokenHash?: never };
type ResponseCookieWriter = (response: NextResponse) => void;

function isConfirmationType(value: unknown): value is ConfirmationType {
  return value === "email" || value === "recovery" || value === "invite";
}

function isConfirmationPath(value: unknown): value is ConfirmationPath {
  return (
    value === "/login" ||
    value === "/reset-password"
  );
}

function redirectTo(
  requestUrl: URL,
  path: string,
  status: 303 | 307 = 307,
  cookieWriters: ResponseCookieWriter[] = [],
) {
  const response = new NextResponse(null, {
    status,
    headers: { Location: path },
  });
  cookieWriters.forEach((writeCookie) => writeCookie(response));
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

function failurePath(error: "invalid" | "invalid_request" | "confirmation_failed") {
  return `/reset-password?error=${error}`;
}

function getErrorCodeOrName(error: unknown) {
  if (typeof error !== "object" || error === null) {
    return "unknown";
  }

  if ("code" in error && typeof error.code === "string" && error.code) {
    return error.code;
  }

  if ("name" in error && typeof error.name === "string" && error.name) {
    return error.name;
  }

  return "unknown";
}

function logConfirmationFailure(error: unknown) {
  const codeOrName = getErrorCodeOrName(error);
  const message =
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
      ? error.message
      : undefined;

  console.error("Supabase confirmation failed.", { codeOrName, message });
}

function getConfirmationCredential(
  tokenHash: unknown,
  code: unknown,
): ConfirmationCredential | null {
  const hasTokenHash = typeof tokenHash === "string" && tokenHash.trim();
  const hasCode = typeof code === "string" && code.trim();

  if (hasTokenHash && !hasCode && typeof tokenHash === "string") {
    return { tokenHash };
  }

  if (hasCode && !hasTokenHash && typeof code === "string") {
    return { code };
  }

  return null;
}

function resolveConfirmationType(
  requestedType: unknown,
  credential: ConfirmationCredential,
  next: ConfirmationPath,
): ConfirmationType | null {
  if (isConfirmationType(requestedType)) {
    return requestedType;
  }

  if (
    requestedType === null &&
    "code" in credential
  ) {
    return next === "/reset-password" ? "recovery" : "email";
  }

  return null;
}

async function createConfirmationClient(
  cookieWriters: ResponseCookieWriter[],
) {
  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
          cookieWriters.push((response) => {
            response.cookies.set(name, value, options);
          });
        });
      },
    },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function confirmationPage(
  credential: ConfirmationCredential,
  type: ConfirmationType,
  next: ConfirmationPath,
) {
  const credentialInput =
    typeof credential.tokenHash === "string"
      ? `<input type="hidden" name="token_hash" value="${escapeHtml(credential.tokenHash)}">`
      : `<input type="hidden" name="code" value="${escapeHtml(credential.code)}">`;
  const response = new NextResponse(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <title>Confirm your link | HOPE, INC. ERP</title>
    <style>
      :root {
        color-scheme: light;
        font-family: Inter, "Segoe UI", Arial, sans-serif;
        color: #202b26;
        background: #f7f5ee;
      }
      * { box-sizing: border-box; }
      body { min-height: 100vh; margin: 0; padding: 48px 16px; }
      .container { width: 100%; max-width: 480px; margin: 0 auto; }
      .brand { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 24px; }
      .mark { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 12px; background: #c5a45b; color: #142d27; font-size: 15px; font-weight: 700; }
      .brand-name { font-size: 14px; font-weight: 600; letter-spacing: .12em; }
      .brand-caption { margin-top: 2px; color: rgb(32 43 38 / 70%); font-size: 12px; }
      .card { padding: 32px; border: 1px solid #e3e8e1; border-radius: 10px; background: #fff; box-shadow: 0 2px 10px rgb(20 45 39 / 5%); }
      .eyebrow { margin: 0 0 8px; color: #2f6b55; font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
      h1 { margin: 0; color: #173f35; font-size: 24px; line-height: 1.25; }
      .message { margin: 12px 0 24px; color: rgb(32 43 38 / 80%); font-size: 14px; line-height: 1.55; }
      button { min-height: 40px; padding: 0 16px; border: 0; border-radius: 6px; background: #173f35; color: #fff; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
      button:hover { background: #2f6b55; }
      button:focus-visible { outline: 2px solid #2f6b55; outline-offset: 2px; }
      @media (max-width: 520px) { body { padding-top: 32px; } .card { padding: 24px; } }
    </style>
  </head>
  <body>
    <main class="container">
      <header class="brand" aria-label="HOPE Inc. ERP">
        <span class="mark" aria-hidden="true">H</span>
        <span>
          <span class="brand-name">HOPE, INC. ERP</span>
          <span class="brand-caption" style="display:block">Enterprise Resource Planning</span>
        </span>
      </header>
      <section class="card" aria-labelledby="confirm-title">
        <p class="eyebrow">Account access</p>
        <h1 id="confirm-title">Confirm your link</h1>
        <p class="message">Continue to confirm your link.</p>
        <form action="/auth/confirm" method="post">
          ${credentialInput}
          <input type="hidden" name="type" value="${type}">
          <input type="hidden" name="next" value="${next}">
          <button type="submit">Continue</button>
        </form>
      </section>
    </main>
  </body>
</html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0, must-revalidate",
      },
    },
  );

  return response;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const code = requestUrl.searchParams.get("code");
  const requestedType = requestUrl.searchParams.get("type");
  const requestedNext = requestUrl.searchParams.get("next");

  const credential = getConfirmationCredential(tokenHash, code);
  if (!credential || !isConfirmationPath(requestedNext)) {
    logConfirmationFailure({ code: "invalid_request" });
    return redirectTo(requestUrl, failurePath("invalid_request"));
  }

  const type = resolveConfirmationType(
    requestedType,
    credential,
    requestedNext,
  );
  if (!type) {
    logConfirmationFailure({ code: "invalid_request" });
    return redirectTo(requestUrl, failurePath("invalid_request"));
  }

  return confirmationPage(credential, type, requestedNext);
}

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    logConfirmationFailure({ code: "invalid_request" });
    return redirectTo(requestUrl, failurePath("invalid_request"), 303);
  }

  const tokenHash = formData.get("token_hash");
  const code = formData.get("code");
  const requestedType = formData.get("type");
  const requestedNext = formData.get("next");

  const credential = getConfirmationCredential(tokenHash, code);
  if (!credential || !isConfirmationPath(requestedNext)) {
    logConfirmationFailure({ code: "invalid_request" });
    return redirectTo(requestUrl, failurePath("invalid_request"), 303);
  }

  const type = resolveConfirmationType(
    requestedType,
    credential,
    requestedNext,
  );
  if (!type) {
    logConfirmationFailure({ code: "invalid_request" });
    return redirectTo(requestUrl, failurePath("invalid_request"), 303);
  }

  const cookieWriters: ResponseCookieWriter[] = [];

  try {
    const supabase = await createConfirmationClient(cookieWriters);
    const { data, error } =
      typeof credential.code === "string"
        ? await supabase.auth.exchangeCodeForSession(credential.code)
        : await supabase.auth.verifyOtp({
            type,
            token_hash: credential.tokenHash,
          });

    if (error) {
      logConfirmationFailure(error);
      return redirectTo(
        requestUrl,
        failurePath("invalid"),
        303,
        cookieWriters,
      );
    }

    if (type === "recovery") {
      if (!data.session) {
        logConfirmationFailure({
          code: "missing_recovery_session",
          message: "Supabase returned no session for the recovery link.",
        });
        return redirectTo(
          requestUrl,
          failurePath("confirmation_failed"),
          303,
          cookieWriters,
        );
      }

      const { data: claimsData, error: claimsError } =
        await supabase.auth.getClaims();
      const sessionId = claimsData?.claims?.session_id;
      if (claimsError || typeof sessionId !== "string") {
        logConfirmationFailure(
          claimsError ?? {
            code: "missing_session_id",
            message: "Supabase returned no session ID for the recovery link.",
          },
        );
        return redirectTo(
          requestUrl,
          failurePath("confirmation_failed"),
          303,
          cookieWriters,
        );
      }

      const proof = createRecoverySessionCookieValue(sessionId);
      cookieWriters.push((response) =>
        response.cookies.set(recoverySessionCookieName, proof, {
          httpOnly: true,
          sameSite: "lax",
          secure: requestUrl.protocol === "https:",
          path: "/",
          maxAge: 60 * 60,
        }),
      );
    }

    if (type === "email") {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        logConfirmationFailure(signOutError);
        return redirectTo(
          requestUrl,
          failurePath("confirmation_failed"),
          303,
          cookieWriters,
        );
      }

      return redirectTo(
        requestUrl,
        "/login?confirmed=1",
        303,
        cookieWriters,
      );
    }

    return redirectTo(
      requestUrl,
      type === "recovery" ? "/reset-password" : "/set-password",
      303,
      cookieWriters,
    );
  } catch (error) {
    logConfirmationFailure(error);
    return redirectTo(
      requestUrl,
      failurePath("confirmation_failed"),
      303,
      cookieWriters,
    );
  }
}
