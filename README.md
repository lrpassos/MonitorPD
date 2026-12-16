# MonitorPD

Monitor de IPs externos (MikroTik, roteadores e outros) da PRODED Tecnologia: verifica pela internet, dá um diagnóstico inicial, avisa no Telegram e no WhatsApp e gera o relatório mensal de disponibilidade.

## Como publicar

### 1. Banco de dados (Supabase, grátis)
1. Em [supabase.com](https://supabase.com), crie um projeto na região **South America (São Paulo)** e guarde a senha do banco.
2. Clique em **Connect** e copie o endereço do **Transaction pooler** (porta `6543`).
3. Troque `[YOUR-PASSWORD]` pela senha do banco. Prefira uma senha só com letras e números: símbolos como `@` e `#` quebram o endereço.

As tabelas são criadas sozinhas no primeiro acesso. O Neon também funciona, mas no plano grátis a verificação a cada minuto mantém o banco sempre ligado e pode esgotar a cota do mês.

### 2. GitHub
Crie um repositório **privado** e envie o conteúdo desta pasta. Não precisa enviar `propmt.txt` nem a foto da logo. Nunca envie um arquivo `.env`.

### 3. Vercel
Importe o repositório e, antes do deploy, cadastre as variáveis (a lista completa está em `.env.example`):

| Variável | O que colocar |
|---|---|
| `DATABASE_URL` | o endereço do passo 1 |
| `APP_PASSWORD` | a senha do administrador |
| `AUTH_SECRET` | texto aleatório com 32 ou mais caracteres |
| `CRON_SECRET` | outro texto aleatório, com 16 ou mais, só letras e números |

Para gerar um texto aleatório no PowerShell:

```powershell
-join ((1..40) | % { [char[]]'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789' | Get-Random })
```

Sempre que mudar uma variável, faça um **Redeploy** para ela valer.

### 4. Verificação automática (obrigatório)
No plano grátis, o agendador da Vercel só roda uma vez por dia. Por isso, quem chama a verificação a cada minuto é um serviço externo:

1. Crie uma conta grátis em [cron-job.org](https://cron-job.org) e um novo cronjob.
2. URL: `https://SEU-APP.vercel.app/api/cron/check`
3. Execução: **a cada 1 minuto**.
4. Em **Advanced > Headers**, adicione `Authorization` com o valor `Bearer SEU_CRON_SECRET`.
5. Faça um teste: deve responder `200`.

O painel avisa se essa verificação parar por mais de 10 minutos.

### 5. Alertas
**Telegram:** crie o bot com o [@BotFather](https://t.me/BotFather), coloque-o no grupo e mande uma mensagem lá. Abra `https://api.telegram.org/botSEU_TOKEN/getUpdates` e copie o `chat.id` (o de grupo começa com `-`). Cadastre `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.

**WhatsApp:** defina `WHATSAPP_PROVIDER`:
- `cloud`: API oficial da Meta. Para alertas, é preciso um modelo aprovado com uma variável no corpo, por exemplo `Alerta do MonitorPD: {{1}}. Verifique o painel.` Sem modelo, a Meta só entrega se o destino falou com o número nas últimas 24 horas.
- `webhook`: seu próprio gateway, que recebe `POST` com `{ "to": "5511999999999", "text": "..." }`.

Depois, use **Alertas > Enviar teste**.

**Notificação no celular e no computador:** não precisa configurar nada na Vercel. Em cada aparelho, abra **Alertas > Ativar notificações**. Na queda ou latência alta, o aviso toca de novo a cada minuto, por até 5 minutos, até ser desligado. Com o app aberto, o alarme toca por 5 segundos ou até desligar, como você escolher. No iPhone, só funciona com o app instalado.

### 6. Pessoas com acesso
O administrador entra por **Sou o administrador**, com a `APP_PASSWORD`. As outras pessoas usam **Criar conta** e só entram depois de aprovadas na tela **ADM**. O limite é de 5 pessoas ativas, e elas só visualizam e recebem alertas.

### 7. Instalar
No celular, abra o site e escolha **Adicionar à tela inicial**. No computador, use o ícone de instalar na barra de endereço do Chrome ou do Edge.

## Preparar o MikroTik sem abrir nenhum serviço
Não deixe o Winbox (8291) ou o WebFig abertos para a internet só para monitorar. Em vez disso, faça o roteador **recusar** uma porta escolhida. A recusa já prova que ele está ligado e com link:

```
/ip firewall filter add chain=input protocol=tcp dst-port=45454 action=reject reject-with=tcp-reset comment="MonitorPD" place-before=0
```

Cadastre o ponto com **TCP, porta 45454** e mantenha marcada a opção "Conexão recusada conta como online". A regra precisa ficar antes das regras que descartam conexões.

## Como funciona
```
cron-job.org (1 min) -> /api/cron/check -> probe (TCP, HTTP, HTTPS ou worker de ping)
                                        -> diagnosis (status e causa)
                                        -> Postgres (leituras, resumo diário, incidentes)
                                        -> notify (Telegram e WhatsApp)
```

| Pasta | Conteúdo |
|---|---|
| `app/(app)` | telas: painel, ponto, incidentes, relatório e alertas |
| `app/api` | rotas do servidor |
| `components` | peças visuais, gráficos e formulário |
| `lib` | motor: `probe`, `diagnosis`, `monitor`, `notify`, `report`, `ip`, `schema` |
| `worker` | ping ICMP opcional, para rodar em uma VPS |

### Regras
- Cada verificação é uma rodada de até **5 tentativas**, de 3 s cada, sempre com conexão nova. Se nenhuma responder, o ponto descansa e recebe outra rodada no minuto seguinte, até voltar. Ao voltar, a análise recomeça do zero.
- **Offline:** falhas seguidas até o limite do ponto. **Oscilação:** trocas entre resposta e falha nas últimas 10 leituras. **Latência alta:** resposta acima do limite (padrão 200 ms), confirmada por uma segunda medição na mesma verificação. Normaliza após 3 respostas dentro do limite.
- Cada ponto gera no máximo **2 alertas a cada 15 minutos**. Se o problema continuar, o aviso pendente sai depois.
- **Manutenção:** o ponto é verificado em silêncio por 30 min, 1 h, 2 h, 4 h ou até ser encerrado. Não gera alarme nem conta como queda, e aparece separado no relatório.
- Se a internet do próprio MonitorPD falhar, a leitura é descartada em vez de acusar queda geral.
- **Disponibilidade** = tempo com resposta ÷ tempo medido. Períodos sem verificação não contam e aparecem na coluna Cobertura.
- Quanto tempo cada dado fica guardado: leituras detalhadas 15 dias (RETENTION_DAYS), gráfico de tráfego 15 dias, alertas 6 meses, incidentes e resumo diário 18 meses. O relatório usa o resumo diário e os incidentes, por isso dá para ver os últimos 18 meses.

## Limitações da checagem externa na Vercel
- **Não existe ping ICMP** nas funções da Vercel. Use TCP ou HTTP, ou rode `worker/probe.mjs` em uma VPS e informe `PROBE_URL` e `PROBE_TOKEN`.
- A visão é de **um único lugar** (São Paulo). Uma falha de rota entre a Vercel e a operadora aparece como queda do ponto.
- Os IPs de saída da Vercel **mudam**, então não dá para liberar só eles no firewall. Por isso a regra de recusa acima.
- Só IPv4. Links com **CGNAT** (100.64 a 100.127) não são acessíveis pela internet e são recusados no cadastro.
- O intervalo mínimo é de 1 minuto, então quedas menores podem não ser vistas.
- O plano grátis da Vercel é para uso pessoal, não comercial. Para uso da empresa, confira os termos do plano.
