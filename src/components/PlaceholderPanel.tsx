interface Props {
  icon: string;
  title: string;
  description: string;
  phase: string;
}

export default function PlaceholderPanel({ icon, title, description, phase }: Props) {
  return (
    <div className="w-full h-full bg-zinc-900 flex flex-col items-center justify-center p-6 text-center">
      <div className="text-5xl mb-4">{icon}</div>
      <h3 className="text-zinc-200 font-medium mb-2">{title}</h3>
      <p className="text-sm text-zinc-500 mb-4 leading-relaxed">{description}</p>
      <span className="text-xs px-3 py-1 rounded-full bg-violet-900/30 border border-violet-700 text-violet-300">
        {phase} 即將推出
      </span>
    </div>
  );
}
