-- Batch H: only one waiting claim per delivery step.
-- Run this in the Neon SQL editor BEFORE deploying the matching code.
-- Safe to run more than once. Until it runs, the site works as before: a
-- double tap by a driver can still leave two waiting claims (the PIN limit
-- fix does not need this batch).

-- If a double tap ever left two waiting claims for the same step, keep the
-- oldest and mark the extras declined, so the index below can be created.
UPDATE delivery_claims c
SET status = 'declined',
    dispatcher_note = 'Duplicate of an earlier claim (set aside by batch H)',
    reviewed_at = now()
WHERE c.status = 'pending'
  AND EXISTS (
    SELECT 1 FROM delivery_claims o
    WHERE o.assignment_id = c.assignment_id
      AND o.claim_type = c.claim_type
      AND o.status = 'pending'
      AND (o.created_at, o.id) < (c.created_at, c.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS delivery_claims_one_pending_idx
  ON delivery_claims (assignment_id, claim_type)
  WHERE status = 'pending';
