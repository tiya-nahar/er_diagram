import { lazy, Suspense, useEffect } from 'react';
import { Landing } from './pages/Landing';
import { PAGES, useRoute } from './route';

// Loaded when first opened, so the landing page stays quick.
const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((module) => ({ default: module.Dashboard }))
);
const Login = lazy(() =>
  import('./pages/Login').then((module) => ({ default: module.Login }))
);
const DesignWorkspace = lazy(() =>
  import('./components/design/DesignWorkspace').then((module) => ({
    default: module.DesignWorkspace,
  }))
);

export default function App() {
  const route = useRoute();
  useEffect(() => {
    document.title = PAGES[route];
  }, [route]);

  return (
    <Suspense fallback={null}>
      {route === '/' ? (
        <Landing />
      ) : route === '/design' ? (
        <DesignWorkspace />
      ) : route === '/login' ? (
        <Login />
      ) : (
        <Dashboard route={route} />
      )}
    </Suspense>
  );
}
