/** Logo SmartRDV de la maquette : la noix de cola (deux moitiés qui dessinent un S). */
export function SymboleLogo({ taille = 36, clair = "#90D5FF", fonce = "#0B7A78", trait = "#FFFFFF" }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 10C24 26 40 42 32 58A20 24 0 0 1 32 10Z" fill={clair} />
      <path d="M32 10C24 26 40 42 32 58A20 24 0 0 0 32 10Z" fill={fonce} />
      <path d="M32 10C24 26 40 42 32 58" fill="none" stroke={trait} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
