import { mutate } from '../context/dataStore';

/** entity: 'testCase' or 'defect'. Tells the assignee and everyone already in the conversation. */
export const addComment = (entity, entityId, text) => mutate('comments.create', (tx, state) => {
  const collection = entity === 'defect' ? 'defects' : 'testCases';
  const record = tx.get(collection, entityId);
  tx.create('comments', { entity, entityId, userId: tx.user.id, text, createdAt: tx.now });
  const people = new Set([record.assignedTo, record.createdBy || record.reportedBy, ...state.comments.filter((c) => c.entityId === entityId).map((c) => c.userId)]);
  people.forEach((userId) => tx.notify(userId, 'comment', `${tx.user.name} commented on ${entityId}`, text.slice(0, 120), entity === 'defect' ? `/defects/${entityId}` : `/cases/${entityId}`));
  tx.log('commented on', entity, record);
});

export const deleteComment = (id) => mutate(null, (tx) => {
  if (tx.get('comments', id)?.userId !== tx.user.id && tx.user.role !== 'Admin') throw new Error('You can only delete your own comments.');
  tx.remove('comments', id);
});
