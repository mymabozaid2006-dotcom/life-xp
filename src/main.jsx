import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const Auth = createContext(null);

async function api(path, token, init = {}) {
  const headers = { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers };
  const response = await fetch(path, { ...init, headers });
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await response.json() : { error: 'The server returned an unexpected page instead of JSON.' };
  if (!response.ok) throw new Error(body.error || 'Request failed. Please try again.');
  return body;
}

const json = value => JSON.stringify(value);

function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); return undefined; }
    supabase.auth.getSession().then(({ data, error }) => {
      if (active) { setSession(data?.session || null); setLoading(false); }
      if (error) console.error(error);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({ supabase, session, loading }), [session, loading]);
  return <Auth.Provider value={value}>{children}</Auth.Provider>;
}

function Shell({ children }) {
  const { session, supabase: client } = useContext(Auth);
  const location = useLocation();
  const navigate = useNavigate();
  const links = [['Home', '/home'], ['Goals', '/goals'], ['Daily Tasks', '/tasks'], ['Progress', '/progress'], ['Rewards', '/rewards'], ['Profile', '/profile']];
  async function signOut() {
    const { error } = await client.auth.signOut();
    if (!error) navigate('/login');
  }
  return <>
    <header className="topbar"><div className="nav wrap">
      <Link className="brand" to="/"><span className="brand-mark">✦</span>LIFE XP</Link>
      <nav className="navlinks" aria-label="Main navigation">{links.map(([name, path]) => <Link className={location.pathname === path ? 'active' : ''} key={path} to={path}>{name}</Link>)}</nav>
      <div className="navright">{session ? <button className="secondary" onClick={signOut}>Sign out</button> : <Link to="/login">Log in</Link>}</div>
    </div></header>{children}
  </>;
}

function Protected({ children }) {
  const { session, loading } = useContext(Auth);
  if (loading) return <main className="wrap main"><p className="muted">Loading your account…</p></main>;
  return session ? children : <Navigate to="/login" replace />;
}

function Intro() {
  return <main className="wrap main">
    <section className="hero"><div className="eyebrow">Your personal growth companion</div><h1>Make progress feel like a game.</h1>
      <p>Build habits that stick, make progress you can see, and celebrate every step.</p>
      <Link className="btn" to="/register">Get started →</Link><Link className="btn secondary" to="/login">Log in</Link>
    </section>
    <section className="grid three section">{[['🎯', 'Set personal goals'], ['✓', 'Build daily habits'], ['⚡', 'Track your progress']].map(([icon, title]) =>
      <article className="card" key={title}><div className="icon">{icon}</div><h2>{title}</h2><p className="muted">Turn meaningful plans into small steps and celebrate your progress.</p></article>)}</section>
  </main>;
}

function AuthPage({ register = false }) {
  const { supabase: client } = useContext(Auth);
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [email, setEmail] = useState('');
  const [confirmationNeeded, setConfirmationNeeded] = useState(false);

  async function submit(event) {
    event.preventDefault(); setMessage(''); setError(''); setConfirmationNeeded(false);
    if (!client) { setError('Supabase is not configured. Set the VITE_SUPABASE values in the hosting settings.'); return; }
    const form = new FormData(event.currentTarget);
    const address = String(form.get('email')).trim();
    const password = String(form.get('password'));
    setEmail(address);
    if (password.length < 8) { setError('Use a password with at least 8 characters.'); return; }
    setBusy(true);
    try {
      const result = register
        ? await client.auth.signUp({ email: address, password, options: { data: { name: String(form.get('name')).trim() } } })
        : await client.auth.signInWithPassword({ email: address, password });
      if (result.error) throw result.error;
      if (register && !result.data.session) {
        setMessage('Your account was created. Confirm your email using the link we sent, then log in.');
        return;
      }
      if (result.data.session) navigate('/home');
    } catch (err) {
      const text = err.message || 'Could not sign in. Check your details.';
      setError(text);
      setConfirmationNeeded(!register && /email not confirmed/i.test(text));
    } finally { setBusy(false); }
  }

  async function resendConfirmation() {
    if (!client || !email) return;
    setResending(true); setError(''); setMessage('');
    try {
      const { error: resendError } = await client.auth.resend({ type: 'signup', email });
      if (resendError) throw resendError;
      setConfirmationNeeded(false);
      setMessage('Confirmation email sent. Check your inbox and spam folder.');
    } catch (err) { setError(err.message || 'Could not send a confirmation email. Try again shortly.'); }
    finally { setResending(false); }
  }

  return <main className="wrap main"><section className="card auth-card">
    <Link className="brand" to="/"><span className="brand-mark">✦</span>LIFE XP</Link>
    <div className="eyebrow">{register ? 'Start your next chapter' : 'Good to see you again'}</div>
    <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
    <p className="muted">{register ? 'A little progress adds up to a lot.' : 'Your next small win is waiting.'}</p>
    <form onSubmit={submit}>
      {register && <label>Name<input name="name" required maxLength="100" autoComplete="name" /></label>}
      <label>Email address<input name="email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label>Password<input name="password" type="password" required minLength="8" autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account →' : 'Log in →'}</button>
      {confirmationNeeded && <button type="button" className="secondary" onClick={resendConfirmation} disabled={resending}>{resending ? 'Sending…' : 'Resend confirmation email'}</button>}
    </form>
    <p className="tiny">{register ? 'Already have an account? ' : 'New to LIFE XP? '}<Link to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create an account'}</Link></p>
  </section></main>;
}

function useToken() {
  const { session } = useContext(Auth);
  return session?.access_token;
}

function PageHeader({ eyebrow = 'LIFE XP', title, description, children }) {
  return <div className="page-head"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{description}</p>{children}</div>;
}

function Loading({ label = 'Loading…' }) { return <p className="muted" role="status">{label}</p>; }
function Empty({ title, children }) { return <div className="card empty"><h2>{title}</h2><p className="muted">{children}</p></div>; }

function HomePage() {
  const token = useToken();
  const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/overview', token).then(setData).catch(err => setError(err.message)); }, [token]);
  return <main className="wrap main"><PageHeader title={`Welcome${data?.profile?.name ? `, ${data.profile.name}` : ' to LIFE XP'}`} description="Make your next small win count." />
    {error && <p className="error">{error}</p>}{!data ? !error && <Loading /> : <>
      <section className="grid three stats-grid">
        <article className="card"><div className="eyebrow">LEVEL</div><div className="stat">{data.profile.current_level}</div><p className="muted">Your journey is underway.</p></article>
        <article className="card"><div className="eyebrow">GOALS</div><div className="stat">{data.goals.length}</div><p className="muted">{data.taskCount} tasks planned</p></article>
        <article className="card"><div className="eyebrow">TOTAL XP</div><div className="stat">{data.profile.total_xp}</div><p className="muted">{data.completedCount} completed tasks</p></article>
      </section>
      <section className="section"><div className="section-title"><h2>Your goals</h2><Link className="btn small" to="/goals">Manage goals</Link></div>
        {data.goals.length ? <div className="grid three">{data.goals.slice(0, 3).map(goal => <article className="card" key={goal.id}><span className={`badge ${goal.status}`}>{goal.status}</span><h3>{goal.title}</h3><p className="muted">{goal.description || 'Keep taking small steps.'}</p></article>)}</div> : <Empty title="Start with one goal">Add a goal and turn it into small daily actions.</Empty>}
      </section>
      <section className="section"><div className="section-title"><h2>Recent wins</h2><Link to="/progress">View progress →</Link></div>
        {data.recentCompletions.length ? <ul className="activity-list">{data.recentCompletions.map(item => <li key={item.id}><span>Task completed</span><strong>+{item.xp_earned} XP</strong><time>{item.completed_at ? new Date(item.completed_at).toLocaleDateString() : ''}</time></li>)}</ul> : <Empty title="Your wins will show here">Complete a task to earn XP and see your progress.</Empty>}
      </section>
    </>}
  </main>;
}

function GoalsPage() {
  const token = useToken();
  const [goals, setGoals] = useState(null); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false); const [refresh, setRefresh] = useState(0);
  useEffect(() => { setError(''); api('/api/goals', token).then(data => setGoals(data.goals)).catch(err => setError(err.message)); }, [token, refresh]);
  async function addGoal(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const formElement = event.currentTarget; const form = new FormData(formElement);
    try { await api('/api/goals', token, { method: 'POST', body: json({ title: form.get('title'), description: form.get('description') }) }); formElement.reset(); setMessage('Goal added.'); setRefresh(value => value + 1); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function changeStatus(goal) {
    const next = goal.status === 'completed' ? 'active' : 'completed'; setError('');
    try { await api(`/api/goals/${goal.id}`, token, { method: 'PATCH', body: json({ status: next }) }); setRefresh(value => value + 1); }
    catch (err) { setError(err.message); }
  }
  async function remove(goal) {
    if (!window.confirm(`Delete “${goal.title}” and its tasks?`)) return;
    setError('');
    try { await api(`/api/goals/${goal.id}`, token, { method: 'DELETE' }); setRefresh(value => value + 1); }
    catch (err) { setError(err.message); }
  }
  return <main className="wrap main"><PageHeader title="Personal Goals" description="Choose what matters, then make it manageable." />
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    <section className="card form-card"><h2>Add a goal</h2><form className="inline-form" onSubmit={addGoal}><label>Goal title<input name="title" required maxLength="200" placeholder="For example: Read more often" /></label><label>Description<textarea name="description" rows="2" maxLength="2000" placeholder="Why does this goal matter to you?" /></label><button disabled={busy}>{busy ? 'Saving…' : 'Add goal'}</button></form></section>
    {goals === null ? !error && <Loading /> : goals.length ? <section className="grid two section">{goals.map(goal => <article className="card goal-card" key={goal.id}>
      <div className="card-top"><span className={`badge ${goal.status}`}>{goal.status}</span><span className="muted">{goal.tasks?.length || 0} tasks</span></div><h2>{goal.title}</h2><p className="muted">{goal.description || 'A goal is a direction. Keep moving one step at a time.'}</p>
      <div className="actions"><button className="secondary" onClick={() => changeStatus(goal)}>{goal.status === 'completed' ? 'Reopen goal' : 'Mark complete'}</button><button className="danger" onClick={() => remove(goal)}>Delete</button></div>
    </article>)}</section> : <section className="section"><Empty title="No goals yet">Use the form above to add your first goal.</Empty></section>}
  </main>;
}

function TasksPage() {
  const token = useToken();
  const [tasks, setTasks] = useState(null); const [goals, setGoals] = useState(null);
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    setError('');
    Promise.all([api('/api/tasks', token), api('/api/goals', token)]).then(([taskData, goalData]) => { setTasks(taskData.tasks); setGoals(goalData.goals); }).catch(err => setError(err.message));
  }, [token, refresh]);
  async function addTask(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const formElement = event.currentTarget; const form = new FormData(formElement); const reminder = String(form.get('reminder_at') || '');
    const payload = { goal_id: form.get('goal_id'), title: form.get('title'), description: form.get('description'), xp_reward: Number(form.get('xp_reward')), reminder_at: reminder ? new Date(reminder).toISOString() : null };
    try { await api('/api/tasks', token, { method: 'POST', body: json(payload) }); formElement.reset(); setMessage('Task added.'); setRefresh(value => value + 1); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function complete(task) {
    setBusy(true); setError(''); setMessage('');
    try { const result = await api(`/api/tasks/${task.id}/complete`, token, { method: 'POST', body: '{}' }); setMessage(result.alreadyCompleted ? 'This task was already completed.' : `Task complete — you earned ${result.completion.xp_earned} XP!`); setRefresh(value => value + 1); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <main className="wrap main"><PageHeader title="Daily Tasks & Challenges" description="Turn your goals into actions you can finish today." />
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {goals?.length > 0 && <section className="card form-card"><h2>Add a task</h2><form className="inline-form task-form" onSubmit={addTask}>
      <label>Goal<select name="goal_id" required defaultValue=""><option value="" disabled>Choose a goal</option>{goals.map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label>
      <label>Task title<input name="title" required maxLength="200" placeholder="What small step will you take?" /></label>
      <label>Description<textarea name="description" rows="2" maxLength="2000" placeholder="Add a little detail (optional)" /></label>
      <div className="form-row"><label>XP reward<input name="xp_reward" type="number" min="0" max="10000" step="1" defaultValue="10" required /></label><label>Reminder<input name="reminder_at" type="datetime-local" /></label></div>
      <button disabled={busy}>{busy ? 'Saving…' : 'Add task'}</button>
    </form></section>}
    {goals?.length === 0 && <section className="section"><Empty title="Create a goal first">Tasks are attached to a goal. Add one on the <Link to="/goals">Personal Goals page</Link>.</Empty></section>}
    {tasks === null ? !error && <Loading /> : tasks.length ? <section className="grid two section">{tasks.map(task => <article className="card task-card" key={task.id}>
      <div className="card-top"><span className="badge">{task.goals?.title || 'Goal'}</span><span className="xp">+{task.xp_reward} XP</span></div><h2>{task.title}</h2><p className="muted">{task.description || 'A small step counts.'}</p>
      {task.reminder_at && <p className="tiny">Reminder: {new Date(task.reminder_at).toLocaleString()}</p>}
      {task.completion ? <p className="success compact">Completed {task.completion.completed_at ? `on ${new Date(task.completion.completed_at).toLocaleDateString()}` : ''} · +{task.completion.xp_earned} XP</p> : <button onClick={() => complete(task)} disabled={busy}>Complete task</button>}
    </article>)}</section> : goals?.length > 0 && <section className="section"><Empty title="No tasks yet">Add a task above to start earning XP.</Empty></section>}
  </main>;
}

function ProgressPage() {
  const token = useToken(); const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/progress', token).then(setData).catch(err => setError(err.message)); }, [token]);
  const maxCount = Math.max(1, ...(data?.week || []).map(day => day.count));
  return <main className="wrap main"><PageHeader title="Progress Dashboard" description="Your progress grows with each finished task." />
    {error && <p className="error">{error}</p>}{!data ? !error && <Loading /> : <>
      <section className="grid three stats-grid"><article className="card"><div className="eyebrow">TOTAL XP</div><div className="stat">{data.profile.total_xp}</div><p className="muted">Level {data.profile.current_level}</p></article><article className="card"><div className="eyebrow">TASKS COMPLETED</div><div className="stat">{data.completions.length}</div><p className="muted">Every completed task adds up.</p></article><article className="card"><div className="eyebrow">ACTIVE GOALS</div><div className="stat">{data.activeGoalCount}</div><p className="muted">Out of {data.goalCount} total goals.</p></article></section>
      <section className="card section"><h2>This week</h2><p className="muted">Completed tasks per day</p><div className="chart" role="img" aria-label="Completed tasks over the last seven days">{data.week.map(day => <div className="chart-column" key={day.date}><span className="chart-value">{day.count || ''}</span><div className="bar-track"><div className="bar" style={{ height: `${Math.max(day.count ? 12 : 3, day.count / maxCount * 100)}%` }} /></div><span className="chart-label">{day.label}</span></div>)}</div></section>
      <section className="section"><h2>Recent activity</h2>{data.completions.length ? <ul className="activity-list">{data.completions.slice(0, 10).map(item => <li key={item.id}><span>Task completed</span><strong>+{item.xp_earned} XP</strong><time>{item.completed_at ? new Date(item.completed_at).toLocaleString() : ''}</time></li>)}</ul> : <Empty title="No activity yet">Finish a task to start tracking your progress.</Empty>}</section>
    </>}
  </main>;
}

function RewardsPage() {
  const token = useToken(); const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/rewards', token).then(setData).catch(err => setError(err.message)); }, [token]);
  return <main className="wrap main"><PageHeader title="Rewards & Achievements" description="Celebrate milestones earned through your progress." />
    {error && <p className="error">{error}</p>}{!data ? !error && <Loading /> : data.rewards.length ? <section className="grid three section">{data.rewards.map(reward => <article className="card reward-card" key={reward.id}>
      <div className="eyebrow">{reward.reward_type}</div><h2>{reward.title}</h2><p className="muted">{reward.description || 'A milestone worth celebrating.'}</p><div className="reward-footer"><span>{reward.required_xp} XP required</span><span className={`badge ${reward.unlocked_at ? 'completed' : ''}`}>{reward.unlocked_at ? 'Unlocked' : 'Locked'}</span></div>
    </article>)}</section> : <section className="section"><Empty title="Rewards are on the way">There are no rewards configured yet.</Empty></section>}
  </main>;
}

function ProfilePage() {
  const token = useToken(); const [profile, setProfile] = useState(null); const [name, setName] = useState('');
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/me', token).then(({ profile: value }) => { setProfile(value); setName(value.name || ''); }).catch(err => setError(err.message)); }, [token]);
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { const { profile: updated } = await api('/api/me', token, { method: 'PUT', body: json({ name }) }); setProfile(updated); setName(updated.name); setMessage('Profile saved.'); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <main className="wrap main"><PageHeader title="User Profile" description="Keep your account details up to date." />
    {error && <p className="error">{error}</p>}{message && <p className="success">{message}</p>}
    {!profile ? !error && <Loading /> : <section className="card profile-card"><form className="inline-form" onSubmit={save}><label>Display name<input value={name} onChange={event => setName(event.target.value)} required maxLength="100" /></label><label>Email address<input value={profile.email || ''} readOnly disabled /></label><div className="form-actions"><button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div></form><div className="profile-stats"><span>Level <strong>{profile.current_level}</strong></span><span>Total XP <strong>{profile.total_xp}</strong></span><span>Member since <strong>{profile.created_at ? new Date(profile.created_at).toLocaleDateString() : 'Today'}</strong></span></div></section>}
  </main>;
}

function App() {
  return <AuthProvider><BrowserRouter><Shell><Routes>
    <Route path="/" element={<Intro />} /><Route path="/login" element={<AuthPage />} /><Route path="/register" element={<AuthPage register />} />
    <Route path="/home" element={<Protected><HomePage /></Protected>} /><Route path="/goals" element={<Protected><GoalsPage /></Protected>} />
    <Route path="/tasks" element={<Protected><TasksPage /></Protected>} /><Route path="/progress" element={<Protected><ProgressPage /></Protected>} />
    <Route path="/rewards" element={<Protected><RewardsPage /></Protected>} /><Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Shell></BrowserRouter></AuthProvider>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);

