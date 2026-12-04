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

    public class AdaptiveLearningMainController
    {
        public var context:AdaptiveLearningContext;

        private var _session:AdaptiveSessionController;
        private var _actions:AdaptiveActionController;
        private var _questionBank:AdaptiveQuestionBankController;
        private var _assessment:AdaptiveAssessmentController;
        private var _progress:AdaptiveLearningProgressRenderer;
        private var _presentation:AdaptiveLearningPresentationController;

        public function AdaptiveLearningMainController(view:AdaptiveLearningMain)
        {
            context = new AdaptiveLearningContext(view);
            _session = new AdaptiveSessionController(this);
            _actions = new AdaptiveActionController(this);
            _questionBank = new AdaptiveQuestionBankController(this);
            _assessment = new AdaptiveAssessmentController(this);
            _progress = new AdaptiveLearningProgressRenderer(this);
            _presentation = new AdaptiveLearningPresentationController(this);
        }

        public function clearProgressReport():void
        {
            _progress.clear();
        }

        public function initializeAdaptiveLearning():void
        {
            trace("AI Adaptive Learning initialized.");
            document.body.classList.add("chatbot-page");
            _presentation.addContentMessage("Welcome to AI Adaptive Learning. Tell me what you would like to learn.");
        }

        public function startLearningSession():void
        {
            _session.startLearningSession();
        }

        public function handleSessionStarted(response:Object):void
        {
            _session.handleSessionStarted(response);
        }

        public function handleSessionStartError(event:Event):void
        {
            _session.handleSessionStartError(event);
        }

        public function requestCurrentExplanation():void
        {
            _session.requestCurrentExplanation();
        }

        public function ensureExplanationPanel():void
        {
            _session.ensureExplanationPanel();
        }

        public function setExplanationLoading():void
        {
            _session.setExplanationLoading();
        }

        public function setExplanationReady(value:String):void
        {
            _session.setExplanationReady(value);
        }

        public function setExplanationUnavailable(message:String):void
        {
            _session.setExplanationUnavailable(message);
        }

        public function toggleExplanationExpanded(event:Event):void
        {
            _session.toggleExplanationExpanded(event);
        }

        public function renderInitialContent(content:Object):void
        {
            _actions.renderInitialContent(content);
        }

        public function addLearningChoices():void
        {
            _actions.addLearningChoices();
        }

        public function addOutcomeButton():void
        {
            _actions.addOutcomeButton();
        }

        public function renderConsolidatedOutcome():void
        {
            _progress.renderConsolidatedOutcome();
        }

        public function appendReviewField(label:String, value:String, classId:String, subjectId:String):void
        {
            _progress.appendReviewField(label, value, classId, subjectId);
        }

        public function appendReviewValue(value:String, classId:String, subjectId:String, styleName:String):void
        {
            _progress.appendReviewValue(value, classId, subjectId, styleName);
        }

        public function getReviewQuestionImageUrl(value:String, classId:String, subjectId:String):String
        {
            return _progress.getReviewQuestionImageUrl(value, classId, subjectId);
        }

        public function getReviewQuestionImageFileName(value:String):String
        {
            return _progress.getReviewQuestionImageFileName(value);
        }

        public function addActionButton(label:String, action:String):void
        {
            _actions.addActionButton(label, action);
        }

        public function removeActionButtons():void
        {
            _actions.removeActionButtons();
        }

        public function performAction(action:String, input:Object):void
        {
            _actions.performAction(action, input);
        }

        public function handleActionResponse(response:Object):void
        {
            _actions.handleActionResponse(response);
        }

        public function handleActionError(event:Event):void
        {
            _actions.handleActionError(event);
        }

        public function renderPractice(response:Object):void
        {
            _actions.renderPractice(response);
        }

        public function handleAdaptivePracticeValidation(message:String):void
        {
            _actions.handleAdaptivePracticeValidation(message);
        }

        public function handleAdaptivePracticeSubmit(answers:Array):void
        {
            _actions.handleAdaptivePracticeSubmit(answers);
        }

        public function setAdaptivePracticePending(value:Boolean):void
        {
            _actions.setAdaptivePracticePending(value);
        }

        public function renderQuestionBankSelection(data:Object, provider:String = "publisher"):void
        {
            _questionBank.renderQuestionBankSelection(data, provider);
        }

        public function findMatchingQBClass(value:String):Object
        {
            return _questionBank.findMatchingQBClass(value);
        }

        public function findMatchingQBSubject(selectedClass:Object, value:String):Object
        {
            return _questionBank.findMatchingQBSubject(selectedClass, value);
        }

        public function normalizeQBValue(value:String):String
        {
            return _questionBank.normalizeQBValue(value);
        }

        public function removeQBSelectionContainer():void
        {
            _questionBank.removeQBSelectionContainer();
        }

        public function clearQBSelection():void
        {
            _questionBank.clearQBSelection();
        }

        public function addQBHeading(value:String):void
        {
            _questionBank.addQBHeading(value);
        }

        public function addQBBreadcrumb():void
        {
            _questionBank.addQBBreadcrumb();
        }

        public function addQBChoices(items:Array, labelField:String, callback:Function):void
        {
            _questionBank.addQBChoices(items, labelField, callback);
        }

        public function createQBChoiceHandler(item:Object, callback:Function):Function
        {
            return _questionBank.createQBChoiceHandler(item, callback);
        }

        public function handleQBChoiceRollOver(event:Event):void
        {
            _questionBank.handleQBChoiceRollOver(event);
        }

        public function handleQBChoiceRollOut(event:Event):void
        {
            _questionBank.handleQBChoiceRollOut(event);
        }

        public function selectQBClass(item:Object):void
        {
            _questionBank.selectQBClass(item);
        }

        public function selectQBSubject(item:Object):void
        {
            _questionBank.selectQBSubject(item);
        }

        public function renderQBTopicsForCurrentContext():void
        {
            _questionBank.renderQBTopicsForCurrentContext();
        }

        public function selectQBTopic(item:Object):void
        {
            _questionBank.selectQBTopic(item);
        }

        public function switchToSelectedQBTopic():void
        {
            _questionBank.switchToSelectedQBTopic();
        }

        public function startSelectedQBPractice():void
        {
            _questionBank.startSelectedQBPractice();
        }

        public function isSelectedQBTopicCurrent():Boolean
        {
            return _questionBank.isSelectedQBTopicCurrent();
        }

        public function normalizeComparableLearningValue(value:String):String
        {
            return _questionBank.normalizeComparableLearningValue(value);
        }

        public function showTopicChangeConfirmation(startPractice:Boolean):void
        {
            _questionBank.showTopicChangeConfirmation(startPractice);
        }

        public function cancelTopicChange(event:Event):void
        {
            _questionBank.cancelTopicChange(event);
        }

        public function confirmTopicChange(event:Event):void
        {
            _questionBank.confirmTopicChange(event);
        }

        public function startNewSessionForPendingTopic():void
        {
            _questionBank.startNewSessionForPendingTopic();
        }

        public function addQBBackChoice(value:String, callback:Function):void
        {
            _questionBank.addQBBackChoice(value, callback);
        }

        public function showQBSubjects():void
        {
            _questionBank.showQBSubjects();
        }

        public function renderAssessmentFeedback(response:Object):void
        {
            _assessment.renderAssessmentFeedback(response);
        }

        public function getPerformanceMessage(percentage:Number):String
        {
            return _assessment.getPerformanceMessage(percentage);
        }

        public function removeActivePractice():void
        {
            _assessment.removeActivePractice();
        }

        public function addActivity(item:Object):void
        {
            _presentation.addActivity(item);
        }

        public function addYouTubeVideo(video:Object):void
        {
            _presentation.addYouTubeVideo(video);
        }

        public function addSectionHeading(value:String):void
        {
            _presentation.addSectionHeading(value);
        }

        public function addContentMessage(value:String):void
        {
            _presentation.addContentMessage(value);
        }

        public function normalizeInlineMathDelimiters(value:String):String
        {
            return _presentation.normalizeInlineMathDelimiters(value);
        }

        public function typesetMathIn(label:HTMLText, retryCount:int = 0):void
        {
            _presentation.typesetMathIn(label, retryCount);
        }

        public function cancelPendingMathTypesetting():void
        {
            _presentation.cancelPendingMathTypesetting();
        }

        public function showThinkingIndicator(message:String):void
        {
            _presentation.showThinkingIndicator(message);
        }

        public function hideThinkingIndicator():void
        {
            _presentation.hideThinkingIndicator();
        }

        public function finishRequest():void
        {
            _presentation.finishRequest();
        }

        public function killAndStartNewSession():void
        {
            _session.killAndStartNewSession();
        }

        public function handleSessionEnded(response:Object):void
        {
            _session.handleSessionEnded(response);
        }

        public function handleSessionEndError(event:Event):void
        {
            _session.handleSessionEndError(event);
        }

        public function resetLocalSession():void
        {
            _session.resetLocalSession();
        }

        public function clearLearningHistory():void
        {
            _presentation.clearLearningHistory();
        }

        public function disposeMe():void
        {
            _session.disposeMe();
        }

    }
}
