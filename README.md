# Finno

API REST para Sistema de Gestão Financeira Pessoal. Projeto de portfólio construído com Java 21 e Spring Boot.

> Esse Projeto é uma implementação em java do [finno](https://github.com/AlexandreOliver/finno)

> API com autenticação stateless por JWT, pensada como base para uma evolução multi-plataforma, incluindo aplicativo mobile.

---

## Stack

- **Linguagem:** Java 21
- **Framework:** Spring Boot 4.1.0
- **Persistência:** Spring Data JPA + PostgreSQL
- **Build:** Maven
- **Ambiente local:** Docker Compose (PostgreSQL)
- **Autenticação:** Spring Security + JWT (HS256)

---

## Documentação

 - [Docs](docs/README.md)

---

## Arquitetura

O fluxo principal segue uma arquitetura em camadas simples:

```text
HTTP → Controller → Service → Repository → Entity (JPA) → PostgreSQL
          ↕
         DTOs
```

- **Controllers** recebem requisições HTTP, validam DTOs e formam as respostas.
- **Services** coordenam os casos de uso e as regras de negócio.
- **Repositories** consultam e persistem dados.
- **Entities** representam o modelo de persistência JPA.
- **DTOs** definem os contratos da API; entities não devem ser retornadas diretamente.

Value objects e modelos de domínio separados são usados quando tornam uma regra mais clara ou segura, sem serem exigidos para toda funcionalidade. A estrutura do backend está em `backend/src/main/java/api/financas/`: `controllers`, `services`, `persistence`, `entity`, `dtos`, além de `domain` e `enums`.

Essa abordagem substitui a separação mais estrita anterior. A decisão e seus trade-offs estão registrados na [ADR 0005](docs/decisions/0005-simplified-layered-architecture.md). Outras decisões relevantes incluem:

- **Migrações**: banco de dados versionado com Flyway.
- **Autenticação**: access tokens JWT e refresh tokens rotacionados, conforme as [ADRs de autenticação](docs/decisions/README.md).

## Estrutura do repositório

```text
.
├── backend/       # API Java/Spring Boot e Maven
├── frontend/      # Aplicação React/TypeScript e package.json
├── docs/          # Documentação compartilhada do projeto
└── docker-compose.yaml
```

Abra a **raiz do repositório** como projeto no IntelliJ. O Maven do backend fica em `backend/pom.xml`; o IntelliJ pode importar esse arquivo como projeto Maven sem mover a raiz do projeto. Para o frontend, use o suporte JavaScript/TypeScript do IntelliJ IDEA Ultimate e configure o Node.js do ambiente. O `frontend/package.json` disponibiliza os scripts `dev`, `typecheck`, `test` e `build`, que podem ser executados pelo painel npm ou pelo terminal integrado, com `frontend/` como diretório de trabalho.

O backend e o frontend continuam sendo aplicações separadas, com dependências e comandos próprios. Não adicione `frontend/` como fonte Java nem exclua sua pasta da indexação se pretende editar o frontend no IntelliJ.

### Configuração inicial no IntelliJ

1. Abra a raiz do repositório (`finno-java-api`), não apenas `backend/`.
2. Se o Maven não for importado automaticamente, adicione `backend/pom.xml` como projeto Maven.
3. Configure um Node.js instalado no ambiente em **Settings → Languages & Frameworks → JavaScript Runtime** e habilite o gerenciador npm para `frontend/package.json`.
4. Execute os scripts do frontend pelo painel npm; para subir a API, use a configuração Spring Boot ou o terminal com diretório de trabalho `backend/`.

O suporte completo a JavaScript/TypeScript e ao painel npm requer IntelliJ IDEA Ultimate com o plugin JavaScript and TypeScript habilitado. O Community permite manter o repositório aberto e usar o terminal integrado, mas não oferece os mesmos recursos de edição e execução para o frontend.

---

## Como rodar localmente

```bash
# 1. Subir o banco de dados
docker compose up -d

# 2. Configurar variáveis de ambiente
#    - DB_USERNAME, DB_PASSWORD
#    - JWT_SECRET: chave aleatória Base64 com pelo menos 256 bits
#    - JWT_EXPIRATION_SECONDS (opcional; padrão 900)
#    - JWT_REFRESH_EXPIRATION_SECONDS (opcional; padrão 2592000)

# 3. Rodar a API (a partir de backend/)
cd backend
./mvnw spring-boot:run
```

A chave JWT pode ser gerada com `openssl rand -base64 32`. Nunca use uma chave de exemplo em produção. A aplicação sobe em `http://localhost:8080` (porta configurável em `application.properties`).

### Autenticação

- `POST /api/v1/auth/register` - Para criar um usuario forneça `email`, `nome` e `senha`.
- `POST /api/v1/auth/login` - Login com `email` e `password`; retorna o access token e define o cookie `HttpOnly` de refresh token.
- `POST /api/v1/auth/refresh` - Rotaciona o refresh token enviado por cookie e retorna um novo access token.
- `POST /api/v1/auth/logout` - Revoga a família de refresh tokens da sessão e limpa o cookie.
- Veja o [fluxo de autenticação](docs/flows/authentication.md) para detalhes.
- Envie `Authorization: Bearer <accessToken>` nas demais rotas; sem token válido elas respondem `401`.

---

## Estrutura de branches e commits

- Uma branch por módulo funcional (`feature/01-arquitetura-inicial`, `feature/02-design-banco`, ...)
- Commits seguindo [Conventional Commits](https://www.conventionalcommits.org/), escopo = módulo:
  ```
  feat(banco): cria entidade Transacao com enum TipoTransacao
  fix(servico): corrige cálculo de saldo ao excluir transação
  ```

---

## Licença

Projeto de portfólio pessoal — uso livre para fins de estudo e referência.
