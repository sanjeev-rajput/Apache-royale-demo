package views.actionitemviews.googleauth
{
    import org.apache.royale.events.EventDispatcher;
    import com.model.Config;

    /**
     * Google OAuth authorization-code controller.
     *
     * Google returns a one-time authorization code. This controller sends
     * that code to the Node.js authentication endpoint. The backend performs
     * the Google code exchange, verifies the identity and creates the
     * application session cookie.
     */
    public class GoogleAuthController extends EventDispatcher
    {
        private var clientId:String = "325321481422-922iubijkj20tscc4ghhgqkibglglbvf.apps.googleusercontent.com";

        private var codeClient:Object;
        private var sdkLoading:Boolean = false;
        private var sdkReady:Boolean = false;
        private var authRequest:Object;
        private var sessionRequest:Object;
        private var logoutRequest:Object;

        public static const AUTH_CODE_RECEIVED:String = "googleAuthCodeReceived";
        public static const AUTH_LOGIN_SUCCESS:String = "googleAuthLoginSuccess";
        public static const AUTH_ERROR:String = "googleAuthError";
        public static const AUTH_READY:String = "googleAuthReady";
        public static const AUTH_SESSION_CHECK_COMPLETE:String = "googleAuthSessionCheckComplete";
        public static const AUTH_LOGOUT_SUCCESS:String = "googleAuthLogoutSuccess";
        public static const AUTH_LOGOUT_ERROR:String = "googleAuthLogoutError";

        public function GoogleAuthController()
        {
            super();
        }

        /**
         * Start loading Google Identity Services after the view has attached
         * its event listeners.
         */
        public function initialize():void
        {
            loadGoogleIdentityServices();
        }

        private function loadGoogleIdentityServices():void
        {
            if (sdkReady || sdkLoading)
                return;

            sdkLoading = true;

            try
            {
                var browserWindow:Object = window;
                var browserDocument:Object = document;

                if (browserWindow["google"] != null &&
                    browserWindow["google"].accounts != null &&
                    browserWindow["google"].accounts.oauth2 != null)
                {
                    onGoogleSdkLoaded();
                    return;
                }

                var script:Object = browserDocument.createElement("script");
                script.src = "https://accounts.google.com/gsi/client";
                script.async = true;
                script.defer = true;
                script.onload = onGoogleSdkLoaded;
                script.onerror = onGoogleSdkError;
                browserDocument.head.appendChild(script);
            }
            catch (error:Error)
            {
                sdkLoading = false;
                dispatchAuthError("Unable to load Google sign-in. Please check your internet connection.");
            }
        }

        private function onGoogleSdkLoaded(event:Object = null):void
        {
            sdkLoading = false;

            try
            {
                var browserWindow:Object = window;
                var google:Object = browserWindow["google"];

                if (google == null || google.accounts == null || google.accounts.oauth2 == null)
                    throw new Error("Google Identity Services did not initialise.");

                codeClient = google.accounts.oauth2.initCodeClient({
                    client_id: clientId,
                    scope: "openid email profile",
                    ux_mode: "popup",
                    callback: onGoogleCodeResponse,
                    error_callback: onGooglePopupError
                });

                sdkReady = true;
                dispatchEvent({ type: AUTH_READY });
            }
            catch (error:Error)
            {
                dispatchAuthError("Google sign-in could not be initialised. Please try again later.");
            }
        }

        private function onGoogleSdkError(event:Object = null):void
        {
            sdkLoading = false;
            sdkReady = false;
            dispatchAuthError("Google sign-in could not be loaded. Please check your internet connection.");
        }

        /**
         * Restores an existing application session using the HttpOnly cookie.
         * This request must include credentials so the browser sends the cookie.
         */
        public function checkSession():void
        {
            try
            {
                var browserWindow:Object = window;
                var xhrClass:Class = browserWindow["XMLHttpRequest"] as Class;
                sessionRequest = new xhrClass();
                sessionRequest.open("GET", Config.apiBaseUrl + "auth/session", true);
                sessionRequest.withCredentials = true;
                sessionRequest.timeout = 15000;
                sessionRequest.onreadystatechange = onSessionCheckResponse;
                sessionRequest.onerror = onSessionCheckError;
                sessionRequest.ontimeout = onSessionCheckError;
                sessionRequest.send();
            }
            catch (error:Error)
            {
                sessionRequest = null;
                // A thrown request setup error means the session status is unknown.
                dispatchSessionCheckComplete(false, null, false);
            }
        }

        private function onSessionCheckResponse(event:Object = null):void
        {
            if (sessionRequest == null || sessionRequest.readyState != 4)
                return;

            var status:int = int(sessionRequest.status);
            var response:Object;
            try
            {
                response = JSON.parse(String(sessionRequest.responseText || "{}"));
            }
            catch (parseError:Error)
            {
                sessionRequest = null;
                dispatchSessionCheckComplete(false, null, false);
                return;
            }

            sessionRequest = null;

            // The backend confirms no session with HTTP 200, success=true,
            // authenticated=false. Any other response is not a verified result.
            var available:Boolean = status == 200 &&
                response != null &&
                response["success"] === true &&
                (response["authenticated"] === true ||
                 response["authenticated"] === false);

            var authenticated:Boolean = available &&
                response["authenticated"] === true &&
                response["user"] != null;
            var user:Object = authenticated ? response["user"] : null;

            if (authenticated)
            {
                dispatchEvent({
                    type: AUTH_LOGIN_SUCCESS,
                    user: user
                });
            }
            else if (available && response["authenticated"] === true)
            {
                available = false;
            }

            dispatchSessionCheckComplete(authenticated, user, available);
        }

        private function onSessionCheckError(event:Object = null):void
        {
            sessionRequest = null;
            // Network errors/timeouts leave the session status unknown.
            dispatchSessionCheckComplete(false, null, false);
        }

        private function dispatchSessionCheckComplete(
            authenticated:Boolean, user:Object, available:Boolean):void
        {
            dispatchEvent({
                type: AUTH_SESSION_CHECK_COMPLETE,
                authenticated: authenticated,
                user: user,
                available: available
            });
        }

        /**
         * Ends the backend session by asking the server to clear its HttpOnly cookie.
         * Local authentication state is changed by AuthenticationManager only
         * after this request has been confirmed successful.
         */
        public function logout():void
        {
            if (logoutRequest != null)
                return;

            try
            {
                var browserWindow:Object = window;
                var xhrClass:Class = browserWindow["XMLHttpRequest"] as Class;
                logoutRequest = new xhrClass();

                logoutRequest.open("POST", Config.apiBaseUrl + "auth/logout", true);
                logoutRequest.withCredentials = true;
                logoutRequest.timeout = 15000;
                logoutRequest.setRequestHeader("Content-Type", "application/json");

                logoutRequest.onreadystatechange = onBackendLogoutResponse;
                logoutRequest.onerror = onBackendLogoutError;
                logoutRequest.ontimeout = onBackendLogoutTimeout;

                logoutRequest.send("{}");
            }
            catch (error:Error)
            {
                logoutRequest = null;
                dispatchLogoutError("Unable to contact the authentication service. Your session has not been confirmed as closed.");
            }
        }

        private function onBackendLogoutResponse(event:Object = null):void
        {
            if (logoutRequest == null || logoutRequest.readyState != 4)
                return;

            var status:int = int(logoutRequest.status);
            var response:Object;

            try
            {
                response = JSON.parse(String(logoutRequest.responseText || "{}"));
            }
            catch (parseError:Error)
            {
                logoutRequest = null;
                dispatchLogoutError("The authentication server returned an unreadable logout response.");
                return;
            }

            logoutRequest = null;

            if (status >= 200 && status < 300 &&
                response != null &&
                response["success"] === true &&
                response["authenticated"] === false)
            {
                dispatchEvent({ type: AUTH_LOGOUT_SUCCESS });
                return;
            }

            var message:String = "The server could not confirm that you have been signed out.";
            if (response != null && response["error"] != null)
                message = String(response["error"]);

            dispatchLogoutError(message);
        }

        private function onBackendLogoutError(event:Object = null):void
        {
            logoutRequest = null;
            dispatchLogoutError("Cannot reach the authentication server. Your session has not been confirmed as closed.");
        }

        private function onBackendLogoutTimeout(event:Object = null):void
        {
            logoutRequest = null;
            dispatchLogoutError("The authentication server timed out. Your session has not been confirmed as closed.");
        }

        private function dispatchLogoutError(message:String):void
        {
            dispatchEvent({ type: AUTH_LOGOUT_ERROR, message: message });
        }

        /** Must be called directly from the learner's button click. */
        public function login():void
        {
            if (!sdkReady || codeClient == null)
            {
                loadGoogleIdentityServices();
                dispatchAuthError("Google sign-in is still loading. Please try again in a moment.");
                return;
            }

            try
            {
                codeClient.requestCode();
            }
            catch (error:Error)
            {
                dispatchAuthError("Unable to open the Google sign-in window. Please try again.");
            }
        }

        private function onGoogleCodeResponse(response:Object):void
        {
            if (response == null || response["code"] == null || String(response["code"]).length == 0)
            {
                dispatchAuthError("Google did not return an authorization code.");
                return;
            }

            dispatchEvent({ type: AUTH_CODE_RECEIVED });
            verifyAuthorizationCode(String(response["code"]));
        }

        /**
         * Sends the one-time Google authorization code to our backend.
         * The browser is instructed to accept the backend's HttpOnly session
         * cookie using withCredentials=true.
         */
        public function verifyAuthorizationCode(code:String):void
        {
            if (code == null || code.length == 0)
            {
                dispatchAuthError("Google did not return a valid authorization code.");
                return;
            }

            try
            {
                var browserWindow:Object = window;
                var xhrClass:Class = browserWindow["XMLHttpRequest"] as Class;
                authRequest = new xhrClass();

                authRequest.open("POST", Config.apiBaseUrl + "auth/google", true);
                authRequest.withCredentials = true;
                authRequest.timeout = 30000;
                authRequest.setRequestHeader("Content-Type", "application/json");

                authRequest.onreadystatechange = onBackendAuthResponse;
                authRequest.onerror = onBackendAuthNetworkError;
                authRequest.ontimeout = onBackendAuthTimeout;

                authRequest.send(JSON.stringify({ code: code }));
            }
            catch (error:Error)
            {
                authRequest = null;
                dispatchAuthError("Unable to contact the authentication service. Please check the server connection.");
            }
        }

        private function onBackendAuthResponse(event:Object = null):void
        {
            if (authRequest == null || authRequest.readyState != 4)
                return;

            var status:int = int(authRequest.status);
            var response:Object;

            try
            {
                response = JSON.parse(String(authRequest.responseText || "{}"));
            }
            catch (parseError:Error)
            {
                authRequest = null;
                dispatchAuthError("The authentication server returned an unreadable response.");
                return;
            }

            authRequest = null;

            if (status >= 200 && status < 300 &&
                response != null &&
                response["authenticated"] === true)
            {
                dispatchEvent({
                    type: AUTH_LOGIN_SUCCESS,
                    user: response["user"]
                });
                return;
            }

            var message:String = "Google sign-in could not be verified. Please try again.";
            if (response != null && response["error"] != null)
                message = String(response["error"]);

            dispatchAuthError(message);
        }

        private function onBackendAuthNetworkError(event:Object = null):void
        {
            authRequest = null;
            dispatchAuthError("Cannot reach the authentication server. Check that Node.js is running and the API URL is correct.");
        }

        private function onBackendAuthTimeout(event:Object = null):void
        {
            authRequest = null;
            dispatchAuthError("The authentication server took too long to respond. Please try again.");
        }

        private function onGooglePopupError(error:Object):void
        {
            dispatchAuthError("Google sign-in was cancelled or could not be completed.");
        }

        private function dispatchAuthError(message:String):void
        {
            dispatchEvent({ type: AUTH_ERROR, message: message });
        }
    }
}
