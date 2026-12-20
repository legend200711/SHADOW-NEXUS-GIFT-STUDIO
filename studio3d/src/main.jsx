// Shadow Nexus Gift Creator Studio — professional 3D holographic gift production laboratory.
// A standalone app on the studio's own local server and database. It never connects to Shadow Nexus
// Social services; all coins and payments are simulated.
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { useStudio, api, auth } from './store.js';
import { Library } from './ui/Library.jsx';
import { Workspace, ProjectActions } from './ui/Workspace.jsx';
import { Btn, Toasts, AskHost, Icon } from './ui/common.jsx';
import { STEPS } from './store.js';
import './styles.css';

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => setH(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

function Login({ onDone }) {
  const [cfg, setCfg] = useState(null);
  const [demo, setDemo] = useState([]);
  const [f, setF] = useState({ username: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get('/auth/config').then((c) => { setCfg(c); if (c.demoLogin) api.get('/auth/demo-accounts').then((r) => setDemo(r.accounts)).catch(() => {}); }).catch(() => setCfg({}));
  }, []);
  const done = (r) => { auth.token = r.token; onDone(); };
  const submit = async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { done(await api.post('/auth/login', f)); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  const demoLogin = async (username) => { try { done(await api.post('/auth/demo-login', { username })); } catch (x) { setErr(x.message); } };
  return (
    <div className="login">
      <form className="dialog" onSubmit={submit}>
        <div className="brand"><i className="mark" /><div>Shadow Nexus<small>Gift Creator Studio · 3D</small></div></div>
        <p className="dim" style={{ margin: 0 }}>Sign in to your studio. This studio is fully independent: its own local database, test accounts and simulated Shadow Coins.</p>
        <label className="field">Username<input className="input" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required /></label>
        <label className="field">Password<input className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
        {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
        <Btn className="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
        {cfg?.demoLogin && demo.length > 0 && <><b className="small dim">Test accounts (development only)</b><div className="row wrap">{demo.filter((a) => ['admin', 'designer'].includes(a.role)).slice(0, 4).map((a) => <Btn key={a.username} className="sm" onClick={() => demoLogin(a.username)}>{a.display_name} · {a.role}</Btn>)}</div></>}
      </form>
    </div>
  );
}

function App() {
  const user = useStudio((s) => s.user);
  const [ready, setReady] = useState(false);
  const hash = useHash();
  useEffect(() => { useStudio.getState().loadMe().finally(() => setReady(true)); const u = () => { auth.token = null; useStudio.setState({ user: null }); }; addEventListener('studio:unauthorized', u); return () => removeEventListener('studio:unauthorized', u); }, []);
  if (!ready) return <div className="login"><div className="loader" /></div>;
  if (!user) return <Login onDone={() => useStudio.getState().loadMe()} />;
  const parts = hash.replace(/^#\/?/, '').split('/');
  const route = parts[0] || 'library';
  const projectId = route === 'project' ? parts[1] : null;
  const step = route === 'project' && STEPS.some((s) => s[0] === parts[2]) ? parts[2] : null;
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/library" aria-label="Gift Library"><i className="mark" /><div>Shadow Nexus<small>3D Gift Creator Studio</small></div></a>
        <nav className="nav">
          <a href="#/library/catalog" className={route === 'library' && (!parts[1] || parts[1] === 'catalog') ? 'on' : ''}>Catalog</a>
          <a href="#/library/all" className={route === 'library' && ['all', 'drafts', 'completed', 'archived', 'artwork', 'models', 'presets'].includes(parts[1]) ? 'on' : ''}>Projects</a>
          <a href="#/library/collections" className={route === 'library' && parts[1] === 'collections' ? 'on' : ''}>Collections</a>
          <a href="/classic.html#/artwork" title="Layers, brushes, masks — the holographic image workflow">2D artwork editor</a>
          <a href="/classic.html#/testlab">Test lab</a>
        </nav>
        <span className="grow" />
        {projectId && <ProjectTitle />}
        {projectId && <ProjectActions />}
        {!projectId && <span className="small dim">{user.displayName}</span>}
        <Btn className="sm ghost icon" icon="logout" aria-label="Sign out" onClick={async () => { await api.post('/auth/logout').catch(() => {}); auth.token = null; useStudio.setState({ user: null }); }} />
      </header>
      {projectId ? <Workspace key={projectId} id={projectId} initialStep={step} /> : <Library view={parts[1] || 'catalog'} sub={parts[2] ? decodeURIComponent(parts[2]) : ''} />}
      <Toasts /><AskHost />
    </div>
  );
}
function ProjectTitle() {
  const p = useStudio((s) => s.project);
  if (!p) return null;
  return <span className="row" style={{ minWidth: 0 }}><Icon name="sparkle" /><b style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>{p.name}</b></span>;
}

createRoot(document.getElementById('root')).render(<App />);
