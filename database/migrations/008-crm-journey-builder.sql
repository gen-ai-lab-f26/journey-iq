ALTER TABLE ai_journey_drafts ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1);

INSERT INTO customers (workspace_id,id,external_ref,display_name,first_name,sample_data,preferred_channel,tags_json)
SELECT id,'ai-sample-new','AI-SAMPLE-NEW','Sample Avery','Avery',1,'email','["AI sample audience"]'
FROM workspaces WHERE is_fictional=1 AND team_mode=1;
INSERT INTO customers (workspace_id,id,external_ref,display_name,first_name,sample_data,preferred_channel,tags_json)
SELECT id,'ai-sample-returning','AI-SAMPLE-RETURNING','Sample Rowan','Rowan',1,'email','["AI sample audience"]'
FROM workspaces WHERE is_fictional=1 AND team_mode=1;

INSERT INTO marketing_consents (workspace_id,customer_id,channel,status,provenance,effective_at)
SELECT workspace_id,id,'email','granted','Versioned fictional AI sample',date('now')
FROM customers WHERE id IN ('ai-sample-new','ai-sample-returning') AND sample_data=1;

INSERT INTO offerings (workspace_id,id,code,name,kind,inventory,repeat_eligible,sample_data)
SELECT id,'ai-sample-guide','AI-SAMPLE-GUIDE','Sample starter guide','digital',NULL,0,1
FROM workspaces WHERE is_fictional=1 AND team_mode=1;
INSERT INTO offerings (workspace_id,id,code,name,kind,inventory,repeat_eligible,sample_data)
SELECT id,'ai-sample-session','AI-SAMPLE-SESSION','Sample planning session','service',NULL,1,1
FROM workspaces WHERE is_fictional=1 AND team_mode=1;
INSERT INTO offering_relationships (workspace_id,offering_id,related_id,kind)
SELECT workspace_id,id,'ai-sample-session','complementary' FROM offerings WHERE id='ai-sample-guide';
INSERT INTO customer_transactions (workspace_id,id,customer_id,date,description,offering_id,quantity,amount_minor,currency)
SELECT workspace_id,'ai-sample-purchase',id,date('now','-15 days'),'Fictional purchase','ai-sample-guide',1,0,'USD'
FROM customers WHERE id='ai-sample-returning';

INSERT INTO segments (workspace_id,id,name,rules_json,description)
SELECT id,'ai-sample-audience','AI sample audience','{"mode":"and","conditions":[{"field":"tags","operator":"eq","value":"AI sample audience"}]}','Fictional records for reviewing AI-generated drafts.'
FROM workspaces WHERE is_fictional=1 AND team_mode=1;
