// Never print OAuth URLs, state, cookies, response bodies or secrets.
const origin = process.argv[2] || 'http://localhost:3001'
const base = new URL(origin)
if (base.origin !== origin || (base.protocol !== 'https:' && origin !== 'http://localhost:3001')) {
  throw Error('Use an HTTPS origin or the local Mercur origin')
}
let step
async function get(path, status = 200, cookie = '') {
  step = path
  const r = await fetch(origin + path, {
    redirect: 'manual', signal: AbortSignal.timeout(12000),
    headers: cookie ? { cookie } : {}
  })
  if (r.status !== status) throw Error()
  return r
}
try {
  await get('/api/v1/health')
  const sw = await get('/sw.js')
  if (!(await sw.text()).includes('covie-offline')) throw Error()
  await get('/offline.html')
  await get('/brand/covie/icon-192.png')
  console.log('Mercur PWA and API OK')
  if (!(await (await get('/api/v1/auth/google/status')).json()).configured) throw Error()
  const start = await get('/api/v1/auth/google/start', 302)
  const next = new URL(start.headers.get('location'), origin)
  if (next.origin !== origin || next.pathname !== '/api/v1/auth/oauth2/authorization/google') throw Error()
  const cookies = start.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
  const redirect = await get(next.pathname, 302, cookies)
  const provider = new URL(redirect.headers.get('location'))
  const params = provider.searchParams
  if (provider.origin !== 'https://accounts.google.com' || !params.get('state') ||
      params.get('redirect_uri') !== origin + '/api/v1/auth/google/callback/google') throw Error()
  console.log('Google authorization origin and callback OK (no account consent)')
} catch {
  console.error('Readiness check failed at ' + step)
  process.exitCode = 1
}
