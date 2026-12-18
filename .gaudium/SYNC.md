# Sincronizar o fork com o upstream

Resultado esperado: a `gaudium` com tudo o que entrou no `woodpecker-ci/woodpecker` até agora, as customizações funcionando, e o registro de [README.md](README.md) em dia.

Frequência sugerida: a cada release do upstream, ou uma vez por mês. Quanto mais tempo entre um sync e outro, maior o relatório e mais conflitos de uma vez.

## 0. Uma vez por máquina

```sh
git remote add upstream https://github.com/woodpecker-ci/woodpecker.git   # se ainda não existir
git config rerere.enabled true      # o git lembra como você resolveu cada conflito
git config rerere.autoupdate true
```

## 1. Ler o relatório antes de mexer

```sh
git switch gaudium && git pull
.gaudium/sync-report.sh > /tmp/sync-report.md
```

O script busca o upstream e não altera nenhuma branch. O relatório tem:

1. **Commits novos do upstream** desde o último sync.
2. **Arquivos mexidos dos dois lados**: onde vai dar conflito de texto.
3. **Customizações afetadas**: linhas do registro cujos arquivos vigiados mudaram no upstream, e PRs do upstream que trouxemos e que agora entraram lá.
4. **Telas**: views e componentes criados, apagados ou renomeados, e mudanças de rota.
5. **Textos da interface**: chaves novas e removidas em `en.json`. Chave nova costuma ser coisa nova na tela; chave removida costuma ser funcionalidade que saiu.
6. **API, banco, configuração e dependências**: rotas da API, migrações novas, variáveis `WOODPECKER_*` novas ou removidas, `go.mod` e `package.json`.

## 2. Atualizar a `main`

```sh
git fetch upstream
git switch main
git merge --ff-only upstream/main
git push origin main
```

Se o `--ff-only` falhar, alguém commitou na `main`. Leve esses commits para uma branch a partir da `gaudium` e volte a `main` para o upstream antes de seguir.

## 3. Fazer o merge numa branch de sync

```sh
git switch gaudium
git switch -c sync/$(date +%Y-%m-%d)
git merge main -m "chore(sync): upstream até $(git rev-parse --short main)"
```

### Conflitos de texto

| Onde                                                                   | O que fazer                                                                                                                                         |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/src/assets/locales/*.json`                                        | Fica a versão do upstream (`git checkout --theirs <arquivo>`; no merge, `theirs` é a `main`). Os nossos textos moram em `web/src/gaudium/locales/`. |
| `web/pnpm-lock.yaml`, `go.sum`                                         | Fica a versão do upstream e o lockfile é gerado de novo: `cd web && pnpm install`, `go mod tidy`.                                                   |
| Arquivo do upstream com edição nossa registrada                        | Mantenha a mudança do upstream e reaplique a nossa por cima. Confira o motivo na linha do registro.                                                 |
| Código gerado (mocks, OpenAPI)                                         | Não resolva à mão: `make generate` e `make generate-openapi`.                                                                                       |
| PR do upstream que tínhamos trazido com cherry-pick e que agora entrou | Fica a versão do upstream. Apague a linha do registro.                                                                                              |

### Conflitos de comportamento (o git não avisa)

Percorra as seções 3 a 6 do relatório:

- [ ] **Customização afetada**: abra o diff do upstream no arquivo vigiado (`git diff <base> main -- <arquivo>`) e porte para a nossa versão o que fizer sentido: correção de bug, campo novo, permissão nova.
- [ ] **Tela nova no upstream**: decidir se ganha o visual novo agora ou se fica como está até a próxima rodada. Anote a decisão no PR.
- [ ] **Chave de texto removida / view apagada**: a funcionalidade saiu do upstream. Remova das nossas telas o que dependia dela.
- [ ] **Rota da API nova ou removida**: confira se as nossas telas usam a rota removida e se a nova traz algo que a nossa tela deveria mostrar.
- [ ] **Migração nova**: se tivermos migração própria, confirme que a nossa continua no fim da lista.
- [ ] **Variável `WOODPECKER_*` nova ou removida**: atualize a configuração do deploy antes de subir a imagem.

## 4. Validar

```sh
make test-ui          # lint, formatação, tipos e testes da UI
make lint
make test-server
make test-agent
make build-ui
```

Depois suba a UI (`cd web && pnpm start`) e abra as telas que constam no registro, principalmente as marcadas como afetadas no relatório.

## 5. Fechar

1. Atualize a tabela "Último sync" de [README.md](README.md) com a data e o commit do upstream.
   No mesmo commit, ponha os mesmos `commit` (hash curto) e `date` (`AAAA-MM-DD`) em `web/src/gaudium/upstream.json`: é de lá que a seção Info do admin mostra a base do upstream.
2. Commite e abra o PR `sync/AAAA-MM-DD` → `gaudium` com o relatório na descrição.
3. Faça o merge com **merge commit**. Squash ou rebase apagam a ligação com o upstream, e o próximo sync repete todos os conflitos.

## Por que merge e não rebase

A `gaudium` é compartilhada e vai para produção. Rebase reescreveria o histórico de todo mundo e exigiria force push a cada sync. Com merge, o histórico fica intacto, o `git merge-base` sempre sabe até onde o upstream entrou, e o `rerere` reaproveita as resoluções de conflito dos syncs anteriores.
