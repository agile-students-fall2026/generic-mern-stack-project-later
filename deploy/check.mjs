import assert from 'node:assert/strict'

const origin = new URL(process.argv[2]).origin

async function get(path, type) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(10000) })
  assert.equal(response.status, 200, path + ' returned HTTP ' + response.status)
  assert.match(response.headers.get('content-type') ?? '', type, path + ' returned unexpected content')
  return response
}

const home = await (await get('/', /text\/html/)).text()
assert.match(home, /id="root"/)
const bundle = home.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(bundle, 'Missing Vite bundle')
await get(bundle, /javascript/)
for (const path of ['/login', '/city/check']) {
  const page = await get(path, /text\/html/)
  assert.ok((await page.text()).includes(bundle), path + ' did not serve the app')
}
const config = await (await get('/api/config', /application\/json/)).json()
assert.ok(Array.isArray(config.categories) && config.categories.length, 'Missing place categories')
console.log('Passed: app shell, JavaScript, login and city refresh, API categories')
