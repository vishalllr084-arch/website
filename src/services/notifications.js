import { mutate } from '../context/dataStore';

export const setRead = (ids, read = true) => mutate(null, (tx) => ids.forEach((id) => tx.update('notifications', id, { read })));
export const deleteNotifications = (ids) => mutate(null, (tx) => ids.forEach((id) => tx.remove('notifications', id)));
