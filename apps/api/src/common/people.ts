import type { Types } from 'mongoose';
import { User } from '../modules/users/user.model.js';

/** Adds each student's name to records that only hold the student's ID. */
export async function withStudentNames<T extends { studentId: string }>(
  records: T[],
  ids: Types.ObjectId[],
): Promise<Array<T & { studentName?: string }>> {
  if (records.length === 0) return [];
  const users = await User.find({ _id: { $in: ids } }).select('name');
  const names = new Map(users.map((user) => [user._id.toString(), user.name]));
  return records.map((record) => ({ ...record, studentName: names.get(record.studentId) }));
}
