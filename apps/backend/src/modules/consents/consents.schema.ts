import { z } from 'zod';

export const CONSENT_TYPES = [
  'terms_of_service',
  'privacy_policy',
  'marketing_email',
  'analytics',
] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export const updateConsentSchema = z
  .object({
    consentType: z.enum(CONSENT_TYPES),
    granted: z.boolean(),
  })
  .strict();

export type UpdateConsentInput = z.infer<typeof updateConsentSchema>;
