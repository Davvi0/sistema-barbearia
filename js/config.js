// ============================================================
// NAVALHA BARBEARIA — configuração da página de agendamento
// Tudo que muda com frequência fica aqui.
// ============================================================
window.NAVALHA = {
    nome: "Navalha Barbearia",
    slogan: "A arte de lapidar a sua melhor versão",
    apoio: "Sua nova experiência em barbearia",

    // Contato
    whatsapp: "5534999999999",          // 55 + DDD + número (TROCAR)
    instagram: "#",
    endereco: "Rua Exemplo, 100",
    cidade: "São Paulo - SP",
    maps: "https://www.google.com/maps/search/?api=1&query=Rua+Exemplo,+100,+São Paulo+-+MG",

    // Inauguração e abertura da agenda
    inauguracao: "2026-12-01T18:30:00-03:00",
    agendaAbreEm: "2026-12-01",          // primeiro dia com horários
    diasVisiveis: 30,                    // quantos dias à frente o cliente vê

    // Funcionamento (0 = domingo ... 6 = sábado). null = fechado.
    // TROCAR quando o horário estiver definido.
    expediente: {
        0: null,
        1: null,
        2: { abre: "09:00", fecha: "20:00" },
        3: { abre: "09:00", fecha: "20:00" },
        4: { abre: "09:00", fecha: "20:00" },
        5: { abre: "09:00", fecha: "20:00" },
        6: { abre: "09:00", fecha: "20:00" }
    },
    // Datas especiais: sobrescrevem o expediente. null = fechado.
    // Ex.: "2026-12-25": null, "2026-12-24": { abre: "09:00", fecha: "14:00" }
    diasEspeciais: {
        "2026-12-25": null,
        "2027-01-01": null
    },
    intervaloMin: 15,                    // de quanto em quanto tempo os horários aparecem
    antecedenciaMinMin: 60,              // não deixa marcar para daqui a menos de X minutos
    antecedenciaCancelarHoras: 2,        // cancelar/remarcar só até X horas antes

    // Serviços (valores provisórios). O "id" é gravado no banco: não troque depois de publicar.
    servicos: [
        { id: "corte",        nome: "Corte",          duracao: 45, preco: 60, desc: "Consultoria, corte e finalização." },
        { id: "barba",        nome: "Barba",          duracao: 30, preco: 45, desc: "Toalha quente, navalha e hidratação." },
        { id: "corte-barba",  nome: "Corte + barba",  duracao: 75, preco: 95, desc: "O ritual completo.", destaque: true },
        { id: "sobrancelha",  nome: "Sobrancelha",    duracao: 15, preco: 20, desc: "Alinhamento na navalha." },
        { id: "pigmentacao",  nome: "Pigmentação",    duracao: 30, preco: 40, desc: "Preenchimento natural de falhas." }
    ],

    // Barbeiros. "foto" é opcional (ex.: "assets/barbeiro-1.jpg"); sem foto, mostra as iniciais.
    barbeiros: [
        { id: "barbeiro-1", nome: "Barbeiro 1", papel: "Barbeiro", foto: "" },
        { id: "barbeiro-2", nome: "Barbeiro 2", papel: "Barbeiro", foto: "" },
        { id: "barbeiro-3", nome: "Barbeiro 3", papel: "Barbeiro", foto: "" }
    ],

    // Fotos da landing page (coloque os arquivos em /assets e escreva o caminho).
    // Vazio = mostra um painel de pedra com a legenda, até você ter as fotos.
    fotos: {
        hero: "",                                   // foto de fundo do topo (opcional)
        espaco: [
            { src: "", legenda: "O espaço" },
            { src: "", legenda: "Os detalhes" },
            { src: "", legenda: "O acabamento" }
        ]
    },

    // Banco de dados. Sem URL/chave a página roda em MODO DEMONSTRAÇÃO
    // (reservas ficam só no navegador). Veja README.md.
    supabaseUrl: "",
    supabaseKey: ""
};
