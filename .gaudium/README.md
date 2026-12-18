# Customizações da Gaudium no Woodpecker

Esta pasta só existe no fork. Ela guarda as regras para customizar, o registro do que já foi mudado e as ferramentas de sincronização com o upstream. Nada aqui é lido pelo Woodpecker em tempo de execução.

- [SYNC.md](SYNC.md): passo a passo para trazer o upstream.
- [sync-report.sh](sync-report.sh): relatório, só de leitura, do que mudou no upstream desde o último sync e do que isso afeta aqui.

## Branches

| Branch                | Para quê                                 | Regra                                            |
| --------------------- | ---------------------------------------- | ------------------------------------------------ |
| `main`                | Espelho do `upstream/main`               | Só fast-forward. Nunca commitar.                 |
| `gaudium`             | Customizações; é o que vai para produção | Recebe PRs de `feat/`, `fix/` e `sync/`          |
| `feat/...`, `fix/...` | Trabalho novo                            | Sai de `gaudium`, volta por PR (pode ser squash) |
| `sync/AAAA-MM-DD`     | Merge da `main` na `gaudium`             | PR com merge commit; nunca squash nem rebase     |

## Como customizar sem dor no sync

O custo de um sync vem de duas coisas: conflito de texto (os dois lados mexeram nas mesmas linhas) e conflito de comportamento (o upstream mudou uma tela ou função que a gente substituiu, e o git não avisa). As regras abaixo atacam as duas.

1. **Arquivo novo em vez de arquivo editado.** Telas e componentes da Gaudium ficam em `web/src/gaudium/`. O upstream nunca mexe lá, então não há conflito de texto. O que liga as nossas telas ao app (rotas em `web/src/router.ts`, por exemplo) é uma edição pequena e registrada.
2. **Substituiu uma tela do upstream? Registre a original.** Se a nossa `web/src/gaudium/views/PipelineView.vue` substitui a `web/src/views/repo/pipeline/Pipeline.vue`, a original vai na coluna "Upstream a vigiar". Quando o upstream mudar a original, o relatório avisa que é preciso portar a mudança para a nossa.
3. **Textos da interface em arquivo próprio.** Os `web/src/assets/locales/*.json` são do Weblate do upstream e mudam quase todo dia. Os nossos textos ficam em `web/src/gaudium/locales/` e entram por uma única edição em `web/src/compositions/useI18n.ts`.
4. **Servidor e agente: o mínimo, e de preferência vindo do upstream.** PR aberto lá entra com `git cherry-pick -x`. Correção genérica vira PR para o upstream também.
5. **Sem reformatação, renomeação ou "aproveitei e arrumei"** em arquivos do upstream. Cada linha mudada é uma linha que pode conflitar.
6. **Banco de dados: evitar migração própria.** Se for inevitável, a migração vai no fim da lista de `server/store/datastore/migration/migration.go`, com ID começando por `gaudium-`, e entra no registro.
7. **Marque o que alterou.** Arquivo do upstream alterado leva, junto da mudança, o comentário `Modified by Gaudium (G-NNN): <o que mudou>. See .gaudium/README.md.` (em template Vue, `<!-- ... -->`). É a marca que a licença pede, e ajuda a achar o ponto de ligação num conflito.
8. **Dependências** (`go.mod`, `web/package.json`): só quando preciso. No conflito de lockfile, fica a versão do upstream e o lockfile é gerado de novo.

## Licença

O Woodpecker é distribuído sob a [Apache License 2.0](../LICENSE), e este fork é um trabalho derivado dele. Para seguir a licença:

- O `LICENSE` fica como está, e nenhum aviso de copyright do upstream é removido (os arquivos `.go` trazem o cabeçalho "Copyright ... Woodpecker Authors").
- Todo arquivo do upstream alterado aqui tem o comentário `Modified by Gaudium (G-NNN)` junto da mudança e aparece no registro abaixo.
- O nome e o logo do Woodpecker continuam na interface; o fork não se apresenta como versão oficial do projeto.
- Código novo da Gaudium segue a mesma licença do repositório. As fontes Geist e Geist Mono (`web/src/gaudium/assets/fonts/`) são SIL OFL 1.1, com a licença ao lado.

## Registro de customizações

Uma linha por customização que está na `gaudium`. O `sync-report.sh` lê esta tabela:

- **Upstream a vigiar**: caminhos (aceita `*`) do upstream separados por vírgula. O relatório lista as mudanças do upstream neles.
- **Origem**: `upstream #NNNN` quando veio de um PR do upstream. O relatório avisa quando esse PR entrar no upstream, e aí a nossa cópia deve sair.

Mantenha o formato `| G-NNN | ... |`: é o que o script procura.

| ID    | O que muda                                                                                                                                                                           | Arquivos nossos                                                                                                                                                                   | Upstream a vigiar                                                                                                                                                                                                                                                                                                                                                                        | Origem |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| G-001 | Tema da Gaudium (claro e escuro, fonte Geist) em todas as telas, redefinindo as variáveis `--wp-*`                                                                                   | `web/src/gaudium/theme/`, `web/src/gaudium/assets/fonts/`                                                                                                                         | `web/src/main.ts`, `web/src/style.css`, `web/src/tailwind.css`, `web/src/compositions/useTheme.ts`, `web/src/components/layout/header/Navbar.vue`, `web/src/assets/logo.svg`                                                                                                                                                                                                             |        |
| G-002 | Mensagens da interface da Gaudium fora dos locales do upstream (Weblate), sob a chave `gaudium.*`                                                                                    | `web/src/gaudium/i18n.ts`, `web/src/gaudium/locales/`                                                                                                                             | `web/eslint.config.js`, `web/vite.config.ts`, `web/src/compositions/useI18n.ts`                                                                                                                                                                                                                                                                                                          |        |
| G-003 | Página do pipeline em blocos (grafo, linha do tempo e lista, caminho crítico, diagnóstico, gaveta do step) e cabeçalho novo, com a página do upstream a uma preferência de distância | `web/src/gaudium/routes.ts`, `web/src/gaudium/classic-switch.ts`, `web/src/gaudium/views/`, `web/src/gaudium/components/`, `web/src/gaudium/composables/`, `web/src/gaudium/lib/` | `web/src/router.ts`, `web/src/views/repo/pipeline/*`, `web/src/components/repo/pipeline/PipelineLog.vue`, `web/src/components/repo/pipeline/PipelineStatusIcon.vue`, `web/src/compositions/usePipeline.ts`, `web/src/store/pipelines.ts`, `web/src/lib/pipeline.ts`, `web/src/lib/api/index.ts`, `web/src/lib/api/types/pipeline.ts`, `server/model/step.go`, `server/model/workflow.go` |        |
| G-004 | Interruptor "Página de pipeline clássica" em Conta > Geral                                                                                                                           | `web/src/gaudium/components/ClassicPageToggle.vue`                                                                                                                                | `web/src/views/user/UserGeneral.vue`, `web/src/components/form/Checkbox.vue`, `web/src/components/form/InputField.vue`                                                                                                                                                                                                                                                                   |        |

## Planejado

Ainda não está na `gaudium`. Cada item entra no registro quando for implementado.

- **Nova interface**: a primeira fase entrou (G-001, G-003 e G-004). Faltam o log com barra de ferramentas e o redesenho das outras telas internas.
- **Reexecutar só o que falhou**: port do upstream #7354 (com #7228 como alternativa menor).
- **Webhook**: `PerPage: 100` na lista de arquivos alterados do GitHub (`server/forge/github/github.go`) e correção do vazamento de goroutine em `server/api/hook.go`. As duas servem para o upstream também.
- **PRs do upstream a avaliar**: #7750 e #7751 (ordem da fila), #7024 (status de commit em paralelo), #6735 (limite de recursos por step no Docker), #6727 (agente se recupera de token gRPC vencido), #7734 (log virtualizado na UI).

## Último sync

| Data       | Upstream até | Observação                                                    |
| ---------- | ------------ | ------------------------------------------------------------- |
| 2026-12-18 | `393195aa8`  | Ponto de partida do fork: `gaudium` criada a partir da `main` |
