import { Schema, SchemaDefinition } from 'mongoose';
import { ZodObject, ZodType } from 'zod';

/**
 * Turns a validation schema into database fields, so they are written down
 * once. The validation already checks what is inside each field.
 */
const toDatabaseFields = (schema: ZodObject): SchemaDefinition =>
  Object.fromEntries(
    Object.entries(schema.shape as Record<string, ZodType>).map(
      ([name, field]) => [
        name,
        {
          type: Schema.Types.Mixed,
          required: !field.safeParse(undefined).success,
        },
      ],
    ),
  );

export default toDatabaseFields;
