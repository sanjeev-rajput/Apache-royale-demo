package views.actionitemviews.adaptive
{
    import org.apache.royale.events.Event;
    import org.apache.royale.html.HTMLText;
    import com.util.StringUtil;
    import com.model.Config;
    import com.model.ServiceLoader;
    import com.unhurdle.spectrum.BarLoader;
    import com.unhurdle.spectrum.Label;
    import org.apache.royale.html.elements.Div;
    import org.apache.royale.utils.Timer;

    public class AdaptiveSessionController
    {
        protected var _owner:AdaptiveLearningMainController;

        public function AdaptiveSessionController(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function startLearningSession():void
        {
            if (_owner.context.requestInProgress || _owner.context.sessionId != null)
                return;

            var prompt:String = _owner.context.view.promptInput.text == null ? "" : _owner.context.view.promptInput.text.replace(/^\\s+|\\s+$/g, "");
            if (prompt == "")
            {
                _owner.addContentMessage("Please enter what you would like to learn.");
                return;
            }

            var grade:String = _owner.context.view.gradeInput.text == null ? "" : _owner.context.view.gradeInput.text.replace(/^\\s+|\\s+$/g, "");
            var subject:String = _owner.context.view.subjectInput.text == null ? "" : _owner.context.view.subjectInput.text.replace(/^\\s+|\\s+$/g, "");

            _owner.context.requestInProgress = true;
            _owner.context.view.startButton.visible = false;
            _owner.showThinkingIndicator("Starting your learning session...");

            _owner.context.sessionLoader = new ServiceLoader();
            _owner.context.sessionLoader.reqMethod = "POST";
            _owner.context.sessionLoader.contentType = "application/json";
            _owner.context.sessionLoader.reqData = JSON.stringify({
                prompt: prompt,
                grade: grade,
                subject: subject,
                language: "English",
                testSessionId: (_owner.context.view.testSessionIdInput.text == null
                    ? ""
                    : _owner.context.view.testSessionIdInput.text.replace(/^\s+|\s+$/g, ""))
            });
            _owner.context.sessionLoader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions",
                _owner.handleSessionStarted,
                ServiceLoader.DATA_TYPE_JSON,
                _owner.handleSessionStartError,
                false
            );
        }

        public function handleSessionStarted(response:Object):void
        {
            _owner.finishRequest();
            if (response == null || response.success != true || response.session == null)
            {
                _owner.addContentMessage(response != null && response.message != null
                    ? String(response.message)
                    : "The learning session could not be started. Please try again.");
                _owner.context.view.startButton.visible = true;
                _owner.context.pendingQBPracticeAfterSession = false;
                _owner.context.pendingQBPracticeInput = null;
                return;
            }

            _owner.context.sessionId = String(response.session.sessionId);
            _owner.context.heartbeatToken = String(response.heartbeatToken || "");
            startSessionHeartbeat();
            registerPageHideHandler();
            _owner.context.heartbeatToken = String(response.heartbeatToken || "");
            startSessionHeartbeat();
            registerPageHideHandler();
            _owner.context.assessmentHistory = response.session.assessmentHistory as Array || [];
            _owner.context.currentTopicVersion = response.session.topicVersion != null ? int(response.session.topicVersion) : 1;
            _owner.context.currentLearningTopic = String(response.session.topic || "");
            _owner.context.currentLearningGrade = String(response.session.grade || _owner.context.view.gradeInput.text || "");
            _owner.context.currentLearningSubject = String(response.session.subject || _owner.context.view.subjectInput.text || "");
            _owner.context.view.testSessionIdInput.text =  " SID: " + _owner.context.sessionId;
            //_owner.context.view.sessionInfoLabel.visible = true;
            _owner.context.view.testSessionIdInput.disabled = true;
            _owner.context.view.gradeInput.disabled = true;
            _owner.context.view.subjectInput.disabled = true;
            _owner.context.view.promptInput.disabled = true;
            _owner.context.view.startButton.visible = false;
            _owner.context.view.resetButton.visible = true;

            _owner.addContentMessage("Learning topic: **" + StringUtil.escapeHTML(String(response.session.topic)) + "**");
            _owner.renderInitialContent(response.content);
            _owner.requestCurrentExplanation();

            if (_owner.context.pendingQBPracticeAfterSession && _owner.context.pendingQBPracticeInput != null)
            {
                _owner.context.pendingQBPracticeAfterSession = false;
                var nextQBInput:Object = _owner.context.pendingQBPracticeInput;
                _owner.context.pendingQBPracticeInput = null;
                _owner.performAction("start_question_bank", nextQBInput);
            }

            if (response.message != null && String(response.message) != "")
                _owner.addContentMessage(String(response.message));
        }

        public function handleSessionStartError(event:Event):void
        {
            _owner.finishRequest();
            _owner.context.view.startButton.visible = true;
            _owner.context.pendingQBPracticeAfterSession = false;
            _owner.context.pendingQBPracticeInput = null;
            var suppliedSid:String = _owner.context.view.testSessionIdInput.text == null
                ? ""
                : _owner.context.view.testSessionIdInput.text.replace(/^\s+|\s+$/g, "");
            if (suppliedSid != "")
                _owner.addContentMessage("The supplied SID could not be used. It may already be active. Check the Network response for SESSION_ID_ALREADY_ACTIVE.");
            else
                _owner.addContentMessage("I couldn't connect to the learning service. Please try again.");
            trace("AI Adaptive Learning session creation request failed.");
        }

        public function requestCurrentExplanation():void
        {
            if (_owner.context.sessionId == null || _owner.context.sessionId == "") return;

            _owner.ensureExplanationPanel();
            _owner.setExplanationLoading();

            var requestToken:int = ++_owner.context.explanationRequestToken;
            _owner.context.explanationLoader = new ServiceLoader();
            _owner.context.explanationLoader.reqMethod = "POST";
            _owner.context.explanationLoader.contentType = "application/json";
            _owner.context.explanationLoader.reqData = JSON.stringify({ topicVersion: _owner.context.currentTopicVersion });
            _owner.context.explanationLoader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions/" + _owner.context.sessionId + "/explanation",
                function(response:Object):void
                {
                    if (requestToken != _owner.context.explanationRequestToken) return;
                    _owner.context.explanationLoader = null;
                    if (response == null || response.success != true)
                    {
                        _owner.setExplanationUnavailable(response != null && response.message != null
                            ? String(response.message)
                            : "The AI explanation is temporarily unavailable. You can continue with the learning resources.");
                        return;
                    }
                    if (response.stale === true) return;
                    if (int(response.topicVersion) != _owner.context.currentTopicVersion) return;

                    if (response.available === true && response.explanation != null &&
                        String(response.explanation) != "")
                    {
                        _owner.setExplanationReady(String(response.explanation));
                    }
                    else
                    {
                        _owner.setExplanationUnavailable(response.message != null && String(response.message) != ""
                            ? String(response.message)
                            : "The AI explanation is temporarily unavailable. You can continue with the learning resources.");
                    }
                },
                ServiceLoader.DATA_TYPE_JSON,
                function(event:Event):void
                {
                    if (requestToken != _owner.context.explanationRequestToken) return;
                    _owner.context.explanationLoader = null;
                    _owner.setExplanationUnavailable("The AI explanation is temporarily unavailable. You can continue with the learning resources.");
                },
                false
            );
        }

        public function ensureExplanationPanel():void
        {
            if (_owner.context.explanationPanel != null) return;

            _owner.context.explanationPanel = new Div();
            _owner.context.explanationPanel.percentWidth = 100;
            _owner.context.explanationPanel.className = "adaptive-explanation-panel";

            var heading:HTMLText = new HTMLText();
            heading.percentWidth = 100;
            heading.html = "<h3>Learning explanation</h3>";
            _owner.context.explanationPanel.addElement(heading);

            _owner.context.explanationProgress = new BarLoader();
            _owner.context.explanationProgress.label = "Preparing your AI explanation. You can explore the learning resources in the meantime.";
            _owner.context.explanationProgress.showPercentage = "false";
            _owner.context.explanationProgress.small = "true";
            _owner.context.explanationProgress.indeterminate = "true";
            _owner.context.explanationPanel.addElement(_owner.context.explanationProgress);

            _owner.context.explanationToggle = new Label();
            _owner.context.explanationToggle.text = "Your AI explanation is ready. Click to read it.";
            _owner.context.explanationToggle.color = "orange";
            _owner.context.explanationToggle.className = "adaptive-explanation-toggle";
            _owner.context.explanationToggle.visible = false;
            _owner.context.explanationToggle.addEventListener("click", _owner.toggleExplanationExpanded);
            _owner.context.explanationPanel.addElement(_owner.context.explanationToggle);

            _owner.context.explanationContent = new HTMLText();
            _owner.context.explanationContent.percentWidth = 100;
            _owner.context.explanationContent.className = "adaptive-explanation-content";
            _owner.context.explanationContent.visible = false;
            _owner.context.explanationPanel.addElement(_owner.context.explanationContent);

            _owner.context.view.resultsContainer.addElement(_owner.context.explanationPanel);
        }

        public function setExplanationLoading():void
        {
            _owner.ensureExplanationPanel();
            _owner.context.explanationExpanded = false;
            _owner.context.explanationUnavailable = false;
            _owner.context.explanationProgress.visible = true;
            _owner.context.explanationProgress.label = "Preparing your AI explanation. You can explore the learning resources in the meantime.";
            _owner.context.explanationToggle.visible = false;
            _owner.context.explanationContent.visible = false;
            _owner.context.explanationContent.html = "";
        }

        public function setExplanationReady(value:String):void
        {
            _owner.ensureExplanationPanel();
            _owner.context.explanationProgress.visible = false;
            _owner.context.explanationUnavailable = false;
            _owner.context.explanationToggle.text = "Your AI explanation is ready. Click to read it.";
            _owner.context.explanationToggle.visible = true;
            _owner.context.explanationContent.html = StringUtil.markdownToHtml(value);
            _owner.context.explanationExpanded = false;
            _owner.context.explanationContent.visible = false;
        }

        public function setExplanationUnavailable(message:String):void
        {
            _owner.ensureExplanationPanel();
            _owner.context.explanationProgress.visible = false;
            _owner.context.explanationUnavailable = true;
            _owner.context.explanationToggle.text = "AI explanation is temporarily unavailable. Click for details.";
            _owner.context.explanationToggle.visible = true;
            _owner.context.explanationContent.html = StringUtil.markdownToHtml(message);
            _owner.context.explanationExpanded = false;
            _owner.context.explanationContent.visible = false;
        }

        public function toggleExplanationExpanded(event:Event):void
        {
            if (_owner.context.explanationContent == null) return;
            _owner.context.explanationExpanded = !_owner.context.explanationExpanded;
            _owner.context.explanationContent.visible = _owner.context.explanationExpanded;
            _owner.context.explanationToggle.text = _owner.context.explanationExpanded
                ? (_owner.context.explanationUnavailable ? "Hide details" : "Hide AI explanation")
                : (_owner.context.explanationUnavailable
                    ? "AI explanation is temporarily unavailable. Click for details."
                    : "Your AI explanation is ready. Click to read it.");
        }

        public function killAndStartNewSession():void
        {
            if (_owner.context.requestInProgress)
                return;

            if (_owner.context.sessionId == null || _owner.context.sessionId == "")
            {
                _owner.resetLocalSession();
                return;
            }

            _owner.context.requestInProgress = true;
            _owner.context.view.resetButton.visible = false;
            _owner.showThinkingIndicator("Ending the current learning session...");

            var endingSessionId:String = _owner.context.sessionId;
            _owner.context.sessionLoader = new ServiceLoader();
            _owner.context.sessionLoader.reqMethod = "DELETE";
            _owner.context.sessionLoader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions/" + endingSessionId,
                _owner.handleSessionEnded,
                ServiceLoader.DATA_TYPE_JSON,
                _owner.handleSessionEndError,
                false
            );
        }

        public function handleSessionEnded(response:Object):void
        {
            _owner.finishRequest();
            if (_owner.context.pendingTopicChange)
            {
                _owner.context.pendingTopicChange = false;
                _owner.startNewSessionForPendingTopic();
                return;
            }
            _owner.resetLocalSession();
            _owner.addContentMessage("The previous learning session has ended. You can start a new topic now.");
        }

        public function handleSessionEndError(event:Event):void
        {
            _owner.finishRequest();
            // The server may already have expired the temporary session.
            // A confirmed topic change can still safely begin a fresh session.
            if (_owner.context.pendingTopicChange)
            {
                _owner.context.pendingTopicChange = false;
                _owner.startNewSessionForPendingTopic();
                return;
            }
            _owner.resetLocalSession();
            _owner.addContentMessage("The previous session is no longer active. You can start a new topic now.");
        }

        public function resetLocalSession():void
        {
            _owner.context.explanationRequestToken++;
            _owner.removeActivePractice();
            stopSessionHeartbeat();
            _owner.context.sessionId = null;
            _owner.context.heartbeatToken = "";
            _owner.context.assessmentHistory = [];
            _owner.context.topicConfirmationContainer = null;
            _owner.context.pendingTopicSelection = null;
            _owner.context.pendingTopicChange = false;
            _owner.context.currentLearningTopic = "";
            _owner.context.currentLearningGrade = "";
            _owner.context.currentLearningSubject = "";
            _owner.context.explanationPanel = null;
            _owner.context.explanationProgress = null;
            _owner.context.explanationToggle = null;
            _owner.context.explanationContent = null;
            _owner.context.explanationExpanded = false;
            _owner.context.explanationUnavailable = false;
            if (_owner.context.explanationLoader != null)
            {
                _owner.context.explanationLoader.cancel();
                _owner.context.explanationLoader = null;
            }
            _owner.context.view.gradeInput.text = "";
            _owner.context.view.subjectInput.text = "";
            _owner.context.view.promptInput.text = "";
            _owner.context.view.gradeInput.disabled = false;
            _owner.context.view.subjectInput.disabled = false;
            _owner.context.view.promptInput.disabled = false;
            //_owner.context.view.sessionInfoLabel.visible = false;
            //_owner.context.view.sessionInfoLabel.text = "";
            _owner.context.view.startButton.visible  = true;
            _owner.context.view.startButton.visible = true;
            _owner.context.view.resetButton.visible = true;
            _owner.context.view.resetButton.visible = false;
            _owner.removeQBSelectionContainer();
            _owner.context.selectedQBClass = null;
            _owner.context.selectedQBSubject = null;
            _owner.context.selectedQBTopic = null;
            _owner.context.questionBankClasses = [];
            _owner.clearLearningHistory();
        }

        private function startSessionHeartbeat():void
        {
            stopSessionHeartbeat();
            if (_owner.context.sessionId == null || _owner.context.sessionId == "" || _owner.context.heartbeatToken == "")
                return;
            var timer:Timer = new Timer(300000); // Every five minutes.
            timer.addEventListener(Timer.TIMER, sendSessionHeartbeat);
            timer.start();
            _owner.context.heartbeatTimer = timer;
        }

        private function stopSessionHeartbeat():void
        {
            if (_owner.context.heartbeatTimer != null)
            {
                var timer:Timer = _owner.context.heartbeatTimer as Timer;
                if (timer != null)
                {
                    timer.stop();
                    timer.removeEventListener(Timer.TIMER, sendSessionHeartbeat);
                }
                _owner.context.heartbeatTimer = null;
            }
        }

        private function sendSessionHeartbeat(event:Timer = null):void
        {
            if (_owner.context.sessionId == null || _owner.context.sessionId == "" || _owner.context.heartbeatToken == "")
                return;
            var loader:ServiceLoader = new ServiceLoader();
            loader.reqMethod = "POST";
            loader.contentType = "application/json";
            loader.reqData = JSON.stringify({ token: _owner.context.heartbeatToken });
            loader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions/" + _owner.context.sessionId + "/heartbeat",
                function(response:Object):void {},
                ServiceLoader.DATA_TYPE_JSON,
                function(error:Event):void { trace("[Adaptive Learning] Session heartbeat was not acknowledged; the next heartbeat will retry."); },
                false
            );
        }

        private function registerPageHideHandler():void
        {
            if (_owner.context.pageHideHandlerRegistered) return;
            _owner.context.pageHideHandlerRegistered = true;
            COMPILE::JS
            {
                var self:AdaptiveSessionController = this;
                window.addEventListener("pagehide", function(event:*):void
                {
                    self.notifySessionClosed();
                });
            }
        }

        private function notifySessionClosed():void
        {
            if (_owner.context.sessionId == null || _owner.context.sessionId == "") return;
            var closingSessionId:String = _owner.context.sessionId;
            COMPILE::JS
            {
                var closeUrl:String = Config.apiBaseUrl + "adaptive-learning/sessions/" + closingSessionId + "/close";
                navigator.sendBeacon(closeUrl, "");
            }
        }

        public function disposeMe():void
        {
            trace("AI Adaptive disposing");
            stopSessionHeartbeat();
            notifySessionClosed();
            _owner.cancelPendingMathTypesetting();
            if (_owner.context.sessionLoader != null)
                _owner.context.sessionLoader.cancel();
            if (_owner.context.explanationLoader != null)
                _owner.context.explanationLoader.cancel();
            _owner.context.explanationRequestToken++;
            document.body.classList.remove("chatbot-page");
            trace("AI Adaptive Learning disposed.");
        }

    }
}
