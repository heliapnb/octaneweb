// --- HEREDITARY HEMATOLOGIC MALIGNANCY (HHM) DATA ---
// Follows the HHM flowcharts (resources/HHM.pptx): one decision tree per diagnosis
// group, plus Box 2 (somatic findings), targeted history questions, guidance for
// unaffected individuals and donors, and items for the lab to confirm locally.

// Panel names. The deck's decision boxes give the IBMF panel as 195 genes and the
// comprehensive panel as 73 genes; its footnotes mention 196 and 76 — the
// decision-box values are used throughout so the tool never shows both.
const HHM_IBMF_GENES = 195;
const HHM_COMP_GENES = 73;
const HHM_IBMF = `IBMF panel (${HHM_IBMF_GENES} genes)`;
const HHM_COMP = `Comprehensive Cancer Panel (${HHM_COMP_GENES} genes)`;

const hhmDiagnoses = [
    { key: "myeloid",  label: "Bone marrow failure, or acute myeloid malignancy (AML, MDS)", fn: 2 },
    { key: "mpn",      label: "Myeloproliferative neoplasm (ET, PV, PMF, CMML)", fn: 3 },
    { key: "lymphoma", label: "Lymphoma (Hodgkin, non-Hodgkin)" },
    { key: "all",      label: "Acute lymphoblastic leukemia (ALL)" },
    { key: "otherLymphoid", label: "CLL, myeloma (other lymphoid)" },
    { key: "unaffected", label: "Unaffected individual or donor (no personal hematologic diagnosis)" }
];

const hhmFootnotes = {
    a: "Hematologic diagnosis: any myeloid malignancy, lymphoid malignancy, or bone marrow failure.",
    2: "AML excluding de novo AML with core binding factor t(8;21) or inv(16), and APL t(15;17).",
    3: "MPN includes ET, PV, PMF, CMML.",
    "*": `Confirm the ${HHM_COMP_GENES}-gene Comprehensive Cancer Panel covers the NSGC minimum myeloid gene list, IKZF1/PAX5/ETV6 (ALL) and POT1 (CLL/lymphoma with family melanoma, glioma or angiosarcoma); otherwise order a custom panel. See “Items to confirm locally”.`
};

// Personal triggers (BMF / acute myeloid malignancy flowchart)
const hhmPersonalTriggers = [
    "Cytogenetic abnormalities in chromosome 7",
    "Hypocellular bone marrow",
    "Persistent cytopenias or thrombocytopenia",
    "Immunodeficiency",
    "Pulmonary or hepatic fibrosis",
    "Mucocutaneous findings",
    "Congenital anomalies",
    "Inordinate toxicities from chemotherapy or radiation",
    "Multiple cancer diagnoses"
];

// Box 2 — somatic (bone marrow / blood NGS) findings: consider germline testing at any age
const hhmBox2 = [
    `P/LP variant in a predisposition gene (e.g. ANKRD26, CEBPA, DDX41, ETV6, GATA2, RUNX1, SAMD9/9L, TERC, TERT), especially if it persists in remission: order the ${HHM_IBMF}.`,
    "DDX41: two or more DDX41 variants can be presumed germline. Offer confirmation; if not confirmed, document possible germline origin.",
    "CEBPA: biallelic or N-terminal (5′) variant.",
    "High tumour mutational burden / hypermutated: MMR genes and MBD4 (CMMRD, Lynch, MBD4 deficiency).",
    "TP53: decide with an MDT including genetics, using age, personal and family history.",
    "Single LOF variant in MPL or CSF3R in MPN: interpret with phenotype (may be recessive carrier status).",
    "A negative somatic panel does not exclude HHM (misses deletions, intronic GATA2, ANKRD26 5′UTR, non-panel genes)."
];

const hhmUnaffectedGuidance = [
    "Known familial P/LP variant: offer targeted testing.",
    "Relative has a bone marrow variant suspicious for germline: confirm in the proband first where possible. If confirmation is not possible (e.g. DDX41), targeted testing can be offered from the somatic report after counselling.",
    "Offer panel testing (by family diagnoses) when a 1st-degree relative meets criteria but is unavailable, or there are ≥2 acute leukemias, MDS or BMF on the same side.",
    "Related HSCT donor candidates: offer testing for the familial variant. If transplant is urgent, test recipient and donors concurrently. Carriers are generally not used as donors when alternatives exist.",
    "Adult-onset genes (e.g. DDX41): testing of minors is generally deferred.",
    "If somatic reversion is suspected in the family (e.g. monosomy 7 in a young relative, cytopenias that resolved spontaneously), test unaffected relatives on skin, not blood."
];

const hhmConfirmLocally = [
    "Does the Comprehensive Cancer Panel include the NSGC minimum myeloid list (ANKRD26, CEBPA, DDX41, DKC1, ELANE, ERCC6L2, ETV6, GATA2, MBD4, MLH1, MSH2, MSH6, PMS2, RPS19, RTEL1, RUNX1, SAMD9, SAMD9L, SBDS, TERC, TERT, TINF2, TP53), the ALL genes IKZF1, PAX5 and ETV6, and POT1?",
    "Do the IBMF and comprehensive panels detect CNVs, deep intronic GATA2 and ANKRD26 5′UTR variants?"
];

const hhmReferences = [
    { text: "Stewart BL, Smith-Simmer K, et al. Risk assessment and genetic counseling for hematologic malignancies: practice resource of the National Society of Genetic Counselors. J Genet Couns. 2025;34:e1959.", url: "https://doi.org/10.1002/jgc4.1959" },
    { text: "Speight B, et al. Somatic and germline genetic testing pathways in haematological malignancies: best practice consensus guidelines (UKCGG, CanGene-CanVar, NHS England). Br J Haematol. 2026;208:1211-1222.", url: "https://doi.org/10.1111/bjh.70404" },
    { text: "Godley LA, DiNardo CD, Bolton K. Germline predisposition in hematologic malignancies: testing, management, and implications. ASCO Educ Book. 2024;44:e432218.", url: "https://doi.org/10.1200/EDBK_432218" },
    { text: "Clark A, et al. Management of patients with germline predisposition to haematological malignancies considered for allogeneic blood and marrow transplantation: best practice consensus guidelines (UKCGG, CanGene-CanVar, NHS England GLH Haematological Malignancies Working Group, BSBMTCT). Br J Haematol. 2023;201(1):35–44.", url: "https://doi.org/10.1111/bjh.18682" },
    { text: "Park M. Overview of inherited bone marrow failure syndromes. Blood Res. 2022;57:S49-S54.", url: "https://doi.org/10.5045/br.2022.2022012" }
];

// --- Decision trees ---
// Each node is { q, yes, no }; a leaf is an outcome key in hhmOutcomes.

const HQ = {
    famShared: { key: "famShared", title: "Family history",
        prompt: "Is there a family history of a shared clinical presentation / hematologic diagnosis in a 1st/2nd-degree relative, or at least two relatives on the same side with any hematologic diagnosis?",
        note: hhmFootnotes.a },
    famAny: { key: "famAny", title: "Family history",
        prompt: "Is there a family history of a hematologic diagnosis in a 1st/2nd-degree relative, or in two or more relatives on the same side?",
        note: hhmFootnotes.a },
    under50: { key: "under50", title: "Personal history",
        prompt: "Was the bone marrow failure or acute myeloid malignancy diagnosed before age 50?" },
    trigger: { key: "trigger", title: "Personal or somatic trigger",
        criteria: [...hhmPersonalTriggers, "A Box 2 somatic finding (see Box 2 below)"],
        prompt: "Is any of the personal triggers above, or a Box 2 somatic finding, present?" },
    nonCanonical: { key: "nonCanonical", title: "Somatic findings",
        prompt: "Is there a non-canonical JAK2, MPL, or SH2B3 variant?" },
    lymphomaRelatives: { key: "lymphomaRelatives", title: "Family history",
        prompt: "Do the hematologic diagnoses in the family include at least two 1st/2nd-degree relatives with lymphoma?" },
    immunodeficiency: { key: "immunodeficiency", title: "Personal history",
        prompt: "Does the patient have a personal history of immunodeficiency / recurrent infections?" },
    hypodiploidOrImmuno: { key: "hypodiploidOrImmuno", title: "Personal history",
        prompt: "Does the patient have a personal history of hypodiploid ALL or immunodeficiency?" }
};

const hhmOutcomes = {
    ibmf:         { panel: HHM_IBMF },
    mpnCustom:    { panel: "Custom panel", detail: `MPN genes + ${HHM_COMP}` },
    comp:         { panel: HHM_COMP, star: true },
    lymphCustom:  { panel: "Custom panel", detail: `Lymphoma genes + ${HHM_COMP}`, star: true },
    immunoCustom: { panel: "Custom panel", detail: `Immunodeficiency genes + ${HHM_COMP}`, star: true },
    allCustom:    { panel: "Custom panel", detail: `ALL + immunodeficiency genes + ${HHM_COMP}`, star: true },
    none:         { notRequired: true }
};

const hhmTrees = {
    myeloid: { q: HQ.famShared, yes: "ibmf",
               no: { q: HQ.under50, yes: "ibmf",
                     no: { q: HQ.trigger, yes: "ibmf", no: "none" } } },
    mpn: { q: HQ.famAny, yes: "mpnCustom",
           no: { q: HQ.nonCanonical, yes: "mpnCustom", no: "none" } },
    lymphoma: { q: HQ.famAny,
                yes: { q: HQ.lymphomaRelatives, yes: "lymphCustom", no: "comp" },
                no: { q: HQ.immunodeficiency, yes: "immunoCustom", no: "none" } },
    all: { q: HQ.famAny, yes: "comp",
           no: { q: HQ.hypodiploidOrImmuno, yes: "allCustom", no: "none" } },
    otherLymphoid: { q: HQ.famAny, yes: "comp", no: "none" }
};

// Targeted personal and family history questions. Checking one lists its
// associated genes/syndromes with the recommendation (some have none — they flag
// the history for genetics review).
const hhmFeatures = [
    { key: "bleeding",   label: "Easy bleeding or bruising / lifelong thrombocytopenia", genes: ["RUNX1", "ETV6", "ANKRD26"] },
    { key: "infection",  label: "Recurrent or persistent infections / immunodeficiency", genes: ["GATA2", "IKZF1", "WAS", "SH2D1A", "Bloom syndrome", "A-T"] },
    { key: "hearing",    label: "Hearing loss", genes: ["GATA2", "MECOM"] },
    { key: "skin",       label: "Skin or hair findings (pigment changes, eczema, early greying, nail dysplasia)", genes: ["Telomere biology disorders", "Fanconi anemia", "CMMRD"] },
    { key: "congenital", label: "Congenital anomalies", genes: ["Fanconi anemia", "Diamond-Blackfan anemia", "Shwachman-Diamond syndrome", "RASopathies"] },
    { key: "fibrosis",   label: "Pulmonary fibrosis or liver disease (self or family)", genes: ["Telomere biology disorders"] },
    { key: "cytopenias", label: "Persistent or unexplained cytopenias, macrocytosis, past transfusions, or cytopenias that resolved on their own", genes: [] },
    { key: "priorCancer", label: "Prior cancer, multiple primaries, or excess chemotherapy/radiation toxicity", genes: ["LFS", "Fanconi anemia", "Telomere biology disorders"] },
    { key: "familySolid", label: "Family solid tumours: early-onset / LFS pattern; melanoma, glioma, cardiac angiosarcoma; colorectal or brain tumours", genes: ["LFS", "POT1", "CMMRD/Lynch"] },
    { key: "consanguinity", label: "Consanguinity; adoption or limited family history", genes: [] },
    { key: "ddx41",      label: "DDX41 pattern: older male, hypocellular marrow, normal karyotype, earlier cytopenias (family history often absent)", genes: ["DDX41"] }
];

// Specimen-type recommendation scenarios (shown for all cases).
const hhmSpecimenScenarios = [
    { key: "skin_allo",      label: "Patient had an allogeneic (donor) stem cell transplant", specimen: "skin" },
    { key: "skin_ooc",       label: "Active leukemia (AML/MDS, ALL), MPN, or bone marrow failure (BMF) — testing performed out of country (OOC)", specimen: "skin" },
    { key: "skin_lymph4",    label: "Active lymphoid malignancy, stage IV with bone marrow involvement", specimen: "skin" },
    { key: "buccal_lymph",   label: "Active lymphoma (stage I, II, III) — testing performed out of country (OOC)", specimen: "buccal" },
    { key: "blood_remission", label: "Hematologic malignancy now in remission", specimen: "blood" },
    { key: "blood_chronic",  label: "Chronic leukemia, myeloma, or other hematologic disorder (e.g. MGUS, lymphocytosis) — testing performed in Ontario (ON)", specimen: "blood" },
    { key: "blood_auto",     label: "Patient had an autologous stem cell transplant", specimen: "blood" }
];

const hhmSpecimenOutput = {
    skin:   { name: "Skin biopsy (cultured fibroblasts)", counsel: false },
    buccal: { name: "Buccal swab", counsel: true },
    blood:  { name: "Peripheral blood", counsel: true }
};

const HHM_SPECIMEN_COUNSEL = "Counsel the patient that testing may need to be repeated on a skin biopsy.";

// Specimen priority: skin biopsy is the most definitive, then buccal, then blood.
// If any skin or buccal scenario applies, it is preferred over blood even when
// blood scenarios are also present.
const HHM_SPECIMEN_PRIORITY = ["skin", "buccal", "blood"];

// selected = { scenarioKey: true, ... } → { type, name, counsel, overridden }
function computeHHMSpecimen(selected) {
    const types = new Set();
    hhmSpecimenScenarios.forEach(sc => { if (selected[sc.key]) types.add(sc.specimen); });
    if (!types.size) return null;
    const type = HHM_SPECIMEN_PRIORITY.find(t => types.has(t));
    const out = hhmSpecimenOutput[type];
    return {
        type,
        name: out.name,
        counsel: out.counsel,
        // true when a lower-priority scenario was also selected but superseded
        overridden: types.size > 1
    };
}


// --- HHM LOGIC (pure, no DOM) ---

// Walk the diagnosis's decision tree with the answers given so far. Returns the
// questions on the path, in order, and the outcome (null while one is unanswered).
function evaluateHHM(dxKey, answers) {
    const questions = [];
    let node = hhmTrees[dxKey];
    if (!node) return { questions, outcome: null };
    while (typeof node === "object") {
        questions.push(node.q);
        const ans = answers[node.q.key];
        if (ans !== "yes" && ans !== "no") return { questions, outcome: null };
        node = node[ans];
    }
    return { questions, outcome: hhmOutcomes[node] };
}
