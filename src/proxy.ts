import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { evaluateLearnerProxy, LEARNER_COOKIE_NAME } from "@/lib/auth/crypto";
import { getSessionSecret } from "@/lib/auth/learner-auth";

export function proxy(request: NextRequest) {
  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return NextResponse.next();
  }

  const cookieValue = request.cookies.get(LEARNER_COOKIE_NAME)?.value;
  const decision = evaluateLearnerProxy(
    request.nextUrl.pathname,
    request.nextUrl.search,
    cookieValue,
    secret,
  );

  if (decision.action === "redirect") {
    return NextResponse.redirect(new URL(decision.destination, request.url));
  }

  const response = NextResponse.next();
  if (decision.clearCookie) {
    response.cookies.delete(LEARNER_COOKIE_NAME);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
