# m01-referencia-visual Specification

## Purpose

Garantir que a experiência do Módulo 01 (mapa radial, painel, diagramas, busca e navegação) permaneça idêntica enquanto a arquitetura multiuniverso é construída.

## Requirements

### Requirement: Cenas de referência do M01
O projeto SHALL manter 17 capturas de referência do M01, geradas a partir do build publicado da Fase 1, com nomes e passos de navegação fixos.

#### Scenario: Comparação de um build candidato
- **WHEN** um build candidato é capturado com o mesmo roteiro de cenas
- **THEN** cada cena MUST diferir da referência em no máximo 0,05% dos pixels

#### Scenario: Cena ausente ou com tamanho diferente
- **WHEN** uma cena da referência não existe no build candidato ou tem outra dimensão
- **THEN** a comparação MUST ser reprovada

### Requirement: Interações preservadas do M01
O projeto SHALL manter um roteiro automático com as 20 interações listadas em `docs/baseline/m01-interacoes.md`, e todas MUST passar antes de uma etapa ser dada como concluída.

#### Scenario: Navegação até o detalhamento
- **WHEN** o usuário clica em Distribuição e acesso global → Amazon Route 53 → Hosted Zones → Public Hosted Zone → Delegação DNS (NS)
- **THEN** o painel MUST mostrar "Delegação DNS (NS)" com o bloco de laboratório realizado e a trilha abreviada com "…"

#### Scenario: Progresso persistido
- **WHEN** o usuário marca uma entidade como "Dominado" e recarrega a página
- **THEN** o contador de dominados MUST continuar mostrando o valor marcado

#### Scenario: Link direto
- **WHEN** a página é aberta com o endereço `#cloudfront`
- **THEN** o painel do Amazon CloudFront MUST abrir

### Requirement: Segredos fora do repositório
O repositório MUST NOT conter credenciais AWS, senhas, arquivos `.env`, chaves privadas, tokens ou informações confidenciais da empresa.

#### Scenario: Verificação antes do commit
- **WHEN** um conjunto de arquivos é preparado para commit
- **THEN** a varredura de padrões de segredo MUST não encontrar ocorrências
