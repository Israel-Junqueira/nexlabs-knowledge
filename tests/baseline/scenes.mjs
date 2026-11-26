// Cenas de referência do M01. Cada cena começa numa página nova (armazenamento limpo)
// e reproduz um caminho real de navegação. A ordem e os nomes são o contrato da linha de base.
import { clickNode, hoverNode } from './lib.mjs'

const press = (page, key) => page.keyboard.press(key)

export const scenes = [
  { name: '01-visao-inicial', steps: async () => {} },
  { name: '02-hover-grupo-fisica', steps: async (p) => hoverNode(p, 'g-fisica') },
  { name: '03-grupo-distribuicao', steps: async (p) => clickNode(p, 'g-distribuicao') },
  { name: '04-route53', steps: async (p) => { await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'route53') } },
  { name: '05-caminho-delegacao-dns', steps: async (p) => {
    for (const id of ['g-distribuicao', 'route53', 'hosted-zones', 'public-hosted-zone', 'dns-delegation']) { await clickNode(p, id); await p.waitForTimeout(1500) }
  } },
  { name: '06-cloudfront-relacoes', steps: async (p) => { await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'cloudfront') } },
  { name: '07-popover-relacao-alias', steps: async (p) => {
    await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'cloudfront'); await p.waitForTimeout(1600)
    await p.locator('.edge-label', { hasText: 'Alias' }).first().click()
  } },
  { name: '08-wavelength', steps: async (p) => { await clickNode(p, 'g-hibrida'); await p.waitForTimeout(1500); await clickNode(p, 'wavelength') } },
  { name: '09-availability-zones', steps: async (p) => { await clickNode(p, 'g-fisica'); await p.waitForTimeout(1500); await clickNode(p, 'azs') } },
  { name: '10-routing-policies', steps: async (p) => {
    for (const id of ['g-distribuicao', 'route53', 'routing-policies']) { await clickNode(p, id); await p.waitForTimeout(1500) }
  } },
  { name: '11-expandir-tudo', steps: async (p) => p.getByRole('button', { name: 'Expandir', exact: true }).click() },
  { name: '12-busca-anycast', steps: async (p) => { await p.locator('.search-btn').click(); await p.keyboard.type('anycast') } },
  { name: '13-modal-diagrama-cloudfront', steps: async (p) => {
    await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'cloudfront'); await p.waitForTimeout(1600)
    await p.locator('.diagram-card').first().click()
  } },
  { name: '14-legenda-grupo-oculto', steps: async (p) => p.locator('.gchip', { hasText: 'Conectividade' }).click() },
  { name: '15-esc-volta-nivel', steps: async (p) => {
    await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'route53'); await p.waitForTimeout(1500); await press(p, 'Escape')
  } },
  { name: '16-laptop-visao-inicial', viewport: { width: 1366, height: 800 }, steps: async () => {} },
  { name: '17-laptop-cloudfront', viewport: { width: 1366, height: 800 }, steps: async (p) => { await clickNode(p, 'g-distribuicao'); await p.waitForTimeout(1500); await clickNode(p, 'cloudfront') } },
]
