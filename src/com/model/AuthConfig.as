package com.model {

  /**
   * Application-wide Google authentication state.
   *
   * This class contains runtime identity state only. Server/environment
   * configuration remains in Config. The backend HttpOnly session cookie
   * remains the authority for authentication; this class is a client-side
   * snapshot of the most recently verified session/profile.
   */
  public class AuthConfig {

    private static var _isLoggedIn:Boolean = false;
    private static var _loggedInUser:Object = null;

    // Prevent instantiation of this static-state holder.
    public function AuthConfig() {
      throw new Error("AuthConfig is a static class and cannot be instantiated.");
    }

    public static function get isLoggedIn():Boolean {
      return _isLoggedIn;
    }

    public static function set isLoggedIn(value:Boolean):void {
      _isLoggedIn = value;
      if (!value)
        _loggedInUser = null;
    }

    public static function get loggedInUser():Object {
      return _loggedInUser;
    }

    public static function set loggedInUser(value:Object):void {
      _loggedInUser = value;
      _isLoggedIn = value != null;
    }

    /** Set the user profile and login flag together after backend verification. */
    public static function setAuthenticatedUser(user:Object):void {
      if (user == null) {
        clearAuthenticatedUser();
        return;
      }

      _loggedInUser = user;
      _isLoggedIn = true;
    }

    /** Clear the client-side authentication snapshot on logout/session expiry. */
    public static function clearAuthenticatedUser():void {
      _loggedInUser = null;
      _isLoggedIn = false;
    }

    public static function get userName():String {
      return _loggedInUser != null && _loggedInUser["name"] != null
        ? String(_loggedInUser["name"]) : "";
    }

    public static function get userEmail():String {
      return _loggedInUser != null && _loggedInUser["email"] != null
        ? String(_loggedInUser["email"]) : "";
    }
    
    public static function get userPicture():String {
      return _loggedInUser != null && _loggedInUser["picture"] != null
        ? String(_loggedInUser["picture"]) : "";
    }
  }
}
