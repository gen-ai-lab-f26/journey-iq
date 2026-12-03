ALTER TABLE offerings ADD COLUMN billing_frequency TEXT CHECK (billing_frequency IN ('weekly','monthly','quarterly','annually'));
ALTER TABLE offerings ADD COLUMN archived_at TEXT;
ALTER TABLE offerings ADD COLUMN discontinued INTEGER NOT NULL DEFAULT 0 CHECK (discontinued IN (0,1));
ALTER TABLE offerings ADD COLUMN audience TEXT;
ALTER TABLE offerings ADD COLUMN target_type TEXT CHECK (target_type IN ('individual','business'));
ALTER TABLE offerings ADD COLUMN tags TEXT;
ALTER TABLE offerings ADD COLUMN interval_days INTEGER CHECK (interval_days > 0);
ALTER TABLE offerings ADD COLUMN ai_eligible INTEGER NOT NULL DEFAULT 1 CHECK (ai_eligible IN (0,1));

CREATE TABLE offering_relationships (
  workspace_id TEXT NOT NULL,
  offering_id TEXT NOT NULL,
  related_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('complementary','upgrade')),
  PRIMARY KEY (workspace_id, offering_id, related_id, kind),
  CHECK (offering_id <> related_id),
  FOREIGN KEY (workspace_id, offering_id) REFERENCES offerings(workspace_id, id),
  FOREIGN KEY (workspace_id, related_id) REFERENCES offerings(workspace_id, id)
) STRICT;

CREATE INDEX catalog_reference ON offerings(workspace_id, lower(code));
CREATE INDEX catalog_transaction_links ON customer_transactions(workspace_id, offering_id, date);
CREATE INDEX catalog_purchase_links ON purchase_items(workspace_id, offering_id);
