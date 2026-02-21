import { Elysia, t } from 'elysia';
import { generatePresignedUploadUrl, generatePresignedDownloadUrl, BUCKETS } from '@wmt/s3';
import { jwtPlugin } from '../middleware/auth';

const validBuckets = Object.values(BUCKETS);

export const uploadRoutes = new Elysia({ prefix: '/uploads' })
  .use(jwtPlugin)
  .post(
    '/presign',
    async ({ body, set }) => {
      if (!validBuckets.includes(body.bucket as any)) {
        set.status = 400;
        return { error: `Invalid bucket. Must be one of: ${validBuckets.join(', ')}` };
      }

      const key = `${body.prefix || 'uploads'}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${body.contentType.split('/')[1] || 'bin'}`;

      const url = await generatePresignedUploadUrl(body.bucket, key, body.contentType);

      return { url, key, bucket: body.bucket };
    },
    {
      auth: true,
      body: t.Object({
        bucket: t.String(),
        contentType: t.String(),
        prefix: t.Optional(t.String()),
      }),
    }
  )
  .post(
    '/download-url',
    async ({ body, set }) => {
      if (!validBuckets.includes(body.bucket as any)) {
        set.status = 400;
        return { error: `Invalid bucket. Must be one of: ${validBuckets.join(', ')}` };
      }

      const url = await generatePresignedDownloadUrl(body.bucket, body.key);

      return { url };
    },
    {
      auth: true,
      body: t.Object({
        bucket: t.String(),
        key: t.String(),
      }),
    }
  );
