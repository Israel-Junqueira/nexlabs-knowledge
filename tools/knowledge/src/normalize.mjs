// Normalização usada na detecção de homônimos e duplicações.

/** Minúsculas, sem acentos, sem pontuação e sem os prefixos "AWS" e "Amazon". */
export function normalizeName(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && w !== 'aws' && w !== 'amazon')
    .join(' ')
}

export function normalizeAcronym(s) {
  return String(s).toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function levenshtein(a, b) {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

/** Nomes "muito parecidos": distância 1 para nomes curtos (4 a 7 letras), até 2 a partir de 8. */
export function isNearName(a, b) {
  if (a === b) return false
  const len = Math.min(a.length, b.length)
  if (len < 4) return false
  const limit = len >= 8 ? 2 : 1
  return levenshtein(a, b) <= limit
}

/** Nome de arquivo esperado para uma entidade: ':' vira '-' (o namespace não tem hífen). */
export const entityFileName = (id) => `${id.replace(':', '-')}.json`
