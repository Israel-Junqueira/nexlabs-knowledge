// 5.1b, etapa 9: o ponto de entrada EXECUTÁVEL do lançador (Dec-194 (7); Anexo A, passo 1). Só liga `runLauncher` ao controlador (`entrada.mjs`) e sai
// com o código do lançador. Uso: node tests/progress/r27/lancador-cli.mjs --modo medir --base <diretório> [--autorizacao-sha256 <hash>] [--autorizacao-medicao <hash>] [--motores a,b] [--raizes-proibidas a;b]
// ATENÇÃO: com `--modo medir`, um diretório-base válido E o `--autorizacao-medicao` (Dec-197: o valor que o Israel citou expressamente), isto INICIA A MEDIÇÃO OFICIAL
// (etapa 10). Sem esse argumento a medição nunca começa (código 40). O valor a autorizar é apresentado pelo modo `inspecionar`, que NÃO é uma autorização.
import { fileURLToPath } from 'node:url'
import { runLauncher } from './lancador.mjs'

const r = await runLauncher({ controllerPath: fileURLToPath(new URL('./entrada.mjs', import.meta.url)), args: process.argv.slice(2) })
process.exit(r.codigo)
