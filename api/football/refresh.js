import { handle } from "../../runtime/handler.mjs";
export default {
  fetch(request) {
    return handle(request);
  },
};
