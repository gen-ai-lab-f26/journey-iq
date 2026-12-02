CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  is_fictional INTEGER NOT NULL DEFAULT 0 CHECK (is_fictional IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE workspace_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  industry TEXT,
  business_type TEXT,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  brand_description TEXT,
  brand_tone TEXT,
  policies_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(policies_json)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE customers (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  external_ref TEXT NOT NULL CHECK (length(trim(external_ref)) > 0),
  display_name TEXT,
  company TEXT,
  acquisition_source TEXT,
  lifecycle TEXT CHECK (lifecycle IN ('new', 'active', 'loyal', 'at-risk', 'inactive', 'high-value')),
  notes TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, external_ref)
) STRICT;

CREATE TABLE customer_contacts (
  workspace_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'phone', 'postal')),
  address TEXT NOT NULL CHECK (length(trim(address)) > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, customer_id, channel, address),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE customer_preferences (
  workspace_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  preference TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, customer_id, preference),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE marketing_consents (
  workspace_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'phone', 'postal')),
  status TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'granted', 'revoked')),
  provenance TEXT,
  effective_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, customer_id, channel),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE offerings (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  code TEXT NOT NULL CHECK (length(trim(code)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('physical', 'digital', 'service', 'subscription')),
  description TEXT,
  category TEXT,
  price_minor INTEGER CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  inventory INTEGER CHECK (inventory >= 0),
  available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  repeat_eligible INTEGER NOT NULL DEFAULT 0 CHECK (repeat_eligible IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, code)
) STRICT;

CREATE TABLE purchases (
  workspace_id TEXT NOT NULL,
  id TEXT NOT NULL,
  external_ref TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  purchased_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'pending', 'cancelled', 'refunded')),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  UNIQUE (workspace_id, external_ref),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id)
) STRICT;

CREATE TABLE purchase_items (
  workspace_id TEXT NOT NULL,
  purchase_id TEXT NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number > 0),
  offering_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  PRIMARY KEY (workspace_id, purchase_id, line_number),
  FOREIGN KEY (workspace_id, purchase_id) REFERENCES purchases(workspace_id, id),
  FOREIGN KEY (workspace_id, offering_id) REFERENCES offerings(workspace_id, id)
) STRICT;

CREATE TABLE segments (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  rules_json TEXT NOT NULL CHECK (json_valid(rules_json)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id)
) STRICT;

CREATE TABLE journeys (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  customer_id TEXT,
  segment_id TEXT,
  objective TEXT NOT NULL CHECK (objective IN ('onboarding', 'retention', 're-engagement', 'cross-selling', 'upselling', 'lead-conversion')),
  insights_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(insights_json)),
  source_snapshot_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(source_snapshot_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  CHECK ((customer_id IS NULL) <> (segment_id IS NULL)),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id),
  FOREIGN KEY (workspace_id, segment_id) REFERENCES segments(workspace_id, id)
) STRICT;

CREATE TABLE journey_steps (
  workspace_id TEXT NOT NULL,
  journey_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'phone', 'postal')),
  offset_days INTEGER NOT NULL CHECK (offset_days >= 0),
  action TEXT NOT NULL,
  message TEXT NOT NULL,
  rationale TEXT,
  follow_up_condition TEXT,
  offering_id TEXT,
  PRIMARY KEY (workspace_id, journey_id, position),
  FOREIGN KEY (workspace_id, journey_id) REFERENCES journeys(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, offering_id) REFERENCES offerings(workspace_id, id)
) STRICT;

CREATE TABLE campaigns (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id)
) STRICT;

CREATE TABLE campaign_revisions (
  workspace_id TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  journey_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'exported')),
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, campaign_id, revision),
  CHECK (
    (status IN ('approved', 'exported') AND approved_at IS NOT NULL AND approved_by IS NOT NULL)
    OR (status IN ('draft', 'in_review') AND approved_at IS NULL AND approved_by IS NULL)
  ),
  FOREIGN KEY (workspace_id, campaign_id) REFERENCES campaigns(workspace_id, id),
  FOREIGN KEY (workspace_id, journey_id) REFERENCES journeys(workspace_id, id)
) STRICT;

CREATE TABLE customer_interactions (
  workspace_id TEXT NOT NULL,
  id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  campaign_id TEXT,
  kind TEXT NOT NULL,
  channel TEXT CHECK (channel IN ('email', 'sms', 'phone', 'postal')),
  occurred_at TEXT NOT NULL,
  source TEXT,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id),
  FOREIGN KEY (workspace_id, campaign_id) REFERENCES campaigns(workspace_id, id)
) STRICT;

CREATE TABLE activity_history (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor TEXT,
  campaign_id TEXT,
  campaign_revision INTEGER,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details_json)),
  occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  CHECK ((campaign_id IS NULL) = (campaign_revision IS NULL)),
  FOREIGN KEY (workspace_id, campaign_id, campaign_revision)
    REFERENCES campaign_revisions(workspace_id, campaign_id, revision)
) STRICT;

CREATE INDEX purchases_by_customer ON purchases(workspace_id, customer_id, purchased_at);
CREATE INDEX interactions_by_customer ON customer_interactions(workspace_id, customer_id, occurred_at);
CREATE INDEX activity_by_date ON activity_history(workspace_id, occurred_at);
