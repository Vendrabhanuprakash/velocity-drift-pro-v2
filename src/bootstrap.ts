import type {} from '@playgama/bridge/global';
import { version } from '../package.json';
import { emitTelemetry, getElapsedSinceLaunchMs, markLaunchStart } from './game/telemetry';

async function loadMainModule(): Promise<typeof import('./main')> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await import('./main');
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function boot(): Promise<void> {
  markLaunchStart();
  try {
    bridge.gameVersion = version;
    await bridge.initialize();
    emitTelemetry('game_launch');
    emitTelemetry('sdk_initialized', { init_ms: getElapsedSinceLaunchMs() });

    const platformLanguage = bridge.platform.language;
    document.documentElement.lang = platformLanguage.toLowerCase().startsWith('en')
      ? platformLanguage
      : 'en';

    bridge.setGameLoadingProgress(5);
  } catch (error: unknown) {
    console.error('Velocity Drift Pro could not initialize Playgama Bridge.', error);
    const root = document.getElementById('root');
    if (root) {
      root.textContent = 'Unable to start the game. Please reload and try again.';
    }
    return;
  }

  try {
    bridge.setGameLoadingProgress(25);
    const { startGame } = await loadMainModule();
    startGame();
  } catch (error: unknown) {
    console.error('Velocity Drift Pro failed to load the game module.', error);
    const root = document.getElementById('root');
    if (root) {
      root.textContent = 'Unable to load the game. Please reload and try again.';
    }
  }
}

void boot();
