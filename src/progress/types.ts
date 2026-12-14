/**
 * Tipos do progresso v2 (A3.5, especificação 5.0: plano, seções 3 e 3.1).
 * Só sintaxe que o Node remove sem transformação (P7): sem enum, namespace ou decoradores.
 */

export type Mastery = 'learning' | 'mastered'
export type MasteryOrNew = 'new' | Mastery

/** Valor JSON, como `JSON.parse` o devolve. */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

/** Objeto JSON genérico: o envelope e os itens guardam campos desconhecidos (F9). */
export type JsonObject = { [k: string]: Json }

export type V1Status = 'absent' | 'empty' | 'readable' | 'unreadable'
export type BackupReason = 'QuotaExceededError' | 'SecurityError' | 'outro' | 'leitura-divergente'
export type UnmappedReason = 'sem-correspondencia' | 'ambiguous-module' | 'valor-new' | 'valor-invalido'
export type HeldCause = 'v1' | 'mapas' | 'indeterminada'

/** Os dez tipos de aviso, na ordem da P23. */
export type NoticeType =
  | 'falha-leitura-storage'
  | 'falha-gravacao-v2'
  | 'versao-futura'
  | 'limite-sequencia'
  | 'dados-ilegiveis'
  | 'remocoes-retidas'
  | 'remocoes-retidas-mapas'
  | 'reducoes-retidas'
  | 'falha-copia-v1'
  | 'falha-preservacao-v1'

/**
 * Armazenamento recebido como parâmetro (Dec-90). Nenhuma função de `src/progress/` acessa
 * `localStorage`; a 5.1b passa um adaptador para `window.localStorage`.
 */
export interface ProgressStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  key(index: number): string | null
  readonly length: number
}

/** Um módulo disponível na aplicação, com o mapa de chaves antigas quando tem `legacyId` (P4, Dec-18). */
export interface ProgressModule {
  /** Chave do módulo (`m01`), usada em `sujeito@módulo`. */
  key: string
  /** Entradas do `legacy-ids.json`, só para módulos com `legacyId`; `null` nos demais. */
  legacy: { legacyKey: string; target: string }[] | null
  /** Itens exibidos: id exibido, sujeito e classe. */
  items: { displayId: string; subject: string; kind: 'entity' | 'topic' | 'structure' | 'sketch' }[]
}
