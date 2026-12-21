// Configuração do cardápio Uai Delivery. Altere aqui, sem mexer no resto do código.
window.UAI_CONFIG = {
  id: "uai-delivery", // nome da pasta da loja; separa carrinho e cadastro de cada loja no celular
  nomeLoja: "Uai Delivery",
  // WhatsApp que recebe os pedidos: 55 + DDD + número, só dígitos.
  // Número do folder; confirmar com a dona antes de publicar.
  whatsapp: "5531990957870", // TEMPORÁRIO: WhatsApp da Viviane para teste. Voltar para 5531990085475 (dona) após validar.
  // Endereço do Apps Script publicado (painel/planilha). Vazio = pedidos não são gravados, só vão pro WhatsApp.
  apiUrl: "https://script.google.com/macros/s/AKfycbwvT3gfJ4PZAWUbQvbCPVZnuJUi8dc_mS-4twBgwYdshkCW6OzQ0LI5TG6sxe2n13to/exec",
  // Taxa de entrega: null = "a combinar" no WhatsApp. Ou número fixo (ex.: 5) ou por bairro: { "Salgado Filho": 5, "Gameleira": 7 }
  taxaEntrega: null,
  pedidoMinimo: 0,
  formasPagamento: ["Pix", "Cartão na entrega", "Dinheiro"],
  chavePix: "", // a chave oficial fica na planilha, aba CONFIG (chave_pix e pix_nome); a planilha manda aqui
  pixNome: "",
  vrag: {
    frase: "Quer um cardápio assim no seu negócio?",
    whatsapp: "5531990957870",
    telefone: "(31) 99095-7870"
  }
};
