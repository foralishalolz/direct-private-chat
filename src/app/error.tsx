'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        background: '#100e16',
        color: '#faf7ff',
        textAlign: 'center',
        padding: 24,
      }}
    >
      <section role="alert">
        <img src="/app-192.png" width="72" height="72" alt="bitchat" />
        <h2>Couldn’t display this screen</h2>
        <p>Try again to reopen your conversations.</p>
        <button
          style={{ padding: '12px 24px', background: '#9c66ed', borderRadius: 24, color: 'white', margin: 12 }}
          onClick={reset}
        >
          Try again
        </button>
        <button onClick={() => location.reload()}>Reload app</button>
      </section>
    </main>
  );
}
