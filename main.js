// =========================================================
// MedCare — Global JavaScript
// =========================================================

// --- Helpers ---
window.getToken = function() { return localStorage.getItem('token'); };
window.getUserInfo = function() {
    try { return JSON.parse(localStorage.getItem('user')); } catch(e) { return null; }
};

window.fetchAPI = async function(endpoint, method = 'GET', body = null) {
    const token = getToken();
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (token) options.headers['Authorization'] = `Bearer ${token}`;
    if (body) options.body = JSON.stringify(body);
    
    const res = await fetch(`/api${endpoint}`, options);
    const data = await res.json();
    
    if (!res.ok) {
        throw { status: res.status, message: data.message || 'Request failed' };
    }
    return data;
};

window.showToast = function(message, type = 'success') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span> ${message}`;
    document.body.appendChild(toast);
    
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 3500);
};

window.getInitials = function(name) {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
};

window.getAvatarColor = function(name) {
    const colors = ['#2563eb','#7c3aed','#db2777','#059669','#d97706','#dc2626','#0891b2','#65a30d'];
    let hash = 0;
    for (let i = 0; i < (name || '').length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
};

window.formatDate = function(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

window.statusBadge = function(status) {
    const map = {
        pending: 'badge-yellow',
        booked: 'badge-blue',
        completed: 'badge-green',
        cancelled: 'badge-red',
        approved: 'badge-green',
        rejected: 'badge-red'
    };
    return `<span class="badge ${map[status] || 'badge-yellow'}">${status.charAt(0).toUpperCase() + status.slice(1)}</span>`;
};

// --- Modal Helpers ---
window.openModal = function(id) {
    const modal = document.getElementById(id);
    if (modal) { modal.classList.add('active'); }
};
window.openLoginModal = function() { openModal('loginModal'); };
window.openRegisterModal = function() { openModal('registerModal'); };
window.openRegisterDoctorModal = function() { openModal('regDoctorModal'); };
window.closeModal = function(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('active');
};

// Close modals when clicking backdrop
window.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal')) e.target.classList.remove('active');
});

// --- Route Protection & Session ---
(function() {
    const path = window.location.pathname;
    const token = getToken();
    const user = getUserInfo();
    
    const dashboardPaths = [
        '/patient-dashboard.html', '/doctor-dashboard.html', '/admin-dashboard.html', '/user-dashboard.html'
    ];
    const isDashboard = dashboardPaths.some(p => path.includes(p));
    const isHome = path === '/' || path === '/index.html' || path === '';
    
    if (isDashboard && (!token || !user)) {
        window.location.replace('/');
        return;
    }
    
    // Role-based dashboard protection
    if (path.includes('patient-dashboard') && user && user.role !== 'patient') {
        window.location.replace('/');
    }
    if (path.includes('doctor-dashboard') && user && user.role !== 'doctor') {
        window.location.replace('/');
    }
    if (path.includes('admin-dashboard') && user && user.role !== 'admin') {
        window.location.replace('/');
    }
    
    // Auto-redirect if already logged in
    if (isHome && token && user) {
        if (user.role === 'admin') window.location.replace('/admin-dashboard.html');
        else if (user.role === 'doctor') window.location.replace('/doctor-dashboard.html');
        else window.location.replace('/patient-dashboard.html');
    }
})();

// --- Global Logout ---
document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="logout"], button');
    if (btn && (btn.dataset.action === 'logout' || btn.textContent.trim().toLowerCase() === 'logout')) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/';
    }
});

// --- Interactive Background ---
document.addEventListener('DOMContentLoaded', () => {
    const glowDiv = document.createElement('div');
    glowDiv.className = 'interactive-glow';
    document.body.appendChild(glowDiv);
    
    const orb1 = document.createElement('div');
    orb1.className = 'ambient-orb orb-1';
    document.body.appendChild(orb1);
    
    const orb2 = document.createElement('div');
    orb2.className = 'ambient-orb orb-2';
    document.body.appendChild(orb2);

    document.addEventListener('mousemove', (e) => {
        glowDiv.style.setProperty('--x', `${e.clientX}px`);
        glowDiv.style.setProperty('--y', `${e.clientY}px`);
    });
});

// --- Auth Form Handlers (index.html) ---
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = loginForm.querySelector('button[type="submit"]');
            btn.disabled = true;
            btn.textContent = 'Signing in...';
            
            try {
                const data = await fetchAPI('/auth/login', 'POST', {
                    email: document.getElementById('loginEmail').value,
                    password: document.getElementById('loginPassword').value,
                    role: document.getElementById('loginRole').value
                });
                
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data));
                
                if (data.role === 'admin') window.location.href = '/admin-dashboard.html';
                else if (data.role === 'doctor') window.location.href = '/doctor-dashboard.html';
                else window.location.href = '/patient-dashboard.html';
            } catch (err) {
                showToast(err.message || 'Login failed. Check your credentials.', 'error');
                btn.disabled = false;
                btn.textContent = 'Sign In';
            }
        });
    }

    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = registerForm.querySelector('button[type="submit"]');
            btn.disabled = true;
            btn.textContent = 'Creating Account...';
            
            try {
                const data = await fetchAPI('/auth/register/patient', 'POST', {
                    name: document.getElementById('regName').value,
                    email: document.getElementById('regEmail').value,
                    password: document.getElementById('regPassword').value
                });
                
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data));
                window.location.href = '/patient-dashboard.html';
            } catch (err) {
                showToast(err.message || 'Registration failed.', 'error');
                btn.disabled = false;
                btn.textContent = 'Create Account';
            }
        });
    }

    const regDoctorForm = document.getElementById('regDoctorForm');
    if (regDoctorForm) {
        regDoctorForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = regDoctorForm.querySelector('button[type="submit"]');
            btn.disabled = true;
            btn.textContent = 'Submitting...';
            
            try {
                const data = await fetchAPI('/auth/register/doctor', 'POST', {
                    name: document.getElementById('docName').value,
                    email: document.getElementById('docEmail').value,
                    password: document.getElementById('docPassword').value,
                    specialization: document.getElementById('docSpecialty').value,
                    experience: document.getElementById('docExp').value,
                    feePerConsultation: document.getElementById('docFee').value
                });
                
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data));
                window.location.href = '/doctor-dashboard.html';
            } catch (err) {
                showToast(err.message || 'Registration failed.', 'error');
                btn.disabled = false;
                btn.textContent = 'Submit Application';
            }
        });
    }
});
