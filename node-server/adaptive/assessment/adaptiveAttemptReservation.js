import { randomUUID } from "node:crypto";

/**
 * Synchronously reserves the single assessment slot for a learner session.
 * The reservation is written before any asynchronous assessment work begins.
 */
export function reserveAdaptiveAttempt(session) {
  if (session.activeAttempt) {
    const error = new Error("Submit or finish your current practice before starting another assessment.");
    error.statusCode = 409;
    error.code = "ADAPTIVE_ATTEMPT_ACTIVE";
    throw error;
  }

  const reservation = {
    source: "pending",
    reservationId: randomUUID()
  };
  session.activeAttempt = reservation;
  return reservation;
}

export function isAdaptiveAttemptReservationCurrent(session, reservation) {
  return Boolean(
    session &&
    reservation?.reservationId &&
    session.activeAttempt?.source === "pending" &&
    session.activeAttempt.reservationId === reservation.reservationId
  );
}

export function releaseAdaptiveAttemptReservation(session, reservation) {
  if (isAdaptiveAttemptReservationCurrent(session, reservation)) {
    session.activeAttempt = null;
    return true;
  }
  return false;
}
