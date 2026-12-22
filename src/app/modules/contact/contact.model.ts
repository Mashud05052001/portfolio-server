import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { text } from '../../crud/fields';
import toDatabaseFields from '../../utils/toDatabaseFields';

export const messageSchema = z.object({
  name: text('Name').max(100, 'The name is too long'),
  email: z.email('Enter a valid email address').max(254),
  message: text('Message').max(5000, 'The message is too long'),
});

/** What visitors sent with the contact form. */
export const Message = model<z.infer<typeof messageSchema>>(
  'messages',
  new Schema<z.infer<typeof messageSchema>>(toDatabaseFields(messageSchema), {
    timestamps: true,
  }),
);
