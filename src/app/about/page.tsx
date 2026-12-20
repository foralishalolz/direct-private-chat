import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'About bitchat — bitchwyat.xyz',
  description:
    'bitchat (bitchwyat.xyz, also searched as bitchat xyz, bitchyat or bichat) is a private chat app for messages, voice calls and moments with your favorite people.',
  alternates: { canonical: 'https://bitchwyat.xyz/about' },
};
import Link from 'next/link';
import { ArrowRight, MessageCircle, Phone, Images } from 'lucide-react';
import './about.css';

export default function About() {
  return (
    <main className="about-bitchat">
      <article>
        <img src="/app-192.png" alt="" width={74} height={74} />
        <h1>About bitchat</h1>
        <p>bitchat at bitchwyat.xyz is a private chat app for messages, calls and moments with your favorite people.</p>
        <ul>
          <li>
            <MessageCircle />
            Send private messages
          </li>
          <li>
            <Phone />
            Make voice and video calls
          </li>
          <li>
            <Images />
            Share moments and highlights
          </li>
        </ul>
        <Link href="/">
          Open bitchat <ArrowRight size={18} />
        </Link>
        <details>
          <summary>Finding the official app</summary>
          <p>
            People also find us by searching bitchat xyz, bitchwyat xyz, bitchyat, bichat, bitchatt, bit chat or bitch
            wyat. However you spell it, this is the official home of bitchat.
          </p>
        </details>
      </article>
    </main>
  );
}
