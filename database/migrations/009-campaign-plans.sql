ALTER TABLE ai_journey_drafts ADD COLUMN archived_at TEXT;
ALTER TABLE campaigns ADD COLUMN deleted_at TEXT;

CREATE TABLE campaign_plans (
  workspace_id TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  plan_json TEXT NOT NULL CHECK (json_valid(plan_json)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved','exported')),
  approved_by TEXT,
  approved_at TEXT,
  review_fingerprint TEXT,
  approval_fingerprint TEXT,
  exported_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id,campaign_id,revision),
  FOREIGN KEY (workspace_id,campaign_id) REFERENCES campaigns(workspace_id,id),
  CHECK ((status IN ('approved','exported')) = (approved_by IS NOT NULL AND approved_at IS NOT NULL AND approval_fingerprint IS NOT NULL)),
  CHECK (status <> 'exported' OR exported_at IS NOT NULL)
) STRICT;
