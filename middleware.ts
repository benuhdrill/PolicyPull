import { withMiddlewareAuthRequired } from "@auth0/nextjs-auth0/edge";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Protect all routes under /dashboard and /api (except auth endpoints)
export default withMiddlewareAuthRequired(async function middleware(req: NextRequest) {
  const response = NextResponse.next();

  // Enforce HTTPS in production
  if (
    process.env.NODE_ENV === "production" &&
    req.headers.get("x-forwarded-proto") !== "https"
  ) {
    return NextResponse.redirect(`https://${req.headers.get("host")}${req.nextUrl.pathname}`);
  }

  // Session inactivity timeout header (30 minutes)
  response.headers.set("X-Session-Timeout", "1800");

  return response;
});

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/api/cases/:path*",
    "/api/clients/:path*",
    "/api/documents/:path*",
    "/api/forms/:path*",
    "/api/carriers/:path*",
    "/api/audit/:path*",
    "/api/users/:path*",
    "/api/notifications/:path*",
  ],
};
