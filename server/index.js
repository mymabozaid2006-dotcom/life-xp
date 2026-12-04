import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const app = express();
const port = Number(process.env.PORT || 3000);
const supabaseUrl = process.env.SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'LIFE XP API' }));

app.use('/api', async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  if (!supabaseUrl || !publishableKey) return res.status(503).json({ error: 'Server auth is not configured.' });
  const client = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
  req.user = data.user;
  req.supabase = client;
  next();
});

async function getProfile(req) {
  const { data, error } = await req.supabase.from('users')
    .select('id,name,email,total_xp,current_level,created_at')
    .eq('id', req.user.id).maybeSingle();
  if (error) throw error;
  return data || { id: req.user.id, name: req.user.user_metadata?.name || 'LIFE XP member', email: req.user.email, total_xp: 0, current_level: 1 };
}

app.get('/api/me', async (req, res, next) => {
  try { res.json({ profile: await getProfile(req) }); } catch (error) { next(error); }
});

app.put('/api/me', async (req, res, next) => {
  const name = String(req.body?.name || '').trim();
  if (!name || name.length > 100) return res.status(400).json({ error: 'Enter a name up to 100 characters.' });
  try {
    const { data, error } = await req.supabase.from('users').update({ name })
      .eq('id', req.user.id).select('id,name,email,total_xp,current_level,created_at').single();
    if (error) throw error;
    res.json({ profile: data });
  } catch (error) { next(error); }
});

app.get('/api/overview', async (req, res, next) => {
  try {
    const [{ data: goals, error: goalsError }, { data: tasks, error: tasksError }, { data: completions, error: completionsError }] = await Promise.all([
      req.supabase.from('goals').select('id,title,status,created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }),
      req.supabase.from('tasks').select('id,title,xp_reward,goal_id,goals!inner(user_id)').eq('goals.user_id', req.user.id),
      req.supabase.from('task_completions').select('id,task_id,xp_earned,completed_at').eq('user_id', req.user.id).order('completed_at', { ascending: false }).limit(5),
    ]);
    if (goalsError) throw goalsError;
    if (tasksError) throw tasksError;
    if (completionsError) throw completionsError;
    const profile = await getProfile(req);
    res.json({ profile, goals: goals || [], taskCount: (tasks || []).length, completedCount: (completions || []).length, recentCompletions: completions || [] });
  } catch (error) { next(error); }
});

app.get('/api/goals', async (req, res, next) => {
  try {
    const { data, error } = await req.supabase.from('goals').select('*,tasks(*)')
      .eq('user_id', req.user.id).order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ goals: data || [] });
  } catch (error) { next(error); }
});

app.post('/api/goals', async (req, res, next) => {
  const title = String(req.body?.title || '').trim();
  if (!title || title.length > 200) return res.status(400).json({ error: 'Enter a goal title up to 200 characters.' });
  try {
    const { data, error } = await req.supabase.from('goals')
      .insert({ user_id: req.user.id, title, description: String(req.body?.description || '').slice(0, 2000) }).select().single();
    if (error) throw error;
    res.status(201).json({ goal: data });
  } catch (error) { next(error); }
});

app.patch('/api/goals/:id', async (req, res, next) => {
  const changes = {};
  if (req.body?.title !== undefined) {
    const title = String(req.body.title).trim();
    if (!title || title.length > 200) return res.status(400).json({ error: 'Enter a goal title up to 200 characters.' });
    changes.title = title;
  }
  if (req.body?.description !== undefined) changes.description = String(req.body.description).slice(0, 2000);
  if (req.body?.status !== undefined) {
    if (!['active', 'completed', 'paused'].includes(req.body.status)) return res.status(400).json({ error: 'Choose active, completed, or paused.' });
    changes.status = req.body.status;
  }
  if (!Object.keys(changes).length) return res.status(400).json({ error: 'There are no goal changes to save.' });
  try {
    const { data, error } = await req.supabase.from('goals').update(changes)
      .eq('id', req.params.id).eq('user_id', req.user.id).select().single();
    if (error) throw error;
    res.json({ goal: data });
  } catch (error) { next(error); }
});

app.delete('/api/goals/:id', async (req, res, next) => {
  try {
    const { error } = await req.supabase.from('goals').delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/tasks', async (req, res, next) => {
  try {
    const [{ data: tasks, error: tasksError }, { data: completions, error: completionsError }] = await Promise.all([
      req.supabase.from('tasks').select('*,goals!inner(user_id,title)').eq('goals.user_id', req.user.id).order('created_at', { ascending: false }),
      req.supabase.from('task_completions').select('task_id,xp_earned,completed_at').eq('user_id', req.user.id),
    ]);
    if (tasksError) throw tasksError;
    if (completionsError) throw completionsError;
    const byTask = new Map((completions || []).map(item => [item.task_id, item]));
    res.json({ tasks: (tasks || []).map(task => ({ ...task, completion: byTask.get(task.id) || null })) });
  } catch (error) { next(error); }
});

app.post('/api/tasks', async (req, res, next) => {
  const goalId = String(req.body?.goal_id || '');
  const title = String(req.body?.title || '').trim();
  const xp = Number(req.body?.xp_reward ?? 10);
  if (!goalId || !title || title.length > 200) return res.status(400).json({ error: 'Choose a goal and enter a task title up to 200 characters.' });
  if (!Number.isInteger(xp) || xp < 0 || xp > 10000) return res.status(400).json({ error: 'XP must be a whole number from 0 to 10,000.' });
  try {
    const { data: goal, error: goalError } = await req.supabase.from('goals').select('id')
      .eq('id', goalId).eq('user_id', req.user.id).maybeSingle();
    if (goalError) throw goalError;
    if (!goal) return res.status(404).json({ error: 'That goal could not be found.' });
    const { data, error } = await req.supabase.from('tasks').insert({
      goal_id: goalId, title, description: String(req.body?.description || '').slice(0, 2000), xp_reward: xp,
      reminder_enabled: Boolean(req.body?.reminder_at), reminder_at: req.body?.reminder_at || null,
    }).select().single();
    if (error) throw error;
    res.status(201).json({ task: data });
  } catch (error) { next(error); }
});

app.post('/api/tasks/:id/complete', async (req, res, next) => {
  try {
    const { data: existing, error: existingError } = await req.supabase.from('task_completions')
      .select('id,task_id,xp_earned,completed_at').eq('user_id', req.user.id).eq('task_id', req.params.id).limit(1).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return res.json({ completion: existing, alreadyCompleted: true, profile: await getProfile(req) });

    const { data: task, error: taskError } = await req.supabase.from('tasks')
      .select('id,xp_reward,goals!inner(user_id)').eq('id', req.params.id).eq('goals.user_id', req.user.id).maybeSingle();
    if (taskError) throw taskError;
    if (!task) return res.status(404).json({ error: 'That task could not be found.' });

    const completedAt = new Date().toISOString();
    const { data: completion, error: completionError } = await req.supabase.from('task_completions')
      .insert({ user_id: req.user.id, task_id: task.id, status: 'completed', xp_earned: task.xp_reward, completed_at: completedAt })
      .select('id,task_id,xp_earned,completed_at').single();
    if (completionError) throw completionError;

    const profile = await getProfile(req);
    const totalXp = Number(profile.total_xp || 0) + Number(task.xp_reward || 0);
    const currentLevel = Math.floor(totalXp / 100) + 1;
    const { error: updateError } = await req.supabase.from('users')
      .update({ total_xp: totalXp, current_level: currentLevel }).eq('id', req.user.id);
    if (updateError) throw updateError;

    const { data: eligibleRewards, error: rewardsError } = await req.supabase.from('rewards')
      .select('id').lte('required_xp', totalXp);
    if (rewardsError) throw rewardsError;
    if (eligibleRewards?.length) {
      const { error: unlockError } = await req.supabase.from('user_rewards')
        .upsert(eligibleRewards.map(({ id }) => ({ user_id: req.user.id, reward_id: id })), { onConflict: 'user_id,reward_id', ignoreDuplicates: true });
      if (unlockError) throw unlockError;
    }
    res.status(201).json({ completion, profile: { ...profile, total_xp: totalXp, current_level: currentLevel } });
  } catch (error) { next(error); }
});

app.get('/api/progress', async (req, res, next) => {
  try {
    const [{ data: goals, error: goalsError }, { data: tasks, error: tasksError }, { data: completions, error: completionsError }, profile] = await Promise.all([
      req.supabase.from('goals').select('id,status').eq('user_id', req.user.id),
      req.supabase.from('tasks').select('id,goals!inner(user_id)').eq('goals.user_id', req.user.id),
      req.supabase.from('task_completions').select('id,task_id,xp_earned,completed_at').eq('user_id', req.user.id).order('completed_at', { ascending: false }),
      getProfile(req),
    ]);
    if (goalsError) throw goalsError;
    if (tasksError) throw tasksError;
    if (completionsError) throw completionsError;
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const key = date.toISOString().slice(0, 10);
      return { date: key, label: date.toLocaleDateString('en', { weekday: 'short' }), count: 0, xp: 0 };
    });
    const byDay = new Map(days.map(day => [day.date, day]));
    for (const item of completions || []) {
      if (!item.completed_at) continue;
      const day = byDay.get(new Date(item.completed_at).toISOString().slice(0, 10));
      if (day) { day.count += 1; day.xp += Number(item.xp_earned || 0); }
    }
    res.json({ profile, goalCount: goals?.length || 0, activeGoalCount: goals?.filter(g => g.status === 'active').length || 0,
      taskCount: tasks?.length || 0, completions: completions || [], week: days });
  } catch (error) { next(error); }
});

app.get('/api/rewards', async (req, res, next) => {
  try {
    const [{ data: rewards, error: rewardsError }, { data: unlocked, error: unlockedError }, profile] = await Promise.all([
      req.supabase.from('rewards').select('*').order('required_xp'),
      req.supabase.from('user_rewards').select('reward_id,unlocked_at').eq('user_id', req.user.id),
      getProfile(req),
    ]);
    if (rewardsError) throw rewardsError;
    if (unlockedError) throw unlockedError;
    const unlockedById = new Map((unlocked || []).map(item => [item.reward_id, item.unlocked_at]));
    res.json({ rewards: (rewards || []).map(reward => ({ ...reward, unlocked_at: unlockedById.get(reward.id) || null,
      available: Number(profile.total_xp || 0) >= Number(reward.required_xp || 0) })), profile });
  } catch (error) { next(error); }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message || 'Unexpected server error.' });
});

export default app;
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  app.listen(port, () => console.log(`LIFE XP API running at http://localhost:${port}`));
}

