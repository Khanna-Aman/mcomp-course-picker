import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The base styles (which pull in the tokens) load before the app, so each page's
// stylesheet comes after them and wins a tie of equal specificity.
import './styles/base.css';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Root element is missing from index.html');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
