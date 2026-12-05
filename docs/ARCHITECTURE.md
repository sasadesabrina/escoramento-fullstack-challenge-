# Arquitetura Técnica

## Visão executiva

```text
Browser / Operador
        │ HTTP JSON + multipart/form-data
        ▼
Next.js App Router (:3000)
        │ NEXT_PUBLIC_API_URL
        ▼
Express 5 API (:3001)
        ├────────────► MongoDB (:27017)
        │                 metadados e documentos
        └────────────► S3 compatível (:9000)
                          objetos privados
```

A solução usa **npm workspaces** em monorepo e um monólito modular. Não há microsserviços: módulos compartilham processo e infraestrutura, reduzindo complexidade sem misturar responsabilidades.

## Estrutura

| Área | Responsabilidade |
|---|---|
| `apps/api/src/modules/auth` | geração e validação de token público. |
| `apps/api/src/modules/requests` | solicitação, máquina de estados, schemas e store. |
| `apps/api/src/modules/documents` | lifecycle, validação binária e URLs de download. |
| `apps/api/src/infra` | conexão MongoDB e adaptadores de storage. |
| `apps/api/tests` | testes unitários e integração HTTP/Mongo/S3. |
| `apps/web/app` | páginas públicas e administrativas. |
| `apps/web/features/admin` | contexto da chave administrativa em memória. |
| `apps/web/lib/api-client.ts` | contrato HTTP tipado e tradução de erros. |
| `infrastructure` | Docker Compose e criação automática do bucket. |

## Fluxo de uma solicitação

```text
POST /requests
  ├─ validar JSON multipart com Zod
  ├─ validar contagem ≤ 5 e tamanho ≤ 10 MB
  ├─ detectar MIME por magic bytes
  ├─ gerar id e token de 32 bytes
  ├─ enviar objetos ao storage
  └─ persistir metadados no MongoDB
       └─ falha ─► remover objetos enviados
```

## Ciclo S3 ↔ MongoDB

```text
Criar/Adicionar:
  validar estado ─► upload S3 ─► persistir metadado
                                      └─ erro: deletar novo objeto

Substituir:
  validar estado/doc ─► upload novo objeto ─► troca atomicamente no MongoDB
                                             └─ sucesso: delete antigo
                                             └─ erro: delete novo

Remover:
  validar estado/doc ─► delete atomicamente no MongoDB ─► delete S3
                                                             └─ erro: registrar chave órfã
```

A consistência compensatória não elimina risco de queda abrupta, mas cobre falhas observáveis entre os adaptadores.

## Ambiente

- `MONGODB_URI`: metadados e concorrência.
- `S3_ENDPOINT`: operações servidor/SDK.
- `S3_PUBLIC_ENDPOINT`: origem de URLs assinadas entregues ao navegador.
- `NEXT_PUBLIC_API_URL`: origem usada pelo navegador.
- `ADMIN_API_KEY`: autenticação simulada no backend.

O frontend não recebe nem persiste `ADMIN_API_KEY`; ela existe apenas no contexto React em memória.
