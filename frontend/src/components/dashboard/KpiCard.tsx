type Tone = 'neutral' | 'positive' | 'negative' | 'highlight';

const valueTone: Record<Tone, string> = {
  neutral: 'text-finno-ink',
  positive: 'text-finno-green',
  negative: 'text-finno-red',
  highlight: 'text-finno-yellow',
};

type KpiCardProps = {
  label: string;
  value: string;
  tone?: Tone;
  note?: string | null;
  /** Se a variação descrita em `note` é boa (verde), ruim (vermelha) ou neutra. */
  noteTone?: 'good' | 'bad' | 'neutral';
};

export default function KpiCard({ label, value, tone = 'neutral', note, noteTone = 'neutral' }: KpiCardProps) {
  const noteColor = noteTone === 'good' ? 'text-finno-green' : noteTone === 'bad' ? 'text-finno-red' : 'text-finno-muted';
  return (
    <div className="panel px-4 py-3.5">
      <p className="text-xs text-finno-muted">{label}</p>
      <p className={`num mt-1 text-lg leading-tight sm:text-[22px] font-semibold ${valueTone[tone]}`}>{value}</p>
      {note && <p className={`num mt-1 text-xs ${noteColor}`}>{note}</p>}
    </div>
  );
}
