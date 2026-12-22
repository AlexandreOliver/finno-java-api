# Imagem da API para produção (Cloud Run ou qualquer serviço de contêiner). ADR 0019.
# Build a partir de backend/:  docker build -t finno-api .

# Imagens base trocáveis, por exemplo por um espelho se o Docker Hub limitar os downloads:
#   --build-arg JDK_IMAGE=public.ecr.aws/docker/library/eclipse-temurin:21-jdk-alpine
ARG JDK_IMAGE=eclipse-temurin:21-jdk-alpine
ARG JRE_IMAGE=eclipse-temurin:21-jre-alpine

# ---- Build: compila e empacota com o Maven Wrapper do projeto ----
FROM ${JDK_IMAGE} AS build
WORKDIR /workspace

# Dependências primeiro: só são baixadas de novo quando o pom.xml muda.
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -q -B dependency:go-offline

COPY src src
RUN ./mvnw -q -B -DskipTests package \
    && cp target/financas-*.jar app.jar \
    # Extrai o jar: a aplicação sobe mais rápido sem ler jars aninhados.
    && java -Djarmode=tools -jar app.jar extract --destination extracted

# ---- Execução: só o JRE e a aplicação extraída ----
FROM ${JRE_IMAGE}
WORKDIR /app

RUN addgroup -S finno && adduser -S finno -G finno
COPY --from=build --chown=finno:finno /workspace/extracted ./
USER finno

# A memória da JVM acompanha o limite do contêiner (512 MiB no Cloud Run). O compilador
# só no nível C1 deixa a inicialização mais rápida, que importa quando a instância acorda.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:TieredStopAtLevel=1 -XX:+UseSerialGC" \
    SPRING_PROFILES_ACTIVE=prod

# O Cloud Run informa a porta em PORT (8080); a API lê essa variável.
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
