type Tone = 'neutral' | 'positive' | 'negative' | 'highlight';

const valueTone: Record<Tone, string> = {
  neutral: 'text-finno-ink',
  positive: 'text-finno-green',
  negative: 'text-finno-red',
  highlight: 'text-finno-yellow',
};

type Verdict = 'good' | 'bad' | 'neutral';

const verdictTone: Record<Verdict, string> = { good: 'text-finno-green', bad: 'text-finno-red', neutral: 'text-finno-muted' };

type KpiCardProps = {
  label: string;
  value: string;
  tone?: Tone;
  /** Texto de apoio sob o valor. */
  note?: string | null;
  noteTone?: Verdict;
  /** Variação sobre o mês anterior, como "+ 6,7%", no canto superior direito. */
  change?: string | null;
  /** Se a variação é boa (verde), ruim (vermelha) ou neutra. */
  changeTone?: Verdict;
};

export default function KpiCard({ label, value, tone = 'neutral', note, noteTone = 'neutral', change, changeTone = 'neutral' }: KpiCardProps) {
  return (
    <div className="panel px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <p className="min-w-0 text-finno-muted">{label}</p>
        {change && (
          <p className={`num shrink-0 whitespace-nowrap ${verdictTone[changeTone]}`} title="Em relação ao mês anterior">
            {change}<span className="sr-only"> em relação ao mês anterior</span>
          </p>
        )}
      </div>
      <p className={`num mt-1 text-lg leading-tight sm:text-[22px] font-semibold ${valueTone[tone]}`}>{value}</p>
      {note && <p className={`num mt-1 text-xs ${verdictTone[noteTone]}`}>{note}</p>}
    </div>
  );
}
