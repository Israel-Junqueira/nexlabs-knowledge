# Pacote de pesquisa (`proposals/<id>/research-pack.json`)

```json
{
  "sources": [ /* itens de sources.schema.json: id, title, kind, url|reference */ ],
  "claims":  [ /* itens de claims.schema.json: id, subject, text, validation, evidence[] */ ],
  "gaps":    [ { "topic": "texto", "note": "o que faltou e o que foi tentado" } ]
}
```

- `sources` e `claims` têm exatamente a forma dos arquivos do catálogo; os schemas em `knowledge/schema/` são a fonte da verdade. O kit não valida o `research-pack.json` sozinho: o Curator o converte em `changes.sources`/`changes.claims` da proposta, e é o `proposal-validate` que os valida.
- `validation` das afirmações: `proposed` por padrão. `validated` só com evidência `official` ou `primary` realmente lida (o validador recusa o resto).
- Material de teste (fixture) deve trazer `reference: "fixture de teste"` e nunca `url` real.
- O Researcher não aloca ids definitivos: ids de fonte e afirmação são provisórios (`src:…`, `claim:…`) e o Curator os confere com `id-plan`.
