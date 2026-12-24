export const THEMES = [
  { id: 'grafite', name: 'Graphite', colors: ['#0e1013', '#171a1f', '#2367b1'] },
  { id: 'nero', name: 'OLED Black', colors: ['#000000', '#0c0c0c', '#2b6cd4'] },
  { id: 'notte', name: 'Midnight', colors: ['#0b1120', '#141d30', '#2474b8'] },
  { id: 'foresta', name: 'Forest', colors: ['#0c1210', '#161e1a', '#1f8560'] },
  { id: 'sabbia', name: 'Sand', colors: ['#12100d', '#1e1b16', '#a26d22'] },
] as const;

export const currentTheme = () => localStorage.getItem('theme') || 'grafite';

export function applyTheme(id: string) {
  localStorage.setItem('theme', id);
  document.documentElement.dataset.theme = id;
}
