// Hard hat in a ring with ripples spreading out, the mark of the critical risk section.
const HAT = 'M75 111V103C75 93 81 86.5 90 84.5L92.5 93.5V81.5H107.5V93.5L110 84.5C119 86.5 125 93 125 103V111Z'

export default function RiskLogo({ size = 104, className = '' }: { size?: number; className?: string }) {
  return <svg className={`risk-logo ${className}`} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
    {[1, 2, 3, 4, 5].map(ring => <circle key={ring} className="risk-wave" cx="100" cy="100" r="50" />)}
    <circle className="risk-ring" cx="100" cy="100" r="48" />
    <g className="risk-hat"><path d={HAT} /><rect x="71.5" y="114.5" width="57" height="7.5" rx="2" /></g>
  </svg>
}
