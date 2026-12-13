// The screenshot scenes behind ?shot=start|cast|hooked|catch&seed=N. Each one is
// the real game played forward from a fresh world by world.stageShot, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame. This module only translates the scene name world.stageShot
// returns ('title' or 'play') into the screen main.js draws, and reports the
// best coin total to show.
import { SCREEN_PLAY, SCREEN_TITLE } from './config.js';

/**
 * Stage the named scene on `world` and return the screen to draw over it and
 * the best score to show. Unknown names stage the title scene.
 */
export function stageShot(name, world) {
  const scene = world.stageShot(name);
  return {
    screen: scene === 'title' ? SCREEN_TITLE : SCREEN_PLAY,
    best: world.state.bestCoins,
  };
}
