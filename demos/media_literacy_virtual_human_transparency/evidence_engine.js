/* LEO research demonstrator v0.1.4: standalone reference implementation.
 * Synthetic data only. No canonical runtime connection or authority to act. */
(function (root) {
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  const require = (ok, message) => { if (!ok) throw new Error(message); };
  const freeze = x => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };
  const canonical = x => {
    if (x === null || typeof x === 'boolean' || typeof x === 'string') return JSON.stringify(x);
    if (typeof x === 'number') { require(Number.isSafeInteger(x), 'Only safe integer input numbers supported'); return JSON.stringify(x); }
    if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
    require(x && typeof x === 'object', 'Invalid JSON value');
    return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
  };
  async function sha256(text) {
    const crypto = globalThis.crypto;
    require(crypto && crypto.subtle, 'Web Crypto unavailable; use HTTPS or localhost');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('');
  }
  const unique = a => Array.isArray(a) && new Set(a).size === a.length;
  const integer = (x, min) => Number.isSafeInteger(x) && x >= min;
  const same = (a,b) => canonical(a) === canonical(b);
  const IDS = ['EV-001','EV-002','EV-003','EV-004','EV-005','EV-006','EV-007','EV-008'];
  const ENGINE_VERSION = '0.1.4';
  const RULE_VERSION = '1.0';
  const EXECUTION_BOUNDARY = freeze({runtime:'STANDALONE_REFERENCE_IMPLEMENTATION',human_review_required:true,autonomous_enforcement:false,external_authentication:false,canonical_memory_mutation:false,execution_attestation:false});
  const CLAIMS = ['CL-AGGREGATE','CL-PER-HOUSEHOLD','CL-CAUSAL'];
  async function validate(input) {
    const d = clone(input);
    require(d.schema_version === '0.1.4' && d.dataset_id === 'LEO-MEDIA-LITERACY-SYNTHETIC-001' && d.classification === 'SYNTHETIC_NON_PRODUCTION', 'Unsupported dataset');
    require(Array.isArray(d.evidence) && same(d.evidence.map(e=>e.id).sort(), IDS), 'Invalid evidence IDs');
    require(Array.isArray(d.claims) && same(d.claims.map(c=>c.id).sort(), [...CLAIMS].sort()), 'Invalid claims');
    const by = Object.fromEntries(d.evidence.map(e=>[e.id,e]));
    const claims = Object.fromEntries(d.claims.map(c=>[c.id,c]));
    for (const e of d.evidence) {
      const {object_sha256, ...body} = e;
      require(typeof object_sha256 === 'string' && await sha256(canonical(body)) === object_sha256, 'Evidence hash mismatch: '+e.id);
      require(e.origin && e.origin.status === 'DECLARED_SYNTHETIC' && e.origin.authentication === 'NOT_PERFORMED' && typeof e.origin.source_id === 'string' && e.origin.source_id.trim(), 'Invalid origin: '+e.id);
      require(unique(e.derived_from) && e.derived_from.every(id=>IDS.includes(id)), 'Invalid lineage: '+e.id);
    }
    const visit = (id, stack) => { require(!stack.includes(id), 'Cyclic lineage'); by[id].derived_from.forEach(p=>visit(p,[...stack,id])); };
    IDS.forEach(id=>visit(id,[]));
    require(same(by['EV-001'].data.claims, CLAIMS) && typeof by['EV-001'].data.text === 'string', 'Invalid message links');
    for (const id of ['EV-002','EV-008']) {
      const x=by[id].data;
      require(x.unit==='m3' && Array.isArray(x.periods) && x.periods.length===2 && x.periods[0].id==='before' && x.periods[1].id==='after' && integer(x.periods[0].total,1) && integer(x.periods[1].total,0), 'Invalid meter data: '+id);
    }
    for (const id of ['EV-003','EV-005']) {
      const x=by[id].data;
      require(integer(x.before_households,1)&&integer(x.after_households,1)&&(x.same_households===true||x.same_households===false||x.same_households===null)&&Array.isArray(x.period_days)&&x.period_days.length===2&&x.period_days.every(n=>integer(n,1)), 'Invalid panel: '+id);
    }
    for (const id of ['EV-002','EV-003','EV-005','EV-008']) {
      const declarations=by[id].data.scope_declarations;
      if(declarations===undefined)continue;
      require(Array.isArray(declarations), 'Invalid scope declarations: '+id);
      for(const entry of declarations){
        require(entry && typeof entry==='object' && !Array.isArray(entry) && Object.keys(entry).length>0 && Object.keys(entry).every(k=>['period_ids','population_ids','measurement_scope'].includes(k)), 'Invalid scope declaration: '+id);
        for(const [key,value] of Object.entries(entry)){
          const token=x=>typeof x==='string' && x.trim().length>0;
          require(key==='measurement_scope'?token(value):Array.isArray(value)&&value.length===2&&value.every(token), 'Invalid scope value: '+id);
        }
      }
    }
    const correction=by['EV-006'].data;
    require(correction.applies_to==='EV-003' && correction.field==='same_households' && correction.reported_value===by['EV-003'].data.same_households && correction.revised_value===null && by['EV-006'].derived_from.includes(correction.applies_to), 'Invalid correction');
    const protocol=by['EV-004'].data;
    require(protocol.design==='uncontrolled_before_after' && protocol.comparison_group===false && protocol.random_assignment===false && protocol.weather_adjustment===false, 'Unsupported study design');
    require(by['EV-007'].data.message_id==='EV-001' && by['EV-007'].derived_from.includes('EV-001') && by['EV-007'].data.external_authentication===false, 'Invalid message provenance');
    require(by['EV-008'].data.scope_claim==='same municipality and periods as EV-002' && by['EV-008'].data.reconciliation_available===false, 'Unsupported conflict scope');
    require(claims['CL-AGGREGATE'].metric==='total_water_m3' && claims['CL-PER-HOUSEHOLD'].metric==='mean_water_m3_per_household' && claims['CL-CAUSAL'].relation==='initiative_caused_reduction', 'Unsupported claim semantics');
    for(const id of CLAIMS.slice(0,2)) require(integer(claims[id].claimed_reduction_percent,0)&&claims[id].claimed_reduction_percent<=100,'Invalid claimed reduction');
    require(Array.isArray(d.scenarios)&&same(d.scenarios.map(s=>s.id).sort(),['A','B','C','D']), 'Invalid scenarios');
    for(const s of d.scenarios){
      require(s.presentation_medium==='text_only' && s.presenter_type_declared===('AB'.includes(s.id)?'human':'virtual_human'),'Invalid presentation');
      require(Array.isArray(s.initial_evidence_ids)&&Array.isArray(s.additional_evidence_ids),'Invalid releases');
      const all=[...s.initial_evidence_ids,...s.additional_evidence_ids];
      require(unique(all)&&all.every(id=>IDS.includes(id)),'Invalid evidence release');
      const seen=new Set(); for(const id of all){require(by[id].derived_from.every(p=>seen.has(p)),'Parent not yet available');seen.add(id);}
      require(s.initial_evidence_ids.includes('EV-001'),'Message missing');
    }
    for(const [a,b] of [[0,2],[1,3]]) {const x=d.scenarios.find(s=>s.id==='ABCD'[a]),y=d.scenarios.find(s=>s.id==='ABCD'[b]);for(const k of ['initial_evidence_ids','additional_evidence_ids','design_condition']) require(same(x[k],y[k]),'Presenter pairing mismatch');}
    return freeze(d);
  }
  // These labels are local descriptive observations, not canonical LEO states.
  const percentage = (a,b) => 100*(a-b)/a;
  const near = (a,b) => Math.abs(a-b)<1e-9;
  function scopeDimension(meter,panel,key){
    const values=x=>[...new Set((x.scope_declarations||[]).filter(v=>Object.hasOwn(v,key)).map(v=>canonical(v[key])))];
    const a=values(meter),b=values(panel);
    if(a.length>1||b.length>1)return {status:'UNRESOLVED',reason:'Conflicting scope declarations'};
    if(!a.length||!b.length)return {status:'UNRESOLVED',reason:'Scope declaration unavailable'};
    return a[0]===b[0]?{status:'SUPPORTED',reason:'Matching synthetic scope declarations'}:{status:'INCOMPATIBLE',reason:'Different declared scope'};
  }
  function compute(d, released) {
    const es=d.evidence.filter(e=>released.includes(e.id));
    const by=Object.fromEntries(es.map(e=>[e.id,e.data]));
    const obs=[], gaps=[], conflicts=[], corrections=[];
    const add=(id,rule,refs,details)=>obs.push({id,rule,rule_id:rule,rule_version:RULE_VERSION,evidence_ids:refs,...details});
    const meters=['EV-002','EV-008'].filter(id=>by[id]);
    const panels=['EV-003','EV-005'].filter(id=>by[id]);
    const aggregates=meters.map(id=>{const [a,b]=by[id].periods.map(p=>p.total);return {id,before:a,after:b,reduction_percent:percentage(a,b)};});
    for(const m of aggregates)add('aggregate:'+m.id,'AGGREGATE_PERCENT_CHANGE',[m.id],{before:m.before,after:m.after,reduction_percent:m.reduction_percent,unit:'m3'});
    if(!meters.length)gaps.push({claim_id:'CL-AGGREGATE',reason:'Meter data unavailable'});
    for(let i=0;i<aggregates.length;i++)for(let j=i+1;j<aggregates.length;j++){const a=aggregates[i],b=aggregates[j];if(a.before!==b.before||a.after!==b.after)conflicts.push({id:'meter_scope_conflict',evidence_ids:[a.id,b.id],reason:'Sources claim comparable scope but report different totals; reconciliation unavailable.'});}
    if(by['EV-006']) corrections.push({evidence_ids:['EV-003','EV-006'],field:'same_households',original:by['EV-006'].reported_value,revised:by['EV-006'].revised_value,reason:by['EV-006'].reason});
    const means=[];
    for(const m of aggregates)for(const p of panels){const v=by[p],a=m.before/v.before_households,b=m.after/v.after_households;
      const corrected=by['EV-006']&&by['EV-006'].applies_to===p;
      const refs=[m.id,p,...(corrected?['EV-006']:[])];
      const comparable=v.period_days[0]===v.period_days[1];
      const continuity=corrected?by['EV-006'].revised_value:v.same_households;
      const continuityState=continuity===true?'DECLARED_CONTINUITY':continuity===false?'DECLARED_DISCONTINUITY':'CONTINUITY_NOT_ESTABLISHED';
      const temporal=scopeDimension(by[m.id],v,'period_ids');
      const population=scopeDimension(by[m.id],v,'population_ids');
      const measurement=scopeDimension(by[m.id],v,'measurement_scope');
      const dimensions=[temporal,population,measurement];
      const scopeStatus=dimensions.some(x=>x.status==='INCOMPATIBLE')?'INCOMPATIBLE':dimensions.every(x=>x.status==='SUPPORTED')?'SUPPORTED':'UNRESOLVED';
      const evidenceComparability=scopeStatus==='INCOMPATIBLE'||!comparable?'INCOMPATIBLE':scopeStatus==='SUPPORTED'&&continuity===true?'SUPPORTED':'UNRESOLVED';
      for(const [dimension,result] of Object.entries({temporal_compatibility:temporal,population_compatibility:population,measurement_scope_compatibility:measurement})){
        if(result.status!=='SUPPORTED')gaps.push({claim_id:'CL-PER-HOUSEHOLD',dimension,status:result.status,reason:result.reason,evidence_ids:refs});
      }
      const row={mathematical_computability:true,temporal_compatibility:temporal,population_compatibility:population,measurement_scope_compatibility:measurement,source_scope_compatibility:scopeStatus,evidence_comparability:evidenceComparability,calculation_status:evidenceComparability==='SUPPORTED'?'DESCRIPTIVE_OBSERVATION':'CONDITIONAL_CALCULATION',before:a,after:b,reduction_percent:percentage(a,b),equal_period_lengths:comparable,panel_continuity_declared:continuity,panel_continuity_state:continuityState,evidence_ids:refs};means.push(row);
      add('mean:'+m.id+':'+p,'PER_HOUSEHOLD_PERCENT_CHANGE',refs,{...row,unit:'m3/household',limitation:continuity===true?'Continuity declared, not independently authenticated.':continuity===false?'Discontinuity declared; group means do not establish change for the same households.':'Continuity not established; group means do not establish change for the same households.'});
      if(continuity!==true)gaps.push({claim_id:'CL-PER-HOUSEHOLD',reason:continuity===false?'Same-household discontinuity declared':'Same-household continuity not established',evidence_ids:refs});
      if(!comparable)gaps.push({claim_id:'CL-PER-HOUSEHOLD',reason:'Period lengths differ',evidence_ids:refs});
    }
    if(!panels.length)gaps.push({claim_id:'CL-PER-HOUSEHOLD',reason:'Household denominator unavailable'});
    gaps.push({claim_id:'CL-CAUSAL',reason:by['EV-004']?'Uncontrolled before-after design does not establish causal attribution.':'Study design unavailable.',evidence_ids:by['EV-004']?['EV-004']:[]});
    const claimed=id=>d.claims.find(c=>c.id===id).claimed_reduction_percent;
    const compare=(id,rows,blocked)=>({claim_id:id,descriptive_comparison:!rows.length?'NO_COMPARISON':blocked?'UNRESOLVED_COMPARISON':rows.every(r=>near(r.reduction_percent,claimed(id)))?'NUMERIC_MATCH':'NUMERIC_MISMATCH',evidence_ids:[...new Set(rows.flatMap(r=>r.evidence_ids||[r.id]))],claimed_reduction_percent:claimed(id)});
    return freeze({label_scope:'DEMONSTRATOR_LOCAL_OBSERVATIONS_NOT_CANONICAL_STATES',released_evidence_ids:[...released],provenance:es.map(e=>({evidence_id:e.id,origin:e.origin,derived_from:e.derived_from,object_sha256:e.object_sha256,integrity:'HASH_MATCH',external_authentication:'NOT_PERFORMED'})),observations:obs,corrections,conflicts,gaps,claim_comparisons:[compare('CL-AGGREGATE',aggregates,conflicts.length>0),compare('CL-PER-HOUSEHOLD',means,conflicts.length>0||means.some(m=>m.evidence_comparability!=='SUPPORTED')),{claim_id:'CL-CAUSAL',descriptive_comparison:'CAUSAL_ATTRIBUTION_NOT_ESTABLISHED',evidence_ids:by['EV-004']?['EV-004']:[]}],human_review_required:true,autonomous_actions:0,limitations:d.limitations});
  }
  function assessment(a){require(a&&integer(a.credibility,0)&&a.credibility<=100&&integer(a.confidence,0)&&a.confidence<=100&&typeof a.reasoning==='string'&&a.reasoning.trim()&&a.reasoning.length<=10000,'Invalid human assessment');return freeze({credibility:a.credibility,confidence:a.confidence,reasoning:a.reasoning});}
  async function createSession(input,scenarioId,context){
    // The host supplies implementation identity; this is not execution attestation.
    let identity={engine_version:ENGINE_VERSION,engine_sha256:null,dataset_sha256:null,identity_basis:'UNBOUND_HOST_CONTEXT',execution_boundary:EXECUTION_BOUNDARY};
    if(context!==undefined){
      require(context && typeof context.raw_dataset==='string' && /^[a-f0-9]{64}$/.test(context.dataset_sha256) && /^[a-f0-9]{64}$/.test(context.engine_sha256), 'Invalid identity context');
      require(await sha256(context.raw_dataset)===context.dataset_sha256 && same(JSON.parse(context.raw_dataset),input),'Dataset identity mismatch');
      require(context.identity_basis==='BROWSER_SRI_HOST_DECLARATION'||context.identity_basis==='NODE_FILE_HASH_HOST_DECLARATION','Invalid identity basis');
      identity={...identity,engine_sha256:context.engine_sha256,dataset_sha256:context.dataset_sha256,identity_basis:context.identity_basis};
    }
    identity=freeze(identity);
    const d=await validate(input),s=d.scenarios.find(x=>x.id===scenarioId);require(s,'Unknown scenario');
    const history=[];let stage='exposure';let released=[];
    const append=(kind,payload)=>{history.push(freeze({sequence:history.length+1,kind,...clone(payload)}));};
    const snapshot=()=>freeze(clone({stage,scenario_id:s.id,presenter_type_declared:s.presenter_type_declared,history}));
    append('information_exposure',{message:d.evidence.find(e=>e.id==='EV-001').data.text,presenter_type_declared:s.presenter_type_declared});
    return Object.freeze({
      snapshot,
      initialAssessment(a){require(stage==='exposure','Initial assessment out of order');append('initial_human_assessment',{assessment:assessment(a)});stage='assessed';return snapshot();},
      review(){require(stage==='assessed','Review out of order');released=[...s.initial_evidence_ids];append('system_evidence_state',{state:compute(d,released)});stage='reviewed';return snapshot();},
      collaborativeReview(reasoning){require(stage==='reviewed'&&typeof reasoning==='string'&&reasoning.trim()&&reasoning.length<=10000,'Invalid collaborative review');append('human_review_note',{reasoning});stage='collaborative';return snapshot();},
      additionalEvidence(){require(stage==='collaborative','Additional evidence out of order');for(const id of s.additional_evidence_ids){released=[...released,id];append('system_evidence_state',{trigger_evidence_id:id,state:compute(d,released)});}stage='additional';return snapshot();},
      reassess(a){require(stage==='additional','Reassessment out of order');append('subsequent_human_assessment',{assessment:assessment(a)});stage='complete';return snapshot();},
      exportPackage(){require(stage==='complete','Session incomplete');return freeze(clone({schema_version:d.schema_version,package_type:'LEO_SYNTHETIC_RESEARCH_SESSION',...identity,dataset_id:d.dataset_id,scenario:s,claims:d.claims,evidence:d.evidence.filter(e=>released.includes(e.id)),history,human_review_required:true,autonomous_actions:0,canonical_memory_mutation:false,limitations:d.limitations}));}
    });
  }
  const api=Object.freeze({validate,createSession,canonical,sha256,engine_version:ENGINE_VERSION});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.LEOResearchEvidenceEngine=api;
})(globalThis);
