// ============================================================
// NAVALHA — Edge Function "lembretes"
// Envia pelo WhatsApp: confirmação, lembrete 24h antes e 1h antes.
// Chamada a cada minuto pelo pg_cron (veja o fim de schema.sql).
//
// Variáveis (Supabase > Edge Functions > Secrets):
//   WHATSAPP_PROVIDER = "zapi" | "evolution" | "meta"
//   LINK_RESERVA      = https://seu-dominio/reserva.html?c=
//   Z-API:      ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN
//   Evolution:  EVOLUTION_URL, EVOLUTION_INSTANCE, EVOLUTION_KEY
//   Meta Cloud: META_PHONE_ID, META_TOKEN, META_TEMPLATE_CONFIRMACAO, META_TEMPLATE_24H, META_TEMPLATE_1H
//               (na Meta, mensagens iniciadas pela empresa exigem template aprovado;
//                os templates recebem as variáveis {{1}} nome, {{2}} serviço, {{3}} quando, {{4}} link)
// ============================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

type Pendente = {
    id: string; tipo: "confirmacao" | "24h" | "1h"; codigo: string; nome: string;
    whatsapp: string; servico: string; barbeiro: string; data: string; hora: string;
};

function quando(p: Pendente) {
    const [y, m, d] = p.data.split("-").map(Number);
    const dia = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("pt-BR", {
        weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
    });
    return `${dia}, às ${p.hora}`;
}

function texto(p: Pendente) {
    const nome = p.nome.split(" ")[0];
    const link = env("LINK_RESERVA") + p.codigo;
    if (p.tipo === "confirmacao") {
        return `*Navalha Barbearia*\n\n${nome}, seu horário está reservado.\n\n` +
            `${p.servico} com ${p.barbeiro}\n${quando(p)}\nRua Exemplo, 100 · São Paulo\n\n` +
            `Para remarcar ou cancelar: ${link}`;
    }
    if (p.tipo === "24h") {
        return `*Navalha Barbearia*\n\n${nome}, amanhã é o seu momento.\n\n` +
            `${p.servico} com ${p.barbeiro}\n${quando(p)}\n\n` +
            `Precisa mudar? ${link}`;
    }
    return `*Navalha Barbearia*\n\n${nome}, te esperamos em 1 hora, às ${p.hora}.\n` +
        `Rua Exemplo, 100 · São Paulo\n\nSe algo mudou: ${link}`;
}

async function enviar(p: Pendente) {
    const provedor = env("WHATSAPP_PROVIDER");
    let r: Response;
    if (provedor === "zapi") {
        r = await fetch(`https://api.z-api.io/instances/${env("ZAPI_INSTANCE")}/token/${env("ZAPI_TOKEN")}/send-text`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Client-Token": env("ZAPI_CLIENT_TOKEN") },
            body: JSON.stringify({ phone: p.whatsapp, message: texto(p) }),
        });
    } else if (provedor === "evolution") {
        r = await fetch(`${env("EVOLUTION_URL")}/message/sendText/${env("EVOLUTION_INSTANCE")}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: env("EVOLUTION_KEY") },
            body: JSON.stringify({ number: p.whatsapp, text: texto(p) }),
        });
    } else if (provedor === "meta") {
        const tpl = { confirmacao: "META_TEMPLATE_CONFIRMACAO", "24h": "META_TEMPLATE_24H", "1h": "META_TEMPLATE_1H" }[p.tipo];
        r = await fetch(`https://graph.facebook.com/v21.0/${env("META_PHONE_ID")}/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${env("META_TOKEN")}` },
            body: JSON.stringify({
                messaging_product: "whatsapp", to: p.whatsapp, type: "template",
                template: {
                    name: env(tpl), language: { code: "pt_BR" },
                    components: [{ type: "body", parameters: [p.nome.split(" ")[0], p.servico, quando(p), env("LINK_RESERVA") + p.codigo].map((t) => ({ type: "text", text: t })) }],
                },
            }),
        });
    } else {
        throw new Error("WHATSAPP_PROVIDER não configurado");
    }
    if (!r.ok) throw new Error(`${provedor} ${r.status}: ${await r.text()}`);
}

Deno.serve(async (req) => {
    // Só o agendador (com a chave service_role) pode disparar.
    if (req.headers.get("Authorization") !== `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`) {
        return new Response("unauthorized", { status: 401 });
    }
    const { data, error } = await sb.rpc("navalha_lembretes_pendentes");
    if (error) return new Response(error.message, { status: 500 });

    const resultado = { enviados: 0, falhas: [] as string[] };
    for (const p of (data ?? []) as Pendente[]) {
        try {
            await enviar(p);
            await sb.rpc("navalha_marcar_lembrete", { p_id: p.id, p_tipo: p.tipo });
            resultado.enviados++;
        } catch (e) {
            // não marca como enviado: tenta de novo no próximo minuto
            resultado.falhas.push(`${p.codigo}/${p.tipo}: ${(e as Error).message}`);
        }
    }
    return Response.json(resultado);
});
