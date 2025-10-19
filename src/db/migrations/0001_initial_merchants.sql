-- Migration: 0001_initial_merchants
-- Creates the merchants table with Stripe Connect fields

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS merchants (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      TEXT NOT NULL,
  slug                      TEXT NOT NULL,
  email                     TEXT NOT NULL,
  stripe_account_id         TEXT,
  stripe_onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE,
  avatar_url                TEXT,
  bio                       TEXT,
  commission_rate           NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT merchants_slug_unique  UNIQUE (slug),
  CONSTRAINT merchants_email_unique UNIQUE (email),
  CONSTRAINT commission_rate_range  CHECK (commission_rate >= 0 AND commission_rate <= 100)
);

CREATE INDEX idx_merchants_slug        ON merchants (slug);
CREATE INDEX idx_merchants_email       ON merchants (email);
CREATE INDEX idx_merchants_stripe_acct ON merchants (stripe_account_id) WHERE stripe_account_id IS NOT NULL;
CREATE INDEX idx_merchants_created_at  ON merchants (created_at DESC);

-- Automatically update updated_at on row changes
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER merchants_set_updated_at
  BEFORE UPDATE ON merchants
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
