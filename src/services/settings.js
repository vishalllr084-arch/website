import { mutate } from '../context/dataStore';

/** modules: { [module]: [sub module, ...] } */
export const saveModules = (modules, detail) => mutate('settings.manage', (tx) => {
  tx.update('meta', 'settings', { modules });
  tx.log('updated', 'settings', { id: 'settings', name: 'Modules' }, detail);
});
