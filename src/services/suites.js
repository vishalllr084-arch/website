import { mutate } from '../context/dataStore';

export const saveSuite = (id, values) => mutate('suites.manage', (tx) => {
  const data = { ...values, updatedAt: tx.now };
  const suite = id ? tx.update('suites', id, data) : tx.create('suites', { ...data, createdAt: tx.now });
  tx.log(id ? 'updated' : 'created', 'suite', suite);
  return suite;
});

/** Deletes the suite. Its test cases stay in the project without a suite. */
export const deleteSuite = (id) => mutate('suites.manage', (tx, state) => {
  tx.log('deleted', 'suite', tx.get('suites', id));
  state.testCases.filter((c) => c.suiteId === id).forEach((c) => tx.update('testCases', c.id, { suiteId: null }));
  tx.remove('suites', id);
});

/** suiteId null takes the cases out of their suite. */
export const assignCasesToSuite = (suiteId, caseIds) => mutate('suites.manage', (tx) => {
  caseIds.forEach((id) => tx.update('testCases', id, { suiteId, updatedAt: tx.now }));
  if (suiteId) tx.log('assigned', 'suite', tx.get('suites', suiteId), `${caseIds.length} test case(s)`);
});
