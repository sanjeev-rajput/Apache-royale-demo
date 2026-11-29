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

    public class AdaptiveAssessmentController
    {
        protected var _owner:AdaptiveLearningMainController;

        public function AdaptiveAssessmentController(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function renderAssessmentFeedback(response:Object):void
        {
            _owner.addSectionHeading("Assessment feedback");
            var result:Object = response.assessmentResult;

            var scoreLine:HTMLText = new HTMLText();
            scoreLine.percentWidth = 100;
            scoreLine.html = "<b>Your score: " + StringUtil.escapeHTML(
                String(result.score) + " / " + String(result.total) + " (" + String(result.percentage) + "%)") + "</b>";
            scoreLine.className = "assessment-score";
            _owner.context.view.resultsContainer.addElement(scoreLine);

            var questionResults:Array = result.questions as Array;
            var questionNumber:int = 0;
            for each (var item:Object in questionResults)
            {
                questionNumber++;
                var questionId:String = String(item.questionId);
                var selectedOptionId:String = item.selectedOptionId == null
                    ? "" : String(item.selectedOptionId);
                var correctOptionId:String = item.correctOptionId == null
                    ? "" : String(item.correctOptionId);

                var questionPrompt:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getQuestionPrompt(questionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getQuestionPrompt(questionId) : "");
                var questionImageUrl:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getQuestionPromptImageUrl(questionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getQuestionPromptImageUrl(questionId) : null);
                var selectedAnswer:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getOptionText(questionId, selectedOptionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getOptionText(questionId, selectedOptionId) : "");
                var selectedAnswerImageUrl:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getOptionImageUrl(questionId, selectedOptionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getOptionImageUrl(questionId, selectedOptionId) : null);
                var correctAnswerValue:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getCorrectAnswer(questionId, correctOptionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getCorrectAnswer(questionId, correctOptionId) : "");
                var correctAnswerImageUrl:String = _owner.context.activeQBPanel != null
                    ? _owner.context.activeQBPanel.getCorrectAnswerImageUrl(questionId, correctOptionId)
                    : (_owner.context.activeAiPanel != null ? _owner.context.activeAiPanel.getCorrectAnswerImageUrl(questionId, correctOptionId) : null);

                var questionHeading:HTMLText = new HTMLText();
                questionHeading.percentWidth = 100;
                questionHeading.html = "<b>Question " + String(questionNumber) + "</b>";
                questionHeading.className = "assessment-question-number";
                _owner.context.view.resultsContainer.addElement(questionHeading);

                if (questionImageUrl != null)
                {
                    var promptImage:HTMLText = new HTMLText();
                    promptImage.percentWidth = 100;
                    promptImage.html = "<img class='assessment-question-image' src='" +
                        StringUtil.escapeHTML(questionImageUrl) + "' />";
                    _owner.context.view.resultsContainer.addElement(promptImage);
                }
                else if (questionPrompt != "")
                {
                    var promptText:HTMLText = new HTMLText();
                    promptText.percentWidth = 100;
                    promptText.html = StringUtil.escapeHTML(questionPrompt);
                    promptText.className = "assessment-question-prompt";
                    _owner.context.view.resultsContainer.addElement(promptText);
                }

                var marksText:String = "";
                if (item.score != null && item.totalMarks != null)
                    marksText = " (" + String(item.score) + "/" + String(item.totalMarks) + ")";

                var yourAnswerHeading:HTMLText = new HTMLText();
                yourAnswerHeading.percentWidth = 100;
                yourAnswerHeading.html = "<b>Your answer</b>";
                _owner.context.view.resultsContainer.addElement(yourAnswerHeading);

                var selectedStatus:HTMLText = new HTMLText();
                selectedStatus.percentWidth = 100;
                selectedStatus.html = "<b>" + StringUtil.escapeHTML(
                    (item.isCorrect === true ? "Correct" : "Incorrect") + marksText) + "</b>";
                selectedStatus.className = item.isCorrect === true
                    ? "assessment-answer-correct" : "assessment-answer-incorrect";
                _owner.context.view.resultsContainer.addElement(selectedStatus);

                if (selectedAnswerImageUrl != null)
                {
                    var selectedImage:HTMLText = new HTMLText();
                    selectedImage.percentWidth = 100;
                    selectedImage.html = "<img class='assessment-option-image' src='" +
                        StringUtil.escapeHTML(selectedAnswerImageUrl) + "' />";
                    _owner.context.view.resultsContainer.addElement(selectedImage);
                }
                else if (selectedAnswer != "")
                {
                    var selectedText:HTMLText = new HTMLText();
                    selectedText.percentWidth = 100;
                    selectedText.html = StringUtil.escapeHTML(selectedAnswer);
                    selectedText.className = "assessment-correct-answer";
                    _owner.context.view.resultsContainer.addElement(selectedText);
                }

                if (item.isCorrect !== true)
                {
                    var correctHeading:HTMLText = new HTMLText();
                    correctHeading.percentWidth = 100;
                    correctHeading.html = "<b>Correct answer</b>";
                    _owner.context.view.resultsContainer.addElement(correctHeading);

                    if (correctAnswerImageUrl != null)
                    {
                        var correctImage:HTMLText = new HTMLText();
                        correctImage.percentWidth = 100;
                        correctImage.html = "<img class='assessment-option-image' src='" +
                            StringUtil.escapeHTML(correctAnswerImageUrl) + "' />";
                        _owner.context.view.resultsContainer.addElement(correctImage);
                    }
                    else if (correctAnswerValue != "")
                    {
                        var correctText:HTMLText = new HTMLText();
                        correctText.percentWidth = 100;
                        correctText.html = StringUtil.escapeHTML(correctAnswerValue);
                        correctText.className = "assessment-correct-answer";
                        _owner.context.view.resultsContainer.addElement(correctText);
                    }
                }

                var feedback:HTMLText = new HTMLText();
                feedback.percentWidth = 100;
                var feedbackText:String;
                if (item.isCorrect === true)
                {
                    feedbackText = item.feedback != null && String(item.feedback).length > 0
                        ? String(item.feedback)
                        : "Good work! That's correct!";
                }
                else
                {
                    // Keep the agreed learner-facing introduction, then retain useful
                    // publisher/AI explanation instead of discarding it.
                    feedbackText = "Not quite. The correct answer is shown above. Review it carefully to understand the difference.";
                }
                feedback.html = StringUtil.escapeHTML(feedbackText);
                feedback.className = "assessment-answer-explanation";
                _owner.context.view.resultsContainer.addElement(feedback);

                if (item.isCorrect !== true && item.feedback != null && String(item.feedback).replace(/^\\s+|\\s+$/g, "") != "")
                {
                    var detailedFeedback:HTMLText = new HTMLText();
                    detailedFeedback.percentWidth = 100;
                    detailedFeedback.html = StringUtil.escapeHTML(String(item.feedback));
                    detailedFeedback.className = "assessment-answer-explanation";
                    _owner.context.view.resultsContainer.addElement(detailedFeedback);
                }
            }

            var percentage:Number = Number(result.percentage);
            var overall:HTMLText = new HTMLText();
            overall.percentWidth = 100;
            overall.html = "<b>Overall feedback</b><br/>" +
                StringUtil.escapeHTML(_owner.getPerformanceMessage(percentage));
            overall.className = "assessment-overall-feedback";
            _owner.context.view.resultsContainer.addElement(overall);

            _owner.removeActivePractice();
            _owner.context.practiceAttemptId = null;
            _owner.context.practiceSource = null;
            if (response.content != null && response.content.explanation != null)
            {
                _owner.addSectionHeading("A new explanation based on your practice");
                _owner.addContentMessage(String(response.content.explanation));
            }
            _owner.addLearningChoices();
        }

        public function getPerformanceMessage(percentage:Number):String
        {
            return "You scored " + Math.round(percentage) +
                "%. Review the question feedback to see what you answered correctly and what you can improve.";
        }

        public function removeActivePractice():void
        {
            if (_owner.context.activeQBPanel != null)
            {
                if (_owner.context.view.resultsContainer.getElementIndex(_owner.context.activeQBPanel) != -1)
                    _owner.context.view.resultsContainer.removeElement(_owner.context.activeQBPanel);
                _owner.context.activeQBPanel = null;
            }
            if (_owner.context.activeAiPanel != null)
            {
                if (_owner.context.view.resultsContainer.getElementIndex(_owner.context.activeAiPanel) != -1)
                    _owner.context.view.resultsContainer.removeElement(_owner.context.activeAiPanel);
                _owner.context.activeAiPanel = null;
            }
        }

    }
}
