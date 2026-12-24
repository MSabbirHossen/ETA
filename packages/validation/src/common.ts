import { z } from 'zod';

/**
 * Reusable pagination query schema — PRD §67
 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().optional(),
});

/**
 * MongoDB ObjectId string validation
 */
export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

/**
 * Email validation
 */
export const emailSchema = z.string().email().toLowerCase().trim();

/** Removes `.default()` wrappers, keeping the underlying field validation. */
function stripDefault(field: z.ZodTypeAny): z.ZodTypeAny {
  if (field instanceof z.ZodDefault) return stripDefault(field.unwrap() as z.ZodTypeAny);
  if (field instanceof z.ZodOptional) return stripDefault(field.unwrap() as z.ZodTypeAny).optional();
  if (field instanceof z.ZodNullable) return stripDefault(field.unwrap() as z.ZodTypeAny).nullable();
  return field;
}

/**
 * Builds a PATCH schema from a create schema.
 *
 * `schema.partial()` is not safe for this: Zod 4 still applies `.default()` to
 * missing keys, so updating one field would silently reset the others.
 */
export function toUpdateSchema<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [
      key,
      stripDefault(field as unknown as z.ZodTypeAny).optional(),
    ]),
  );
  return z.object(shape) as unknown as ReturnType<typeof schema.partial>;
}
