package views.actionitemviews.adaptive
{
    import org.apache.royale.html.HTMLText;
    import com.model.ServiceLoader;
    import com.unhurdle.spectrum.BarLoader;
    import com.unhurdle.spectrum.Label;
    import org.apache.royale.html.elements.Div;

    /** Shared screen state. Controllers coordinate through this context instead of duplicating state. */
    public class AdaptiveLearningContext
    {
        public var view:AdaptiveLearningMain;
        public var sessionLoader:ServiceLoader;
        public var explanationLoader:ServiceLoader;
        public var explanationRequestToken:int = 0;
        public var currentTopicVersion:int = 1;
        public var explanationPanel:Div;
        public var explanationProgress:BarLoader;
        public var explanationToggle:Label;
        public var explanationContent:HTMLText;
        public var explanationExpanded:Boolean = false;
        public var explanationUnavailable:Boolean = false;
        public var sessionId:String;
        public var heartbeatToken:String;
        public var heartbeatTimer:Object;
        public var pageHideHandlerRegistered:Boolean = false;
        public var currentLearningTopic:String = "";
        public var currentLearningGrade:String = "";
        public var currentLearningSubject:String = "";
        public var requestInProgress:Boolean = false;
        public var thinkingLabel:BarLoader;
        public var actionButtons:Array = [];
        public var activeQBPanel:QbAssessmentPanel;
        public var activeAiPanel:AiAssessmentPanel;
        public var practiceSource:String;
        public var practiceAttemptId:String;
        public var questionBankClasses:Array = [];
        public var questionBankProvider:String = "publisher";
        public var selectedQBClass:Object;
        public var selectedQBSubject:Object;
        public var selectedQBTopic:Object;
        public var qbSelectionContainer:Div;
        public var pendingAction:String = "";
        public var assessmentHistory:Array = [];
        public var topicConfirmationContainer:Div;
        public var pendingTopicSelection:Object;
        public var pendingQBPracticeAfterSession:Boolean = false;
        public var pendingQBPracticeInput:Object;
        public var pendingTopicChange:Boolean = false;
        // Shared MathJax queue: one startup retry timer and one active typeset operation.
        public var pendingMathLabels:Array = [];
        public var mathRetryTimer:Object;
        public var mathRetryCount:int = 0;
        public var mathTypesetInProgress:Boolean = false;

        public function AdaptiveLearningContext(view:AdaptiveLearningMain)
        {
            this.view = view;
        }
    }
}
