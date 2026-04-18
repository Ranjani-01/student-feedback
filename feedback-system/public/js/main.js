/* ============================================================
   SFMS - Main JavaScript
   API Service, Toast Notifications, Utilities
   ============================================================ */

// ── Toast Notifications ──
const Toast = {
  container: null,

  init() {
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'toast-container';
      document.body.appendChild(this.container);
    }
  },

  show(title, message = '', type = 'info', duration = 4000) {
    this.init();
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${icons[type]}</span>
      <div class="toast-body">
        <div class="toast-title">${title}</div>
        ${message ? `<div class="toast-msg">${message}</div>` : ''}
      </div>
      <span class="toast-close" onclick="Toast.dismiss(this.parentElement)">✕</span>
    `;
    this.container.appendChild(toast);
    if (duration > 0) setTimeout(() => this.dismiss(toast), duration);
    return toast;
  },

  dismiss(toast) {
    if (!toast || toast.classList.contains('removing')) return;
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  },

  success: (title, msg) => Toast.show(title, msg, 'success'),
  error:   (title, msg) => Toast.show(title, msg, 'error'),
  warning: (title, msg) => Toast.show(title, msg, 'warning'),
  info:    (title, msg) => Toast.show(title, msg, 'info'),
};

// ── API Service ──
const API = {
  baseUrl: '',

  async request(url, options = {}) {
    const defaults = {
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'include'
    };

    // Don't set Content-Type for FormData
    if (options.body instanceof FormData) {
      delete defaults.headers['Content-Type'];
    }

    const config = { ...defaults, ...options, headers: { ...defaults.headers, ...(options.headers || {}) } };
    if (options.body instanceof FormData) delete config.headers['Content-Type'];

    try {
      const res = await fetch(this.baseUrl + url, config);
      const data = await res.json().catch(() => ({ success: false, message: res.statusText }));

      if (!res.ok) {
        throw new Error(data.message || `HTTP ${res.status}`);
      }
      return data;
    } catch (err) {
      throw err;
    }
  },

  get:    (url) => API.request(url, { method: 'GET' }),
  post:   (url, body) => API.request(url, { method: 'POST', body: JSON.stringify(body) }),
  put:    (url, body) => API.request(url, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (url) => API.request(url, { method: 'DELETE' }),
  postForm: (url, formData) => API.request(url, { method: 'POST', body: formData }),
};

// ── Page Loader ──
const Loader = {
  show() {
    const loader = document.getElementById('page-loader');
    if (loader) loader.style.display = 'flex';
  },
  hide() {
    const loader = document.getElementById('page-loader');
    if (loader) loader.style.display = 'none';
  }
};

// ── Mobile Sidebar Toggle ──
function initSidebar() {
  const toggle = document.querySelector('.menu-toggle');
  const sidebar = document.querySelector('.sidebar');
  if (!toggle || !sidebar) return;

  toggle.addEventListener('click', () => sidebar.classList.toggle('open'));
  document.addEventListener('click', (e) => {
    if (!sidebar.contains(e.target) && !toggle.contains(e.target)) {
      sidebar.classList.remove('open');
    }
  });
}

// ── Active Nav Item ──
function initActiveNav() {
  const currentPath = window.location.pathname;
  document.querySelectorAll('.nav-item').forEach(link => {
    const href = link.getAttribute('href');
    if (href && currentPath.startsWith(href) && href !== '/') {
      link.classList.add('active');
    }
  });
}

// ── Confirm Delete Modal ──
function confirmDelete(url, message = 'Are you sure you want to delete this?') {
  showConfirmModal(message, async () => {
    try {
      const data = await API.delete(url);
      if (data.success) {
        Toast.success('Deleted', 'Item removed successfully');
        setTimeout(() => window.location.reload(), 800);
      } else {
        Toast.error('Failed', data.message);
      }
    } catch (err) {
      Toast.error('Error', err.message);
    }
  });
}

function showConfirmModal(message, onConfirm) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay open';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <span class="modal-title">⚠️ Confirm Action</span>
        <span class="modal-close" onclick="this.closest('.modal-overlay').remove()">✕</span>
      </div>
      <p style="color:var(--text-secondary);font-size:14px;">${message}</p>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">Cancel</button>
        <button class="btn btn-danger" id="confirm-btn">Confirm Delete</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#confirm-btn').addEventListener('click', () => {
    modal.remove();
    onConfirm();
  });
}

// ── Star Rating Display ──
function initStarRatings() {
  document.querySelectorAll('.star-rating').forEach(ratingGroup => {
    const inputs = ratingGroup.querySelectorAll('input');
    const name = ratingGroup.dataset.name;
    const display = ratingGroup.closest('.rating-group')?.querySelector('.rating-value');

    inputs.forEach(input => {
      input.addEventListener('change', () => {
        if (display) display.textContent = `${input.value}/5`;
      });
    });
  });
}

// ── File Upload Preview ──
function initFileUpload() {
  const zones = document.querySelectorAll('.upload-zone');
  zones.forEach(zone => {
    const fileInput = zone.querySelector('input[type="file"]');
    if (!fileInput) return;

    zone.addEventListener('click', () => fileInput.click());
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      fileInput.files = e.dataTransfer.files;
      updateFilePreview(zone, fileInput);
    });
    fileInput.addEventListener('change', () => updateFilePreview(zone, fileInput));
  });
}

function updateFilePreview(zone, input) {
  const preview = zone.querySelector('.file-preview');
  if (!preview) return;
  preview.innerHTML = '';
  Array.from(input.files).forEach(file => {
    const chip = document.createElement('span');
    chip.className = 'badge badge-purple';
    chip.style.marginRight = '6px';
    chip.innerHTML = `📎 ${file.name} (${(file.size / 1024).toFixed(0)}KB)`;
    preview.appendChild(chip);
  });
}

// ── Voice Recorder ──
function initVoiceRecorder() {
  const recordBtn = document.getElementById('record-btn');
  if (!recordBtn) return;

  let mediaRecorder, audioChunks = [], isRecording = false;
  const statusEl = document.getElementById('record-status');
  const audioPreview = document.getElementById('audio-preview');
  const voiceInput = document.getElementById('voice-note-input');

  recordBtn.addEventListener('click', async () => {
    if (!isRecording) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];

        mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
        mediaRecorder.onstop = () => {
          const blob = new Blob(audioChunks, { type: 'audio/webm' });
          const url = URL.createObjectURL(blob);
          if (audioPreview) {
            audioPreview.src = url;
            audioPreview.style.display = 'block';
          }
          // Create file and set to hidden input for upload
          const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' });
          const dt = new DataTransfer();
          dt.items.add(file);
          const fileInput = document.getElementById('voice-file-input');
          if (fileInput) fileInput.files = dt.files;
        };

        mediaRecorder.start();
        isRecording = true;
        recordBtn.innerHTML = '⏹ Stop Recording';
        recordBtn.classList.add('btn-danger');
        recordBtn.classList.remove('btn-primary');
        if (statusEl) { statusEl.textContent = '🔴 Recording...'; statusEl.style.color = 'var(--danger)'; }
        recordBtn.closest('.voice-recorder')?.classList.add('recording');
      } catch (err) {
        Toast.error('Microphone Error', 'Could not access microphone. Please allow microphone permission.');
      }
    } else {
      mediaRecorder.stop();
      mediaRecorder.stream.getTracks().forEach(t => t.stop());
      isRecording = false;
      recordBtn.innerHTML = '🎙 Record Voice Feedback';
      recordBtn.classList.remove('btn-danger');
      recordBtn.classList.add('btn-outline');
      if (statusEl) { statusEl.textContent = '✅ Recording saved'; statusEl.style.color = 'var(--accent)'; }
      recordBtn.closest('.voice-recorder')?.classList.remove('recording');
      Toast.success('Voice Saved', 'Your voice feedback has been recorded');
    }
  });
}

// ── Language Toggle (EN/Tamil) ──
const translations = {
  en: {
    'lbl-subject-knowledge': 'Subject Knowledge',
    'lbl-teaching-quality': 'Teaching Quality',
    'lbl-communication': 'Communication',
    'lbl-lab-support': 'Lab Support',
    'lbl-overall': 'Overall Rating',
    'lbl-comment': 'Your Comments',
    'lbl-anonymous': 'Submit Anonymously',
    'btn-submit': 'Submit Feedback',
    'lbl-faculty': 'Select Faculty',
    'lbl-subject': 'Select Subject',
  },
  ta: {
    'lbl-subject-knowledge': 'பாட அறிவு',
    'lbl-teaching-quality': 'கற்பிக்கும் தரம்',
    'lbl-communication': 'தகவல்தொடர்பு',
    'lbl-lab-support': 'ஆய்வக ஆதரவு',
    'lbl-overall': 'ஒட்டுமொத்த மதிப்பீடு',
    'lbl-comment': 'உங்கள் கருத்துகள்',
    'lbl-anonymous': 'அநாமதேயமாக சமர்ப்பிக்கவும்',
    'btn-submit': 'கருத்தை சமர்ப்பிக்கவும்',
    'lbl-faculty': 'ஆசிரியரை தேர்வு செய்யவும்',
    'lbl-subject': 'பாடத்தை தேர்வு செய்யவும்',
  }
};

let currentLang = 'en';

function setLanguage(lang) {
  currentLang = lang;
  localStorage.setItem('sfms_lang', lang);
  const t = translations[lang] || translations.en;
  Object.entries(t).forEach(([key, value]) => {
    const el = document.querySelector(`[data-i18n="${key}"]`);
    if (el) el.textContent = value;
  });
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === lang);
  });
}

function initLanguageToggle() {
  const savedLang = localStorage.getItem('sfms_lang') || 'en';
  setLanguage(savedLang);
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
  });
}

// ── Approve Feedback ──
async function approveFeedback(id, btn) {
  try {
    btn.disabled = true;
    const data = await API.post(`/admin/feedbacks/${id}/approve`);
    if (data.success) {
      btn.textContent = '✅ Approved';
      btn.className = 'btn btn-sm btn-outline';
      Toast.success('Approved', 'Feedback is now visible to faculty');
    }
  } catch (err) {
    Toast.error('Error', err.message);
    btn.disabled = false;
  }
}

// ── Mark Alert Read ──
async function markAlertRead(id, el) {
  try {
    await API.post(`/admin/alerts/${id}/read`);
    el.closest('.alert-item')?.remove();
  } catch (err) { console.error(err); }
}

// ── Animate numbers ──
function animateNumbers() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const target = parseFloat(el.dataset.count);
    const isDecimal = target % 1 !== 0;
    const duration = 1200;
    const start = performance.now();

    const update = (time) => {
      const progress = Math.min((time - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = isDecimal ? current.toFixed(1) : Math.floor(current);
      if (progress < 1) requestAnimationFrame(update);
    };

    requestAnimationFrame(update);
  });
}

// ── Debounce ──
function debounce(fn, delay = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

// ── Search with debounce ──
function initSearch() {
  const searchInput = document.querySelector('[data-search-input]');
  if (!searchInput) return;
  searchInput.addEventListener('input', debounce((e) => {
    const q = e.target.value.trim();
    const url = new URL(window.location);
    if (q) url.searchParams.set('search', q);
    else url.searchParams.delete('search');
    window.location = url.toString();
  }, 500));
}

// ── Auto dismiss alerts ──
function initAlerts() {
  document.querySelectorAll('.alert[data-auto-dismiss]').forEach(alert => {
    const delay = parseInt(alert.dataset.autoDismiss) || 4000;
    setTimeout(() => {
      alert.style.opacity = '0';
      alert.style.transform = 'translateY(-10px)';
      alert.style.transition = 'all 0.3s ease';
      setTimeout(() => alert.remove(), 300);
    }, delay);
  });
}

// ── Chart theme defaults ──
function applyChartDefaults() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.color = 'rgba(240,238,255,0.6)';
  Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.plugins.legend.labels.boxWidth = 12;
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(15,12,41,0.95)';
  Chart.defaults.plugins.tooltip.borderColor = 'rgba(108,99,255,0.3)';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
}

// ── Init all on DOM ready ──
document.addEventListener('DOMContentLoaded', () => {
  initSidebar();
  initActiveNav();
  initStarRatings();
  initFileUpload();
  initVoiceRecorder();
  initLanguageToggle();
  initSearch();
  initAlerts();
  animateNumbers();
  applyChartDefaults();
  Loader.hide();
});
