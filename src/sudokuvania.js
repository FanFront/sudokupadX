export const thirdAdventure = Object.freeze({
  id: 't1zzam1m8g',
  title: '恶魔城数独 3 — Sudokuvania 3',
  kind: 'main',
  group: 'sudokuvania-3',
  sourceName: 'SudokuPad',
  puzzleUrl: 'https://sudokupad.app/t1zzam1m8g?setting-largepuzzle=1'
});

// Only add the link to the library view, never to the offline asset manifest.
export function adventureLibrary(catalog) {
  const entries = catalog.slice();
  const second = entries.findIndex(entry => entry.id === 'lineage-of-logic');
  entries.splice(second + 1, 0, thirdAdventure);
  return entries;
}

export async function adventureDictionary() {
  const dictionaries = await Promise.all(['digits-of-despair', 'lineage-of-logic'].map(async id => {
    try {
      const response = await fetch('puzzles/i18n/' + id + '.json');
      if (response.ok) return await response.json();
    } catch { /* Keep the original text if offline resources are missing. */ }
    return {};
  }));
  const dictionary = Object.assign(Object.create(null), ...dictionaries, {
    'Sudokuvania 3': '恶魔城数独 3',
    'Sudokuvania III': '恶魔城数独 3',
    'Dynamic Fog': '动态迷雾',
    'Dynamic Rules': '动态规则',
    'Rules Learned': '已学会的规则',
    'Boss Battle': '首领战'
  });
  return dictionary;
}

export function translateAdventureText(text, dictionary) {
  if (typeof text !== 'string') return text;
  if (Object.hasOwn(dictionary, text)) return dictionary[text];
  return text.replace(/[^\r\n]+/g, line => {
    const key = line.trim();
    return key && Object.hasOwn(dictionary, key) ? line.replace(key, () => dictionary[key]) : line;
  });
}
