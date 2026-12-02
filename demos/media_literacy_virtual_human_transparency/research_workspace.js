/* Standalone research workspace; evidence computations belong exclusively to Evidence Engine. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const engine = globalThis.LEOResearchEvidenceEngine;
  let dataset, identityContext, session, busy = false;
  const show = (id, yes) => { $(id).hidden = !yes; };
  const element = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
  const add = (parent, tag, text) => { const n = element(tag, text); parent.append(n); return n; };
  const details = (parent, title, data) => { const d = add(parent, 'details', ''); add(d, 'summary', title); add(d, 'pre', JSON.stringify(data, null, 2)); return d; };
  const assessment = form => { const f = new FormData(form); return {credibility: Number(f.get('credibility')), confidence: Number(f.get('confidence')), reasoning: String(f.get('reasoning'))}; };
  const metric = n => Number.isFinite(n) ? String(Number(n.toFixed(6))) : 'Unavailable';
  const changeLabel = n => !Number.isFinite(n) ? 'Change: Unavailable' : n === 0 ? 'No change: 0%' : n > 0 ? 'Decrease: ' + metric(n) + '%' : 'Increase: ' + metric(-n) + '%';
  function stateView(parent, state) {
    add(parent, 'h3', 'Claim comparisons (local descriptive labels)');
    const ul = add(parent, 'ul', '');
    state.claim_comparisons.forEach(c => add(ul, 'li', `${c.claim_id}: ${c.descriptive_comparison} | Evidence: ${c.evidence_ids.join(', ') || 'none'}`));
    add(parent, 'h3', 'Computed observations');
    const list = add(parent, 'ul', '');
    state.observations.forEach(o => { add(list, 'li', `${o.rule}: ${metric(o.before)} → ${metric(o.after)} ${o.unit}; ${changeLabel(o.reduction_percent)}; evidence ${o.evidence_ids.join(', ')}${o.panel_continuity_state ? '; continuity: ' + o.panel_continuity_state : ''}${o.evidence_comparability ? '; comparability: ' + o.evidence_comparability + '; ' + o.calculation_status : ''}${o.limitation ? '; ' + o.limitation : ''}`); });
    for (const [title, rows] of [['Uncertainty and missing knowledge', state.gaps], ['Unresolved conflicts', state.conflicts], ['Corrections', state.corrections]]) {
      add(parent, 'h3', title); if (!rows.length) add(parent, 'p', 'None recorded in this state.');
      else rows.forEach(r => details(parent, r.reason || r.field || title, r));
    }
    add(parent, 'h3', 'Released evidence: provenance, lineage and original data');
    state.provenance.forEach(p => {const e = dataset.evidence.find(x => x.id === p.evidence_id); details(parent, `${e.id} — ${e.title} | ${p.integrity}`, {origin:p.origin, derived_from:p.derived_from, object_sha256:p.object_sha256, external_authentication:p.external_authentication, data:e.data});});
    details(parent, 'Complete system state and limitations', state);
  }
  function render() {
    const snap = session.snapshot(), stage = snap.stage;
    show('initial', stage === 'exposure'); show('review', stage !== 'exposure');
    $('reveal').hidden = stage !== 'assessed';
    show('collaborative', stage === 'reviewed'); show('additional', stage === 'collaborative');
    show('reassessment', stage === 'additional'); show('export', stage === 'complete');
    show('history-section', stage !== 'exposure');
    $('status').textContent = `Scenario ${snap.scenario_id} | Session stage: ${stage}`;
    $('presenter').textContent = `Declared presenter: ${snap.presenter_type_declared === 'human' ? 'Human' : 'Virtual human'} (text-only simulation, not authenticated)`;
    $('message').textContent = snap.history[0].message; show('message', true);
    const states = snap.history.filter(e => e.kind === 'system_evidence_state');
    $('state').replaceChildren(); if (states.length) stateView($('state'), states.at(-1).state);
    $('history').replaceChildren();
    snap.history.forEach(e => { const title = `${e.sequence}. ${e.kind}${e.trigger_evidence_id ? ' — ' + e.trigger_evidence_id : ''}`; details($('history'), title, e); });
    if(stage === 'complete') {
      const a = snap.history.find(e => e.kind === 'initial_human_assessment').assessment, b = snap.history.find(e => e.kind === 'subsequent_human_assessment').assessment;
      $('comparison').replaceChildren(); add($('comparison'), 'h3', 'Self-reported change');
      add($('comparison'), 'p', `Credibility: ${a.credibility} → ${b.credibility}; confidence: ${a.confidence} → ${b.confidence}.`);
      details($('comparison'), 'Initial and revised reasoning', {initial:a, subsequent:b});
    }
  }
  async function action(fn) {if (busy) return; busy = true; try {await fn();} catch(err) {$('status').textContent = 'STOP: ' + err.message; } finally {busy = false;}}
  function bindForm(id, fn) {$(id).addEventListener('submit', e => {e.preventDefault(); action(() => {fn(e.currentTarget || $(id)); render();});});}
  $('start').addEventListener('click', () => action(async () => {if(session) return; session = await engine.createSession(dataset, $('scenario').value, identityContext); $('scenario').disabled = true; $('start').disabled = true; render();}));
  bindForm('initial-form', f => session.initialAssessment(assessment(f)));
  $('reveal').addEventListener('click', () => action(() => {session.review(); render();}));
  bindForm('note-form', f => session.collaborativeReview(String(new FormData(f).get('reasoning'))));
  $('advance').addEventListener('click', () => action(() => {session.additionalEvidence(); render();}));
  bindForm('final-form', f => session.reassess(assessment(f)));
  $('download').addEventListener('click', () => action(() => {const p = session.exportPackage(); const url = URL.createObjectURL(new Blob([JSON.stringify(p,null,2)+'\n'], {type:'application/json'})); const a = document.createElement('a'); a.href=url; a.download=`LEO-research-session-${p.scenario.id}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);}));
  $('restart').addEventListener('click', () => {if (confirm('Discard the current in-memory session? Download it first if needed.')) location.reload();});
  action(async () => {if (!engine) throw new Error('Evidence Engine unavailable'); if (!globalThis.crypto?.subtle) throw new Error('Use HTTPS or a localhost HTTP server'); const r = await fetch('research_scenarios.json', {cache:'no-store'}); if(!r.ok) throw new Error('Dataset unavailable: HTTP '+r.status); const raw = await r.text(); if(await engine.sha256(raw) !== '3592c9a18759431191b665f73928956ff9258ba4feacdf7cc11e9c8361e99e71') throw new Error('Dataset file hash mismatch'); if(engine.engine_version !== '0.1.4') throw new Error('Engine version mismatch'); const tag = document.querySelector('script[src="evidence_engine.js"]'); if(!tag || tag.integrity !== 'sha256-Rq1xWicydV/mBv695X9MkmHSVj2ovrEi7rSMa8DaH2Q=') throw new Error('Engine SRI declaration mismatch'); dataset = await engine.validate(JSON.parse(raw)); identityContext = Object.freeze({raw_dataset:raw,dataset_sha256:'3592c9a18759431191b665f73928956ff9258ba4feacdf7cc11e9c8361e99e71',engine_sha256:'46ad715a2732755fe606febde57f4c9261d2563da8beb122eeb48c6bc0da1f64',identity_basis:'BROWSER_SRI_HOST_DECLARATION'}); $('start').disabled=false; $('status').textContent='Dataset file and evidence hashes verified. Select a scenario.';});
})();
