// Home page «Ви переглядали»: the object list is loaded only for a visitor who has opened objects before.
import { load } from './core.js';
import { mountRecent, readRecent } from './recent.js';

const node = document.getElementById('b-recent');
if (node && readRecent().length) {
  load('objects').then((objects) => mountRecent(node, objects, { title: 'Ви переглядали' })).catch(() => { node.hidden = true; });
}
