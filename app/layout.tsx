import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const _geist = Geist({ subsets: ["latin"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: 'Olostep Enrich - AI Data Enrichment Tool',
  description: 'Intelligent data enrichment powered by Olostep API. Enrich your CSV data with AI-generated insights and real-time web data.',
  keywords: ['data enrichment', 'AI', 'CSV', 'web scraping', 'Olostep', 'data processing'],
  authors: [{ name: 'Olostep Team' }],
  creator: 'Olostep',
  publisher: 'Olostep',
  openGraph: {
    title: 'Olostep Enrich - AI Data Enrichment Tool',
    description: 'Intelligent data enrichment powered by Olostep API. Enrich your CSV data with AI-generated insights and real-time web data.',
    url: 'https://olostep.com',
    siteName: 'Olostep',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Olostep Enrich - AI Data Enrichment Tool',
    description: 'Intelligent data enrichment powered by Olostep API.',
    creator: '@olostep',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans antialiased`}>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
