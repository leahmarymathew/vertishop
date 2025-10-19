-- Migration: 0002_products_catalog
-- Creates products, variants, and videos tables

CREATE TABLE IF NOT EXISTS products (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id    UUID NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT,
  video_url      TEXT NOT NULL,
  thumbnail_url  TEXT,
  category       TEXT,
  tags           TEXT[],
  is_published   BOOLEAN NOT NULL DEFAULT FALSE,
  view_count     INTEGER NOT NULL DEFAULT 0,
  like_count     INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT view_count_non_negative CHECK (view_count >= 0),
  CONSTRAINT like_count_non_negative CHECK (like_count >= 0)
);

CREATE INDEX idx_products_merchant_id  ON products (merchant_id);
CREATE INDEX idx_products_is_published ON products (is_published) WHERE is_published = TRUE;
CREATE INDEX idx_products_category     ON products (category) WHERE category IS NOT NULL;
CREATE INDEX idx_products_created_at   ON products (created_at DESC);
CREATE INDEX idx_products_tags         ON products USING GIN (tags) WHERE tags IS NOT NULL;

CREATE TRIGGER products_set_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS variants (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id               UUID NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku                      TEXT NOT NULL,
  label                    TEXT NOT NULL,
  price_in_cents           INTEGER NOT NULL,
  compare_at_price_in_cents INTEGER,
  inventory_count          INTEGER NOT NULL DEFAULT 0,
  attributes               JSONB,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT variants_sku_unique          UNIQUE (sku),
  CONSTRAINT price_positive               CHECK (price_in_cents > 0),
  CONSTRAINT inventory_non_negative       CHECK (inventory_count >= 0),
  CONSTRAINT compare_price_greater        CHECK (
    compare_at_price_in_cents IS NULL OR compare_at_price_in_cents > price_in_cents
  )
);

CREATE INDEX idx_variants_product_id ON variants (product_id);
CREATE INDEX idx_variants_sku        ON variants (sku);
CREATE INDEX idx_variants_attributes ON variants USING GIN (attributes) WHERE attributes IS NOT NULL;

CREATE TABLE IF NOT EXISTS videos (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    UUID REFERENCES products (id) ON DELETE SET NULL,
  merchant_id   UUID NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
  title         TEXT,
  video_url     TEXT NOT NULL,
  thumbnail_url TEXT,
  duration      INTEGER,
  aspect_ratio  TEXT NOT NULL DEFAULT '9:16',
  view_count    INTEGER NOT NULL DEFAULT 0,
  like_count    INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT video_view_count_non_negative CHECK (view_count >= 0),
  CONSTRAINT video_like_count_non_negative CHECK (like_count >= 0),
  CONSTRAINT video_duration_positive       CHECK (duration IS NULL OR duration > 0)
);

CREATE INDEX idx_videos_merchant_id ON videos (merchant_id);
CREATE INDEX idx_videos_product_id  ON videos (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX idx_videos_is_active   ON videos (is_active, sort_order) WHERE is_active = TRUE;
CREATE INDEX idx_videos_created_at  ON videos (created_at DESC);
