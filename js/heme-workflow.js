// --- LOCAL HEMATOLOGIC WORKFLOW (pure, no DOM) ---
// An editable copy of the HHM flowcharts (hematologic.js), used by the hematologic
// Local Workflow tab. Each diagnosis group has its own Yes/No tree. Every step is
// either a question, whose Yes and No each lead to another step, or a result: a
// panel, testing not required, or refer to clinical judgement. Because a tree can
// only branch forward and every branch ends in a result, any edited tree is complete.
//
// The original Hematologic tab never reads a workflow; it keeps using evaluateHHM.
// Shared helpers (escHtml, cloneData, shortHash, read/writeWorkflowStore) live in
// workflow.js.

const HEME_WORKFLOW_FORMAT = 'octane-heme-workflow';
const HEME_WORKFLOW_SCHEMA = 1;
const ORIGINAL_HEME_NAME = 'Original OCTANE hematologic workflow';
const HEME_WORKFLOW_STORE_KEY = 'octane.localHemeWorkflows.v1';

// Panel names offered in the editor (any other name can be typed)
const hemePanelChoices = [HHM_IBMF, HHM_COMP, 'Custom panel'];

// --- the built-in flowcharts as a workflow ---

function hemeTreeFromOriginal(node) {
    if (typeof node === 'string') {
        const o = hhmOutcomes[node];
        return o.notRequired ? { type: 'none' } : { type: 'panel', panel: o.panel, detail: o.detail || '' };
    }
    return {
        type: 'question',
        q: { title: node.q.title, prompt: node.q.prompt, criteria: (node.q.criteria || []).slice(), note: node.q.note || '' },
        yes: hemeTreeFromOriginal(node.yes),
        no: hemeTreeFromOriginal(node.no)
    };
}

function originalHemeWorkflow() {
    return {
        format: HEME_WORKFLOW_FORMAT,
        schema: HEME_WORKFLOW_SCHEMA,
        name: ORIGINAL_HEME_NAME,
        edited: null,
        diagnoses: hhmDiagnoses.filter(d => d.key !== 'unaffected')
            .map(d => ({ key: d.key, label: d.label, tree: hemeTreeFromOriginal(hhmTrees[d.key]) })),
        features: hhmFeatures.map(f => ({ key: f.key, label: f.label, genes: f.genes.slice() })),
        unaffected: hhmUnaffectedGuidance.slice()
    };
}

// --- evaluation (same question and outcome shapes as evaluateHHM) ---

function hemeOutcome(leaf) {
    if (leaf.type === 'none') return { notRequired: true };
    if (leaf.type === 'judgement') return { judgement: true, text: escHtml(leaf.text || '') };
    // The comprehensive-panel footnote stays with the built-in results that carry it
    const builtIn = Object.values(hhmOutcomes).find(o => o.panel === leaf.panel && (o.detail || '') === leaf.detail);
    return { panel: escHtml(leaf.panel), detail: leaf.detail ? escHtml(leaf.detail) : undefined, star: !!builtIn?.star };
}

function evaluateHemeWorkflow(wf, dxKey, answers) {
    const questions = [];
    const dx = wf.diagnoses.find(d => d.key === dxKey);
    if (!dx) return { questions, outcome: null };
    let node = dx.tree, path = '';
    while (node.type === 'question') {
        // The key changes with the question's place and wording, so an answer never
        // carries over to a different question after the workflow is edited
        const q = {
            key: `${dxKey}.${path || 'r'}.${shortHash(node.q.prompt)}`,
            title: escHtml(node.q.title || 'Question'),
            prompt: escHtml(node.q.prompt)
        };
        if (node.q.criteria.length) q.criteria = node.q.criteria.map(escHtml);
        if (node.q.note) q.note = escHtml(node.q.note);
        questions.push(q);
        const ans = answers[q.key];
        if (ans !== 'yes' && ans !== 'no') return { questions, outcome: null };
        node = node[ans];
        path += ans[0];
    }
    return { questions, outcome: hemeOutcome(node) };
}

// --- tree helpers (paths are strings of 'y'/'n' from the first step) ---

const hemeNodeAt = (tree, path) => [...path].reduce((n, c) => n[c === 'y' ? 'yes' : 'no'], tree);

function hemeSetNode(tree, path, node) {
    if (!path) return node;
    const parent = hemeNodeAt(tree, path.slice(0, -1));
    parent[path.endsWith('y') ? 'yes' : 'no'] = node;
    return tree;
}

function describeHemeLeaf(n) {
    if (n.type === 'none') return 'testing not required';
    if (n.type === 'judgement') return 'refer to clinical judgement';
    if (n.type === 'panel') return n.panel + (n.detail ? `: ${n.detail}` : '');
    return `the question “${n.q.title || n.q.prompt}”`;
}

// --- comparison with the built-in flowcharts (plain sentences, unescaped) ---

function hemeWorkflowDifferences(wf) {
    const orig = originalHemeWorkflow();
    const diffs = [];

    function compareTree(a, b, trail, label) {
        const at = trail.length ? `after ${trail.join(' → ')}` : 'first step';
        if (a.type === 'question' && b.type === 'question') {
            if (JSON.stringify(a.q) !== JSON.stringify(b.q)) diffs.push(`${label}, ${at}: question “${b.q.title || b.q.prompt}” changed.`);
            compareTree(a.yes, b.yes, [...trail, `“${b.q.title || 'Question'}” Yes`], label);
            compareTree(a.no, b.no, [...trail, `“${b.q.title || 'Question'}” No`], label);
        } else if (JSON.stringify(a) !== JSON.stringify(b)) {
            diffs.push(`${label}, ${at}: ${describeHemeLeaf(a)} changed to ${describeHemeLeaf(b)}.`);
        }
    }

    orig.diagnoses.forEach(o => {
        const d = wf.diagnoses.find(x => x.key === o.key);
        if (!d) { diffs.push(`${o.label} removed.`); return; }
        if (d.label !== o.label) diffs.push(`“${o.label}” renamed to “${d.label}”.`);
        compareTree(o.tree, d.tree, [], d.label);
    });
    wf.diagnoses.filter(d => !orig.diagnoses.some(o => o.key === d.key))
        .forEach(d => diffs.push(`${d.label} added.`));

    orig.features.forEach(o => {
        const f = wf.features.find(x => x.key === o.key);
        if (!f) diffs.push(`Targeted history finding removed: ${o.label}.`);
        else if (JSON.stringify(f) !== JSON.stringify(o)) diffs.push(`Targeted history finding changed: ${f.label}.`);
    });
    wf.features.filter(f => !orig.features.some(o => o.key === f.key))
        .forEach(f => diffs.push(`Targeted history finding added: ${f.label}.`));

    if (JSON.stringify(wf.unaffected) !== JSON.stringify(orig.unaffected)) diffs.push('Guidance for unaffected individuals and donors changed.');
    return diffs;
}

// --- validation (files, browser storage, and Apply) ---

function validateHemeWorkflow(obj) {
    const errors = [];
    const err = m => { if (errors.length < 12) errors.push(m); };
    const str = (v, max, label, required) => {
        if (v === undefined || v === null) v = '';
        if (typeof v !== 'string') { err(`${label} must be text.`); return ''; }
        v = v.trim();
        if (required && !v) err(`${label} is required.`);
        if (v.length > max) err(`${label} is too long (maximum ${max} characters).`);
        return v;
    };
    const strList = (v, maxItems, maxLen, label) => {
        if (v === undefined) return [];
        if (!Array.isArray(v)) { err(`${label} must be a list.`); return []; }
        if (v.length > maxItems) err(`${label}: too many entries (maximum ${maxItems}).`);
        return v.slice(0, maxItems).map((s, i) => str(s, maxLen, `${label} ${i + 1}`, true)).filter(Boolean);
    };

    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['This is not a workflow file.'] };
    if (obj.format !== HEME_WORKFLOW_FORMAT) return { ok: false, errors: ['This is not an OCTANE hematologic workflow file.'] };
    if (obj.schema !== HEME_WORKFLOW_SCHEMA) return { ok: false, errors: ['This workflow file was made by a different version of the tool.'] };

    let nodes = 0;
    function tree(n, label, depth) {
        if (++nodes > 400) { err('The workflow has too many steps.'); return { type: 'none' }; }
        if (!n || typeof n !== 'object') { err(`${label}: a step is missing.`); return { type: 'none' }; }
        if (n.type === 'none') return { type: 'none' };
        if (n.type === 'judgement') return { type: 'judgement', text: str(n.text, 1000, `${label}: clinical judgement text`, false) };
        if (n.type === 'panel') return {
            type: 'panel',
            panel: str(n.panel, 200, `${label}: panel name`, true),
            detail: str(n.detail, 300, `${label}: panel details`, false)
        };
        if (n.type !== 'question') { err(`${label}: unknown step type.`); return { type: 'none' }; }
        if (depth >= 12) { err(`${label}: too many questions in a row (maximum 12).`); return { type: 'none' }; }
        const q = n.q || {};
        return {
            type: 'question',
            q: {
                title: str(q.title, 120, `${label}: question title`, false),
                prompt: str(q.prompt, 500, `${label}: question`, true),
                criteria: strList(q.criteria, 20, 500, `${label}: criterion`),
                note: str(q.note, 1000, `${label}: note`, false)
            },
            yes: tree(n.yes, label, depth + 1),
            no: tree(n.no, label, depth + 1)
        };
    }

    const wf = {
        format: HEME_WORKFLOW_FORMAT,
        schema: HEME_WORKFLOW_SCHEMA,
        name: str(obj.name, 120, 'Workflow name', true),
        edited: typeof obj.edited === 'string' && !isNaN(Date.parse(obj.edited)) ? obj.edited : null,
        diagnoses: [],
        features: [],
        unaffected: strList(obj.unaffected, 30, 1000, 'Unaffected guidance')
    };

    const dxKeys = new Set();
    if (!Array.isArray(obj.diagnoses) || !obj.diagnoses.length) err('The workflow needs at least one diagnosis.');
    else if (obj.diagnoses.length > 20) err('The workflow has too many diagnoses (maximum 20).');
    else obj.diagnoses.forEach((d, i) => {
        const label = str(d?.label, 150, `Diagnosis ${i + 1} name`, true) || `Diagnosis ${i + 1}`;
        const key = typeof d?.key === 'string' ? d.key : '';
        if (!/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(key) || key === 'unaffected' || dxKeys.has(key)) { err(`${label}: invalid or repeated identifier.`); return; }
        dxKeys.add(key);
        wf.diagnoses.push({ key, label, tree: tree(d.tree, label, 0) });
    });

    const fKeys = new Set();
    if (obj.features !== undefined && !Array.isArray(obj.features)) err('Targeted history findings must be a list.');
    else (obj.features || []).slice(0, 40).forEach((f, i) => {
        const label = str(f?.label, 300, `Targeted history finding ${i + 1}`, true);
        const key = typeof f?.key === 'string' ? f.key : '';
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(key) || fKeys.has(key)) { err(`Targeted history finding ${i + 1}: invalid or repeated identifier.`); return; }
        fKeys.add(key);
        wf.features.push({ key, label, genes: strList(f.genes, 30, 80, `${label || 'Finding'} gene`) });
    });

    return errors.length ? { ok: false, errors } : { ok: true, errors: [], workflow: wf };
}
