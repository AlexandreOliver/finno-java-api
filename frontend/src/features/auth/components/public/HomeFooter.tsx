export default function HomeFooter() {
  return (
    <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-sm text-finno-muted sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
      <span className="font-display text-lg font-bold text-finno-green-deep">Finno</span>
      <span>Feito para cuidar melhor do seu dinheiro.</span>
      <span>© {new Date().getFullYear()} Finno</span>
    </footer>
  );
}