import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Ordre de chargement : les couleurs d'abord, puis la mise en forme du général au précis.
import './styles/theme-soam.css';
import './styles/tailwind.css';
import './index.css';
import './styles/layout.css';
import './styles/dashboard.css';
import './styles/formulaires.css';
import './styles/tiroir.css';
import './styles/ihm-commun.css';

import App from './App.tsx';
import { ThemeProvider } from './context/ThemeContext';
import { LangueProvider } from './context/LangueContext';
import { PanierProvider } from './context/PanierContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LangueProvider>
        <PanierProvider>
          <App />
        </PanierProvider>
      </LangueProvider>
    </ThemeProvider>
  </StrictMode>,
);