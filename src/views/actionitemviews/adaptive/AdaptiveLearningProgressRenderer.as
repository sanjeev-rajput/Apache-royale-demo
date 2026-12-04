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

    public class AdaptiveLearningProgressRenderer
    {
        protected var _owner:AdaptiveLearningMainController;
        private var _progressContainer:Div;

        public function AdaptiveLearningProgressRenderer(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function renderConsolidatedOutcome():void
        {
                            _owner.removeActionButtons();
                            if (_owner.context.assessmentHistory == null || _owner.context.assessmentHistory.length < 3)
                            {
                                _owner.addContentMessage("Complete at least three assessments to view your learning progress.");
                                return;
                            }

                            ensureProgressContainer();
                            addProgressHeading("My Learning Progress");
                            var count:int = _owner.context.assessmentHistory.length;
                            var totalPercentage:Number = 0;
                            var bestPercentage:Number = 0;
                            var latest:Object = _owner.context.assessmentHistory[count - 1];
                            for each (var attempt:Object in _owner.context.assessmentHistory)
                            {
                                var value:Number = Number(attempt.percentage);
                                totalPercentage += value;
                                if (value > bestPercentage) bestPercentage = value;
                            }
                            var average:Number = Math.round(totalPercentage / count);

                            var summary:HTMLText = new HTMLText();
                            summary.percentWidth = 100;
                            summary.html = "<b>Learning topic:</b> " + StringUtil.escapeHTML(_owner.context.currentLearningTopic) +
                                "<br/><b>Assessments completed:</b> " + count +
                                "<br/><b>Average assessment percentage:</b> " + average + "%" +
                                "<br/><b>Best assessment percentage:</b> " + Math.round(bestPercentage) + "%" +
                                "<br/><b>Most recent assessment:</b> " + Math.round(Number(latest.percentage)) + "%";
                            summary.className = "assessment-overall-feedback";
                            _progressContainer.addElement(summary);

                            addProgressHeading("Assessment progress");
                            var chart:HTMLText = new HTMLText();
                            chart.percentWidth = 100;
                            var chartHtml:String = "";
                            for (var i:int = 0; i < _owner.context.assessmentHistory.length; i++)
                            {
                                var entry:Object = _owner.context.assessmentHistory[i];
                                var pct:Number = Math.max(0, Math.min(100, Number(entry.percentage)));
                                var sourceLabel:String = String(entry.source) == "ncert_question_bank" ? "NCERT Question Bank" : (String(entry.source) == "question_bank" ? "Question Bank" : "AI assessment");
                                chartHtml += "<div style='margin:10px 0;padding:8px;border:1px solid #dce3ed;border-radius:8px'>" +
                                    "<b>Attempt " + (i + 1) + " · " + StringUtil.escapeHTML(sourceLabel) + "</b>" +
                                    "<div style='height:9px;background:#e8edf4;border-radius:8px;margin:6px 0;overflow:hidden'>" +
                                    "<div style='height:9px;width:" + pct + "%;background:#3978c8;border-radius:8px'></div></div>" +
                                    "<span>" + Math.round(pct) + "% · " +
                                    StringUtil.escapeHTML(String(entry.score) + " / " + String(entry.total)) + "</span></div>";
                            }
                            chart.html = chartHtml;
                            _progressContainer.addElement(chart);

                            addProgressHeading("Assessment review");
                            for each (var review:Object in _owner.context.assessmentHistory)
                            {
                                var sourceName:String = String(review.source) == "ncert_question_bank" ? "NCERT Question Bank" : (String(review.source) == "question_bank" ? "Question Bank" : "AI assessment");
                                var heading:HTMLText = new HTMLText();
                                heading.percentWidth = 100;
                                heading.html = "<b>" + StringUtil.escapeHTML(String(review.title || sourceName)) +
                                    "</b> — " + Math.round(Number(review.percentage)) + "% (" +
                                    StringUtil.escapeHTML(String(review.score) + " / " + String(review.total)) + ")";
                                _progressContainer.addElement(heading);

                                var reviewQuestions:Array = review.questions as Array;
                                if (reviewQuestions == null) continue;
                                var reviewContext:Object = review.context || {};
                                var reviewClassId:String = String(reviewContext.classId || "");
                                var reviewSubjectId:String = String(reviewContext.subjectId || "");
                                var qn:int = 0;
                                for each (var reviewedQuestion:Object in reviewQuestions)
                                {
                                    qn++;
                                    var detail:HTMLText = new HTMLText();
                                    detail.percentWidth = 100;
                                    var status:String = reviewedQuestion.isCorrect === true ? "Correct" : "Incorrect";
                                    var questionMarks:String = reviewedQuestion.totalMarks != null
                                        ? " (" + String(reviewedQuestion.score) + "/" + String(reviewedQuestion.totalMarks) + " marks)"
                                        : "";
                                    detail.html = "<b>Q" + qn + " · " + status +
                                        StringUtil.escapeHTML(questionMarks) + "</b>";
                                    detail.className = "assessment-answer-explanation";
                                    _progressContainer.addElement(detail);

                                    _owner.appendReviewValue(String(reviewedQuestion.prompt || ""), reviewClassId, reviewSubjectId, "assessment-question-prompt");
                                    _owner.appendReviewField("Your answer:", String(reviewedQuestion.selectedAnswer || "Not answered"), reviewClassId, reviewSubjectId);
                                    if (reviewedQuestion.isCorrect !== true)
                                        _owner.appendReviewField("Correct answer:", String(reviewedQuestion.correctAnswer || ""), reviewClassId, reviewSubjectId);
                                    if (reviewedQuestion.feedback != null && String(reviewedQuestion.feedback) != "")
                                    {
                                        var feedback:HTMLText = new HTMLText();
                                        feedback.percentWidth = 100;
                                        feedback.html = "<b>Feedback:</b> " + StringUtil.escapeHTML(String(reviewedQuestion.feedback));
                                        feedback.className = "assessment-answer-explanation";
                                        _progressContainer.addElement(feedback);
                                    }
                                }
                            }
                            var disclaimer:HTMLText = new HTMLText();
                            disclaimer.percentWidth = 100;
                            disclaimer.html = "This summary describes assessment performance in the current learning session. It is not a formal measure of overall subject mastery.";
                            disclaimer.className = "assessment-answer-explanation";
                            _progressContainer.addElement(disclaimer);
                            _owner.addLearningChoices();
            
        }

        private function ensureProgressContainer():void
        {
            if (_progressContainer != null)
                _owner.context.view.resultsContainer.removeElement(_progressContainer);

            _progressContainer = new Div();
            _progressContainer.percentWidth = 100;
            _progressContainer.className = "adaptive-learning-progress-report";
            _owner.context.view.resultsContainer.addElement(_progressContainer);
        }

        private function addProgressHeading(value:String):void
        {
            var heading:HTMLText = new HTMLText();
            heading.percentWidth = 100;
            heading.html = "<h3>" + StringUtil.escapeHTML(value) + "</h3>";
            _progressContainer.addElement(heading);
        }

        public function clear():void
        {
            _progressContainer = null;
        }

        public function appendReviewField(label:String, value:String, classId:String, subjectId:String):void
        {
                            var fieldLabel:HTMLText = new HTMLText();
                            fieldLabel.percentWidth = 100;
                            fieldLabel.html = "<b>" + StringUtil.escapeHTML(label) + "</b>";
                            fieldLabel.className = "assessment-answer-explanation";
                            _progressContainer.addElement(fieldLabel);
                            _owner.appendReviewValue(value, classId, subjectId, "assessment-answer-explanation");
            
        }

        public function appendReviewValue(value:String, classId:String, subjectId:String, styleName:String):void
        {
                            var imageUrl:String = _owner.getReviewQuestionImageUrl(value, classId, subjectId);
                            if (imageUrl != null)
                            {
                                var image:Image = new Image();
                                image.src = imageUrl;
                                image.className = "assessment-question-image";
                                _progressContainer.addElement(image);
                                return;
                            }

                            var textValue:HTMLText = new HTMLText();
                            textValue.percentWidth = 100;
                            textValue.html = StringUtil.escapeHTML(value);
                            textValue.className = styleName;
                            _progressContainer.addElement(textValue);
            
        }

        public function getReviewQuestionImageUrl(value:String, classId:String, subjectId:String):String
        {
                            var fileName:String = _owner.getReviewQuestionImageFileName(value);
                            if (fileName == "" || classId == "" || subjectId == "") return null;

                            var baseUrl:String = String(Config.apiBaseUrl || "");
                            baseUrl = baseUrl.replace(new RegExp("/api/?$", "i"), "/");
                            if (baseUrl.charAt(baseUrl.length - 1) != "/") baseUrl += "/";
                            return baseUrl + "question-bank-assets/" + encodeURIComponent(classId) + "/" +
                                encodeURIComponent(subjectId) + "/icon/" + encodeURIComponent(fileName);
            
        }

        public function getReviewQuestionImageFileName(value:String):String
        {
                            if (value == null) return "";
                            var candidate:String = value.replace(/\\/g, "/");
                            candidate = candidate.substring(candidate.lastIndexOf("/") + 1);
                            candidate = candidate.replace(/^\s+|\s+$/g, "");
                            candidate = candidate.replace(/^[A-Za-z]\.\s*/, "");
                            return /^[A-Za-z0-9_ .-]+\.(jpg|jpeg|png|gif)$/i.test(candidate) ? candidate : "";
            
        }

    }
}
