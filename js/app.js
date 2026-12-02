// --- PROTOTYPE DISCLAIMER ---
// The overlay is present in the HTML so it shows before scripts run, and its
// button removes it inline. This only adds keyboard dismissal and focus.
(function () {
    const overlay = document.getElementById('disclaimerOverlay');
    if (!overlay) return;

    const btn = document.getElementById('disclaimerBtn');
    if (btn) btn.focus();

    document.addEventListener('keydown', function onKey(e) {
        if (!document.getElementById('disclaimerOverlay')) {
            document.removeEventListener('keydown', onKey);
            return;
        }
        if (e.key === 'Escape' || e.key === 'Enter') {
            overlay.remove();
            document.removeEventListener('keydown', onKey);
        }
    });
})();

// --- TAB NAVIGATION ---
function switchTab(t) {
    ['eligibility', 'germline', 'local', 'hhm', 'hlocal', 'faq', 'about'].forEach(id => {
        const tab = document.getElementById(`tab-${id}`);
        const sec = document.getElementById(`sec-${id}`);
        if (tab) tab.classList.toggle('on', id === t);
        if (sec) sec.classList.toggle('is-hidden', id !== t);
    });
    toggleNav(false);
    window.scrollTo(0, 0);
}

// --- SIDEBAR ---
// Narrow screens: the sidebar is a drawer opened from the ☰ button.
function toggleNav(open) {
    const shell = document.getElementById('shell');
    if (!shell) return;
    shell.classList.toggle('is-menu-open', open);
    const btn = document.getElementById('menuBtn');
    if (btn) btn.setAttribute('aria-expanded', String(open));
}

// Wide screens: collapse the sidebar to icons to give the page more room.
// Not remembered between visits (the app stores nothing but local workflows).
function toggleSidebarCollapse() {
    const shell = document.getElementById('shell');
    const collapsed = shell.classList.toggle('is-collapsed');
    const btn = document.getElementById('collapseBtn');
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.querySelector('i').className = `fas ${collapsed ? 'fa-angles-right' : 'fa-angles-left'}`;
    btn.querySelector('.o-nav-label').textContent = collapsed ? 'Expand' : 'Collapse';
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') toggleNav(false);
});
