-- Optional shared reward catalog for LIFE XP.
-- Safe to run more than once.
INSERT INTO public.rewards (title, description, reward_type, required_xp)
SELECT seed.title, seed.description, seed.reward_type, seed.required_xp
FROM (VALUES
  ('First Sparks', 'Earn your first 50 XP by completing small actions.', 'achievement', 50),
  ('Habit Starter', 'Build momentum and reach 100 XP.', 'achievement', 100),
  ('Getting Momentum', 'Keep going until you reach 250 XP.', 'achievement', 250),
  ('Goal Crusher', 'Earn 500 XP through consistent effort.', 'achievement', 500),
  ('XP Legend', 'Reach 1,000 XP and celebrate your dedication.', 'reward', 1000)
) AS seed(title, description, reward_type, required_xp)
WHERE NOT EXISTS (
  SELECT 1 FROM public.rewards existing WHERE existing.title = seed.title
);

