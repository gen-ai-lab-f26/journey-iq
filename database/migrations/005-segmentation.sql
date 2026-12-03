ALTER TABLE customers ADD COLUMN lead_status TEXT CHECK (lead_status IN ('lead','prospect'));
ALTER TABLE segments ADD COLUMN description TEXT;
ALTER TABLE segments ADD COLUMN deleted_at TEXT;

CREATE TABLE segmentation_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  rules_json TEXT NOT NULL CHECK (json_valid(rules_json)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX segments_by_workspace_status ON segments(workspace_id, deleted_at);
