// What happened in each house. Layout only: which furniture stands in it and how much
// nastier it is than its neighbours. What it looks like is in src/render/stories.js.
import { CONFIG } from '../config.js';

// rooms: what may stand in the front room, the kitchen and the bedroom, and how many of each.
// mid: what stands in the middle of the front room. rows: chairs in rows.
// must: always there. table: its table is already laid, so the table scare leaves it alone.
export const STORIES = {
  party:   { ring: 'near', name: 'the birthday', dread: 0.3, table: 1, want: [4, 2, 2], rooms: [['partychair', 'partychair', 'sofa'], ['stove', 'shelf'], ['bed', 'toybox', 'wardrobe']] },
  gnomes:  { ring: 'near', name: 'the gnomes', dread: 0.6, want: [3, 2, 3], rooms: [['sofa', 'shelf', 'gnomes'], ['stove', 'gnomes'], ['bed', 'gnomes', 'wardrobe']] },
  sheets:  { ring: 'near', name: 'the open home', dread: 0.7, must: 'sheetperson', want: [3, 2, 3], rooms: [['sheetsofa', 'sheetlamp', 'sheetsofa'], ['sheetbox', 'stove'], ['sheetperson', 'sheetbox', 'sheetsofa']] },
  picture: { ring: 'near', name: 'the one picture', dread: 0.2, must: 'easel', want: [3, 2, 3], rooms: [['sofa', 'shelf', 'easel'], ['stove', 'table'], ['bed', 'easel', 'wardrobe']] },
  clocks:  { ring: 'mid', name: 'the stopped clocks', dread: 0.3, want: [4, 2, 3], rooms: [['clock', 'clock', 'sofa'], ['stove', 'clock'], ['bed', 'clock']] },
  chairs:  { ring: 'mid', name: 'the chairs', dread: 0.8, rows: 1, want: [0, 2, 3], rooms: [['chair'], ['stove', 'shelf'], ['bed', 'wardrobe']] },
  supper:  { ring: 'mid', name: 'the extra place', dread: 0.6, table: 1, want: [4, 2, 3], rooms: [['supperchair'], ['stove', 'shelf'], ['bed', 'wardrobe', 'chair']] },
  heads:   { ring: 'mid', name: 'the trophies', dread: 0.4, want: [3, 2, 3], rooms: [['sofa', 'gunrack', 'shelf'], ['stove', 'table'], ['bed', 'wardrobe']] },
  tailor:  { ring: 'mid', name: 'the dummies', dread: 0.9, want: [4, 2, 4], rooms: [['dummy', 'dummy', 'shelf'], ['stove', 'dummy'], ['dummy', 'dummy', 'wardrobe']] },
  tally:   { ring: 'deep', name: 'the one who counted', dread: 0.9, must: 'mattress', want: [3, 2, 2], rooms: [['tins', 'shelf', 'chair'], ['tins', 'stove'], ['mattress', 'tins']] },
  tree:    { ring: 'deep', name: 'the tree', dread: 0.5, mid: 'trunk', want: [2, 2, 3], rooms: [['sofa', 'shelf'], ['stove', 'table'], ['bed', 'wardrobe', 'chair']] },
  burnt:   { ring: 'deep', name: 'the fire', dread: 0.6, want: [3, 2, 3], rooms: [['burnt', 'burntsofa'], ['stove', 'burnt'], ['burntbed', 'burnt']] },
  toaster: { ring: 'deep', name: 'the toaster', dread: 1.0, mid: 'shrine', want: [3, 2, 3], rooms: [['kneeler', 'kneeler', 'shelf'], ['stove', 'shelf'], ['bed', 'wardrobe']] }
};
export function dealStories(r) {
  const out = {};
  for (const ring in CONFIG.town.rings) out[ring] = r.shuffle(Object.keys(STORIES).filter(k => STORIES[k].ring === ring)).slice(0, CONFIG.town.rings[ring].houses);
  return out;
}
