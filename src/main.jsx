import React from 'react' // <--- CRITICAL FIX: ADD THIS IMPORT
import { createRoot } from 'react-dom/client'
import './index.css'
import TriCareUnifiedApp from './App.jsx'

const container = document.getElementById('root');
const root = createRoot(container);

root.render(
  <React.StrictMode>
    <TriCareUnifiedApp /> 
  </React.StrictMode>,
);