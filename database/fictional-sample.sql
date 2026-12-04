-- Fictional workspace. All contact addresses use the reserved example.test domain.
INSERT INTO workspaces (id, name, is_fictional) VALUES ('fictional-demo', 'Fictional demo workspace', 1);
INSERT INTO workspace_settings (workspace_id, brand_tone) VALUES ('fictional-demo', 'Helpful');
INSERT INTO customers (workspace_id, id, external_ref, display_name, lifecycle, sample_data) VALUES
  ('fictional-demo', 'c1', 'DEMO-001', 'Fictional Customer One', 'new', 1),
  ('fictional-demo', 'c2', 'DEMO-002', 'Fictional Customer Two', 'loyal', 1),
  ('fictional-demo', 'c3', 'DEMO-003', 'Fictional Customer Three', 'at-risk', 1),
  ('fictional-demo', 'c4', 'DEMO-004', 'Fictional Customer Four', 'inactive', 1);
INSERT INTO customer_contacts (workspace_id, customer_id, channel, address) VALUES
  ('fictional-demo', 'c1', 'email', 'demo-one@example.test'),
  ('fictional-demo', 'c2', 'email', 'demo-two@example.test'),
  ('fictional-demo', 'c3', 'email', 'demo-three@example.test');
INSERT INTO customer_preferences (workspace_id, customer_id, preference, value) VALUES
  ('fictional-demo', 'c1', 'preferred_channel', 'email'),
  ('fictional-demo', 'c2', 'frequency', 'monthly'),
  ('fictional-demo', 'c3', 'frequency', 'quarterly');
INSERT INTO marketing_consents (workspace_id, customer_id, channel, status, provenance) VALUES
  ('fictional-demo', 'c1', 'email', 'unknown', 'fictional fixture'),
  ('fictional-demo', 'c2', 'email', 'granted', 'fictional fixture'),
  ('fictional-demo', 'c2', 'sms', 'revoked', 'fictional fixture'),
  ('fictional-demo', 'c3', 'email', 'revoked', 'fictional fixture');
INSERT INTO offerings (workspace_id, id, code, name, kind, price_minor, inventory, available, repeat_eligible, sample_data) VALUES
  ('fictional-demo', 'o1', 'DEMO-BOX', 'Sample starter kit', 'physical', 2500, 12, 1, 1, 1),
  ('fictional-demo', 'o2', 'DEMO-GUIDE', 'Sample digital guide', 'digital', 1500, NULL, 1, 0, 1),
  ('fictional-demo', 'o3', 'DEMO-SESSION', 'Sample consultation', 'service', 5000, NULL, 0, 1, 1),
  ('fictional-demo', 'o4', 'DEMO-MEMBER', 'Sample annual membership', 'subscription', 12000, NULL, 1, 0, 1);
INSERT INTO purchases (workspace_id, id, external_ref, customer_id, purchased_at, status, currency) VALUES
  ('fictional-demo', 'p1', 'DEMO-ORDER-01', 'c2', '2026-10-10T12:00:00Z', 'completed', 'USD'),
  ('fictional-demo', 'p2', 'DEMO-ORDER-02', 'c3', '2026-04-10T12:00:00Z', 'completed', 'USD');
INSERT INTO purchase_items (workspace_id, purchase_id, line_number, offering_id, quantity, amount_minor) VALUES
  ('fictional-demo', 'p1', 1, 'o1', 1, 2500),
  ('fictional-demo', 'p1', 2, 'o2', 1, 1500),
  ('fictional-demo', 'p2', 1, 'o4', 1, 12000);
