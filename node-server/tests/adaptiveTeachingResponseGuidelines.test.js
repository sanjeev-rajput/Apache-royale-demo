import test from "node:test";
import assert from "node:assert/strict";
import { loadInstructionsForCatalogueResults } from "../agent/agentConfigLoader.js";

test("loads SME teaching-response coverage rules from the selected profile", async () => {
  const guidance = await loadInstructionsForCatalogueResults([
    { instructionProfileId: "english_middle_practice" }
  ]);

  assert.match(guidance, /Teaching response guidelines:/);
  assert.match(guidance, /complete question-level evidence/);
  assert.match(guidance, /every answered-but-incorrect question/);
  assert.match(guidance, /Group questions that reveal the same underlying concept/);
  assert.match(guidance, /targeted practice/);
  assert.doesNotMatch(guidance, /english_early_practice/);
});

test("does not merge instructions from unrelated profiles", async () => {
  const guidance = await loadInstructionsForCatalogueResults([
    { instructionProfileId: "math_middle_instruction" }
  ]);

  assert.match(guidance, /math_middle_instruction/);
  assert.match(guidance, /every answered-but-incorrect question/);
  assert.doesNotMatch(guidance, /english_middle_practice/);
});
