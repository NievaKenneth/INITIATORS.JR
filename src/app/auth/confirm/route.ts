import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type ConfirmationType = "email" | "recovery" | "invite";
type ConfirmationPath = "/login" | "/reset-password" | "/set-password";

function isConfirmationType(
  value: FormDataEntryValue | string | null,
): value is ConfirmationType {
  return value === "email" || value === "recovery" || value === "invite";
}

function isConfirmationPath(
  value: FormDataEntryValue | string | null,
): value is ConfirmationPath {
  return (
    value === "/login" ||
    value === "/reset-password" ||
    value === "/set-password"
  );
}

function redirectTo(requestUrl: URL, path: string, status: 303 | 307 = 307) {
  const response = NextResponse.redirect(new URL(path, requestUrl), status);
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return response;
}

function failurePath(type: ConfirmationType) {
  return type === "recovery"
    ? "/reset-password?error=invalid"
    : "/login?error=invalid_link";
}

function invalidTypePath(next: string | null) {
  return next === "/reset-password"
    ? "/reset-password?error=invalid"
    : "/login?error=invalid_link";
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
  tokenHash: string,
  type: ConfirmationType,
  next: ConfirmationPath,
) {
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
          <input type="hidden" name="token_hash" value="${escapeHtml(tokenHash)}">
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
  const requestedType = requestUrl.searchParams.get("type");
  const requestedNext = requestUrl.searchParams.get("next");

  if (!isConfirmationType(requestedType)) {
    return redirectTo(requestUrl, invalidTypePath(requestedNext));
  }

  if (
    !tokenHash ||
    !tokenHash.trim() ||
    !isConfirmationPath(requestedNext)
  ) {
    return redirectTo(requestUrl, failurePath(requestedType));
  }

  return confirmationPage(tokenHash, requestedType, requestedNext);
}

export async function POST(request: Request) {
  const requestUrl = new URL(request.url);
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return redirectTo(requestUrl, "/login?error=invalid_link", 303);
  }

  const tokenHash = formData.get("token_hash");
  const requestedType = formData.get("type");
  const requestedNext = formData.get("next");

  if (!isConfirmationType(requestedType)) {
    const safeNext =
      typeof requestedNext === "string" ? requestedNext : null;
    return redirectTo(requestUrl, invalidTypePath(safeNext), 303);
  }

  if (
    typeof tokenHash !== "string" ||
    !tokenHash.trim() ||
    !isConfirmationPath(requestedNext)
  ) {
    return redirectTo(requestUrl, failurePath(requestedType), 303);
  }

  const type = requestedType;
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });

  if (error) {
    return redirectTo(requestUrl, failurePath(type), 303);
  }

  if (type === "email") {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error(
        "Unable to clear the confirmed signup session.",
        signOutError.code ?? "unknown",
      );
      return redirectTo(requestUrl, failurePath(type), 303);
    }

    return redirectTo(requestUrl, "/login?confirmed=1", 303);
  }

  return redirectTo(
    requestUrl,
    type === "recovery" ? "/reset-password" : "/set-password",
    303,
  );
}
