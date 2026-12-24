// Popup script
const ELECTRON_PORT = 24678;

document.addEventListener('DOMContentLoaded', () => {
  const pwdCount = document.getElementById('pwd-count');
  const openAppBtn = document.getElementById('open-app');
  const statusBadge = document.querySelector('.status-badge');
  
  // Initial check
  checkConnection();
  
  // Tabs Logic
  const tabs = document.querySelectorAll('.tab-btn');
  const contents = document.querySelectorAll('.tab-content');

  if (tabs) {
      tabs.forEach(tab => {
        tab.addEventListener('click', () => {
          tabs.forEach(t => t.classList.remove('active'));
          contents.forEach(c => c.classList.remove('active'));
          
          tab.classList.add('active');
          const target = tab.dataset.tab;
          document.getElementById(`tab-${target}`).classList.add('active');
        });
      });
  }

  // Open App Button
  openAppBtn.addEventListener('click', () => {
    // Method 1: Custom Protocol (Starts app if closed)
    // We use chrome.tabs.create but immediately close it or let the OS handle the protocol
    chrome.tabs.create({ url: 'SecurePass360://open', active: false }, (tab) => {
        // Optional: Close the tab after a short delay if it stays open (browser specific)
        setTimeout(() => {
            chrome.tabs.remove(tab.id);
        }, 1000);
    });
    
    // Method 2: HTTP Trigger (Focuses if running - Backup)
    fetch(`http://localhost:${ELECTRON_PORT}/focus`, { method: 'POST' })
      .catch(err => console.error('Error opening app:', err));
  });
  
  function updateStatus(connected, data = null) {
    if (connected) {
      statusBadge.innerHTML = '<div class="status-dot" style="background: #22c55e; box-shadow: 0 0 8px #22c55e;"></div>Connected';
      statusBadge.style.background = 'rgba(34, 197, 94, 0.1)';
      statusBadge.style.color = '#4ade80';
      statusBadge.style.borderColor = 'rgba(34, 197, 94, 0.2)';
      
      if (data) {
        pwdCount.textContent = data.passwordCount || 0;
        
        // Update Security Score
        const scoreEl = document.getElementById('security-score');
        const scoreIcon = document.getElementById('score-icon');
        
        if (scoreEl && data.securityScore !== undefined) {
            scoreEl.textContent = data.securityScore + '%';
            
            // Color coding
            if (data.securityScore >= 80) {
                scoreIcon.style.color = '#22c55e'; // Green
                scoreIcon.style.background = 'rgba(34, 197, 94, 0.1)';
            } else if (data.securityScore >= 50) {
                scoreIcon.style.color = '#f59e0b'; // Orange
                scoreIcon.style.background = 'rgba(245, 158, 11, 0.1)';
            } else {
                scoreIcon.style.color = '#ef4444'; // Red
                scoreIcon.style.background = 'rgba(239, 68, 68, 0.1)';
            }
        }
      }
    } else {
      statusBadge.innerHTML = '<div class="status-dot" style="background: #ef4444; box-shadow: 0 0 8px #ef4444;"></div>Disconnected';
      statusBadge.style.background = 'rgba(239, 68, 68, 0.1)';
      statusBadge.style.color = '#f87171';
      statusBadge.style.borderColor = 'rgba(239, 68, 68, 0.2)';
      
      pwdCount.textContent = '-';
      const scoreEl = document.getElementById('security-score');
      if (scoreEl) scoreEl.textContent = '--';
    }
  }

  function checkConnection() {
    fetch(`http://localhost:${ELECTRON_PORT}/status`)
      .then(res => res.json())
      .then(data => {
        updateStatus(true, data);
      })
      .catch(err => {
        console.error('Connection failed:', err);
        updateStatus(false);
      });
  }
  
  // Poll every 2 seconds
  setInterval(checkConnection, 2000);

  // --- Generator Logic ---
  const generatorModal = document.getElementById('generator-modal');
  const openGenBtn = document.getElementById('open-generator');
  const closeGenBtn = document.querySelector('.close-btn');
  const generateBtn = document.getElementById('generate-btn');
  const copyBtn = document.getElementById('copy-btn');
  const pwdDisplay = document.getElementById('pwd-display');
  const lengthSlider = document.getElementById('length-slider');
  const lengthVal = document.getElementById('length-val');
  const optionBtns = document.querySelectorAll('.option-btn');
  
  let genType = 'strong';

  if (openGenBtn) {
    openGenBtn.addEventListener('click', () => {
      generatorModal.classList.add('active');
      generatePassword();
    });
  }

  if (closeGenBtn) {
    closeGenBtn.addEventListener('click', () => {
      generatorModal.classList.remove('active');
    });
  }

  if (optionBtns) {
    optionBtns.forEach(btn => {
        btn.addEventListener('click', () => {
        optionBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        genType = btn.dataset.type;
        generatePassword();
        });
    });
  }

  if (lengthSlider) {
    lengthSlider.addEventListener('input', (e) => {
        lengthVal.textContent = e.target.value;
        generatePassword();
    });
  }

  if (generateBtn) {
    generateBtn.addEventListener('click', generatePassword);
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
        const pwd = pwdDisplay.textContent;
        navigator.clipboard.writeText(pwd).then(() => {
        const originalText = copyBtn.textContent;
        copyBtn.textContent = 'Copied! (Clears in 30s)';
        copyBtn.style.background = '#22c55e';
        
        setTimeout(() => {
            copyBtn.textContent = originalText;
            copyBtn.style.background = '';
        }, 2000);

        // Secure Clipboard: Request Desktop App to clear it (more reliable than popup timeout)
        chrome.runtime.sendMessage({ 
            type: 'scheduleClipboardClear', 
            delay: 30000 
        });
        });
    });
  }

  function secureIndex(max) {
    const buf = new Uint32Array(1);
    const limit = 0x100000000 - (0x100000000 % max);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % max;
  }

  function generatePassword() {
    const length = parseInt(lengthSlider.value);
    let charset = '';
    let password = '';

    if (genType === 'strong') {
      charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-=';
      for (let i = 0; i < length; i++) {
        const randomIndex = secureIndex(charset.length);
        password += charset[randomIndex];
      }
    } else {
      // Memorable: Alternating consonant/vowel
      const vowels = 'aeiou';
      const consonants = 'bcdfghjklmnpqrstvwxyz';
      for (let i = 0; i < length; i++) {
        if (i % 2 === 0) {
            password += consonants[secureIndex(consonants.length)].toUpperCase();
        } else {
            password += vowels[secureIndex(vowels.length)];
        }
        // Add a number or symbol occasionally
        if (i > 0 && i % 4 === 0) {
            password += secureIndex(10);
        }
      }
    }
    pwdDisplay.textContent = password;
  }
});
