# Ambientes e deploy

O Finno roda em dois ambientes. A separação e o motivo de cada escolha estão na [ADR 0017](decisions/0017-ambientes-local-e-producao.md).

| | Local | Produção |
|---|---|---|
| Banco | PostgreSQL 18 do `docker-compose.yaml` | PostgreSQL 18 na Neon |
| API | `./mvnw spring-boot:run`, perfil `local` (padrão) | Serviço de hospedagem ainda não escolhido, perfil `prod` |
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
2. **Quando a API estiver no ar, troque o endereço do rewrite** em `frontend/vercel.json`, hoje `https://finno-api.example.com` (um endereço de exemplo que não responde):

   ```json
   { "source": "/api/:path*", "destination": "https://ENDERECO-DA-API/api/:path*" }
   ```

   Até lá, o frontend publica, mas o login falha.
3. Não defina `VITE_API_BASE_URL`.

A Vercel não aceita variáveis de ambiente no `vercel.json`. O endereço da API fica no arquivo, e não é segredo: quem abre o frontend já acessa a API por ele.

## API: o que qualquer serviço precisa

O serviço ainda não foi escolhido. Qualquer um que rode Java serve:

- Java 21.
- Build, a partir de `backend/`: `./mvnw -DskipTests package`. Gera `target/financas-0.0.1-SNAPSHOT.jar`.
- Execução: `java -jar target/financas-0.0.1-SNAPSHOT.jar`.
- Variáveis: `SPRING_PROFILES_ACTIVE=prod`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` e, se o serviço exigir, `PORT`.
- HTTPS no endereço público. O rewrite leva senhas e tokens pela internet até a API, então use o endereço `https://` no `vercel.json`.

Se o serviço montar a aplicação a partir de um contêiner, será preciso um `backend/Dockerfile`, que ainda não existe. O `docker-compose.yaml` da raiz só sobe o banco local e não é usado em produção.

## Docker no desenvolvimento

O `docker-compose.yaml` continua sendo o banco local. Use-o para desenvolver sem internet, rodar o perfil `demo`, testar migrações antes de elas chegarem à Neon e rodar os testes do backend (`FinancasApplicationTests` precisa de um Postgres). A versão (18) é a mesma da Neon.

Se a API recusar subir com "Migration checksum mismatch", o banco local foi criado com migrações antigas (antes da [ADR 0018](decisions/0018-migracoes-consolidadas.md)). Recrie-o com `docker compose down -v` e `docker compose up -d`; os dados locais se perdem, e o perfil `demo` cria os de exemplo de novo. Se o erro for "Found more than one migration with version", rode `./mvnw clean` (ou "Rebuild Project" no IntelliJ).
