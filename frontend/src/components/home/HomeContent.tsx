import HomeLoginForm from './HomeLoginForm';

export default function HomeContent() {
  return (
    <section
      className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 md:pb-24 md:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:px-12 lg:pb-28 lg:pt-20"
      id="inicio"
    >
      <div className="home-reveal max-w-2xl">
        <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-finno-border bg-white/70 px-3 py-1.5 text-xs font-bold uppercase text-finno-green">
          <span className="size-2 rounded-full bg-finno-yellow" />
          Finanças pessoais, com clareza
        </p>
        <h1 className="max-w-xl font-display text-4xl leading-[1.08] text-finno-green-deep sm:text-5xl lg:text-6xl">
          Mais clareza para cuidar do seu dinheiro.
        </h1>
        <p className="mt-6 max-w-lg text-base leading-7 text-finno-muted sm:text-lg sm:leading-8">
          Reúna suas contas, registre receitas e despesas e entenda melhor para
          onde seu dinheiro vai.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-finno-border pt-5 text-sm font-medium text-finno-muted">
          <span>Contas organizadas</span>
          <span className="size-1 rounded-full bg-finno-yellow" />
          <span>Movimentações claras</span>
          <span className="size-1 rounded-full bg-finno-yellow" />
          <span>Visão do seu mês</span>
        </div>
      </div>

      <div className="home-reveal home-reveal-delay mx-auto w-full max-w-md lg:ml-auto">
        <HomeLoginForm />
      </div>
    </section>
  );
}