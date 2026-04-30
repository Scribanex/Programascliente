# PRD — Lojinha (Sistema de Vendas Replicável)

## Original Problem Statement
Crie um sistema que possua site de vendas, gerenciamento de estoque e cliente, chatbot WhatsApp e eu possa replicar para vender na minha cidade. Deixe ele leve, bonito e faça de um modo que o cliente abra com 1 (ou 2) click.

## User Choices
- Nicho: genérico (replicável)
- Chatbot: Claude Sonnet 4.5 com contexto de produtos
- Pagamentos: Pix QR (gerado), link de cartão, dinheiro na entrega
- Auth admin: Google (Emergent)
- Imagens: upload manual + geração IA (Nano Banana)

## Architecture
- Backend: FastAPI + MongoDB + emergentintegrations (Claude, Nano Banana)
- Frontend: React 19 + Tailwind + Shadcn UI + neo-brutalist design system
- Auth: Emergent Google OAuth (cookie session_token httpOnly secure)

## Implemented (Feb 2026)
- Storefront pública (catálogo, busca, categorias, hero)
- Página de produto detalhada
- Carrinho persistente (localStorage) + checkout multi-step
- Geração Pix EMV BR Code + QR
- Botão WhatsApp pré-preenchido (1-click checkout)
- Chat IA flutuante (Claude Sonnet 4.5 com contexto de produtos)
- Admin Dashboard com Google Login: tabs Produtos/Pedidos/Clientes/Configurações
- CRUD de produtos com upload de imagem ou geração via Nano Banana
- Status de pedidos (pending/paid/delivered/canceled)
- Auto-cadastro de cliente no checkout

## Backlog (P1/P2)
- P1: Notificação WhatsApp automática para o lojista quando entrar pedido
- P1: Dashboard de métricas (vendas/dia, top produtos)
- P2: Cupons de desconto
- P2: Múltiplas lojas (multi-tenant)
- P2: PWA / instalação no celular
