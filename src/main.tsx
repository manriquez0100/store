import { migrateBookLink } from './services/bookRoutes';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './storefront.css';
import './editorial.css';
import './artaud.css';
import './story.css';
import './readability.css';
import './storefrontTrust.css';
import './footer.css';

migrateBookLink();
createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
);
