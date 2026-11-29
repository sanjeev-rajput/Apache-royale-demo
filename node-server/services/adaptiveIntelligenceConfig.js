import { configProp } from "./configProp.js";

/** Controls only the optional post-assessment Adaptive Intelligence response. */
export function isAdaptiveIntelligenceEnabled() {
  return configProp.adaptiveIntelligence.enabled === true;
}
