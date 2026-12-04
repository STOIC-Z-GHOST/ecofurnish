"use server";

import { timingSafeEqual } from "crypto";
import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { deliveryClaims } from "@/db/schema";
import { getAssignmentContext, isTokenExpired, NEXT_CLAIM_TYPE, type ClaimType } from "@/lib/driver-portal";
import { haversineDistanceMeters } from "@/lib/haversine";

type Guard =
  | { ok: true; assignment: NonNullable<Awaited<ReturnType<typeof getAssignmentContext>>>["assignment"] }
  | { ok: false; error: string };

// How the delivery PIN is protected from guessing. It's only 6 digits, and
// anyone holding the driver's link can try PINs, so wrong guesses are
// capped: after MAX_PIN_FAILURES wrong tries inside PIN_WINDOW_MS the
// delivery step locks until the window passes. Failed tries are logged as
// delivery_claims rows with status "pin_failed" — deliberately NOT
// "pending", so they never show in the dispatcher's review queue and never
// block a retry. A try that is refused because the step is locked is
// relabelled "pin_blocked" so it doesn't keep the lock alive.
//
// The attempt is written down BEFORE the PIN is checked, and the count
// includes that row. Checking first and logging afterwards let a burst of
// parallel guesses all pass the check (100 simultaneous guesses were all
// evaluated); logging first means at most MAX_PIN_FAILURES of them can. A
// burst of more than MAX_PIN_FAILURES at once is refused without checking
// any of its PINs, and it doesn't start a lock, since those rows are
// relabelled. Only the tries that were really checked count.
const MAX_PIN_FAILURES = 5;
const PIN_WINDOW_MS = 30 * 60 * 1000;

function pinsMatch(entered: string, actual: string): boolean {
  const a = Buffer.from(entered, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

const ALREADY_SUBMITTED = "Already submitted, waiting for dispatcher review.";

// Postgres error 23505 = unique violation. Raised when two taps try to leave
// a waiting claim for the same step, once batch H's index is in place. The
// driver wraps database errors, so look one level down as well.
function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// Coordinates come straight from the browser (or from anyone calling this
// action directly). Anything that isn't a real lat/lng would otherwise
// throw on .toFixed() or be rejected by the database as a 500.
function isValidCoordinate(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

async function guardSubmission(token: string, expectedType: ClaimType): Promise<Guard> {
  const context = await getAssignmentContext(token);
  if (!context) return { ok: false, error: "This delivery link isn't valid." };
  const { assignment, order } = context;

  if (assignment.status !== "active") {
    return { ok: false, error: "This delivery is no longer active." };
  }
  if (isTokenExpired(assignment)) {
    return { ok: false, error: "This delivery link has expired." };
  }
  if (NEXT_CLAIM_TYPE[order.status] !== expectedType) {
    return { ok: false, error: "This step isn't available right now, try refreshing the page." };
  }

  const [existingPending] = await db
    .select()
    .from(deliveryClaims)
    .where(
      and(
        eq(deliveryClaims.assignmentId, assignment.id),
        eq(deliveryClaims.claimType, expectedType),
        eq(deliveryClaims.status, "pending")
      )
    )
    .limit(1);
  if (existingPending) {
    return { ok: false, error: ALREADY_SUBMITTED };
  }

  return { ok: true, assignment };
}

export async function submitStartedDriving(token: string) {
  const guard = await guardSubmission(token, "started_driving");
  if (!guard.ok) return { success: false as const, error: guard.error };

  // The check in guardSubmission can't stop two taps that arrive together, so
  // the insert itself refuses a second waiting claim (batch H's index).
  const inserted = await db
    .insert(deliveryClaims)
    .values({ assignmentId: guard.assignment.id, claimType: "started_driving" })
    .onConflictDoNothing()
    .returning({ id: deliveryClaims.id });
  if (inserted.length === 0) return { success: false as const, error: ALREADY_SUBMITTED };

  revalidatePath(`/driver/${token}`);
  return { success: true as const };
}

export async function submitNearDestination(token: string, lat: number, lng: number) {
  const guard = await guardSubmission(token, "near_destination");
  if (!guard.ok) return { success: false as const, error: guard.error };
  if (!isValidCoordinate(lat, lng)) {
    return { success: false as const, error: "We couldn't read your location, please try again." };
  }

  const distanceMeters = haversineDistanceMeters(
    lat,
    lng,
    parseFloat(guard.assignment.deliveryLat),
    parseFloat(guard.assignment.deliveryLng)
  );

  const inserted = await db
    .insert(deliveryClaims)
    .values({
      assignmentId: guard.assignment.id,
      claimType: "near_destination",
      driverLat: lat.toFixed(6),
      driverLng: lng.toFixed(6),
      distanceMeters: distanceMeters.toFixed(1),
    })
    .onConflictDoNothing()
    .returning({ id: deliveryClaims.id });
  if (inserted.length === 0) return { success: false as const, error: ALREADY_SUBMITTED };

  revalidatePath(`/driver/${token}`);
  return { success: true as const };
}

export async function submitDelivered(token: string, lat: number, lng: number, pin: string) {
  const guard = await guardSubmission(token, "delivered");
  if (!guard.ok) return { success: false as const, error: guard.error };
  if (!isValidCoordinate(lat, lng) || typeof pin !== "string") {
    return { success: false as const, error: "We couldn't read your location, please try again." };
  }
  const entered = pin.trim();

  // 1. Write the attempt down first, as a failed one. If the PIN turns out
  //    to be right, this same row becomes the claim in step 4.
  const [attempt] = await db
    .insert(deliveryClaims)
    .values({
      assignmentId: guard.assignment.id,
      claimType: "delivered",
      status: "pin_failed",
      pinEntered: entered.slice(0, 12),
      pinMatched: false,
    })
    .returning({ id: deliveryClaims.id });

  // 2. Count the recent failed tries, this one included. The sixth and later
  //    tries inside the window are refused without the PIN being looked at.
  const since = new Date(Date.now() - PIN_WINDOW_MS);
  const recent = await db
    .select({ id: deliveryClaims.id })
    .from(deliveryClaims)
    .where(
      and(
        eq(deliveryClaims.assignmentId, guard.assignment.id),
        eq(deliveryClaims.claimType, "delivered"),
        eq(deliveryClaims.status, "pin_failed"),
        gte(deliveryClaims.createdAt, since)
      )
    )
    .limit(MAX_PIN_FAILURES + 1);
  if (recent.length > MAX_PIN_FAILURES) {
    await db.update(deliveryClaims).set({ status: "pin_blocked" }).where(eq(deliveryClaims.id, attempt.id));
    return {
      success: false as const,
      error: "Too many incorrect PIN attempts. Please wait 30 minutes and try again, or contact your dispatcher.",
    };
  }

  // 3. A wrong PIN never creates a claim: the row stays a failed try and the
  //    driver is told to try again, so a typo is not a dead end.
  if (!pinsMatch(entered, guard.assignment.buyerPin)) {
    return {
      success: false as const,
      error: "That PIN doesn't match, please double check with the customer.",
    };
  }

  // 4. Right PIN: the attempt row becomes the waiting claim. If another tap
  //    already left one, the unique index refuses this and the row is set aside.
  const distanceMeters = haversineDistanceMeters(
    lat,
    lng,
    parseFloat(guard.assignment.deliveryLat),
    parseFloat(guard.assignment.deliveryLng)
  );
  try {
    await db
      .update(deliveryClaims)
      .set({
        status: "pending",
        driverLat: lat.toFixed(6),
        driverLng: lng.toFixed(6),
        distanceMeters: distanceMeters.toFixed(1),
        pinEntered: entered,
        pinMatched: true,
      })
      .where(eq(deliveryClaims.id, attempt.id));
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await db.update(deliveryClaims).set({ status: "pin_blocked" }).where(eq(deliveryClaims.id, attempt.id));
    return { success: false as const, error: ALREADY_SUBMITTED };
  }

  revalidatePath(`/driver/${token}`);
  return { success: true as const };
}
