# ADR 0019: API no Google Cloud Run

- Status: Adotada

## Contexto

A produção tem o banco na Neon, em São Paulo, e o frontend na Vercel, que repassa `/api` para a API ([ADR 0017](0017-ambientes-local-e-producao.md)). Faltava escolher onde a API roda.

Os requisitos:

- **Custo zero** para um projeto pessoal, com pouco uso.
- **Perto do banco.** Cada requisição faz várias consultas; com a API longe de São Paulo, cada uma soma dezenas de milissegundos.
- **Memória para a JVM.** A API com Spring usa perto de 300 MB em execução; planos de 256 MB não servem.
- **HTTPS** no endereço público, porque o rewrite leva senhas e tokens até a API.
- **Pouca manutenção:** sem servidor para atualizar.

## Decisão

- **A API roda no Google Cloud Run, na região `southamerica-east1` (São Paulo).**
- **Desliga sem uso:** mínimo de 0 instâncias, para ficar na cota gratuita. Máximo de 1 instância, para limitar o custo e as conexões abertas na Neon. 512 MiB de memória e 1 CPU, com mais CPU na inicialização (*startup CPU boost*).
- **Imagem própria, montada pelo `backend/Dockerfile`:**
  - o build usa o JDK 21 e o Maven Wrapper;
  - a execução usa só o JRE 21 (Alpine), com usuário sem privilégios e o perfil `prod` definido;
  - o jar é extraído antes de rodar, e a JVM compila só no nível C1. Os dois encurtam a inicialização, que é o que pesa quando a instância acorda.
- **Segredos no Secret Manager:** `JWT_SECRET` e `DB_PASSWORD` chegam ao serviço como segredos. As demais variáveis são comuns.
- **Limpeza de imagens:** o Artifact Registry mantém só as duas imagens mais recentes, para não passar da cota gratuita de armazenamento.

O passo a passo está em [ambientes e deploy](../deploy.md#api-no-google-cloud-run).

## Alternativas descartadas

- **Planos gratuitos de Render ou Koyeb.** Também desligam sem uso, mas não têm região no Brasil, e o Render exige Dockerfile para Java de qualquer forma.
- **Railway.** Mais simples de configurar, sem Dockerfile, e não desliga. Mas é pago depois do crédito inicial e não tem região no Brasil.
- **Fly.io.** Tem região em São Paulo, mas não tem mais plano gratuito para contas novas.
- **VM "Always Free" da Oracle Cloud em São Paulo.** Sem demora no primeiro acesso, porque fica sempre ligada. Em troca, exige administrar o servidor: Java, HTTPS, atualizações e reinícios. Além disso, nem sempre há capacidade para criar as máquinas gratuitas.
- **Deixar uma instância sempre ligada no Cloud Run (mínimo de 1).** Elimina a espera, mas sai da cota gratuita.
- **Build automático por buildpacks, sem Dockerfile.** Funciona, mas dá menos controle sobre o tamanho da imagem e as opções da JVM, que são o que encurta a inicialização.

## Consequências

- **O primeiro acesso depois de uma pausa demora.** A instância leva alguns segundos para subir: num teste local, cerca de 7 s até a API responder. A Neon gratuita também suspende o banco parado e leva um instante para voltar. As requisições seguintes são normais. Se a espera incomodar, a solução é uma instância mínima, que é paga.
- **O Google exige uma conta de faturamento com cartão**, mesmo dentro da cota gratuita. Um alerta de orçamento avisa se algum uso passar dela.
- **A imagem não depende do Cloud Run.** O mesmo `Dockerfile` roda em qualquer serviço de contêiner, e a configuração continua só em variáveis de ambiente.
- Como a instância desliga, tarefas agendadas dentro da API não rodariam com ela parada. Hoje não há nenhuma.

## Referências

- [Ambientes e deploy](../deploy.md)
- Código: `backend/Dockerfile`, `backend/.dockerignore` e `backend/cloudbuild.yaml` (deploy automático pelo gatilho do Cloud Build)
