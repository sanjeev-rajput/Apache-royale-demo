import express from "express";
import {
  clearSessionCookie,
  createApplicationSession,
  getAuthenticatedUser,
  setSessionCookie,
  verifyGoogleAuthorizationCode
} from "../services/auth/googleAuthService.js";

const router = express.Router();

router.post("/google", async (req, res) => {
  try {
    const user = await verifyGoogleAuthorizationCode(req.body?.code);
    const sessionToken = createApplicationSession(user);
    setSessionCookie(res, sessionToken);

    return res.status(200).json({
      success: true,
      authenticated: true,
      user: {
        email: user.email,
        name: user.name,
        picture: user.picture
      }
    });
  } catch (error) {
    const status = Number(error.statusCode) || 401;
    console.error("[Auth] Google sign-in failed:", error.message);
    return res.status(status).json({
      success: false,
      authenticated: false,
      error: status === 400 ? error.message : "Google sign-in could not be verified. Please try again."
    });
  }
});

router.get("/session", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(200).json({ success: true, authenticated: false });
    }
    return res.status(200).json({
      success: true,
      authenticated: true,
      user: { email: user.email, name: user.name, picture: user.picture }
    });
  } catch (error) {
    console.error("[Auth] Session validation is unavailable:", error.message);
    return res.status(503).json({ success: false, authenticated: false, error: "Authentication is not configured." });
  }
});

router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  return res.status(200).json({ success: true, authenticated: false });
});

export default router;
