// Einstieg der React-Oberfläche. CSS-Imports bündelt esbuild nach dist/renderer/renderer.css.
import './styles/tokens.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyScrollbarVariables } from './editor/scrollbars';

// Masse und Farben der Scrollbalken (Ticket 34) vor dem ersten Zeichnen, in jedem Fenster.
applyScrollbarVariables(document.documentElement);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
