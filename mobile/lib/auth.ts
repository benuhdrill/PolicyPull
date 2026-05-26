import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import * as SecureStore from "expo-secure-store";
import { AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_AUDIENCE } from "@/constants/config";

WebBrowser.maybeCompleteAuthSession();

const TOKEN_KEY = "pp_access_token";
const USER_KEY  = "pp_user";

export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

const discovery = AuthSession.fetchDiscoveryAsync(`https://${AUTH0_DOMAIN}`);

export async function login(): Promise<{ token: string; user: AuthUser } | null> {
  const redirectUri = AuthSession.makeRedirectUri({ scheme: "policypull" });

  const request = new AuthSession.AuthRequest({
    clientId: AUTH0_CLIENT_ID,
    scopes: ["openid", "profile", "email", "offline_access"],
    redirectUri,
    extraParams: {
      audience: AUTH0_AUDIENCE,
      prompt: "login",
    },
  });

  const result = await request.promptAsync(await discovery, { useProxy: false });

  if (result.type !== "success") return null;

  const { code } = result.params;

  // Exchange code for tokens
  const tokenRes = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: AUTH0_CLIENT_ID,
      code,
      redirect_uri: redirectUri,
      code_verifier: request.codeVerifier,
    }),
  });

  if (!tokenRes.ok) return null;

  const tokens = await tokenRes.json();
  const accessToken: string = tokens.access_token;

  // Decode user info from ID token (or fetch /userinfo)
  const userRes = await fetch(`https://${AUTH0_DOMAIN}/userinfo`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const user: AuthUser = await userRes.json();

  await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));

  return { token: accessToken, user };
}

export async function logout(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export async function getStoredToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
