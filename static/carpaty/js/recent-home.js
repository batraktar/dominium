// «Ви переглядали» on pages that do not load the objects themselves (home, «Обране»):
// the object list is fetched only for a visitor who has opened objects before.
import { load } from './core.js';
import { mountRecent, readRecent } from './recent.js';

const node = document.getElementById('b-recent') || document.getElementById('likes-recent');
if (node && readRecent().length) {
  load('objects').then((objects) => mountRecent(node, objects, { title: 'Ви переглядали' })).catch(() => { node.hidden = true; });
}
