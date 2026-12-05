# Regras de Negócio

## Dados cadastrais

| Campo | Validação |
|---|---|
| `name` | Texto aparado, 2–100 caracteres. |
| `email` | E-mail válido, aparado, em minúsculas, máximo 254 caracteres. |
| `phone` | 10–15 dígitos; permite `+`, parênteses, hífen e espaços. |
| `description` | Texto aparado, 10–2000 caracteres. |
| `files` | Opcional na criação, máximo 5; PDF/PNG/JPEG; máximo 10 MB cada. |

## Máquina de estados

```text
                +----------------+
                | PENDING        |
                +-------+--------+
                        |
          +-------------+-------------+
          |                           |
          ▼                           ▼
+------------------+          +------------------+
| UNDER_REVIEW     |          | CANCELLED        |
+-------+----------+          | (FINAL)          |
        |                     +------------------+
  +-----+------+
  |            |
  ▼            ▼
APPROVED    CANCELLED
(FINAL)     (FINAL)
```

## Matriz de permissões

| Estado | Editar cadastro | Próximas transições | Documentos |
|---|:---:|---|:---:|
| `PENDING` | ✅ | `UNDER_REVIEW`, `CANCELLED` | adicionar/substituir/remover |
| `UNDER_REVIEW` | ✅ | `APPROVED`, `CANCELLED` | adicionar/substituir/remover |
| `APPROVED` | ❌ | nenhuma | somente leitura/download |
| `CANCELLED` | ❌ | nenhuma | somente leitura/download |

## Consulta pública

1. O cliente informa identificador e token.
2. O token é enviado somente no header `X-Access-Token`.
3. O backend busca pelo id e compara o hash SHA-256 com `timingSafeEqual`.
4. ID ou token inválido retorna `404 NOT_FOUND` unificado para evitar enumeração.
5. A consulta pública é limitada a 30 tentativas por IP em uma janela de 15 minutos.

## Documentos

| Controle | Regra |
|---|---|
| Tipos | PDF, PNG ou JPEG. |
| Validação | Assinatura binária real (`magic bytes`). |
| Tamanho | Máximo 10 MB por arquivo. |
| Quantidade | Máximo 5 documentos ativos por solicitação. |
| Nome | Sanitizado e limitado a 255 caracteres. |
| Storage | Nome opaco em bucket privado. |
| Download | URL assinada com validade de 60 segundos. |

## Concorrência e congelamento

- Cadastro e status usam operações condicionais no MongoDB.
- Estado atual e próximo estado são validados antes da gravação.
- Estados finais bloqueiam cadastro, status e lifecycle de documentos.
- Documentos ativos permanecem visíveis ao cliente público e administrativo.
