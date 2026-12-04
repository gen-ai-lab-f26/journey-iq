import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Boxes, ChartNoAxesCombined, ChevronRight, LayoutDashboard, Mail, PanelLeft, Route as JourneyIcon, Settings as SettingsIcon, Users, Workflow } from 'lucide-react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { type ApiResponse } from '../../shared/api.ts';
import type { WorkspaceSection, WorkspaceView } from '../../shared/workspace.ts';
import { Overview } from './dashboard.tsx';
import { Badge, ErrorNotice, Heading, Loading } from './ui.tsx';
import './styles.css';

const Analytics = lazy(() => import('./analytics.tsx').then(module => ({default:module.Analytics})));
const Customers = lazy(() => import('./customers.tsx').then(module => ({ default: module.Customers })));
const CustomerProfile = lazy(() => import('./customers.tsx').then(module => ({ default: module.CustomerProfile })));
const Segments = lazy(() => import('./segments.tsx').then(module => ({ default: module.Segments })));
const SegmentProfile = lazy(() => import('./segments.tsx').then(module => ({ default: module.SegmentProfile })));
const JourneyBuilder = lazy(() => import('./pages.tsx').then(module => ({ default: module.JourneyBuilder })));
const Campaigns = lazy(() => import('./pages.tsx').then(module => ({ default: module.Campaigns })));
const Catalog = lazy(() => import('./catalog.tsx').then(module => ({ default: module.Catalog })));
const OfferingProfile = lazy(() => import('./catalog.tsx').then(module => ({ default: module.OfferingProfile })));
const Settings = lazy(() => import('./pages.tsx').then(module => ({ default: module.Settings })));

const sections: Record<string, WorkspaceSection> = {
  '/': 'overview', '/analytics': 'analytics', '/segments': 'segments', '/journeys': 'journeys',
  '/campaigns': 'campaigns', '/offerings': 'offerings', '/settings': 'settings',
};

const pages = [
  { path: '/', title: 'Overview', icon: LayoutDashboard },
  { path: '/customers', title: 'Customers', icon: Users },
  { path: '/segments', title: 'Segments', icon: Workflow },
  { path: '/journeys', title: 'AI Journey Builder', icon: JourneyIcon },
  { path: '/campaigns', title: 'Campaigns', icon: Mail },
  { path: '/offerings', title: 'Products & Services', icon: Boxes },
  { path: '/analytics', title: 'Analytics', icon: ChartNoAxesCombined },
  { path: '/settings', title: 'Settings', icon: SettingsIcon },
];

function App() {
  const [collapsed, setCollapsed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ section: WorkspaceSection; data: WorkspaceView } | null>(null);
  const [failedSection, setFailedSection] = useState<WorkspaceSection | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const { pathname } = useLocation();
  const isCustomerList = pathname === '/customers';
  const isCatalog = pathname === '/offerings' || pathname.startsWith('/offerings/');
  const isSegment = pathname === '/segments' || pathname.startsWith('/segments/');
  const isProfile = pathname.startsWith('/customers/');
  const section = isProfile ? 'offerings' : (isCatalog || isSegment) ? 'settings' : sections[pathname] ?? 'settings';
  const data = loaded?.section === section ? loaded.data : null;
  const context = pages.find(page => page.path === pathname)?.title ?? (isProfile ? 'Customer profile' : isCatalog ? 'Offering profile' : isSegment ? 'Segment details' : 'Page unavailable');

  const refresh = () => setAttempt(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    async function load() {
      try {
        const response = await fetch('/api/workspace/' + section, { signal });
        const result: ApiResponse<WorkspaceView> = await response.json();
        if (!response.ok || !result.ok) throw new Error('Workspace unavailable');
        if (!controller.signal.aborted) {
          setLoaded({ section, data: result.data });
          if (section === 'overview') setConnected(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setFailedSection(section);
          if (section === 'overview') setConnected(false);
        }
      }
    }
    setFailedSection(null);
    void load();
    return () => controller.abort();
  }, [attempt, section]);

  return <div className="shell">
    <aside className={collapsed ? 'sidebar sidebar-collapsed' : 'sidebar'}>
      <div className="brand-row">
        <Link to="/" className="brand" aria-label="JourneyIQ overview">{collapsed ? 'J' : 'Journey'}<span>IQ</span></Link>
        <button className="button icon-button" type="button" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-controls="primary-nav" aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}><PanelLeft size={17} aria-hidden="true" /></button>
      </div>
      <nav id="primary-nav" aria-label="Primary navigation">
        {pages.map(({ path, title, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} title={collapsed ? title : undefined}>
          <Icon size={18} aria-hidden="true" /><span className={collapsed ? 'sr-only' : undefined}>{title}</span>
        </NavLink>)}
      </nav>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="context"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>{context}</strong></div>
        <div className="workspace-label"><span>{loaded?.data.workspace?.name ?? 'Local workspace'}</span>{loaded?.data.workspace?.fictional === 1 && loaded.data.workspace.teamMode !== 1 && <Badge tone="orange">Fictional sample data</Badge>}{document.documentElement.dataset.sharedDemo === 'true' && window.location.protocol === 'https:' &&
          <form method="post" action="/team-access/end"><button className="button" type="submit">End shared access</button></form>}</div>
      </header>
      <main className="content" id="main-content">
        {isSegment ? <Suspense fallback={<Loading />}><Routes>
          <Route path="/segments" element={<Segments />} />
          <Route path="/segments/:segmentId" element={<SegmentProfile key={pathname} />} />
          <Route path="*" element={<Heading title="Page unavailable" detail="Choose an existing segment." />} />
        </Routes></Suspense> : isCatalog ? <Suspense fallback={<Loading />}><Routes>
          <Route path="/offerings" element={<Catalog />} />
          <Route path="/offerings/:offeringId" element={<OfferingProfile key={pathname} />} />
          <Route path="*" element={<Heading title="Page unavailable" detail="Choose an offering from the catalog." />} />
        </Routes></Suspense> : isCustomerList ? <Suspense fallback={<Loading />}><Customers refresh={refresh} /></Suspense> : failedSection === section ? <><Heading title={context} detail="Check the local connection and try again." /><ErrorNotice retry={() => { setFailedSection(null); setConnected(null); setAttempt(value => value + 1); }} /></> :
          !data ? <Loading /> : <Suspense fallback={<Loading />}><Routes>
            <Route path="/" element={<Overview data={data} connected={connected} />} />
            <Route path="/customers/:customerId" element={<CustomerProfile key={pathname} workspace={data} refresh={refresh} />} />
            <Route path="/journeys" element={<JourneyBuilder data={data} />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/analytics" element={<Analytics data={data} />} />
            <Route path="/settings" element={<Settings refresh={refresh} />} />
            <Route path="*" element={<Heading title="Page unavailable" detail="Choose a workspace page from the navigation." actions={<Link to="/" className="button">Back to Overview</Link>} />} />
          </Routes></Suspense>}
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
