import { RESULT_STATUSES } from './constants';

/**
 * A test case step keeps its latest actual result. `actualFrom` says how current that text is:
 *   'edit'  typed since the last result, so the next result uses it
 *   'run'   recorded with the last result (also assumed when it is missing)
 *   'old'   from an earlier round of testing, shown until there is a new result
 */
export const asExpected = (step) => `As expected: ${step.expected}`;

/** The actual result to record when only a status is chosen. previous is the status before it. */
export function actualFor(step, status, previous) {
  const typed = step.actual && step.actual !== asExpected(step) && step.actualFrom !== 'old';
  const outdated = step.actualFrom !== 'edit' && status === 'Pass' && ['Fail', 'Blocked'].includes(previous); // describes the failure
  if (typed && !outdated) return step.actual;
  return status === 'Pass' ? asExpected(step) : '';
}

/** The result to record when only a status is chosen. previous is the status before it. */
export const resultFor = (testCase, status, previous, comment = '') => ({
  status, comment, attachments: [],
  stepResults: testCase.steps.map((s) => ({ stepId: s.id, action: s.action, expected: s.expected, actual: actualFor(s, status, previous), status: status === 'Pass' ? 'Pass' : 'Not Executed' })),
});

/** The steps for a new round of testing. Texts of the last result become old. Text typed before there was a result stays current. */
export const startNewRound = ({ status, steps }) => steps.map((s) => (s.actual && (s.actualFrom !== 'edit' || RESULT_STATUSES.includes(status)) ? { ...s, actualFrom: 'old' } : s));
