# Instrucoes para agentes

- Este repositorio contem a API Java/Spring Boot em `src/` e o frontend React/TypeScript em `frontend/`.
- Antes de alterar arquitetura ou comportamento, consulte [README.md](README.md), [indice da documentacao](docs/README.md), as paginas relevantes e as ADRs em `docs/decisions/`. Itens do roadmap sao propostas, nao decisoes aprovadas.
- Ao integrar a API, confirme o contrato no controller, DTOs e configuracao de seguranca atuais; nao presuma que a documentacao esteja sincronizada. Em particular, `AuthController` implementa `GET /api/v1/auth/refresh` e `GET /api/v1/auth/logout` usando cookie, enquanto o README e o fluxo documentado descrevem `POST` e token no corpo. Atualize os docs pertinentes quando mudar o contrato.
- No frontend, execute comandos a partir de `frontend/`: `npm ci`, `npm run dev`, `npm run typecheck`, `npm test -- --run` e `npm run build`. `frontend/package.json` e a fonte dos scripts; `frontend/README.md` ainda e o README do template.
- Preserve o TypeScript estrito e use os testes existentes com Vitest e Testing Library; acrescente ou ajuste testes para comportamentos alterados. Nao assuma que o scaffold atual ja define padroes de design ou de acesso a API.
- Consulte o README raiz para configuracao local e use variaveis de ambiente para segredos; nunca os inclua no codigo ou em commits.