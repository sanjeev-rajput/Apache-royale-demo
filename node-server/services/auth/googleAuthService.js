import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";

const SESSION_COOKIE_NAME = "learning_auth";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function requiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function getGoogleClient() {
  const clientId = requiredEnv("GOOGLE_CLIENT_ID");
  const clientSecret = requiredEnv("GOOGLE_CLIENT_SECRET");
  // In Google Identity Services popup mode, redirect_uri defaults to the
  // exact origin of the page that initialized initCodeClient(). The backend
  // must use that same origin when exchanging the authorization code.
  const redirectUri = requiredEnv("GOOGLE_OAUTH_REDIRECT_URI");
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

function getSessionSecret() {
  const secret = requiredEnv("AUTH_SESSION_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

function sign(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function verifyGoogleAuthorizationCode(code) {
  if (typeof code !== "string" || !code.trim() || code.length > 4096) {
    const error = new Error("A valid Google authorization code is required.");
    error.statusCode = 400;
    throw error;
  }

  const client = getGoogleClient();
  const { tokens } = await client.getToken(code.trim());
  if (!tokens?.id_token) {
    const error = new Error("Google did not return a verifiable identity token.");
    error.statusCode = 401;
    throw error;
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: requiredEnv("GOOGLE_CLIENT_ID")
  });
  const payload = ticket.getPayload();

  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    const error = new Error("Google account identity could not be verified.");
    error.statusCode = 401;
    throw error;
  }

  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || ""),
    picture: String(payload.picture || "")
  };
}

export function createApplicationSession(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: "learning-platform",
    sub: user.sub,
    email: user.email,
    name: user.name,
    picture: user.picture,
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, getSessionSecret())}`;
}

export function verifyApplicationSession(token) {
  if (typeof token !== "string" || token.length > 8192) return null;
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const encoded = token.slice(0, separator);
  const suppliedSignature = token.slice(separator + 1);
  const expectedSignature = sign(encoded, getSessionSecret());
  if (!safeEqual(suppliedSignature, expectedSignature)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== "learning-platform" || !payload.sub || !payload.email ||
        !Number.isFinite(payload.exp) || payload.exp <= now) return null;
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name || "",
      picture: payload.picture || ""
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(res, token) {
  // SameSite=None is required because the live Royale app and API are on
  // different sites. Secure is required by browsers for SameSite=None.
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/api/auth",
    maxAge: SESSION_TTL_SECONDS * 1000
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/api/auth"
  });
}

export function getAuthenticatedUser(req) {
  const cookieHeader = String(req.headers.cookie || "");
  const cookie = cookieHeader.split(";").map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!cookie) return null;
  const token = decodeURIComponent(cookie.slice(SESSION_COOKIE_NAME.length + 1));
  return verifyApplicationSession(token);
}
