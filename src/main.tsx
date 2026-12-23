import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';

// The canvas engines draw with these faces, so ask for them up front.
void document.fonts.load('20px "Dela Gothic One"', '無');
void document.fonts.load('500 12px "JetBrains Mono Variable"');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
