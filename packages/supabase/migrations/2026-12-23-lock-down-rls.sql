-- ============================================================
-- Lock down row-level security (2026-12-23)
-- Run in the Supabase SQL editor AFTER the matching app deploy is live
-- and SUPABASE_SERVICE_ROLE_KEY is set in Vercel. The kiosk page and
-- checkout now use the service role on the server; nothing anonymous
-- should read or write these tables.
-- Safe to run twice.
-- ============================================================

-- New machines belong to whoever creates them.
ALTER TABLE machines ALTER COLUMN owner_id SET DEFAULT auth.uid();

-- Drop the allow-all policies.
DROP POLICY IF EXISTS "Allow all on machines" ON machines;
DROP POLICY IF EXISTS "Allow all on inventory" ON inventory;
DROP POLICY IF EXISTS "Allow all on sales" ON sales;
DROP POLICY IF EXISTS "Allow all on profiles" ON profiles;
DROP POLICY IF EXISTS "Allow all on door_access_logs" ON door_access_logs;
DROP POLICY IF EXISTS "Allow all on api_keys" ON api_keys;

ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE door_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;

-- Machines: the owner, signed in, does everything.
DROP POLICY IF EXISTS "Owner manages machines" ON machines;
CREATE POLICY "Owner manages machines" ON machines
  FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Inventory: through the machine it sits in.
DROP POLICY IF EXISTS "Owner manages inventory" ON inventory;
CREATE POLICY "Owner manages inventory" ON inventory
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM machines m WHERE m.id = inventory.machine_id AND m.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM machines m WHERE m.id = inventory.machine_id AND m.owner_id = auth.uid()));

-- Sales and door logs: the owner reads; only the server (service role) writes.
DROP POLICY IF EXISTS "Owner reads sales" ON sales;
CREATE POLICY "Owner reads sales" ON sales
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM machines m WHERE m.id = sales.machine_id AND m.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner reads door logs" ON door_access_logs;
CREATE POLICY "Owner reads door logs" ON door_access_logs
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM machines m WHERE m.id = door_access_logs.machine_id AND m.owner_id = auth.uid()));

-- Profiles and API keys: your own row only.
DROP POLICY IF EXISTS "Own profile" ON profiles;
CREATE POLICY "Own profile" ON profiles
  FOR ALL TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Own api keys" ON api_keys;
CREATE POLICY "Own api keys" ON api_keys
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Signup writes its profile before the email is confirmed, when there is no
-- session yet, so the policy above would refuse it. Create the profile from
-- the auth.users insert instead.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, onboarded)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', false)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
