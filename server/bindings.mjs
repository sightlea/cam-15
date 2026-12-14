import { AsyncLocalStorage } from "node:async_hooks";
const storage = new AsyncLocalStorage();
export const env = {
  DB: {
    withSession() {
      return storage.getStore().db;
    },
  },
  get CAM_FOUNDER_ID() {
    return storage.getStore().founder;
  },
};
export const scoped = (db, founder, run) => storage.run({ db, founder }, run);
