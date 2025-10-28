-- Migration: 0003_orders_payouts
-- Creates orders, order_items, and payouts tables

CREATE TABLE IF NOT EXISTS orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id              TEXT NOT NULL,
  merchant_id              UUID NOT NULL REFERENCES merchants (id) ON DELETE RESTRICT,
  stripe_payment_intent_id TEXT,
  stripe_checkout_session_id TEXT,
  status                   TEXT NOT NULL DEFAULT 'pending',
  total_in_cents           INTEGER NOT NULL,
  platform_fee_in_cents    INTEGER NOT NULL,
  seller_payout_in_cents   INTEGER NOT NULL,
  currency                 TEXT NOT NULL DEFAULT 'usd',
  shipping_address         JSONB,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT orders_stripe_pi_unique  UNIQUE (stripe_payment_intent_id),
  CONSTRAINT orders_status_valid      CHECK (
    status IN ('pending', 'paid', 'shipped', 'delivered', 'refunded')
  ),
  CONSTRAINT orders_total_positive    CHECK (total_in_cents > 0),
  CONSTRAINT orders_fee_non_negative  CHECK (platform_fee_in_cents >= 0),
  CONSTRAINT orders_payout_non_negative CHECK (seller_payout_in_cents >= 0),
  CONSTRAINT orders_amounts_sum       CHECK (
    platform_fee_in_cents + seller_payout_in_cents <= total_in_cents
  )
);

CREATE INDEX idx_orders_customer_id  ON orders (customer_id);
CREATE INDEX idx_orders_merchant_id  ON orders (merchant_id);
CREATE INDEX idx_orders_status       ON orders (status);
CREATE INDEX idx_orders_created_at   ON orders (created_at DESC);
CREATE INDEX idx_orders_stripe_pi    ON orders (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

CREATE TRIGGER orders_set_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS order_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  variant_id          UUID NOT NULL REFERENCES variants (id) ON DELETE RESTRICT,
  quantity            INTEGER NOT NULL,
  unit_price_in_cents INTEGER NOT NULL,
  total_in_cents      INTEGER NOT NULL,

  CONSTRAINT order_items_quantity_positive    CHECK (quantity > 0),
  CONSTRAINT order_items_unit_price_positive  CHECK (unit_price_in_cents > 0),
  CONSTRAINT order_items_total_matches        CHECK (
    total_in_cents = quantity * unit_price_in_cents
  )
);

CREATE INDEX idx_order_items_order_id   ON order_items (order_id);
CREATE INDEX idx_order_items_variant_id ON order_items (variant_id);

CREATE TABLE IF NOT EXISTS payouts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id       UUID NOT NULL REFERENCES merchants (id) ON DELETE RESTRICT,
  order_id          UUID NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  stripe_transfer_id TEXT,
  amount_in_cents   INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'usd',
  status            TEXT NOT NULL DEFAULT 'pending',
  failure_reason    TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT payouts_status_valid        CHECK (
    status IN ('pending', 'completed', 'failed')
  ),
  CONSTRAINT payouts_amount_positive     CHECK (amount_in_cents > 0),
  CONSTRAINT payouts_failure_reason_set  CHECK (
    status != 'failed' OR failure_reason IS NOT NULL
  )
);

CREATE INDEX idx_payouts_merchant_id      ON payouts (merchant_id);
CREATE INDEX idx_payouts_order_id         ON payouts (order_id);
CREATE INDEX idx_payouts_status           ON payouts (status);
CREATE INDEX idx_payouts_stripe_transfer  ON payouts (stripe_transfer_id)
  WHERE stripe_transfer_id IS NOT NULL;
CREATE INDEX idx_payouts_created_at       ON payouts (created_at DESC);
