import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import 'dotenv/config';

const DATABASE_NAME = 'hawjeyk';

async function main(): Promise<void> {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is required to create a MongoDB backup.');
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputDirectory = join(
    process.cwd(),
    'backups',
    `${DATABASE_NAME}-${timestamp}`,
  );
  await mkdir(outputDirectory, { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const dump = spawn(
      'mongodump',
      ['--uri', mongoUri, '--db', DATABASE_NAME, '--out', outputDirectory],
      { stdio: 'inherit' },
    );

    dump.once('error', reject);
    dump.once('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(
        new Error(
          `mongodump failed (exit code: ${code ?? 'none'}, signal: ${signal ?? 'none'}).`,
        ),
      );
    });
  });

  console.info(`MongoDB backup created at ${outputDirectory}`);
}

main().catch((error: unknown) => {
  console.error('MongoDB backup failed:', error);
  process.exitCode = 1;
});
