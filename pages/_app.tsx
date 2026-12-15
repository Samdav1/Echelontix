import '../src/index.css';
import type { AppProps } from 'next/app';
import Head from 'next/head';
import React from 'react';
import { Cinzel, Outfit, Plus_Jakarta_Sans } from 'next/font/google';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '700', '800'],
  variable: '--font-outfit',
  display: 'swap',
});

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['700', '900'],
  variable: '--font-cinzel',
  display: 'swap',
});

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <title>Echelontix</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <style jsx global>{`
        :root {
          --font-sans: ${plusJakartaSans.style.fontFamily}, -apple-system, BlinkMacSystemFont, sans-serif;
          --font-heading: ${outfit.style.fontFamily}, -apple-system, BlinkMacSystemFont, sans-serif;
          --font-serif: ${cinzel.style.fontFamily}, Georgia, serif;
        }
      `}</style>
      <div className={`${plusJakartaSans.variable} ${outfit.variable} ${cinzel.variable}`}>
        <Component {...pageProps} />
      </div>
    </>
  );
}
