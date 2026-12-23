import type {} from '@playgama/bridge/global';
import { version } from '../package.json';

async function boot(): Promise<void> {
  bridge.gameVersion = version;
  await bridge.initialize();

  const platformLanguage = bridge.platform.language;
  document.documentElement.lang = platformLanguage.toLowerCase().startsWith('en')
    ? platformLanguage
    : 'en';

  bridge.setGameLoadingProgress(5);
  const { startGame } = await import('./main');
  startGame();
}

void boot().catch((error: unknown) => {
  console.error('Velocity Drift Pro could not initialize Playgama Bridge.', error);
  const root = document.getElementById('root');
  if (root) {
    root.textContent = 'Unable to start the game. Please reload and try again.';
  }
});
