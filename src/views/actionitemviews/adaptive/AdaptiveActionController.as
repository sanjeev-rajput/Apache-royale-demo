package views.actionitemviews.adaptive
{
    import org.apache.royale.events.Event;
    import org.apache.royale.html.HTMLText;
    import org.apache.royale.html.Image;
    import com.util.StringUtil;
    import com.model.Config;
    import com.model.ServiceLoader;
    import com.unhurdle.spectrum.BarLoader;
    import views.actionitemviews.learning.AiResponse;
    import com.unhurdle.spectrum.Button;
    import com.unhurdle.spectrum.Label;
    import org.apache.royale.html.elements.Div;

    public class AdaptiveActionController
    {
        protected var _owner:AdaptiveLearningMainController;

        public function AdaptiveActionController(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function renderInitialContent(content:Object):void
        {
            if (content == null)
            {
                _owner.addContentMessage("Your session started, but no learning content was returned.");
                return;
            }

            _owner.ensureExplanationPanel();
            if (content.explanation != null && String(content.explanation) != "")
                _owner.setExplanationReady(String(content.explanation));
            else
                _owner.setExplanationLoading();

            var activities:Array = content.activities as Array;
            _owner.addSectionHeading("Learning activities");
            if (activities != null && activities.length > 0)
            {
                for each (var activity:Object in activities)
                    _owner.addActivity(activity);
            }
            else
            {
                _owner.addContentMessage("No matching catalogue activities are available right now.");
            }

            var videos:Array = content.videos as Array;
            _owner.addSectionHeading("Learning videos");
            if (videos != null && videos.length > 0)
            {
                for each (var video:Object in videos)
                    _owner.addYouTubeVideo(video);
            }
            else
            {
                _owner.addContentMessage("No matching learning videos are available right now.");
            }
            _owner.addLearningChoices();
        }

        public function addLearningChoices():void
        {
            _owner.addSectionHeading("What would you like to do next?");
            _owner.addContentMessage("Choose how you want to continue learning.");
            _owner.addActionButton("Explore More Learning Activities", "show_activities");
            _owner.addActionButton("Watch More Learning Videos", "show_videos");
            _owner.addActionButton("Test Your Understanding with AI Practice", "start_ai_assessment");
            _owner.addActionButton("Practice with the Question Bank", "choose_question_bank");
            _owner.addActionButton("NCERT Question Practice", "choose_ncert_question_bank");
            if (_owner.context.assessmentHistory != null && _owner.context.assessmentHistory.length >= 3)
                _owner.addOutcomeButton();
        }

        public function addOutcomeButton():void
        {
            var button:Button = new Button();
            button.text = "My Learning Progress";
            button.percentWidth = 100;
            button.addEventListener("click", function(event:Event):void
            {
                if (!_owner.context.requestInProgress) _owner.renderConsolidatedOutcome();
            });
            _owner.context.actionButtons.push(button);
            _owner.context.view.resultsContainer.addElement(button);
        }

        public function addActionButton(label:String, action:String):void
        {
            var button:Button = new Button();
            button.text = label;
            button.percentWidth = 100;
            button.addEventListener("click", function(event:Event):void
            {
                if (!_owner.context.requestInProgress) _owner.performAction(action, {});
            });
            _owner.context.actionButtons.push(button);
            _owner.context.view.resultsContainer.addElement(button);
        }

        public function removeActionButtons():void
        {
            for each (var button:Button in _owner.context.actionButtons)
            {
                if (_owner.context.view.resultsContainer.getElementIndex(button) != -1)
                    _owner.context.view.resultsContainer.removeElement(button);
            }
            _owner.context.actionButtons = [];
        }

        public function performAction(action:String, input:Object):void
        {
            if (_owner.context.sessionId == null || _owner.context.sessionId == "" || _owner.context.requestInProgress) return;
            _owner.removeActionButtons();
            _owner.context.pendingAction = action;
            _owner.context.requestInProgress = true;
            _owner.showThinkingIndicator("Working on your next learning step...");
            _owner.context.sessionLoader = new ServiceLoader();
            _owner.context.sessionLoader.reqMethod = "POST";
            _owner.context.sessionLoader.contentType = "application/json";
            _owner.context.sessionLoader.reqData = JSON.stringify({ action: action, input: input || {} });
            _owner.context.sessionLoader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions/" + _owner.context.sessionId + "/actions",
                _owner.handleActionResponse,
                ServiceLoader.DATA_TYPE_JSON,
                _owner.handleActionError,
                false
            );
        }

        public function handleActionResponse(response:Object):void
        {
            _owner.finishRequest();
            if (response == null || response.success != true)
            {
                if (_owner.context.pendingAction == "submit_assessment")
                    _owner.setAdaptivePracticePending(false);
                _owner.addContentMessage(response != null && response.message != null
                    ? String(response.message) : "That learning action could not be completed.");
                if (_owner.context.pendingAction == "start_question_bank" && _owner.context.qbSelectionContainer != null &&
                    _owner.context.selectedQBSubject != null)
                    _owner.renderQBTopicsForCurrentContext();
                _owner.addLearningChoices();
                _owner.context.pendingAction = "";
                return;
            }

            if (response.session != null && response.session.assessmentHistory is Array)
                _owner.context.assessmentHistory = response.session.assessmentHistory as Array;

            if (response.activities != null)
            {
                var activities:Array = response.activities as Array;
                if (activities == null || activities.length == 0)
                    _owner.addContentMessage("You've explored all the relevant activities currently available for this topic.");
                else
                {
                    _owner.addSectionHeading("More learning activities");
                    for each (var activity:Object in activities) _owner.addActivity(activity);
                }
            }
            if (response.videos != null)
            {
                var videos:Array = response.videos as Array;
                if (videos == null || videos.length == 0)
                    _owner.addContentMessage("You've reached the end of the relevant videos currently available.");
                else
                {
                    _owner.addSectionHeading("More learning videos");
                    for each (var video:Object in videos) _owner.addYouTubeVideo(video);
                }
            }
            if (response.assessment != null && response.attemptId != null)
            {
                _owner.removeQBSelectionContainer();
                _owner.renderPractice(response);
            }
            if (response.questionBankTopics != null)
                _owner.renderQuestionBankSelection(response.questionBankTopics, String(response.questionBankProvider || "publisher"));
            if (response.assessmentResult != null)
                _owner.renderAssessmentFeedback(response);
            if (response.message != null && String(response.message) != "")
                _owner.addContentMessage(String(response.message));

            if (response.activities != null || response.videos != null)
                _owner.addLearningChoices();
            _owner.context.pendingAction = "";
        }

        public function handleActionError(event:Event):void
        {
            _owner.finishRequest();
            if (_owner.context.pendingAction == "submit_assessment")
                _owner.setAdaptivePracticePending(false);
            _owner.addContentMessage("The learning service could not complete this request. Please try again; your previous learning content is preserved.");
            if (_owner.context.pendingAction == "start_question_bank" && _owner.context.qbSelectionContainer != null &&
                _owner.context.selectedQBSubject != null)
                _owner.renderQBTopicsForCurrentContext();
            _owner.addLearningChoices();
            _owner.context.pendingAction = "";
        }

        public function renderPractice(response:Object):void
        {
            _owner.removeActivePractice();
            _owner.context.practiceSource = String(response.source);
            _owner.context.practiceAttemptId = String(response.attemptId);

            var questions:Array = response.assessment != null
                ? response.assessment.questions as Array : null;
            if (questions == null || questions.length == 0)
            {
                _owner.addContentMessage("No practice questions were returned. Please choose another learning step.");
                _owner.context.practiceAttemptId = null;
                _owner.addLearningChoices();
                return;
            }

            if (_owner.context.practiceSource == "ai")
            {
                _owner.context.activeAiPanel = new AiAssessmentPanel();
                _owner.context.activeAiPanel.percentWidth = 100;
                _owner.context.activeAiPanel.assessment = response.assessment;
                _owner.context.activeAiPanel.onSubmit = _owner.handleAdaptivePracticeSubmit;
                _owner.context.activeAiPanel.onValidationMessage = _owner.handleAdaptivePracticeValidation;
                _owner.context.view.resultsContainer.addElement(_owner.context.activeAiPanel);
            }
            else
            {
                _owner.context.activeQBPanel = new QbAssessmentPanel();
                _owner.context.activeQBPanel.percentWidth = 100;
                _owner.context.activeQBPanel.assessment = response.assessment;
                _owner.context.activeQBPanel.classId = _owner.context.selectedQBClass != null
                    ? String(_owner.context.selectedQBClass.classId) : "";
                _owner.context.activeQBPanel.subjectId = _owner.context.selectedQBSubject != null
                    ? String(_owner.context.selectedQBSubject.subjectId) : "";
                _owner.context.activeQBPanel.apiBaseUrl = String(Config.apiBaseUrl);
                _owner.context.activeQBPanel.onSubmit = _owner.handleAdaptivePracticeSubmit;
                _owner.context.activeQBPanel.onValidationMessage = _owner.handleAdaptivePracticeValidation;
                _owner.context.view.resultsContainer.addElement(_owner.context.activeQBPanel);
            }
        }

        public function handleAdaptivePracticeValidation(message:String):void
        {
            _owner.addContentMessage(message);
        }

        public function handleAdaptivePracticeSubmit(answers:Array):void
        {
            if (_owner.context.requestInProgress || _owner.context.practiceAttemptId == null ||
                answers == null || answers.length == 0) return;

            _owner.setAdaptivePracticePending(true);
            _owner.performAction("submit_assessment", {
                source: _owner.context.practiceSource,
                attemptId: _owner.context.practiceAttemptId,
                answers: answers
            });
        }

        public function setAdaptivePracticePending(value:Boolean):void
        {
            if (_owner.context.activeQBPanel != null)
                _owner.context.activeQBPanel.setSubmissionPending(value);
            if (_owner.context.activeAiPanel != null)
                _owner.context.activeAiPanel.setSubmissionPending(value);
        }

    }
}
