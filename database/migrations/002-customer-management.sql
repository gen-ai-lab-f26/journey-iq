ALTER TABLE customers ADD COLUMN first_name TEXT;
ALTER TABLE customers ADD COLUMN last_name TEXT;
ALTER TABLE customers ADD COLUMN job_title TEXT;
ALTER TABLE customers ADD COLUMN customer_type TEXT NOT NULL DEFAULT 'individual' CHECK (customer_type IN ('individual','business'));
ALTER TABLE customers ADD COLUMN location TEXT;
ALTER TABLE customers ADD COLUMN preferred_channel TEXT CHECK (preferred_channel IN ('email','sms','phone','postal'));
ALTER TABLE customer_interactions ADD COLUMN description TEXT;
ALTER TABLE customer_interactions ADD COLUMN notes TEXT;
ALTER TABLE customer_interactions ADD COLUMN created_at TEXT;

CREATE TABLE customer_transactions (
  workspace_id TEXT NOT NULL,
  id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  offering_id TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id),
  FOREIGN KEY (workspace_id, offering_id) REFERENCES offerings(workspace_id, id)
) STRICT;

CREATE TABLE customer_notes (
  workspace_id TEXT NOT NULL,
  id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, customer_id) REFERENCES customers(workspace_id, id)
) STRICT;

CREATE INDEX manual_transactions_by_customer ON customer_transactions(workspace_id, customer_id, date);
CREATE INDEX notes_by_customer ON customer_notes(workspace_id, customer_id, created_at);
