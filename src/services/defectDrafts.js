/** Prefills a defect from a test case, and from a run result when there is one. */
export function defectFromCase(testCase, { run, stepResults, comment, attachments = [], environment, build } = {}) {
  const steps = stepResults?.length ? stepResults : testCase.steps;
  const bad = stepResults?.find((s) => s.status === 'Fail' || s.status === 'Blocked') || steps.find((s) => s.actual) || (steps.length === 1 ? steps[0] : undefined);
  return {
    projectId: testCase.projectId, module: testCase.module, caseId: testCase.id, runId: run?.id || null,
    title: '', description: comment || '', stepsToReproduce: steps.map((s, i) => `${i + 1}. ${s.action}`).join('\n'),
    expected: bad?.expected || '', actual: bad?.actual || '', severity: testCase.importance, priority: testCase.priority,
    environment: environment || testCase.environment, assignedTo: '', attachments, foundIn: build || '',
  };
}
