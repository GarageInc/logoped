import { handleCabinetApi } from '../cabinetApi.js';

export async function onRequest(context) {
  return handleCabinetApi(context.request, context.env);
}
