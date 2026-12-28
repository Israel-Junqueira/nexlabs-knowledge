// Fonte do registry no build publicado. O build de teste (vite --mode multiuniverso) troca este arquivo por
// tests/multiuniverso/sources.ts; nada de tests/ entra no build publicado.
export { catalog } from '../knowledge/catalog'
export { PUBLISHED_MODULES as moduleKeys } from './published'
