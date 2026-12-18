# Woodpecker: fork da Gaudium

Este repositório é o fork `gaudiumsoftware/woodpecker` do `woodpecker-ci/woodpecker`. A gente customiza o Woodpecker sem perder a capacidade de puxar o que sai no upstream.

Antes de mudar qualquer coisa, leia [.gaudium/README.md](.gaudium/README.md): as regras para customizar e o registro do que já foi mudado. Para sincronizar com o upstream, siga [.gaudium/SYNC.md](.gaudium/SYNC.md).

## Branches

- `main`: espelho do upstream. Só anda por fast-forward a partir de `upstream/main`. Nunca commite nela.
- `gaudium`: onde ficam as customizações. É a branch que vai para produção.
- Trabalho novo sai de `gaudium` numa branch `feat/...` ou `fix/...` e volta para ela por PR.
- O sync é um merge da `main` na `gaudium`, numa branch `sync/AAAA-MM-DD`. Nunca rebase da `gaudium` e nunca squash do PR de sync: o merge commit é o que marca até onde o upstream já entrou.

## Regras

- Toda customização entra no registro de [.gaudium/README.md](.gaudium/README.md) no mesmo commit que a introduz, com os arquivos do upstream que precisam ser vigiados. Sem isso o `.gaudium/sync-report.sh` não consegue avisar quando o upstream mexer naquilo.
- Prefira arquivos novos a editar arquivos do upstream. Quando precisar editar, faça a menor mudança possível e não reformate o resto do arquivo.
- Textos da interface feitos pela Gaudium ficam fora de `web/src/assets/locales/*.json`, que o Weblate do upstream altera quase todo dia.
- Para trazer um PR aberto do upstream, use `git cherry-pick -x` em vez de reescrever (se a branch do PR já tem merge do upstream no meio, `git merge --no-ff` da branch do PR), e registre a origem como `upstream #NNNN`. Quando o PR entrar no upstream, a nossa cópia sai.
- Correção que serve para qualquer instalação (não só para a Gaudium) merece um PR no upstream também: é uma customização a menos para manter.
- O Woodpecker é Apache 2.0. Não altere o `LICENSE` nem remova avisos de copyright (os arquivos `.go` têm cabeçalho). Todo arquivo do upstream que a gente altera leva, junto da mudança, o comentário `Modified by Gaudium (G-NNN): <o que mudou>. See .gaudium/README.md.` A seção 4(b) da licença exige essa marca.
- Mensagens de commit no formato Conventional Commits (`feat(ui): ...`, `fix(server): ...`). O upstream não usa esse formato, então dá para separar os nossos commits no `git log`.

## Comandos

- UI em desenvolvimento: `cd web && pnpm install && pnpm start`
- Checagens da UI: `make test-ui` (lint, formatação, tipos e testes)
- Servidor: `make test-server`, agente: `make test-agent`, lint do Go: `make lint`
- Build: `make build-ui`, `make build-server`, `make build-agent`
- Relatório antes de sincronizar: `.gaudium/sync-report.sh`
