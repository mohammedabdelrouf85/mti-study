// The maps of the exam night: which topics come in which order, and how the hours are shared. No course text here, only places in it.
import { isWritten } from './only.js';
export const HOURS = [2, 3, 4, 6, 8, 10];
// name, topics, share of the time, slides from most to least important (lesson:page,page). Q is minutes for one MCQ, E for one written question
export const NIGHT = {
  db1: { q: .75, e: 6, essays: ['db1:cf5acf54cef9', 'db1:808cf044c2cf', 'db1:e3565c9a0704', 'db1:0105b67a6150', 'db1:cac8b5060d61'], stops: [
    ['SQL: الأوامر والاستعلامات', 'rev sql', 35, 'sql_create:1,3,4 sql_insert_select:5,6,7 sql_aggregate:4 sql_update_delete:6 sql_nested:1 sql_update_delete:1 sql_insert_select:1,3 sql_update_delete:3,5 sql_sets:1,3 sql_create:5,6 sql_basics:12,10 sql_nested:5,7 sql_practice:1,4 sql_modify:2 sql_aggregate:2 sql_nested:6,3,4 sql_basics:13 sql_practice:2,3'],
    ['Normalization', 'nf', 32, 'nf_practice:1,3,4,7,8,12,13,15 nf_fd:5 nf_bcnf:1,3 nf_fd:6 nf_design:5,3 nf_bcnf:6,9 nf_practice:2,6,11,9,14 nf_bcnf:2,4 nf_fd:1,3,7,8 nf_bcnf:10,11 nf_higher:4'],
    ['ER diagrams وتحويلها لجداول', 'er', 23, 'er_basics:2,4 er_cardinality:3,7 er_weak:3 er_to_tables:1,3,4 er_cardinality:9 er_to_tables:5 er_weak:5 er_basics:8 er_to_tables:2,8 er_cardinality:4,5,6 er_basics:5 er_extended:1,3 er_cardinality:1,2 er_weak:1,4 er_extended:6,7,9 er_to_tables:9'],
    ['Relational model والمقدمة', 'rm in', 10, 'rm_model:5 rm_algebra:1,6 in_why:3 in_engine:1 rm_algebra:4,2,3 in_why:5 in_engine:6 rm_algebra:5,7,8 in_why:6 in_engine:9']],
    // the numbers that Raouf saw: slides, cards, MCQ, true/false of each stop
    maps: { 2: [[6, 10, 20, 15], [8, 10, 12, 9], [5, 10, 8, 6]], 3: [[8, 10, 28, 15], [10, 10, 20, 15], [8, 10, 12, 9], [4, 0, 8, 6]], 4: [[10, 20, 28, 15], [12, 20, 20, 15], [10, 10, 16, 9], [5, 10, 8, 6]], 6: [[16, 30, 40, 30], [18, 30, 40, 24], [14, 20, 20, 15], [6, 10, 12, 9]], 8: [[24, 40, 40, 30], [24, 30, 40, 30], [20, 30, 28, 15], [10, 10, 16, 9]], 10: [[30, 50, 60, 30], [30, 40, 40, 30], [28, 30, 28, 30], [15, 20, 20, 15]] } },
  // the exam covers chapters 3, 4 and 5 only (src/scope.jsx). rev: a map made before the last change of the stops is made again (the map keeps it as cut: its own rev belongs to the sync). have: the cards of each stop, in tens
  isa: { q: .75, e: 6, rev: 1, have: [40, 20, 20], essays: ['isa:9013d4d07fc6', 'isa:fa5327b22ab5', 'isa:5f848131e183', 'isa:8e58e75b805e', 'isa:82c7934b961c'], stops: [
    ['Use Case Diagram (شابتر 3)', 'uc', 40, 'uc_basics:2,6 uc_relations:1,3 uc_basics:3,5 uc_relations:5,6 uc_solved:4 uc_basics:4,7 uc_relations:7,4 uc_solved:1,6 uc_relations:2 uc_basics:8 uc_solved:5,2,3,7,8 uc_basics:1'],
    ['Activity Diagram (شابتر 4)', 'act', 30, 'act_elements:3,5,7 act_elements:2 act_elements:6,8 act_solved:5 act_solved:6 act_solved:1 act_solved:3,4 act_elements:4,1'],
    ['Sequence Diagram (شابتر 5)', 'seq', 30, 'seq_elements:3,6 seq_fragments:4 seq_elements:2 seq_elements:7 seq_fragments:9 seq_elements:8,4,5 seq_fragments:1,2,3 seq_fragments:6 seq_fragments:7,8 seq_elements:1,9']] },
  // finance is a written exam: its own map (plain, below), 8 minutes for each written question
  // rev 1: the map without MCQ and true/false. 2: more written questions, in two places. 3: the chapters of the final revision file by importance, and what is not in it last (asked by Raouf, 2026-12-30)
  // The written questions come in the order of the list itself (app.essay_extra.n): expected ones, then the revision file with every chapter early, then the rest
  // first: what opens a map (asked by Raouf, 2026-12-31): the films of the formulas, then the films of the three most expected questions (ids from road()), then
  // these questions themselves. Not rev: a map that is already running goes on as it is
  fin: { q: 1.5, e: 8, rev: 3, first: { films: ['lawk', 'lawt', 'lawn', 'lawl', 'foust', 'lev4', 'deposit'], essays: ['fin:fb85b43960b4', 'fin:1a4311cb7fff', 'fin:e3c4a57f49a0'] }, stops: [
    ['Cost of Capital', 'coc', 20, 'coc_basics:3,4,5 coc_solved:7,8 coc_basics:2,7 coc_solved:9,10,11,1,2,4,5,3,6,12 coc_basics:9,8,1,6'],
    ['Leverage', 'lev', 18, 'lev_formulas:3 lev_total:1,3,4,5,6,7,8,9 lev_formulas:1,4,5,6,7,8,9,10,11,2 lev_total:2'],
    ['Time Value of Money', 'tvm', 20, 'tvm_rules:5,2 tvm_solved:1,11,12,13 tvm_rules:3,1,6,7 tvm_solved:2,5,4,3 tvm_rules:4,8 tvm_solved:6,7,10,9,8'],
    ['Cash Budget وخطط التمويل', 'wc', 14, 'wc_cash:1,2,3,6,7,8,9,10,4,5 wc_policies:6,7,5'],
    ['Capital Budgeting وCash Flow', 'cb cf', 23, 'cb_methods:3,5,7,8,9,6 cb_options:3,4,5 cf_solved:4,5,6,7,11,12,13,14,8,9,10 cb_methods:4,10 cf_solved:1,2,3 cb_options:6,7,8,2,1 cb_methods:1,2'],
    ['باقي المادة (مش في ملف المراجعة)', 'ov div hyb wc', 5, 'wc_policies:1,2,4 ov_goal:4,2 ov_forms:4,1 wc_policies:3 ov_forms:3,2 ov_goal:3,7 div_policy:5,4 hyb_types:4,6']] },
  // money is a written exam too (Raouf, 2026-12-31): the chapters of the question bank by importance, and what is not in it last. rev 1: the map without MCQ and true/false
  money: { q: .75, e: 8, rev: 1, first: { films: ['lawms', 'lawmc', 'ms1', 'mc1'], essays: ['money:7ecb6c52c352', 'money:f0151180be51', 'money:fda737663524'], names: ['فيديوهات القوانين وأهم مسألتين', 'أهم 3 أسئلة'] }, stops: [
    ['Money Supply', 'ms', 22, 'ms_measures:3,4,5 ms_solved:7,8,9 ms_measures:1,2 ms_solved:1,2,3,4,5,6'],
    ['Money Creation', 'mc', 21, 'mc_theory:5,3,4 mc_solved:8,2,3 mc_theory:7,8,10 mc_solved:1,6,7,9 mc_theory:2,6,11,9,1 mc_solved:4,5,10'],
    ['Central Bank والسياسة النقدية', 'cb', 18, 'cb_functions:2,1 cb_policy:5,2,3,4,8 cb_functions:4,6 cb_policy:1,6 cb_functions:3,5 cb_policy:7 cb_functions:7'],
    ['Commercial Banks', 'comm', 18, 'comm_functions:4,5,6,3,9,10,11,8,1,7,2'],
    ['Electronic Money وPublic Debt', 'em debt', 13, 'em_digital:2,1 debt_public:1,2 em_digital:3 debt_public:3,4,5'],
    ['باقي المادة (مش في ملف المراجعة)', 'nat dem fin egy', 8, 'nat_functions:5,4 nat_systems:4,2 nat_functions:2 nat_systems:3 dem_classical:2,4 dem_keynes:1,3 nat_functions:3 nat_systems:5,6 dem_keynes:4,6']] },
  // write: how many written questions by hours, about twice those of FRAME, for the exams that were still to come on 2026-12-30 (asked by Raouf)
  cost: { q: 1.5, e: 10, write: { 2: 2, 3: 4, 4: 6, 6: 8, 8: 8, 10: 10 }, stops: [
    ['تدفق التكاليف وتصنيفها', 'stmt class basic', 38, 'stmt_flow:1,5 class_costs:5,6 class_behavior:4 stmt_flow:3,4,6,7 class_costs:1,4 basic_concepts:1 stmt_flow:8,9 class_behavior:6,7,2,3 class_costs:8,2,3,9 stmt_flow:2,10 basic_concepts:4,5 class_behavior:5,8 class_costs:7 basic_concepts:2,3'],
    ['تقييم المخزون وEOQ', 'inv eoq', 18, 'inv_methods:1,2,3,4,5 eoq_model:3,4 inv_ias:5,1,2 eoq_model:2 inv_ias:6,3,4 inv_methods:6 eoq_model:5,1'],
    ['Overhead وJob order والأجور', 'oh job wage', 16, 'wage_bonus:4,5 oh_allocation:3,4 oh_abc:1 job_costing:1,3,4 oh_abc:4 wage_bonus:3 oh_allocation:1,2 job_costing:7,8,5,6 wage_bonus:1,2 oh_abc:2,3 oh_allocation:7,8,5,6 job_costing:2,9'],
    ['Break-even وقرارات التكاليف', 'cvp dec', 15, 'cvp_basics:4,2 cvp_solved:1,2 dec_costs:1,4,5 cvp_basics:3 cvp_solved:3,4,7,8 dec_costs:2,3,6 cvp_solved:5,6,9,10 cvp_basics:1'],
    ['Absorption وDirect Costing', 'theory', 13, 'theory_costing:1,3,4,5,6,2 theory_statements:1,2,4,5 theory_costing:7,8 theory_statements:3,6,7,8,9,10,11']] },
  prog: { q: 1.5, e: 10, write: { 2: 2, 3: 3, 4: 6, 6: 8, 8: 8, 10: 10 }, stops: [
    ['أساسيات C++ والحسابات', 'cpp arith comp', 31, 'full_skeleton:1 cpp_basics:3,4 arith_ops:1,2,4 full_review:3 arith_ops:6 cpp_basics:5,6 arith_ops:3,5 full_review:8,9,1 cpp_basics:2 full_review:2,4,5 comp_env:1 comp_languages:1,2,3 cpp_basics:1,7,8 comp_hardware:3,4,1,2'],
    ['Loops', 'loop full', 23, 'loop_forms:1,2,3,6 loop_programs:1,5,2 loop_forms:5,7 loop_programs:4 loop_break:1,3 loop_programs:3 loop_sentinel:3,4 full_skeleton:2,3 full_cinema:1,2,3 loop_break:2,4 loop_sentinel:1,2,5,6 loop_forms:4 loop_programs:6'],
    ['Arrays', 'arr', 21, 'arr_basics:3,4,6 arr_programs:1 arr_basics:7,8 arr_sort:1,3 arr_programs:2,3 arr_sort:6,7,8 arr_basics:1,2 arr_func:1,5 arr_programs:4 arr_2d:1,2,3,4 arr_sort:2,4,5 arr_func:2,4 arr_strings:3,4,5 arr_basics:5'],
    ['Functions', 'func func2 ptr str cls', 15, 'func_basics:3,4,6 func2_ref:1,3 func_basics:5,2 func2_scope:1,2,7 func2_ref:2,4 func2_recursion:1,3 func2_overload:3 func_basics:7,1 func2_recursion:2,7 func2_scope:4,6 func2_ref:6,7'],
    ['if وswitch', 'sel', 10, 'sel_if:1,3,6 sel_logic:1,3 sel_switch:1 full_review:7,6 sel_if:5,4 sel_logic:2 sel_switch:3,4,5 sel_if:2 sel_switch:2 comp_alg:3,2,4']] },
  audit: { q: .75, e: 6, stops: [
    ['أدلة المراجعة', 'ch10', 30, 'e_base:2,3,4 e_quality:1,2,3,4 e_procedures:2 e_quality:5 e_base:5 e_decide:1,2 e_procedures:1,3 e_apply:1,4,7,8 e_base:1 e_apply:5,2,3,6'],
    ['الغش والخطأ وتصحيح القيود', 'ch6', 27, 'f_def:1,2,3 f_models:1,2,3 f_response:3,1,2 f_errors:1,2,3 f_correct:1,2,3,4 f_cases:1,2,3,4,5,6 f_recap:1,2,3,4 f_drill1:1,2,3,4 f_drill2:1,2,3,4 f_drill3:1,2,3,4 f_drill4:1,2,3,4'],
    ['معايير المراجعة EAS وISA وGAAS', 'ch4', 25, 's_compare:1,2,3 s_eas:1,2,3 s_isa:1,2 s_why:1,2 s_frame:1,2,3 s_num:1,2,3,4 s_vsisa:1,2,3 s_gaas:1,2,3,4 s_eas:4,5 s_isa:3,4,5 s_compare:4,5,6 s_why:3,4,5 s_num:5,6,7,8 s_sum:1,2,3,4 s_cases:1,2,3,4,5,6'],
    ['Assertions والأهداف والرأي والتقرير', 'ch712', 18, 'a_assert:3,4,5 a_opinion:3,1,2 a_objectives:2,3,1 a_opinion:4 a_report:1,2,3 a_assert:2,1 a_case:1,2']] },
};
// what surrounds the topics: [after which topic, minutes] of the breaks, written questions, minutes for mistakes, for the timed trial, for a full exam and for the last sheet
export const FRAME = { 2: { rest: [[2, 5]], essays: 1, fix: 8, mini: 0, exam: 0, sheet: 12 }, 3: { rest: [[1, 5], [2, 5]], essays: 2, fix: 10, mini: 10, exam: 0, sheet: 12 }, 4: { rest: [[1, 5], [2, 10]], essays: 3, fix: 12, mini: 15, exam: 0, sheet: 14 }, 6: { rest: [[1, 10], [2, 15], [9, 5]], essays: 4, fix: 15, mini: 21, exam: 0, sheet: 16 }, 8: { rest: [[1, 10], [2, 20], [3, 10], [9, 10]], essays: 4, fix: 20, mini: 0, exam: 60, sheet: 17 }, 10: { rest: [[1, 15], [2, 30], [3, 15], [9, 10], [10, 5]], essays: 5, fix: 25, mini: 0, exam: 60, sheet: 21 } };   // 9: after the written questions, 10: after the exam
export const slides = (sub, s) => s[3].split(' ').flatMap(x => { const [l, p] = x.split(':'); return p.split(',').map(n => [`${sub}_${l}`, n - 1]); });

// a subject with a written exam: no MCQ and true/false in the map, the explanation first, then the cards, and more written questions in place of the trial, the full exam and the mistakes.
// Half of them come in the middle, so a student who runs late still gets to the most expected ones. Never more than the 24 that are marked in a day
const WRITTEN = { 2: 4, 3: 6, 4: 9, 6: 14, 8: 18, 10: 22 };
// films: the minutes of the films of each stop, in order, where the site has them. They come first in their stop and take up to 40% of its time, at least one
// open: the minutes of the films that open the map. Without a list of films (the English site) there is no opening
function plain(sub, h, films, open) {
  const N = NIGHT[sub], F = FRAME[h], stops = h === 2 ? N.stops.slice(0, -1) : N.stops, essay = WRITTEN[h] * N.e, study = h * 60 - F.rest.reduce((a, r) => a + r[1], 0) - essay - F.sheet - (open || 0), all = stops.reduce((a, s) => a + s[2], 0), out = [], mid = Math.ceil(stops.length / 2), lead = N.first && open !== undefined ? N.first.essays.length : 0, half = Math.max(0, Math.ceil(WRITTEN[h] / 2) - lead);
  const rest = i => { const r = F.rest.find(x => x[0] === i); if (r) out.push({ k: 'rest', mins: r[1] }); }; let left = study;
  if (open) out.push({ k: 'films', mins: open }); if (lead) out.push({ k: 'essay', mins: lead * N.e, n: lead, lead: 1 });
  // sm: the minutes of the slides, a bit over one for each
  stops.forEach((s, i) => { const m = i === stops.length - 1 ? left : Math.round(study * s[2] / all); left -= m; const c = m < 18 ? 0 : Math.max(10, Math.round(m * .045) * 10), most = Math.min(m * .4, m - c - 3); let f = 0, fm = 0; for (const x of films?.[i] || []) { if (fm + x > most) break; fm += x; f++; } fm = Math.ceil(fm); const sm = m - c - fm;
    out.push({ k: 'stop', i, name: s[0], n: [Math.min(slides(sub, s).length, Math.max(3, Math.round(sm / 1.2))), c, 0, 0], sm, mins: m, ...(f && { f, fm }) }); if (i + 1 === mid && half) out.push({ k: 'essay', mins: half * N.e, n: half }); rest(i + 1); });
  out.push({ k: 'essay', mins: essay - (half + lead) * N.e, n: WRITTEN[h] - half - lead }); rest(9); rest(10); out.push({ k: 'sheet', mins: F.sheet }); return out;
}

// the blocks of a map, in order. Their minutes always add up to the hours
export function map(sub, h, films, open) {
  if (isWritten(sub)) return plain(sub, h, films, open);
  const N = NIGHT[sub], only = !!N.have, stops = h === 2 && !only ? N.stops.slice(0, -1) : N.stops;
  // a full exam takes from the whole course, so where only some chapters come it is a longer trial instead
  const F = only && FRAME[h].exam ? { ...FRAME[h], mini: FRAME[h].exam, exam: 0 } : FRAME[h], count = N.write?.[h] ?? F.essays, essay = count * N.e, study = h * 60 - F.rest.reduce((a, r) => a + r[1], 0) - essay - F.fix - F.mini - F.exam - F.sheet;
  const all = stops.reduce((a, s) => a + s[2], 0); let left = study;
  const topics = stops.map((s, i) => {
    let n = N.maps?.[h][i];
    if (!n) {
      const m = i === stops.length - 1 ? left : Math.round(study * s[2] / all); left -= m;
      const c = m < (N.q > 1 ? 21 : 20) ? 0 : Math.min(N.have?.[i] ?? Infinity, Math.max(10, Math.round(m * .028) * 10)), t = Math.max(1, Math.round(m * .1)), l0 = Math.min(slides(sub, s).length, Math.max(3, Math.round(m * .22))), l = Math.max(3, Math.min(l0, m - c - t - (N.q > 1 ? 6 : 3))), q = Math.floor((m - c - t - l) / 3);
      n = [l, c, q * 3 / N.q, (m - c - l - q * 3) * 3];
    }
    return { k: 'stop', i, name: s[0], n, mins: n[0] + n[1] + n[2] * N.q + n[3] / 3 };
  }), out = [], rest = i => { const r = F.rest.find(x => x[0] === i); if (r) out.push({ k: 'rest', mins: r[1] }); };
  topics.forEach((t, i) => { out.push(t); rest(i + 1); }); out.push({ k: 'essay', mins: essay, n: count }); rest(9);
  if (F.mini) { out.push({ k: 'fix', mins: F.fix }, { k: 'mini', mins: F.mini, n: Math.floor(F.mini / N.q / 2) * 2 }); rest(10); } else { if (F.exam) out.push({ k: 'exam', mins: F.exam }); rest(10); out.push({ k: 'fix', mins: F.fix }); }
  out.push({ k: 'sheet', mins: F.sheet }); return out;
}
