import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

export function startGame(): void {
  const rootElement = document.getElementById('root');
  if (!rootElement) throw new Error('Missing root element');

  bridge.setGameLoadingProgress(60);
  createRoot(rootElement).render(<App />);
}
