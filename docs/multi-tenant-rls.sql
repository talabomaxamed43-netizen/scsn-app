-- SnapQR (snp-photo) Multi-Tenant PostgreSQL Row Level Security (RLS) Policies
-- Apply to Supabase PostgreSQL or self-hosted PostgreSQL when using session context variables.

ALTER TABLE photographer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Helper functions reading verified session context set by backend middleware
CREATE OR REPLACE FUNCTION current_app_role() RETURNS TEXT AS $$
  SELECT COALESCE(current_setting('app.current_role', true), 'anonymous');
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION current_photographer_id() RETURNS INTEGER AS $$
  SELECT NULLIF(current_setting('app.current_photographer_id', true), '')::INTEGER;
$$ LANGUAGE SQL STABLE;

-- Super Admin has authorized platform-wide access; Photographers access only their tenant records
CREATE POLICY tenant_isolation_events ON events
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  )
  WITH CHECK (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );

CREATE POLICY tenant_isolation_participants ON participants
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  )
  WITH CHECK (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );

CREATE POLICY tenant_isolation_photo_assets ON photo_assets
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  )
  WITH CHECK (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );

CREATE POLICY tenant_isolation_photo_assignments ON photo_assignments
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  )
  WITH CHECK (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );

CREATE POLICY tenant_isolation_subscriptions ON subscriptions
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );

CREATE POLICY tenant_isolation_payments ON payments
  USING (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  )
  WITH CHECK (
    current_app_role() = 'super_admin'
    OR photographer_id = current_photographer_id()
  );
