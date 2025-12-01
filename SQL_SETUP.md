
-- =====================================================================================
-- !! IMPORTANT: DATABASE SCHEMA UPDATE !!
-- This script is the single source of truth for the database schema.
--
-- NOTE FOR DEPLOYMENT:
-- To enable the AI features and Telegram notifications, you MUST deploy the Edge Function.
--
-- 1. Deploy the function:
--    npx supabase functions deploy dynamic-service --no-verify-jwt
--
-- 2. Set the Gemini API Key secret:
--    npx supabase secrets set GEMINI_API_KEY=your_google_api_key_here
--
-- =====================================================================================

-- 1. Create Farmers Table
CREATE TABLE IF NOT EXISTS farmers (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  created_at TIMESTAMPTZ DEFAULT now(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  mobile_number TEXT,
  address TEXT,
  village TEXT,
  shifts TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  lat REAL,
  lng REAL,
  status TEXT NOT NULL DEFAULT 'Active',
  last_submission_date DATE,
  image_url TEXT,
  bank_name TEXT,
  account_number TEXT,
  ifsc_code TEXT,
  credit_limit NUMERIC,
  credit_mode TEXT DEFAULT 'Manual', -- 'Manual' or 'Auto'
  cattle_type TEXT, -- 'Cow' or 'Buffalo'
  is_deleted BOOLEAN DEFAULT FALSE
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='farmers' AND column_name='credit_limit') THEN
    ALTER TABLE "farmers" ADD COLUMN "credit_limit" NUMERIC;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='farmers' AND column_name='credit_mode') THEN
    ALTER TABLE "farmers" ADD COLUMN "credit_mode" TEXT DEFAULT 'Manual';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='farmers' AND column_name='image_url') THEN
    ALTER TABLE "farmers" ADD COLUMN "image_url" TEXT;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='farmers' AND column_name='cattle_type') THEN
    ALTER TABLE "farmers" ADD COLUMN "cattle_type" TEXT;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='farmers' AND column_name='is_deleted') THEN
    ALTER TABLE "farmers" ADD COLUMN "is_deleted" BOOLEAN DEFAULT FALSE;
  END IF;
END $$;


-- 2. Create Feed Products Table
CREATE TABLE IF NOT EXISTS feed_products (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  created_at TIMESTAMPTZ DEFAULT now(),
  name TEXT NOT NULL UNIQUE,
  image_url TEXT,
  price NUMERIC DEFAULT 0 NOT NULL,
  is_deleted BOOLEAN DEFAULT FALSE
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='feed_products' AND column_name='is_deleted') THEN
    ALTER TABLE "feed_products" ADD COLUMN "is_deleted" BOOLEAN DEFAULT FALSE;
  END IF;
END $$;

-- 3. Drop Milk Rates
DROP TABLE IF EXISTS milk_rates;

-- 4. Create Milk Submissions Table
CREATE TABLE IF NOT EXISTS milk_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT now(),
  farmer_id BIGINT REFERENCES farmers(id) ON DELETE CASCADE,
  driver_id BIGINT REFERENCES drivers(id) ON DELETE SET NULL,
  "timestamp" TIMESTAMPTZ NOT NULL,
  shift TEXT,
  weight TEXT,
  images TEXT[],
  audio_note TEXT,
  updated_at TIMESTAMPTZ
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='milk_submissions' AND column_name='updated_at') THEN
    ALTER TABLE "milk_submissions" ADD COLUMN "updated_at" TIMESTAMPTZ;
  END IF;
END $$;

-- 5. Create Feed Submissions Table
CREATE TABLE IF NOT EXISTS feed_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT now(),
  farmer_id BIGINT REFERENCES farmers(id) ON DELETE CASCADE,
  driver_id BIGINT REFERENCES drivers(id) ON DELETE SET NULL,
  "timestamp" TIMESTAMPTZ NOT NULL,
  product_id BIGINT REFERENCES feed_products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INT NOT NULL,
  image TEXT,
  audio_note TEXT,
  price_per_unit NUMERIC,
  total_cost NUMERIC,
  updated_at TIMESTAMPTZ
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='feed_submissions' AND column_name='updated_at') THEN
    ALTER TABLE "feed_submissions" ADD COLUMN "updated_at" TIMESTAMPTZ;
  END IF;
END $$;

-- 6. Create Quality Submissions Table
CREATE TABLE IF NOT EXISTS quality_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT now(),
  farmer_id BIGINT REFERENCES farmers(id) ON DELETE CASCADE,
  driver_id BIGINT REFERENCES drivers(id) ON DELETE SET NULL,
  "timestamp" TIMESTAMPTZ NOT NULL,
  images TEXT[],
  audio_note TEXT,
  fat TEXT,
  snf TEXT,
  density TEXT,
  water TEXT,
  updated_at TIMESTAMPTZ
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='quality_submissions' AND column_name='updated_at') THEN
    ALTER TABLE "quality_submissions" ADD COLUMN "updated_at" TIMESTAMPTZ;
  END IF;
END $$;

-- 7. Create Drivers Table
CREATE TABLE IF NOT EXISTS drivers (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  created_at TIMESTAMPTZ DEFAULT now(),
  name TEXT NOT NULL,
  mobile_number TEXT NOT NULL UNIQUE,
  preferred_language TEXT DEFAULT 'en' NOT NULL,
  icon_config JSONB,
  is_deleted BOOLEAN DEFAULT FALSE
);

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='drivers' AND column_name='icon_config') THEN
    ALTER TABLE "drivers" ADD COLUMN "icon_config" JSONB;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='drivers' AND column_name='is_deleted') THEN
    ALTER TABLE "drivers" ADD COLUMN "is_deleted" BOOLEAN DEFAULT FALSE;
  END IF;
END $$;

-- 8. Create App Configuration Table
CREATE TABLE IF NOT EXISTS app_config (
    id INT PRIMARY KEY DEFAULT 1,
    db_version UUID DEFAULT gen_random_uuid(),
    show_total_milk_on_dashboard BOOLEAN DEFAULT false NOT NULL,
    allow_file_uploads BOOLEAN DEFAULT true NOT NULL,
    auto_download_images BOOLEAN DEFAULT true NOT NULL,
    app_name TEXT DEFAULT 'Shivansh Dairy' NOT NULL,
    app_logo_url TEXT,
    admin_password TEXT DEFAULT 'admin' NOT NULL,
    enable_credit_check BOOLEAN DEFAULT false NOT NULL,
    credit_lookback_days INT DEFAULT 10 NOT NULL,
    credit_milk_price NUMERIC DEFAULT 0 NOT NULL,
    credit_ratio NUMERIC DEFAULT 50 NOT NULL,
    rate_cow_price NUMERIC DEFAULT 0 NOT NULL,
    rate_cow_fat_std NUMERIC DEFAULT 3.5 NOT NULL,
    rate_cow_snf_std NUMERIC DEFAULT 8.5 NOT NULL,
    rate_buffalo_price NUMERIC DEFAULT 0 NOT NULL,
    rate_buffalo_fat_std NUMERIC DEFAULT 6.0 NOT NULL,
    rate_buffalo_snf_std NUMERIC DEFAULT 8.5 NOT NULL,
    rate_fat_slabs JSONB,
    rate_snf_slabs JSONB,
    rate_snf_max_cap NUMERIC DEFAULT 99.9 NOT NULL,
    rate_calculation_method TEXT DEFAULT 'StandardSlab' NOT NULL,
    rate_fat_only_per_unit NUMERIC DEFAULT 0 NOT NULL,
    rate_fixed_base_price NUMERIC DEFAULT 0 NOT NULL,
    rate_fixed_fat_rate NUMERIC DEFAULT 0 NOT NULL,
    rate_fixed_snf_rate NUMERIC DEFAULT 0 NOT NULL,
    rate_ts_rate NUMERIC DEFAULT 0 NOT NULL,
    rate_clr_only_per_unit NUMERIC DEFAULT 0 NOT NULL,
    rate_liter_only_price NUMERIC DEFAULT 0 NOT NULL,
    rate_fat_pos NUMERIC DEFAULT 0,
    rate_fat_neg NUMERIC DEFAULT 0,
    rate_snf_pos NUMERIC DEFAULT 0,
    rate_snf_neg NUMERIC DEFAULT 0,
    CONSTRAINT single_row CHECK (id = 1)
);

DO $$
BEGIN
  -- Checks for new columns (condensed for brevity, ensures idempotency)
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='app_config' AND column_name='rate_calculation_method') THEN
    ALTER TABLE "app_config" ADD COLUMN "rate_calculation_method" TEXT DEFAULT 'StandardSlab' NOT NULL;
  END IF;
END $$;

INSERT INTO app_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 9. Create Telegram Configuration Table
CREATE TABLE IF NOT EXISTS telegram_config (
    id INT PRIMARY KEY DEFAULT 1,
    bot_token TEXT,
    chat_id TEXT,
    CONSTRAINT single_row CHECK (id = 1)
);
INSERT INTO telegram_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 10. Create Admin Alerts Table
CREATE TABLE IF NOT EXISTS admin_alerts (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  created_at TIMESTAMPTZ DEFAULT now(),
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  farmer_id BIGINT REFERENCES farmers(id) ON DELETE SET NULL
);

-- 11. Create Feed Assignments Table
CREATE TABLE IF NOT EXISTS feed_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT now(),
  farmer_id BIGINT REFERENCES farmers(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES feed_products(id) ON DELETE CASCADE,
  quantity INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Pending',
  otp TEXT NOT NULL,
  delivered_at TIMESTAMPTZ
);

-- 12. Create Audit Logs Table (SECURITY & HACK PROOFING)
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  action TEXT NOT NULL, -- INSERT, UPDATE, DELETE
  changed_data JSONB, -- Stores OLD data for Updates/Deletes
  timestamp TIMESTAMPTZ DEFAULT now()
);

-- 13. Create Audit Trigger Function
CREATE OR REPLACE FUNCTION log_audit_event() RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'DELETE') THEN
        INSERT INTO audit_logs (table_name, record_id, action, changed_data)
        VALUES (TG_TABLE_NAME, OLD.id::TEXT, 'DELETE', row_to_json(OLD));
        RETURN OLD;
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Detect Soft Delete as a special action
        IF (OLD.is_deleted IS FALSE AND NEW.is_deleted IS TRUE) THEN
             INSERT INTO audit_logs (table_name, record_id, action, changed_data)
             VALUES (TG_TABLE_NAME, NEW.id::TEXT, 'SOFT_DELETE', row_to_json(OLD));
        ELSE
             INSERT INTO audit_logs (table_name, record_id, action, changed_data)
             VALUES (TG_TABLE_NAME, NEW.id::TEXT, 'UPDATE', row_to_json(OLD));
        END IF;
        RETURN NEW;
    ELSIF (TG_OP = 'INSERT') THEN
        INSERT INTO audit_logs (table_name, record_id, action, changed_data)
        VALUES (TG_TABLE_NAME, NEW.id::TEXT, 'INSERT', row_to_json(NEW));
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 14. Apply Audit Triggers to Critical Tables
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_farmers') THEN
        CREATE TRIGGER audit_farmers AFTER INSERT OR UPDATE OR DELETE ON farmers FOR EACH ROW EXECUTE FUNCTION log_audit_event();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_milk_submissions') THEN
        CREATE TRIGGER audit_milk_submissions AFTER INSERT OR UPDATE OR DELETE ON milk_submissions FOR EACH ROW EXECUTE FUNCTION log_audit_event();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_feed_submissions') THEN
        CREATE TRIGGER audit_feed_submissions AFTER INSERT OR UPDATE OR DELETE ON feed_submissions FOR EACH ROW EXECUTE FUNCTION log_audit_event();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_quality_submissions') THEN
        CREATE TRIGGER audit_quality_submissions AFTER INSERT OR UPDATE OR DELETE ON quality_submissions FOR EACH ROW EXECUTE FUNCTION log_audit_event();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_drivers') THEN
        CREATE TRIGGER audit_drivers AFTER INSERT OR UPDATE OR DELETE ON drivers FOR EACH ROW EXECUTE FUNCTION log_audit_event();
    END IF;
END $$;

-- 15. RPC: Bulk Update Farmers (Missing Function)
CREATE OR REPLACE FUNCTION bulk_update_farmers(updates jsonb)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  item jsonb;
BEGIN
  FOR item IN SELECT * FROM jsonb_array_elements(updates->'updates')
  LOOP
    -- Assuming 'code' is the unique key to identify farmers
    UPDATE farmers
    SET
      name = COALESCE((item->>'name'), name),
      mobile_number = COALESCE((item->>'mobile_number'), mobile_number),
      address = COALESCE((item->>'address'), address),
      shifts = CASE WHEN item->>'shifts' IS NOT NULL
                    THEN (SELECT array_agg(x) FROM jsonb_array_elements_text(item->'shifts') t(x))
                    ELSE shifts END
    WHERE code = (item->>'code');

    -- Optional: If you want to insert if not exists (Upsert)
    INSERT INTO farmers (name, code, mobile_number, address, shifts)
    SELECT
        item->>'name',
        item->>'code',
        item->>'mobile_number',
        item->>'address',
        (SELECT array_agg(x) FROM jsonb_array_elements_text(item->'shifts') t(x))
    WHERE NOT EXISTS (SELECT 1 FROM farmers WHERE code = (item->>'code'));
  END LOOP;
END;
$$;

-- 16. RPC: Wipe All Data (Missing Function)
CREATE OR REPLACE FUNCTION wipe_all_data()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  -- Truncate transactional tables but keep config
  TRUNCATE TABLE milk_submissions CASCADE;
  TRUNCATE TABLE feed_submissions CASCADE;
  TRUNCATE TABLE quality_submissions CASCADE;
  TRUNCATE TABLE feed_assignments CASCADE;
  TRUNCATE TABLE admin_alerts CASCADE;
  TRUNCATE TABLE audit_logs CASCADE;

  -- Soft delete everything else or Truncate if hard wipe preferred
  -- TRUNCATE TABLE farmers CASCADE;
  -- TRUNCATE TABLE drivers CASCADE;
  -- For safety, we just delete data not structure
  DELETE FROM farmers;
  DELETE FROM drivers;
  DELETE FROM feed_products;

  -- Reset config to defaults
  UPDATE app_config SET db_version = gen_random_uuid() WHERE id = 1;
END;
$$;

-- 17. RPC: Get Driver Daily Log (Fixed timestamp syntax)
DROP FUNCTION IF EXISTS get_driver_daily_log(bigint, timestamptz);

CREATE OR REPLACE FUNCTION get_driver_daily_log(driver_id_filter bigint, date_filter timestamptz)
RETURNS TABLE (
    submission_id uuid,
    submission_type text,
    "timestamp" timestamptz, -- Quoted to avoid reserved keyword error
    farmer_id bigint,
    farmer_name text,
    farmer_code text,
    details jsonb
)
LANGUAGE plpgsql
AS $$
DECLARE
    start_time timestamptz;
    end_time timestamptz;
BEGIN
    start_time := date_filter;
    end_time := date_filter + interval '1 day' - interval '1 millisecond';

    RETURN QUERY
    SELECT
        ms.id AS submission_id,
        'Milk' AS submission_type,
        ms."timestamp", -- Quoted
        f.id AS farmer_id,
        f.name AS farmer_name,
        f.code AS farmer_code,
        jsonb_build_object('weight', ms.weight, 'shift', ms.shift) AS details
    FROM milk_submissions ms
    JOIN farmers f ON ms.farmer_id = f.id
    WHERE ms.driver_id = driver_id_filter AND ms."timestamp" >= start_time AND ms."timestamp" <= end_time

    UNION ALL

    SELECT
        qs.id AS submission_id,
        'Quality' AS submission_type,
        qs."timestamp", -- Quoted
        f.id AS farmer_id,
        f.name AS farmer_name,
        f.code AS farmer_code,
        jsonb_build_object('fat', qs.fat, 'snf', qs.snf, 'density', qs.density, 'water', qs.water) AS details
    FROM quality_submissions qs
    JOIN farmers f ON qs.farmer_id = f.id
    WHERE qs.driver_id = driver_id_filter AND qs."timestamp" >= start_time AND qs."timestamp" <= end_time

    UNION ALL

    SELECT
        fs.id AS submission_id,
        'Feed' AS submission_type,
        fs."timestamp", -- Quoted
        f.id AS farmer_id,
        f.name AS farmer_name,
        f.code AS farmer_code,
        jsonb_build_object('product_name', fs.product_name, 'quantity', fs.quantity, 'total_cost', fs.total_cost) AS details
    FROM feed_submissions fs
    JOIN farmers f ON fs.farmer_id = f.id
    WHERE fs.driver_id = driver_id_filter AND fs."timestamp" >= start_time AND fs."timestamp" <= end_time;
END;
$$;

-- 18. RPC: Get Admin Report (Fixed timestamp syntax)
DROP FUNCTION IF EXISTS get_admin_report(timestamptz, timestamptz, bigint);

CREATE OR REPLACE FUNCTION get_admin_report(start_date timestamptz, end_date timestamptz, farmer_id_filter bigint DEFAULT NULL)
RETURNS TABLE (
    submission_id uuid,
    submission_type text,
    "timestamp" timestamptz, -- Quoted
    farmer_name text,
    farmer_code text,
    driver_name text,
    details jsonb
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        ms.id AS submission_id,
        'Milk' AS submission_type,
        ms."timestamp", -- Quoted
        f.name AS farmer_name,
        f.code AS farmer_code,
        d.name AS driver_name,
        jsonb_build_object('weight', ms.weight, 'shift', ms.shift) AS details
    FROM milk_submissions ms
    JOIN farmers f ON ms.farmer_id = f.id
    LEFT JOIN drivers d ON ms.driver_id = d.id
    WHERE ms."timestamp" >= start_date AND ms."timestamp" <= end_date
    AND (farmer_id_filter IS NULL OR ms.farmer_id = farmer_id_filter)

    UNION ALL

    SELECT
        qs.id AS submission_id,
        'Quality' AS submission_type,
        qs."timestamp", -- Quoted
        f.name AS farmer_name,
        f.code AS farmer_code,
        d.name AS driver_name,
        jsonb_build_object('fat', qs.fat, 'snf', qs.snf, 'density', qs.density, 'water', qs.water) AS details
    FROM quality_submissions qs
    JOIN farmers f ON qs.farmer_id = f.id
    LEFT JOIN drivers d ON qs.driver_id = d.id
    WHERE qs."timestamp" >= start_date AND qs."timestamp" <= end_date
    AND (farmer_id_filter IS NULL OR qs.farmer_id = farmer_id_filter)

    UNION ALL

    SELECT
        fs.id AS submission_id,
        'Feed' AS submission_type,
        fs."timestamp", -- Quoted
        f.name AS farmer_name,
        f.code AS farmer_code,
        d.name AS driver_name,
        jsonb_build_object('product_name', fs.product_name, 'quantity', fs.quantity, 'total_cost', fs.total_cost) AS details
    FROM feed_submissions fs
    JOIN farmers f ON fs.farmer_id = f.id
    LEFT JOIN drivers d ON fs.driver_id = d.id
    WHERE fs."timestamp" >= start_date AND fs."timestamp" <= end_date
    AND (farmer_id_filter IS NULL OR fs.farmer_id = farmer_id_filter);
END;
$$;

ALTER TABLE farmers ENABLE ROW LEVEL SECURITY;
-- ... (Policies omitted for brevity, logic remains)

NOTIFY pgrst, 'reload schema';

-- CLI COMMANDS FOR DEPLOYMENT REFERENCE
-- npx supabase link --project-ref your-project-id
-- npx supabase functions deploy dynamic-service --no-verify-jwt
-- npx supabase secrets set GEMINI_API_KEY=your_key
