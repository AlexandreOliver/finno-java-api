# Instrucoes para agentes

- Este repositorio contem a API Java/Spring Boot em `backend/` e o frontend React/TypeScript em `frontend/`. A documentacao compartilhada fica em `docs/`; o `docker-compose.yaml` na raiz sobe o PostgreSQL usado pelo backend.
- Antes de alterar arquitetura ou comportamento, consulte [README.md](README.md), [indice da documentacao](docs/README.md), as paginas relevantes e as ADRs em `docs/decisions/`. Itens do roadmap sao propostas, nao decisoes aprovadas.
- Ao integrar a API, confirme o contrato em `backend/src/main/java/api/financas/controllers/AuthController.java`, nos DTOs e na configuracao de seguranca; nao presuma que a documentacao esteja sincronizada. Atualmente, `POST /api/v1/auth/refresh` e `POST /api/v1/auth/logout` usam o cookie `refresh_token`. Atualize os docs pertinentes quando mudar o contrato.
- Execute comandos Maven a partir de `backend/`, usando `./mvnw` (Linux/WSL) ou `mvnw.cmd` (Windows).
- No frontend, execute comandos a partir de `frontend/`: `npm ci`, `npm run dev`, `npm run typecheck`, `npm test -- --run` e `npm run build`. `frontend/package.json` e a fonte dos scripts; `frontend/README.md` ainda e o README do template.
- Preserve o TypeScript estrito e use os testes existentes com Vitest e Testing Library; acrescente ou ajuste testes para comportamentos alterados. Nao assuma que o scaffold atual ja define padroes de design ou de acesso a API.
- Consulte o README raiz para configuracao local e use variaveis de ambiente para segredos; nunca os inclua no codigo ou em commits.