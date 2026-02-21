import { S3Client } from '@aws-sdk/client-s3';

export function createS3Client() {
  return new S3Client({
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:3900',
    region: process.env.S3_REGION || 'garage',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || '',
      secretAccessKey: process.env.S3_SECRET_KEY || '',
    },
    forcePathStyle: true, // Required for Garage/MinIO style
  });
}

export const s3 = createS3Client();
