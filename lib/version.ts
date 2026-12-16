// Versão exibida no app. Cada atualização soma 0.01 e ganha uma linha no topo de CHANGELOG.
export const APP_VERSION = '1.23';

export const CHANGELOG: { v: string; what: string }[] = [
  { v: '1.23', what: 'Manual com prints novos e uma parte só para o administrador (cadastro em lote, manutenção, script de tráfego, canais, contas e prazos de guarda); tela Sobre com Tráfego, relatório semanal e as novidades recentes' },
  { v: '1.22', what: 'Novos tipos de equipamento: Roteador/Câmera e ONT/Câmera, no cadastro e no filtro de grupo do Painel' },
  { v: '1.21', what: 'Cadastro em lote: em "Novo ponto", a opção "Vários de uma vez" cadastra até 50 pontos colando uma lista (nome e IP, só o IP ou uma faixa como 45.226.10.1-20), com prévia linha a linha' },
  { v: '1.20', what: 'Botão "Limpar histórico" em Incidentes (ADM, sem mexer nos relatórios), notificações ficam ligadas até tocar em "Desativar notificações" (sair da conta não desliga mais) e páginas "1 de 2" com setas no topo do Painel. Novos prazos de guarda: leituras e tráfego 15 dias, alertas 6 meses, incidentes e resumo por dia 18 meses (relatório com os últimos 18 meses)' },
  { v: '1.19', what: 'Tráfego com envio do MikroTik a cada 5 minutos: script novo já sai com 5 min e o "agora" e o aviso de falta de envio acompanham esse tempo' },
  { v: '1.18', what: 'Cards da tela Tráfego menores e gráficos de tráfego com linha simples e contínua, sem cortes entre envios' },
  { v: '1.17', what: 'Tela Tráfego no menu: cards de cada MikroTik com download, upload e a última hora, e o gráfico completo ao clicar' },
  { v: '1.16', what: 'Relatório semanal pelo Telegram toda segunda às 07:59: resumo na mensagem e relatório completo em HTML anexo' },
  { v: '1.15', what: 'Script do MikroTik cria o agendamento antes do script, para não ficar de fora na colagem' },
  { v: '1.14', what: 'Correção: atualização do banco para o gráfico de tráfego, que não tinha rodado' },
  { v: '1.13', what: 'Gráfico de download e upload da internet nos MikroTik, enviado pelo próprio equipamento a cada minuto (script gerado no app, sem abrir portas)' },
  { v: '1.12', what: 'Aviso de dias seguidos sem ocorrência, a partir de 2 dias, uma vez a cada novo dia, e luz no contorno do logo e brilho no nome, como no MestrePlayer' },
  { v: '1.11', what: 'Manual e Sobre atualizados com o filtro de grupo e as telas novas' },
  { v: '1.10', what: 'Filtro por grupo de equipamento (MikroTik, Roteador, Outro) no painel, com a quantidade de cada grupo e aviso de problema' },
  { v: '1.09', what: 'Manual de uso com prints reais e tela Sobre' },
  { v: '1.08', what: 'Botão Ping na página do equipamento, tempo fora do ar por equipamento no relatório e saudação com o nome de quem está logado' },
  { v: '1.07', what: 'Rodadas de 5 tentativas, nova rodada a cada minuto até o ponto voltar e análise do zero na volta' },
  { v: '1.06', what: 'Modo Manutenção: 30 min, 1, 2 ou 4 horas ou até encerrar, verificando em silêncio' },
  { v: '1.05', what: 'Som do alarme corrigido e duas falhas seguidas para marcar Offline' },
  { v: '1.04', what: 'Alarme imediato acima do limite de latência e na perda de comunicação' },
  { v: '1.03', what: 'Telas abrem na hora, com os dados carregados antes' },
  { v: '1.02', what: 'Contas com e-mail e senha aprovadas pelo administrador, notificações no aparelho e alarme com som' },
  { v: '1.01', what: 'Cards 4 por linha, 12 por página e busca por nome ou IP' },
  { v: '1.0', what: 'Primeira versão do MonitorPD' },
];
