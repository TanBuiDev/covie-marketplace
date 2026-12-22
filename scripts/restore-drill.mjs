// Local only. Read the canonical development database and stream directly into a fresh isolated container.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'

const source = 'compose-postgres-1'
const image = 'postgis/postgis:18-3.6'
function docker(...args) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}
const tables = ['orders', 'order_items', 'order_events', 'inventory_movements', 'need_requests',
  'reviews', 'system_setting_history', 'merchant_deals', 'order_deals']
function snapshot(container, user, database) {
  const sql = [
    'select max(version), count(*), count(*) filter(where not success) from flyway_schema_history where version is not null',
    ...tables.map(name => 'select count(*) from public.' + name)
  ].join(';')
  return docker('exec', container, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', user, '-d', database, '-c', sql)
}
let id
try {
  if (docker('inspect', source, '--format', '{{.Config.Image}}') !== image) throw Error()
  const before = snapshot(source, 'covie', 'covie')
  if (!before.startsWith('050|50|0\n')) throw Error()
  id = docker('run', '--rm', '-d', '--network', 'none', '--tmpfs', '/var/lib/postgresql:rw,size=512m',
    '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', image)
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error()
  for (let i = 0; i < 60; i++) {
    try {
      docker('exec', id, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres')
      break
    } catch { await sleep(1000) }
  }
  docker('exec', id, 'createdb', '-U', 'postgres', '-T', 'template0', 'covie_drill')
  const dump = spawn('docker', ['exec', source, 'pg_dump', '-U', 'covie', '-Fc', '--no-owner', '--no-acl', 'covie'],
    { stdio: ['ignore', 'pipe', 'ignore'] })
  const restore = spawn('docker', ['exec', '-i', id, 'pg_restore', '--exit-on-error', '--no-owner', '--no-acl',
    '-U', 'postgres', '-d', 'covie_drill'], { stdio: ['pipe', 'ignore', 'ignore'] })
  const [a, b] = await Promise.all([once(dump, 'close'), once(restore, 'close'), pipeline(dump.stdout, restore.stdin)])
  if (a[0] !== 0 || b[0] !== 0 || snapshot(id, 'postgres', 'covie_drill') !== before) throw Error()
  console.log('V050 local restore verified across ' + tables.length + ' tables')
} catch {
  console.error('Local V050 drill failed. Check the isolated Docker runtime and source schema.')
  process.exitCode = 1
} finally {
  if (/^[a-f0-9]{64}$/.test(id)) docker('rm', '-f', id)
}
