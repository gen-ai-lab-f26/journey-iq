import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, Boxes, ChartNoAxesCombined, LayoutDashboard, Mail, PanelLeft, Route as JourneyIcon, Settings, Users, Workflow } from 'lucide-react';
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { isHealthyResponse } from '../../shared/api.ts';
import './styles.css';

const pages = [
  { path: '/', title: 'Overview', icon: LayoutDashboard },
  { path: '/customers', title: 'Customers', icon: Users },
  { path: '/segments', title: 'Segments', icon: Workflow },
  { path: '/journeys', title: 'AI Journey Builder', icon: JourneyIcon },
  { path: '/campaigns', title: 'Campaigns', icon: Mail },
  { path: '/offerings', title: 'Products & Services', icon: Boxes },
  { path: '/analytics', title: 'Analytics', icon: ChartNoAxesCombined },
  { path: '/settings', title: 'Settings', icon: Settings },
];

function Connection() {
  const [status, setStatus] = useState('Checking API and database…');
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch('/api/health', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        });
        const connected = response.ok && isHealthyResponse(await response.json());
        if (!controller.signal.aborted) {
          setStatus(connected ? 'API and database connected' : 'Connection check failed');
        }
      } catch {
        if (!controller.signal.aborted) setStatus('Connection check failed');
      }
    }
    void check();
    return () => controller.abort();
  }, []);
  return <section className="card max-w-md">
    <h2 className="flex items-center gap-2 font-semibold"><Activity size={18} aria-hidden="true" /> Local connection</h2>
    <p className="mt-2 text-muted" role="status">{status}</p>
  </section>;
}

function Page({ title, overview = false }: { title: string; overview?: boolean }) {
  return <>
    <h1>{title}</h1>
    <p className="mb-8 mt-2 text-muted">Under development</p>
    {overview && <Connection />}
  </>;
}

function App() {
  const [collapsed, setCollapsed] = useState(false);
  return <div className="shell">
    <aside className={collapsed ? 'sidebar sidebar-collapsed' : 'sidebar'}>
      <div className="flex items-center justify-between gap-2">
        <Link to="/" className="text-xl font-bold tracking-tight" aria-label="JourneyIQ overview">
          {collapsed ? 'J' : 'Journey'}<span className="text-orange-deep">IQ</span>
        </Link>
        <button className="button" type="button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-controls="primary-nav" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <PanelLeft size={18} aria-hidden="true" />
        </button>
      </div>
      <nav id="primary-nav" className="mt-6 grid gap-1" aria-label="Primary navigation">
        {pages.map(({ path, title, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} title={collapsed ? title : undefined}>
          <Icon size={18} aria-hidden="true" /><span className={collapsed ? 'sr-only' : undefined}>{title}</span>
        </NavLink>)}
      </nav>
    </aside>
    <main className="min-w-0 p-6 md:p-10">
      <Routes>
        {pages.map(({ path, title }) => <Route key={path} path={path} element={<Page title={title} overview={path === '/'} />} />)}
        <Route path="/customers/:customerId" element={<Page title="Customer Profile" />} />
        <Route path="*" element={<><h1>Page unavailable</h1><Link to="/" className="button mt-4">Back to overview</Link></>} />
      </Routes>
    </main>
  </div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
);
