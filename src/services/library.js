import { mutate } from '../context/dataStore';

// Shared steps and templates have the same life cycle.
const save = (collection, entity) => (id, values) => mutate('library.manage', (tx) => {
  const record = id
    ? tx.update(collection, id, { ...values, updatedAt: tx.now })
    : tx.create(collection, { ...values, createdBy: tx.user.id, createdAt: tx.now, updatedAt: tx.now });
  tx.log(id ? 'updated' : 'created', entity, record);
  return record;
});
const remove = (collection, entity) => (id) => mutate('library.manage', (tx) => {
  tx.log('deleted', entity, tx.get(collection, id));
  tx.remove(collection, id);
});

export const saveSharedSteps = save('sharedSteps', 'sharedSteps');
export const deleteSharedSteps = remove('sharedSteps', 'sharedSteps');
export const saveTemplate = save('templates', 'template');
export const deleteTemplate = remove('templates', 'template');
