import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function prismaProcessEnv(env, rootDir) {
  if (process.platform !== 'win32') return env;

  try {
    const systemTemp = fs.realpathSync(env.TEMP || env.TMP || tmpdir());
    const probe = fs.mkdtempSync(path.join(systemTemp, 'stellar-prisma-'));
    fs.rmdirSync(probe);
    return env;
  } catch {
    // Prisma resolves the Windows temp directory before it starts the schema engine.
    const localTemp = path.join(rootDir, 'storage', 'prisma-tmp');
    fs.mkdirSync(localTemp, { recursive: true });
    return { ...env, TEMP: localTemp, TMP: localTemp };
  }
}

// Prisma's first-run schema engine can fail before it creates a new SQLite file
// on restricted Windows hosts. Reserve the file without replacing an existing DB.
export function prepareWindowsSqliteFile(args, databaseUrl, apiDir) {
  if (process.platform !== 'win32' || args[0] !== 'db' || args[1] !== 'push') return;
  if (!databaseUrl?.startsWith('file:') || args.some((arg) => arg === '--url' || arg.startsWith('--url='))) return;

  const schemaArg = args.indexOf('--schema');
  const schemaPath = schemaArg >= 0
    ? args[schemaArg + 1]
    : args.find((arg) => arg.startsWith('--schema='))?.slice('--schema='.length) ?? 'prisma/schema.prisma';
  if (!schemaPath) return;

  const schema = path.resolve(apiDir, schemaPath);
  let datasource;
  try {
    datasource = fs.readFileSync(schema, 'utf8').match(/^\s*datasource\s+\w+\s*{([^}]+)}/m)?.[1];
  } catch {
    return; // Prisma reports invalid or unreadable schema paths.
  }
  if (!datasource || !/^\s*provider\s*=\s*"sqlite"/m.test(datasource) ||
      !/^\s*url\s*=\s*env\("DATABASE_URL"\)/m.test(datasource)) return;

  const [location, query] = databaseUrl.slice(5).split('?', 2);
  if (!location || location === ':memory:' || /(?:^|&)mode=(?:ro|rw|memory)(?:&|$)/.test(query ?? '')) return;

  let filename;
  try {
    filename = location.startsWith('//')
      ? fileURLToPath('file:' + location)
      : path.resolve(path.dirname(schema), decodeURIComponent(location));
  } catch {
    return; // Leave unusual SQLite URLs to Prisma's parser.
  }
  try {
    fs.closeSync(fs.openSync(filename, 'wx'));
  } catch (error) {
    if (error.code !== 'EEXIST' && error.code !== 'ENOENT') throw error;
  }
}
