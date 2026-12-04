import { object } from './customer-validation.ts';
import { ApiError } from './http.ts';

export function checkEditRevision(body: unknown, current: number, required: boolean) {
  const expected = object(body).revision;
  if (expected === undefined && !required) return;
  if (!Number.isSafeInteger(expected) || Number(expected) < 1) {
    throw new ApiError(428,'REVISION_REQUIRED','Reload this record before making changes.');
  }
  if (expected !== current) {
    throw new ApiError(409,'STALE_REVISION','Someone saved changes to this record. Reload it and review their changes before saving.');
  }
}
