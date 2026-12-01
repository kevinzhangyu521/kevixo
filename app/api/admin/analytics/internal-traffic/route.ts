import { NextResponse } from "next/server";
import { authorizeAdminUser } from "@/lib/admin-users";
import {
  getAnalyticsContextFromCookieHeader,
  getInternalTrafficCookieSettings,
  parseInternalTrafficToggle,
} from "@/lib/analytics-context";

export async function GET(request: Request) {
  const authorization = await authorizeAdminUser(request);

  if (!authorization.ok) {
    return NextResponse.json(
      { ok: false, error: authorization.error },
      { status: authorization.status },
    );
  }

  return NextResponse.json({
    ok: true,
    enabled: getAnalyticsContextFromCookieHeader(request.headers.get("cookie") ?? "")
      .internalTraffic,
  });
}

export async function POST(request: Request) {
  const authorization = await authorizeAdminUser(request);

  if (!authorization.ok) {
    return NextResponse.json(
      { ok: false, error: authorization.error },
      { status: authorization.status },
    );
  }

  const enabled = parseInternalTrafficToggle(await request.json());

  if (enabled === null) {
    return NextResponse.json({ ok: false, error: "Enabled must be a boolean." }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, enabled });
  const cookie = getInternalTrafficCookieSettings(enabled);
  response.cookies.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    maxAge: cookie.maxAge,
    path: cookie.path,
    sameSite: cookie.sameSite,
    secure: cookie.secure,
  });
  return response;
}
