import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';

export const metadata: Metadata = {
  title: 'Profile Look • Simulador de Foto de Perfil em Redes Sociais',
  description: 'Simule o enquadramento exato da sua nova foto de perfil no Instagram, Twitter/X, Discord, LinkedIn, TikTok, WhatsApp e YouTube antes de publicar.',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23ffffff'><circle cx='12' cy='12' r='10'/><circle cx='12' cy='10' r='4' fill='black'/><path d='M6 18c0-3.3 2.7-6 6-6s6 2.7 6 6' fill='black'/></svg>",
  },
  openGraph: {
    title: 'Profile Look • Simulador de Foto de Perfil em Redes Sociais',
    description: 'Simule o enquadramento exato da sua nova foto de perfil no Instagram, Twitter/X, Discord, LinkedIn, TikTok, WhatsApp e YouTube antes de publicar.',
    url: 'https://github.com/KauaZs/profile-look',
    siteName: 'Profile Look',
    locale: 'pt_BR',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-ui bg-[#09090b] text-zinc-100 antialiased selection:bg-violet-500/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
