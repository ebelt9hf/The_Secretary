// Import this for components that read the shared state. As in the app, js/app-state.js then
// runs before any other script.
import { loadScriptsIntoGlobal } from './load-globals.js';

loadScriptsIntoGlobal(['js/app-state.js']);
