import { configProp } from "../../services/configProp.js";

/** Independent assessment verification is controlled in services/configProp.js. */
export function isAdaptiveAssessmentVerificationEnabled() {
  return configProp.adaptiveAssessment.verificationEnabled === true;
}
