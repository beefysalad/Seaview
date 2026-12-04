import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });
const kind = process.argv[2] || 'all';
if (!['all', 'ingestion', 'chat'].includes(kind)) throw new Error('Choose all, ingestion or chat');
// Error handler first: the other workflows reference it through settings.errorWorkflow.
const catalog = {
  handler: { id: 'hotelErrorHandler', file: 'workflows/hotel-error-handler.json' },
  ingestion: { id: 'hotelPdfIngest', file: 'workflows/hotel-pdf-ingestion.json' },
  chat: { id: 'hotelChatAnswer', file: 'workflows/hotel-grounded-chat.json' },
  maintenance: { id: 'hotelMaintenance', file: 'workflows/hotel-maintenance.json' },
};
const selected = {
  all: ['handler', 'ingestion', 'chat', 'maintenance'],
  ingestion: ['handler', 'ingestion'],
  chat: ['handler', 'chat', 'maintenance'],
}[kind].map((key) => catalog[key]);
const branches = [
  { secretKey: 'INGESTION_SECRET', webhookKey: 'N8N_INGEST_WEBHOOK_URL', webhookPath: 'hotel-pdf-ingest', credentialId: 'hotelIngestAuth', credentialName: 'Hotel ingestion secret', headerName: 'X-Ingestion-Secret' },
  { secretKey: 'CHAT_WORKFLOW_SECRET', webhookKey: 'N8N_CHAT_WEBHOOK_URL', webhookPath: 'hotel-grounded-chat', credentialId: 'hotelChatAuth', credentialName: 'Hotel chat secret', headerName: 'X-Chat-Secret' },
];
const envPath = '.env.local';
let env = await readFile(envPath, 'utf8').catch(() => '');
const defaults = Object.fromEntries(branches.flatMap(({ secretKey, webhookKey, webhookPath }) => [
  [secretKey, process.env[secretKey] || randomBytes(32).toString('hex')],
  [webhookKey, process.env[webhookKey] || `http://localhost:5678/webhook/${webhookPath}`],
]));
for (const [key, value] of Object.entries(defaults)) {
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  const line = `${key}=${value}`;
  env = pattern.test(env) ? env.replace(pattern, line) : `${env.trimEnd()}\n${line}\n`;
}
await writeFile(envPath, env, { mode: 0o600 });
const appBase = process.env.N8N_APP_BASE_URL || 'http://host.docker.internal:3000';
const parsed = new URL(appBase);
if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('N8N_APP_BASE_URL must be an HTTP(S) URL');
const workflows = [];
for (const { id, file } of selected) {
  const definition = JSON.parse((await readFile(file, 'utf8')).replaceAll('__APP_BASE_URL__', appBase.replace(/\/$/, '')));
  if (definition.id !== id) throw new Error(`${file} must have id ${id}`);
  workflows.push({ id, definition });
}
const credentials = branches.map(({ credentialId, credentialName, headerName, secretKey }) => ({ id: credentialId, name: credentialName, type: 'httpHeaderAuth', data: { name: headerName, value: defaults[secretKey] } }));
const directory = await mkdtemp(join(tmpdir(), 'hotel-ingestion-'));
const remote = `/tmp/hotel-ingestion-${randomBytes(8).toString('hex')}`;
const docker = (...args) => execFileSync('docker', ['compose', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
try {
  for (const { id, definition } of workflows) await writeFile(join(directory, `${id}.json`), JSON.stringify(definition), { mode: 0o600 });
  await writeFile(join(directory, 'credentials.json'), JSON.stringify(credentials), { mode: 0o600 });
  docker('exec', '-T', 'n8n', 'mkdir', '-m', '700', remote);
  for (const { id } of workflows) docker('cp', join(directory, `${id}.json`), `n8n:${remote}/${id}.json`);
  docker('cp', join(directory, 'credentials.json'), `n8n:${remote}/credentials.json`);
  docker('exec', '-T', '--user', 'root', 'n8n', 'chown', '-R', 'node:node', remote);
  docker('exec', '-T', 'n8n', 'n8n', 'import:credentials', `--input=${remote}/credentials.json`);
  const existing = docker('exec', '-T', 'n8n', 'n8n', 'list:workflow').toString();
  if (existing.split('\n').some((line) => line.startsWith('hotelGroundedChat|'))) {
    // Keep the legacy definition and execution history recoverable in the archive.
    docker('exec', '-T', 'n8n', 'n8n', 'export:workflow', '--id=hotelGroundedChat', `--output=${remote}/legacy.json`);
    docker('cp', `n8n:${remote}/legacy.json`, join(directory, 'legacy.json'));
    const legacy = JSON.parse(await readFile(join(directory, 'legacy.json'), 'utf8'));
    for (const item of legacy) { item.active = false; item.isArchived = true; }
    await writeFile(join(directory, 'legacy.json'), JSON.stringify(legacy), { mode: 0o600 });
    docker('exec', '-T', 'n8n', 'n8n', 'unpublish:workflow', '--id=hotelGroundedChat');
    docker('cp', join(directory, 'legacy.json'), `n8n:${remote}/legacy.json`);
    docker('exec', '-T', 'n8n', 'n8n', 'import:workflow', `--input=${remote}/legacy.json`);
  }
  // Unpublish anything already installed under these ids (including the old combined
  // hotelPdfIngest definition, which also owned the chat webhook path) so the re-import
  // overwrites it by id and the webhook paths are free before publishing. Idempotent.
  for (const { id } of workflows) {
    if (existing.split('\n').some((line) => line.startsWith(`${id}|`))) {
      try { docker('exec', '-T', 'n8n', 'n8n', 'unpublish:workflow', `--id=${id}`); } catch { /* not published */ }
    }
  }
  for (const { id } of workflows) docker('exec', '-T', 'n8n', 'n8n', 'import:workflow', `--input=${remote}/${id}.json`);
  for (const { id } of workflows) docker('exec', '-T', 'n8n', 'n8n', 'publish:workflow', `--id=${id}`);
  docker('restart', 'n8n');
  console.log(`Hotel workflows installed and published (${workflows.map(({ id }) => id).join(', ')}). n8n is restarting. Secret stored locally and in n8n credentials; no secrets exported.`);
} catch (error) {
  const diagnostic = String(error.stdout ?? "") + String(error.stderr ?? "");
  console.error(branches.reduce((text, { secretKey }) => text.replaceAll(defaults[secretKey], "[redacted]"), diagnostic));
  console.error('Workflow installation failed. Verify Docker Compose services are running and the n8n owner account is initialized.');
  process.exitCode = 1;
} finally {
  docker('exec', '-T', 'n8n', 'rm', '-rf', remote);
  await rm(directory, { recursive: true, force: true });
}
