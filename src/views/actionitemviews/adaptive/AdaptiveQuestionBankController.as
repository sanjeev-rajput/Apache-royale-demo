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

    public class AdaptiveQuestionBankController
    {
        protected var _owner:AdaptiveLearningMainController;

        public function AdaptiveQuestionBankController(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function renderQuestionBankSelection(data:Object, provider:String = "publisher"):void
        {
            _owner.context.questionBankProvider = provider == "ncert" ? "ncert" : "publisher";
            _owner.context.questionBankClasses = data != null ? data.classes as Array : null;
            _owner.context.selectedQBClass = null;
            _owner.context.selectedQBSubject = null;
            _owner.context.selectedQBTopic = null;
            _owner.removeQBSelectionContainer();

            if (_owner.context.questionBankClasses == null || _owner.context.questionBankClasses.length == 0)
            {
                _owner.addContentMessage("No " + (_owner.context.questionBankProvider == "ncert" ? "NCERT" : "publisher") + " Question Bank topics are currently available.");
                _owner.addLearningChoices();
                return;
            }

            _owner.context.qbSelectionContainer = new Div();
            _owner.context.qbSelectionContainer.className = "qb-selection-content";
            _owner.context.view.resultsContainer.addElement(_owner.context.qbSelectionContainer);

            // Reuse the class and subject already supplied at session start.
            _owner.context.selectedQBClass = _owner.findMatchingQBClass(_owner.context.currentLearningGrade);
            if (_owner.context.selectedQBClass != null)
                _owner.context.selectedQBSubject = _owner.findMatchingQBSubject(_owner.context.selectedQBClass, _owner.context.currentLearningSubject);

            if (_owner.context.selectedQBClass != null && _owner.context.selectedQBSubject != null)
            {
                _owner.renderQBTopicsForCurrentContext();
                return;
            }

            if (_owner.context.selectedQBClass != null)
            {
                _owner.addQBBreadcrumb();
                _owner.addQBHeading("Choose a subject");
                _owner.addQBChoices(_owner.context.selectedQBClass.subjects as Array, "subjectName", _owner.selectQBSubject);
                return;
            }

            _owner.addQBHeading("Choose a class");
            _owner.addQBChoices(_owner.context.questionBankClasses, "className", _owner.selectQBClass);
        }

        public function findMatchingQBClass(value:String):Object
        {
            var wanted:String = _owner.normalizeQBValue(value);
            if (wanted == "") return null;
            for each (var item:Object in _owner.context.questionBankClasses)
            {
                var candidate:String = _owner.normalizeQBValue(String(item.className));
                if (candidate == wanted || candidate == "class " + wanted || wanted == "class " + candidate)
                    return item;
                if (candidate.replace("class ", "") == wanted.replace("class ", ""))
                    return item;
            }
            return null;
        }

        public function findMatchingQBSubject(selectedClass:Object, value:String):Object
        {
            var wanted:String = _owner.normalizeQBValue(value);
            if (wanted == "") return null;
            var subjects:Array = selectedClass != null ? selectedClass.subjects as Array : null;
            if (subjects == null) return null;
            for each (var item:Object in subjects)
            {
                if (_owner.normalizeQBValue(String(item.subjectName)) == wanted)
                    return item;
            }
            return null;
        }

        public function normalizeQBValue(value:String):String
        {
            return String(value || "").toLowerCase().replace(/^\\s+|\\s+$/g, "").replace(/\\s+/g, " ");
        }

        public function removeQBSelectionContainer():void
        {
            if (_owner.context.qbSelectionContainer != null)
            {
                if (_owner.context.view.resultsContainer.getElementIndex(_owner.context.qbSelectionContainer) != -1)
                    _owner.context.view.resultsContainer.removeElement(_owner.context.qbSelectionContainer);
                _owner.context.qbSelectionContainer = null;
            }
        }

        public function clearQBSelection():void
        {
            if (_owner.context.qbSelectionContainer == null) return;
            while (_owner.context.qbSelectionContainer.numElements > 0)
                _owner.context.qbSelectionContainer.removeElement(_owner.context.qbSelectionContainer.getElementAt(0));
        }

        public function addQBHeading(value:String):void
        {
            var heading:HTMLText = new HTMLText();
            heading.percentWidth = 100;
            heading.html = "<h3>" + StringUtil.escapeHTML(value) + "</h3>";
            _owner.context.qbSelectionContainer.addElement(heading);
        }

        public function addQBBreadcrumb():void
        {
            var parts:Array = [];
            if (_owner.context.selectedQBClass != null) parts.push(String(_owner.context.selectedQBClass.className));
            if (_owner.context.selectedQBSubject != null) parts.push(String(_owner.context.selectedQBSubject.subjectName));
            if (_owner.context.selectedQBTopic != null) parts.push(String(_owner.context.selectedQBTopic.topicName));
            var crumb:HTMLText = new HTMLText();
            crumb.percentWidth = 100;
            crumb.html = "<b>" + StringUtil.escapeHTML(parts.join("  ›  ")) + "</b>";
            crumb.className = "qb-selection-breadcrumb";
            _owner.context.qbSelectionContainer.addElement(crumb);
        }

        public function addQBChoices(items:Array, labelField:String, callback:Function):void
        {
            if (items == null) return;
            for each (var item:Object in items)
            {
                var choice:Label = new Label();
                choice.text = String(item[labelField]);
                choice.color = "orange";
                choice.className = "qb-selection-link";
                choice.addEventListener("rollOver", _owner.handleQBChoiceRollOver);
                choice.addEventListener("rollOut", _owner.handleQBChoiceRollOut);
                choice.addEventListener("click", _owner.createQBChoiceHandler(item, callback));
                _owner.context.qbSelectionContainer.addElement(choice);
            }
        }

        public function createQBChoiceHandler(item:Object, callback:Function):Function
        {
            return function(event:Event):void
            {
                if (!_owner.context.requestInProgress) callback(item);
            };
        }

        public function handleQBChoiceRollOver(event:Event):void
        {
            var choice:Label = event.currentTarget as Label;
            if (choice != null) choice.color = "#c46a16";
        }

        public function handleQBChoiceRollOut(event:Event):void
        {
            var choice:Label = event.currentTarget as Label;
            if (choice != null) choice.color = "orange";
        }

        public function selectQBClass(item:Object):void
        {
            _owner.context.selectedQBClass = item;
            _owner.context.selectedQBSubject = null;
            _owner.context.selectedQBTopic = null;
            _owner.clearQBSelection();
            _owner.addQBBreadcrumb();
            _owner.addQBHeading("Choose a subject");
            _owner.addQBChoices(item.subjects as Array, "subjectName", _owner.selectQBSubject);
        }

        public function selectQBSubject(item:Object):void
        {
            _owner.context.selectedQBSubject = item;
            _owner.context.selectedQBTopic = null;
            _owner.renderQBTopicsForCurrentContext();
        }

        public function renderQBTopicsForCurrentContext():void
        {
            _owner.clearQBSelection();
            _owner.addQBBreadcrumb();
            _owner.addQBHeading("Choose a topic");
            _owner.addQBChoices(_owner.context.selectedQBSubject != null ? _owner.context.selectedQBSubject.topics as Array : null,
                         "topicName", _owner.selectQBTopic);
            _owner.addQBBackChoice("Back to subjects", _owner.showQBSubjects);
        }

        public function selectQBTopic(item:Object):void
        {
            _owner.context.selectedQBTopic = item;
            _owner.clearQBSelection();
            _owner.addQBBreadcrumb();
            _owner.addQBHeading("How would you like to continue with " + String(item.topicName) + "?");
            _owner.addQBBackChoice("Learn this topic", _owner.switchToSelectedQBTopic);
            _owner.addQBBackChoice(_owner.context.questionBankProvider == "ncert" ? "Practise NCERT questions" : "Practise Question Bank questions", _owner.startSelectedQBPractice);
            _owner.addQBBackChoice("Back to topics", _owner.renderQBTopicsForCurrentContext);
        }

        public function switchToSelectedQBTopic():void
        {
            if (_owner.context.selectedQBClass == null || _owner.context.selectedQBSubject == null || _owner.context.selectedQBTopic == null) return;
            if (_owner.isSelectedQBTopicCurrent())
            {
                _owner.addContentMessage("You are already learning this topic in the current session.");
                return;
            }
            _owner.showTopicChangeConfirmation(false);
        }

        public function startSelectedQBPractice():void
        {
            if (_owner.context.selectedQBClass == null || _owner.context.selectedQBSubject == null || _owner.context.selectedQBTopic == null) return;
            var input:Object = {
                classId: String(_owner.context.selectedQBClass.classId),
                subjectId: String(_owner.context.selectedQBSubject.subjectId),
                topicId: String(_owner.context.selectedQBTopic.topicId),
                provider: _owner.context.questionBankProvider
            };
            if (!_owner.isSelectedQBTopicCurrent())
            {
                _owner.context.pendingQBPracticeInput = input;
                _owner.showTopicChangeConfirmation(true);
                return;
            }
            _owner.addQBHeading(_owner.context.questionBankProvider == "ncert" ? "Preparing NCERT questions..." : "Preparing publisher questions...");
            _owner.performAction("start_question_bank", input);
        }

        public function isSelectedQBTopicCurrent():Boolean
        {
            if (_owner.context.selectedQBClass == null || _owner.context.selectedQBSubject == null || _owner.context.selectedQBTopic == null)
                return false;

            var currentSubject:String = _owner.normalizeComparableLearningValue(_owner.context.currentLearningSubject);
            var selectedSubject:String = _owner.normalizeComparableLearningValue(String(_owner.context.selectedQBSubject.subjectName));

            // Subject is optional when the learner starts a session from free text.
            // If it was not supplied, use class + normalized topic to identify the
            // existing session instead of treating the QB catalogue subject as a change.
            return _owner.normalizeComparableLearningValue(String(_owner.context.selectedQBClass.className)) ==
                    _owner.normalizeComparableLearningValue(_owner.context.currentLearningGrade) &&
                (currentSubject == "" || selectedSubject == currentSubject) &&
                _owner.normalizeComparableLearningValue(String(_owner.context.selectedQBTopic.topicName)) ==
                    _owner.normalizeComparableLearningValue(_owner.context.currentLearningTopic);
        }

        public function normalizeComparableLearningValue(value:String):String
        {
            var normalized:String = _owner.normalizeQBValue(value).replace(/^class /, "").replace(/s$/, "");
            // "verb form" is the free-text phrasing used by some sessions;
            // the Question Bank catalogue names the same topic "Verbs".
            if (normalized == "verb form" || normalized == "verb forms")
                normalized = "verb";
            if (normalized == "math" || normalized == "maths" || normalized == "mathematic")
                return "mathematics";
            if (normalized == "ev" || normalized == "environmental studies")
                return "evs";
            return normalized;
        }

        public function showTopicChangeConfirmation(startPractice:Boolean):void
        {
            if (_owner.context.topicConfirmationContainer != null) return;
            if (_owner.context.pendingTopicSelection == null)
            {
                _owner.context.pendingTopicSelection = {
                    grade: String(_owner.context.selectedQBClass.className),
                    subject: String(_owner.context.selectedQBSubject.subjectName),
                    topic: String(_owner.context.selectedQBTopic.topicName)
                };
            }
            _owner.context.pendingQBPracticeAfterSession = startPractice;

            _owner.context.topicConfirmationContainer = new Div();
            _owner.context.topicConfirmationContainer.percentWidth = 100;
            _owner.context.topicConfirmationContainer.className = "adaptive-topic-change-confirmation";

            var message:HTMLText = new HTMLText();
            message.percentWidth = 100;
            message.html = "<b>You are changing your learning topic</b><br/>Current: " +
                StringUtil.escapeHTML(_owner.context.currentLearningGrade + " · " + _owner.context.currentLearningSubject + " · " + _owner.context.currentLearningTopic) +
                "<br/>New: " + StringUtil.escapeHTML(
                    String(_owner.context.pendingTopicSelection.grade) + " · " +
                    String(_owner.context.pendingTopicSelection.subject) + " · " +
                    String(_owner.context.pendingTopicSelection.topic)) +
                "<br/><br/>Starting this topic will end your current session. Any unfinished practice, assessment history, feedback and learning progress from this session will be cleared from this page.";
            _owner.context.topicConfirmationContainer.addElement(message);

            var cancel:Button = new Button();
            cancel.text = "Cancel";
            cancel.addEventListener("click", _owner.cancelTopicChange);
            _owner.context.topicConfirmationContainer.addElement(cancel);

            var confirm:Button = new Button();
            confirm.text = "Start New Session";
            confirm.addEventListener("click", _owner.confirmTopicChange);
            _owner.context.topicConfirmationContainer.addElement(confirm);
            _owner.context.view.resultsContainer.addElement(_owner.context.topicConfirmationContainer);
        }

        public function cancelTopicChange(event:Event):void
        {
            if (_owner.context.topicConfirmationContainer != null &&
                _owner.context.view.resultsContainer.getElementIndex(_owner.context.topicConfirmationContainer) != -1)
                _owner.context.view.resultsContainer.removeElement(_owner.context.topicConfirmationContainer);
            _owner.context.topicConfirmationContainer = null;
            _owner.context.pendingTopicSelection = null;
            _owner.context.pendingQBPracticeInput = null;
            _owner.context.pendingQBPracticeAfterSession = false;
        }

        public function confirmTopicChange(event:Event):void
        {
            if (_owner.context.requestInProgress || _owner.context.pendingTopicSelection == null) return;
            if (_owner.context.topicConfirmationContainer != null &&
                _owner.context.view.resultsContainer.getElementIndex(_owner.context.topicConfirmationContainer) != -1)
                _owner.context.view.resultsContainer.removeElement(_owner.context.topicConfirmationContainer);
            _owner.context.topicConfirmationContainer = null;

            _owner.context.pendingTopicChange = true;
            if (_owner.context.sessionId == null || _owner.context.sessionId == "")
            {
                _owner.startNewSessionForPendingTopic();
                return;
            }

            _owner.context.requestInProgress = true;
            _owner.showThinkingIndicator("Ending the previous learning session...");
            _owner.context.sessionLoader = new ServiceLoader();
            _owner.context.sessionLoader.reqMethod = "DELETE";
            _owner.context.sessionLoader.loadJData(
                Config.apiBaseUrl + "adaptive-learning/sessions/" + _owner.context.sessionId,
                _owner.handleSessionEnded,
                ServiceLoader.DATA_TYPE_JSON,
                _owner.handleSessionEndError,
                false
            );
        }

        public function startNewSessionForPendingTopic():void
        {
            var selection:Object = _owner.context.pendingTopicSelection;
            _owner.resetLocalSession();
            _owner.context.view.gradeInput.text = String(selection.grade || "");
            _owner.context.view.subjectInput.text = String(selection.subject || "");
            _owner.context.view.promptInput.text = "I want to learn " + String(selection.topic || "");
            _owner.context.pendingTopicSelection = null;
            _owner.startLearningSession();
        }

        public function addQBBackChoice(value:String, callback:Function):void
        {
            var back:Label = new Label();
            back.text = value;
            back.color = "#080808";
            back.className = "qb-selection-link qb-selection-back";
            back.addEventListener("click", function(event:Event):void
            {
                if (!_owner.context.requestInProgress) callback();
            });
            _owner.context.qbSelectionContainer.addElement(back);
        }

        public function showQBSubjects():void
        {
            _owner.context.selectedQBSubject = null;
            _owner.context.selectedQBTopic = null;
            _owner.clearQBSelection();
            _owner.addQBBreadcrumb();
            _owner.addQBHeading("Choose a subject");
            _owner.addQBChoices(_owner.context.selectedQBClass != null ? _owner.context.selectedQBClass.subjects as Array : null,
                         "subjectName", _owner.selectQBSubject);
        }

    }
}
