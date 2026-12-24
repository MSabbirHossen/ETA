import { Types } from 'mongoose';

/**
 * Prepares a reference for a JSON response. IDs become strings; populated
 * documents and fields left out of a partial select are returned unchanged.
 */
export function refToJson(value: any): any {
  return value instanceof Types.ObjectId ? value.toString() : value;
}
