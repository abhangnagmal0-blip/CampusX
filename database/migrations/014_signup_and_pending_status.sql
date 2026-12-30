-- 014_signup_and_pending_status.sql
-- Extends institution_memberships.status to allow 'PENDING' (student self-registration
-- awaiting Admin approval) and otp_codes.purpose to allow 'SIGNUP'.
-- Renumbered from 013 in PR #2 to avoid colliding with 013_lock_public_api_roles.sql.

ALTER TABLE institution_memberships
  DROP CONSTRAINT IF EXISTS institution_memberships_status_check;

ALTER TABLE institution_memberships
  ADD CONSTRAINT institution_memberships_status_check
  CHECK (status IN ('PENDING', 'INVITED', 'ACTIVE', 'SUSPENDED', 'LEFT'));

ALTER TABLE otp_codes
  DROP CONSTRAINT IF EXISTS otp_codes_purpose_check;

ALTER TABLE otp_codes
  ADD CONSTRAINT otp_codes_purpose_check
  CHECK (purpose IN ('LOGIN', 'PASSWORD_RESET', 'EMAIL_VERIFY', 'INVITE', 'SIGNUP'));
