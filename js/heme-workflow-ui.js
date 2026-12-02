// ─── HEMATOLOGIC LOCAL WORKFLOW TAB ─────────────────────────────────────────
// Decision-tree view and editor for a local copy of the HHM flowcharts (rules and
// evaluation in heme-workflow.js). The active-workflow bar, saving, loading and the
// edit → apply/cancel lifecycle are shared with the solid-tumour tab (workflow-ui.js,
// kind 'heme'); the "Run a case" view reuses the HHM screen in ui.js as view 'local'.

const HEME_TIP_EDIT = 'Change questions and results, add or remove diagnoses, and edit targeted history findings and the guidance for unaffected individuals. Nothing changes until you click Apply changes.';

const hemeLeafLabels = { panel: 'Testing recommended', none: 'Testing not required', judgement: 'Refer to clinical judgement' };

// Which workflow produced the result — shown above it and in the PDF
function hemeWorkflowLabelHtml(wf) {
    const diffs = hemeWorkflowDifferences(wf);
    if (!diffs.length) {
        return `<div class="o-wf-label">Workflow: <strong>${ORIGINAL_HEME_NAME}</strong> — the built-in hematologic flowcharts, unchanged.</div>`;
    }
    const shown = diffs.slice(0, 8).map(d => `<li>${escHtml(d)}</li>`).join('');
    const more = diffs.length > 8 ? `<li>…and ${diffs.length - 8} more (see the decision trees).</li>` : '';
    return `<div class="o-wf-label is-custom">
        Workflow: <strong>${escHtml(wf.name)}</strong> — custom local workflow${wf.edited ? `, edited ${fmtDate(wf.edited)}` : ''}.
        ${plural(diffs.length, 'difference')} from the built-in hematologic flowcharts:
        <ul>${shown}${more}</ul>
    </div>`;
}

// ── Whole tab ──

function renderHemeTab() {
    const st = WF.heme.state;
    renderWorkflowBar('heme');
    renderHemeTree();
    document.getElementById('hwfTreeView').classList.toggle('hidden', st.view !== 'tree');
    document.getElementById('hwfRunView').classList.toggle('hidden', st.view !== 'run');
    document.getElementById('hwfViewTree').classList.toggle('on', st.view === 'tree');
    document.getElementById('hwfViewRun').classList.toggle('on', st.view === 'run');
}

function setHemeView(v) {
    WF.heme.state.view = v;
    renderHemeTab();
}

function refreshHemeResults() {
    initHHM('local');
}

// ── Decision trees ──

const hemeDraft = () => WF.heme.state.draft;

function hemeStepButton(dxIdx, path, label = 'Edit') {
    return `<button class="o-ht-edit o-wf-noprint" onclick="openHemeStep(${dxIdx}, '${path}')">${label}</button>`;
}

function hemeNodeHtml(node, dxIdx, path, editing) {
    if (node.type !== 'question') {
        const text = node.type === 'panel'
            ? `<strong>${hemeLeafLabels.panel}:</strong> ${escHtml(node.panel)}${node.detail ? ` — ${escHtml(node.detail)}` : ''}`
            : `<strong>${hemeLeafLabels[node.type]}</strong>${node.type === 'judgement' && node.text ? ` — ${escHtml(node.text)}` : ''}`;
        return `<div class="o-ht-leaf is-${node.type}"><span>${text}</span>${editing ? hemeStepButton(dxIdx, path) : ''}</div>`;
    }
    const q = node.q;
    const crit = q.criteria.length ? `<ul class="o-ht-crit">${q.criteria.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul>` : '';
    return `<div class="o-ht-q">
        <div class="o-ht-qhead">
            <div>${q.title ? `<span class="o-ht-qtitle">${escHtml(q.title)}</span>` : ''}<div class="o-ht-prompt">${escHtml(q.prompt)}</div></div>
            ${editing ? hemeStepButton(dxIdx, path) : ''}
        </div>
        ${crit}
        <div class="o-ht-branches">
            <div class="o-ht-branch"><span class="o-ht-ans is-yes">Yes</span>${hemeNodeHtml(node.yes, dxIdx, path + 'y', editing)}</div>
            <div class="o-ht-branch"><span class="o-ht-ans is-no">No</span>${hemeNodeHtml(node.no, dxIdx, path + 'n', editing)}</div>
        </div>
    </div>`;
}

function renderHemeTree() {
    const el = document.getElementById('hwfTree');
    if (!el) return;
    const st = WF.heme.state;
    const editing = !!st.draft;
    const wf = st.draft || st.active;
    const orig = originalHemeWorkflow();

    const editBar = editing ? `
        <div class="o-wf-editbar o-wf-noprint">
            <div class="o-wf-editbar-row">
                <label class="o-wf-namefield">
                    <span class="o-crit-label">Workflow name</span>
                    <input class="o-wf-input" maxlength="120" value="${escHtml(wf.name)}" placeholder="e.g. Hospital X hematology workflow" oninput="WF.heme.state.draft.name = this.value">
                </label>
                <div class="o-wf-editbar-btns">
                    ${wfButton('Apply changes', `applyWorkflowEdit('heme')`, false, TIPS.apply, '', 'o-btn')}
                    ${wfButton('Cancel', `cancelWorkflowEdit('heme')`, false, 'Discards your unapplied edits and keeps the active workflow as it was.', 'o-btn-secondary', 'o-btn')}
                </div>
            </div>
            <p class="o-hint">Click <strong>Edit</strong> on any question or result to change it — a result can become a new question, and a question can be replaced by a result. Changes reach Run a case only after <strong>Apply changes</strong>. The original Hematologic Malignancies section is never changed.</p>
            ${st.editErrors.length ? `<div class="o-wf-err"><ul>${st.editErrors.map(e => `<li>${escHtml(e)}</li>`).join('')}</ul></div>` : ''}
        </div>`
        : `<div class="o-wf-viewbar o-wf-noprint">
            <div>${wfButton('Edit workflow', `startWorkflowEdit('heme')`, false, HEME_TIP_EDIT, '', 'o-btn')}</div>
            <p class="o-hint">Change questions and results, add or remove diagnoses, edit targeted history findings and the guidance for unaffected individuals. Your version becomes the rules used in Run a case.</p>
        </div>`;

    const dxCards = wf.diagnoses.map((d, i) => `
        <div class="o-ht-dx">
            <div class="o-ht-dx-head">
                ${editing
                    ? `<input class="o-wf-input o-ht-dx-name" maxlength="150" value="${escHtml(d.label)}" aria-label="Diagnosis name" oninput="hemeDraft().diagnoses[${i}].label = this.value">
                       <button class="o-chip-x o-wf-noprint" onclick="removeHemeDiagnosis(${i})" title="Remove this diagnosis" aria-label="Remove this diagnosis">×</button>`
                    : `<span>${escHtml(d.label)}</span>`}
            </div>
            <div class="o-ht-dx-body">
                ${editing ? `<div class="o-ht-first o-wf-noprint">First step ${hemeStepButton(i, '', 'Edit first step')}</div>` : ''}
                ${hemeNodeHtml(d.tree, i, '', editing)}
            </div>
        </div>`).join('');

    const removedDx = orig.diagnoses.filter(o => !wf.diagnoses.some(d => d.key === o.key));
    const dxTools = editing ? `
        <div class="o-wf-noprint">
            ${removedDx.length ? `<div class="o-wf-removed">Removed built-in diagnoses: ${removedDx.map(o =>
                `<button class="o-wf-restore" onclick="restoreHemeDiagnosis('${o.key}')" title="Put it back with its built-in flowchart">${escHtml(o.label)} ↺</button>`).join(' ')}</div>` : ''}
            <div class="o-wf-add">
                <input id="hwfAddDx" class="o-wf-input" maxlength="150" placeholder="New diagnosis, e.g. Histiocytic neoplasm" onkeydown="if (event.key === 'Enter') addHemeDiagnosis()">
                <button class="o-wf-btn" onclick="addHemeDiagnosis()">Add diagnosis</button>
            </div>
            ${st.addErrors.dx ? `<div class="o-wf-err">${st.addErrors.dx}</div>` : ''}
        </div>` : '';

    const features = editing
        ? `<div class="o-ht-features">${wf.features.map((f, i) => `
            <div class="o-ht-feature">
                <input class="o-wf-input" maxlength="300" value="${escHtml(f.label)}" aria-label="Finding" oninput="hemeDraft().features[${i}].label = this.value">
                <input class="o-wf-input" value="${escHtml(f.genes.join(', '))}" placeholder="Genes or syndromes, comma-separated" aria-label="Genes or syndromes"
                       oninput="hemeDraft().features[${i}].genes = this.value.split(',').map(s => s.trim()).filter(Boolean)">
                <button class="o-chip-x" onclick="removeHemeFeature(${i})" title="Remove this finding" aria-label="Remove this finding">×</button>
            </div>`).join('')}
            <button class="o-add-btn o-wf-noprint" onclick="addHemeFeature()">+ Add finding</button></div>`
        : `<ul class="o-wf-rules">${wf.features.map(f => `<li>${escHtml(f.label)}${f.genes.length ? ` — <em>${escHtml(f.genes.join(', '))}</em>` : ''}</li>`).join('')}</ul>`;

    const unaffected = editing
        ? `<p class="o-hint">One point per line.</p><textarea class="o-wf-input" rows="7" oninput="hemeDraft().unaffected = this.value.split('\\n').map(s => s.trim()).filter(Boolean)">${escHtml(wf.unaffected.join('\n'))}</textarea>`
        : `<ul class="o-wf-rules">${wf.unaffected.map(t => `<li>${escHtml(t)}</li>`).join('')}</ul>`;

    const diffs = hemeWorkflowDifferences(wf);
    const diffHtml = diffs.length
        ? `<ul>${diffs.map(d => `<li>${escHtml(d)}</li>`).join('')}</ul>`
        : '<p class="o-wf-none">None — this matches the built-in hematologic flowcharts.</p>';

    el.innerHTML = `
        ${editBar}
        <datalist id="hwfPanelOptions">${hemePanelChoices.map(p => `<option value="${escHtml(p)}">`).join('')}</datalist>
        <div class="o-ht-legend">Each diagnosis starts at its first question; follow Yes or No to a result.</div>
        ${dxCards}
        ${dxTools}
        <div class="o-tnode o-wf-boxa">
            <div class="o-tnode-q"><span>Targeted personal and family history</span></div>
            <div class="o-tnode-body">${features}</div>
        </div>
        <div class="o-tnode o-wf-boxa">
            <div class="o-tnode-q"><span>Unaffected individuals and donors</span></div>
            <div class="o-tnode-body">${unaffected}</div>
        </div>
        <div class="o-wf-diffs">
            <div class="o-crit-label">Differences from the built-in hematologic flowcharts</div>
            ${diffHtml}
        </div>`;
}

// ── Editing diagnoses and findings ──

function removeHemeDiagnosis(i) {
    const d = hemeDraft().diagnoses[i];
    if (!confirm(`Remove “${d.label}” and its flowchart from this workflow?`)) return;
    hemeDraft().diagnoses.splice(i, 1);
    renderHemeTree();
}

function restoreHemeDiagnosis(key) {
    const o = originalHemeWorkflow().diagnoses.find(d => d.key === key);
    const order = originalHemeWorkflow().diagnoses.map(d => d.key);
    const list = hemeDraft().diagnoses;
    list.push(o);
    // built-in diagnoses keep their original order; added ones stay at the end
    list.sort((a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99));
    renderHemeTree();
}

function addHemeDiagnosis() {
    const st = WF.heme.state;
    const input = document.getElementById('hwfAddDx');
    const label = (input?.value || '').trim();
    if (!label) { st.addErrors.dx = 'Type a diagnosis name first.'; return renderHemeTree(); }
    if (hemeDraft().diagnoses.some(d => d.label.toLowerCase() === label.toLowerCase())) { st.addErrors.dx = 'That diagnosis is already in the workflow.'; return renderHemeTree(); }
    st.addErrors.dx = '';
    // A new diagnosis starts with the family-history question; edit it from there
    hemeDraft().diagnoses.push({
        key: 'custom' + Date.now().toString(36),
        label,
        tree: {
            type: 'question',
            q: { title: HQ.famAny.title, prompt: HQ.famAny.prompt, criteria: [], note: HQ.famAny.note },
            yes: { type: 'panel', panel: HHM_COMP, detail: '' },
            no: { type: 'none' }
        }
    });
    renderHemeTree();
}

function addHemeFeature() {
    hemeDraft().features.push({ key: 'f' + Date.now().toString(36), label: '', genes: [] });
    renderHemeTree();
}

function removeHemeFeature(i) {
    hemeDraft().features.splice(i, 1);
    renderHemeTree();
}

// ── Step editor (modal) ──
// Edits one step of a diagnosis's tree: a question (its wording, criteria and note)
// or a result. Switching a result to a question adds two new branches; switching a
// question to a result removes everything after it.

let hemeStep = null;  // { dxIdx, path, node, errors }

function openHemeStep(dxIdx, path) {
    const node = hemeNodeAt(hemeDraft().diagnoses[dxIdx].tree, path);
    hemeStep = { dxIdx, path, node: cloneData(node), original: cloneData(node), errors: [] };
    renderHemeStep();
    document.addEventListener('keydown', hemeStepKey);
}

function closeHemeStep() {
    document.getElementById('hwfStepModal')?.remove();
    document.removeEventListener('keydown', hemeStepKey);
    hemeStep = null;
}

function hemeStepKey(e) { if (e.key === 'Escape') closeHemeStep(); }

function setHemeStepType(type) {
    const n = hemeStep.node;
    if (n.type === type) return;
    if (n.type === 'question' && !confirm('Replacing this question with a result removes the question and every step after it. Continue?')) {
        renderHemeStep();
        return;
    }
    if (type === 'question') {
        hemeStep.node = { type: 'question', q: { title: '', prompt: '', criteria: [], note: '' }, yes: { type: 'none' }, no: { type: 'none' } };
    } else if (type === 'panel') {
        hemeStep.node = { type: 'panel', panel: '', detail: '' };
    } else if (type === 'judgement') {
        hemeStep.node = { type: 'judgement', text: '' };
    } else {
        hemeStep.node = { type: 'none' };
    }
    renderHemeStep();
}

function renderHemeStep() {
    if (!hemeStep) return;
    let overlay = document.getElementById('hwfStepModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'hwfStepModal';
        overlay.className = 'o-modal-overlay';
        overlay.onclick = e => { if (e.target === overlay) closeHemeStep(); };
        document.body.appendChild(overlay);
    }
    const n = hemeStep.node;
    const dx = hemeDraft().diagnoses[hemeStep.dxIdx];
    const radio = (type, label) => `<label class="o-wf-radio"><input type="radio" name="hwfStepType" ${n.type === type ? 'checked' : ''} onchange="setHemeStepType('${type}')"> ${label}</label>`;

    let fields = '';
    if (n.type === 'question') {
        fields = `
            <label class="o-wf-field"><span>Short title (optional)</span>
                <input class="o-wf-input" maxlength="120" value="${escHtml(n.q.title)}" placeholder="e.g. Family history" oninput="hemeStep.node.q.title = this.value"></label>
            <label class="o-wf-field"><span>Question</span>
                <input class="o-wf-input" maxlength="500" value="${escHtml(n.q.prompt)}" placeholder="A Yes/No question" oninput="hemeStep.node.q.prompt = this.value"></label>
            <label class="o-wf-field"><span>Criteria listed above the question (optional, one per line)</span>
                <textarea class="o-wf-input" rows="3" oninput="hemeStep.node.q.criteria = this.value.split('\\n').map(s => s.trim()).filter(Boolean)">${escHtml(n.q.criteria.join('\n'))}</textarea></label>
            <label class="o-wf-field"><span>Note shown under the question (optional)</span>
                <input class="o-wf-input" maxlength="1000" value="${escHtml(n.q.note)}" oninput="hemeStep.node.q.note = this.value"></label>
            ${hemeStep.original.type !== 'question' ? '<p class="o-wf-foot">Both answers lead to “Testing not required” until you edit them in the tree.</p>' : ''}`;
    } else if (n.type === 'panel') {
        fields = `
            <label class="o-wf-field"><span>Panel</span>
                <input class="o-wf-input" maxlength="200" list="hwfPanelOptions" value="${escHtml(n.panel)}" placeholder="Choose or type a panel name" oninput="hemeStep.node.panel = this.value"></label>
            <label class="o-wf-field"><span>Details (optional, e.g. genes to add to a custom panel)</span>
                <input class="o-wf-input" maxlength="300" value="${escHtml(n.detail)}" oninput="hemeStep.node.detail = this.value"></label>`;
    } else if (n.type === 'judgement') {
        fields = `
            <label class="o-wf-field"><span>Explanation (optional)</span>
                <textarea class="o-wf-input" rows="3" maxlength="1000" oninput="hemeStep.node.text = this.value">${escHtml(n.text)}</textarea></label>`;
    }

    overlay.innerHTML = `
        <div class="o-modal" role="dialog" aria-modal="true" aria-labelledby="hwfStepTitle">
            <div class="o-modal-head">
                <div class="o-modal-title" id="hwfStepTitle">${escHtml(dx.label)} — ${hemeStep.path ? 'edit step' : 'first step'}</div>
                <button class="o-modal-close" onclick="closeHemeStep()" aria-label="Close">×</button>
            </div>
            <div class="o-modal-body">
                <div class="o-crit-label">This step is</div>
                ${radio('question', 'A Yes/No question')}
                ${radio('panel', 'Testing recommended — a panel')}
                ${radio('none', 'Testing not required')}
                ${radio('judgement', 'Refer to clinical judgement')}
                <div style="margin-top:14px;">${fields}</div>
                ${hemeStep.errors.length ? `<div class="o-wf-err"><ul>${hemeStep.errors.map(e => `<li>${escHtml(e)}</li>`).join('')}</ul></div>` : ''}
            </div>
            <div class="o-modal-foot">
                <div></div>
                <div>
                    <button class="o-btn o-btn-secondary" onclick="closeHemeStep()">Cancel</button>
                    <button class="o-btn" onclick="hemeStepDone()">Done</button>
                </div>
            </div>
        </div>`;
}

function hemeStepDone() {
    const { dxIdx, path, node } = hemeStep;
    const errors = [];
    if (node.type === 'question' && !node.q.prompt.trim()) errors.push('Enter the question.');
    if (node.type === 'panel' && !node.panel.trim()) errors.push('Enter or choose a panel.');
    if (errors.length) { hemeStep.errors = errors; return renderHemeStep(); }
    const dx = hemeDraft().diagnoses[dxIdx];
    dx.tree = hemeSetNode(dx.tree, path, node);
    closeHemeStep();
    renderHemeTree();
}

// ── Register and start ──

registerWorkflowKind('heme', {
    original: originalHemeWorkflow,
    originalName: ORIGINAL_HEME_NAME,
    validate: validateHemeWorkflow,
    differences: hemeWorkflowDifferences,
    storeKey: HEME_WORKFLOW_STORE_KEY,
    fileSuffix: '.octane-heme-workflow.json',
    sectionName: 'Hematologic Malignancies section',
    runName: 'Run a case',
    ids: { bar: 'hwfBar', file: 'hwfFileInput' },
    renderTab: () => renderHemeTab(),
    renderTree: () => renderHemeTree(),
    refreshResults: () => refreshHemeResults()
});

// Workflow text is user-supplied, so the HHM screen gets it escaped
hhmViews.local = {
    ids: { dx: 'lhhmDx', questions: 'lhhmQuestions', result: 'lhhmResult', print: 'lhhmPrintSummary', notes: 'lhhmNotes' },
    state: { dx: '', answers: {}, features: {}, specimen: {} },
    diagnoses: () => [
        ...WF.heme.state.active.diagnoses.map(d => ({ key: d.key, label: escHtml(d.label) })),
        { key: 'unaffected', label: 'Unaffected individual or donor (no personal hematologic diagnosis)' }
    ],
    evaluate: (dx, answers) => evaluateHemeWorkflow(WF.heme.state.active, dx, answers),
    features: () => WF.heme.state.active.features.map(f => ({ key: f.key, label: escHtml(f.label), genes: f.genes.map(escHtml) })),
    unaffected: () => WF.heme.state.active.unaffected.map(escHtml),
    header: () => hemeWorkflowLabelHtml(WF.heme.state.active)
};

initHHM('local');
renderHemeTab();
