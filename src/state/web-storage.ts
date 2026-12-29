import type { ProgressStorage } from '../progress/types.ts'

/**
 * Adaptador para `window.localStorage` (A3.5, 5.1b, etapa 2; Dec-90). Fica em src/state/, junto de quem o usa: src/progress/ não acessa o armazenamento do navegador (R17).
 *
 * Cumpre `ProgressStorage` repassando cada chamada ao `Storage` sem alterar argumentos nem resultados e sem
 * capturar nenhuma exceção: o protocolo de `src/progress/` é quem classifica as falhas (TR2, TR34, W1 a W5).
 *
 * - O `Storage` é obtido a cada chamada, e o método é procurado nesse momento. Assim, um `Storage.prototype.setItem`
 *   (ou `getItem`, `key`, `length`) substituído depois da criação do adaptador vale na chamada seguinte (testes do
 *   navegador, R6, R7, R27), e uma exceção ao acessar `window.localStorage` (`SecurityError`) surge na operação que
 *   a pediu, onde o protocolo a trata, e não na criação do adaptador.
 * - Expõe só as quatro operações de `ProgressStorage`: não há `removeItem` nem `clear`, então o adaptador nunca
 *   apaga nem grava por conta própria, e não tem acesso à chave da v1 além do que o protocolo pedir (R3).
 */
export type StorageSource = () => Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>

export function webStorage(source: StorageSource = () => window.localStorage): ProgressStorage {
  return {
    getItem: (key) => source().getItem(key),
    setItem: (key, value) => source().setItem(key, value),
    key: (index) => source().key(index),
    get length() {
      return source().length
    },
  }
}
