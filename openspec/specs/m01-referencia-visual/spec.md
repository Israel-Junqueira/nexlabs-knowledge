# m01-referencia-visual Specification

## Purpose

Garantir que a experiência do Módulo 01 (mapa radial, painel, diagramas, busca e navegação) permaneça idêntica enquanto a arquitetura multiuniverso é construída.

## Requirements

### Requirement: Cenas de referência do M01
O projeto SHALL manter 17 capturas de referência do M01, geradas a partir do build publicado da Fase 1, com nomes e passos de navegação fixos. A comparação de pixels SHALL ser feita no mesmo ambiente de renderização (sistema operacional e navegador) em que a imagem de referência foi gerada; as referências atuais foram geradas em Chromium headless sobre Linux.

#### Scenario: Comparação de um build candidato
- **WHEN** um build candidato é capturado com o mesmo roteiro de cenas, no mesmo ambiente da referência
- **THEN** cada cena MUST diferir da referência em no máximo 0,05% dos pixels

#### Scenario: Cena ausente ou com tamanho diferente
- **WHEN** uma cena da referência não existe no build candidato ou tem outra dimensão
- **THEN** a comparação MUST ser reprovada

#### Scenario: Comparação em outro sistema operacional
- **WHEN** a captura é feita em um ambiente diferente do da referência (por exemplo, Windows)
- **THEN** a comparação contra a referência MUST ser tratada apenas como informativa, e a verificação de regressão MUST comparar o build publicado e o build candidato capturados no mesmo ambiente, com o mesmo limite de 0,05%

### Requirement: Interações preservadas do M01
O projeto SHALL manter um roteiro automático com as 20 interações listadas em `docs/baseline/m01-interacoes.md`, e todas MUST passar antes de uma etapa ser dada como concluída. O roteiro MUST terminar sem erro depois das verificações, inclusive ao gravar o arquivo de resultado em uma pasta que ainda não existe.

#### Scenario: Navegação até o detalhamento
- **WHEN** o usuário clica em Distribuição e acesso global → Amazon Route 53 → Hosted Zones → Public Hosted Zone → Delegação DNS (NS)
- **THEN** o painel MUST mostrar "Delegação DNS (NS)" com o bloco de laboratório realizado e a trilha abreviada com "…"

#### Scenario: Progresso persistido
- **WHEN** o usuário marca uma entidade como "Dominado" e recarrega a página
- **THEN** o contador de dominados MUST continuar mostrando o valor marcado

#### Scenario: Link direto
- **WHEN** a página é aberta com o endereço `#cloudfront`
- **THEN** o painel do Amazon CloudFront MUST abrir

#### Scenario: Gravação do resultado em pasta nova
- **WHEN** o roteiro recebe como destino um arquivo dentro de uma pasta inexistente
- **THEN** a pasta MUST ser criada e o processo MUST encerrar com código 0 quando as 20 verificações passam

### Requirement: Segredos fora do repositório
O repositório MUST NOT conter credenciais AWS, senhas, arquivos `.env`, chaves privadas, tokens ou informações confidenciais da empresa.

#### Scenario: Verificação antes do commit
- **WHEN** um conjunto de arquivos é preparado para commit
- **THEN** a varredura de padrões de segredo MUST não encontrar ocorrências

### Requirement: Build reproduzível do app
O build do app SHALL depender somente do código do app (`src/` e `index.html`) e das dependências travadas no lockfile. Arquivos de documentação, especificações, testes e builds anteriores MUST NOT alterar o resultado.

#### Scenario: Dois builds limpos
- **WHEN** o app é construído duas vezes a partir de instalações limpas (`npm ci`) do mesmo commit
- **THEN** os dois `dist/index.html` MUST ter o mesmo SHA-256

#### Scenario: Documentação alterada
- **WHEN** um arquivo fora de `src/` e `index.html` é criado ou alterado (por exemplo, um `.md` em `docs/` ou um `dist/` antigo presente)
- **THEN** o `dist/index.html` gerado MUST ter o mesmo SHA-256 de antes

### Requirement: Dependências de teste declaradas
As dependências dos testes de linha de base SHALL estar declaradas com versão exata em `tests/package.json` e travadas em `tests/package-lock.json`.

#### Scenario: Instalação limpa dos testes
- **WHEN** `npm ci` é executado em `tests/` numa cópia limpa do repositório
- **THEN** os scripts de captura, comparação e interações MUST rodar sem instalar pacotes adicionais além do navegador do Playwright
