export default function HomePage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", padding: "0 24px", fontFamily: "sans-serif" }}>
      <h1>Escoramento.com</h1>
      <p>A base da aplicação está pronta.</p>
      <p>
        API configurada: <code>{apiUrl}</code>
      </p>
    </main>
  );
}
