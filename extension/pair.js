const pairStatus = document.getElementById('pair-status');
chrome.storage.local.get('pairingCode').then(({ pairingCode }) => {
  document.getElementById('pair-box').open = !pairingCode;
  pairStatus.textContent = pairingCode ? 'Paired.' : 'Not paired: copy the code from Settings in the app.';
});
document.getElementById('pair-btn').addEventListener('click', async () => {
  const input = document.getElementById('pair-code');
  const code = input.value.trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(code)) { pairStatus.textContent = 'Invalid code.'; return; }
  await chrome.storage.local.set({ pairingCode: code });
  input.value = '';
  pairStatus.textContent = 'Paired.';
});

const themeSelect = document.getElementById('theme-select');
const paint = (id) => { document.documentElement.style.cssText = spVars(id); themeSelect.value = id; };
chrome.storage.local.get('theme').then(({ theme }) => paint(theme || 'grafite'));
themeSelect.addEventListener('change', () => { chrome.storage.local.set({ theme: themeSelect.value }); paint(themeSelect.value); });
