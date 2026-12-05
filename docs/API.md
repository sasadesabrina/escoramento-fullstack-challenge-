# Referência da API

Base local: `http://localhost:3001`

## Resposta padrão de erro

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados de solicitação inválidos",
    "details": []
  }
}
```

## Rotas da aplicação

| Método | Endpoint | Header | Entrada | Resposta |
|---|---|---|---|---|
| `GET` | `/health` | — | — | `200` API/DB disponível; `503` indisponível |
| `POST` | `/requests` | — | multipart `name`, `email`, `phone`, `description`, `files[]` | `201` id/token/status |
| `GET` | `/public/requests/:id` | `X-Access-Token` | identificador na URL | `200` solicitação pública |
| `GET` | `/public/requests/:id/documents/:docId/download-url` | `X-Access-Token` | id e docId | `200` URL assinada |
| `GET` | `/admin/requests` | `Authorization: Bearer <key>` | `page`, `limit`, `status` | `200` lista paginada |
| `GET` | `/admin/requests/:id` | `Authorization: Bearer <key>` | id | `200` solicitação |
| `PATCH` | `/admin/requests/:id` | `Authorization: Bearer <key>` | campos cadastrais | `200` solicitação atualizada |
| `PATCH` | `/admin/requests/:id/status` | `Authorization: Bearer <key>` | `{ "status": "UNDER_REVIEW" }` | `200` solicitação atualizada |
| `POST` | `/admin/requests/:id/documents` | `Authorization: Bearer <key>` | multipart `file` | `201` documento |
| `PUT` | `/admin/requests/:id/documents/:docId` | `Authorization: Bearer <key>` | multipart `file` | `200` documento substituído |
| `DELETE` | `/admin/requests/:id/documents/:docId` | `Authorization: Bearer <key>` | id/docId | `204` sem conteúdo |
| `GET` | `/admin/requests/:id/documents/:docId/download-url` | `Authorization: Bearer <key>` | id/docId | `200` URL assinada |

## Criação pública

```http
POST /requests HTTP/1.1
Content-Type: multipart/form-data

name=Construtora Alfa Engenharia
email=carlos.mendes@construtoraalfa.com.br
phone=(11) 99999-9999
description=Locação de estacas prancha e blindagens de vala.
```

```json
{
  "id": "9e51dd20-a79d-4ce7-9e2f-3e7a0bd3d211",
  "accessToken": "token-gerado-com-32-bytes",
  "status": "PENDING",
  "createdAt": "2026-12-05T16:00:00.000Z"
}
```

## Consulta pública

```http
GET /public/requests/9e51dd20-a79d-4ce7-9e2f-3e7a0bd3d211 HTTP/1.1
X-Access-Token: token-gerado-com-32-bytes
```

O token é enviado exclusivamente no header. Nunca deve aparecer na URL ou em query string.

## Paginação administrativa

`page` começa em 1. `limit` aceita 1–100. A interface usa `limit=10`.

```http
GET /admin/requests?page=1&limit=10&status=PENDING
Authorization: Bearer change-this-local-admin-key
```

```json
{
  "data": [],
  "page": 1,
  "limit": 10,
  "total": 0,
  "totalPages": 0
}
```

## Códigos padronizados

| HTTP | Código | Mensagem/efeito |
|---:|---|---|
| `400` | `VALIDATION_ERROR` | Dados ou parâmetros inválidos. |
| `401` | `UNAUTHORIZED` | Chave administrativa inválida. |
| `404` | `NOT_FOUND` | Recurso inexistente ou consulta pública inválida. |
| `409` | `REQUEST_FINALIZED` | Solicitação encerrada. |
| `409` | `INVALID_STATUS_TRANSITION` | Transição proibida. |
| `409` | `DOCUMENT_LIMIT_REACHED` | Limite de 5 documentos. |
| `409` | `CONCURRENT_UPDATE` | Alteração concorrente. |
| `413` | `FILE_TOO_LARGE` | Arquivo maior que 10 MB. |
| `415` | `UNSUPPORTED_FILE_TYPE` | Assinatura binária não aceita. |
| `429` | `RATE_LIMITED` | 30 tentativas por IP em 15 minutos excedidas. |
| `503` | `STORAGE_UNAVAILABLE` | Storage indisponível. |
| `500` | `INTERNAL_ERROR` | Falha inesperada. |

Coleção: [api-requests.http](api-requests.http)
