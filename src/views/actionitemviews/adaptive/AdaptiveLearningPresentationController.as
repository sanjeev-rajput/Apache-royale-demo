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

    public class AdaptiveLearningPresentationController
    {
        protected var _owner:AdaptiveLearningMainController;

        public function AdaptiveLearningPresentationController(owner:AdaptiveLearningMainController)
        {
            _owner = owner;
        }

        public function addActivity(item:Object):void
        {
            if (item == null)
                return;
            var card:AiResponse = new AiResponse();
            card.aiResponse = item;
            _owner.context.view.resultsContainer.addElement(card);
        }

        public function addYouTubeVideo(video:Object):void
        {
            if (video == null || video.videoId == null)
                return;
            var card:YouTubeVideoCard = new YouTubeVideoCard();
            card.video = video;
            _owner.context.view.resultsContainer.addElement(card);
        }

        public function addSectionHeading(value:String):void
        {
            var heading:HTMLText = new HTMLText();
            heading.percentWidth = 100;
            heading.html = "<h3>" + StringUtil.escapeHTML(value) + "</h3>";
            _owner.context.view.resultsContainer.addElement(heading);
        }

        public function addContentMessage(value:String):void
        {
            var label:HTMLText = new HTMLText();
            label.percentWidth = 100;
            label.html = StringUtil.markdownToHtml(_owner.normalizeInlineMathDelimiters(value));
            _owner.context.view.resultsContainer.addElement(label);
            _owner.typesetMathIn(label);
        }

        public function normalizeInlineMathDelimiters(value:String):String
        {
            if (value == null || value == "") return value;
            // The page intentionally excludes single-dollar MathJax delimiters
            // to avoid treating currency as mathematics. Normalize only dollar
            // pairs containing TeX commands, leaving ordinary prices untouched.
            return value.replace(/\$([^$\r\n]*\\[A-Za-z]+[^$\r\n]*)\$/g, "\\($1\\)");
        }

        public function typesetMathIn(label:HTMLText, retryCount:int = 0):void
        {
            if (label == null) return;
            _owner.context.pendingMathLabels.push(label);
            flushMathTypesetting();
        }

        private function flushMathTypesetting():void
        {
            var context:AdaptiveLearningContext = _owner.context;
            if (context.pendingMathLabels.length == 0 || context.mathTypesetInProgress)
                return;

            var browserWindow:Object = (document as Object)["defaultView"];
            if (browserWindow == null) return;

            var mathJax:Object = browserWindow["MathJax"];
            if (mathJax == null || mathJax["typesetPromise"] == null)
            {
                scheduleMathJaxRetry(browserWindow);
                return;
            }

            var targets:Array = [];
            var labelsWithoutElement:Array = [];
            for each (var pendingLabel:HTMLText in context.pendingMathLabels)
            {
                if (pendingLabel != null)
                {
                    var target:Object = (pendingLabel as Object)["element"];
                    if (target != null)
                        targets.push(target);
                    else
                        labelsWithoutElement.push(pendingLabel);
                }
            }

            context.pendingMathLabels = labelsWithoutElement;
            if (targets.length == 0)
            {
                scheduleMathJaxRetry(browserWindow);
                return;
            }

            // Process one batch at a time; labels not yet rendered and messages
            // arriving during typesetting remain queued for the next batch.
            context.mathRetryCount = 0;
            context.mathTypesetInProgress = true;

            try
            {
                var typeset:Function = mathJax["typesetPromise"] as Function;
                var promise:Object = typeset.call(mathJax, targets);
                if (promise != null && promise["then"] != null)
                {
                    var thenHandler:Function = promise["then"] as Function;
                    thenHandler.call(promise, function(result:Object = null):void
                    {
                        context.mathTypesetInProgress = false;
                        flushMathTypesetting();
                    });
                }
                else
                {
                    context.mathTypesetInProgress = false;
                    flushMathTypesetting();
                }

                if (promise != null && promise["catch"] != null)
                {
                    var catchHandler:Function = promise["catch"] as Function;
                    catchHandler.call(promise, function(error:Object):void
                    {
                        context.mathTypesetInProgress = false;
                        trace("MathJax typesetting failed: " + String(error));
                        flushMathTypesetting();
                    });
                }
            }
            catch (error:Error)
            {
                context.mathTypesetInProgress = false;
                trace("MathJax typesetting failed: " + error.message);
                flushMathTypesetting();
            }
        }

        private function scheduleMathJaxRetry(browserWindow:Object):void
        {
            var context:AdaptiveLearningContext = _owner.context;
            if (context.mathRetryTimer != null) return;

            if (context.mathRetryCount >= 30)
            {
                context.pendingMathLabels = [];
                trace("MathJax was not available after 30 checks; pending typesetting was skipped.");
                return;
            }

            var schedule:Function = browserWindow["setTimeout"] as Function;
            if (schedule == null) return;

            context.mathRetryTimer = schedule.call(browserWindow, function():void
            {
                context.mathRetryTimer = null;
                context.mathRetryCount++;
                flushMathTypesetting();
            }, 100);
        }

        public function cancelPendingMathTypesetting():void
        {
            var context:AdaptiveLearningContext = _owner.context;
            if (context.mathRetryTimer != null)
            {
                var browserWindow:Object = (document as Object)["defaultView"];
                if (browserWindow != null && browserWindow["clearTimeout"] != null)
                {
                    var cancel:Function = browserWindow["clearTimeout"] as Function;
                    cancel.call(browserWindow, context.mathRetryTimer);
                }
                context.mathRetryTimer = null;
            }
            context.pendingMathLabels = [];
            context.mathRetryCount = 0;
        }

        public function showThinkingIndicator(message:String):void
        {
            _owner.hideThinkingIndicator();
            _owner.context.thinkingLabel = new BarLoader();
            _owner.context.thinkingLabel.label = message;
            _owner.context.thinkingLabel.showPercentage = "false";
            _owner.context.thinkingLabel.small = "true";
            _owner.context.thinkingLabel.indeterminate = "true";
            _owner.context.view.resultsContainer.addElement(_owner.context.thinkingLabel);
        }

        public function hideThinkingIndicator():void
        {
            if (_owner.context.thinkingLabel != null)
            {
                _owner.context.view.resultsContainer.removeElement(_owner.context.thinkingLabel);
                _owner.context.thinkingLabel = null;
            }
        }

        public function finishRequest():void
        {
            _owner.context.requestInProgress = false;
            _owner.hideThinkingIndicator();
            _owner.context.sessionLoader = null;
        }

        public function clearLearningHistory():void
        {
            cancelPendingMathTypesetting();
            _owner.hideThinkingIndicator();
            while (_owner.context.view.resultsContainer.numElements > 0)
                _owner.context.view.resultsContainer.removeElement(_owner.context.view.resultsContainer.getElementAt(0));
        }

    }
}
