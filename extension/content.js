const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function isFullyVisible(element) {
  for (let node = element; node; node = node.parentElement || node.getRootNode().host) {
    const style = getComputedStyle(node);
    if (Number(style.opacity) < 0.9 || style.visibility === 'hidden' || style.filter !== 'none') return false;
  }
  return true;
}

// Content Script - Monitora form di login

let lastFocusedPasswordInput = null;
let lastFocusedUsernameInput = null;
let currentDomain = window.location.hostname;
let detectedFields = new Set();
let isOverlayDisabled = false; // New flag to control auto-popup behavior

// Rileva tutti i form di login (migliore compatibilità con SPA)
function detectLoginForms() {
  // Cerca campi password (anche se nascosti/tipo text temporaneamente)
  const passwordSelectors = [
    'input[type="password"]',
    'input[name*="password"]',
    'input[name*="pass"]',
    'input[autocomplete*="password"]',
    'input[id*="password"]',
    'input[id*="pass"]',
    'input[data-testid="password"]' // Twitter/X specific
  ];
  
  const usernameSelectors = [
    'input[type="text"]',
    'input[type="email"]',
    'input[name*="user"]',
    'input[name*="email"]',
    'input[name*="login"]',
    'input[name="text"]', // Twitter/X username step
    'input[autocomplete="username"]',
    'input[autocomplete="email"]',
    'input[id*="user"]',
    'input[id*="email"]',
    'input[id*="login"]'
  ];
  
  // Trova campi password
  const passwordInputs = document.querySelectorAll(passwordSelectors.join(','));
  
  passwordInputs.forEach(pwdInput => {
    // Skip if hidden, too small, or is a checkbox/radio
    if (pwdInput.offsetParent === null || pwdInput.getBoundingClientRect().height < 10) return;
    if (['checkbox', 'radio', 'submit', 'button', 'hidden'].includes(pwdInput.type)) return;

    const fieldId = pwdInput; // the node itself: no duplicate listeners
    
    // Evita duplicati
    if (detectedFields.has(fieldId)) return;
    detectedFields.add(fieldId);
    
    
    
    // Find the username field (search the whole document, not only the form)
    let usernameInput = null;
    
    // Prima prova nel form parent
    const form = pwdInput.closest('form');
    if (form) {
      usernameInput = form.querySelector(usernameSelectors.join(','));
    }
    
    // If not found, look before the password field in the DOM
    if (!usernameInput) {
      const allInputs = Array.from(document.querySelectorAll(usernameSelectors.join(',')));
      const pwdIndex = Array.from(document.querySelectorAll('input')).indexOf(pwdInput);
      usernameInput = allInputs.find(inp => {
        const inpIndex = Array.from(document.querySelectorAll('input')).indexOf(inp);
        return inpIndex < pwdIndex && inpIndex >= 0;
      });
    }

    // Google/SSO Specific: If no username input found, check for displayed email (e.g. "Hi, user@gmail.com")
    // This helps in multi-step logins where the username field is hidden or removed
    if (!usernameInput) {
        const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/;
        const bodyText = document.body.innerText;
        // Limit search to near the password field if possible, but for now global is safer for detection
        // We don't set 'usernameInput' because we can't fill it, but we can use the value to filter suggestions
        // For now, we just ensure we request passwords even if usernameInput is null
    }
    
    // Aggiungi listener
    pwdInput.addEventListener('focus', (e) => {
      lastFocusedPasswordInput = pwdInput;
      lastFocusedUsernameInput = usernameInput;
      
      // If we have a username input, use its value. If not, send empty string to get all accounts.
      const userVal = usernameInput ? usernameInput.value : '';
      
      requestPasswordForSite(userVal, false);
    });
    
    if (usernameInput) {
      usernameInput.addEventListener('input', (e) => {
        if (lastFocusedPasswordInput === pwdInput) {
          requestPasswordForSite(e.target.value, false);
        }
      });
      
      usernameInput.addEventListener('focus', () => {
        lastFocusedUsernameInput = usernameInput;
      });
    }
    
    // Aggiungi badge visivo
    addPasswordIndicator(pwdInput);
  });

  // 2. Cerca campi username isolati (es. Google/Twitter step 1)
  const usernameInputs = document.querySelectorAll(usernameSelectors.join(','));
  usernameInputs.forEach(userInput => {
    // Skip se nascosto o troppo piccolo
    if (userInput.offsetParent === null || userInput.getBoundingClientRect().height < 10) return;

    const fieldId = userInput;
    
    // Skip se già rilevato (come parte di una coppia user/pass)
    if (detectedFields.has(fieldId)) return;

    // Euristica: è probabilmente un campo di login?
    const isLikelyLogin = 
       userInput.autocomplete === 'username' || 
       userInput.autocomplete === 'email' ||
       userInput.type === 'email' ||
       /user|login|email/i.test(userInput.name || '') ||
       /user|login|email/i.test(userInput.id || '');

    if (isLikelyLogin) {
       detectedFields.add(fieldId);
       
       userInput.addEventListener('focus', () => {
           lastFocusedUsernameInput = userInput;
           // Ask for passwords to see whether we have saved accounts
           requestPasswordForSite(userInput.value, false);
       });

       addPasswordIndicator(userInput);
    }
  });
}

// Aggiungi indicatore visivo
function addPasswordIndicator(inputElement) {
  if (inputElement.dataset.SecurePass360Indicator) return;
  inputElement.dataset.SecurePass360Indicator = 'true';
  
  const indicator = document.createElement('div');
  indicator.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
    </svg>
  `;
  
  // Stile moderno e pulito
  indicator.style.cssText = `
    position: absolute;
    cursor: pointer;
    z-index: 2147483646;
    background: transparent;
    color: #94a3b8;
    padding: 4px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    opacity: 0.6;
  `;
  
  indicator.title = 'SecurePass360 - Auto-fill';
  
  indicator.addEventListener('mouseenter', () => {
    indicator.style.opacity = '1';
    indicator.style.color = '#3b82f6';
    indicator.style.background = 'rgba(59, 130, 246, 0.1)';
  });
  
  indicator.addEventListener('mouseleave', () => {
    indicator.style.opacity = '0.6';
    indicator.style.color = '#94a3b8';
    indicator.style.background = 'transparent';
  });

  indicator.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    requestPasswordForSite('', true);
  });
  
  // Use Floating Overlay approach (Bitwarden style)
  // This avoids breaking parent layout (flex/grid) and ensures correct positioning
  document.body.appendChild(indicator);

  const updatePosition = () => {
      const rect = inputElement.getBoundingClientRect();
      // Check if input is visible
      if (rect.width === 0 || rect.height === 0 || inputElement.offsetParent === null) {
          indicator.style.display = 'none';
          return;
      }
      
      indicator.style.display = 'flex';
      indicator.style.top = (rect.top + window.scrollY + (rect.height / 2) - 12) + 'px'; // Center vertically
      indicator.style.left = (rect.right + window.scrollX - 30) + 'px'; // 30px from right edge
  };

  // Initial position
  updatePosition();

  // Update on scroll/resize
  window.addEventListener('scroll', updatePosition, true);
  window.addEventListener('resize', updatePosition);
  
  // Update on input resize (e.g. error message appears)
  const resizeObserver = new ResizeObserver(updatePosition);
  resizeObserver.observe(inputElement);
  
  // Fix: Handle layout shifts (animations, dynamic content above)
  // ResizeObserver only detects size changes, not position changes.
  // We need to detect when the element moves.
  
  // 1. Listen for layout changes in the document
  const mutationObserver = new MutationObserver((mutations) => {
      updatePosition();
  });
  mutationObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  
  // 2. Listen for CSS transitions/animations ending (common cause of movement)
  document.addEventListener('transitionend', updatePosition);
  document.addEventListener('animationend', updatePosition);
  
  // 3. Periodic check (fallback for complex cases) - low frequency
  setInterval(updatePosition, 1000);
  
  // Adjust right position if input has padding
  const inputStyle = window.getComputedStyle(inputElement);
  const paddingRight = parseInt(inputStyle.paddingRight || '0');
  if (paddingRight < 30) {
      inputElement.style.paddingRight = '30px';
  }
  
}

let isFilling = false;

// Richiedi password all'app Electron
function requestPasswordForSite(username, isManualTrigger = false) {
  if (!isManualTrigger) return; // no automatic popups: opens only from the lock icon
  if (isFilling) return; // Prevent loop during auto-fill
  
  // If overlay is disabled and this is NOT a manual click on the lock, do nothing
  if (isOverlayDisabled && !isManualTrigger) {
    return;
  }

  // If manual trigger, re-enable overlay
  if (isManualTrigger) {
    isOverlayDisabled = false;
  }
  
  
  chrome.runtime.sendMessage({
    action: 'getPassword',
    domain: currentDomain,
    username: username
  }, (response) => {
    
    
    if (response && response.accounts && response.accounts.length > 0) {
      
      // With a single account and no manual trigger, fill automatically
      // On manual trigger, always show the picker
      if (response.accounts.length === 1 && !isManualTrigger && response.accounts[0].upgradeRequired) {
        showAccountPicker(response.accounts, lastFocusedPasswordInput);
      } else {
        // Mostra menu di selezione account
        // Pass the currently focused password input as context
        showAccountPicker(response.accounts, lastFocusedPasswordInput);
      }
    } else {
      if (isManualTrigger) showAccountPicker([], lastFocusedPasswordInput);
      if (isManualTrigger) {
          // Optional: Show a "No passwords found" tooltip or small toast
          // For now, we just log it, or maybe shake the icon?
      }
    }
  });
}

// The username field is the last visible text field before the password (never hidden ones)
function findUsernameFor(passwordInput) {
  if (!passwordInput) return null;
  const scope = passwordInput.closest('form') || document;
  const inputs = [...scope.querySelectorAll('input')];
  const usable = (i) => ['text', 'email', 'tel', 'url'].includes(i.type) && !i.disabled && !i.readOnly
    && i.offsetParent !== null && i.getBoundingClientRect().width > 20;
  const before = inputs.slice(0, inputs.indexOf(passwordInput)).filter(usable);
  const named = before.filter((i) => /user|mail|login|log\b|account|identifier/i.test(`${i.name} ${i.id} ${i.autocomplete}`));
  return named.pop() || before.pop() || null;
}

// Compila username e password
function fillCredentials(account, triggerInput = null) {
  isFilling = true;
  
  // Helper to trigger events robustly (React/Angular compatible)
  const setNativeValue = (element, value) => {
    if (!element) return;
    
    // Focus first (helps with some frameworks)
    element.focus();
    
    const lastValue = element.value;
    element.value = value;
    
    // Dispatch 'input' event
    const event = new Event('input', { bubbles: true });
    // React 15
    event.simulated = true;
    // React 16+
    const tracker = element._valueTracker;
    if (tracker) {
      tracker.setValue(lastValue);
    }
    
    element.dispatchEvent(event);
    
    // Dispatch 'change' event
    element.dispatchEvent(new Event('change', { bubbles: true }));
    
    // Dispatch 'blur' event (some validation triggers on blur)
    element.dispatchEvent(new Event('blur', { bubbles: true }));
  };

  let form = null;
  let targetPasswordInput = triggerInput || lastFocusedPasswordInput;

  // 1. Username: searched from the password field; an empty name never clears what is typed
  const targetUsernameInput = findUsernameFor(targetPasswordInput) || lastFocusedUsernameInput;
  if (targetPasswordInput) form = targetPasswordInput.closest('form');
  if (targetUsernameInput && account.username) {
    setNativeValue(targetUsernameInput, account.username);
    if (!form) form = targetUsernameInput.closest('form');
  }

  // 2. Fill Password
  const fillPassword = () => {
      if (targetPasswordInput) {
        if (account.password) {
          setNativeValue(targetPasswordInput, account.password);
          if (!form) form = targetPasswordInput.closest('form');
        } else {
          targetPasswordInput.focus();
        }
      } else {
          // Fallback: If we couldn't identify the password input (e.g. manual trigger from toolbar),
          // try to find any password input in the form or document
          let fallbackPwd = null;
          if (form) {
              fallbackPwd = form.querySelector('input[type="password"]');
          } else {
              fallbackPwd = document.querySelector('input[type="password"]');
          }
          
          if (fallbackPwd && account.password) {
              setNativeValue(fallbackPwd, account.password);
          }
      }
  };

  // Execute filling sequence
  // Some sites clear password when username changes, or load password field dynamically
  // We use a staggered approach to ensure fields are filled
  
  // Step 1: Fill Username immediately
  if (targetUsernameInput && account.username) {
      setNativeValue(targetUsernameInput, account.username);
  }

  // Step 2: Fill Password immediately
  fillPassword();
  
  // Step 3: Re-fill both after short delay (React/Angular state sync)
  setTimeout(() => {
      if (targetUsernameInput && account.username) setNativeValue(targetUsernameInput, account.username);
      fillPassword();
  }, 50);

  // Step 4: Final check/fill (for slow loading scripts)
  setTimeout(() => {
      if (targetUsernameInput && account.username && targetUsernameInput.value !== account.username) {
          setNativeValue(targetUsernameInput, account.username);
      }
      fillPassword();
  }, 300);
  
  // Reset flag after a short delay to allow events to settle
  setTimeout(() => {
    isFilling = false;
    
    // Auto-login if enabled in account or global setting (mocked for now)
    if (account.autoLogin || (account.settings && account.settings.autoLogin)) {
        attemptAutoLogin(form);
    }
  }, 500);
}

// Show the account picker
// Isolated panel (shadow DOM) using the theme chosen in the popup
function createPanel(id, title, css) {
  // Only one panel at a time, so they never overlap
  for (const other of ['SecurePass360-root', 'SecurePass360-save-prompt']) document.getElementById(other)?.remove();
  const host = document.createElement('div');
  host.id = id;
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>
    * { box-sizing:border-box; margin:0; padding:0; border-radius:2px; }
    .panel { width:340px; background:var(--bg); color:var(--text); border:1px solid var(--line); box-shadow:0 8px 24px rgba(0,0,0,.45); font:13px/1.45 'Segoe UI',system-ui,sans-serif; text-align:left; }
    .head { display:flex; align-items:center; gap:10px; padding:11px 14px; border-bottom:1px solid var(--line); font-weight:600; }
    .head span { flex:1; }
    button, input { font:inherit; color:var(--text); }
    .x { background:none; border:0; color:var(--dim); font-size:18px; cursor:pointer; }
    ${css}
  </style><div class="panel"><div class="head"><svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true"><rect x="40" y="40" width="944" height="944" rx="60" fill="#111317"/><path d="M190 190 L720 190 L720 330 L330 330 L330 450 L590 450 L590 590 L190 590 Z" fill="#F3F4F6"/><path d="M834 834 L304 834 L304 694 L694 694 L694 574 L434 574 L434 434 L834 434 Z" fill="#2F7BD0"/></svg><span></span><button class="x" aria-label="Close">&#215;</button></div></div>`;
  const panel = shadow.querySelector('.panel');
  panel.style.cssText = spVars('grafite');
  chrome.storage.local.get('theme').then(({ theme }) => { panel.style.cssText = spVars(theme); });
  shadow.querySelector('.head span').textContent = title;
  shadow.querySelector('.x').onclick = () => host.remove();
  document.body.appendChild(host);
  return { host, panel };
}

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function showAccountPicker(accounts, triggerInput = null) {
  const { host, panel } = createPanel('SecurePass360-root', 'SecurePass360', `
    input { width:100%; padding:9px 14px; background:var(--panel); border:0; border-bottom:1px solid var(--line); outline:none; }
    .list { max-height:320px; overflow-y:auto; }
    .item { display:flex; width:100%; align-items:center; gap:11px; padding:9px 14px; background:none; border:0; border-bottom:1px solid var(--line); cursor:pointer; text-align:left; }
    .item:hover, .item:focus-visible { background:var(--panel); outline:none; box-shadow:inset 2px 0 var(--accent); }
    .mono { width:30px; height:30px; flex:none; display:flex; align-items:center; justify-content:center; background:var(--accent); color:#fff; font-weight:600; text-transform:uppercase; }
    .who { min-width:0; flex:1; }
    .who div { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .sub { color:var(--dim); font-size:11px; }
    .empty { padding:14px; color:var(--dim); }
  `);
  const saveNow = element('button', 'item', '+ Save this login');
  saveNow.onclick = (event) => {
    if (!event.isTrusted || !isFullyVisible(saveNow)) return;
    if (!readLogin().password) { saveNow.textContent = 'Type the password first, then click here'; return; }
    host.remove();
    stageLogin(true);
  };
  panel.appendChild(saveNow);
  const unique = [...new Map(accounts.map((a) => [`${a.username}|${a.url}`, a])).values()];
  const junk = (a) => (!a.username || /^https?:|^[0-9a-f]{24,}$/i.test(a.username) ? 1 : 0);
  unique.sort((a, b) => junk(a) - junk(b));
  const search = element('input', '');
  search.placeholder = 'Search accounts';
  const list = element('div', 'list');
  if (unique.length > 4) panel.appendChild(search);
  panel.appendChild(list);

  const choose = (acc, button, event) => {
    // Solo un clic vero su un riquadro davvero visibile (anti clickjacking)
    if (!event.isTrusted || !isFullyVisible(button)) return;
    if (acc.upgradeRequired) return alert('Locked password: SecurePass360 Pro is required.');
    if (!acc.requiresFetch) { fillCredentials(acc, triggerInput); return host.remove(); }
    chrome.runtime.sendMessage({ action: 'getAccountPassword', domain: currentDomain, username: acc.username }, (response) => {
      if (response?.account) { fillCredentials(response.account, triggerInput); host.remove(); }
      else button.querySelector('.sub').textContent = 'Failed: make sure the app is unlocked.';
    });
  };

  const render = () => {
    const q = search.value.trim().toLowerCase();
    list.textContent = '';
    for (const acc of unique) {
      const name = acc.username || '(no name)';
      if (q && !`${name} ${acc.url}`.toLowerCase().includes(q)) continue;
      const button = element('button', 'item');
      const who = element('div', 'who');
      who.append(element('div', '', name), element('div', 'sub', String(acc.url || '').replace(/^\w+:\/\//, '').split('/')[0]));
      button.append(element('span', 'mono', name[0]), who);
      button.onclick = (event) => choose(acc, button, event);
      list.appendChild(button);
    }
    if (!list.children.length) list.appendChild(element('div', 'empty', 'No accounts.'));
  };
  search.oninput = render;
  render();
}

function showSavePrompt({ domain, username, update }) {
  const { host, panel } = createPanel('SecurePass360-save-prompt', update ? 'Update password?' : 'Save password?', `
    dl { padding:12px 14px; } dt { color:var(--dim); font-size:11px; } dd { margin-bottom:8px; word-break:break-all; }
    .actions { display:flex; gap:8px; padding:0 14px 14px; }
    .actions button { flex:1; padding:8px; border:1px solid var(--line); background:var(--panel); cursor:pointer; }
    .actions .save { background:var(--accent); border-color:var(--accent); color:#fff; }
    .error { padding:0 14px 12px; color:#f0a04b; }
  `);
  const info = element('dl', '');
  info.append(element('dt', '', 'Website'), element('dd', '', domain), element('dt', '', 'Username'), element('dd', '', username || '(none)'));
  const actions = element('div', 'actions');
  const later = element('button', '', 'Not now');
  const save = element('button', 'save', update ? 'Update' : 'Save');
  const error = element('div', 'error', '');
  const dismiss = () => { chrome.runtime.sendMessage({ action: 'dismissPending' }); host.remove(); };
  later.onclick = dismiss;
  panel.querySelector('.x').onclick = dismiss;
  save.onclick = (event) => {
    if (!event.isTrusted || !isFullyVisible(save)) return;
    save.textContent = 'Saving...';
    chrome.runtime.sendMessage({ action: 'savePending' }, (result) => {
      if (result?.success) {
        save.textContent = 'Saved';
        error.textContent = '';
        setTimeout(() => host.remove(), 1500);
      } else {
        save.textContent = 'Retry';
        error.textContent = 'Not saved. Open SecurePass360, unlock it, then retry.';
      }
    });
  };
  actions.append(later, save);
  panel.append(info, actions, error);
}

// Read what is currently typed in the page
function readLogin() {
  const visible = (input) => input.offsetParent !== null && input.value;
  const inputs = [...document.querySelectorAll('input')];
  // Registrazione o cambio password: vale l'ultimo campo compilato
  const passwordInput = inputs.filter((i) => i.type === 'password' && visible(i)).pop();
  const scope = passwordInput ? inputs.slice(0, inputs.indexOf(passwordInput)) : inputs;
  const looksLikeUser = (i) => ['text', 'email', 'tel'].includes(i.type) && visible(i)
    && (passwordInput || /user|mail|login|identifier/i.test(`${i.name} ${i.id} ${i.autocomplete} ${i.type}`));
  const userInput = scope.filter(looksLikeUser).pop();
  return { username: userInput ? userInput.value.trim() : '', password: passwordInput ? passwordInput.value : '' };
}

function stageLogin(manual = false) {
  const login = readLogin();
  if (!login.username && !login.password) return;
  chrome.runtime.sendMessage({ action: 'stageLogin', ...login, manual }, (response) => {
    if (response?.prompt) showSavePrompt(response.prompt);
  });
}

// Molti siti accedono senza inviare un form: si guardano anche Invio e i clic sui pulsanti
document.addEventListener('submit', (e) => { if (e.isTrusted) stageLogin(); }, true);
document.addEventListener('keydown', (e) => { if (e.isTrusted && e.key === 'Enter' && e.target.tagName === 'INPUT') stageLogin(); }, true);
document.addEventListener('click', (e) => {
  if (e.isTrusted && e.target.closest?.('button, input[type="submit"], [role="button"]')) stageLogin();
}, true);

// After navigation the panel returns until you save or dismiss
chrome.runtime.sendMessage({ action: 'getPending' }, (response) => {
  if (response?.prompt) showSavePrompt(response.prompt);
});

// Run detection every second (dynamic content)
setInterval(() => {
    detectLoginForms();
    detectMFAForms();
}, 1000);

function detectMFAForms() {
  const mfaSelectors = [
    'input[name*="otp"]',
    'input[name*="code"]',
    'input[name*="token"]',
    'input[id*="otp"]',
    'input[id*="code"]',
    'input[autocomplete="one-time-code"]',
    'input[placeholder*="code"]',
    'input[placeholder*="OTP"]'
  ];

  const mfaInputs = document.querySelectorAll(mfaSelectors.join(','));
  mfaInputs.forEach(input => {
    // Skip if hidden or too small or already detected
    if (input.offsetParent === null || input.getBoundingClientRect().height < 10) return;
    const fieldId = input;
    if (detectedFields.has(fieldId)) return;
    
    detectedFields.add(fieldId);
    
    // Add visual indicator
    addMFAIndicator(input);
  });
}

function addMFAIndicator(inputField) {
  // Use Floating Overlay approach for MFA too
  if (inputField.dataset.SecurePass360Mfa) return;
  inputField.dataset.SecurePass360Mfa = 'true';

  const icon = document.createElement('div');
  icon.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
    </svg>
  `;
  icon.style.cssText = `
    position: absolute;
    cursor: pointer;
    z-index: 10000;
    display: flex;
    align-items: center;
    justify-content: center;
  `;
  icon.title = 'SecurePass360 MFA Protected';
  
  document.body.appendChild(icon);

  const updatePosition = () => {
      const rect = inputField.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || inputField.offsetParent === null) {
          icon.style.display = 'none';
          return;
      }
      
      icon.style.display = 'flex';
      icon.style.top = (rect.top + window.scrollY + (rect.height / 2) - 8) + 'px';
      icon.style.left = (rect.right + window.scrollX - 25) + 'px';
  };

  updatePosition();
  window.addEventListener('scroll', updatePosition, true);
  window.addEventListener('resize', updatePosition);
  new ResizeObserver(updatePosition).observe(inputField);
}

function attemptAutoLogin(form) {
    if (!form) return;
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
    if (submitBtn) {
        setTimeout(() => submitBtn.click(), 500);
    }
}
