# Decisões Técnicas e Hipóteses

## Sumário executivo

| Tema | Decisão | Motivo |
|---|---|---|
| Organização | Monorepo/npm workspaces + monólito modular | Desenvolvimento simples com módulos claramente separados. |
| Backend | Express 5 + Zod + Mongoose | Contratos fortes e persistência operacional testada. |
| Frontend | Next.js App Router + React + TypeScript | Páginas modernas com tipagem compartilhada no cliente. |
| Consulta pública | ID opaco + token SHA-256 | Acesso privado sem persistir o token em texto claro. |
| Admin | Chave compartilhada no backend/context React | Autenticação simulada exigida pelo desafio, sem persistência no browser. |
| Arquivos | Bucket privado + URL assinada | Objetos não ficam publicamente acessíveis. |
| Consistência | Compensação S3/MongoDB + filtros atomicos | Reduz documentos órfãos e perdas por concorrência. |

## Requisitos confirmados

- API modular com criação pública e consulta protegida por token.
- Painel administrativo com autenticação simulada.
- Máximo de 5 documentos e 10 MB por arquivo.
- PDF, PNG e JPEG validados pela assinatura real do conteúdo.
- Estados finais bloqueiam alterações.
- MongoDB para metadados e storage S3 compatível.
- Frontend em Next.js em português e no contexto da Escoramento.com.

## Hipóteses adotadas

| Ambiguidade | Hipótese registrada |
|---|---|
| Campos cadastrais | Nome 2–100, e-mail 254, telefone 10–15 dígitos, descrição 10–2000 caracteres. |
| Estado final | Edição, status e documentos ficam totalmente congelados em `APPROVED` e `CANCELLED`. |
| Documentos ativos | Os documentos não removidos continuam visíveis ao cliente público e ao admin. |
| Substituição | Usar `PUT /documents/:docId`, preservando o identificador do documento. |
| Paginação | Página inicia em 1, limite padrão 10 e máximo 100. |

## Segurança

- O token público é gerado com 32 bytes aleatórios.
- Apenas o hash SHA-256 é persistido no MongoDB.
- A comparação usa `timingSafeEqual`.
- Consultas incorretas retornam `404` unificado para não revelar se o ID existe.
- Downloads exigem verificações do recurso e usam URL assinada por 60 segundos.
- O frontend não usa `localStorage`, `sessionStorage` ou cookies para a chave administrativa.

## Consistência

A ordem de operações é:

1. Validar estado, limite e assinatura do arquivo.
2. Registrar/upload no storage ou banco conforme a operação.
3. Aplicar compensação da operação que falhou.
4. Registrar incidente de armazenamento quando não é seguro concluir.

Um processo abruptamente interrompido pode deixar objeto órfão. Uma rotina futura de reconciliação compara chaves S3 e documentos MongoDB.

## Justificativas

- Zod centraliza validações e impede campos não definidos por schema estrito.
- Filtros MongoDB condicionais transformam mudanças concorrentes em conflitos previsíveis.
- Adaptador de storage permite in-memory nos testes e S3/Silo em execução real.
- Contexto React mantém a chave administrativa somente em memória do navegador.
- O monólito modular privilegia entrega e manutenção neste desafio sem introduzir rede interna entre microsserviços.
