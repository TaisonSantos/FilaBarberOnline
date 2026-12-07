# Fila Online Barber

Aplicação web para acompanhar a fila de uma barbearia, solicitar entrada online e administrar os atendimentos. A interface está em português e foi desenvolvida com React e Vite; o Supabase fornece autenticação, banco de dados, atualizações da fila e funções de backend.

## Funcionalidades

### Para clientes

- Consultar a fila pública, ver o atendimento atual, as pessoas aguardando e uma estimativa de espera baseada na duração dos serviços.
- Acompanhar atualizações da fila em tempo real, com atualização periódica como apoio.
- Consultar os serviços disponíveis, seus preços e horários de funcionamento.
- Solicitar entrada online informando nome, telefone, serviço e e-mail, aceitar os termos e pagar a entrada por Pix via Mercado Pago.
- Gerar ou retomar um Pix somente enquanto houver um atendimento em andamento; a disponibilidade também é validada no backend.
- Ver o QR Code, o código Pix copia e cola e o link de pagamento; consultar o estado do pagamento. A entrada só aparece na fila depois da confirmação válida do Mercado Pago.
- Ver na fila pública apenas o primeiro nome, preservando os dados de contato.

### Para o proprietário

- Entrar com uma conta Supabase autorizada na tabela `admin_users`.
- Ver o atendimento em andamento, a ordem de espera e estimativas de tempo.
- Reorganizar a ordem dos clientes aguardando arrastando pelo controle ao lado do nome, inclusive em telas sensíveis ao toque.
- Iniciar o próximo atendimento, finalizar o atual, remover uma entrada e adicionar clientes presenciais.
- Abrir o WhatsApp com uma mensagem pronta para avisar a posição ou a vez do cliente, quando houver telefone disponível.
- Consultar o histórico de atendimentos por período, intervalo de datas, cliente e serviço, com totais de serviços concluídos e entradas pagas no filtro.
- Configurar dias e horários de funcionamento, valor da entrada online e catálogo de serviços (nome, duração, preço e disponibilidade).

### Demonstração

Sem credenciais Supabase configuradas, as telas públicas e administrativas usam dados fictícios locais para demonstração. As alterações desse modo não são persistidas. A demonstração não processa pagamentos. Com Supabase configurado, a aplicação usa os dados reais.

## Rotas principais

| Rota | Conteúdo |
| --- | --- |
| `/` | Página inicial |
| `/fila` | Fila pública |
| `/entrar-na-fila` | Formulário de entrada online e pagamento |
| `/admin` | Painel do proprietário |
| `/admin/historico` | Histórico de atendimentos |
| `/admin/controle` | Horários, valor da entrada e serviços |
| `/demo/admin` | Painel fictício |
| `/demo/historico` | Histórico fictício |

## Tecnologias

- React 18, React Router e Vite
- Supabase: PostgreSQL, Auth, Row Level Security, RPCs, Realtime/Broadcast e Edge Functions
- Mercado Pago Orders API para pagamentos Pix
- Tailwind CSS e Lucide React

## Executar localmente

Requisitos: Node.js e npm.

```bash
npm install
npm run dev
```

O Vite exibirá o endereço local para abrir no navegador. Para gerar a versão de produção e servi-la localmente:

```bash
npm run build
npm run preview
```

## Configurar o Supabase

1. Crie ou selecione um projeto Supabase e configure as variáveis locais abaixo em `.env.local` (use `.env.example` como referência):

   ```dotenv
   VITE_SUPABASE_URL=https://SEU_PROJETO.supabase.co
   VITE_SUPABASE_KEY=SUA_CHAVE_PUBLICA
   ```

   Também é aceito `VITE_SUPABASE_ANON_KEY` no lugar de `VITE_SUPABASE_KEY`. Depois de alterar as variáveis, reinicie o servidor Vite.

2. Aplique no projeto as migrations em `supabase/migrations/`, em ordem cronológica. As migrations criam e atualizam as estruturas, políticas e funções necessárias para fila, administração, controles e pagamento.
3. Cadastre os serviços e horários iniciais e crie a conta de autenticação do proprietário. A conta só acessa o painel depois de ser autorizada em `public.admin_users`.
4. Para habilitar Pix, publique as Edge Functions `create-pix-order`, `get-pix-status` e `mercado-pago-webhook`, configure os secrets do Mercado Pago e registre o webhook de Order. Consulte [SUPABASE_SETUP.md](SUPABASE_SETUP.md) para o procedimento detalhado, variáveis e validações do fluxo.

No frontend, use somente a URL e a chave pública (publishable/anon) do Supabase. Nunca use `service_role`, chave secreta do Supabase, Access Token ou segredo de webhook do Mercado Pago em variáveis `VITE_` ou no código enviado ao navegador. Os segredos de pagamento pertencem aos secrets das Edge Functions.

## Estrutura relevante

- `src/App.jsx`: páginas, rotas e fluxos da aplicação.
- `src/lib/barberApi.js`: chamadas ao Supabase e operações da fila.
- `src/auth/AuthProvider.jsx`: sessão e autorização do proprietário.
- `supabase/migrations/`: schema, políticas RLS e funções SQL versionadas.
- `supabase/functions/`: criação/consulta do Pix e recebimento do webhook.
- `SUPABASE_SETUP.md`: configuração detalhada de banco, Edge Functions e Mercado Pago.

## Observações

- A entrada online é um sinal configurável pelo proprietário; o preço do serviço é separado e pode haver saldo a pagar na barbearia.
- Alterar o valor da entrada afeta novas solicitações; um Pix já criado conserva o valor original.
- O pagamento é confirmado pelo webhook após validação junto ao Mercado Pago. Uma tela de sucesso do navegador, por si só, não libera a entrada.
- O acesso administrativo depende da sessão autenticada e da autorização cadastrada no banco.
