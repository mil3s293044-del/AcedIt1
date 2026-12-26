import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { todayIso } from './core/days.js';
import { browserDisk, createStore, useStore } from './store/store.js';
import { sample } from './store/sample.js';
import { Home } from './screens/Home.jsx';
import './tokens.css';
import './app.css';

const store = createStore(browserDisk), PREVIEW = import.meta.env.VITE_PREVIEW === '1';
// the shared preview opens on a made-up student. "Start over" under the picture shows what a new student sees
const firstLook = PREVIEW && (() => { try { return localStorage.getItem('acedit.v2') === null; } catch { return true; } })();
if (firstLook || (import.meta.env.DEV && new URLSearchParams(location.search).has('sample'))) store.set(sample(todayIso()));
/* the day is re-read when the page is looked at again, so a tab left open overnight is not still on yesterday */
function App() {
  const { state, problem, undo } = useStore(store), [today, setToday] = useState(todayIso);
  useEffect(() => { const f = () => setToday(todayIso()), id = setInterval(f, 60000); document.addEventListener('visibilitychange', f); return () => { clearInterval(id); document.removeEventListener('visibilitychange', f); }; }, []);
  return <Home s={state} problem={problem} undo={undo} store={store} today={today} />;
}
const Router = PREVIEW ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('root')).render(<StrictMode><Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></Router></StrictMode>);
