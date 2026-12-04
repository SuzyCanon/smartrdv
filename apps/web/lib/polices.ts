/**
 * Polices de la maquette : Manrope (titres) et Inter (texte).
 * next/font les télécharge au moment de la construction et les sert depuis notre propre site :
 * aucun appel à Google pendant la visite du patient (mieux pour la vie privée et le RGPD).
 */
import { Inter, Manrope } from "next/font/google";

export const manrope = Manrope({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--police-titre", display: "swap" });
export const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--police-texte", display: "swap" });
