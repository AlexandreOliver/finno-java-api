import { Landmark } from 'lucide-react';

export default function HomeHeader() {
  return (
    <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12 lg:py-6">
      <a href="#inicio" className="flex items-center gap-2.5" aria-label="Finno, início">
        <span className="grid size-10 place-items-center rounded-xl bg-finno-green text-white">
          <Landmark aria-hidden="true" size={21} strokeWidth={2.2} />
        </span>
        <span className="font-display text-2xl font-bold text-finno-green-deep">Finno</span>
      </a>
      <span className="hidden text-sm font-medium text-finno-muted sm:block">
        Um jeito mais claro de cuidar do dinheiro
      </span>
    </header>
  );
}