ALTER TABLE workspaces ADD COLUMN team_mode INTEGER NOT NULL DEFAULT 0 CHECK (team_mode IN (0,1));
ALTER TABLE customers ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0);
ALTER TABLE customers ADD COLUMN sample_data INTEGER NOT NULL DEFAULT 0 CHECK (sample_data IN (0,1));
ALTER TABLE offerings ADD COLUMN sample_data INTEGER NOT NULL DEFAULT 0 CHECK (sample_data IN (0,1));
ALTER TABLE segmentation_settings ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0);

-- Known seed identifiers are exclusively allocated by the fictional fixture.
UPDATE customers SET sample_data=1 WHERE workspace_id='fictional-demo' AND id IN ('c1','c2','c3','c4')
  AND EXISTS (SELECT 1 FROM workspaces WHERE id='fictional-demo' AND is_fictional=1);
UPDATE offerings SET sample_data=1 WHERE workspace_id='fictional-demo' AND id IN ('o1','o2','o3','o4')
  AND EXISTS (SELECT 1 FROM workspaces WHERE id='fictional-demo' AND is_fictional=1);
