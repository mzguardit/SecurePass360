const SP_THEMES = {
  grafite: ['#111317', '#171a1f', '#2a2e36', '#f3f4f6', '#98a0ab', '#2367b1'],
  nero: ['#000000', '#0c0c0c', '#242424', '#fafafa', '#a3a3a3', '#2b6cd4'],
  notte: ['#0b1120', '#141d30', '#2e3b58', '#f5f8fc', '#8496b8', '#2474b8'],
  foresta: ['#0c1210', '#161e1a', '#2a3830', '#f5f8f6', '#8da093', '#1f8560'],
  sabbia: ['#12100d', '#1e1b16', '#40392f', '#faf8f5', '#ab9f8e', '#a26d22'],
};
const spVars = (id) => ['bg', 'panel', 'line', 'text', 'dim', 'accent'].map((n, i) => `--${n}:${(SP_THEMES[id] || SP_THEMES.grafite)[i]}`).join(';');
