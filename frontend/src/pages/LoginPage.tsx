import LoginForm from '../components/auth/LoginForm';
import Logo from '../components/layout/Logo';

type LoginPageProps = {
  onEnter: () => void;
};

const highlights = [
  { label: 'Saldo de todas as contas', value: 'em um número' },
  { label: 'Receitas e despesas', value: 'comparadas mês a mês' },
  { label: 'Gastos por categoria', value: 'sem planilha' },
];

export default function LoginPage({ onEnter }: LoginPageProps) {
  return (
    <div className="flex min-h-screen flex-wrap bg-finno-bg">
      <section className="flex flex-[1_1_420px] flex-col justify-between gap-12 border-finno-line-soft px-6 py-8 sm:px-12 sm:py-12 lg:border-r">
        <Logo />
        <div className="max-w-xl">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            Suas finanças, em detalhe.
          </h1>
          <p className="mt-4 text-lg leading-8 text-finno-muted">
            Contas, receitas e despesas lado a lado, com os números que importam sempre à vista.
          </p>
          <dl className="mt-10 grid gap-3 sm:grid-cols-3">
            {highlights.map(item => (
              <div className="panel" key={item.label}>
                <dt className="text-xs text-finno-muted">{item.label}</dt>
                <dd className="num mt-1 text-sm text-finno-green">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-xs text-finno-muted">© {new Date().getFullYear()} Finno</p>
      </section>

      <section className="flex flex-[1_1_380px] items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-md">
          <LoginForm onEnter={onEnter} />
        </div>
      </section>
    </div>
  );
}
