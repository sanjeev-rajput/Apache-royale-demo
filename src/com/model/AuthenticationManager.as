package com.model
{
    import com.event.DsEvent;
    import views.actionitemviews.googleauth.GoogleAuthController;

    /**
     * Central authentication coordinator.
     *
     * Owns the single controller instance and restores the backend session
     * during application startup. The Google login view is only responsible
     * for presenting the UI and forwarding the learner's click.
     */
    public class AuthenticationManager
    {
        public static const STATE_UNKNOWN:String = "unknown";
        public static const STATE_CHECKING:String = "checking";
        public static const STATE_AUTHENTICATED:String = "authenticated";
        public static const STATE_UNAUTHENTICATED:String = "unauthenticated";
        public static const STATE_UNAVAILABLE:String = "unavailable";

        private static var _initialized:Boolean = false;
        private static var _controller:GoogleAuthController;
        private static var _state:String = STATE_UNKNOWN;
        private static var _pendingRequests:Array = [];
        private static var _loginRequested:Boolean = false;
        private static var _googleSdkInitializationRequested:Boolean = false;
        private static var _logoutInProgress:Boolean = false;

        public function AuthenticationManager()
        {
            throw new Error("AuthenticationManager is a static class and cannot be instantiated.");
        }

        /**
         * Called once by ProductIndexing at application startup.
         * The backend session check does not require the Google SDK or login UI.
         */
        public static function initialize():void
        {
            if (_initialized)
                return;

            _initialized = true;
            _state = STATE_CHECKING;

            _controller = new GoogleAuthController();
            _controller.addEventListener(
                GoogleAuthController.AUTH_READY,
                onGoogleAuthReady
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_CODE_RECEIVED,
                onGoogleAuthCodeReceived
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_LOGIN_SUCCESS,
                onGoogleLoginSuccess
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_ERROR,
                onGoogleAuthError
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_SESSION_CHECK_COMPLETE,
                onSessionCheckComplete
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_LOGOUT_SUCCESS,
                onGoogleLogoutSuccess
            );
            _controller.addEventListener(
                GoogleAuthController.AUTH_LOGOUT_ERROR,
                onGoogleLogoutError
            );

            // Restore the existing HttpOnly-cookie session immediately.
            // Do not load Google Identity Services until the login UI is opened.
            _controller.checkSession();
        }

        public static function get state():String
        {
            return _state;
        }

        public static function get isChecking():Boolean
        {
            return _state == STATE_UNKNOWN || _state == STATE_CHECKING;
        }

        /**
         * Called when ProductIndexing changes the visible component.
         * A pending callback is retained only while its requesting component
         * remains the active navigation target.
         */
        public static function notifyNavigation(componentTitle:String):void
        {
            if (componentTitle == "Auth2.0")
                return;

            _loginRequested = false;

            var remaining:Array = [];
            for each (var request:Object in _pendingRequests)
            {
                if (request != null &&
                    request["componentTitle"] == componentTitle)
                    remaining.push(request);
            }
            _pendingRequests = remaining;
        }

        /**
         * Protected components call this from preInit().
         * The callback runs only after a backend-verified authenticated state.
         */
        public static function ensureAuthenticated(
            componentTitle:String,
            onAuthenticated:Function
        ):void
        {
            if (!_initialized)
                initialize();

            if (_state == STATE_AUTHENTICATED && AuthConfig.isLoggedIn)
            {
                if (onAuthenticated != null)
                    onAuthenticated();
                return;
            }

            if (_state == STATE_UNKNOWN || _state == STATE_CHECKING)
            {
                queueRequest(componentTitle, onAuthenticated);
                return;
            }

            requestLogin(componentTitle);
        }

        /**
         * Called by GoogleAuthLogin when its UI is displayed.
         * Loads Google Identity Services once; this is separate from session restore.
         */
        public static function prepareLogin():void
        {
            if (!_initialized)
                initialize();

            if (_controller == null || _googleSdkInitializationRequested)
                return;

            _googleSdkInitializationRequested = true;
            _controller.initialize();
        }

        /**
         * Signs the learner out through the backend.
         * AuthConfig is cleared only after the server confirms cookie removal.
         */
        public static function logout():void
        {
            if (!_initialized)
                initialize();

            if (_controller == null || _logoutInProgress)
                return;

            _logoutInProgress = true;
            _controller.logout();
        }

        private static function onGoogleLogoutSuccess(event:Object):void
        {
            _logoutInProgress = false;
            _loginRequested = false;
            _pendingRequests = [];

            AuthConfig.clearAuthenticatedUser();
            _state = STATE_UNAUTHENTICATED;

            DsEvent.instance.dispatch(DsEvent.AUTH_STATE_CHANGED, {
                status: STATE_UNAUTHENTICATED,
                authenticated: false,
                available: true,
                user: null
            });

            DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                action: "logout_success"
            });
        }

        private static function onGoogleLogoutError(event:Object):void
        {
            _logoutInProgress = false;

            // Keep the existing authenticated state: the backend did not
            // confirm that its session cookie was cleared.
            DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                action: "logout_error",
                message: event != null ? event.message : "Sign-out could not be confirmed."
            });
        }

        /** Must be called directly from the learner's Google login button click. */
        public static function login():void
        {
            if (!_initialized)
                initialize();

            prepareLogin();

            if (_controller != null)
                _controller.login();
        }

        private static function queueRequest(
            componentTitle:String,
            onAuthenticated:Function
        ):void
        {
            var i:int;
            for (i = 0; i < _pendingRequests.length; i++)
            {
                var existing:Object = _pendingRequests[i];
                if (existing != null &&
                    existing["componentTitle"] == componentTitle &&
                    existing["callback"] === onAuthenticated)
                    return;
            }

            _pendingRequests.push({
                componentTitle: componentTitle,
                callback: onAuthenticated
            });
        }

        private static function onGoogleAuthReady(event:Object):void
        {
            DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                action: "ready"
            });
        }

        private static function onGoogleAuthCodeReceived(event:Object):void
        {
            DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                action: "code_received"
            });
        }

        private static function onGoogleAuthError(event:Object):void
        {
            DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                action: "error",
                message: event != null ? event.message : null
            });
        }

        private static function onGoogleLoginSuccess(event:Object):void
        {
            var user:Object = event != null ? event.user : null;
            if (user == null)
            {
                applyUnavailableState();
                return;
            }

            _state = STATE_AUTHENTICATED;
            _loginRequested = false;
            AuthConfig.setAuthenticatedUser(user);

            DsEvent.instance.dispatch(DsEvent.AUTH_STATE_CHANGED, {
                status: STATE_AUTHENTICATED,
                authenticated: true,
                available: true,
                user: user
            });

            // This UI-specific event is consumed only when the login panel is open.
            // On startup restoration, AuthConfig is still updated even if no panel exists.
            if (_pendingRequests.length > 0)
            {
                runPendingRequests();
            }
            else
            {
                DsEvent.instance.dispatch(DsEvent.AUTH_UI_EVENT, {
                    action: "login_success",
                    user: user
                });
            }
        }

        private static function onSessionCheckComplete(event:Object):void
        {
            var authenticated:Boolean = event != null &&
                event.authenticated === true;
            var available:Boolean = event != null &&
                event.available === true;

            // A successful session restoration has already been handled by
            // onGoogleLoginSuccess, which the controller dispatches first.
            if (authenticated && AuthConfig.isLoggedIn)
                return;

            if (available)
            {
                _state = STATE_UNAUTHENTICATED;
                _loginRequested = false;
                AuthConfig.clearAuthenticatedUser();

                DsEvent.instance.dispatch(DsEvent.AUTH_STATE_CHANGED, {
                    status: STATE_UNAUTHENTICATED,
                    authenticated: false,
                    available: true,
                    user: null
                });
            }
            else
            {
                applyUnavailableState();
            }

            if (_pendingRequests.length > 0)
            {
                var request:Object = _pendingRequests[0];
                _pendingRequests = [];
                requestLogin(
                    request != null ? String(request["componentTitle"]) : null
                );
            }
        }

        private static function applyUnavailableState():void
        {
            _state = STATE_UNAVAILABLE;
            AuthConfig.clearAuthenticatedUser();

            DsEvent.instance.dispatch(DsEvent.AUTH_STATE_CHANGED, {
                status: STATE_UNAVAILABLE,
                authenticated: false,
                available: false,
                user: null
            });

            if (_pendingRequests.length > 0)
            {
                var request:Object = _pendingRequests[0];
                _pendingRequests = [];
                requestLogin(
                    request != null ? String(request["componentTitle"]) : null
                );
            }
        }

        private static function runPendingRequests():void
        {
            var requests:Array = _pendingRequests;
            _pendingRequests = [];

            for each (var request:Object in requests)
            {
                if (request != null && request["callback"] is Function)
                {
                    var callback:Function = request["callback"] as Function;
                    callback();
                }
            }
        }

        private static function requestLogin(componentTitle:String):void
        {
            if (_loginRequested)
                return;

            _loginRequested = true;

            DsEvent.instance.dispatch(DsEvent.UI_COMPONENT_EVENT, {
                title: "Auth2.0",
                returningUiTitle: componentTitle,
                reason: _state == STATE_UNAVAILABLE
                    ? "session_unavailable"
                    : "authentication_required"
            });
        }
    }
}
