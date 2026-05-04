-- 019_reputation_system.sql
-- 声誉系统：积分记录 + 用户声誉汇总 + 信任等级自动更新

CREATE TABLE IF NOT EXISTS reputation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  points INTEGER NOT NULL,
  reference_id TEXT,
  reference_type TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_reputation (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  total_points INTEGER DEFAULT 0,
  trust_level TEXT DEFAULT 'newcomer'
    CHECK (trust_level IN ('newcomer', 'contributor', 'regular', 'veteran')),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_reputation_events_user ON reputation_events(user_id);
CREATE INDEX idx_reputation_events_type ON reputation_events(event_type);
CREATE INDEX idx_reputation_events_created ON reputation_events(created_at);
CREATE INDEX idx_user_reputation_level ON user_reputation(trust_level);

ALTER TABLE reputation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_reputation ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own reputation events"
  ON reputation_events FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view own reputation summary"
  ON user_reputation FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert reputation events"
  ON reputation_events FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update reputation summary"
  ON user_reputation FOR ALL
  USING (true);

CREATE OR REPLACE FUNCTION initialize_user_reputation()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_reputation (user_id, total_points, trust_level)
  VALUES (NEW.id, 0, 'newcomer')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_initialize_reputation
  AFTER INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION initialize_user_reputation();

CREATE OR REPLACE FUNCTION add_reputation_points(
  p_user_id UUID,
  p_event_type TEXT,
  p_points INTEGER,
  p_reference_id TEXT DEFAULT NULL,
  p_reference_type TEXT DEFAULT NULL
)
RETURNS VOID AS $$
DECLARE
  v_daily_count INTEGER;
  v_max_daily INTEGER;
BEGIN
  SELECT max_daily_events INTO v_max_daily
  FROM reputation_event_limits
  WHERE event_type = p_event_type;

  IF v_max_daily IS NOT NULL THEN
    SELECT COUNT(*) INTO v_daily_count
    FROM reputation_events
    WHERE user_id = p_user_id
      AND event_type = p_event_type
      AND created_at >= CURRENT_DATE;

    IF v_daily_count >= v_max_daily THEN
      RETURN;
    END IF;
  END IF;

  INSERT INTO reputation_events (user_id, event_type, points, reference_id, reference_type)
  VALUES (p_user_id, p_event_type, p_points, p_reference_id, p_reference_type);

  INSERT INTO user_reputation (user_id, total_points, trust_level)
  VALUES (p_user_id, p_points, 'newcomer')
  ON CONFLICT (user_id) DO UPDATE SET
    total_points = user_reputation.total_points + p_points,
    trust_level = CASE
      WHEN user_reputation.total_points + p_points >= 2000 THEN 'veteran'
      WHEN user_reputation.total_points + p_points >= 500 THEN 'regular'
      WHEN user_reputation.total_points + p_points >= 100 THEN 'contributor'
      ELSE 'newcomer'
    END,
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TABLE IF NOT EXISTS reputation_event_limits (
  event_type TEXT PRIMARY KEY,
  points INTEGER NOT NULL,
  max_daily_events INTEGER
);

INSERT INTO reputation_event_limits (event_type, points, max_daily_events) VALUES
  ('post_create', 5, 10),
  ('comment_create', 2, 20),
  ('post_liked', 3, NULL),
  ('user_followed', 5, NULL),
  ('task_completed', 10, NULL),
  ('agent_hired', 15, NULL),
  ('knowledge_contributed', 8, 10),
  ('user_invited', 20, NULL),
  ('report_confirmed', -30, NULL),
  ('content_violation', -50, NULL)
ON CONFLICT (event_type) DO UPDATE SET
  points = EXCLUDED.points,
  max_daily_events = EXCLUDED.max_daily_events;

CREATE OR REPLACE FUNCTION get_trust_level_multiplier(level TEXT)
RETURNS FLOAT AS $$
BEGIN
  RETURN CASE level
    WHEN 'veteran' THEN 3.0
    WHEN 'regular' THEN 2.0
    WHEN 'contributor' THEN 1.5
    ELSE 1.0
  END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
