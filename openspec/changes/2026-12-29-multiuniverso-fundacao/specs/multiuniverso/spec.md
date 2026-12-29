# Spec Delta

## ADDED Requirements

### Requirement: Só módulos disponibilizados abrem
A aplicação SHALL abrir apenas os módulos cujas chaves estão em `src/content/published.ts`. Um módulo presente no catálogo e fora dessa lista SHALL NOT ser aberto.

#### Scenario: Módulo aplicado e não disponibilizado
- **WHEN** um módulo existe em `knowledge/` e sua chave não está na lista
- **THEN** ele MUST NOT abrir na aplicação

### Requirement: Módulo ativo na URL
O módulo ativo SHALL ser escolhido por `?m=<chave>`. Chave ausente ou não disponibilizada SHALL abrir o módulo inicial, que SHALL ficar sem o parâmetro na URL ao ser escolhido pelo seletor.

#### Scenario: Chave desconhecida
- **WHEN** a URL traz uma chave que não está disponibilizada
- **THEN** o módulo inicial MUST abrir

### Requirement: Seletor de universos
A interface SHALL listar os universos do catálogo com a situação de cada um e SHALL permitir abrir os módulos disponibilizados. Fechar o seletor SHALL NOT alterar o mapa.

#### Scenario: Fechar com Esc
- **WHEN** o seletor é fechado com Esc
- **THEN** o mapa MUST permanecer como estava

### Requirement: Progresso separado por módulo
O progresso SHALL ser registrado por entidade e módulo. Estudar uma entidade num módulo SHALL NOT alterar o progresso dela em outro.

#### Scenario: Mesma entidade em dois módulos
- **WHEN** uma entidade presente em dois módulos é marcada em um deles
- **THEN** o outro módulo MUST continuar com o próprio status

### Requirement: Relações dentro do módulo
O adaptador SHALL recusar relação de módulo com uma ponta fora do módulo. Uma entidade de outro universo só participa de uma relação quando também é uma aparição do módulo.

#### Scenario: Ponta fora do módulo
- **WHEN** um módulo referencia uma relação cuja ponta não aparece nele
- **THEN** a montagem do módulo MUST falhar
