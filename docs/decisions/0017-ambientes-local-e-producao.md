# ADR 0017: Ambientes local e de produção

- Status: Adotada

## Contexto

O projeto só rodava localmente. A configuração da API misturava o que vale em qualquer lugar com o que só serve na máquina de desenvolvimento:

- O endereço do banco estava fixo em `localhost`, sem variável de ambiente.
- A chave JWT tinha um valor padrão commitado. Sem `JWT_SECRET`, a API subiria em produção com uma chave pública, e qualquer pessoa poderia gerar tokens válidos.
- O SQL ia para o log em todos os ambientes.

A produção terá o banco na Neon (PostgreSQL 18) e o frontend na Vercel. O serviço da API ainda não foi escolhido.

O cookie de refresh é `Secure` e `SameSite=Strict` ([ADR 0004](0004-refresh-token-rotation.md)). Com os domínios gratuitos dos serviços (`*.vercel.app` e o da API), frontend e API seriam sites diferentes, e o navegador não enviaria o cookie. O usuário seria deslogado quando o access token expirasse.

## Decisão

### Perfis Spring

- `application.properties` guarda só o que vale em todo lugar. `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` e `JWT_SECRET` não têm valor padrão: sem eles, a API não sobe.
- `local` é o perfil padrão (`spring.profiles.default`). Ele tem os valores de desenvolvimento: o banco do `docker-compose.yaml`, uma chave JWT pública, o CORS para `http://localhost:3000` e o SQL no log. Os testes rodam nele.
- `prod` é ativado com `SPRING_PROFILES_ACTIVE=prod`. Ele desliga o SQL no log e ajusta o pool de conexões para a Neon, que suspende o banco parado e encerra as conexões.
- `demo` ativa junto o `local` (`spring.profiles.group.demo`). Assim os dados fictícios nunca sobem sem os valores locais, e o comando de demonstração continua o mesmo.
- `server.port` lê `PORT`, que a maioria dos serviços de hospedagem define.

### Mesma origem em produção, pelo rewrite da Vercel

- O frontend chama a API por caminhos relativos (`/api/...`), como já fazia com o proxy do Vite. Em produção, o `frontend/vercel.json` repassa `/api/*` para o endereço público da API.
- O navegador só fala com a origem do frontend, então o cookie de refresh funciona sem domínio próprio.
- **O CORS fica desligado em produção.** `FRONTEND_ORIGIN` passa a aceitar uma lista separada por vírgulas, e vazia não libera nenhuma origem. O valor padrão `http://localhost:3000` saiu da configuração comum e ficou só no perfil `local`.

### Docker

O `docker-compose.yaml` continua sendo só o banco local, na mesma versão da Neon. Ele não é usado em produção.

## Alternativas descartadas

- **Domínio próprio com subdomínios (`app.` e `api.`).** Também resolve o cookie, mas exige comprar e configurar um domínio e manter o CORS em produção. Continua possível depois: basta definir `VITE_API_BASE_URL` e `FRONTEND_ORIGIN`.
- **Afrouxar o cookie para `SameSite=None`.** Funcionaria entre sites diferentes, mas abriria as rotas de refresh e logout a requisições disparadas por outros sites (CSRF), justamente o que o `Strict` evita.
- **Manter valores padrão na configuração comum e sobrescrever em produção.** Uma variável esquecida faria a API subir com a chave pública ou apontar para `localhost` sem nenhum aviso. Falhar ao subir é mais seguro.
- **Usar o banco da Neon também no desenvolvimento.** Dispensaria o Docker, mas os testes e o perfil `demo` gravariam no mesmo lugar que os dados reais, e desenvolver exigiria internet.
- **Endereço da API em variável de ambiente da Vercel.** A Vercel não aceita variáveis no `vercel.json`. Uma função de proxy resolveria, mas seria código a mais para um valor que não é segredo.

## Consequências

- Rodar a API fora do perfil `local` exige as quatro variáveis obrigatórias. Uma configuração incompleta falha ao subir, com o nome da variável que falta.
- Por trás do rewrite, cada chamada à API passa pela Vercel, o que soma um pouco de latência.
- O endereço da API fica escrito no `frontend/vercel.json` e precisa ser trocado quando o serviço for escolhido. Até lá, o arquivo aponta para um endereço de exemplo.
- A chave JWT de desenvolvimento continua no repositório, agora só no perfil `local`. Ela não deve ser usada em nenhum outro ambiente.
- A API continua acessível direto pelo endereço público dela. É a autenticação que protege as rotas, não o CORS nem o rewrite.

## Referências

- [Ambientes e deploy](../deploy.md)
- Código: `backend/src/main/resources/application*.properties`, `corsConfigurationSource` em `backend/src/main/java/api/financas/config/SecurityConfiguration.java` e `frontend/vercel.json`
