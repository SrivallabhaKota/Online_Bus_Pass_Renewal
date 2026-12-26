-- Supabase PostgreSQL Schema for AP Bus Pass Renewal Portal
-- Run this in Supabase Dashboard -> SQL Editor (also auto-created on server startup if permissions allow)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  mobile TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  profile_photo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  personal_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  address_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  pass_category TEXT NOT NULL CHECK (pass_category IN ('Student', 'Employee', 'General')),
  pass_plan TEXT NOT NULL DEFAULT 'Monthly' CHECK (pass_plan IN ('Monthly', 'Quarterly', 'Annual')),
  student_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  employee_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  general_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  travel_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  previous_pass_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment JSONB NOT NULL DEFAULT '{"status":"Pending","amount":250}'::jsonb,
  application_status TEXT NOT NULL DEFAULT 'Draft' CHECK (application_status IN ('Draft', 'Submitted', 'Under Review', 'Approved', 'Rejected')),
  admin_remarks TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  bus_pass JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(application_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
