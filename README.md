# Sistema para barbearia

Site com agendamento online e painel administrativo para uma barbearia. A "Navalha Barbearia" é um nome fictício e os dados da demonstração são inventados.

**Demonstração:** https://navalha-barbearia-demo-psi.vercel.app

## Funcionalidades

- Landing page com serviços, equipe, espaço e reserva embutida
- Agendamento por serviço, barbeiro, dia e horário
- Página "Minha reserva" para ver, remarcar e cancelar
- Painel com agenda do dia por barbeiro, encaixes e bloqueio de horários
- Resumo de faturamento, ticket médio, faltas e comissões
- Histórico de clientes e configuração de serviços, preços e horários
- Acesso separado para dono e barbeiro
- Lembretes por WhatsApp (função opcional no Supabase)

## Tecnologias

HTML, CSS, JavaScript e Supabase (PostgreSQL e Edge Functions em TypeScript).

## Como rodar localmente

```
python -m http.server 5510
```

Abra http://localhost:5510. Sem as chaves do Supabase, o sistema funciona em modo demonstração, com os dados salvos apenas no navegador.

Para usar um banco real, crie um projeto no Supabase, execute `supabase/schema.sql` e preencha `supabaseUrl` e `supabaseKey` (chave pública) em `js/config.js`.
