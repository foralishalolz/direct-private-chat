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

const faqs = [{ q: 'What is bitchat?', a: 'bitchat, also searched as bitchwyat and bitchat xyz, is a private chat app at bitchwyat.xyz for messages, voice calls and moments with your favorite people.' }, { q: 'How to open bitchat xyz?', a: 'Open https://bitchwyat.xyz in your browser. That is the bitchat xyz (bitchwyat xyz) home page; bookmark bitchwyat.xyz so you can return without searching.' }, { q: 'Is bitchwyat.xyz official?', a: 'Yes. bitchwyat.xyz is the official home of bitchat. If you searched bitchwyat, bitchat xyz or bitchwyat xyz, this is the site you are looking for.' }]; export default function About() {
export default function About() { return (
    <main className="about-bitchat"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) }} />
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
        </details><section aria-label="bitchat FAQ" style={{ marginTop: 32 }}><h2 style={{ fontSize: 24, margin: '0 0 8px' }}>bitchat FAQ</h2>{faqs.map((f) => (<details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>))}</section>
      </article>
    </main>
  );
}
