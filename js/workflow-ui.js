// ─── LOCAL WORKFLOW TAB ──────────────────────────────────────────────────────
// Decision-tree view and editor for a local copy of the solid-tumour flowchart
// (rules and evaluation live in workflow.js), saving it (file download/upload and
// this browser's storage), and the "Run variants" view, which reuses the germline
// UI in ui.js as the 'local' view.

germlineViews.local = {
    ids: { rows: 'lVariantRows', cards: 'lVariantCards', empty: 'lEmptyState', content: 'lResultContent' },
    states: [],
    evaluate: s => evaluateWorkflowVariant(wfState.active, s),
    genes: () => [...new Set([...allGenes, ...workflowGenes(wfState.active)])].sort(),
    resultHeader: () => workflowLabelHtml(wfState.active)
};

const REC_TEXT = 'Germline confirmation of the tumour variant is recommended.';
const NOT_REQ_TEXT = 'Germline follow-up is not required for the tumour variant detected.';
const LIST_NAMES = { main: 'main gene list', age: 'age-dependent gene list' };

const fmtDate = iso => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Short label for a gene chip (a custom title's "— GENE" suffix is dropped)
function shortCondition(c, gene) {
    switch (c.type) {
        case 'tumourOnly':    return `${c.tumour} only`;
        case 'tumourExclude': return `not ${c.tumour}`;
        case 'ageMax':        return `≤${c.age} y`;
        default:              return (c.title || 'custom question').replace(` — ${gene}`, '');
    }
}

// ── Labels ──

// Which workflow produced the results — shown above the summary table and in the PDF
function workflowLabelHtml(wf) {
    const diffs = workflowDifferences(wf);
    if (!diffs.length) {
        return `<div class="o-wf-label">Workflow: <strong>${ORIGINAL_WORKFLOW_NAME}</strong> — the built-in OCTANE solid-tumour flowchart, unchanged.</div>`;
    }
    const shown = diffs.slice(0, 8).map(d => `<li>${italicizeGenes(escHtml(d))}</li>`).join('');
    const more = diffs.length > 8 ? `<li>…and ${diffs.length - 8} more (see the decision tree).</li>` : '';
    return `<div class="o-wf-label is-custom">
        Workflow: <strong>${escHtml(wf.name)}</strong> — custom local workflow${wf.edited ? `, edited ${fmtDate(wf.edited)}` : ''}.
        ${plural(diffs.length, 'difference')} from the built-in OCTANE flowchart:
        <ul>${shown}${more}</ul>
    </div>`;
}

// ── Whole tab ──

function renderWorkflowTab() {
    renderWorkflowBar();
    renderWorkflowTree();
    document.getElementById('wfTreeView').classList.toggle('hidden', wfState.view !== 'tree');
    document.getElementById('wfRunView').classList.toggle('hidden', wfState.view !== 'run');
    document.getElementById('wfViewTree').classList.toggle('on', wfState.view === 'tree');
    document.getElementById('wfViewRun').classList.toggle('on', wfState.view === 'run');
}

function setWorkflowView(v) {
    wfState.view = v;
    renderWorkflowTab();
}

function refreshLocalResults() {
    renderVariantCards('local');
    if (germlineViews.local.states.length) updateResultsPanel('local');
}

// ── Shared by every local-workflow tab ──
// The active-workflow bar, saving (browser storage and files), defaults, reset and the
// edit → apply/cancel lifecycle work the same for each kind of workflow. A kind
// registers an adapter: 'solid' below, 'heme' in heme-workflow-ui.js. Functions take
// the kind as their last argument, defaulting to 'solid'.

const WF = {};

function registerWorkflowKind(k, adapter) {
    WF[k] = adapter;
    adapter.state = {
        active: adapter.original(),  // the rules the run view follows
        savedId: null,               // saved copy the active workflow was opened from / saved as
        draft: null,                 // copy being edited; null when not editing
        view: 'tree',                // 'tree' | 'run'
        notice: null,                // { kind: 'info' | 'error', html }
        editErrors: [],              // shown in the edit bar after a failed Apply
        addErrors: {},
        pendingAdd: {}
    };
    // Open the default workflow saved on this computer, if any
    const st = adapter.state;
    const store = wfStore(k);
    const def = store.saved.find(x => x.id === store.defaultId);
    if (def) {
        st.active = cloneData(def.workflow);
        st.savedId = def.id;
        wfNotice('info', `Opened your default workflow “${escHtml(def.workflow.name)}”.`, k);
    }
}

const wfStore = k => readWorkflowStore(WF[k].storeKey, WF[k].validate);
const wfIsOriginal = (wf, k) => WF[k].differences(wf).length === 0;

function wfNotice(kind, html, k = 'solid') { WF[k].state.notice = { kind, html }; }

function isActiveSaved(store, k = 'solid') {
    const st = WF[k].state;
    const s = (store || wfStore(k)).saved.find(x => x.id === st.savedId);
    return !!s && JSON.stringify(s.workflow) === JSON.stringify(st.active);
}

function renderWorkflowBar(k = 'solid') {
    const A = WF[k], st = A.state;
    const el = document.getElementById(A.ids.bar);
    if (!el) return;
    const wf = st.active;
    const store = wfStore(k);
    const original = wfIsOriginal(wf, k);
    const saved = isActiveSaved(store, k);
    const isDefault = saved && store.defaultId === st.savedId;
    const editing = !!st.draft;
    const nDiffs = A.differences(wf).length;

    const meta = [
        original ? 'Built-in flowchart, unchanged'
            : `Custom${wf.edited ? `, edited ${fmtDate(wf.edited)}` : ''} · ${plural(nDiffs, 'difference')} from the original`,
        original ? '' : (saved ? 'Saved on this computer' : 'Not saved on this computer'),
        isDefault ? 'Default on this computer' : '',
        editing ? 'Editing — changes not applied yet' : ''
    ].filter(Boolean).join(' · ');

    // `disabled` is false or the reason the button can't be used right now, which is
    // shown above its usual explanation
    const actions = [
        wfButton('Save on this computer', `saveActiveWorkflow('${k}')`,
            editing ? TIP_FINISH_EDIT : original ? 'The original workflow is built in, so there is nothing to save.' : saved && 'This workflow is already saved on this computer.',
            TIPS.save),
        isDefault
            ? wfButton('Stop using as default', `clearDefaultWorkflow('${k}')`, editing && TIP_FINISH_EDIT, TIPS.stopDefault)
            : wfButton('Set as default', `setDefaultWorkflow('${k}')`,
                editing ? TIP_FINISH_EDIT : original && 'The original workflow already opens when no default is set.', TIPS.setDefault),
        wfButton('Download file', `downloadWorkflow('${k}')`, editing && TIP_FINISH_EDIT, TIPS.download, 'is-primary'),
        wfButton('Load file…', `chooseWorkflowFile('${k}')`, false, TIPS.load),
        wfButton('Reset to original', `resetToOriginal('${k}')`, original && !editing && 'You are already using the original workflow.', TIPS.reset)
    ].join('');

    const savedRows = store.saved.map(s => {
        const tags = [
            s.id === store.defaultId ? '<span class="o-wf-tag">Default</span>' : '',
            s.id === st.savedId ? '<span class="o-wf-tag is-open">Open</span>' : ''
        ].join('');
        return `<div class="o-wf-saved-row">
            <div class="o-wf-saved-name">${escHtml(s.workflow.name)}${tags}
                <span class="o-wf-saved-date">${s.workflow.edited ? `edited ${fmtDate(s.workflow.edited)}` : ''}</span></div>
            <div class="o-wf-saved-actions o-wf-noprint">
                ${wfButton('Open', `openSavedWorkflow('${s.id}', '${k}')`, s.id === st.savedId && saved && 'This workflow is already open.', TIPS.open)}
                ${s.id === store.defaultId ? '' : wfButton('Make default', `makeSavedDefault('${s.id}', '${k}')`, false, TIPS.setDefault)}
                ${wfButton('Delete', `deleteSavedWorkflow('${s.id}', '${k}')`, false, TIPS.remove)}
            </div>
        </div>`;
    }).join('');

    const n = st.notice;
    el.innerHTML = `
        <div class="o-wf-bar">
            <div class="o-wf-bar-main">
                <div>
                    <div class="o-crit-label">Active workflow</div>
                    <div class="o-wf-name">${escHtml(wf.name)}</div>
                    <div class="o-wf-meta">${meta}</div>
                </div>
                <div class="o-wf-actions o-wf-noprint">${actions}</div>
            </div>
            <div class="o-wf-storage o-wf-noprint" role="note">
                <strong>Download your workflow to keep it.</strong>
                Workflows saved on this computer are kept only in this browser. Clearing your browser data
                (cache, cookies or site data), using a private/incognito window, or switching to another browser
                or device will remove them. “Download file” saves a permanent copy you can keep, share with
                colleagues, and open anywhere with “Load file”.
            </div>
            ${n ? `<div class="o-wf-notice o-wf-noprint${n.kind === 'error' ? ' is-error' : ''}">${n.html}</div>` : ''}
            ${savedRows ? `<div class="o-wf-saved o-wf-noprint"><div class="o-crit-label">Saved on this computer</div>${savedRows}</div>` : ''}
        </div>`;
}

// ── Button help ──
// Every workflow button explains on hover (and keyboard focus) what it does and any
// risk. The tooltip sits on a wrapper so it also shows on disabled buttons, which
// browsers give no hover events.

const TIP_FINISH_EDIT = 'Apply or cancel your edits to the decision tree first.';
const STORAGE_WARNING = 'Saved workflows live only in this browser on this computer: clearing browser data (cache/cookies), a private window, or another browser or device will not have them. Download the file to keep a permanent copy.';
const TIPS = {
    save: `Keeps this workflow in this browser so you can reopen it later from “Saved on this computer”. ${STORAGE_WARNING}`,
    setDefault: `Opens this workflow automatically in this tab next time, on this browser and computer only (it is saved here first if needed). ${STORAGE_WARNING}`,
    stopDefault: 'This tab will open with the original OCTANE workflow next time. Your saved workflow is kept.',
    download: 'Recommended. Saves the workflow as a file on your computer — a permanent copy you can back up, email to colleagues, and open in any browser or device with “Load file”.',
    load: 'Opens a workflow file downloaded earlier (yours or a colleague’s). It replaces the active workflow, so save or download the current one first if you want to keep it.',
    reset: 'Switches this tab back to the built-in OCTANE flowchart. Saved workflows and downloaded files are not deleted.',
    open: 'Makes this saved workflow the active one.',
    remove: 'Removes this workflow from this browser. This cannot be undone — a downloaded copy of the file is not affected.',
    apply: 'Makes the run view follow your edited decision tree. This does not save it — save it on this computer or download the file afterwards.',
    edit: 'Add or remove genes, change a gene’s conditions, the age cutoff or Box A. Nothing changes until you click Apply changes.'
};

function wfButton(label, onclick, disabledReason, tip, cls = '', btnClass = 'o-wf-btn') {
    const text = disabledReason ? `Not available right now: ${disabledReason}\n\n${tip}` : tip;
    return `<span class="o-tip" data-tip="${escHtml(text)}">
        <button class="${btnClass}${cls ? ' ' + cls : ''}" onclick="${onclick}"${disabledReason ? ' disabled' : ''} aria-label="${escHtml(label + '. ' + text)}">${label}</button>
    </span>`;
}

function confirmDiscardDraft(k = 'solid') {
    return !WF[k].state.draft || confirm('Discard your unapplied changes to the decision tree?');
}

function setActiveWorkflow(wf, savedId, k = 'solid') {
    const A = WF[k], st = A.state;
    st.active = wf;
    st.savedId = savedId;
    st.draft = null;
    st.editErrors = [];
    st.addErrors = {};
    st.pendingAdd = {};
    A.renderTab();
    A.refreshResults();
}

const STORAGE_BLOCKED = 'This browser did not allow the workflow to be saved (storage may be turned off, for example in a private window). Use “Download file” instead.';

function saveActiveWorkflow(k = 'solid') {
    const A = WF[k], st = A.state;
    const store = wfStore(k);
    const wf = cloneData(st.active);
    let id = store.saved.some(s => s.id === st.savedId) ? st.savedId : null;
    if (id) store.saved = store.saved.map(s => s.id === id ? { id, workflow: wf } : s);
    else {
        id = 'wf' + Date.now().toString(36);
        store.saved.push({ id, workflow: wf });
    }
    if (!writeWorkflowStore(store, A.storeKey)) {
        wfNotice('error', STORAGE_BLOCKED, k);
        renderWorkflowBar(k);
        return false;
    }
    st.savedId = id;
    wfNotice('info', `Saved “${escHtml(wf.name)}” on this computer. It is kept in this browser only and will be lost if browser data is cleared — <strong>download the file as well</strong> to keep a permanent copy.`, k);
    renderWorkflowBar(k);
    return true;
}

function setDefaultWorkflow(k = 'solid') {
    if (!isActiveSaved(null, k) && !saveActiveWorkflow(k)) return;
    makeSavedDefault(WF[k].state.savedId, k);
}

function makeSavedDefault(id, k = 'solid') {
    const A = WF[k];
    const store = wfStore(k);
    const s = store.saved.find(x => x.id === id);
    if (!s) return;
    store.defaultId = id;
    if (!writeWorkflowStore(store, A.storeKey)) wfNotice('error', STORAGE_BLOCKED, k);
    else wfNotice('info', `“${escHtml(s.workflow.name)}” will open automatically in this tab on this browser and computer. The original ${A.sectionName} is not affected. If browser data is cleared the default is lost — <strong>download the file as well</strong>.`, k);
    renderWorkflowBar(k);
}

function clearDefaultWorkflow(k = 'solid') {
    const store = wfStore(k);
    store.defaultId = null;
    if (!writeWorkflowStore(store, WF[k].storeKey)) wfNotice('error', STORAGE_BLOCKED, k);
    else wfNotice('info', 'No default is set — this tab will open with the original workflow next time.', k);
    renderWorkflowBar(k);
}

function openSavedWorkflow(id, k = 'solid') {
    const st = WF[k].state;
    const s = wfStore(k).saved.find(x => x.id === id);
    if (!s || !confirmDiscardDraft(k)) return;
    if (st.savedId !== id && !wfIsOriginal(st.active, k) && !isActiveSaved(null, k)
        && !confirm('The current workflow is not saved. Open another one anyway?')) return;
    wfNotice('info', `Opened “${escHtml(s.workflow.name)}”.`, k);
    setActiveWorkflow(cloneData(s.workflow), id, k);
}

function deleteSavedWorkflow(id, k = 'solid') {
    const A = WF[k];
    const store = wfStore(k);
    const s = store.saved.find(x => x.id === id);
    if (!s) return;
    if (!confirm(`Delete “${s.workflow.name}” from this computer? This cannot be undone. (A downloaded copy of the file, if you have one, is not affected.)`)) return;
    store.saved = store.saved.filter(x => x.id !== id);
    if (store.defaultId === id) store.defaultId = null;
    if (!writeWorkflowStore(store, A.storeKey)) wfNotice('error', STORAGE_BLOCKED, k);
    else wfNotice('info', `Deleted “${escHtml(s.workflow.name)}” from this computer.`, k);
    if (A.state.savedId === id) A.state.savedId = null;
    renderWorkflowBar(k);
}

function downloadWorkflow(k = 'solid') {
    const A = WF[k];
    const wf = A.state.active;
    const blob = new Blob([JSON.stringify(wf, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = workflowFileName(wf, A.fileSuffix);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function chooseWorkflowFile(k = 'solid') {
    if (!confirmDiscardDraft(k)) return;
    document.getElementById(WF[k].ids.file).click();
}

async function loadWorkflowFile(input, k = 'solid') {
    const A = WF[k];
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const fail = html => { wfNotice('error', html, k); renderWorkflowBar(k); };
    if (file.size > 500000) return fail('That file is too large to be a workflow file.');
    let obj;
    try { obj = JSON.parse(await file.text()); } catch (e) { return fail('That file could not be read as a workflow file.'); }
    const check = A.validate(obj);
    if (!check.ok) return fail(`That workflow file could not be loaded:<ul>${check.errors.map(e => `<li>${escHtml(e)}</li>`).join('')}</ul>`);
    wfNotice('info', `Loaded “${escHtml(check.workflow.name)}” from file. Save it on this computer if you want it available next time.`, k);
    setActiveWorkflow(check.workflow, null, k);
}

function resetToOriginal(k = 'solid') {
    const A = WF[k], st = A.state;
    if (!confirmDiscardDraft(k)) return;
    if (!st.draft && !isActiveSaved(null, k) && !wfIsOriginal(st.active, k)
        && !confirm('The current workflow is not saved. Switch to the original anyway? (Download or save it first to keep it.)')) return;
    const store = wfStore(k);
    wfNotice('info', store.defaultId
        ? `Switched to the ${A.originalName}. Your default workflow will still open next time — use “Stop using as default” on it to change that.`
        : `Switched to the ${A.originalName}.`, k);
    setActiveWorkflow(A.original(), null, k);
}

function startWorkflowEdit(k = 'solid') {
    const A = WF[k], st = A.state;
    st.draft = cloneData(st.active);
    if (st.draft.name === A.originalName) st.draft.name = '';
    st.editErrors = [];
    st.notice = null;
    A.renderTab();
}

function cancelWorkflowEdit(k = 'solid') {
    const A = WF[k], st = A.state;
    const d = { ...st.draft, name: st.active.name };
    if (JSON.stringify(d) !== JSON.stringify(st.active) && !confirm('Discard your unapplied changes to the decision tree?')) return;
    st.draft = null;
    st.addErrors = {};
    st.pendingAdd = {};
    A.renderTab();
}

function applyWorkflowEdit(k = 'solid') {
    const A = WF[k], st = A.state;
    const d = cloneData(st.draft);
    d.name = (d.name || '').trim();
    const original = wfIsOriginal(d, k);
    if (original && !d.name) d.name = A.originalName;
    if (!original && (!d.name || d.name === A.originalName)) {
        st.editErrors = ['Give your local workflow a name, so results and PDFs show which rules were used.'];
        A.renderTree();
        return;
    }
    d.edited = new Date().toISOString();
    const check = A.validate(d);
    if (!check.ok) {
        st.editErrors = check.errors;
        A.renderTree();
        return;
    }
    if (original && d.name === A.originalName) {
        wfNotice('info', 'The decision tree matches the original workflow.', k);
        setActiveWorkflow(A.original(), null, k);
        return;
    }
    wfNotice('info', `Changes applied — the ${A.runName} view now follows this workflow. It is not saved yet: <strong>download the file</strong> to keep a permanent copy, and/or save it on this computer.`, k);
    setActiveWorkflow(check.workflow, st.savedId, k);
}

// ── Solid-tumour editing ──

function removeWorkflowGene(kind, gene) {
    const list = draftList(kind);
    list.splice(list.findIndex(e => e.gene === gene), 1);
    renderWorkflowTree();
}

function restoreWorkflowGene(kind, gene) {
    const other = kind === 'main' ? 'age' : 'main';
    if (draftList(other).some(e => e.gene === gene)) {
        wfState.addErrors[kind] = `<i>${gene}</i> is on the ${LIST_NAMES[other]} — remove it there first.`;
    } else {
        draftList(kind).push(originalEntry(kind, gene));
        sortList(draftList(kind));
        wfState.addErrors[kind] = '';
    }
    renderWorkflowTree();
}

function addWorkflowGene(kind, force) {
    const input = document.getElementById(`wfAdd-${kind}`);
    const gene = force ? wfState.pendingAdd[kind] : (input?.value || '').trim().toUpperCase();
    const other = kind === 'main' ? 'age' : 'main';
    const fail = html => { wfState.addErrors[kind] = html; wfState.pendingAdd[kind] = null; renderWorkflowTree(kind); };

    if (!gene) return fail('Type a gene name first.');
    if (!GENE_NAME_RE.test(gene)) return fail(`“${escHtml(gene)}” is not a valid gene name (letters, numbers and hyphens only).`);
    if (draftList(kind).some(e => e.gene === gene)) return fail(`<i>${gene}</i> is already on this list.`);
    if (draftList(other).some(e => e.gene === gene)) return fail(`<i>${gene}</i> is on the ${LIST_NAMES[other]} — a gene can only be on one list, so remove it there first.`);
    if (!force && !allGenes.includes(gene)) {
        wfState.pendingAdd[kind] = gene;
        wfState.addErrors[kind] = `<i>${gene}</i> is not in the tool’s gene list — please check the spelling.
            <button class="o-wf-btn" onclick="addWorkflowGene('${kind}', true)">Add ${gene} anyway</button>`;
        return renderWorkflowTree(kind);
    }

    draftList(kind).push(originalEntry(kind, gene) || (kind === 'main'
        ? { gene, conditions: [], onFail: 'continue', note: '' }
        : { gene, excludeTumour: '', boxA: [], note: '' }));
    sortList(draftList(kind));
    wfState.addErrors[kind] = '';
    wfState.pendingAdd[kind] = null;
    renderWorkflowTree(kind);
}

function setDraftMaxAge(val) {
    const n = Number(val);
    if (Number.isInteger(n) && n >= 1 && n <= 120) {
        wfState.draft.maxAge = n;
        wfState.editErrors = [];
    } else {
        wfState.editErrors = ['The age cutoff must be a whole number of years between 1 and 120.'];
    }
    renderWorkflowTree();
}

// ── Decision tree ──

function geneChip(wf, kind, e, editing) {
    const status = geneStatus(wf, kind, e);
    const cond = kind === 'main'
        ? e.conditions.map(c => shortCondition(c, e.gene)).join('; ')
        : (e.excludeTumour ? `age not applied in ${e.excludeTumour}` : '');
    const inner = `<i>${e.gene}</i>${cond ? `<span class="o-chip-cond">${escHtml(cond)}</span>` : ''}${status ? `<span class="o-chip-tag is-${status}">${status}</span>` : ''}`;
    const cls = `o-chip${status ? ` is-${status}` : ''}`;
    if (!editing) return `<span class="${cls}">${inner}</span>`;
    return `<span class="${cls} is-editable">
        <button class="o-chip-main" onclick="openGeneEditor('${kind}', '${e.gene}')" title="Edit the rule for ${e.gene}">${inner}</button>
        <button class="o-chip-x" onclick="removeWorkflowGene('${kind}', '${e.gene}')" title="Remove ${e.gene} from this list" aria-label="Remove ${e.gene}">×</button>
    </span>`;
}

function geneBoxBody(wf, kind, editing) {
    const list = kind === 'main' ? wf.mainList : wf.ageList;
    const chips = list.map(e => geneChip(wf, kind, e, editing)).join('') || '<span class="o-wf-empty">No genes on this list.</span>';
    const removed = removedGenes(wf, kind);
    const removedHtml = removed.length ? `<div class="o-wf-removed">Removed from the built-in list: ${removed.map(g => editing
        ? `<button class="o-wf-restore" onclick="restoreWorkflowGene('${kind}', '${g}')" title="Put ${g} back with its built-in rule"><i>${g}</i> ↺</button>`
        : `<i>${g}</i>`).join(' ')}</div>` : '';
    const add = editing ? `
        <div class="o-wf-add o-wf-noprint">
            <input id="wfAdd-${kind}" class="o-wf-input" list="wfGeneOptions" placeholder="Gene name, e.g. HOXB13" autocomplete="off"
                   onkeydown="if (event.key === 'Enter') addWorkflowGene('${kind}')">
            <button class="o-wf-btn" onclick="addWorkflowGene('${kind}')">Add gene</button>
        </div>
        ${wfState.addErrors[kind] ? `<div class="o-wf-err">${wfState.addErrors[kind]}</div>` : ''}` : '';
    return `<div class="o-chips">${chips}</div>${removedHtml}${add}`;
}

// Footnotes under a gene box: each gene's conditions, built-in notes and local notes
function geneRulesHtml(wf, kind) {
    const items = [];
    if (kind === 'main') wf.mainList.forEach(e => {
        const parts = [];
        e.conditions.forEach(c => {
            if (c.type === 'custom') {
                const crit = c.criteria?.length ? `<ul>${c.criteria.map(x => `<li>${escHtml(x)}</li>`).join('')}</ul>` : '';
                parts.push(`Asks: ${crit ? crit : ''}${escHtml(c.prompt)} Qualifies on Yes.`);
            } else parts.push(`${escHtml(describeCondition(c)).replace(/^./, ch => ch.toUpperCase())}.`);
        });
        if (e.conditions.length) parts.push(e.onFail === 'judgement'
            ? 'If not met: refer to clinical judgement.'
            : 'If not met: continue down the flowchart (founder variant, then clinical suspicion).');
        if (mainRuleIsOriginal(e) && mainGenes[e.gene].note) parts.push(`<span class="o-wf-builtin">${italicizeGenes(mainGenes[e.gene].note)}</span>`);
        if (e.note) parts.push(`<em>Local note: ${escHtml(e.note)}</em>`);
        if (parts.length) items.push(`<li><i>${e.gene}</i> — ${parts.join(' ')}</li>`);
    });
    else wf.ageList.forEach(e => {
        const parts = [];
        if (e.note) parts.push(`<em>Local note: ${escHtml(e.note)}</em>`);
        if (parts.length) items.push(`<li><i>${e.gene}</i> — ${parts.join(' ')}</li>`);
    });
    return items.length ? `<ul class="o-wf-rules">${items.join('')}</ul>` : '';
}

function renderWorkflowTree(focusKind) {
    const el = document.getElementById('wfTree');
    if (!el) return;
    const editing = !!wfState.draft;
    const wf = wfState.draft || wfState.active;

    const step = (n, head, body, side) => `
        <div class="o-tstep">
            <div class="o-tnode">
                <div class="o-tnode-q"><span class="o-tnum">${n}</span><span>${head}</span></div>
                ${body ? `<div class="o-tnode-body">${body}</div>` : ''}
            </div>
            <div class="o-tside">${side}</div>
        </div>`;
    const down = label => `<div class="o-tdown"><span class="o-tdown-arrow">↓</span>${label}</div>`;
    const out = (kind, label, text) => `<div class="o-tout-wrap"><span class="o-tarrow">${label} →</span><div class="o-tout is-${kind}">${text}</div></div>`;

    const ageHead = editing
        ? `Was the patient ≤ <input type="number" min="1" max="120" class="o-wf-age o-wf-noprint" value="${wf.maxAge}" onchange="setDraftMaxAge(this.value)" aria-label="Age cutoff in years"><span class="o-print-only">${wf.maxAge}</span> years old at the time of this diagnosis?`
        : `Was the patient ≤${wf.maxAge} years old at the time of this diagnosis?`;
    const exceptions = wf.ageList.filter(e => e.excludeTumour)
        .map(e => `<li><i>${e.gene}</i> in ${escHtml(e.excludeTumour)}: the age criterion is not applied (goes straight to step 5).</li>`).join('');

    const boxRows = wf.ageList.filter(e => e.boxA.length).map(e => `
        <tr><td><i>${e.gene}</i></td><td><ul>${e.boxA.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul></td></tr>`).join('');

    const diffs = workflowDifferences(wf);
    const diffHtml = diffs.length
        ? `<ul>${diffs.map(d => `<li>${italicizeGenes(escHtml(d))}</li>`).join('')}</ul>`
        : '<p class="o-wf-none">None — this matches the built-in OCTANE flowchart.</p>';

    const editBar = editing ? `
        <div class="o-wf-editbar o-wf-noprint">
            <div class="o-wf-editbar-row">
                <label class="o-wf-namefield">
                    <span class="o-crit-label">Workflow name</span>
                    <input id="wfName" class="o-wf-input" maxlength="120" value="${escHtml(wf.name)}" placeholder="e.g. Hospital X local workflow" oninput="wfState.draft.name = this.value">
                </label>
                <div class="o-wf-editbar-btns">
                    ${wfButton('Apply changes', 'applyWorkflowEdit()', false, TIPS.apply, '', 'o-btn')}
                    ${wfButton('Cancel', 'cancelWorkflowEdit()', false, 'Discards your unapplied edits and keeps the active workflow as it was.', 'o-btn-secondary', 'o-btn')}
                </div>
            </div>
            <p class="o-hint">Click a gene to change its conditions, notes or Box A criteria; × removes it. Changes reach the Run variants view only after <strong>Apply changes</strong>. The original Solid Tumour tab is never changed.</p>
            ${wfState.editErrors.length ? `<div class="o-wf-err"><ul>${wfState.editErrors.map(e => `<li>${escHtml(e)}</li>`).join('')}</ul></div>` : ''}
        </div>`
        : `<div class="o-wf-viewbar o-wf-noprint">
            <div>${wfButton('Edit decision tree', 'startWorkflowEdit()', false, TIPS.edit, '', 'o-btn')}</div>
            <p class="o-hint">Add or remove genes, set or remove conditions for a gene, change the age cutoff or Box A. Your version becomes the rules used in Run variants.</p>
        </div>`;

    el.innerHTML = `
        ${editBar}
        <datalist id="wfGeneOptions">${allGenes.map(g => `<option value="${g}">`).join('')}</datalist>
        <div class="o-tree${editing ? ' is-editing' : ''}">
            ${step(1, 'Was a Pathogenic or Likely Pathogenic genetic variant identified in the tumour?', '',
                out('no', 'No', NOT_REQ_TEXT))}
            ${down('Yes')}
            ${step(2, 'Is the variant in one of the following genes, or a known founder variant?',
                geneBoxBody(wf, 'main', editing) + geneRulesHtml(wf, 'main') +
                '<p class="o-wf-foot">A gene with conditions is only on the list when they are met; each condition is asked as a yes/no question.</p>',
                out('yes', 'Yes', REC_TEXT))}
            ${down('No')}
            ${step(3, 'Is the variant in one of the following genes?',
                geneBoxBody(wf, 'age', editing) + geneRulesHtml(wf, 'age'),
                out('next', 'No', 'Go to step 5'))}
            ${down('Yes')}
            ${step(4, ageHead, exceptions ? `<ul class="o-wf-rules">${exceptions}</ul>` : '',
                out('yes', 'Yes', REC_TEXT))}
            ${down('No')}
            ${step(5, 'Does the variant meet a criterion listed in Box A, or are there clinical suspicions for a germline origin?',
                '<p class="o-wf-foot">Genes on neither list (and main-list genes whose condition was not met) are asked whether there is any other clinical suspicion of a germline origin.</p>',
                out('yes', 'Yes', REC_TEXT) + out('no', 'No', NOT_REQ_TEXT))}

            <div class="o-tnode o-wf-boxa">
                <div class="o-tnode-q"><span>Box A</span></div>
                <div class="o-tnode-body">
                    ${boxRows ? `<table>${boxRows}</table>` : '<p class="o-wf-none">No Box A criteria.</p>'}
                    ${editing ? '<p class="o-wf-foot o-wf-noprint">To edit Box A, click a gene in step 3.</p>' : ''}
                </div>
            </div>
        </div>
        <div class="o-wf-diffs">
            <div class="o-crit-label">Differences from the built-in OCTANE flowchart</div>
            ${diffHtml}
        </div>`;

    if (focusKind) document.getElementById(`wfAdd-${focusKind}`)?.focus();
}

// ── Gene editor (modal) ──

let geneEd = null;  // { kind, gene, entry, errors }

function openGeneEditor(kind, gene) {
    const entry = draftList(kind).find(e => e.gene === gene);
    if (!entry) return;
    geneEd = { kind, gene, entry: cloneData(entry), errors: [] };
    renderGeneEditor();
    document.addEventListener('keydown', geneEdKey);
}

function closeGeneEditor() {
    document.getElementById('wfGeneModal')?.remove();
    document.removeEventListener('keydown', geneEdKey);
    geneEd = null;
}

function geneEdKey(e) { if (e.key === 'Escape') closeGeneEditor(); }

function conditionFields(c, i) {
    const field = (prop, label, placeholder, value, extra = '') => `
        <label class="o-wf-field"><span>${label}</span>
            <input class="o-wf-input" value="${escHtml(value ?? '')}" placeholder="${placeholder}" oninput="geneEdField(${i}, '${prop}', this.value)" ${extra}></label>`;
    if (c.type === 'tumourOnly' || c.type === 'tumourExclude') {
        return field('tumour', 'Tumour type', 'e.g. breast cancer', c.tumour, 'maxlength="200"') +
            `<p class="o-wf-foot">Asked as “Is this a/an [tumour type]?” — the gene qualifies on ${c.type === 'tumourOnly' ? 'Yes' : 'No'}.</p>`;
    }
    if (c.type === 'ageMax') {
        return field('age', 'Age at diagnosis at or below (years)', 'e.g. 50', c.age, 'type="number" min="1" max="120"');
    }
    return field('title', 'Short title (optional)', 'e.g. Family history', c.title, 'maxlength="120"') +
        field('prompt', 'Question', 'Phrase it so that Yes means the gene qualifies', c.prompt, 'maxlength="500"') +
        `<label class="o-wf-field"><span>Criteria listed above the question (optional, one per line)</span>
            <textarea class="o-wf-input" rows="3" oninput="geneEdField(${i}, 'criteria', this.value)">${escHtml((c.criteria || []).join('\n'))}</textarea></label>`;
}

function renderGeneEditor() {
    if (!geneEd) return;
    const { kind, gene, entry } = geneEd;
    let overlay = document.getElementById('wfGeneModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'wfGeneModal';
        overlay.className = 'o-modal-overlay';
        overlay.onclick = e => { if (e.target === overlay) closeGeneEditor(); };
        document.body.appendChild(overlay);
    }

    const orig = originalEntry(kind, gene);
    const changed = orig && JSON.stringify(orig) !== JSON.stringify(entry);
    let body;
    if (kind === 'main') {
        const conds = entry.conditions.map((c, i) => `
            <div class="o-wf-cond">
                <div class="o-wf-cond-head">
                    <select class="o-wf-input" onchange="geneEdSetType(${i}, this.value)" aria-label="Condition type">
                        ${Object.entries(CONDITION_TYPES).map(([k, label]) => `<option value="${k}"${k === c.type ? ' selected' : ''}>${label}</option>`).join('')}
                    </select>
                    <button class="o-chip-x" onclick="geneEdRemoveCondition(${i})" title="Remove this condition" aria-label="Remove this condition">×</button>
                </div>
                ${conditionFields(c, i)}
            </div>`).join('');
        body = `
            <div class="o-crit-label">Conditions</div>
            <p class="o-hint">With no conditions, a P/LP variant in ${gene} is recommended for germline confirmation in any tumour context. With conditions, every one must be met; each is asked as a yes/no question.</p>
            ${conds}
            <button class="o-add-btn" onclick="geneEdAddCondition()">+ Add condition</button>
            ${entry.conditions.length ? `
                <div class="o-crit-label" style="margin-top:18px;">If a condition is not met</div>
                <label class="o-wf-radio"><input type="radio" name="wfOnFail" ${entry.onFail !== 'judgement' ? 'checked' : ''} onchange="geneEd.entry.onFail = 'continue'">
                    Continue down the flowchart (founder variant, then clinical suspicion)</label>
                <label class="o-wf-radio"><input type="radio" name="wfOnFail" ${entry.onFail === 'judgement' ? 'checked' : ''} onchange="geneEd.entry.onFail = 'judgement'">
                    Refer to clinical judgement</label>` : ''}`;
    } else {
        body = `
            <div class="o-crit-label">Age-criterion exception (optional)</div>
            <p class="o-hint">A tumour type in which the age criterion is not applied — the variant goes straight to the Box A / clinical-suspicion question. Built-in example: <i>TP53</i> in brain tumours.</p>
            <input class="o-wf-input" maxlength="200" value="${escHtml(entry.excludeTumour)}" placeholder="e.g. brain tumour" oninput="geneEd.entry.excludeTumour = this.value">
            <div class="o-crit-label" style="margin-top:18px;">Box A criteria (optional, one per line)</div>
            <p class="o-hint">Additional contexts that support germline confirmation at any age. “Clinical suspicion of a germline origin” is always offered as well.</p>
            <textarea class="o-wf-input" rows="4" oninput="geneEd.entry.boxA = this.value.split('\\n').map(s => s.trim()).filter(Boolean)">${escHtml(entry.boxA.join('\n'))}</textarea>`;
    }

    overlay.innerHTML = `
        <div class="o-modal" role="dialog" aria-modal="true" aria-labelledby="wfGeneModalTitle">
            <div class="o-modal-head">
                <div class="o-modal-title" id="wfGeneModalTitle"><i>${gene}</i> — ${LIST_NAMES[kind]}</div>
                <button class="o-modal-close" onclick="closeGeneEditor()" aria-label="Close">×</button>
            </div>
            <div class="o-modal-body">
                ${orig ? '' : '<p class="o-wf-notice">This gene is not on this list in the built-in OCTANE flowchart.</p>'}
                ${body}
                <div class="o-crit-label" style="margin-top:18px;">Local note (optional)</div>
                <p class="o-hint">Shown with this gene’s recommendation.</p>
                <textarea class="o-wf-input" rows="2" maxlength="1000" oninput="geneEd.entry.note = this.value">${escHtml(entry.note)}</textarea>
                ${geneEd.errors.length ? `<div class="o-wf-err"><ul>${geneEd.errors.map(e => `<li>${escHtml(e)}</li>`).join('')}</ul></div>` : ''}
            </div>
            <div class="o-modal-foot">
                <div>
                    ${changed ? `<button class="o-wf-btn" onclick="geneEdRestore()">Restore built-in rule</button>` : ''}
                    <button class="o-wf-btn is-danger" onclick="geneEdRemoveGene()">Remove from list</button>
                </div>
                <div>
                    <button class="o-btn o-btn-secondary" onclick="closeGeneEditor()">Cancel</button>
                    <button class="o-btn" onclick="geneEdDone()">Done</button>
                </div>
            </div>
        </div>`;
}

function geneEdField(i, prop, val) {
    const c = geneEd.entry.conditions[i];
    if (prop === 'age') c.age = val === '' ? null : Number(val);
    else if (prop === 'criteria') c.criteria = val.split('\n').map(s => s.trim()).filter(Boolean);
    else c[prop] = val;
}

function geneEdSetType(i, type) {
    const blank = { tumourOnly: { tumour: '' }, tumourExclude: { tumour: '' }, ageMax: { age: null }, custom: { title: '', prompt: '', criteria: [] } };
    const c = geneEd.entry.conditions[i];
    // keep the tumour type when switching between "only in" and "excluding"
    geneEd.entry.conditions[i] = { type, ...blank[type], ...(c.tumour && blank[type].tumour !== undefined ? { tumour: c.tumour } : {}) };
    renderGeneEditor();
}

function geneEdAddCondition() {
    geneEd.entry.conditions.push({ type: 'tumourOnly', tumour: '' });
    renderGeneEditor();
}

function geneEdRemoveCondition(i) {
    geneEd.entry.conditions.splice(i, 1);
    renderGeneEditor();
}

function geneEdRestore() {
    geneEd.entry = originalEntry(geneEd.kind, geneEd.gene);
    geneEd.errors = [];
    renderGeneEditor();
}

function geneEdRemoveGene() {
    const { kind, gene } = geneEd;
    closeGeneEditor();
    removeWorkflowGene(kind, gene);
}

function geneEdDone() {
    const { kind, gene, entry } = geneEd;
    // Validate the edited entry the same way a loaded file is validated
    const check = validateWorkflow({
        format: WORKFLOW_FORMAT, schema: WORKFLOW_SCHEMA, name: 'check', maxAge: ORIGINAL_MAX_AGE,
        mainList: kind === 'main' ? [entry] : [], ageList: kind === 'age' ? [entry] : []
    });
    if (!check.ok) {
        geneEd.errors = check.errors;
        renderGeneEditor();
        return;
    }
    const list = draftList(kind);
    list[list.findIndex(e => e.gene === gene)] = (kind === 'main' ? check.workflow.mainList : check.workflow.ageList)[0];
    closeGeneEditor();
    renderWorkflowTree();
}

// ── Init ──

registerWorkflowKind('solid', {
    original: originalWorkflow,
    originalName: ORIGINAL_WORKFLOW_NAME,
    validate: validateWorkflow,
    differences: workflowDifferences,
    storeKey: WORKFLOW_STORE_KEY,
    fileSuffix: '.octane-workflow.json',
    sectionName: 'Solid Tumour section',
    runName: 'Run variants',
    ids: { bar: 'wfBar', file: 'wfFileInput' },
    renderTab: () => renderWorkflowTab(),
    renderTree: () => renderWorkflowTree(),
    refreshResults: () => refreshLocalResults()
});
// The solid-tumour editor below reads its state through these names
const wfState = WF.solid.state;
const draftList = kind => kind === 'main' ? wfState.draft.mainList : wfState.draft.ageList;

initVariantInput('local');
renderWorkflowTab();
