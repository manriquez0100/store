import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './storefront.css';
import './editorial.css';
import './artaud.css';
import './story.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
);
