import test from "node:test";
import assert from "node:assert/strict";
import {
  reserveAdaptiveAttempt,
  isAdaptiveAttemptReservationCurrent,
  releaseAdaptiveAttemptReservation
} from "../adaptive/assessment/adaptiveAttemptReservation.js";

 test("assessment start reservation blocks overlapping assessment starts", () => {
  const session = { activeAttempt: null };
  const reservation = reserveAdaptiveAttempt(session);

  assert.equal(session.activeAttempt.source, "pending");
  assert.equal(isAdaptiveAttemptReservationCurrent(session, reservation), true);
  assert.throws(
    () => reserveAdaptiveAttempt(session),
    error => error.code === "ADAPTIVE_ATTEMPT_ACTIVE" && error.statusCode === 409
  );
});

test("a stale reservation cannot release a newer active attempt", () => {
  const session = { activeAttempt: null };
  const first = reserveAdaptiveAttempt(session);
  releaseAdaptiveAttemptReservation(session, first);
  const second = reserveAdaptiveAttempt(session);

  assert.equal(releaseAdaptiveAttemptReservation(session, first), false);
  assert.equal(isAdaptiveAttemptReservationCurrent(session, second), true);
  assert.equal(releaseAdaptiveAttemptReservation(session, second), true);
  assert.equal(session.activeAttempt, null);
});
