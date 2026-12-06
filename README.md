# Escoramento.com

> **Módulo Full Stack de Solicitações de Locação**  
> Plataforma operacional para solicitação, consulta e gestão de equipamentos de escoramento de solos, estacas prancha e blindagens de vala.

![Stack](https://img.shields.io/badge/Next.js-16.5-black) ![API](https://img.shields.io/badge/Express-5-111827) ![Database](https://img.shields.io/badge/MongoDB-7-47A248) ![Tests](https://img.shields.io/badge/Vitest-61%20testes-F5A?labelColor=18181B)

### Demonstração Online (Ambiente de Avaliação)
* **Frontend (Vercel):** https://web-chi-lake-56.vercel.app/
* **API (Render):** https://escoramento-api.onrender.com/
* **Chave Administrativa de Demonstração (`ADMIN_API_KEY`):** `escoramento-admin-2026`
* *Nota: A API utiliza instância gratuita no Render e hiberna após 15 minutos de inatividade; a primeira requisição pode levar ~30–50 segundos para inicializar.*


## 1. Visão Geral

O projeto entrega uma experiência pública objetiva para abrir solicitações e acompanhar documentos, além de um painel administrativo para análise de cadastros, transições de status e gestão segura dos anexos.

**Stack principal:** Node.js 22 • TypeScript 5.9 • Express 5 • Zod • Mongoose/MongoDB • Next.js 16 • React 19 • AWS SDK v3 • Docker Compose • Vitest + Supertest

---

## 2. Arquitetura e Monorepo

```text
┌──────────────────────────┐       HTTP / JSON / multipart
│ Frontend Next.js         │◄───────────────────────────────┐
│ apps/web · localhost:3000│                                │
└────────────┬─────────────┘                                │
             │                                             │
             ▼                                             │
┌──────────────────────────┐       metadados              │
│ API Express 5            │──────────────────────────►┌─────────┐
│ apps/api · localhost:3001│                           │ MongoDB │
└────────────┬─────────────┘                           │ :27017  │
             │                                         └─────────┘
             │ uploads / downloads / URLs assinadas
             ▼
┌──────────────────────────┐
│ S3 compatível            │
│ pgsty/silo · :9000       │
└──────────────────────────┘
```

```text
escoramento-fullstack-challenge/
├── apps/
│   ├── api/                         # API modular
│   │   ├── src/modules/auth/        # token público
│   │   ├── src/modules/requests/    # solicitação, estados e store
│   │   ├── src/modules/documents/   # regras e lifecycle dos anexos
│   │   ├── src/infra/storage/       # adaptadores S3 e in-memory
│   │   └── tests/                   # 61 testes Vitest/Supertest
│   └── web/                         # Next.js App Router
│       ├── app/                     # páginas públicas e admin
│       ├── components/              # layout e componentes visuais
│       ├── features/                # contexto administrativo
│       └── lib/api-client.ts        # cliente HTTP tipado
├── infrastructure/docker-compose.yml# MongoDB + silo + init-bucket
├── docs/                            # arquitetura, API e regras
└── .env.example                     # 12 variáveis configuráveis
```

Detalhes técnicos adicionais estão em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 3. Quickstart — execução do zero

### Pré-requisitos

| Recurso | Versão mínima |
|---|---:|
| Node.js | 20+ |
| npm | 10+ |
| Docker / Docker Compose | Atual |

### 4 passos

```bash
# 1. Criar configuração local
cp .env.example .env

# 2. Subir MongoDB e storage compatível com S3
 docker compose -f infrastructure/docker-compose.yml up -d

# 3. Instalar dependências do monorepo
npm install

# 4. Executar API e frontend
npm run dev
```

| Serviço | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API | http://localhost:3001 |
| Silo/S3 | http://localhost:9000 |
| Console Silo | http://localhost:9001 |
| MongoDB | mongodb://localhost:27017 |

### Variáveis de ambiente

| Variável | Responsabilidade |
|---|---|
| `PORT` | Porta HTTP da API: `3001`. |
| `CORS_ORIGIN` | Origem autorizada pelo CORS: `http://localhost:3000`. |
| `MONGODB_URI` | Conexão com MongoDB. |
| `ADMIN_API_KEY` | Chave compartilhada da autenticação administrativa; nunca é enviada pelo frontend como configuração pública. |
| `S3_ENDPOINT` | Endpoint interno usado pelo servidor/API para operações S3. |
| `S3_PUBLIC_ENDPOINT` | Endpoint usado ao assinar URLs acessíveis pelo navegador. |
| `S3_REGION` | Região enviada ao AWS SDK. |
| `S3_BUCKET` | Bucket privado dos documentos. |
| `S3_ACCESS_KEY_ID` | Credencial de acesso ao storage. |
| `S3_SECRET_ACCESS_KEY` | Secret da credencial de acesso ao storage. |
| `S3_FORCE_PATH_STYLE` | Ativa URLs S3 no formato path-style para pgsty/silo. |
| `NEXT_PUBLIC_API_URL` | URL base usada pelo navegador para consumir a API. |

> `S3_ENDPOINT` resolve dentro da rede Docker; `S3_PUBLIC_ENDPOINT` resolve no navegador. Em execução local ambos podem apontar para `http://localhost:9000`.

O Compose cria o bucket `escoramento-documents` e remove acesso público anônimo por meio do serviço `init-bucket`.

---

## 4. Regras de Negócio e Estados

```text
PENDING
  ├── UNDER_REVIEW
  │     ├── APPROVED  (estado final)
  │     └── CANCELLED (estado final)
  └── CANCELLED       (estado final)

Qualquer transição a partir de APPROVED ou CANCELLED é bloqueada.
```

| Estado / Operação | Editar cadastro | Alterar status | Adicionar/Substituir/Remover documento |
|---|:---:|:---:|:---:|
| `PENDING` | ✅ | `UNDER_REVIEW` ou `CANCELLED` | ✅ |
| `UNDER_REVIEW` | ✅ | `APPROVED` ou `CANCELLED` | ✅ |
| `APPROVED` | ❌ | ❌ | ❌ |
| `CANCELLED` | ❌ | ❌ | ❌ |

Detalhes completos em [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md).

---

## 5. Contratos da API REST

Base local: `http://localhost:3001`

### 11 rotas operacionais

| # | Método | Endpoint | Autenticação | Entrada | Sucesso |
|---:|---|---|---|---|---|
| 1 | `POST` | `/requests` | — | multipart: 4 campos + `files` | `201` id/token/status |
| 2 | `GET` | `/public/requests/:id` | `X-Access-Token` | params `id` | `200` dados públicos |
| 3 | `GET` | `/public/requests/:id/documents/:docId/download-url` | `X-Access-Token` | params | `200` URL/expiração |
| 4 | `GET` | `/admin/requests` | Bearer key | `page`, `limit`, `status` | `200` lista paginada |
| 5 | `GET` | `/admin/requests/:id` | Bearer key | params `id` | `200` solicitação |
| 6 | `PATCH` | `/admin/requests/:id` | Bearer key | campos cadastrais | `200` solicit. atualizada |
| 7 | `PATCH` | `/admin/requests/:id/status` | Bearer key | `{ "status": "..." }` | `200` solicit. atualizada |
| 8 | `POST` | `/admin/requests/:id/documents` | Bearer key | multipart `file` | `201` documento |
| 9 | `PUT` | `/admin/requests/:id/documents/:docId` | Bearer key | multipart `file` | `200` documento |
| 10 | `DELETE` | `/admin/requests/:id/documents/:docId` | Bearer key | params | `204` sem corpo |
| 11 | `GET` | `/admin/requests/:id/documents/:docId/download-url` | Bearer key | params | `200` URL/expiração |

Além dessas rotas, `GET /health` informa disponibilidade da API e conexão MongoDB.

### Payloads reais

**Criação:**

```json
{
  "name": "Construtora Alfa Engenharia",
  "email": "carlos.mendes@construtoraalfa.com.br",
  "phone": "(11) 99999-9999",
  "description": "Locação de estacas prancha e blindagens de vala para escavação de 8 metros."
}
```

**Resposta `201`:**

```json
{
  "id": "0fa1c2b3-d4e5-4f67-890a-bcdef1234567",
  "accessToken": "token-de-32-bytes-entregue-uma-unica-vez",
  "status": "PENDING",
  "createdAt": "2026-12-05T15:30:00.000Z"
}
```

**Formato único de erro:**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados de solicitação inválidos",
    "details": []
  }
}
```

### Códigos HTTP

| HTTP | Subcódigo(s) | Quando ocorre |
|---:|---|---|
| `400` | `VALIDATION_ERROR` | Dados, parâmetros ou campos inválidos. |
| `401` | `UNAUTHORIZED` | Chave administrativa ausente ou inválida. |
| `404` | `NOT_FOUND` | Recurso inexistente; consulta pública unifica identificador/token inválidos. |
| `409` | `REQUEST_FINALIZED` | Mutação em estado final. |
| `409` | `INVALID_STATUS_TRANSITION` | Transição não permitida pela máquina de estados. |
| `409` | `DOCUMENT_LIMIT_REACHED` | Mais de 5 documentos. |
| `409` | `CONCURRENT_UPDATE` | Estado ou documento mudou entre leitura e escrita. |
| `413` | `FILE_TOO_LARGE` | Arquivo acima de 10 MB. |
| `415` | `UNSUPPORTED_FILE_TYPE` | Assinatura binária não aceita. |
| `429` | `RATE_LIMITED` | Mais de 15 criações por IP em `POST /requests` ou 30 tentativas por IP nas rotas `/public`, em 15 minutos. |
| `503` | `STORAGE_UNAVAILABLE` | Serviço de armazenamento indisponível. |
| `500` | `INTERNAL_ERROR` | Falha inesperada não mapeada. |

A coleção pronta está em [docs/api-requests.http](docs/api-requests.http).

---

## 6. Segurança e Consistência S3 ↔ MongoDB

```text
CRIAR / ADICIONAR
Cliente ──► Upload S3 ──► Persistir documento/solicitação ──► Sucesso
                       └── falha MongoDB/S3 ──► remover objetos enviados

SUBSTITUIR (PUT)
Upload novo objeto ──► atualizar documentId no MongoDB ──► remover objeto antigo
                 └── falha no banco ──► remover novo objeto

REMOVER (DELETE)
Remover metadado no MongoDB ──► remover objeto S3
                           └── falha S3 ──► metadado já removido; registrar orphan warning
```

| Operação | Ordem | Compensação em falha |
|---|---|---|
| Criar solicitação | validar → gerar token/id → upload dos objetos → criar registro | Remove todos os objetos já enviados. |
| Adicionar documento | validar limite/estado → upload novo objeto → inserir documento | Remove o objeto novo. |
| Substituir (`PUT`) | upload novo objeto → trocar documento atomicamente → remover antigo | Remove o novo objeto se o banco rejeitar; antigo é preservado até sucesso. |
| Remover (`DELETE`) | validar estado/documento → remover metadado atomicamente → remover objeto | Falha de storage é registrada como chave órfã; operação permanece resiliente. |

- **Magic bytes:** PDF (`%PDF-`), PNG (assinatura 8 bytes) e JPEG (FF D8 FF).
- **Limites:** máximo 10 MB por arquivo e 5 arquivos por solicitação.
- **Token público:** 32 bytes aleatórios, persistido apenas como hash SHA-256.
- **Verificação:** `timingSafeEqual` evita comparação variável quanto ao tempo.
- **Download:** URL assinada válida por 60 segundos e `Content-Disposition: attachment`.

---

## 7. Suíte de Testes

```bash
npm test
npm run build
```

Os **61 testes** cobrem validações Zod, máquinas de estado, *magic bytes*, limites de documentos, persistência e concorrência no MongoDB real, compensação S3/MongoDB, criação e consulta por token, rate limits público e de criação, rotas administrativas e cenários de concorrência. O build compila estritamente a API e gera o frontend Next.js.

Use [docs/api-requests.http](docs/api-requests.http) para testar manualmente as rotas via REST Client ou ferramenta equivalente.

---

## 8. Decisões Técnicas e Hipóteses

| Tema | Decisão / hipótese | Justificativa |
|---|---|---|
| Arquitetura | Monólito modular em monorepo | Menor complexidade operacional e domínio separado por módulos. |
| Identificação pública | ID opaco + token de 32 bytes | Evita exposição direta e enumeração por hash/404 unificado. |
| Admin | `ADMIN_API_KEY` no backend e React state | Atende autenticação simulada sem persistência no navegador. |
| Documentos | Magic bytes + limite de 5 × 10 MB | Segurança além da extensão enviada pelo cliente. |
| Estado final | Congelamento total | `APPROVED`/`CANCELLED` tornam cadastro, status e anexos imutáveis. |
| Limites cadastrais | Nome 2–100, e-mail 254, telefone 10–15 dígitos, descrição 10–2000 | Hipótese adotada para limites claros da interface e API. |
| Substituição | Endpoint `PUT` dedicado ao documento | Mantém o `docId` e permite troca atomicamente sem recriar a solicitação. |

---

## 9. Uso de IA no Desenvolvimento

Agentes de IA apoiaram planejamento arquitetural, scaffolding, implementação assistida, geração de testes e documentação. Toda alteração foi revisada pela candidata, com validação de contratos, execução real da infraestrutura Docker/Silo, `npm test`, `npm run build` e testes manuais no navegador. Resultados de testes e decisões técnicas permanecem critérios finais da entrega.

---

## 10. Limitações Conhecidas

- AWS S3 real não foi testado por ausência de conta; o adaptador usa a API S3 compatível e está pronto para AWS via `.env`.
- Token público não expira e não possui recuperação.
- URL assinada de 60 segundos pode ser compartilhada durante sua validade.
- Rate limiting usa memória local e deve migrar para Redis em múltiplas instâncias.
- Não há varredura antivírus; futura implementação pode usar fila/worker assíncrono.
- Admin não possui usuários ou auditoria persistida.
- Pode ocorrer arquivo órfão após queda abrupta entre S3/MongoDB; recomenda-se reconciliação periódica.

Documentação complementar:

- [Arquitetura](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Regras de negócio](docs/BUSINESS_RULES.md)
- [Decisões](docs/DECISIONS.md)
