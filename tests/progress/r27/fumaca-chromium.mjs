// 5.1b, etapa 7: verificação de FUMAÇA do worker e do driver reais, só no Chromium já instalado, com UM nome sintético e um
// perfil temporário. NÃO É A MEDIÇÃO DA R27: não usa os 31 textos, não percorre os três motores, não classifica nada, e o
// resultado é só uma observação de que as operações do driver funcionam contra um Playwright real (e é descartado).
// Uso (da pasta tests/): node progress/r27/fumaca-chromium.mjs [saida.json]
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Execution } from './controlador.mjs'
import { runExecution } from './execucao.mjs'
import { observeEnumeration } from './comparar.mjs'
import { heldName } from './textos.mjs'

const profileDir = mkdtempSync(join(tmpdir(), 'r27-fumaca-'))
const text = 'fumaca-é-\ud800-x' // sintético: um surrogate isolado entre ASCII
const exec = new Execution({
  run: 'fumaca-1',
  engine: 'chromium',
  driverPath: fileURLToPath(new URL('./driver-playwright.mjs', import.meta.url)),
  terminate: ({ pid }) => process.kill(pid, 'SIGKILL'), // só o worker desta execução; o encerramento real da árvore é da etapa 8
})
const t0 = Date.now()
const rec = await runExecution(exec, { profileDir, text, exitLimitMs: 10000 })
const name = heldName(text)
const view = (L) => (L.status === 'done' ? { length: L.length, exact: observeEnumeration(L.names, name).exactPresent, altered: observeEnumeration(L.names, name).altered.length, anomalias: L.anomalias.length, value: L.value } : L)
const out = {
  ms: Date.now() - t0,
  handshake: rec.handshake.status,
  startOk: rec.start.ok,
  write: rec.write,
  reload: rec.reload.status,
  L1: view(rec.L1),
  L2: view(rec.L2),
  L3: view(rec.L3),
  reopen: rec.reopen.ok,
  finalClose: rec.finalClose.status,
  stoppedBy: rec.stoppedBy,
  late: rec.late.length,
  unexpectedExit: rec.unexpectedExit,
  cleanup: rec.cleanup,
  profileDir,
}
console.log(JSON.stringify(out, null, 2))
writeFileSync(process.argv[2] ?? join(tmpdir(), 'r27-fumaca.json'), JSON.stringify(out, null, 2))
rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 })
process.exit(rec.stoppedBy || !rec.start.ok ? 1 : 0)
