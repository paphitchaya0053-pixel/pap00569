import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['dev', 'staging', 'prod']).default('dev'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required')
      .refine(
        (v) => v.startsWith('postgres://') || v.startsWith('postgresql://'),
        'DATABASE_URL must be a PostgreSQL connection string'
      ),
    DATABASE_SSL: booleanString.default('false'),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

    CORS_ALLOWED_ORIGINS: z
      .string()
      .min(1, 'CORS_ALLOWED_ORIGINS is required')
      .transform((v) =>
        v
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean)
      ),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ISSUER: z.string().min(1).default('secure-ecommerce-api'),
    JWT_AUDIENCE: z.string().min(1).default('secure-ecommerce-mobile'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),

    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    OTP_PEPPER: z.string().min(32, 'OTP_PEPPER must be at least 32 characters'),
    OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(10),

    MAX_FAILED_LOGIN_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
    LOCKOUT_DURATION_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),

    CURRENT_PRIVACY_POLICY_VERSION: z.string().min(1).default('2026-01-v1'),
    CURRENT_TOS_VERSION: z.string().min(1).default('2026-01-v1'),

    STORAGE_PROVIDER: z.enum(['local_sandbox', 's3_presigned']).default('local_sandbox'),
    STORAGE_BUCKET: z.string().min(1).default('secure-ecommerce-media-dev'),
    STORAGE_PUBLIC_BASE_URL: z.string().url().default('https://cdn-staging.example.com'),
    STORAGE_MAX_FILE_BYTES: z.coerce.number().int().min(1024).max(10_485_760).default(5_242_880),

    PAYMENT_PROVIDER: z.enum(['stripe_sandbox', 'stripe_live']).default('stripe_sandbox'),
    STRIPE_SECRET_KEY: z.string().min(16).default('sk_test_sandbox_placeholder_key'),
    STRIPE_WEBHOOK_SECRET: z.string().min(16).default('whsec_sandbox_placeholder_secret'),
    CHECKOUT_SUCCESS_DEEP_LINK: z.string().min(5).default('secureshop://checkout/result'),
    CHECKOUT_CANCEL_DEEP_LINK: z.string().min(5).default('secureshop://checkout/cancel'),

    VAT_BPS: z.coerce.number().int().min(0).max(3000).default(700),
    FLAT_SHIPPING_MINOR: z.coerce.number().int().min(0).default(5000),
    FREE_SHIPPING_THRESHOLD_MINOR: z.coerce.number().int().min(0).default(100000),
  })
  .superRefine((data, ctx) => {
    if (data.CORS_ALLOWED_ORIGINS.includes('*')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ALLOWED_ORIGINS'],
        message: 'Wildcard "*" is forbidden in CORS_ALLOWED_ORIGINS; use an explicit allowlist',
      });
    }

    const isStagingOrProd = data.NODE_ENV === 'production' || data.APP_ENV !== 'dev';

    for (const origin of data.CORS_ALLOWED_ORIGINS) {
      try {
        const parsed = new URL(origin);
        if (isStagingOrProd && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ALLOWED_ORIGINS'],
            message: `Staging/Production CORS origin must use https:// (${origin})`,
          });
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ALLOWED_ORIGINS'],
          message: `Invalid origin URL in CORS_ALLOWED_ORIGINS: ${origin}`,
        });
      }
    }

    if (data.NODE_ENV === 'production') {
      if (data.JWT_ACCESS_SECRET.includes('CHANGE_ME')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'Placeholder JWT_ACCESS_SECRET is forbidden in production',
        });
      }
      if (data.OTP_PEPPER.includes('CHANGE_ME')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['OTP_PEPPER'],
          message: 'Placeholder OTP_PEPPER is forbidden in production',
        });
      }
      if (data.STRIPE_WEBHOOK_SECRET.includes('CHANGE_ME')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STRIPE_WEBHOOK_SECRET'],
          message: 'Placeholder STRIPE_WEBHOOK_SECRET is forbidden in production',
        });
      }
      if (!data.DATABASE_SSL && !data.DATABASE_URL.includes('sslmode=require')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_SSL'],
          message: 'DATABASE_SSL=true or sslmode=require is required in production',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment validation failed (fail-fast): ${formatted}`);
  }
  return result.data;
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCacheForTesting(): void {
  cachedEnv = null;
}
