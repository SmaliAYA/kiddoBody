import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles/main.css';
import { Game } from './app/core/Game.js';

const game = new Game({
  canvas: document.getElementById('scene'),
  uiRoot: document.getElementById('ui'),
  fadeEl: document.getElementById('fade'),
});

game.init();

if (import.meta.env.DEV) window.kiddobody = game; // handy in the browser console while developing
if (import.meta.hot) import.meta.hot.dispose(() => game.dispose());
