'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { useMe } from '@/components/Me';
import { APP_VERSION, CHANGELOG } from '@/lib/version';

function Area({ icon, title, href, children }: { icon: string; title: string; href?: string; children: ReactNode }) {
  return (
    <article className="card flex flex-col p-5">
      <header className="mb-2 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-royal text-white"><Icon name={icon} size={21} /></span>
        <h3 className="flex-1 text-lg font-bold">{title}</h3>
        {href && <Link href={href} className="flex items-center gap-1 text-sm font-semibold text-sky" aria-label={`Abrir ${title}`}>Abrir <Icon name="next" size={14} /></Link>}
      </header>
      <div className="space-y-2 text-mute">{children}</div>
    </article>
  );
}

/** Tela "Sobre": o que é o MonitorPD, como ele verifica os pontos e o que tem em cada parte. */
export default function AboutPage() {
  const { me } = useMe();
  return (
    <>
      <section className="card relative mb-5 overflow-hidden p-8 text-center">
        <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(27_163_248/0.22),transparent)]" />
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="MonitorPD" width={96} height={96} className="mx-auto rounded-3xl shadow-[0_0_48px_rgb(27_163_248/0.5)]" />
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight">Monitor<span className="text-sky">PD</span></h1>
          <p className="mt-1 font-semibold text-mute">PRODED Tecnologia</p>
          <p className="mx-auto mt-3 max-w-xl text-lg">De olho nos seus links, minuto a minuto. Caiu, você fica sabendo.</p>
          <span className="mt-4 inline-block rounded-full border border-brand/45 bg-brand/15 px-4 py-1 text-sm font-bold text-sky">Versão {APP_VERSION}</span>
        </div>
      </section>

      <section className="card mb-5 border-brand/50! p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold"><span className="text-sky"><Icon name="gauge" size={22} /></span> Por que o MonitorPD existe</h2>
        <p className="mt-2">
          O MonitorPD acompanha os <b>endereços externos</b> dos equipamentos dos clientes (MikroTik, roteadores, ONTs, câmeras e outros) <b>pela internet</b>, do mesmo
          jeito que alguém de fora enxerga. Assim a equipe descobre uma queda ou lentidão <b>antes do cliente ligar</b>, sabe o que conferir primeiro e
          tem os números do mês para mostrar a disponibilidade de cada link.
        </p>
      </section>

      <section className="card mb-6 p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold"><span className="text-sky"><Icon name="refresh" size={22} /></span> Como ele verifica</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-mute">
          <li>A cada minuto, o servidor em <b className="text-ink">São Paulo</b> tenta falar com cada ponto, em rodadas de até <b className="text-ink">5 tentativas de 3 segundos</b>.</li>
          <li>Uma falha isolada não derruba ninguém: o ponto só vira <b className="text-bad">Offline</b> depois de rodadas seguidas sem resposta.</li>
          <li>Resposta acima do limite de latência (padrão 200 ms) ou muito instável deixa o ponto <b className="text-warn">Degradado</b>.</li>
          <li>Cada mudança vira um incidente, dispara o alarme no app e a notificação nos aparelhos, e entra no relatório do mês.</li>
          <li>Em <b className="text-ink">Manutenção</b>, o ponto continua sendo verificado, mas sem alarme e sem contar como queda.</li>
        </ul>
      </section>

      <h2 className="mb-3 text-xl font-bold">O que tem em cada parte</h2>
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Area icon="home" title="Painel" href="/">
          <p>Todos os pontos de relance: quantos estão online, degradados e offline, a disponibilidade do mês e um card por equipamento. Toque no card para ver os detalhes.</p>
          <p>São 12 cards por página: com mais pontos, use as setas <b className="text-ink">‹ 1 de 2 ›</b> ao lado do título. Depois de 2 dias sem nenhuma queda, um aviso verde comemora os <b className="text-ink">dias sem ocorrência</b>.</p>
        </Area>
        <Area icon="mikrotik" title="Grupos de equipamento" href="/">
          <p>Na caixa ao lado da busca, escolha <b className="text-ink">MikroTik</b>, <b className="text-ink">Roteador</b>, <b className="text-ink">Roteador/Câmera</b>, <b className="text-ink">ONT/Câmera</b> ou <b className="text-ink">Outro</b> para ver só aquele tipo. Cada opção mostra quantos equipamentos tem e avisa se algum está com problema.</p>
          <p>Se um equipamento de outro grupo cair, uma faixa vermelha avisa no topo da lista.</p>
        </Area>
        <Area icon="traffic" title="Tráfego" href="/trafego">
          <p>Download e upload da internet de cada MikroTik: o valor de agora e a última hora em cada card. Toque no card para o gráfico de 6 h, 24 h, 7 dias ou 15 dias, com pico e média.</p>
          <p>O próprio MikroTik envia os números a cada 5 minutos, por um script gerado no app, sem abrir portas.</p>
        </Area>
        <Area icon="ping" title="Equipamento e Ping">
          <p>Latência agora, média e variação de 24 h, gráfico do dia, os últimos 30 dias e os incidentes. Quando há problema, mostra as causas prováveis e o que conferir.</p>
          <p>O botão <b className="text-ink">Ping</b> testa o ponto na hora, uma vez por segundo, com resumo de perda e tempos.</p>
        </Area>
        <Area icon="alert" title="Incidentes" href="/incidentes">
          <p>Todo problema registrado, com início, fim e duração. Filtre por em aberto, sem resposta, latência alta ou oscilação.</p>
          <p>O administrador pode <b className="text-ink">limpar o histórico</b> da lista; os relatórios continuam com todos os dados.</p>
        </Area>
        <Area icon="report" title="Relatório" href="/relatorio">
          <p>Disponibilidade do mês por ponto (até 18 meses para trás), tempo fora do ar com cada queda (caiu, voltou, durou), exportação em CSV e impressão em PDF.</p>
          <p>Toda segunda às 07:59 chega no Telegram o <b className="text-ink">resumo da semana</b>, com o relatório completo anexo.</p>
        </Area>
        <Area icon="bell" title="Alertas" href="/alertas">
          <p>Ative as notificações neste aparelho para ser avisado mesmo com o app fechado. Elas ficam ligadas, mesmo se você sair da conta, até tocar em <b className="text-ink">Desativar notificações</b>.</p>
          <p>Escolha também o som do alarme e veja o histórico de avisos.</p>
        </Area>
        <Area icon="book" title="Manual" href="/manual">
          <p>O passo a passo de cada tela, com prints reais do computador e do celular, e as dúvidas mais comuns. Fica no fim do menu lateral, ou no ícone de livro no topo, no celular.</p>
        </Area>
        <Area icon="users" title="Sua conta" href={me?.admin ? '/admin' : undefined}>
          <p>O cadastro é feito com e-mail e senha e precisa ser <b className="text-ink">aprovado pelo administrador</b>. Usuários acompanham tudo; cadastrar (um ponto ou vários de uma vez), editar, pausar e programar manutenção é com o administrador.</p>
          <p>Esqueceu a senha? Peça ao administrador uma senha provisória.</p>
        </Area>
      </div>

      <section className="card mb-6 p-6">
        <h2 className="mb-3 text-xl font-bold">Novidades</h2>
        <ol className="space-y-2.5">
          {CHANGELOG.slice(0, 6).map((c) => (
            <li key={c.v} className="flex gap-3">
              <span className="w-12 shrink-0 font-bold text-sky">{c.v}</span>
              <span className="text-mute">{c.what}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-sm text-mute">MonitorPD · PRODED Tecnologia · versão {APP_VERSION}</p>
    </>
  );
}
