import { z } from 'zod';

export const editProfileSchema = z.object({
  name: z.string().min(1, 'validation.nameRequired'),
});

export type EditProfileFormData = z.infer<typeof editProfileSchema>;
