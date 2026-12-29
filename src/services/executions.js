import { can, mutate } from '../context/dataStore';
import { startNewRound } from '../utils/actualResults';
import { RESULT_STATUSES } from '../utils/constants';
import { dayKey } from '../utils/format';
import { writeDefect, writeMove } from './defects';
import { updateWithVersion } from './testCases';

/** testers: '' keeps each case's own assignee, otherwise a list of user IDs to share the work between. */
function addRuns(tx, cycle, caseIds, testers = [], { quiet = false } = {}) {
  const perTester = new Map();
  caseIds.forEach((caseId, i) => {
    const testCase = tx.get('testCases', caseId);
    const assignedTo = testers.length ? testers[i % testers.length] : testCase.assignedTo || null;
    if (testCase.steps.some((s) => s.actual)) tx.update('testCases', caseId, { steps: startNewRound(testCase) });
    tx.create('runs', {
      cycleId: cycle.id, projectId: cycle.projectId, caseId, assignedTo, status: 'Not Executed',
      stepResults: [], comment: '', executedBy: null, executedAt: null, history: [],
    });
    perTester.set(assignedTo, (perTester.get(assignedTo) || 0) + 1);
  });
  if (!quiet) notifyTesters(tx, cycle, perTester);
}

const notifyTesters = (tx, cycle, perTester) => perTester.forEach((count, userId) =>
  tx.notify(userId, 'execution', `${count} test${count === 1 ? '' : 's'} assigned to you`, cycle.name, `/execution/${cycle.id}`));

function openCycle(tx, id) {
  const cycle = tx.get('cycles', id);
  if (!cycle) throw new Error('This test cycle no longer exists.');
  if (cycle.status === 'Completed') throw new Error('This cycle is completed. Reopen it to make changes.');
  return cycle;
}

export const createCycle = ({ caseIds, testers, ...values }) => mutate('execution.manage', (tx) => {
  const cycle = tx.create('cycles', { ...values, status: 'Planned', createdBy: tx.user.id, createdAt: tx.now });
  addRuns(tx, cycle, caseIds, testers);
  tx.log('created', 'cycle', cycle, `${caseIds.length} test case(s)`);
  return cycle;
});

export const updateCycle = (id, values) => mutate('execution.manage', (tx) => {
  const cycle = tx.update('cycles', id, values);
  tx.log('updated', 'cycle', cycle, values.status && Object.keys(values).length === 1 ? values.status : '');
  return cycle;
});

export const deleteCycle = (id) => mutate('execution.manage', (tx, state) => {
  tx.log('deleted', 'cycle', tx.get('cycles', id));
  state.defects.filter((d) => state.runs.some((r) => r.cycleId === id && r.id === d.runId)).forEach((d) => tx.update('defects', d.id, { runId: null }));
  tx.removeWhere('runs', (r) => r.cycleId === id);
  tx.remove('cycles', id);
});

export const addCasesToCycle = (cycleId, caseIds) => mutate('execution.manage', (tx) => {
  const cycle = openCycle(tx, cycleId);
  addRuns(tx, cycle, caseIds);
  tx.log('assigned', 'cycle', cycle, `${caseIds.length} test case(s) added`);
});

export const removeRuns = (cycleId, runIds) => mutate('execution.manage', (tx, state) => {
  const cycle = openCycle(tx, cycleId);
  state.defects.filter((d) => runIds.includes(d.runId)).forEach((d) => tx.update('defects', d.id, { runId: null }));
  runIds.forEach((id) => tx.remove('runs', id));
  tx.log('updated', 'cycle', cycle, `${runIds.length} test case(s) removed`);
});

export const assignRuns = (cycleId, runIds, userId) => mutate('execution.manage', (tx) => {
  const cycle = openCycle(tx, cycleId);
  runIds.forEach((id) => tx.update('runs', id, { assignedTo: userId || null }));
  notifyTesters(tx, cycle, new Map([[userId, runIds.length]]));
  tx.log('assigned', 'cycle', cycle, `${runIds.length} test case(s)`);
});

/** Puts runs back in the queue. Their earlier results stay in the history. */
export const markForRetest = (cycleId, runIds) => mutate('execution.run', (tx) => {
  const cycle = openCycle(tx, cycleId);
  runIds.forEach((id) => {
    const run = tx.get('runs', id);
    tx.update('runs', id, { status: 'Retest', stepResults: [], comment: '', history: [...run.history, { id: `${id}-${run.history.length}`, status: 'Retest', stepResults: [], comment: 'Marked for retest', attachments: [], environment: cycle.environment, by: tx.user.id, at: tx.now }] });
    tx.notify(run.assignedTo, 'execution', `${run.caseId} is ready to retest`, tx.get('testCases', run.caseId).name, `/execution/${cycleId}/run/${id}`);
    tx.update('testCases', run.caseId, { status: 'Retest', updatedAt: tx.now, steps: startNewRound(tx.get('testCases', run.caseId)) });
  });
  tx.log('updated', 'cycle', cycle, `${runIds.length} test case(s) marked for retest`);
});

/** automated: { tool, file, names, seconds } when a script gave this result. quiet: no notifications or activity for each test. */
function record(tx, runId, { status, stepResults, comment, attachments, automated }, { quiet = false } = {}) {
  const run = tx.get('runs', runId);
  if (!run) throw new Error('This test was removed from the cycle.');
  const cycle = openCycle(tx, run.cycleId);
  const testCase = tx.get('testCases', run.caseId);
  const entry = { id: `${runId}-${run.history.length}`, status, stepResults, comment, attachments, environment: cycle.environment, by: tx.user.id, at: tx.now, ...(automated && { automated }) };
  const executed = RESULT_STATUSES.includes(status);
  tx.update('runs', runId, { status, stepResults, comment, ...(executed && { executedBy: tx.user.id, executedAt: tx.now }), history: [...run.history, entry] });

  if (executed) {
    const actual = new Map(stepResults.map((s) => [s.stepId, s.actual]));
    tx.update('testCases', testCase.id, {
      status, environment: cycle.environment, updatedAt: tx.now,
      // A script says nothing about single steps, so what a tester wrote about them belongs to an earlier round.
      steps: automated ? startNewRound(testCase) : testCase.steps.map((s) => (actual.has(s.id) ? { ...s, actual: actual.get(s.id), actualFrom: 'run' } : s)),
    });
  } else {
    // The last actual results stay visible until there are new ones.
    tx.update('testCases', testCase.id, { status, updatedAt: tx.now, ...(['Retest', 'Not Executed'].includes(status) && { steps: startNewRound(testCase) }) });
  }
  if (cycle.status === 'Planned' && status !== 'Not Executed') tx.update('cycles', cycle.id, { status: 'In Progress' });
  if (quiet) return;
  if (status === 'Retest') {
    tx.notify(run.assignedTo, 'execution', `${testCase.id} is ready to retest`, testCase.name, `/execution/${cycle.id}/run/${runId}`);
  }
  if (status === 'Fail') {
    tx.notify(tx.get('projects', run.projectId).leadId, 'execution', `${testCase.id} failed in ${cycle.name}`, testCase.name, `/execution/${cycle.id}/run/${runId}`);
  }
  tx.log('executed', 'testCase', testCase, `${status} in ${cycle.name}`);
}

export const recordResult = (runId, result) => mutate('execution.run', (tx) => record(tx, runId, result));

/**
 * Changes the actual results without running the test again. actuals: { [step ID]: text }.
 * runId is the run being corrected. Without it, the test case is changed along with its latest result.
 * The run and the test case stay the same wherever they show the same result.
 */
export const saveActualResults = (caseId, actuals, runId = null) => mutate('execution.run', (tx, state) => {
  const testCase = tx.get('testCases', caseId);
  if (!testCase) throw new Error('This test case no longer exists.');
  const latest = state.runs.filter((r) => r.caseId === caseId && r.executedAt).sort((a, b) => b.executedAt.localeCompare(a.executedAt))[0];
  let run = runId ? tx.get('runs', runId) : latest;
  if (runId) openCycle(tx, run.cycleId);
  else if (run && (run.status !== testCase.status || tx.get('cycles', run.cycleId)?.status === 'Completed')) run = null;

  if (run && RESULT_STATUSES.includes(run.status)) {
    const change = (steps) => steps.map((s) => (s.stepId in actuals ? { ...s, actual: actuals[s.stepId] } : s));
    const last = run.history.findLastIndex((h) => RESULT_STATUSES.includes(h.status));
    tx.update('runs', run.id, {
      stepResults: change(run.stepResults),
      history: run.history.map((h, i) => (i === last ? { ...h, stepResults: change(h.stepResults), editedBy: tx.user.id, editedAt: tx.now } : h)),
    });
  }
  if (!runId || run.id === latest?.id) {
    tx.update('testCases', caseId, {
      updatedAt: tx.now, steps: testCase.steps.map((s) => (s.id in actuals && actuals[s.id] !== s.actual ? { ...s, actual: actuals[s.id], actualFrom: 'edit' } : s)),
    });
  }
  tx.log('updated', 'testCase', testCase, 'Actual results');
});

/**
 * Records a result for a test case that is in no open cycle. It goes into the project's
 * "Direct results" cycle, so history and reports include it like any other result.
 */
function recordDirect(tx, caseId, result, options) {
  const testCase = tx.get('testCases', caseId);
  if (!testCase) throw new Error('This test case no longer exists.');
  if (result.status === 'Not Executed') { // nothing to record, so no cycle is needed
    tx.update('testCases', caseId, { status: result.status, updatedAt: tx.now, steps: startNewRound(testCase) });
    tx.log('updated', 'testCase', testCase, 'Reset to Not Executed');
    return null;
  }
  const { projectId } = testCase;
  const environment = testCase.environment || tx.get('projects', projectId).environments[0]?.name || '';
  const cycle = tx.find('cycles', (c) => c.direct && c.projectId === projectId && c.environment === environment && c.status !== 'Completed')
    || tx.create('cycles', {
      name: 'Direct results', description: 'Results set on a test case that was not in an open test cycle.', direct: true, projectId, environment,
      build: '', startDate: dayKey(), endDate: '', status: 'Planned', createdBy: tx.user.id, createdAt: tx.now,
    });
  const run = tx.find('runs', (r) => r.cycleId === cycle.id && r.caseId === caseId) || tx.create('runs', {
    cycleId: cycle.id, projectId, caseId, assignedTo: testCase.assignedTo || null, status: 'Not Executed',
    stepResults: [], comment: '', executedBy: null, executedAt: null, history: [],
  });
  record(tx, run.id, result, options);
  return run.id;
}

export const recordCaseResult = (caseId, result) => mutate('execution.run', (tx) => { recordDirect(tx, caseId, result); });

/** Records results for several tests in one save: all of them or none. items: [{ caseId, runId, result }], runId is null without an open run. */
export const recordResults = (items) => mutate('execution.run', (tx) => {
  items.forEach(({ caseId, runId, result }) => (runId ? record(tx, runId, result) : recordDirect(tx, caseId, result)));
});

/**
 * Reports a defect from a test. result is the failed result to record with it, or null if the test has already failed.
 * Both are saved together, so a defect never ends up without its failed test.
 */
export const reportDefect = (defect, runId, result) => mutate('defects.edit', (tx, state) => {
  if (!can(state, tx.user, 'execution.run')) throw new Error('Your role does not allow this. Ask an admin for access.');
  const build = runId ? tx.get('cycles', tx.get('runs', runId)?.cycleId)?.build : '';
  const saved = writeDefect(tx, null, { ...defect, runId, foundIn: defect.foundIn || build || '' });
  if (!result) return saved;
  const values = { ...result, comment: `${saved.id}: ${saved.title}` };
  if (runId) record(tx, runId, values);
  return runId ? saved : tx.update('defects', saved.id, { runId: recordDirect(tx, defect.caseId, values) });
});

/**
 * Moves defects to another status, all or none. details: see writeMove(). With retest, the linked test cases go back
 * in the queue as Retest: in their newest open cycle, or as a direct result without one.
 */
export const moveDefects = (ids, status, details, retest = false) => mutate('defects.edit', (tx, state) => {
  if (retest && !can(state, tx.user, 'execution.run')) throw new Error('Your role does not allow this. Ask an admin for access.');
  const moved = ids.map((id) => writeMove(tx, id, status, details));
  if (!retest) return moved;
  new Set(moved.map((d) => d.caseId).filter((id) => id && tx.get('testCases', id))).forEach((caseId) => {
    const run = state.runs.filter((r) => r.caseId === caseId && !['Completed', undefined].includes(tx.get('cycles', r.cycleId)?.status))
      .sort((a, b) => tx.get('cycles', b.cycleId).createdAt.localeCompare(tx.get('cycles', a.cycleId).createdAt))[0];
    if ((run ? run.status : 'Retest') === 'Retest' && tx.get('testCases', caseId).status === 'Retest') return; // it is waiting already
    const result = { status: 'Retest', stepResults: [], comment: `Fixed: ${moved.filter((d) => d.caseId === caseId).map((d) => d.id).join(', ')}`, attachments: [] };
    if (run) record(tx, run.id, result); else recordDirect(tx, caseId, result);
  });
  return moved;
});

/**
 * Records the results of automated tests, all or none. They are added to the history like any other result.
 *   target   { cycleId } an open cycle, { cycle: { name, projectId, environment, build } } a new one, or {} for the open cycle each
 *            test case is in, with direct results for the others
 *   results  see combineResults()
 *   links    { [test case ID]: name of the automated test } chosen by hand, remembered for the next time
 *   mark     set the automation of these test cases to Automated
 */
export const recordAutomated = ({ target, source, results, links = {}, mark }) => mutate('execution.run', (tx, state) => {
  const planned = !!(target.cycleId || target.cycle);
  if (planned && !can(state, tx.user, 'execution.manage')) throw new Error('Your role does not allow changes to test cycles. Ask an admin for access.');
  const cycle = target.cycle ? tx.create('cycles', { description: '', startDate: dayKey(), endDate: '', ...target.cycle, status: 'Planned', createdBy: tx.user.id, createdAt: tx.now }) : target.cycleId ? openCycle(tx, target.cycleId) : null;
  const runs = new Map();
  if (cycle) {
    state.runs.filter((r) => r.cycleId === cycle.id).forEach((r) => runs.set(r.caseId, r.id));
    addRuns(tx, cycle, results.map((r) => r.caseId).filter((id) => !runs.has(id)), [], { quiet: true });
    results.filter((r) => !runs.has(r.caseId)).forEach((r) => runs.set(r.caseId, tx.find('runs', (x) => x.cycleId === cycle.id && x.caseId === r.caseId).id));
  } else {
    const open = new Map(state.cycles.filter((c) => c.status !== 'Completed').map((c) => [c.id, c.createdAt]));
    const newest = new Map();
    state.runs.filter((r) => open.has(r.cycleId)).forEach((r) => { if (!newest.has(r.caseId) || open.get(r.cycleId) > open.get(newest.get(r.caseId).cycleId)) newest.set(r.caseId, r); });
    newest.forEach((r, caseId) => runs.set(caseId, r.id));
  }
  const edit = can(state, tx.user, 'cases.edit');
  results.forEach(({ caseId, status, comment, seconds, names }) => {
    const testCase = tx.get('testCases', caseId);
    if (!testCase) throw new Error(`${caseId} no longer exists. Read the file again.`);
    const patch = { ...(mark && testCase.automation !== 'Automated' && { automation: 'Automated' }), ...(links[caseId] && { automationRef: links[caseId] }) };
    if (edit && Object.keys(patch).length) updateWithVersion(tx, caseId, patch, 'Results of its automated test were imported', { quiet: true });
    const result = { status, comment, stepResults: [], attachments: [], automated: { ...source, names, seconds } };
    if (runs.has(caseId)) record(tx, runs.get(caseId), result, { quiet: true }); else recordDirect(tx, caseId, result, { quiet: true });
  });
  const failed = results.filter((r) => r.status === 'Fail').length;
  const { projectId } = tx.get('testCases', results[0].caseId);
  const summary = `${results.length} automated result${results.length === 1 ? '' : 's'} from ${source.file}, ${failed} failed`;
  tx.log('executed', cycle ? 'cycle' : 'testCase', cycle || { id: results[0].caseId, name: `${results.length} test case${results.length === 1 ? '' : 's'}`, projectId }, summary);
  if (failed) tx.notify(tx.get('projects', projectId).leadId, 'execution', `${failed} automated test${failed === 1 ? '' : 's'} failed`, cycle?.name || source.file, cycle ? `/execution/${cycle.id}?status=Fail` : '/automation');
  return { cycle, count: results.length, failed };
});
