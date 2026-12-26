// Shared utilities for the Bus Pass Renewal Portal

const API = '/api';

const PASS_PRICING = {
  Student: {
    Monthly:   { baseFee: 130, processingFee: 15, gst: 5,  total: 150,  validityDays: 30 },
    Quarterly: { baseFee: 360, processingFee: 25, gst: 15, total: 400,  validityDays: 90 },
    Annual:    { baseFee: 1280, processingFee: 50, gst: 70, total: 1400, validityDays: 365 }
  },
  Employee: {
    Monthly:   { baseFee: 220, processingFee: 20, gst: 10, total: 250,  validityDays: 30 },
    Quarterly: { baseFee: 630, processingFee: 35, gst: 35, total: 700,  validityDays: 90 },
    Annual:    { baseFee: 2280, processingFee: 80, gst: 140, total: 2500, validityDays: 365 }
  },
  General: {
    Monthly:   { baseFee: 270, processingFee: 20, gst: 10, total: 300,  validityDays: 30 },
    Quarterly: { baseFee: 770, processingFee: 40, gst: 40, total: 850,  validityDays: 90 },
    Annual:    { baseFee: 2560, processingFee: 90, gst: 150, total: 2800, validityDays: 365 }
  }
};

function calculatePassFee(category = 'Student', plan = 'Monthly') {
  const cat = PASS_PRICING[category] || PASS_PRICING.Student;
  return cat[plan] || cat.Monthly;
}

function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getToken() { return localStorage.getItem('token'); }
function getUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
}

function requireAuth(adminRequired = false) {
  const token = getToken();
  const user = getUser();
  if (!token || !user) {
    window.location.href = adminRequired ? '/admin-login.html' : '/login.html';
    return false;
  }
  if (adminRequired && user.role !== 'admin') {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  try {
    const res = await fetch(API + endpoint, { ...options, headers });
    if (res.status === 401) {
      const isAdminPage = window.location.pathname.includes('admin');
      localStorage.clear();
      window.location.href = isAdminPage ? '/admin-login.html' : '/login.html';
      return null;
    }
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Network error. Please check server connection.' };
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  toast.innerHTML = `<span>${icons[type] || '•'}</span><span>${escapeHTML(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(120%)';
    toast.style.transition = '.3s';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function showAlert(containerId, message, type = 'info') {
  const container = document.getElementById(containerId);
  if (!container) return;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const cls = type === 'error' ? 'error' : type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'info';
  container.innerHTML = `<div class="alert alert-${cls}"><span>${icons[type] || ''}</span><span>${escapeHTML(message)}</span></div>`;
  setTimeout(() => { if (container) container.innerHTML = ''; }, 5000);
}

function setLoading(btnId, textId, spinnerId, loading) {
  const btn = document.getElementById(btnId);
  const text = document.getElementById(textId);
  const spinner = document.getElementById(spinnerId);
  if (!btn) return;
  btn.disabled = loading;
  if (text) text.style.display = loading ? 'none' : '';
  if (spinner) spinner.classList.toggle('hidden', !loading);
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return 'N/A';
  return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getStatusBadge(status) {
  const map = {
    'Draft': '<span class="badge badge-gray">📝 Draft</span>',
    'Submitted': '<span class="badge badge-info">📨 Submitted</span>',
    'Under Review': '<span class="badge badge-warning">🔍 Under Review</span>',
    'Approved': '<span class="badge badge-success">✅ Approved</span>',
    'Rejected': '<span class="badge badge-danger">❌ Rejected</span>'
  };
  return map[status] || `<span class="badge badge-gray">${escapeHTML(status)}</span>`;
}

function logout() {
  localStorage.clear();
  window.location.href = '/login.html';
}

function adminLogout() {
  localStorage.clear();
  window.location.href = '/admin-login.html';
}

function formatCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

function truncate(text, len = 40) {
  if (!text) return '';
  return text.length > len ? text.slice(0, len) + '...' : text;
}

function getInitials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('').toUpperCase();
}

function getFileUrl(fileRef) {
  if (!fileRef) return '';
  if (/^(https?:\/\/|data:|\/uploads\/)/i.test(fileRef)) return fileRef;
  return '/uploads/' + encodeURIComponent(fileRef);
}
