// Um servidor, uma origem: `use(pasta)` troca o build servido sem fechar a porta (o localStorage é por origem).
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'

export async function serve(dir) {
  let html = readFileSync(join(dir, 'index.html')) // build em arquivo único
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(html)
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(0, ok))
  return {
    url: `http://localhost:${server.address().port}/`,
    use: (next) => { html = readFileSync(join(next, 'index.html')) },
    close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok) }),
  }
}
