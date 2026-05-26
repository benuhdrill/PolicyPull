import { handleAuth, handleLogin, handleLogout, handleCallback } from "@auth0/nextjs-auth0";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

export const GET = handleAuth({
  login: handleLogin({
    authorizationParams: {
      // Require MFA for all logins
      acr_values: "http://schemas.openid.net/pape/policies/2007/06/multi-factor",
      audience: process.env.AUTH0_AUDIENCE,
    },
    returnTo: "/dashboard",
  }),

  logout: handleLogout({
    returnTo: "/login",
  }),

  callback: handleCallback({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async afterCallback(_req: unknown, session: any) {
      // Upsert user in our database on every login
      const auth0User = session.user as Record<string, string | boolean | undefined>;

      try {
        const sub = String(auth0User.sub ?? "");
        const email = String(auth0User.email ?? "");
        const name = String(auth0User.name ?? "");
        const givenName = auth0User.given_name ? String(auth0User.given_name) : name.split(" ")[0];
        const familyName = auth0User.family_name ? String(auth0User.family_name) : name.split(" ").slice(1).join(" ");
        const picture = auth0User.picture ? String(auth0User.picture) : null;
        const mfaEnrolled = Boolean(auth0User["https://policypull.com/mfa_enrolled"] ?? false);
        const agencyId = String(auth0User["https://policypull.com/agency_id"] ?? "");

        const user = await db.user.upsert({
          where: { auth0Id: sub },
          create: {
            auth0Id: sub,
            email,
            firstName: givenName || "Unknown",
            lastName: familyName || "",
            avatarUrl: picture,
            mfaEnrolled,
            agencyId,
          },
          update: {
            email,
            avatarUrl: picture,
            mfaEnrolled,
            lastLoginAt: new Date(),
          },
        });

        await writeAuditLog({
          userId: user.id,
          agencyId: user.agencyId || undefined,
          action: "LOGIN",
          entityType: "user",
          entityId: user.id,
        });
      } catch (err) {
        console.error("[Auth] User sync failed:", err);
      }

      return session;
    },
  }),
});
