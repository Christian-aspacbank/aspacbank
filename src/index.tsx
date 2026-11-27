import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Production: sends anonymous Core Web Vitals to /api/vitals (see
// reportWebVitals.ts). Development: pass a callback to inspect them, e.g.
// reportWebVitals(console.log).
reportWebVitals();
