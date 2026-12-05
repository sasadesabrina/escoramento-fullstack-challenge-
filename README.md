# Escoramento.com - Full Stack Challenge

## Pré-requisitos

- Node.js 20 ou superior
- npm 10 ou superior
- Docker com Docker Compose

## Configuração local

1. Copie `.env.example` para `.env` e ajuste as variáveis necessárias.
2. Inicie a infraestrutura:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

3. Instale as dependências:

```bash
npm install
```

4. Inicie a API e o frontend:

```bash
npm run dev
```

- API: `http://localhost:3001`
- Frontend: `http://localhost:3000`
- S3/Silo: `http://localhost:9000`
- MongoDB: `localhost:27017`

## Testes

```bash
npm test
npm run build
```

## Saúde da API

`GET /health`

- `200 OK`: API disponível e MongoDB conectado.
- `503 Service Unavailable`: banco MongoDB indisponível.

## Infraestrutura

O Compose sobe MongoDB e o Silo, uma implementação compatível com S3. O serviço `init-bucket` cria o bucket privado configurado em `S3_BUCKET` e remove o acesso público anônimo.
