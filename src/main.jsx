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
  const contentType = response.headers.get('content-type') || '';
  let body;
  if (contentType.includes('application/json')) body = await response.json();
  else {
    const text = (await response.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    body = { error: text || `The server returned an unexpected response (${response.status}).` };
  }
  if (!response.ok) throw new Error(body.error || 'Request failed. Please try again.');
  return body;
}

const json = value => JSON.stringify(value);

function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); return undefined; }
    supabase.auth.getSession().then(({ data, error }) => {
      if (active) { setSession(data?.session || null); setLoading(false); }
      if (error) console.error(error);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => { setSession(next); if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({ supabase, session, loading, recovery, setRecovery }), [session, loading, recovery]);
  return <Auth.Provider value={value}>{children}</Auth.Provider>;
}

function Shell({ children }) {
  const { session, supabase: client } = useContext(Auth);
  const location = useLocation();
  const navigate = useNavigate();
  const links = [['Home', '/home'], ['Goals', '/goals'], ['Daily Tasks', '/tasks'], ['Progress', '/progress'], ['Rewards', '/rewards'], ['Profile', '/profile']];
  const isPublicPage = ['/', '/login', '/register'].includes(location.pathname);
  async function signOut() {
    const { error } = await client.auth.signOut();
    if (!error) navigate('/login');
  }
  if (isPublicPage) return <><header className="intro-header shell"><Link className="brand" to="/"><span className="brand-mark">✦</span>LIFE XP</Link></header>{children}</>;
  return <>
    <header className="topbar"><div className="nav wrap">
      <Link className="brand" to="/home"><span className="brand-mark">✦</span>LIFE XP</Link>
      <nav className="navlinks" aria-label="Main navigation">{links.map(([name, path]) => <Link className={location.pathname === path ? 'active' : ''} key={path} to={path}><span>{name}</span></Link>)}</nav>
      <div className="navright">{session && <NavXp token={session.access_token} />}<Link className="avatar" to="/profile" aria-label="User profile">{session?.user?.user_metadata?.name?.split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase() || 'ME'}</Link>{session && <button className="secondary" onClick={signOut}>Sign out</button>}</div>
    </div></header>{children}<nav className="mobile-nav" aria-label="Mobile navigation">{[['⌂','/home','Home'],['◎','/goals','Goals'],['✓','/tasks','Tasks'],['↗','/progress','Progress'],['♕','/rewards','Rewards']].map(([icon,path,name])=><Link key={path} className={location.pathname===path?'active':''} to={path}><span>{icon}</span><small>{name}</small></Link>)}</nav>
  </>;
}

function NavXp({ token }) {
  const [profile, setProfile] = useState(null);
  useEffect(() => { api('/api/me', token).then(({profile:value}) => setProfile(value)).catch(() => setProfile(null)); }, [token]);
  const xp = Number(profile?.total_xp || 0); const level = Number(profile?.current_level || 1);
  return <div className="xp-meter" title={`${xp} total XP`}><div className="xp-meter-top"><span>LEVEL {level}</span><b>{xp} XP</b></div><div className="xp-meter-track"><span style={{width:`${xp % 100}%`}} /></div></div>;
}

function Protected({ children }) {
  const { session, loading } = useContext(Auth);
  if (loading) return <main className="wrap main"><p className="muted">Loading your account…</p></main>;
  return session ? children : <Navigate to="/login" replace />;
}

function Intro() {
  const { loading } = useContext(Auth);
  if (loading) return <main className="shell main"><Loading /></main>;
  const actions = <div className="hero-actions intro-auth-actions"><Link className="btn" to="/login">Log in</Link><Link className="btn secondary" to="/register">Create account</Link></div>;
  return <main className="wrap main">
    <section className="hero intro-hero"><div className="eyebrow">Your personal growth companion</div><h1>Make progress<br/>feel like a game.</h1>
      <p>Build habits that stick, make progress you can see, and celebrate every version of you along the way. LIFE XP helps you turn the things you care about into small, doable steps.</p>
      {actions}<a className="intro-how-link" href="#how-it-works">See how it works ↓</a><div className="intro-note">Free to explore · Just-for-fun XP · Your goals, your pace</div>
      <div className="intro-orbit" aria-hidden="true"><div className="orbit-center">✦</div><span className="orbit-chip chip-one">⚡ +20 XP</span><span className="orbit-chip chip-two">🎯 Goal reached</span><span className="orbit-chip chip-three">🔥 7 day streak</span></div>
    </section>
    <section className="section intro-section"><div className="eyebrow">What you can do</div><h2 className="intro-heading">A little structure. A lot of momentum.</h2><p className="subtitle">LIFE XP gives your everyday effort a place to grow.</p><div className="grid three intro-features">{[['🎯','Set personal goals','Choose meaningful goals, break them into steps, and see how far you’ve come.'],['✓','Build daily habits','Use bite-sized tasks and weekly challenges to make consistency feel achievable.'],['⚡','Track your progress','Earn XP, grow your streaks, and celebrate milestones as you move forward.']].map(([icon,title,desc])=><article className="card" key={title}><div className="icon">{icon}</div><h3>{title}</h3><p className="muted">{desc}</p></article>)}</div></section>
    <section className="section card intro-how" id="how-it-works"><div><div className="eyebrow">How it works</div><h2 className="intro-heading">Your next step starts small.</h2><p className="muted">No perfect routine required. Just show up for the next thing that matters to you.</p></div><div className="intro-steps">{[['01','Pick a goal','Choose something you want to make time for.'],['02','Take a small action','Turn your goal into a task you can do today.'],['03','Notice your progress','Keep going, earn XP, and celebrate each win.']].map(([n,title,desc])=><div className="intro-step" key={n}><span>{n}</span><div><b>{title}</b><small>{desc}</small></div></div>)}</div></section>
  </main>;
}

function AuthPage({ register = false }) {
  const { supabase: client, recovery, setRecovery } = useContext(Auth);
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [confirmationNeeded, setConfirmationNeeded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get('mode') === 'recovery' || recovery) setRecoveryMode(true); }, [recovery]);

  async function sendReset(event) {
    event.preventDefault(); setError(''); setMessage('');
    if (!client) { setError('Supabase is not configured.'); return; }
    if (!email.trim()) { setError('Enter your email address first.'); return; }
    setBusy(true);
    try {
      const { error: resetError } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/login?mode=recovery` });
      if (resetError) throw resetError;
      setMessage('If an account exists for this email, a password reset link will arrive shortly.');
    } catch (err) { setError(err.message || 'Could not start password reset.'); }
    finally { setBusy(false); }
  }

  async function saveNewPassword(event) {
    event.preventDefault(); setError(''); setMessage('');
    const nextPassword = String(new FormData(event.currentTarget).get('new-password') || '');
    if (nextPassword.length < 8) { setError('Use a password with at least 8 characters.'); return; }
    setBusy(true);
    try {
      const { error: updateError } = await client.auth.updateUser({ password: nextPassword });
      if (updateError) throw updateError;
      setRecovery(false); setRecoveryMode(false); navigate('/home');
    } catch (err) { setError(err.message || 'Could not update your password.'); }
    finally { setBusy(false); }
  }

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
        setMessage('Account created. Email confirmation is still enabled for this Supabase project. Turn it off in Supabase Auth settings to sign in immediately.');
        return;
      }
      if (result.data.session) navigate('/home');
    } catch (err) {
      const raw = err.message || '';
      const text = register && /already registered|already exists/i.test(raw)
        ? 'This email already has a LIFE XP account. Go to Log in and choose Forgot password? to set a new password.'
        : !register && /invalid login credentials/i.test(raw)
          ? 'That email and password do not match. Choose Forgot password? to set a new password.'
          : raw || 'Could not sign in. Check your details.';
      setError(text);
      setConfirmationNeeded(!register && /email not confirmed/i.test(text));
    } finally { setBusy(false); }
  }

  return <main className="wrap main"><section className="card auth-card">
    <Link className="brand" to="/"><span className="brand-mark">✦</span>LIFE XP</Link>
    <div className="eyebrow">{recoveryMode ? 'Account recovery' : register ? 'Start your next chapter' : 'Good to see you again'}</div>
    <h1>{recoveryMode ? 'Set a new password' : resetMode ? 'Reset your password' : register ? 'Create your account' : 'Welcome back'}</h1>
    <p className="muted">{recoveryMode ? 'Choose a new password for your account.' : resetMode ? 'We’ll send a secure reset link if this email has an account.' : register ? 'A little progress adds up to a lot.' : 'Your next small win is waiting.'}</p>
    {recoveryMode ? <form onSubmit={saveNewPassword}><label>New password<div className="password-field"><input name="new-password" type={showPassword?'text':'password'} required minLength="8" autoComplete="new-password"/><button type="button" className="password-toggle" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div></label>{error&&<p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy?'Saving…':'Save new password'}</button></form>
    : resetMode ? <form onSubmit={sendReset}><label>Email address<input name="email" type="email" required autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)}/></label>{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}<button disabled={busy}>{busy?'Sending…':'Send reset link'}</button><button type="button" className="secondary" onClick={()=>{setResetMode(false);setMessage('');setError('');}}>Back to log in</button></form>
    : <form onSubmit={submit}>
      {register && <label>Name<input name="name" required maxLength="100" autoComplete="name" /></label>}
      <label>Email address<input name="email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label>Password<div className="password-field"><input name="password" type={showPassword?'text':'password'} required minLength="8" autoComplete={register ? 'new-password' : 'current-password'} /><button type="button" className="password-toggle" onClick={()=>setShowPassword(v=>!v)}>{showPassword?'Hide':'Show'}</button></div></label>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account →' : 'Log in →'}</button>
      {!register&&<button type="button" className="text-button" onClick={()=>{setResetMode(true);setError('');setMessage('');}}>Forgot password?</button>}
      {confirmationNeeded&&<p className="error">This account’s email is not confirmed. Disable email confirmation in Supabase Auth settings or confirm the account.</p>}
    </form>}
    {!recoveryMode&&!resetMode&&<p className="tiny">{register ? 'Already have an account? ' : 'New to LIFE XP? '}<Link to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create an account'}</Link></p>}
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
  const [data, setData] = useState(null); const [tasks, setTasks] = useState([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const load = () => Promise.all([api('/api/overview', token), api('/api/tasks', token)]).then(([overview,taskData]) => { setData(overview); setTasks(taskData.tasks); }).catch(err => setError(err.message));
  useEffect(() => { load(); }, [token]);
  async function complete(task) {
    setBusy(true); setError('');
    try { await api(`/api/tasks/${task.id}/complete`, token, { method:'POST', body:'{}' }); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const openTasks = tasks.filter(task => !task.completion); const doneTasks = tasks.length-openTasks.length;
  const focusGoal = data?.goals?.[0]; const level = data?.profile?.current_level || 1; const xp = data?.profile?.total_xp || 0;
  return <main className="shell main"><section className="hero"><div className="eyebrow">Your life, leveled up</div><h1>Small steps.<br/>Big main-character energy.</h1><p>Build habits that stick, make progress you can see, and celebrate every version of you along the way.</p><div className="hero-actions"><Link className="btn" to="/goals">Explore my goals →</Link><Link className="btn secondary" to="/tasks">See today’s tasks</Link></div></section>
    {error && <p className="error" role="alert">{error}</p>}{!data ? !error && <Loading /> : <>
      <section className="section grid four"><article className="card"><div className="icon">⚡</div><div className="stat">{xp.toLocaleString()}</div><div className="stat-label">Total XP earned</div></article><article className="card"><div className="icon">🔥</div><div className="stat">{level}</div><div className="stat-label">Current level</div></article><article className="card"><div className="icon">🎯</div><div className="stat">{data.goals.filter(goal=>goal.status==='active').length}</div><div className="stat-label">Goals in progress</div></article><article className="card"><div className="icon">🏆</div><div className="stat">{data.completedCount}</div><div className="stat-label">Tasks completed</div></article></section>
      <section className="section grid two"><article className="card"><div className="row section-head"><h2>Today’s quest</h2><span className="pill">{doneTasks} of {tasks.length} complete</span></div><div className="progress"><span style={{width:`${tasks.length?doneTasks/tasks.length*100:0}%`}}/></div><div className="list">{tasks.length ? tasks.slice(0,4).map(task=><div className="list-item" key={task.id}><button className={`check ${task.completion?'done':''}`} onClick={()=>!task.completion&&complete(task)} disabled={busy||!!task.completion} aria-label={`Complete ${task.title}`}>{task.completion?'✓':''}</button><div className="grow"><b className={`task-title ${task.completion?'done':''}`}>{task.title}</b><div className="tiny">{task.goals?.title || 'Daily task'} · +{task.xp_reward} XP</div></div></div>):<p className="muted">Create a task to start your first quest.</p>}</div><Link className="btn secondary" to="/tasks" style={{marginTop:16}}>View all tasks</Link></article>
        <article className="card"><div className="row section-head"><h2>Focus goal</h2>{focusGoal&&<span className="pill">{focusGoal.status}</span>}</div>{focusGoal?<><div style={{fontSize:38,margin:'12px 0'}}>🎯</div><h3>{focusGoal.title}</h3><p className="muted">{focusGoal.description || 'You’re building momentum one small step at a time.'}</p><div className="progress"><span style={{width:`${Math.min(100,(focusGoal.tasks?.length||0)*12)}%`}}/></div><div className="row tiny"><span>{focusGoal.tasks?.length||0} tasks planned</span><span>Level {level}</span></div></>:<><div style={{fontSize:38,margin:'12px 0'}}>✨</div><h3>Your next meaningful goal</h3><p className="muted">Choose something you care about and turn it into a small, doable step.</p></>}<Link to="/goals" className="btn secondary" style={{marginTop:18}}>Open my goals</Link></article></section>
      <section className="section card"><div className="row mobile-stack"><div><div className="eyebrow">Your next level</div><h2 style={{margin:'6px 0'}}>You’re closer than you think.</h2><div className="muted">{100-(xp%100)} XP until Level {level+1} · Keep your momentum going!</div></div><Link className="btn" to="/progress">See my progress →</Link></div></section>
    </>}
    <footer className="footer"><div className="shell row"><span>LIFE XP · Make your everyday count.</span><span>Your progress, your pace.</span></div></footer></main>;
}

function GoalsPage() {
  const token = useToken();
  const [goals, setGoals] = useState(null); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false); const [refresh, setRefresh] = useState(0);
  useEffect(() => { setError(''); Promise.all([api('/api/goals', token),api('/api/tasks',token)]).then(([goalData,taskData])=>setGoals(goalData.goals.map(goal=>({...goal,tasks:(taskData.tasks||[]).filter(task=>task.goal_id===goal.id)})))).catch(err => setError(err.message)); }, [token, refresh]);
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
  const [reflection,setReflection]=useState(()=>localStorage.getItem('lifeXpReflection')||'');
  function saveReflection(event){event.preventDefault();localStorage.setItem('lifeXpReflection',reflection);setMessage('Reflection saved on this device.');}
  return <main className="shell main"><div className="row mobile-stack"><div><PageHeader eyebrow="Make it meaningful" title="Personal Goals" description="Big ambitions become doable when you turn them into small, steady steps."/></div></div>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    <div className="row mobile-stack section-head"><h2>Your active goals</h2><button onClick={()=>document.getElementById('goal-title')?.focus()}>＋ Add a goal</button></div>
    <section className="card form-card"><h2>Create a goal</h2><form className="inline-form goal-form" onSubmit={addGoal}><label>Goal title<input id="goal-title" name="title" required maxLength="200" placeholder="For example: Read more often" /></label><label>Description<textarea name="description" rows="2" maxLength="2000" placeholder="Why does this goal matter to you?" /></label><button disabled={busy}>{busy ? 'Saving…' : 'Add a goal'}</button></form></section>
    {goals === null ? !error && <Loading /> : goals.length ? <section className="grid three section">{goals.map((goal,index) => {const total=goal.tasks?.length||0;const done=goal.tasks?.filter(task=>task.completion).length||0;return <article className="card goal-card" key={goal.id}><div className="row"><span className="goal-icon">{['📚','🏃','✨','🎨','🌱'][index%5]}</span><span className={`pill ${goal.status==='completed'?'gold':''}`}>{goal.status}</span></div><h3 style={{marginTop:16}}>{goal.title}</h3><p className="muted">{goal.description || 'A goal is a direction. Keep moving one step at a time.'}</p><div className="row tiny"><b>{done} / {total} tasks complete</b><span>{total?`${Math.round(done/total*100)}%`: 'Just started'}</span></div><div className="progress"><span style={{width:`${total?done/total*100:0}%`}}/></div><div className="actions"><button className="secondary" onClick={()=>changeStatus(goal)}>{goal.status==='completed'?'Reopen goal':'Mark complete'}</button><button className="ghost" onClick={()=>remove(goal)}>Delete</button></div></article>})}</section> : <section className="section notice" id="goal-empty-state">No goals yet? Start with one small thing you would love to make progress on.</section>}
    <section className="section grid two"><article className="card"><h2>Goal setting, made simple</h2><div className="list" style={{marginTop:14}}>{[['01','Make it yours','Choose something you actually care about.'],['02','Keep it bite-sized','Define steps you can reach this week.'],['03','Celebrate progress','Every step forward earns XP.']].map(([n,title,detail])=><div className="list-item" key={n}><span className="pill">{n}</span><div><b>{title}</b><div className="tiny">{detail}</div></div></div>)}</div></article><article className="card"><div className="eyebrow">Quick reflection</div><h2 style={{marginTop:8}}>What’s your next step?</h2><p className="muted">Write one small action you can take today.</p><form onSubmit={saveReflection}><div className="field"><textarea rows="3" value={reflection} onChange={event=>setReflection(event.target.value)} placeholder="Today, I’ll…"/></div><button type="submit">Save reflection</button></form></article></section>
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
  const [challenge,setChallenge] = useState(()=>Number(localStorage.getItem('lifeXpChallenge')||3));
  function updateChallenge(){const next=Math.min(6,challenge+1);setChallenge(next);localStorage.setItem('lifeXpChallenge',String(next));setMessage(next===6?'Weekly challenge complete!':'Challenge progress updated.');}
  const doneCount=tasks?.filter(task=>task.completion).length||0; const earned=tasks?.reduce((sum,task)=>sum+Number(task.completion?.xp_earned||0),0)||0;
  return <main className="shell main"><div className="eyebrow">One day at a time</div><h1 className="title">Daily tasks &amp; challenges</h1><p className="subtitle">Tiny actions build momentum. Check off a task to celebrate the win.</p>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    <section className="section grid four"><article className="card"><div className="stat">{doneCount} / {tasks?.length||0}</div><div className="stat-label">Tasks complete</div><div className="progress"><span style={{width:`${tasks?.length?doneCount/tasks.length*100:0}%`}}/></div></article><article className="card"><div className="stat">+{earned}</div><div className="stat-label">XP earned from tasks</div></article><article className="card"><div className="stat">{challenge} 🔥</div><div className="stat-label">Weekly challenge steps</div></article><article className="card"><div className="stat">{Math.max(0,6-challenge)}</div><div className="stat-label">Steps until weekly bonus</div></article></section>
    {goals?.length > 0 && <section className="card form-card"><h2>Add a task</h2><form className="inline-form task-form" onSubmit={addTask}>
      <label>Goal<select name="goal_id" required defaultValue=""><option value="" disabled>Choose a goal</option>{goals.map(goal => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label>
      <label>Task title<input name="title" required maxLength="200" placeholder="What small step will you take?" /></label>
      <label>Description<textarea name="description" rows="2" maxLength="2000" placeholder="Add a little detail (optional)" /></label>
      <div className="form-row"><label>XP reward<input name="xp_reward" type="number" min="0" max="10000" step="1" defaultValue="10" required /></label><label>Reminder<input name="reminder_at" type="datetime-local" /></label></div>
      <button disabled={busy}>{busy ? 'Saving…' : 'Add task'}</button>
    </form></section>}
    {goals?.length === 0 && <section className="section"><Empty title="Create a goal first">Tasks are attached to a goal. Add one on the <Link to="/goals">Personal Goals page</Link>.</Empty></section>}
    {tasks === null ? !error && <Loading /> : <section className="section grid two"><article className="card"><div className="row section-head"><h2>Today’s tasks</h2><span className="pill">{doneCount} of {tasks.length} complete</span></div><div className="list">{tasks.length ? tasks.map(task=><div className="list-item" key={task.id}><button className={`check ${task.completion?'done':''}`} disabled={busy||!!task.completion} onClick={()=>complete(task)} aria-label={`Complete ${task.title}`}>{task.completion?'✓':''}</button><div className="grow"><b className={`task-title ${task.completion?'done':''}`}>{task.title}</b><div className="tiny">{task.goals?.title||'Personal goal'} · +{task.xp_reward} XP</div>{task.reminder_at&&<div className="tiny">Reminder: {new Date(task.reminder_at).toLocaleString()}</div>}</div>{task.completion?<span className="xp">+{task.completion.xp_earned} XP</span>:null}</div>):<p className="muted">No tasks yet. Add a goal, then create a task for it.</p>}</div></article>
      <article className="card"><div className="eyebrow">Weekly challenge</div><h2 style={{margin:'8px 0'}}>The 3-2-1 reset</h2><p className="muted">Move your body 3 times, make 2 nourishing meals, and take 1 hour just for you.</p><div className="progress"><span style={{width:`${challenge/6*100}%`}}/></div><div className="row tiny"><span>{challenge} of 6 challenge steps</span><span>+150 XP bonus</span></div><div className="list" style={{margin:'15px 0'}}><div className="list-item"><span>✓</span><span className="grow">Movement sessions</span><span className="pill">{Math.min(challenge,3)} / 3</span></div><div className="list-item"><span>✓</span><span className="grow">Nourishing meals</span><span className="pill">{Math.max(0,Math.min(challenge-3,2))} / 2</span></div><div className="list-item"><span>○</span><span className="grow">An hour for yourself</span><span className="pill">{challenge===6?1:0} / 1</span></div></div><button onClick={updateChallenge} disabled={challenge>=6}>{challenge>=6?'Challenge complete ✓':'Update challenge'}</button><p className="tiny">Challenge progress is saved in this browser.</p></article></section>}
  </main>;
}

function ProgressPage() {
  const token = useToken(); const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { api('/api/progress', token).then(setData).catch(err => setError(err.message)); }, [token]);
  const maxCount = Math.max(1, ...(data?.week || []).map(day => day.count));
  const [reflection,setReflection]=useState(()=>localStorage.getItem('lifeXpProgressReflection')||''); const [period,setPeriod]=useState('This week');
  function saveReflection(event){event.preventDefault();localStorage.setItem('lifeXpProgressReflection',reflection);setSaved(true);}
  const [saved,setSaved]=useState(false); const totalXp=data?.profile?.total_xp||0; const completed=data?.completions?.length||0; const taskTotal=data?.taskCount||0; const consistency=taskTotal?Math.round(completed/taskTotal*100):0;
  return <main className="shell main"><div className="row mobile-stack"><div><div className="eyebrow">Look how far you’ve come</div><h1 className="title">Progress dashboard</h1><p className="subtitle">A little consistency makes a big difference. Here’s your recent momentum.</p></div><select aria-label="Time period" value={period} onChange={event=>setPeriod(event.target.value)}><option>This week</option><option>This month</option><option>This year</option></select></div>
    {error && <p className="error">{error}</p>}{!data ? !error && <Loading /> : <>
      <section className="section grid four"><article className="card"><div className="icon">⚡</div><div className="stat">{totalXp}</div><div className="stat-label">XP earned · Level {data.profile.current_level}</div></article><article className="card"><div className="icon">✓</div><div className="stat">{completed}</div><div className="stat-label">Tasks completed</div></article><article className="card"><div className="icon">🔥</div><div className="stat">{Math.max(0,...data.week.map(day=>day.count))}</div><div className="stat-label">Best day this week</div></article><article className="card"><div className="icon">🎯</div><div className="stat">{consistency}%</div><div className="stat-label">Task completion rate</div></article></section>
      <section className="section grid two"><article className="card"><div className="row"><div><h2>Tasks completed</h2><div className="tiny">Recent activity · {period}</div></div><span className="pill">{totalXp} XP total</span></div><div className="chart" role="img" aria-label="Completed tasks over the last seven days">{data.week.map(day=><div className="bar" style={{height:`${Math.max(day.count?12:4,day.count/maxCount*100)}%`}} key={day.date}><label>{day.label}</label></div>)}</div></article><article className="card"><h2>Habit consistency</h2><div className="tiny">Your routines grow one repeat at a time</div><div className="list" style={{marginTop:18}}>{[['Tasks completed',consistency],['Goals in progress',data.activeGoalCount?Math.min(100,data.activeGoalCount*25):0],['Weekly momentum',Math.min(100,completed*12)]].map(([label,value])=><div key={label}><div className="row"><b>{label}</b><span className="tiny">{value}%</span></div><div className="progress"><span style={{width:`${value}%`}}/></div></div>)}</div></article></section>
      <section className="section grid two"><article className="card"><h2>Milestones reached</h2><div className="list" style={{marginTop:15}}><div className="list-item"><span className="icon">🌱</span><div className="grow"><b>{completed?`${completed} tasks completed`:'Your first task is waiting'}</b><div className="tiny">Every finished step counts</div></div><span className="xp">+{totalXp} XP</span></div><div className="list-item"><span className="icon">🎯</span><div className="grow"><b>{data.goalCount} personal goals</b><div className="tiny">Keep your focus close</div></div><Link className="tiny" to="/goals">View →</Link></div></div></article><article className="card"><div className="eyebrow">A note to yourself</div><h2 style={{marginTop:8}}>Progress isn’t always linear.</h2><p className="muted">Every time you choose to invest in yourself, that effort matters. Keep that feeling close.</p><form onSubmit={saveReflection}><div className="field"><textarea rows="3" value={reflection} onChange={event=>{setReflection(event.target.value);setSaved(false);}} placeholder="Write yourself a reminder…"/></div><button type="submit">{saved?'Saved ✓':'Save reflection'}</button></form><Link className="btn secondary" to="/tasks">Choose today’s next step</Link></article></section>
    </>}
  </main>;
}

function RewardsPage() {
  const token = useToken(); const [data, setData] = useState(null); const [error, setError] = useState('');
  const [filter,setFilter]=useState('All');
  useEffect(() => { api('/api/rewards', token).then(setData).catch(err => setError(err.message)); }, [token]);
  const filtered=(data?.rewards||[]).filter(item=>filter==='All'||item.reward_type.toLowerCase()===(filter==='XP'?'reward':filter.toLowerCase()));
  return <main className="shell main"><div className="eyebrow">Celebrate every win</div><h1 className="title">Rewards &amp; achievements</h1><p className="subtitle">Your effort deserves a little celebration. Collect XP, unlock badges, and keep building your story.</p>
    {error && <p className="error">{error}</p>}{!data ? !error && <Loading /> : <>
      <section className="section grid three"><article className="card"><div className="icon">⚡</div><div className="stat">{data.profile?.total_xp||0}</div><div className="stat-label">XP balance</div></article><article className="card"><div className="icon">🏆</div><div className="stat">{data.rewards.filter(item=>item.unlocked_at).length} / {data.rewards.length}</div><div className="stat-label">Achievements unlocked</div></article><article className="card"><div className="icon">🎁</div><div className="stat">{data.rewards.filter(item=>!item.unlocked_at).length}</div><div className="stat-label">Rewards to unlock</div></article></section>
      <section className="section"><div className="row mobile-stack section-head"><h2>Achievement collection</h2><div className="tabs">{['All','Habits','Goals','XP'].map(tab=><button key={tab} className={filter===tab?'selected':''} onClick={()=>setFilter(tab)}>{tab}</button>)}</div></div>{filtered.length?<div className="grid four">{filtered.map((reward,index)=><article className="card reward-card" key={reward.id}><div className="badge">{reward.unlocked_at?'🏆':['⚡','🌱','🔥','✨'][index%4]}</div><span className={`pill ${reward.unlocked_at?'':'gold'}`}>{reward.unlocked_at?'UNLOCKED':'IN PROGRESS'}</span><h3 style={{marginTop:13}}>{reward.title}</h3><div className="tiny">{reward.description||`${reward.required_xp} XP milestone`}</div><div className="progress"><span style={{width:`${reward.unlocked_at?100:Math.min(95,Math.round((data.profile.total_xp/reward.required_xp)*100)||0)}%`}}/></div></article>)}</div>:<Empty title="No achievements in this category">Try another filter to see your milestones.</Empty>}</section>
      <section className="section"><div className="row section-head"><h2>Spend XP on a little joy</h2><span className="tiny">Just-for-fun reward ideas</span></div><div className="grid three">{[['☕','Slow morning','Give yourself a screen-free hour and a favorite drink.'],['🎬','Movie night','Pick a film, make a cozy corner, and press play.'],['🌿','Fresh air adventure','Explore a new park, trail, or part of your neighborhood.']].map(([icon,title,description])=><article className="card" key={title}><div className="row"><div className="icon">{icon}</div><span className="pill gold">Just for you</span></div><h3 style={{marginTop:15}}>{title}</h3><p className="muted">{description}</p></article>)}</div></section>
    </>}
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
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'ME';
  return <main className="shell main"><div className="eyebrow">Your space</div><h1 className="title">User profile</h1><p className="subtitle">A snapshot of who you are and what you’re working toward.</p>
    {error && <p className="error">{error}</p>}{message && <p className="success">{message}</p>}
    {!profile ? !error && <Loading /> : <>
      <section className="card section"><div className="profile-head"><div className="avatar big-avatar">{initials}</div><div className="grow"><h2 style={{margin:'0 0 5px'}}>{profile.name}</h2><div className="muted">{profile.email} · Member since {profile.created_at?new Date(profile.created_at).toLocaleDateString():'today'}</div><div className="xp" style={{marginTop:10}}>✦ Level {profile.current_level} · {profile.total_xp.toLocaleString()} XP</div></div><button className="secondary" onClick={()=>document.getElementById('profile-name')?.focus()}>✎ Edit profile</button></div></section>
      <section className="section grid two"><article className="card"><h2>About me</h2><p className="muted" style={{lineHeight:1.8}}>Make room for meaningful goals, steady progress, and everyday wins. Your profile details and XP are connected to your account.</p><div className="row" style={{marginTop:20}}><span className="tiny">ACCOUNT</span><span className="pill">Email confirmed</span></div></article><article className="card"><h2>Level journey</h2><div className="row" style={{marginTop:16}}><div><div className="stat">{profile.total_xp} <span className="tiny">XP</span></div><div className="muted">{100-(profile.total_xp%100)} XP to Level {profile.current_level+1}</div></div><div className="level-ring"><div><strong>{profile.current_level}</strong><small>LEVEL</small></div></div></div><div className="progress"><span style={{width:`${profile.total_xp%100}%`}}/></div></article></section>
      <section className="section card profile-card"><h2>Edit profile details</h2><form className="inline-form" onSubmit={save}><label>Display name<input id="profile-name" value={name} onChange={event=>setName(event.target.value)} required maxLength="100"/></label><label>Email address<input value={profile.email||''} readOnly disabled/></label><div className="form-actions"><button disabled={busy}>{busy?'Saving…':'Save profile'}</button></div></form><div className="profile-stats"><span>Level <strong>{profile.current_level}</strong></span><span>Total XP <strong>{profile.total_xp}</strong></span><span>Member since <strong>{profile.created_at?new Date(profile.created_at).toLocaleDateString():'Today'}</strong></span></div></section>
    </>}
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

