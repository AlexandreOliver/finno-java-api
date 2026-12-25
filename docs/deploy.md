# Ambientes e deploy

O Finno roda em dois ambientes. A separação e o motivo de cada escolha estão na [ADR 0017](decisions/0017-ambientes-local-e-producao.md).

| | Local | Produção |
|---|---|---|
| Banco | PostgreSQL 18 do `docker-compose.yaml` | PostgreSQL 18 na Neon |
| API | `./mvnw spring-boot:run`, perfil `local` (padrão) | Google Cloud Run em São Paulo (`southamerica-east1`), perfil `prod` |
| Frontend | `npm run dev` (Vite em `http://localhost:3000`) | Vercel |
| Como o navegador chega à API | Proxy do Vite: `/api` → `http://localhost:8080` | Rewrite da Vercel: `/api` → endereço público da API |
| Variáveis | `.env` na raiz (copiado de `.env.example`) | Painel de cada serviço; nunca no repositório |

Nos dois ambientes, o navegador só fala com a origem do frontend. Por isso o cookie de refresh (`SameSite=Strict`) funciona sem domínio próprio e sem CORS.

## Perfis Spring

Os arquivos ficam em `backend/src/main/resources/`.

- `application.properties`: o que vale em todo lugar. Não tem segredos nem endereços locais. `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` e `JWT_SECRET` não têm valor padrão, então a API não sobe sem eles.
- `application-local.properties`: perfil padrão quando nenhum é ativado, usado no desenvolvimento e nos testes. Aponta para o banco do compose, tem uma chave JWT de desenvolvimento (pública), libera o CORS para `http://localhost:3000` e mostra o SQL no log.
- `application-prod.properties`: produção. Desliga o SQL no log e ajusta o pool de conexões para um banco que suspende quando fica parado.
- `demo`: dados fictícios (`DemoDataInitializer`). Ativa junto o perfil `local`. **Nunca ative em produção:** o login demo é público.

## Variáveis de ambiente

### API

| Variável | Local | Produção |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | não definir (usa `local`) ou `demo` | `prod` |
| `DB_URL` | opcional; padrão `jdbc:postgresql://localhost:5432/myfinance_db` | obrigatória: endereço JDBC da Neon (veja abaixo) |
| `DB_USERNAME`, `DB_PASSWORD` | `user` / `password` (os mesmos do compose) | obrigatórias: usuário e senha da Neon |
| `JWT_SECRET` | opcional; há uma chave de desenvolvimento | obrigatória: `openssl rand -base64 32`, só para produção |
| `FRONTEND_ORIGIN` | opcional; padrão `http://localhost:3000` | deixe vazia: com o rewrite não há chamada entre origens |
| `PORT` | opcional; padrão `8080` | o serviço de hospedagem costuma definir |
| `JWT_EXPIRATION_SECONDS` | opcional; padrão `900` | opcional |
| `JWT_REFRESH_EXPIRATION_SECONDS` | opcional; padrão `2592000` | opcional |
| `DB_POOL_SIZE` | não usada | opcional; padrão `5` |

`FRONTEND_ORIGIN` aceita várias origens separadas por vírgula. Vazia, nenhuma origem recebe permissão de CORS, e o navegador bloqueia chamadas de outros sites.

### Frontend

| Variável | Local | Produção |
|---|---|---|
| `VITE_API_BASE_URL` | não definir (proxy do Vite) | não definir (rewrite da Vercel) |

Ela só é necessária se um dia o frontend chamar a API direto em outro endereço. Nesse caso, a API precisa estar no mesmo site, por exemplo `app.` e `api.` do mesmo domínio, e ter essa origem em `FRONTEND_ORIGIN`.

## Banco na Neon

1. No painel da Neon, abra **Connect** e copie a connection string **direta**, sem `-pooler` no host. O Flyway aplica as migrações ao subir a API, e a conexão direta evita problemas com o pooler. Com uma única instância da API, ela também serve para a aplicação.
2. A Neon mostra o endereço no formato `postgresql://usuario:senha@host/banco?sslmode=require`. A API usa o formato JDBC, com usuário e senha separados:
   - `DB_URL=jdbc:postgresql://host/banco?sslmode=require`
   - `DB_USERNAME=usuario`
   - `DB_PASSWORD=senha`

   Se o endereço tiver `channel_binding=require`, deixe esse parâmetro de fora; `sslmode=require` basta.
3. O banco começa vazio. Na primeira subida, o Flyway cria as tabelas e as categorias do sistema. Nenhum dado local vai junto.
4. A partir daí, as migrações aplicadas não mudam mais: toda mudança de esquema é uma nova versão ([ADR 0018](decisions/0018-migracoes-consolidadas.md)).

## Frontend na Vercel

1. Importe o repositório na Vercel e defina **Root Directory** como `frontend`. O `frontend/vercel.json` já define o framework (Vite), o build (`npm run build`) e a pasta `dist`.
2. O rewrite de `frontend/vercel.json` já aponta para a API no Cloud Run, `https://finno-java-api-303519426401.southamerica-east1.run.app`. Se o serviço mudar de nome, de projeto ou de região, o endereço muda, e é preciso trocar o `destination`:

   ```json
   { "source": "/api/:path*", "destination": "https://ENDERECO-DA-API/api/:path*" }
   ```
3. Não defina `VITE_API_BASE_URL`.

A Vercel não aceita variáveis de ambiente no `vercel.json`. O endereço da API fica no arquivo, e não é segredo: quem abre o frontend já acessa a API por ele.

## API no Google Cloud Run

A API roda no Cloud Run, na região de São Paulo, a mesma do banco na Neon ([ADR 0019](decisions/0019-api-no-cloud-run.md)). A imagem é montada pelo `backend/Dockerfile`.

Os comandos usam a [CLI `gcloud`](https://cloud.google.com/sdk/docs/install) e rodam a partir da raiz do repositório, num terminal **bash**. No PowerShell ou no CMD do Windows eles não funcionam como estão: a `\` no fim das linhas, o `$(...)` e o `read -rs` são do bash.

O jeito mais simples é o **Cloud Shell**, o terminal que abre no navegador pelo botão `>_` no topo do console do Google Cloud. Ele é gratuito, já vem com o `gcloud` e já está logado na sua conta. Lá, clone o repositório e rode os comandos como estão:

```bash
git clone https://github.com/AlexandreOliver/finno-java-api.git && cd finno-java-api
```

### 1. Projeto, faturamento e alerta de gastos

1. Crie um projeto no console do Google Cloud e associe uma conta de faturamento. O Google exige cartão mesmo para usar só a cota gratuita.
2. Em **Faturamento → Orçamentos e alertas**, crie um orçamento baixo (por exemplo, R$ 5) com alerta por e-mail.
3. Na sua máquina:

   ```bash
   gcloud auth login
   gcloud config set project ID_DO_PROJETO
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
   ```

### 2. Segredos

A chave JWT e a senha do banco ficam no Secret Manager, não em variáveis comuns do serviço:

```bash
openssl rand -base64 32 | tr -d '\n' | gcloud secrets create finno-jwt-secret --data-file=-
```

```bash
read -rs DB_PASS && printf '%s' "$DB_PASS" | gcloud secrets create finno-db-password --data-file=- && unset DB_PASS
```

O segundo comando espera você colar a senha da Neon e apertar Enter; ela não aparece na tela nem fica no histórico do terminal.

O Cloud Run roda com a conta de serviço padrão do Compute Engine, que precisa ler esses segredos:

```bash
PROJECT_NUMBER=$(gcloud projects describe "$(gcloud config get-value project)" --format='value(projectNumber)')
gcloud projects add-iam-policy-binding "$(gcloud config get-value project)" \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role=roles/secretmanager.secretAccessor
```

### 3. Deploy

Troque `HOST`, `BANCO` e `USUARIO` pelos dados da conexão direta da Neon (veja [Banco na Neon](#banco-na-neon)):

```bash
gcloud run deploy finno-java-api \
  --source backend \
  --region southamerica-east1 \
  --allow-unauthenticated \
  --memory 512Mi --cpu 1 --cpu-boost \
  --min-instances 0 --max-instances 1 \
  --set-env-vars "SPRING_PROFILES_ACTIVE=prod,DB_URL=jdbc:postgresql://HOST/BANCO?sslmode=require,DB_USERNAME=USUARIO" \
  --set-secrets "JWT_SECRET=finno-jwt-secret:latest,DB_PASSWORD=finno-db-password:latest"
```

- `--source backend` envia a pasta para o Cloud Build, que monta a imagem com o `Dockerfile` e a guarda no Artifact Registry.
- `--allow-unauthenticated` deixa a API pública na rede. As rotas continuam exigindo o JWT; quem barra o acesso é a autenticação.
- `--min-instances 0` desliga a API sem uso e mantém o custo na cota gratuita. O primeiro acesso depois de uma pausa leva alguns segundos (veja a ADR 0019).
- `--max-instances 1` limita o custo e as conexões abertas na Neon.
- `--cpu-boost` dá mais CPU durante a inicialização, o que encurta a espera do primeiro acesso.

Se o build falhar por falta de permissão, o erro diz qual papel falta para a conta de serviço do Cloud Build. Conceda o papel e rode o deploy de novo.

Para mudar uma variável depois, use `gcloud run services update finno-java-api --region southamerica-east1 --update-env-vars ...`. Para trocar um segredo, crie uma nova versão com `gcloud secrets versions add` e faça um novo deploy.

### 4. Conferir

O deploy termina mostrando o endereço do serviço (`https://finno-java-api-....run.app`). Sem cookie, o refresh deve responder `401`:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://ENDERECO-DO-SERVICO/api/v1/auth/refresh
```

Nos logs, procure `The following 1 profile is active: "prod"` e a linha das migrações do Flyway:

```bash
gcloud run services logs read finno-java-api --region southamerica-east1 --limit 100
```

Depois, troque o endereço do rewrite em `frontend/vercel.json` pelo do serviço (veja [Frontend na Vercel](#frontend-na-vercel)).

Se o deploy falhar com **"The user-provided container failed to start and listen on the port defined provided by the PORT=8080 environment variable"**, a API encerrou antes de abrir a porta. Abra o link "Logs URL" da mensagem e procure o motivo:

- `Could not resolve placeholder 'JWT_SECRET'` (ou outra variável): falta essa variável no serviço. Rode de novo o comando do passo 3 com todas as variáveis e segredos. Ele atualiza o serviço existente, mesmo que tenha sido criado sem configuração.
- Erro de conexão com o banco: confira o `DB_URL` (endereço direto da Neon, com `?sslmode=require`), o usuário e a senha.

Se o serviço responder `403 Forbidden` a qualquer requisição, ele foi criado sem acesso público. Libere com:

```bash
gcloud run services add-iam-policy-binding finno-java-api --region southamerica-east1 \
  --member=allUsers --role=roles/run.invoker
```

### Antes de um deploy com migração que mexe em dados

A V7 ([ADR 0020](decisions/0020-livro-razao.md)) copia as movimentações e transferências para o livro-razão. Antes de enviar uma migração assim para a `main`:

1. No painel da Neon, abra **Branches** e crie um *branch* a partir do principal, com um nome como `antes-da-v7`. É uma cópia instantânea dos dados, que não interfere no banco em uso e pode ser apagada depois.
2. Faça o deploy. Nos logs, procure `Migrating schema "public" to version "7 - ledger"` e `Successfully applied 1 migration`.
3. Confira na tela os saldos das contas e os totais do mês.

A V7 compara o saldo guardado de cada conta com o saldo inicial mais as linhas do livro-razão. Se algum não bater, ela falha com `Livro-razão: N conta(s) com saldo diferente...`, nada dela é aplicado e a nova revisão não sobe: a revisão anterior continua atendendo, com o banco como estava. Nesse caso, guarde a mensagem do log e não tente de novo antes de investigar a conta.

Se a V7 for aplicada, a revisão anterior deixa de funcionar, porque as tabelas que ela usava passam a se chamar `legacy_*`. Durante os segundos entre a migração e a troca de revisão, gravações podem falhar; prefira fazer o deploy num momento sem uso. Se a nova revisão falhar depois da migração, a solução é corrigir e fazer um novo deploy, não voltar à revisão anterior. O *branch* do passo 1 guarda os dados de antes.

### Antes da V8: conferir as tabelas antigas

A V8 ([ADR 0024](decisions/0024-remocao-das-tabelas-legacy.md)) apaga `legacy_transactions` e `legacy_transfers`. Antes de enviá-la para a `main`:

1. No painel da Neon, abra **SQL Editor**, escolha o *branch* principal e rode o conteúdo de [`docs/sql/conferir-legacy.sql`](sql/conferir-legacy.sql). A consulta só lê.
2. `conta_com_saldo_diferente_do_livro` deve ser 0. Se não for, não faça o deploy.
3. As outras quatro contagens mostram itens antigos editados ou excluídos pela aplicação depois da V7. Se você não reconhecer esses números, investigue antes de seguir.
4. Confira que o *branch* `antes-da-v7` ainda existe, se quiser guardar os dados de antes do livro-razão.

Depois do deploy, procure nos logs `Migrating schema "public" to version "8 - drop legacy tables"`.

### 5. Limpar imagens antigas

Cada deploy guarda uma imagem nova no repositório `cloud-run-source-deploy` do Artifact Registry, e a cota gratuita de armazenamento é pequena. Uma política de limpeza mantém só as duas mais recentes. Salve como `politica.json`:

```json
[
  { "name": "manter-recentes", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 2 } },
  { "name": "apagar-antigas", "action": { "type": "Delete" }, "condition": { "tagState": "any" } }
]
```

E aplique, depois do primeiro deploy (que cria o repositório):

```bash
gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy \
  --location=southamerica-east1 --policy=politica.json --no-dry-run
```

### 6. Deploy automático (opcional)

Depois do primeiro deploy manual, um gatilho do Cloud Build pode publicar a API a cada push no `main`. Ele usa o `backend/cloudbuild.yaml`, que:

1. monta a imagem a partir de `backend/` (onde ficam o `Dockerfile`, o `mvnw` e o `pom.xml`);
2. guarda a imagem no repositório `cloud-run-source-deploy` do Artifact Registry;
3. publica a nova imagem no serviço `finno-java-api`, mantendo as variáveis e os segredos que o serviço já tem.

**Faça o deploy manual do passo 3 antes.** É ele que cria o serviço com as variáveis de ambiente, os segredos e o acesso público (`--allow-unauthenticated`), além do repositório de imagens. O gatilho só troca a imagem (`gcloud run services update`); se o serviço não existir, o passo `Deploy` falha com "service not found".

No console, em **Cloud Build → Gatilhos**, crie um gatilho (ou edite o que já existe):

- **Evento:** push para uma branch; **branch:** `^main$`.
- **Filtro de arquivos incluídos** (em "Mostrar filtros de arquivos incluídos e ignorados"): `backend/**`. Assim, um commit que só mexe no frontend ou nos docs não publica a API de novo.
- **Configuração:** tipo **Arquivo de configuração do Cloud Build (YAML ou JSON)**, local **Repositório**, arquivo `/backend/cloudbuild.yaml`. Não use o tipo **Dockerfile**: ele procura o arquivo na raiz e falha com `lstat /workspace/Dockerfile: no such file or directory`.
- **Variáveis de substituição** (opcional, em "Avançado"): o arquivo publica no serviço `finno-java-api` em `southamerica-east1`. Se o seu serviço tiver outro nome ou estiver em outra região, adicione `_SERVICE` e/ou `_REGION` com os valores dele. A lista em **Cloud Run → Serviços** mostra o nome e a região.
- **Conta de serviço:** a padrão do Compute Engine (`NUMERO-compute@developer.gserviceaccount.com`) serve.

A conta de serviço do gatilho precisa montar e guardar a imagem, publicar no Cloud Run e escrever os logs:

```bash
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
SA="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
for ROLE in roles/run.developer roles/iam.serviceAccountUser roles/artifactregistry.writer roles/logging.logWriter; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="$SA" --role="$ROLE" --condition=None
done
```

Para testar sem push, rode o gatilho com **Executar** no console, ou o arquivo direto, a partir da **raiz** do repositório. O `.` no fim envia o repositório inteiro, e os caminhos do arquivo partem dele:

```bash
gcloud builds submit --config backend/cloudbuild.yaml .
```

Se um passo falhar, o log em **Cloud Build → Histórico** mostra qual (`Build`, `Push` ou `Deploy`) e por quê. Um `PERMISSION_DENIED` diz qual papel falta para a conta de serviço.

### A imagem

O `backend/Dockerfile` tem duas etapas:

- **Build:** JDK 21. O Maven Wrapper baixa as dependências e empacota o jar, que depois é extraído (`-Djarmode=tools extract`). Extraído, ele sobe mais rápido: cerca de 7 s contra 10 s, num teste local com o perfil `prod`.
- **Execução:** só o JRE 21 (Alpine), com um usuário sem privilégios. A JVM usa até 75% da memória do contêiner (cerca de 290 MB em uso no teste) e compila só no nível C1, que acelera a inicialização. O perfil `prod` já vem definido na imagem.

As imagens base vêm do Docker Hub. Se ele limitar os downloads, passe outras com `--build-arg JDK_IMAGE=...` e `--build-arg JRE_IMAGE=...`.

Para testar a imagem localmente, com o banco do compose rodando:

```bash
docker build -t finno-java-api backend
docker run --rm -p 8080:8080 --add-host=host.docker.internal:host-gateway \
  -e DB_URL=jdbc:postgresql://host.docker.internal:5432/myfinance_db \
  -e DB_USERNAME=user -e DB_PASSWORD=password \
  -e JWT_SECRET="$(openssl rand -base64 32)" finno-java-api
```

### Outro serviço no lugar do Cloud Run

A API não depende do Cloud Run. Qualquer serviço que rode o contêiner do `backend/Dockerfile`, ou Java 21 com `./mvnw -DskipTests package` e `java -jar target/financas-0.0.1-SNAPSHOT.jar`, serve. Ele precisa receber `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` e `JWT_SECRET` e ter HTTPS no endereço público: o rewrite leva senhas e tokens pela internet até a API.

## Docker no desenvolvimento

O `docker-compose.yaml` continua sendo o banco local. Use-o para desenvolver sem internet, rodar o perfil `demo`, testar migrações antes de elas chegarem à Neon e rodar os testes do backend (`FinancasApplicationTests` precisa de um Postgres). A versão (18) é a mesma da Neon. Produção não usa o compose: a API vai no contêiner do `backend/Dockerfile`, e o banco fica na Neon.

Se a API recusar subir com "Migration checksum mismatch", o banco local foi criado com migrações antigas (antes da [ADR 0018](decisions/0018-migracoes-consolidadas.md)). Recrie-o com `docker compose down -v` e `docker compose up -d`; os dados locais se perdem, e o perfil `demo` cria os de exemplo de novo. Se o erro for "Found more than one migration with version", rode `./mvnw clean` (ou "Rebuild Project" no IntelliJ).
